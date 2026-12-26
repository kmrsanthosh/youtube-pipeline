"""Clothes that hang the way cloth does. A garment remembers the shape it was cut in, before the pose. Bending an arm
then squeezes the inside of the sleeve into folds and pulls it tight over the elbow, under full gravity, while the body,
the chair and the table push back. It is solved once, for a moment that is held; nothing moves afterwards.

Three sizes of fold: the solver makes the large ones, creases measured from how far the cloth is squeezed are cut into
the finer mesh, and the shader adds the smallest from the same measure (flesh.wool reads "squeeze")."""
import heapq
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import core

STEPS = 32           # fiftieths of a second until it hangs still
STIFF = 2.0e6        # of a thread, for the weight of one vertex: a sleeve gives by a few millimetres
SOFT = 0.03          # part of that while it falls: stiff threads turn slowly, and the cloth would hang in the air
EASE = 0.004         # a garment is cut a little wider than what it covers
HOLE = 0.08          # metres around: an opening smaller than this is closed
SOLVED = 60000       # no more vertices than this go to the solver; the finer mesh comes afterwards
REACH = 0.045        # metres: how far cloth may travel from where the pose put it
BUILT = {            # a garment is built on the shoulders and the waist: how freely the cloth of each part may travel
    "Neck": 0.08, "Head": 0.0, "Shoulder": 0.15, "Spine2": 0.22, "Spine1": 0.45, "Spine": 0.5, "Hips": 0.5, "Arm": 0.75, "UpLeg": 0.6, "Leg": 0.7, "Foot": 0.3,
}
SPARE = {"Arm": 0.07, "ForeArm": 0.08, "UpLeg": 0.018, "Leg": 0.04}  # sleeves and legs are cut longer than the limb: this falls into folds
CREASE = {"suit": 0.0032, "shirt": 0.0022, "work": 0.0032, "knit": 0.0010}  # metres: depth of the small folds
KINDS = {            # along the thread, across it, against folding, and how much longer than its place a thread may be
    "suit": (1.0, 0.22, 0.010, 1.45),
    "shirt": (1.0, 0.22, 0.008, 1.45),
    "work": (1.0, 0.30, 0.020, 1.45),
    "knit": (0.7, 0.18, 0.014, 1.32),  # it gives way where others fold
}


def kind(cast, part):
    """What a garment is made of, from who wears it."""
    if cast == "old_man":
        return "knit" if part == "cloth0" else "suit"
    if cast.startswith("worker"):
        return "work"
    return "shirt" if cast in ("man_shirt", "clerk", "woman_blouse", "old_woman") else "suit"


