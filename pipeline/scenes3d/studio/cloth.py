"""Stiff, pressed clothes. A garment keeps the smooth shape it was modelled in: it bends with the pose and nothing
more, without folds, creases or wrinkles. What is done here keeps it whole: it lies outside the skin and over the
garment beneath, buttons stay on their cloth, and trousers don't come through a jacket."""
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import core

HOLE = 0.08          # metres around: an opening smaller than this is closed
SLIT = 0.34          # so is one smaller than this when it is long and thin, such as the edge of a pocket
FINE = 60000         # a garment with fewer points than this is made finer first
GAP = 0.0025         # metres between a garment and what it lies on
ROOM = {"knit": 0.008, "trousers": 0.009}  # metres: a jumper and the plain trousers are modelled skin-tight, so they are let out by this much
SLOPE = 0.05         # metres from its edge until it has all of that room
SLIM = 0.18          # how much of its width a jacket's sleeve loses at the upper arm: they are modelled wider than a tailor cuts them
RELIEF = 0.1         # what is left of the wrinkles in the pictures of the fabrics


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


def _slit(ring):
    """Whether an opening is a slit: a round one is a third as wide as it is long around, a slit nearly half."""
    around = sum(e.calc_length() for e in ring)
    pts = np.array([v.co for e in ring for v in e.verts])
    return around < SLIT and max(np.linalg.norm(pts - p, axis=1).max() for p in pts) > 0.42 * around


def _mend(o):
    """Closes the small holes of a garment, such as an open buttonhole or the edge of a pocket: there is no skin behind them."""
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
        if len(ring) > 2 and (sum(e.calc_length() for e in ring) < HOLE or _slit(ring)) and size[lab[ring[0].verts[0].index]] > 300:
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


def _outside(co, tree, gap):
    """Moves what is inside a body to just outside of it. What lies beside the edge of an opening in it isn't inside:
    the nearest skin is then to its side, not over it."""
    out = co.copy()
    for i, p in enumerate(co):
        p = Vector(p)
        hit, no, _, _ = tree.find_nearest(p, 0.03)
        if hit is None:
            continue
        up, far = (p - hit).dot(no), (p - hit).length
        if up < gap and (far < 2 * gap or -up > 0.5 * far):
            out[i] = hit + no * gap
    return out


def _gap(co, tree):
    """How far each vertex lies from a surface."""
    return np.array([tree.find_nearest(Vector(p))[3] for p in co], np.float32)


def _iron(o):
    """Takes the painted wrinkles out of the fabrics of a garment, and leaves the weave."""
    for m in {m for m in o.data.materials if m and m.node_tree and not m.get("ironed")}:
        for q in m.node_tree.nodes:
            if q.type == "NORMAL_MAP":
                q.inputs["Strength"].default_value *= RELIEF
            elif q.type == "BUMP" and q.inputs["Distance"].default_value > 0.0015:  # the weave is finer
                q.inputs["Strength"].default_value = 0.0
        m["ironed"] = True  # two garments, or two people, can share a fabric


def _let_out(w):
    """Gives a skin-tight garment room, except at its edges, which stay at the neck, the wrists and the waist."""
    room = ROOM.get(w["kind"], 0)
    if not room:
        return w["start"]
    n = len(w["start"])
    no = np.empty(n * 3, np.float32)
    w["me"].vertex_normals.foreach_get("vector", no)
    no = _spread(no.reshape(-1, 3), w["edges"], n, 12)
    i, j = w["edges"].T
    long = np.linalg.norm(w["start"][i] - w["start"][j], axis=1)
    far = np.full(n, SLOPE)  # from the nearest edge, along the cloth
    far[w["rim"]] = 0
    for _ in range(60):
        was = far.copy()
        np.minimum.at(far, i, was[j] + long)
        np.minimum.at(far, j, was[i] + long)
        if (far == was).all():
            break
    k = far / SLOPE
    return w["start"] + (room * k * k * (3 - 2 * k))[:, None] * no


