"""Real strands of hair, grown along a hairstyle that was made as flat cards.

A hairstyle's texture shows which way each lock runs. That direction is read from the picture and carried
over to the surface, and guides are traced along it from root to tip. Strands gather round the guides in
locks, big and small, at different depths. The cards stay underneath as a dark layer.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from .materials import Net


def _blur(a, r):
    """A quick soft blur: three box passes each way."""
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.concatenate([np.repeat(a.take([0], ax), r + 1, ax), a, np.repeat(a.take([-1], ax), r, ax)], ax), ax, dtype=np.float64)
            n = a.shape[ax]
            a = (c.take(range(2 * r + 1, 2 * r + 1 + n), ax) - c.take(range(0, n), ax)) / (2 * r + 1)
    return a


def flow(image, size=1024):
    """Which way the hair runs at each point of a texture: (cos, sin) of its direction, and its coverage."""
    im = image.copy()
    if max(im.size) > size:
        im.scale(size, size)
    w, h = im.size
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    solid = image.depth != 32
    bpy.data.images.remove(im)
    px = px.reshape(h, w, 4)
    alpha = np.ones((h, w), np.float32) if solid else px[..., 3]
    lum = px[..., :3].mean(-1)
    inside = np.maximum(_blur(alpha, 6), 1e-3)
    lum = np.log(0.02 + lum) * alpha + (1 - alpha) * _blur(np.log(0.02 + lum) * alpha, 6) / inside  # the outline must not count as a lock
    gy, gx = np.gradient(lum)
    r = 5
    xx, yy, xy = _blur(gx * gx * alpha, r), _blur(gy * gy * alpha, r), _blur(gx * gy * alpha, r)
    a = 0.5 * np.arctan2(2 * xy, xx - yy) + math.pi / 2  # along the lock is across the steepest change
    return np.cos(a), np.sin(a), alpha


def recede(me, eyes, age):
    """Short cuts draw back at the temples with the years."""
    for v in me.vertices:
        x, y, z = v.co - eyes
        if z > 0.015 and y < 0.05:
            temples = math.exp(-((abs(x) - 0.04) / 0.018) ** 2)
            front = min(1, (0.05 - y) / 0.04, (z - 0.015) / 0.04, max(0, (0.13 - z) / 0.06))
            lift = front * (age - 0.7) * (0.02 + 0.075 * temples + 0.009 * math.sin(310 * x))
            v.co.z += lift
            v.co.y += lift * 0.56


def lift(me, eyes, up=0.024):
    """Combs a fringe that hangs over an eye up to the brow."""
    for v in me.vertices:
        x, y, z = v.co - eyes
        if y < 0.04 and -0.05 < z < 0.11:
            v.co.z += up * min(1, (0.04 - y) / 0.05, (z + 0.05) / 0.05, (0.11 - z) / 0.06)


def _to_rim(bm):
    """How far each corner of the cards is from an open edge. An edge on top of the head is a parting, not a hairline."""
    top = max(v.co.z for v in bm.verts) - 0.035
    spot = lambda v: tuple(round(c, 4) for c in v.co)
    sides = {}
    for e in bm.edges:
        k = frozenset(map(spot, e.verts))
        sides[k] = sides.get(k, 0) + len(e.link_faces)
    rim = [c for k, n in sides.items() if n < 2 for c in k if c[2] < top]
    kd = KDTree(len(rim))
    for i, c in enumerate(rim):
        kd.insert(c, i)
    kd.balance()
    return [kd.find(v.co)[2] for v in bm.verts]


def clear(me, body, gap=0.006):
    """Lifts cards off the skull where it would come through them; at the hairline they may touch it."""
    bm = bmesh.new()
    bm.from_mesh(me)
    skull = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons])
    for v, d in zip(bm.verts, _to_rim(bm)):
        spot, face, _, far = skull.find_nearest(v.co)
        need = gap * min(1, d / 0.02) + 0.0005
        if far < 0.03 and (v.co - spot) @ face < need:
            v.co = spot + face * need
    bm.to_mesh(me)
    bm.free()


def trim(me, low, high):
    """Cuts a hairstyle off below and above these heights: at the shoulders, or under a hat."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not low < v.co.z < high], context="VERTS")
    bm.to_mesh(me)
    bm.free()