def _co(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def _edges(me):
    a = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", a)
    return a.reshape(-1, 2)


def _tris(me):
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    v, l = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", v)
    me.loop_triangles.foreach_get("loops", l)
    return v.reshape(-1, 3), l.reshape(-1, 3)


def _rim(me):
    uses = np.zeros(len(me.edges), np.int32)
    ei = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("edge_index", ei)
    np.add.at(uses, ei, 1)
    return np.unique(_edges(me)[uses == 1])


def _mend(o):
    """Closes the small holes of a garment, such as an open buttonhole: there is no skin behind them."""
    import bmesh

    me = o.data
    lab = _islands(len(me.vertices), _edges(me))
    size = np.bincount(lab, minlength=len(lab))
    bm = bmesh.new()
    bm.from_mesh(me)
    todo = {e for e in bm.edges if e.is_boundary}
    new = []
    for first in [e for e in bm.edges if e.is_boundary]:  # always in the same order
        if first not in todo:
            continue
        todo.remove(first)
        ring, ends = [], list(first.verts)
        e = next(e for e in ends[0].link_edges if e.is_boundary and ends[1] in e.verts)
        ring.append(e)
        while ends:
            for f in ends.pop().link_edges:
                if f in todo:
                    todo.remove(f)
                    ring.append(f)
                    ends += f.verts
        if len(ring) > 2 and sum(e.calc_length() for e in ring) < HOLE and size[lab[ring[0].verts[0].index]] > 300:
            new += bmesh.ops.edgeloop_fill(bm, edges=ring)["faces"]
    if new:
        for layer in bm.loops.layers.uv.values():
            for f in new:
                for c in f.loops:
                    c[layer].uv = next((k[layer].uv for k in c.vert.link_loops if k.face not in new), c[layer].uv).copy()
        o.data = me.copy()
        bm.to_mesh(o.data)
    bm.free()
    return len(new)


def _drop(me):
    """Takes away the cloth that was marked as hidden."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(me)
    gone = bm.verts.layers.float["gone"]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v[gone] > 0.99 for v in f.verts)], context="FACES")
    bm.to_mesh(me)
    bm.free()


def _spread(values, edges, n, rounds):
    """Averages a value per vertex with its neighbours."""
    count = np.maximum(1, np.bincount(edges.ravel(), minlength=n)).astype(np.float32)
    v = values.astype(np.float32)
    for _ in range(rounds):
        s = np.zeros_like(v)
        np.add.at(s, edges[:, 0], v[edges[:, 1]])
        np.add.at(s, edges[:, 1], v[edges[:, 0]])
        v = 0.5 * v + 0.5 * s / (count[:, None] if v.ndim > 1 else count)
    return v


def _still(o, name, off=()):
    """What an object looks like now, as a plain mesh; off: kinds of modifier to leave out."""
    was = [(m, m.show_viewport) for m in o.modifiers]
    for m, _ in was:
        if m.type in off:
            m.show_viewport = False
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    me.name = name
    for m, s in was:
        m.show_viewport = s
    return me


def _islands(n, edges):
    """Which piece of cloth every vertex belongs to."""
    lab = np.arange(n)
    while True:
        m = np.minimum(lab[edges[:, 0]], lab[edges[:, 1]])
        new = lab.copy()
        np.minimum.at(new, edges[:, 0], m)
        np.minimum.at(new, edges[:, 1], m)
        new = new[new]
        if (new == lab).all():
            return lab
        lab = new


def _bone(group):
    return group.name.split(":")[-1].replace("Left", "").replace("Right", "")


def _longer(o, me, rig):
    """How much longer than its limb the cloth is cut at each vertex: a matrix that knows the way of the limb."""
    turn = (o.matrix_world.inverted() @ rig.matrix_world).to_3x3()
    of = []
    for g in o.vertex_groups:
        b = rig.data.bones.get(g.name)
        a = np.array((turn @ (b.tail_local - b.head_local)).normalized()) if b else np.zeros(3)
        of.append(SPARE.get(_bone(g), 0.0) * np.outer(a, a))
    out = np.zeros((len(me.vertices), 3, 3))
    for v in me.vertices:
        total = sum(g.weight for g in v.groups)
        if total > 0:
            out[v.index] = sum(g.weight * of[g.group] for g in v.groups if g.group < len(of)) / total
    return out


def _carried(piece, cut, now, cloth, faces, lab):
    """Where a small stiff piece goes, a button or a brooch: it moves and turns with the patch of cloth it was
    sewn to, and stands as far off that cloth as before."""
    at = piece.mean(0)
    near = cloth[np.argsort(np.linalg.norm(cut[cloth] - at, axis=1), kind="stable")[:400]]
    patch = near[lab[near] == lab[near[0]]][:40]
    a, b = cut[patch].astype(np.float64), now[patch].astype(np.float64)
    u, _, vt = np.linalg.svd((a - a.mean(0)).T @ (b - b.mean(0)))
    turn = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt
    new = (piece - a.mean(0)) @ turn + b.mean(0)
    close = faces[np.isin(faces, patch).any(1)]

    def off(points, middle):
        tree = BVHTree.FromPolygons([Vector(x) for x in points], close.tolist())
        hit, no, _, _ = tree.find_nearest(Vector(middle))
        return (Vector(middle) - hit).dot(no), np.array(no)

    (was, _), (is_, no) = off(cut, at), off(now, new.mean(0))
    return new + (was - is_) * no


def _under(w, v, over):
    """Which points of a pair of trousers or a skirt a jacket hides, 3 cm and more from where it ends. Taken from the
    upright shape, for in a deep bend the waistband would come out of the jacket's back."""
    tree = BVHTree.FromPolygons([Vector(x) for x in over["of"]["cut"]], [tuple(f.vertices) for f in over["of"]["me"].polygons if over["of"]["lab"][f.vertices[0]] == over["of"]["lab"][over["v"][0]]])
    axis = np.array([*w["cut"][v, :2].mean(0), 0.0])
    seen = np.ones(len(w["cut"]))
    for i in v:
        out = (w["cut"][i] - axis) * (1, 1, 0)
        out = Vector(out / max(1e-6, np.linalg.norm(out)))
        hit = tree.ray_cast(Vector(w["cut"][i]) - 0.002 * out, out, 0.09)[0]
        seen[i] = hit is None
    reach = float(np.median(np.linalg.norm(w["cut"][w["edges"][:, 0]] - w["cut"][w["edges"][:, 1]], axis=1)))
    return _spread(seen, w["edges"], len(seen), max(3, round(0.03 / max(reach, 0.002)))) <= 0


def _gather(x, cut, longer, me, v, seed):
    """Lays the spare length of sleeves and legs into folds that run around the limb at a slant, as gravity finds them.
    The solver then settles their shape; from an even start it would spread the spare cloth where nobody sees it."""
    size = np.trace(longer, axis1=1, axis2=2)
    way = np.linalg.eigh(longer)[1][:, :, 2]
    way *= np.where(way[:, 2:3] < 0, -1, 1)
    along = np.einsum("ij,ij->i", cut, way)
    round_ = cut - along[:, None] * way
    slant = 0.5 * round_[:, 0] + 0.35 * round_[:, 1]
    bend = 0.018 * _noise(round_[:, 0] / 0.06 + along / 0.12, round_[:, 1] / 0.06, seed + 7)
    wave = _noise((along + slant + bend) / 0.026, round_[:, 0] / 0.09 + round_[:, 1] / 0.07, seed + 11)
    wave *= np.clip(0.75 + 0.9 * _noise(along / 0.11, round_[:, 0] / 0.12 + round_[:, 1] / 0.12, seed + 23), 0.1, 1.4)
    no = np.empty(len(me.vertices) * 3, np.float32)
    me.vertex_normals.foreach_get("vector", no)
    return no.reshape(-1, 3)[v] * (0.011 * np.clip(size / 0.05, 0, 1.3) * wave)[:, None]


def _freedom(o, me):
    """How freely each vertex may travel, from the bones it goes along with."""
    share = [BUILT.get(_bone(g), 1.0) for g in o.vertex_groups]
    out = np.ones(len(me.vertices))
    for v in me.vertices:
        total = sum(g.weight for g in v.groups)
        if total > 0:
            out[v.index] = sum(g.weight * share[g.group] for g in v.groups if g.group < len(share)) / total
    return out


def _canvas(cut, rim, v, tall):
    """How stiff a jacket is at each of its points, 0 to 1: tailors line the collar, the lapels and the buttoned edge
    with canvas, so these keep their shape while the rest folds."""
    c = cut[rim]
    neck = (c[:, 2] > 0.90 * tall) & (np.abs(c[:, 0]) < 0.13)
    front = (np.abs(c[:, 0]) < 0.17) & (c[:, 1] < np.median(cut[v, 1])) & (c[:, 2] > cut[v, 2].min() + 0.03)
    edge = c[neck | front]
    if not len(edge):
        return np.zeros(len(v))
    from mathutils.kdtree import KDTree
    tree = KDTree(len(edge))
    for i, q in enumerate(edge):
        tree.insert(q, i)
    tree.balance()
    far = np.array([tree.find(q)[2] for q in cut[v]])
    return np.clip(1 - (far - 0.045) / 0.06, 0, 1)


def _around(lo, hi):
    """Furniture that a garment can lie on. Walls, floors and very fine models stay out of it."""
    out = []
    for o in bpy.context.view_layer.objects:  # the scene also holds the masters that copies are made from
        if o.type != "MESH" or o.get("person") or o.get("haze") or o.hide_render or not 0 < len(o.data.polygons) < 40000:
            continue
        a, b = core.bbox([o])
        if all(a[i] < hi[i] and b[i] > lo[i] for i in range(3)) and max(b[i] - a[i] for i in range(3)) < 4:
            out.append(o)
    return out


def _squeeze(me, cut, now):
    """How far the cloth is pushed together at each vertex, 0..1, and the direction of it in its own weave (UV)."""
    tv, tl = _tris(me)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)[tl]
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    good = np.abs(det) > 1e-12
    inv = np.zeros((len(tv), 2, 2), np.float64)
    inv[good] = np.stack([np.stack([d2[good, 1], -d1[good, 1]], 1), np.stack([-d2[good, 0], d1[good, 0]], 1)], 1) / det[good, None, None]

    def metric(p):
        e = np.stack([p[tv[:, 1]] - p[tv[:, 0]], p[tv[:, 2]] - p[tv[:, 0]]], 2).astype(np.float64)
        f = e @ inv
        return np.swapaxes(f, 1, 2) @ f

    a, b = metric(cut), metric(now)
    size = np.sqrt(np.maximum(1e-12, np.sqrt(np.maximum(0, np.linalg.det(a)))))  # metres to one unit of UV
    good &= size > 1e-4
    c = np.zeros_like(a)
    c[good] = (b - a)[good] / (size[good, None, None] ** 2)
    n = len(me.vertices)
    out = np.zeros((n, 3), np.float64)
    w = np.zeros(n)
    for k in range(3):
        np.add.at(out, tv[good, k], np.stack([c[good, 0, 0], c[good, 0, 1], c[good, 1, 1]], 1))
        np.add.at(w, tv[good, k], 1)
    out = _spread(out / np.maximum(1, w)[:, None], _edges(me), n, 5)
    mean, diff = (out[:, 0] + out[:, 2]) / 2, (out[:, 0] - out[:, 2]) / 2
    r = np.hypot(diff, out[:, 1])
    least = mean - r  # below zero: shorter than it was cut
    angle = 0.5 * np.arctan2(out[:, 1], diff) + np.pi / 2
    return np.clip(-least / 0.5, 0, 1).astype(np.float32), angle.astype(np.float32), float(np.median(size[good])) if good.any() else 1.0


