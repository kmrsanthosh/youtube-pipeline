"""Real strands of hair, grown along a hairstyle that was made as flat cards.

A hairstyle's texture shows which way each lock runs. That direction is read from the picture, carried
over to the surface, and thin strands are traced along it. The cards stay underneath as a dark cap.
"""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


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


def strands(obj, image, count=22000, length=0.05, points=8, radius=0.00006, lift=0.0025, messy=0.25, toward=(0, 0.35, -1), seed=0, name="Hair"):
    """Strands along the cards of `obj`. toward: which way hair falls, where the picture leaves two choices."""
    rnd = np.random.default_rng(seed)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    me = ev.to_mesh()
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
    ev.to_mesh_clear()
    e1, e2 = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)[:, None]
    Pu, Pv = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * inv, (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * inv
    nor = np.cross(e1, e2)
    area = np.linalg.norm(nor, axis=1)
    nor = nor / np.maximum(area, 1e-12)[:, None]
    centre = co.mean(0)
    nor *= np.sign(((P.mean(1) - centre) * nor).sum(1))[:, None]  # outward, whichever way the cards were wound
    fc, fs, fa = flow(image)
    h, w = fa.shape
    tree = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(int(i) for i in t) for t in tv])
    want = np.array(toward, np.float32)
    want /= np.linalg.norm(want)

    def look(tri, p):
        """Direction and coverage at a point of a triangle."""
        v = p - P[tri, 0]
        a, b, n2 = e1[tri], e2[tri], None
        aa, ab, bb, va, vb = a @ a, a @ b, b @ b, v @ a, v @ b
        n2 = aa * bb - ab * ab
        s, t = ((bb * va - ab * vb) / n2, (aa * vb - ab * va) / n2) if n2 > 1e-18 else (0.33, 0.33)
        q = uv[tri, 0] + s * d1[tri] + t * d2[tri]
        x, y = int(q[0] % 1 * w) % w, int(q[1] % 1 * h) % h
        d = Pu[tri] * fc[y, x] + Pv[tri] * fs[y, x]
        ln = np.linalg.norm(d)
        return (d / ln if ln > 1e-9 else None), fa[y, x]

    tris = rnd.choice(nt, count * 2, p=area / area.sum())
    s, t = rnd.random(count * 2), rnd.random(count * 2)
    f = s + t > 1
    s[f], t[f] = 1 - s[f], 1 - t[f]
    out, sizes = [], []
    for k, tri in enumerate(tris):
        if len(sizes) >= count:
            break
        p = P[tri, 0] + s[k] * e1[tri] + t[k] * e2[tri]
        d, a = look(tri, p)
        if d is None or a < 0.35:
            continue
        if d @ want < 0:
            d = -d
        step = length * rnd.uniform(0.55, 1.15) / (points - 1)
        up = lift * rnd.random() ** 1.5
        drift = rnd.normal(0, 1, 3) * messy
        line, last = [], d
        for i in range(points):
            u = i / (points - 1)
            line.append(p + nor[tri] * (up * (0.25 + u) + 0.0004) + drift * length * 0.10 * u * u)
            hit = tree.find_nearest(Vector(p + last * step))
            if hit[0] is None:
                break
            p, tri = np.array(hit[0], np.float32), hit[2]
            d, a = look(tri, p)
            if a < 0.12:
                break
            if d is not None:
                d = d if d @ last >= 0 else -d
                last = last * 0.55 + d * 0.45
                last /= max(1e-9, np.linalg.norm(last))
        if len(line) >= 3:
            out += line
            sizes.append(len(line))
    cu = bpy.data.hair_curves.new(name)
    cu.add_curves(sizes)
    pts = np.array(out, np.float32)
    cu.attributes["position"].data.foreach_set("vector", pts.ravel())
    r = np.concatenate([radius * rv * np.linspace(1, 0.25, n) for n, rv in zip(sizes, rnd.uniform(0.75, 1.25, len(sizes)))]).astype(np.float32)
    (cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", r)
    ob = bpy.data.objects.new(name, cu)
    return ob


def shade(melanin=0.75, red=0.35, grey=0.0, rough=0.28):
    """Hair as light sees it. melanin: 0.2 blond, 0.5 brown, 0.9 black; grey: share of white hairs."""
    m = bpy.data.materials.new("hair strands")
    t = m.node_tree
    t.nodes.clear()
    out, b = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeBsdfHairPrincipled")
    b.parametrization = "MELANIN"
    b.inputs["Melanin Redness"].default_value = red
    b.inputs["Roughness"].default_value = rough
    b.inputs["Radial Roughness"].default_value = 0.4
    b.inputs["Random Roughness"].default_value = 0.3
    info = t.nodes.new("ShaderNodeHairInfo")
    r = t.nodes.new("ShaderNodeMapRange")
    r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = melanin * 0.8, min(1.0, melanin * 1.15)
    t.links.new(info.outputs["Random"], r.inputs["Value"])
    white = t.nodes.new("ShaderNodeMath")  # some hairs have no colour at all
    white.operation = "GREATER_THAN"
    frac = t.nodes.new("ShaderNodeMath")
    frac.operation = "FRACT"
    mul = t.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 37.7
    t.links.new(info.outputs["Random"], mul.inputs[0])
    t.links.new(mul.outputs[0], frac.inputs[0])
    t.links.new(frac.outputs[0], white.inputs[0])
    white.inputs[1].default_value = grey
    mix = t.nodes.new("ShaderNodeMath")
    mix.operation = "MULTIPLY"
    t.links.new(r.outputs[0], mix.inputs[0])
    t.links.new(white.outputs[0], mix.inputs[1])
    t.links.new(mix.outputs[0], b.inputs["Melanin"])
    t.links.new(b.outputs[0], out.inputs[0])
    return m
