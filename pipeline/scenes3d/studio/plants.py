"""Trees and grass grown from rules. Scanned trees in the free libraries run to hundreds of
megabytes each; these are a few thousand leaves, so a whole valley of them fits on the card."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import geo
from . import materials as mt
from .core import collection, lin, rng


@mt.cached
def leaf(color="#24381F", tip="#4C5F2C", rough=0.62):
    """Leaves: light comes through them, and no two plants are quite the same green."""
    m, n, b = mt.blank("leaf")
    info = n.t.nodes.new("ShaderNodeObjectInfo").outputs["Random"]
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 1.7, 5), 0.3, 0.7), color, tip)
    hs = n.n("ShaderNodeHueSaturation", Hue=n.ramp(info, 0, 1, 0.47, 0.525), Saturation=n.ramp(info, 0, 1, 1.1, 0.75), Value=n.ramp(n.math("FRACT", n.math("MULTIPLY", info, 7.3)), 0, 1, 0.6, 1.25), Color=c)
    n.put(b.inputs["Base Color"], hs.outputs[0])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.3
    tr = n.n("ShaderNodeBsdfTranslucent", Color=n.mix(0.5, hs.outputs[0], "#8FA03A"))
    mx = n.n("ShaderNodeMixShader")
    n.put(mx.inputs[0], 0.28)
    n.put(mx.inputs[1], b.outputs[0])
    n.put(mx.inputs[2], tr.outputs[0])
    n.put(n.t.nodes["Material Output"].inputs["Surface"], mx.outputs[0])
    return m


def _tri(bm, a, b, c, mat):
    f = bm.faces.new([bm.verts.new(p) for p in (a, b, c)])
    f.material_index = mat


def _limb(bm, a, b, r0, r1, seg=6):
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    rings = [[bm.verts.new(p + (u * math.cos(2 * math.pi * i / seg) + w * math.sin(2 * math.pi * i / seg)) * r) for i in range(seg)] for p, r in ((a, r0), (b, r1))]
    for i in range(seg):
        f = bm.faces.new((rings[0][i], rings[0][(i + 1) % seg], rings[1][(i + 1) % seg], rings[1][i]))
        f.material_index = 1


def conifer(seed=0, coll=None, whorls=30, name=None):
    """A spruce one metre tall: whorls of drooping boughs, each feathered with sprays."""
    r = rng(seed, "conifer")
    bm = bmesh.new()
    _limb(bm, Vector((0, 0, 0)), Vector((0, 0, 0.98)), 0.013, 0.002, 7)
    for w in range(whorls):
        t = (w + r.uniform(-0.3, 0.3)) / whorls
        z = 0.07 + 0.91 * max(0, t) ** 0.92
        reach = 0.205 * (1 - t) ** 0.82 + 0.012
        for k in range(r.randrange(6, 9)):
            a = 2 * math.pi * k / 7 + w * 1.1 + r.uniform(-0.25, 0.25)
            L = reach * r.uniform(0.68, 1.12)
            out = Vector((math.cos(a), math.sin(a), 0))
            side = Vector((-out.y, out.x, 0))
            droop = r.uniform(0.30, 0.55) * (1 - t * 0.9) - 0.12 * t
            n = max(4, int(11 * L / 0.2))
            pts = [Vector((0, 0, z)) + out * (L * i / n) - Vector((0, 0, droop * L * (i / n) ** 1.3 - 0.16 * L * max(0, i / n - 0.65) ** 1.2 * 2)) for i in range(n + 1)]
            for i in range(n):
                p, q = pts[i], pts[i + 1]
                width = L * 0.34 * (1 - (i / n) * 0.78) * r.uniform(0.75, 1.2)
                for s in (-1, 1):
                    tip = p.lerp(q, 0.9) + side * s * width - Vector((0, 0, width * r.uniform(0.15, 0.6))) + out * width * 0.45
                    _tri(bm, p, q, tip, 0)
                    mid = p.lerp(q, 0.5)
                    _tri(bm, mid, q + out * 0.004, mid + side * s * width * 0.62 - Vector((0, 0, width * r.uniform(0.6, 1.0))), 0)
            _tri(bm, pts[-2], pts[-1] + side * 0.004, pts[-1] + out * L * 0.1, 0)
    return _finish(bm, name or f"Conifer {seed}", coll, leaf("#1B2C1B", "#38502A"))


def broadleaf(seed=0, coll=None, leaves=5200, name=None, autumn=False):
    """A round-headed tree one metre tall: forking limbs, and leaves in clumps with gaps of sky."""
    r = rng(seed, "broadleaf")
    bm = bmesh.new()
    clumps = []

    def grow(p, d, L, rad, level):
        q = p + d * L
        if level >= 2:  # leaves along the boughs as well as at their ends
            clumps.append((p.lerp(q, 0.6), L * r.uniform(0.8, 1.2)))
        _limb(bm, p, q, rad, rad * 0.68, 7 if level < 2 else 4)
        if level >= 3:
            clumps.append((q, L * r.uniform(0.9, 1.4)))
            return
        for _ in range(r.randrange(2, 4) + (level == 0)):
            ax = d.orthogonal().normalized()
            ax.rotate(Matrix.Rotation(r.uniform(0, 6.28), 3, d))
            nd = d.copy()
            nd.rotate(Matrix.Rotation(math.radians(r.uniform(22, 62)), 3, ax))
            nd = (nd + Vector((0, 0, 0.10))).normalized()
            grow(q, nd, L * r.uniform(0.72, 0.95), rad * 0.62, level + 1)

    grow(Vector((0, 0, 0)), Vector((r.uniform(-0.05, 0.05), r.uniform(-0.05, 0.05), 1)).normalized(), 0.20, 0.022, 0)
    top = max(c.z + s for c, s in clumps)
    per = max(1, leaves // len(clumps))
    for c, s in clumps:
        for _ in range(per):
            v = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 0.8))).normalized() * s * 0.62 * r.random() ** 0.35
            p = c + v
            u = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 0.6))).normalized()
            w = u.orthogonal().normalized()
            k = 0.0165 * r.uniform(0.7, 1.35)
            f = bm.faces.new([bm.verts.new(p + x) for x in (-u * k, w * k * 0.55, u * k, -w * k * 0.55)])
            f.material_index = 0
    bmesh.ops.scale(bm, vec=(1 / top,) * 3, verts=bm.verts)
    return _finish(bm, name or f"Broadleaf {seed}", coll, leaf("#2C3F1D", "#5E7230") if not autumn else leaf("#6A3A17", "#B07A2A"))


def tuft(seed=0, coll=None, blades=26, dry=0.4):
    """A tuft of grass about a metre high, bent by its own weight."""
    r = rng(seed, "tuft")
    bm = bmesh.new()
    for _ in range(blades):
        a, L = r.uniform(0, 6.28), r.uniform(0.45, 1.0)
        o = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-o.y, o.x, 0)) * 0.012
        base = o * r.uniform(0, 0.10) + Vector((r.gauss(0, 0.05), r.gauss(0, 0.05), 0))
        lean = r.uniform(0.1, 0.55)
        prev = None
        for i in range(5):
            t = i / 4
            p = base + o * lean * t * t * L + Vector((0, 0, L * (t - 0.18 * lean * t * t)))
            w = s * (1 - t) ** 0.7
            cur = (bm.verts.new(p - w), bm.verts.new(p + w))
            if prev:
                bm.faces.new((prev[0], prev[1], cur[1], cur[0])).material_index = 0
            prev = cur
    green = ("#46552A", "#8A8447") if dry > 0.3 else ("#33491F", "#66793A")
    return _finish(bm, f"Tuft {seed}", coll, leaf(*green))


def _finish(bm, name, coll, leaves):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(leaves)
    me.materials.append(mt.photo("bark_brown_02", bright=0.7))
    geo_obj = bpy.data.objects.new(name, me)
    (coll or hidden()).objects.link(geo_obj)
    geo.uv_metres(geo_obj)
    return geo_obj


def hidden():
    c = collection("Plants")
    bpy.context.view_layer.layer_collection.children["Plants"].exclude = True
    return c


def sized(objs, height):
    """Bakes a height into the originals, since instances reset their transforms."""
    for o in objs:
        o.data.transform(Matrix.Scale(height, 4))
    return objs


__all__ = [n for n in dir() if not n.startswith("_")] + ["lin"]