def _noise(x, y, seed):
    """Smooth noise -1..1 on a plane, for arrays."""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def h(a, b):
        v = (a * 374761393 + b * 668265263 + seed * 974711) & 0xFFFFFFFF
        v = ((v ^ (v >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((v ^ (v >> 16)) & 0xFFFF) / 32767.5 - 1

    return (h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy) + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy


def _crease(me, squeeze, angle, metres, seed, depth):
    """Cuts small folds into the mesh, across the direction in which the cloth is pushed together."""
    n = len(me.vertices)
    uv = np.zeros((n, 2), np.float32)
    lv, luv = np.empty(len(me.loops), np.int32), np.empty(len(me.loops) * 2, np.float32)
    me.loops.foreach_get("vertex_index", lv)
    me.uv_layers.active.data.foreach_get("uv", luv)
    uv[lv] = luv.reshape(-1, 2)
    uv *= metres
    h, total = np.zeros(n), np.zeros(n) + 1e-6
    ways = 8
    for k in range(ways):  # a few fixed directions, mixed: a direction that turned with the place would tear the pattern
        a = np.pi * k / ways
        w = np.abs(np.cos(angle - a)) ** 14
        s, t = uv[:, 0] * np.cos(a) + uv[:, 1] * np.sin(a), -uv[:, 0] * np.sin(a) + uv[:, 1] * np.cos(a)
        bend = 0.012 * _noise(s / 0.09, t / 0.09, seed + 31 * k)
        fold = 1 - 2 * np.abs(_noise((s + bend) / 0.017, t / 0.085, seed + k))
        fine = _noise((s + bend) / 0.0095, t / 0.04, seed + 97 + k)
        h += w * (0.75 * fold + 0.25 * fine)
        total += w
    h = h / total * depth * np.clip(squeeze * 1.6, 0, 1)
    no = np.empty(n * 3, np.float32)
    me.vertex_normals.foreach_get("vector", no)
    co = _co(me) + no.reshape(-1, 3) * h[:, None].astype(np.float32)
    me.vertices.foreach_set("co", co.ravel())
    me.update()


def _ties(me, n):
    """What holds cloth together: (threads, the diagonals between them, pairs that a fold brings closer)."""
    quads = np.array([tuple(f.vertices) for f in me.polygons if len(f.vertices) == 4], np.int64).reshape(-1, 4)
    slant = np.concatenate([quads[:, [0, 2]], quads[:, [1, 3]]])
    rows = []  # edge a-b of a quad, and the vertex next to each end on the far side
    for k in range(4):
        a, b, c, d = (quads[:, (k + i) % 4] for i in range(4))
        rows += [np.stack([a * n + b, d, c], 1), np.stack([b * n + a, c, d], 1)]
    rows = np.concatenate(rows)
    rows = rows[np.lexsort((rows[:, 1], rows[:, 0]))]
    same = rows[1:, 0] == rows[:-1, 0]
    fold = np.stack([rows[:-1, 1][same], rows[1:, 1][same]], 1)
    fold = np.unique(np.sort(fold[fold[:, 0] != fold[:, 1]], 1), axis=0)
    return _edges(me).astype(np.int64), slant, fold


def _stitches(cut, rim, edges, n, reach=0.011):
    """Where a seam was left open or a pocket only laid on: pairs that belong sewn together. Also says of each pair
    whether the way from one to the other along the cloth is short, as it is from a turned-in hem to the cloth behind it."""
    near = [[] for _ in range(n)]
    for a, b in edges:
        k = float(np.linalg.norm(cut[a] - cut[b]))
        near[a].append((b, k))
        near[b].append((a, k))
    from mathutils.kdtree import KDTree
    tree = KDTree(n)
    for i, p in enumerate(cut):
        tree.insert(p, i)
    tree.balance()
    out = []
    for i in rim:
        way, todo = {i: 0.0}, [(0.0, i)]
        while todo:
            _, a = heapq.heappop(todo)
            for b, k in near[a]:
                if way[a] + k < min(0.035, way.get(b, 9.0)):
                    way[b] = way[a] + k
                    heapq.heappush(todo, (way[b], b))
        other = [(d, j) for _, j, d in tree.find_range(cut[i], reach) if j != i and way.get(j, 9.0) > max(2 * d, 1.2 * reach)]
        if other:
            j = min(other)[1]
            out.append((i, j, j in way))
    out = np.array(out, np.int64).reshape(-1, 3)
    return out[:, :2], out[:, 2] > 0


def _settle(x0, ties, lengths, stiff, reach, solids, steps):
    """Projective dynamics: every step solves all threads together, so that a sleeve hangs from its shoulder and
    doesn't stretch. Gravity pulls, threads keep their length, folds resist, the body and the layers beneath push
    back and rub. No vertex goes further from its place than its reach, so nothing can come loose in any pose."""
    n = len(x0)
    x, v = x0.copy(), np.zeros_like(x0)
    a, b = np.concatenate([t[:, 0] for t in ties]), np.concatenate([t[:, 1] for t in ties])
    rest = np.concatenate(lengths)
    k = STIFF * np.concatenate([np.full(len(t), f) for t, f in zip(ties, stiff)])
    ends, other, both = np.concatenate([a, b]), np.concatenate([b, a]), np.concatenate([k, k])
    order = np.argsort(ends, kind="stable")
    other, both = other[order], both[order]
    count = np.bincount(ends, minlength=n)
    first = np.concatenate([[0], np.cumsum(count)[:-1]])
    lonely = count == 0
    first = np.minimum(first, len(other) - 1)
    held = reach < 1e-5
    dt = 1 / 50
    inert = 1 / dt ** 2
    threads = np.bincount(ends, np.concatenate([k, k]), n)

    def gather(q):
        r = np.add.reduceat(q, first, axis=0)
        r[lonely] = 0
        return r

    full, all_both, all_threads = k, both, threads
    for step in range(steps):
        f = SOFT ** max(0.0, 1 - step / (0.7 * steps))  # it falls first, then every thread takes its true length
        k, both, threads = full * f, all_both * f, all_threads * f
        aim = x + v * dt * 0.9
        aim[:, 2] -= 9.81 * min(1.0, (step + 1) / 6) * dt * dt  # it comes on gently
        old = x.copy()
        if step % 3 == 0:
            at, no, gap = _near(x, solids)
        for _ in range(2):
            d = x[a] - x[b]
            d *= (k * rest / (np.sqrt(np.einsum("ij,ij->i", d, d)) + 1e-9))[:, None]
            right = inert * aim
            for c in range(3):
                right[:, c] += np.bincount(a, d[:, c], n) - np.bincount(b, d[:, c], n)
            side = np.einsum("ij,ij->i", x - at, no)
            hit = (side < gap) & (gap > 0)
            press = np.where(hit, STIFF, 0.0)
            to = x + (gap - side)[:, None] * no
            slip = x - old
            slip -= np.einsum("ij,ij->i", slip, no)[:, None] * no
            right += press[:, None] * (to - 0.6 * slip)  # it rubs
            whole = inert + threads + press
            # Conjugate gradients, from where the cloth is now.
            y = x.copy()
            res = right - (whole[:, None] * y - gather(both[:, None] * y[other]))
            res[held] = 0
            z = res / whole[:, None]
            q, rz = z.copy(), float((res * z).sum())
            stop = rz * 1e-5
            for _ in range(60):
                aq = whole[:, None] * q - gather(both[:, None] * q[other])
                aq[held] = 0
                t = rz / max(1e-30, float((q * aq).sum()))
                y += t * q
                res -= t * aq
                z = res / whole[:, None]
                new = float((res * z).sum())
                if new <= stop:
                    break
                q = z + (new / rz) * q
                rz = new
            x = y
            off = x - x0
            far = np.sqrt(np.einsum("ij,ij->i", off, off))
            over = far > reach
            x[over] = x0[over] + off[over] * (reach[over] / np.maximum(far[over], 1e-9))[:, None]
        v = (x - old) / dt
        fast = np.sqrt(np.einsum("ij,ij->i", v, v))
        v *= np.minimum(1, 0.8 / np.maximum(fast, 1e-9))[:, None]
    side = np.einsum("ij,ij->i", x - at, no)  # nothing ends inside what lies under it
    hit = (side < gap) & (gap > 0) & ~held
    x[hit] += (gap - side)[hit, None] * no[hit]
    return x


def _near(x, solids, gap=0.0025, reach=0.035):
    """The nearest point of the solids for every vertex: (point, normal, gap to keep; 0 where nothing is near)."""
    at, no, keep, best = np.zeros_like(x), np.zeros_like(x), np.zeros(len(x)), np.full(len(x), 9.0)
    pts = [Vector(p) for p in x]
    for tree in solids:
        for i, p in enumerate(pts):
            h, m, _, d = tree.find_nearest(p, reach)
            if h is not None and d < best[i]:
                best[i], at[i], no[i], keep[i] = d, h, m, gap
    return at, no, keep


def _outside(co, tree, gap):
    """Moves what is inside a body to just outside of it, or the solver throws the cloth about."""
    out = co.copy()
    for i, p in enumerate(co):
        p = Vector(p)
        hit, no, _, _ = tree.find_nearest(p, 0.03)
        if hit is not None and (p - hit).dot(no) < gap:
            out[i] = hit + no * gap
    return out


def _gap(co, tree):
    """How far each vertex lies from a surface."""
    return np.array([tree.find_nearest(Vector(p))[3] for p in co], np.float32)


def _gapped(co, tree, reach):
    return np.array([tree.find_nearest(Vector(p), reach)[0] is not None for p in co], bool)


def drape(person, log=core.log):
    """Replaces the clothes of a posed person with the same clothes, fallen into place."""
    t0 = time.time()
    parts = [k for k in person.parts if k.startswith("cloth")]
    if not parts:
        return
    body = person.parts["body"]

    solid = bpy.data.objects.new("solid", _still(body, "solid", ("SUBSURF", "MASK")))
    skin = BVHTree.FromPolygons([v.co for v in solid.data.vertices], [tuple(f.vertices) for f in solid.data.polygons])
    bpy.data.objects.remove(solid)
    solids = [skin]
    clothes, pieces = [], []
    for k in parts:
        o = person.parts[k]
        _mend(o)
        for m in [m for m in o.modifiers if m.type == "SUBSURF"]:
            o.modifiers.remove(m)
        if len(o.data.vertices) * 4 < SOLVED:
            fine = o.modifiers.new("Fine", "SUBSURF")
            fine.levels = fine.render_levels = 1
        me, cut = _still(o, o.name), _still(o, "cut", ("ARMATURE", "CORRECTIVE_SMOOTH"))
        w = dict(part=k, old=o, me=me, cut=_co(cut), start=_co(me), kind=kind(person.cast, k), edges=_edges(me), rim=_rim(me))
        bpy.data.meshes.remove(cut)
        w["sewn"], w["hem"] = _stitches(w["cut"], w["rim"], w["edges"], len(w["start"]))
        w["now"], w["lab"], w["free"] = w["start"].copy(), _islands(len(w["start"]), w["edges"]), np.zeros(len(w["start"]), bool)
        w["patch"] = np.zeros(len(w["start"]), bool)
        clothes.append(w)
        for i in np.unique(w["lab"]):
            v = np.nonzero(w["lab"] == i)[0]
            w["patch"][v] = np.linalg.norm(np.ptp(w["cut"][v], axis=0)) < 0.4
            if np.linalg.norm(np.ptp(w["cut"][v], axis=0)) > 0.55:  # a sleeve, a leg, a skirt; not a tie or a button
                pieces.append(dict(of=w, v=v))
    lo, hi = core.bbox([w["old"] for w in clothes])
    things = _around(lo, hi)
    deps = bpy.context.evaluated_depsgraph_get()
    back = body.matrix_world.inverted()
    furniture = []
    for o in things:  # in the space of the clothes
        me = o.evaluated_get(deps).to_mesh()
        m = back @ o.matrix_world
        furniture.append(BVHTree.FromPolygons([m @ v.co for v in me.vertices], [tuple(f.vertices) for f in me.polygons]))
        o.evaluated_get(deps).to_mesh_clear()
    tall = max(float(w["cut"][:, 2].max()) for w in clothes)

    def layer(p):
        """The order of dressing: trousers, then a shirt, then the jacket over it; dungarees go over them all."""
        w, v = p["of"], p["v"]
        z = w["cut"][v, 2]
        turn = 0 if z.max() < 0.75 * tall else 2 if z.min() < 0.4 * tall else 1
        return turn, float(np.median(_gap(w["start"][v], skin)))

    pieces.sort(key=layer)
    for p in pieces:
        w, v = p["of"], p["v"]
        n = len(w["start"])
        t1 = time.time()
        if "ties" not in w:
            w["ties"] = (*_ties(w["me"], n), w["sewn"])
        steady = np.zeros(n)
        steady[w["rim"]] = 1.0
        snug = _gap(w["start"][w["rim"]], skin) < 0.02  # a cuff, a collar, a waistband; an open hem hangs free
        steady[w["rim"][~snug]] = 0.45
        # A seam or a pocket is no edge, nor is where a patch or a strap is sewn on. An edge that lies on another
        # garment, as a bib on a shirt, clings to nothing.
        i, j = w["sewn"].T
        other = w["lab"][i] != w["lab"][j]
        over = np.zeros(len(i), bool)
        if other.any():
            over[other] = _gap(w["start"][i[other]], skin) > _gap(w["start"][j[other]], skin)
        steady[np.unique(w["sewn"][~other & ~w["hem"]])] = 0.0
        steady[i[other & (over | w["patch"][j])]] = 0.0
        z = w["cut"][v, 2]
        if z.max() < 0.75 * tall:  # trousers and skirts hang from the waistband, whatever its distance to the skin
            top = w["rim"][(w["cut"][w["rim"], 2] > z.max() - 0.12) & np.isin(w["rim"], v)]
            steady[top] = 1.0
        near_rim = _spread(steady, w["edges"], n, 3)
        near_rim[w["rim"]] = steady[w["rim"]]
        if "freedom" not in w:
            w["longer"] = _longer(w["old"], w["me"], person.rig)
            w["freedom"] = _spread(_freedom(w["old"], w["me"]), w["edges"], n, 4)
        reach = (REACH * np.clip(1 - 1.6 * near_rim, 0, 1) * w["freedom"])[v]
        if w["kind"] == "suit" and layer(p)[0]:  # not the trousers
            reach *= 1 - 0.88 * _canvas(w["cut"], w["rim"], v, tall)
        index = np.full(n, -1, np.int64)
        index[v] = np.arange(len(v))
        x0, cut = w["start"][v].astype(np.float64), w["cut"][v].astype(np.float64)
        for tree in solids:
            x0 = _outside(x0, tree, 0.0025)
        for tree in furniture:
            reach[_gapped(x0, tree, 0.012)] = 0  # pressed between the body and the chair
        ties = [index[t] for t in w["ties"]]
        ties = [t[(t >= 0).all(1)] for t in ties]
        lengths = []
        stretch, slant, fold, spare = KINDS[w["kind"]]
        # A jumper needs room across the arm as well as length to gather at the cuff.
        ease = 0.05 if w["kind"] == "knit" else EASE
        for t in ties:
            la, lb = (np.linalg.norm(c[t[:, 0]] - c[t[:, 1]], axis=1) for c in (x0, cut))
            if len(t) == 0:
                lengths.append(la)
                continue
            way = (cut[t[:, 0]] - cut[t[:, 1]]) / np.maximum(lb, 1e-9)[:, None]
            more = np.einsum("ni,nij,nj->n", way, (w["longer"][v[t[:, 0]]] + w["longer"][v[t[:, 1]]]) / 2, way)
            # A stitch closes, however far the pose has pulled it open.
            lengths.append(lb if t is ties[3] else np.clip(lb * (1 + ease + more), 0.6 * la, spare * la))
        # Real cloth is never quite even: this is where its folds begin.
        seed = len(v)
        start = np.stack([_noise(cut[:, (i + 1) % 3] / 0.035, cut[:, (i + 2) % 3] / 0.035, seed + i) for i in range(3)], 1)
        x0 += np.where(reach > 0, 1.0, 0.0)[:, None] * 0.0025 * start
        x0 += _gather(x0, cut, w["longer"][v], w["me"], v, len(v)) * np.minimum(1, reach / 0.02)[:, None]
        now = _settle(x0, ties, lengths, (stretch, slant, fold, 1.0), reach, solids + furniture, STEPS)
        off = np.linalg.norm(now - w["start"][v], axis=1)
        log(f"cloth: {w['part']} ({w['kind']}), a piece of {len(v)}, height {np.median(w["start"][v][:, 2]):.2f}: moved {np.median(off) * 1000:.0f} mm, at most {off.max() * 1000:.0f} mm, {float((off > 0.9 * REACH).mean()) * 100:.0f} % at the limit, down {np.mean((w['start'][v] - now)[:, 2]) * 1000:.0f} mm, in {time.time() - t1:.0f} s")
        w["now"][v], w["free"][v] = now, True
        w.setdefault("gone", np.zeros(n, np.float32))
        if layer(p)[0] == 0:
            for q in pieces:
                if layer(q)[0] == 1:
                    w["gone"][_under(w, v, q)] = 1
        solids.append(BVHTree.FromPolygons([Vector(x) for x in w["now"]], [tuple(f.vertices) for f in w["me"].polygons if w["lab"][f.vertices[0]] == w["lab"][v[0]]]))
    for w in clothes:
        free = np.nonzero(w["free"])[0]
        rest = np.nonzero(~w["free"])[0]
        if len(free) and len(rest):  # buttons, ties and cuffs go where the cloth beside them went
            from mathutils.kdtree import KDTree
            tree = KDTree(len(free))
            for j, i in enumerate(free):
                tree.insert(w["start"][i], j)
            tree.balance()
            move = w["now"][free] - w["start"][free]
            loose = [rest[w["lab"][rest] == i] for i in np.unique(w["lab"][rest])]
            small = [np.linalg.norm(np.ptp(w["start"][v], axis=0)) < 0.06 for v in loose]
            for v in (v for v, k in zip(loose, small) if not k):
                for x in v:
                    near = tree.find_n(w["start"][x], 8)
                    k = max(0.0, 1 - near[0][2] / 0.05)
                    w["now"][x] += k * move[[j for _, j, _ in near]].mean(0)
            buttons = [v for v, k in zip(loose, small) if k]
            cloth = np.setdiff1d(np.arange(len(w["start"])), np.concatenate([*buttons, np.zeros(0, np.int64)]))
            faces = _tris(w["me"])[0]
            faces = faces[np.isin(faces, cloth).all(1)]
            for v in buttons:  # last, for the cloth they are sewn to may be one of those pieces
                w["now"][v] = _carried(w["cut"][v], w["cut"], w["now"], cloth, faces, w["lab"])
        me, now = w["me"], w["now"]
        me.vertices.foreach_set("co", now.astype(np.float32).ravel())
        me.update()
        squeeze, angle, metres = _squeeze(me, w["cut"], now)
        squeeze[~w["free"]] = 0
        hem = np.zeros(len(now), np.float32)
        hem[w["rim"]] = 1
        # Carried as attributes, so that they come along when the mesh is made finer.
        for name, v in (("hem", hem), ("squeeze", squeeze), ("fold_x", np.cos(2 * angle)), ("fold_y", np.sin(2 * angle)), ("gone", w.get("gone", 0 * hem))):
            if name in me.attributes:
                me.attributes.remove(me.attributes[name])
            me.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", v.astype(np.float32))
        n = bpy.data.objects.new(w["old"].name + " hung", me)
        n["person"] = person.name
        for c in w["old"].users_collection:
            c.objects.link(n)
        n.matrix_world = w["old"].matrix_world
        if len(now) < 90000:
            m = n.modifiers.new("Fine", "SUBSURF")
            m.levels = m.render_levels = 1
            n.data = _still(n, w["old"].name)
            n.modifiers.clear()
        me = n.data
        a = {k: np.empty(len(me.vertices), np.float32) for k in ("squeeze", "fold_x", "fold_y")}
        for k, v in a.items():
            me.attributes[k].data.foreach_get("value", v)
        _crease(me, a["squeeze"], 0.5 * np.arctan2(a["fold_y"], a["fold_x"]), metres, len(person.name) * 7, CREASE[w["kind"]])
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        _drop(me)
        person.parts[w["part"]] = n
        bpy.data.objects.remove(w["old"])
        log(f"cloth: {w['part']}: {len(now)} points solved, {len(me.vertices)} drawn, {float((a['squeeze'] > 0.2).mean()) * 100:.0f} % of it squeezed")
    bpy.context.view_layer.update()
    log(f"cloth: hung in {time.time() - t0:.0f} s, against {len(things)} pieces of furniture")