def _tailor(w, names, rig):
    """Takes in the sleeves of a jacket towards the arm: most at the upper arm, nothing at the shoulder seam and the
    cuff. Without folds a sleeve that is cut too wide looks like a balloon."""
    x = w["now"].astype(np.float64)
    if w["kind"] not in ("suit", "work"):
        return x
    groups = {i: n.split(":")[-1] for i, n in names.items()}
    held = {}
    for v in w["me"].vertices:
        for g in v.groups:
            if groups.get(g.group, "").endswith(("LeftArm", "RightArm", "LeftForeArm", "RightForeArm")):
                held.setdefault(groups[g.group], []).append((v.index, g.weight))
    move = np.zeros_like(x)
    for name, of in held.items():
        b = rig.pose.bones.get("mixamorig:" + name)
        if not b:
            continue
        i, k = np.array([q[0] for q in of]), np.array([q[1] for q in of])
        h, t = np.array(b.head), np.array(b.tail)
        long = np.linalg.norm(t - h)
        d = (t - h) / long
        along = (x[i] - h) @ d
        u = np.clip(along / long, 0, 1)
        out = x[i] - h - np.outer(along, d)
        take = np.interp(u, [0.0, 0.3, 0.8, 1.0], [0.0, SLIM, 0.8 * SLIM, 0.6 * SLIM] if "Fore" not in name else [0.6 * SLIM, 0.5 * SLIM, 0.15 * SLIM, 0.0])
        move[i] -= (take * np.clip(k, 0, 1))[:, None] * out
    return x + _spread(move, w["edges"], len(x), 6)


def drape(person, log=core.log):
    """Replaces the clothes of a posed person with the same clothes, stiff and in the right order."""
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
        if len(o.data.vertices) * 4 < FINE:
            fine = o.modifiers.new("Fine", "SUBSURF")
            fine.levels = fine.render_levels = 1
        me, cut = _still(o, o.name), _still(o, "cut", ("ARMATURE", "CORRECTIVE_SMOOTH"))
        w = dict(part=k, old=o, me=me, cut=_co(cut), start=_co(me), kind=o.get("fabric") or kind(person.cast, k), edges=_edges(me), rim=_rim(me))
        bpy.data.meshes.remove(cut)
        n = len(w["start"])
        w["now"], w["lab"] = _let_out(w).copy(), _islands(n, w["edges"])
        w["now"] = _tailor(w, {g.index: g.name for g in o.vertex_groups}, person.rig)
        w["free"], w["gone"] = np.zeros(n, bool), np.zeros(n, np.float32)
        clothes.append(w)
        for i in np.unique(w["lab"]):
            v = np.nonzero(w["lab"] == i)[0]
            if np.linalg.norm(np.ptp(w["cut"][v], axis=0)) > 0.55:  # a sleeve, a leg, a skirt; not a tie or a button
                pieces.append(dict(of=w, v=v))
    tall = max(float(w["cut"][:, 2].max()) for w in clothes)

    def layer(p):
        """The order of dressing: trousers, then a shirt, then the jacket over it; dungarees go over them all."""
        w, v = p["of"], p["v"]
        z = w["cut"][v, 2]
        turn = 0 if z.max() < 0.75 * tall else 2 if z.min() < 0.4 * tall else 1
        return turn, float(np.median(_gap(w["start"][v], skin)))

    for p in pieces:
        p["layer"] = layer(p)
    pieces.sort(key=lambda p: p["layer"])
    for p in pieces:
        w, v = p["of"], p["v"]
        x = w["now"][v].astype(np.float64)
        for tree in solids:
            x = _outside(x, tree, GAP)
        w["now"][v], w["free"][v] = x, True
        if p["layer"][0] == 0:
            for q in pieces:
                if q["layer"][0] == 1:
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
        hem = np.zeros(len(now), np.float32)
        hem[w["rim"]] = 1
        # Carried as attributes, so that they come along when the mesh is made finer.
        for name, v in (("hem", hem), ("gone", w["gone"])):
            if name in me.attributes:
                me.attributes.remove(me.attributes[name])
            me.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", v.astype(np.float32))
        n = bpy.data.objects.new(w["old"].name + " worn", me)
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
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        _drop(me)
        _iron(n)
        person.parts[w["part"]] = n
        bpy.data.objects.remove(w["old"])
    bpy.context.view_layer.update()
    log(f"cloth: {len(clothes)} garment(s) in {time.time() - t0:.0f} s")