# How each kind of hair grows. count: strands; locks: guides, of which `big` gather the others round them;
# length: metres, None is from the root to the hem; wide, deep: half the size of a lock; clump: how far locks draw together;
# wave: how far a strand wanders; loose: share of flyaways; ends: how far the tips pass the hem.
STYLES = {
    "short": dict(count=26000, locks=3400, big=420, points=8, length=0.042, radius=0.000076, wide=0.0024, deep=0.0011, clump=0.55, wave=0.0009, loose=0.02, ends=0.006, back=None),
    "swept": dict(count=24000, locks=2600, big=300, points=11, length=0.085, radius=0.000076, wide=0.0026, deep=0.0010, clump=0.5, wave=0.0006, loose=0.015, ends=0.006, back=(0, 1, -0.55)),
    "tied": dict(count=24000, locks=2200, big=260, points=14, length=0.16, radius=0.000076, wide=0.0026, deep=0.0008, clump=0.4, wave=0.0006, loose=0.02, ends=0.012, back=(0, 1, -0.35)),
    "long": dict(count=20000, locks=1900, big=240, points=20, length=None, radius=0.000084, wide=0.0034, deep=0.0014, clump=0.8, wave=0.0018, loose=0.02, ends=0.014, back=None),
}


def _tree(o):
    return BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons])


def _near(tree, pts):
    """The nearest place on a surface for each point: where it is and which way it faces."""
    hits = [tree.find_nearest(p) for p in pts.reshape(-1, 3).tolist()]
    return np.array([h[0] for h in hits]).reshape(pts.shape), np.array([h[1] for h in hits]).reshape(pts.shape)


