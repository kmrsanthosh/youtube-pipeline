"""Landscapes: eroded terrain, forests, water and weather. The land is bigger than the picture and
gets coarser with distance; only what the camera can see is planted."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from . import assets, light, nodes, plants
from . import materials as mt
from .core import new_object, rng


def _noise(shape, cell, seed):
    """Smooth value noise on a grid, cells of `cell` samples."""
    g = np.random.default_rng(seed)
    n = int(shape / cell) + 3
    lat = g.random((n, n), dtype=np.float32)
    x = np.arange(shape, dtype=np.float32) / cell
    i = x.astype(int)
    f = x - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    a, b = lat[np.ix_(i, i)], lat[np.ix_(i + 1, i)]
    c, d = lat[np.ix_(i, i + 1)], lat[np.ix_(i + 1, i + 1)]
    fx, fy = f[:, None], f[None, :]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def heights(n=768, seed=1, kind="mountains", octaves=8):
    """Ridged noise, warped, then worn by water: droplets are approximated by carving along flow."""
    base = np.zeros((n, n), np.float32)
    amp, cell, weight = 1.0, n / 2.6, np.ones((n, n), np.float32)
    for o in range(octaves):
        v = _noise(n, max(2.0, cell), seed * 101 + o)
        if kind == "mountains":
            v = (1 - np.abs(v * 2 - 1)) ** 2 * weight  # sharp ridges, more detail high up than in valleys
            weight = np.clip(v * 1.9, 0, 1)
        base += v * amp
        amp *= 0.48 if kind == "mountains" else 0.42
        cell /= 2.03
    base = (base - base.min()) / (base.max() - base.min())
    if kind == "hills":
        base = base**1.3 * 0.35
    if kind == "desert":
        d = _noise(n, n / 7, seed + 7)
        x = np.linspace(0, 1, n, dtype=np.float32)[:, None]
        u = (x * 13 + d * 4.2) % 1.0  # a long windward slope, then the short slip face
        dune = np.where(u < 0.74, 0.5 - 0.5 * np.cos(np.pi * u / 0.74), 0.5 + 0.5 * np.cos(np.pi * (u - 0.74) / 0.26))
        base = 0.16 * base + 0.13 * dune * (0.25 + _noise(n, n / 4, seed + 9))
        for _ in range(5):
            base = (base + np.roll(base, 1, 0) + np.roll(base, -1, 0) + np.roll(base, 1, 1) + np.roll(base, -1, 1)) / 5
    if kind == "mountains":
        base = thermal(erode(base**1.25, 26), 14)
    return base


def erode(h, steps):
    """Water runs to the lowest neighbour and takes soil with it: valleys sharpen into gullies."""
    for s in range(steps):
        water = np.ones_like(h)
        for _ in range(5):
            gx, gy = np.gradient(h + 0.0004 * water)
            m = np.sqrt(gx * gx + gy * gy) + 1e-6
            flow = water * np.clip(m * 60, 0, 1)
            sx, sy = np.clip(np.rint(-gx / m), -1, 1).astype(int), np.clip(np.rint(-gy / m), -1, 1).astype(int)
            out = water - flow
            i, j = np.indices(h.shape)
            np.add.at(out, (np.clip(i + sx, 0, h.shape[0] - 1), np.clip(j + sy, 0, h.shape[1] - 1)), flow)
            water = out
        gx, gy = np.gradient(h)
        slope = np.sqrt(gx * gx + gy * gy)
        h = h - np.clip(np.sqrt(np.clip(water - 1, 0, 40)) * slope * 0.055, 0, 0.004)
        if s % 6 == 5:
            h = h * 0.94 + 0.06 * (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 4
    return h


def thermal(h, steps, talus=0.0042):
    """Rock steeper than it can hold slides down, which leaves scree at the foot of cliffs."""
    for _ in range(steps):
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            diff = h - np.roll(h, d, ax)
            mv = np.clip(diff - talus, 0, None) * 0.22
            h = h - mv + np.roll(mv, -d, ax)
    return h


@mt.cached
def ground(kind="alpine", snow=0.62, rock_steep=0.80, scale=1.0, zmax=100.0, wet=0.0):
    """Grass on the flats, scree and rock on the slopes, snow up high where it can lie."""
    m, n, b = mt.blank("ground")
    sets = {"alpine": ("aerial_grass_rock", "aerial_rocks_02", "snow_field_aerial"), "desert": ("aerial_beach_01", "aerial_beach_01", "aerial_beach_01"), "green": ("aerial_grass_rock", "rocky_terrain_02", "aerial_grass_rock")}[kind]
    co = n.t.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    geo_ = n.t.nodes.new("ShaderNodeNewGeometry")
    nz = n.n("ShaderNodeSeparateXYZ", Vector=geo_.outputs["Normal"]).outputs[2]
    z = n.math("DIVIDE", n.n("ShaderNodeSeparateXYZ", Vector=co).outputs[2], zmax)
    layers = []
    for name, sz in zip(sets, (14, 34, 40)):
        f = assets.texture_files(name, mt.RES)
        if not f:
            c = {"aerial_grass_rock": "#4A5233", "snow_field_aerial": "#E8EDF2"}.get(name, "#7A7064")
            layers.append((n.mix(n.noise(co, 0.4, 10, 0.7), c, tuple(x * 0.6 for x in mt.lin(c)[:3])), None, 0.85))
            continue
        cs, ns, rs = [], [], []
        for k in (1.0, 3.7):  # the same scan at two sizes, so it holds near and far
            mp = n.n("ShaderNodeMapping", Vector=co)
            s = 1 / (sz * k * scale)
            mp.inputs["Scale"].default_value = (s, s, s)
            mp.inputs["Rotation"].default_value = (0, 0, 0.7 * k)

            def tex(path, color=False, mp=mp):
                t = n.n("ShaderNodeTexImage", {"projection": "BOX", "projection_blend": 0.35}, Vector=mp.outputs[0])
                t.image = bpy.data.images.load(path, check_existing=True)
                if not color:
                    t.image.colorspace_settings.name = "Non-Color"
                return t.outputs[0]

            cs.append(tex(f["diff"], True))
            if "disp" in f:
                ns.append(tex(f["disp"]))
            rs.append(tex(f["rough"]) if "rough" in f else 0.85)
        blend = n.ramp(n.noise(co, 0.02 / scale, 4), 0.35, 0.65)
        layers.append((n.mix(blend, *cs), n.mix(blend, *ns) if len(ns) == 2 else None, n.mix(blend, *rs)))
    edge = n.math("MULTIPLY", n.math("SUBTRACT", n.noise(co, 0.05 / scale, 9, 0.65), 0.5), 0.34)
    steep = n.ramp(n.math("ADD", nz, edge), rock_steep + 0.05, rock_steep - 0.09)
    white = n.math("MULTIPLY", n.ramp(n.math("ADD", z, edge), snow - 0.05, snow + 0.07), n.ramp(n.math("ADD", nz, n.math("MULTIPLY", edge, 0.6)), 0.62, 0.80))
    if kind != "alpine":
        white = 0.0
    c = n.mix(white, n.mix(steep, layers[0][0], layers[1][0]), n.mix(0.55, layers[2][0], "#EEF3F8"))
    c = n.mix(1.0, c, n.mix(n.ramp(n.noise(co, 0.006 / scale, 5), 0.3, 0.7), "#B9B7AE", "#FFFFFF"), "MULTIPLY")
    r = n.mix(white, 0.88, 0.45)
    hs = [x[1] for x in layers]
    if hs[0] is not None and hs[1] is not None:
        h = n.mix(steep, hs[0], hs[1])
        n.put(b.inputs["Normal"], n.bump(h, 0.55, 2.4 * scale))
    n.put(b.inputs["Base Color"], c)
    n.put(b.inputs["Roughness"], r)
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


def terrain(kind="mountains", size=900.0, height=190.0, n=768, seed=1, coll=None, mat=None, flatten=None, sea=None):
    """flatten: (x, y, radius, level 0..1) keeps a place for the camera or a subject."""
    h = heights(n, seed, kind)
    xs = np.linspace(-size / 2, size / 2, n, dtype=np.float32)
    if flatten:
        for fx, fy, fr, lvl in flatten:
            d = np.sqrt((xs[:, None] - fx) ** 2 + (xs[None, :] - fy) ** 2) / fr
            k = np.clip(1.6 - d, 0, 1)
            k = k * k * (3 - 2 * k)
            h = h * (1 - k) + (lvl + (h - h.mean()) * 0.12) * k
    v = np.empty((n * n, 3), np.float32)
    v[:, 0] = np.repeat(xs, n)
    v[:, 1] = np.tile(xs, n)
    v[:, 2] = (h * height).ravel()
    idx = np.arange(n * n, dtype=np.int32).reshape(n, n)
    q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("Terrain")
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(q.size)
    me.loops.foreach_set("vertex_index", q.ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    o = new_object("Terrain", me, coll)
    me.materials.append(mat or ground(zmax=height))
    o["height"] = height

    def at(x, y):
        # Between the points of the grid: they are metres apart, and somebody on a slope would hover over it.
        u, w = np.clip((np.array((x, y)) + size / 2) / size * (n - 1), 0, n - 1.001)
        i, j = int(u), int(w)
        u, w = u - i, w - j
        return float(((h[i, j] * (1 - u) + h[i + 1, j] * u) * (1 - w) + (h[i, j + 1] * (1 - u) + h[i + 1, j + 1] * u) * w) * height)

    return o, at


def water(size, level, coll=None, sea=False, frames=120, wind=6.0, fps=30):
    if not sea:
        o = nodes.grid("Water", size, 2, coll, mat=mt.water("#0A2229", 0.22, 0.015))
        o.location.z = level
        return o
    o = new_object("Sea", bpy.data.meshes.new("Sea"), coll, (0, 0, level))
    m = o.modifiers.new("Ocean", "OCEAN")
    m.geometry_mode, m.resolution, m.viewport_resolution = "GENERATE", 16, 8
    m.spatial_size, m.size = int(min(180, size / 5)), 1.0
    m.repeat_x = m.repeat_y = 5
    m.wave_scale, m.wind_velocity, m.choppiness, m.wave_alignment = 1.5, wind * 1.6, 1.0, 0.35
    m.wave_scale_min = 0.01
    for f, t in ((1, 0.0), (frames, frames / fps * 0.9)):
        m.time = t
        m.keyframe_insert("time", frame=f)
    from .core import fcurves

    for fc in fcurves(o):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    m.use_foam, m.foam_coverage, m.foam_layer_name = True, 0.12, "foam"
    mat, n, b = mt.blank("sea")
    a = n.t.nodes.new("ShaderNodeAttribute")
    a.attribute_name = "foam"
    v = n.objvec()
    foam = n.math("MULTIPLY", n.ramp(a.outputs["Fac"], 0.05, 0.7), n.ramp(n.noise(v, 1.6, 9, 0.7), 0.4, 0.62))
    n.put(b.inputs["Base Color"], n.mix(foam, "#062029", "#DCE6E8"))
    n.put(b.inputs["Roughness"], n.ramp(foam, 0, 1, 0.06, 0.8))
    b.inputs["IOR"].default_value = 1.33
    n.put(b.inputs["Normal"], n.bump(n.noise(v, 1.3, 9, 0.62), 0.35, 0.12))
    o.data.materials.append(mat)
    # The modifier repeats its tile to one side only: moved so that the middle of the sea is the middle of
    # the scene, with calm water beyond the waves, far enough away for nobody to see the difference.
    o.location.x = o.location.y = -(m.repeat_x - 1) / 2 * m.spatial_size
    far = nodes.grid("Water far", 24000, 2, coll, mat=mat)
    far.location.z = level - 1.6
    return o


def forest(name, land, kind="conifer", coll=None, density=0.02, seed=1, low=-1e3, high=1e3, height=16.0, spacing=3.5, clear=0.0, patches=0.8, wind=0.006, steepest=0.72, patch=0.012, kinds=4):
    """Instanced trees in stands. kind: conifer, broadleaf or grass."""
    make = {"conifer": plants.conifer, "broadleaf": lambda s: plants.broadleaf(s, leaves=3000), "grass": plants.tuft}[kind]
    originals = plants.sized([make(seed * 10 + i) for i in range(kinds)], height)
    return nodes.scatter(name, land, originals, coll, Density=density, Spacing=spacing, Seed=seed, Smallest=0.45, Largest=1.25, Steepest=steepest, Lowest=low, Highest=high, Patch_Size=patch, Patches=patches, Lean=0.05, Wind=wind, Keep_Clear=clear)


def stones(name, land, coll=None, density=0.004, seed=1, size=1.0, low=-1e3, high=1e3, clear=0.0, steepest=0.5, models=("boulder_01", "namaqualand_boulder_02", "rock_07")):
    """Scanned boulders where they would come to rest."""
    hidden = plants.hidden()
    originals = []
    for m in models:
        for i, src in enumerate(assets.masters(m, parts=True) or []):
            o = bpy.data.objects.new(f"{name} {m} {i}", src.data.copy())
            hidden.objects.link(o)
            k = 1.0 / max(0.01, *[max(v.co[a] for v in src.data.vertices) - min(v.co[a] for v in src.data.vertices) for a in range(3)])
            originals += plants.sized([o], k * size)
    if not originals:
        return None
    return nodes.scatter(name, land, originals, coll, Density=density, Spacing=size * 0.7, Seed=seed, Smallest=0.25, Largest=1.6, Steepest=steepest, Lowest=low, Highest=high, Patch_Size=0.03 / max(size, 0.3), Patches=0.7, Lean=0.35, Keep_Clear=clear)


def clouds(points, coll=None, seed=0, density=0.35, color="#FFFFFF", ambient="#B9C0C8"):
    """Volumetric cumulus: lumpy ellipsoids of vapour with flat bases. points: [(x, y, z, size)].
    ambient: the light that reaches the inside after many scatterings, which are not traced (they would
    take minutes a frame). Without it a thin cloud is a dark smudge."""
    r = rng(seed, "clouds")
    out = []
    for i, (x, y, z, s) in enumerate(points):
        m = bpy.data.materials.new("cloud")
        if m.node_tree is None:
            m.use_nodes = True
        n = mt.Net(m.node_tree)
        m.node_tree.nodes.remove(m.node_tree.nodes["Principled BSDF"])
        co = n.t.nodes.new("ShaderNodeTexCoord").outputs["Object"]
        sp = n.n("ShaderNodeSeparateXYZ", Vector=co)
        base = n.math("SQRT", n.math("ADD", n.math("ADD", n.math("POWER", sp.outputs[0], 2), n.math("POWER", sp.outputs[1], 2)), n.math("POWER", n.math("MULTIPLY", sp.outputs[2], 1.25), 2)))
        off = n.n("ShaderNodeVectorMath", {"operation": "ADD"})
        n.put(off.inputs[0], co)
        off.inputs[1].default_value = (r.uniform(0, 50), r.uniform(0, 50), r.uniform(0, 50))
        lumps = n.n("ShaderNodeTexNoise", Vector=off.outputs[0], Scale=1.5, Detail=9.0, Roughness=0.66)
        d = n.math("SUBTRACT", n.math("MULTIPLY", n.math("SUBTRACT", lumps.outputs[0], 0.30), 2.5), base)
        d = n.math("MULTIPLY", n.ramp(d, 0.0, 0.30), n.ramp(sp.outputs[2], -0.36, -0.24))
        v = n.n("ShaderNodeVolumeScatter", Color=color, Anisotropy=0.35)
        n.put(v.inputs["Density"], n.math("MULTIPLY", d, density))
        # Emission in step with density: however thick the cloud, it never gets brighter than ambient.
        e = n.n("ShaderNodeEmission", Color=ambient)
        n.put(e.inputs["Strength"], n.math("MULTIPLY", d, density * 0.8))
        both = n.t.nodes.new("ShaderNodeAddShader")
        n.put(both.inputs[0], v.outputs[0])
        n.put(both.inputs[1], e.outputs[0])
        n.put(n.t.nodes["Material Output"].inputs["Volume"], both.outputs[0])
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        me = bpy.data.meshes.new("Cloud")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = new_object(f"Cloud {i}", me, coll, (x, y, z), (0, 0, r.uniform(0, 6)))
        o.scale = (s, s * r.uniform(0.6, 0.9), s * r.uniform(0.42, 0.6))
        o["haze"] = True
        out.append(o)
    return out


__all__ = [n for n in dir() if not n.startswith("_")] + ["Vector", "light"]