def _unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def _smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _curves(name, pts, radius, tone):
    """A hair object. pts: strands x points x 3; tone: how much darker or lighter each strand is, -1..1."""
    n, k = pts.shape[:2]
    cu = bpy.data.hair_curves.new(name)
    cu.add_curves([k] * n)
    flat = np.round(pts * 131072) / 131072  # finer than a hair, and the file packs better
    cu.attributes["position"].data.foreach_set("vector", flat.astype(np.float32).ravel())
    (cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", np.round(radius, 6).astype(np.float32).ravel())
    cu.attributes.new("tone", "FLOAT", "CURVE").data.foreach_set("value", tone.astype(np.float32))
    return bpy.data.objects.new(name, cu)


def _guides(obj, image, kind, rnd):
    """Paths of locks over the cards of `obj`: [(point, outward normal), ...] each."""
    st, me = STYLES[kind], obj.data
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    mw = np.array(obj.matrix_world)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    tv, tl = np.empty(nt * 3, np.int32), np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", tv)
    me.loop_triangles.foreach_get("loops", tl)
    tv, tl = tv.reshape(-1, 3), tl.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)[tl]
    P = co[tv]
    e1, e2 = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)[:, None]
    Pu, Pv = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * inv, (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * inv
    nor = np.cross(e1, e2)
    area = np.linalg.norm(nor, axis=1)
    top = co[:, 2].max()
    centre = np.array([0, np.median(co[:, 1]), top - 0.11])
    nor = _unit(nor)
    out = P.mean(1) - centre
    out[:, 2] = np.maximum(out[:, 2], 0)  # hanging hair faces sideways
    nor *= np.where((out * nor).sum(1) < 0, -1, 1)[:, None]  # outward, whichever way the cards were wound
    fc, fs, fa = flow(image)
    hole = fa < 0.35
    if kind == "long":  # these cards are cut to shape, and holes in the picture are only where other cards lie over them
        fa = np.ones_like(fa)
    h, w = fa.shape
    tree = BVHTree.FromPolygons(co.tolist(), tv.tolist())
    crown = np.array([0, co[co[:, 2] > top - 0.05, 1].min() if kind == "long" else centre[1] + 0.01, top + 0.01])  # long hair is combed back from the brow

    def look(tri, p):
        """Direction and coverage at a point of a triangle."""
        v = p - P[tri, 0]
        a, b = e1[tri], e2[tri]
        aa, ab, bb, va, vb = a @ a, a @ b, b @ b, v @ a, v @ b
        n2 = aa * bb - ab * ab
        s, t = ((bb * va - ab * vb) / n2, (aa * vb - ab * va) / n2) if n2 > 1e-18 else (0.33, 0.33)
        q = uv[tri, 0] + s * d1[tri] + t * d2[tri]
        x, y = int(q[0] % 1 * w) % w, int(q[1] % 1 * h) % h
        d = Pu[tri] * fc[y, x] + Pv[tri] * fs[y, x]
        ln = np.linalg.norm(d)
        return (d / ln if ln > 1e-9 and not hole[y, x] else None), fa[y, x]

    def falls(p):
        """Which way hair falls here, where the picture leaves two choices."""
        return np.array(st["back"]) if st["back"] else _unit(p - crown) + (0, 0, -0.4)

    step = 0.006

    def walk(p, tri, d, far, up):
        """Follows the hair from a point for some way; up: against its fall, towards the root."""
        path, ends = [], True
        for _ in range(int(far / step)):
            hit = tree.find_nearest(Vector(p + d * step))
            q = np.array(hit[0])
            if np.linalg.norm(q - p) < 0.4 * step:
                break
            p, tri = q, hit[2]
            f, a = look(tri, p)
            if a < 0.15 or (up and d @ falls(p) > 0.25):  # over the parting
                break
            if len(path) > 11 and np.linalg.norm(p - path[-12][0]) < 5 * step:  # round and round a braid
                break
            path.append((p, nor[tri]))
            if f is not None:
                d = _unit(d * 0.6 + (f if f @ d >= 0 else -f) * 0.4)
        else:
            ends = False
        return path, ends, d

    lines = []
    for tri in rnd.choice(nt, st["locks"] * 3, p=area / area.sum()):
        if len(lines) >= st["locks"]:
            break
        s, t = rnd.random(2)
        if s + t > 1:
            s, t = 1 - s, 1 - t
        p = P[tri, 0] + s * e1[tri] + t * e2[tri]
        d, a = look(tri, p)
        if d is None or a < 0.35:
            continue
        if d @ falls(p) < 0:
            d = -d
        far = st["length"] * rnd.uniform(0.65, 1.2) if st["length"] else 0.34
        share = rnd.random() if st["length"] or rnd.random() < 0.35 else 1.0  # some roots lie further in
        up, _, _ = walk(p, tri, -d, far * share if st["length"] else 0.25 * share, True)
        down, hem, last = walk(p, tri, d, far - len(up) * step, False)
        line = up[::-1] + [(p, nor[tri])] + down
        if len(line) >= 5:
            if hem:
                line.append((line[-1][0] + (last + (0, 0, -0.35)) * st["ends"] * rnd.random(), line[-1][1]))
            lines.append(line)
    return lines


def strands(obj, image, kind, body, clothes=(), seed=0, name="Hair"):
    """Strands in locks along the cards of `obj`. They grow out of the scalp, lie at different depths and end unevenly."""
    st, rnd = STYLES[kind], np.random.default_rng(seed)
    lines = _guides(obj, image, kind, rnd)
    g, K = len(lines), 24
    G, N, L = np.empty((g, K, 3)), np.empty((g, K, 3)), np.empty(g)
    for i, line in enumerate(lines):
        p, n = np.array([a for a, _ in line]), np.array([b for _, b in line])
        for _ in range(2):
            p[1:-1] = 0.5 * p[1:-1] + 0.25 * (p[:-2] + p[2:])
            n[1:-1] = 0.5 * n[1:-1] + 0.25 * (n[:-2] + n[2:])
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        L[i] = s[-1]
        for j in range(3):
            G[i, :, j], N[i, :, j] = np.interp(np.linspace(0, s[-1], K), s, p[:, j]), np.interp(np.linspace(0, s[-1], K), s, n[:, j])
    N, u = _unit(N), np.linspace(0, 1, K)

    # Small locks lean towards the big one beside them. That leaves gaps to look into.
    big = min(st["big"], g)
    kd = KDTree(big * K)
    for i, p in enumerate(G[:big].reshape(-1, 3)):
        kd.insert(p, i)
    kd.balance()
    own = np.array([kd.find(p)[1] for p in G[:, K // 2]])
    boss, at = own // K, own % K / (K - 1)
    along = np.clip(at[:, None] * L[boss][:, None] + (u - 0.5) * L[:, None], 0, L[boss][:, None]) / L[boss][:, None] * (K - 1)
    j = np.minimum(along.astype(int), K - 2)
    f = (along - j)[..., None]
    lean = G[boss[:, None], j] * (1 - f) + G[boss[:, None], j + 1] * f - G
    T = _unit(np.gradient(G, axis=1))
    lean -= (lean * T).sum(-1, keepdims=True) * T
    G = G + lean * (st["clump"] * _smooth(u * 1.3) * np.exp(-((np.linalg.norm(lean, axis=-1) / 0.016) ** 2)))[..., None]

    # From the scalp up to its own depth in the head of hair.
    skull, _ = _near(_tree(body), G)
    inward = skull - G
    gap = np.linalg.norm(inward, axis=-1)
    height = 0.65 * rnd.random(big)[boss] + 0.35 * rnd.random(g)
    rest = np.minimum(gap * 0.75, 0.0075) * (1 - height)[:, None] - 0.0012 * height[:, None]
    risen = _smooth(L[:, None] * u / 0.022)
    sink = np.where(gap < 0.03, gap, 0.01) * (1 - risen) + rest * risen
    G = G + _unit(inward) * sink[..., None]
    T = _unit(np.gradient(G, axis=1))
    B = _unit(np.cross(T, N))

    n, M = st["count"], st["points"]
    i = rnd.choice(g, n, p=L / L.sum())
    v = np.linspace(0, 1, M)
    cut = 1 - np.abs(rnd.normal(0, 0.07, g))[i] - np.abs(rnd.normal(0, 0.08, n))  # locks end at their own length, and so do hairs
    q = (rnd.uniform(0, 0.009, n) / L[i]).clip(0, 0.2)[:, None] + v * cut.clip(0.4, 1)[:, None]
    x = np.clip(q, 0, 1) * (K - 1)
    j = np.minimum(x.astype(int), K - 2)
    f = (x - j)[..., None]
    i = i[:, None]
    mix = lambda a: a[i, j] * (1 - f) + a[i, j + 1] * f
    p, t, b, nn = mix(G), mix(T), mix(B), mix(N)
    taper = np.interp(v, (0, 0.35, 1), (1.25, 1, 0.45))
    dist = v * L[i]
    wander = lambda: st["wave"] * rnd.normal(0, 0.7, (n, 1)) * np.sin(2 * math.pi * (dist / rnd.uniform(0.03, 0.08, (n, 1)) + rnd.random((n, 1)))) * _smooth(dist / 0.02)
    p = p + b * (st["wide"] * rnd.normal(0, 1, (n, 1)).clip(-2.2, 2.2) * taper + wander())[..., None]
    p = p + nn * (st["deep"] * rnd.normal(0, 1, (n, 1)).clip(-2, 2) * taper * _smooth(dist / 0.012) + wander() * 0.6)[..., None]
    fly = rnd.random(n) < st["loose"]
    away = _unit(nn[:, -1] + rnd.normal(0, 0.6, (n, 3))) * (rnd.uniform(0.004, 0.013, n) * fly)[:, None]
    p = p + away[:, None] * (v ** 1.6)[None, :, None]

    # Off the skin and off the clothes, but for the roots.
    for tree, lift in [(_tree(body), 0.0007), *((_tree(c), 0.002) for c in clothes)]:
        free = v > 0.15 if lift < 0.001 else v >= 0
        some = p[:, free]
        spot, face = _near(tree, some)
        off = ((some - spot) * face).sum(-1)
        near = np.linalg.norm(some - spot, axis=-1) < 0.03
        p[:, free] = np.where((near & (off < lift))[..., None], spot + face * lift, some)
    thick = st["radius"] * rnd.uniform(0.65, 1.3, (n, 1)) * np.where(fly, 0.8, 1)[:, None] * np.interp(v, (0, 0.2, 0.7, 1), (0.7, 1, 0.9, 0.25))
    tone = 0.45 * rnd.normal(0, 0.6, big)[boss][i[:, 0]] + 0.35 * rnd.normal(0, 0.6, g)[i[:, 0]] + 0.3 * rnd.normal(0, 0.6, n)
    return _curves(name, p, thick, tone.clip(-1, 1))


def coils(obj, body, seed=0, name="Hair", count=26000, points=14, radius=0.00006):
    """Tightly curled hair: every strand is a small spring that stands on the scalp and reaches the outer cards."""
    rnd, me = np.random.default_rng(seed), obj.data
    me.calc_loop_triangles()
    co = np.array([obj.matrix_world @ v.co for v in me.vertices])
    P = co[np.array([t.vertices for t in me.loop_triangles])]
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    s, t = rnd.random((2, count, 1))
    s, t = np.where(s + t > 1, 1 - s, s), np.where(s + t > 1, 1 - t, t)
    p = P[rnd.choice(len(P), count, p=area / area.sum())]
    tip = p[:, 0] + s * (p[:, 1] - p[:, 0]) + t * (p[:, 2] - p[:, 0])
    root, face = _near(_tree(body), tip + rnd.normal(0, 0.0015, tip.shape))
    long = np.maximum(np.linalg.norm(tip - root, axis=1), 0.0025) * rnd.uniform(0.6, 1.25, count) + np.where(rnd.random(count) < 0.05, 0.004, 0)
    up = _unit(_unit(tip - root) + face + rnd.normal(0, 0.35, tip.shape))
    side = _unit(np.cross(up, rnd.normal(0, 1, tip.shape)))
    other = np.cross(up, side)
    v = np.linspace(0, 1, points)
    turn = 2 * math.pi * (rnd.uniform(1.3, 2.4, (count, 1)) * v * rnd.choice([-1, 1], (count, 1)) + rnd.random((count, 1)))
    ring = (rnd.uniform(0.0006, 0.0017, (count, 1)) * _smooth(v * 3))[..., None]
    pts = root[:, None] + up[:, None] * (long[:, None] * v)[..., None] + ring * (np.cos(turn)[..., None] * side[:, None] + np.sin(turn)[..., None] * other[:, None])
    thick = radius * rnd.uniform(0.7, 1.3, (count, 1)) * np.interp(v, (0, 0.2, 1), (0.8, 1, 0.5))
    return _curves(name, pts, thick, rnd.normal(0, 0.5, count).clip(-1, 1))


def settle(obj, body, head):
    """Makes the cards a dark layer below the strands: thin at every edge, without loose pieces, carried by the head alone."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    seen = set()
    for v in list(bm.verts):
        if v in seen:
            continue
        piece, todo = {v}, [v]
        while todo:
            for e in todo.pop().link_edges:
                for w in e.verts:
                    if w not in piece:
                        piece.add(w)
                        todo.append(w)
        seen |= piece
        if len(piece) < 60:
            bmesh.ops.delete(bm, geom=list(piece), context="VERTS")
    edge = [max(0.0, 1 - d / 0.012) for d in _to_rim(bm)]
    skull = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons])
    for v in bm.verts:
        hit = skull.find_nearest(v.co)
        v.co = v.co.lerp(hit[0], min(0.6, 0.005 / max(hit[3], 1e-6)))
    bm.to_mesh(me)
    bm.free()
    me.attributes.new("hairline", "FLOAT", "POINT").data.foreach_set("value", edge)
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name=head).add(range(len(me.vertices)), 1.0, "REPLACE")


def shade(melanin=0.75, grey=0.0, rough=0.3):
    """Hair as light sees it. melanin: 0.2 blond, 0.5 brown, 0.9 black; grey: share of white hairs."""
    m = bpy.data.materials.new("hair strands")
    n = Net(m.node_tree)
    n.t.nodes.clear()
    info, tone = n.n("ShaderNodeHairInfo"), n.n("ShaderNodeAttribute", {"attribute_name": "tone"}).outputs["Fac"]
    each = n.math("ADD", n.math("MULTIPLY", tone, 0.2), n.math("MULTIPLY", info.outputs["Random"], 0.2))
    root = n.ramp(info.outputs["Intercept"], 0.0, 0.35, 0.14, 0)  # darker near the scalp
    colour = n.math("MULTIPLY", melanin, n.math("ADD", n.math("ADD", 0.9, each), root))
    white = n.math("LESS_THAN", n.math("FRACT", n.math("MULTIPLY", info.outputs["Random"], 37.7)), grey)
    colour = n.math("ADD", n.math("MULTIPLY", colour, n.math("SUBTRACT", 1, white)), n.math("MULTIPLY", white, n.math("MULTIPLY", n.math("ADD", each, 0.12), 0.05)))
    # Brown that takes up nearly as much green as blue. The melanin setting of the shader turns green in a blue light.
    dye = n.math("MULTIPLY", n.math("LOGARITHM", n.math("SUBTRACT", 1, n.math("MINIMUM", colour, 0.995)), math.e), -1)
    b = n.n("ShaderNodeBsdfHairPrincipled", {"parametrization": "ABSORPTION"}, Roughness=rough)
    n.put(b.inputs["Absorption Coefficient"], n.n("ShaderNodeCombineXYZ", X=n.math("MULTIPLY", dye, 0.48), Y=n.math("MULTIPLY", dye, 0.93), Z=n.math("MULTIPLY", dye, 1.55)))
    b.inputs["Radial Roughness"].default_value = 0.42
    b.inputs["Random Roughness"].default_value = 0.35
    n.t.links.new(b.outputs[0], n.n("ShaderNodeOutputMaterial").inputs[0])
    return m
