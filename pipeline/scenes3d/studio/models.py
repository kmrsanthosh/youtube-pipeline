"""Brings downloaded models into a scene: cleaned, at their real size, standing on their base.

An uploader's file can hold cameras, lamps, a floor or a backdrop, a skeleton, and any scale at all.
`bring()` keeps the thing itself, as one mesh whose origin is the middle of its base, so everything
else (props, checks, camera) can treat it like any other object."""
import math
import os

import bpy
from mathutils import Color, Matrix, Vector

from . import shelf
from .core import log

MOST_FACES = 1_200_000
USED = {}
_masters = {}


def _corners(o):
    return [o.matrix_world @ Vector(c) for c in o.bound_box]


def _box(objs):
    pts = [p for o in objs for p in _corners(o)]
    return Vector(map(min, zip(*pts))), Vector(map(max, zip(*pts)))


def _stage(objs):
    """Floors, backdrops and sky balls that came with the model."""
    if len(objs) < 2:
        return []
    out = []
    for o in objs:
        rest = [x for x in objs if x is not o and x not in out]
        if not rest:
            break
        lo, hi = _box([o])
        a, b = _box(rest)
        d, r = hi - lo, b - a
        wide, most = max(d.x, d.y), max(r.x, r.y, r.z, 1e-9)
        flat = d.z < 0.02 * wide and min(d.x, d.y) > 1.15 * max(min(r.x, r.y), 1e-9) and lo.z <= a.z + 0.05 * max(r.z, 1e-9)
        shell = min(d) > 2.5 * most
        card = min(d.x, d.y) < 0.01 * wide and wide > 1.6 * most  # a picture standing behind it
        if (flat and len(o.data.polygons) < 500) or shell or card:
            out.append(o)
    return out


def _tame(objs):
    """Plain colours as an uploader leaves them: toy blue, or the white that nobody changed. Real paint is
    never that pure or that bright. Colours that come from a picture are left alone."""
    for m in {m for o in objs for m in o.data.materials if m and m.node_tree}:
        for b in m.node_tree.nodes:
            c = b.inputs["Base Color"] if b.type == "BSDF_PRINCIPLED" else None
            if c is None or c.links:
                continue
            k = Color(c.default_value[:3])
            k.s = min(k.s, 0.9)
            k.v = min(k.v, 0.55 - 0.27 * k.s)  # the stronger a pigment, the less light it gives back
            c.default_value = (*k, c.default_value[3])


def load(path, key=None, frame=None):
    """One clean mesh object from a .glb, in the file's own size, kept out of the scene."""
    key = key or path
    if key in _masters:
        return _masters[key]
    before = set(bpy.data.objects)
    now = bpy.context.scene.frame_current
    bpy.ops.import_scene.gltf(filepath=path, loglevel=50)
    new = [o for o in bpy.data.objects if o not in before]
    helper = {o.name for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.objects}
    if frame is not None:
        bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    solid = []
    for o in new:
        if o.type != "MESH" or o.name in helper or o.hide_render or not o.data.polygons:
            continue
        # The shape as it stands: skeleton and shape keys applied, transform baked in.
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        c = bpy.data.objects.new("part", me)
        bpy.context.scene.collection.objects.link(c)
        solid.append(c)
    for o in new:
        bpy.data.objects.remove(o)
    bpy.context.scene.frame_set(now)
    if not solid:
        raise ValueError("there is no solid thing in the file")
    bpy.context.view_layer.update()
    for o in _stage(solid):
        log(f"models: left out a floor or backdrop ({len(o.data.polygons)} faces)")
        solid.remove(o)
        bpy.data.objects.remove(o)
    _tame(solid)
    lo, hi = _box(solid)
    if max(hi - lo) <= 0 or not all(math.isfinite(v) for v in (*lo, *hi)):
        raise ValueError("the model has no size")
    if len(solid) > 1:
        with bpy.context.temp_override(active_object=solid[0], selected_editable_objects=solid, object=solid[0], selected_objects=solid):
            bpy.ops.object.join()
    o = solid[0]
    o.data.transform(Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
    if len(o.data.polygons) > MOST_FACES:
        m = o.modifiers.new("Lighter", "DECIMATE")
        m.ratio = MOST_FACES / len(o.data.polygons)
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        o.modifiers.clear()
        o.data = me
    for c in list(o.users_collection):
        c.objects.unlink(o)
    o.name = f"model_{os.path.basename(key)[:20]}"
    o.data.update()
    _masters[key] = o
    return o


def extent(o):
    pts = [Vector(c) for c in o.bound_box]
    return Vector(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))


def bring(m, long=None, tall=None, front=0.0, loc=(0, 0, 0), turn=0.0, coll=None, label=None, tilt=(0, 0)):
    """Puts a found model in the scene. m: a row from shelf.search, or a .glb path.
    long: its real length in metres (the longer side of its base); tall: or its real height.
    front: degrees that turn the model's own front to -Y (see `sheet`); turn: then which way it faces."""
    path = m if isinstance(m, str) else shelf.fetch(m)
    src = load(path, None if isinstance(m, str) else m["uid"])
    d = extent(src)
    k = tall / max(d.z, 1e-6) if tall else (long / max(d.x, d.y, 1e-6) if long else 1.0)
    o = bpy.data.objects.new(label or (os.path.basename(m)[:20] if isinstance(m, str) else m["name"][:40]), src.data)
    o.scale = (k,) * 3
    o.location = loc
    o.rotation_mode = "XYZ"
    o.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(front + turn))
    (coll or bpy.context.scene.collection).objects.link(o)
    if not isinstance(m, str):
        o["asset"] = m["uid"]
        USED[m["uid"]] = shelf.credit(m)
    return o


def _plain_steel(parts):
    """Recover unassigned surfaces in predominantly metal exploded models.
    Only touch an importer's anonymous white fallback, never authored maps or paint."""
    import re

    mats = {m for o in parts for m in o.data.materials if m and m.node_tree}
    shaders = [(m, b) for m in mats for b in m.node_tree.nodes if b.type == "BSDF_PRINCIPLED"]
    metals = [b for _, b in shaders if not b.inputs["Metallic"].links and b.inputs["Metallic"].default_value >= 0.5]
    if len(metals) < max(3, len(shaders) * 0.6):
        return
    for m, b in shaders:
        if not re.fullmatch(r"material_\d+(?:\.\d+)?", m.name, re.I):
            continue
        color, metal, rough = (b.inputs[k] for k in ("Base Color", "Metallic", "Roughness"))
        if (any(i.links for i in (color, metal, rough, b.inputs["Normal"]))
                or min(color.default_value) < 0.999 or metal.default_value > 0.01):
            continue
        color.default_value = (0.34, 0.36, 0.38, 1)
        metal.default_value = 0.92
        rough.default_value = 0.26


def bring_apart(m, long=None, tall=None, front=0.0, coll=None, label=None, amount=0.9):
    """The model as its separate pieces, for an exploded view. Each piece carries, in `apart`, how far
    and which way it moves off along the longest axis of the whole."""
    path = m if isinstance(m, str) else shelf.fetch(m)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, loglevel=50)
    new = [o for o in bpy.data.objects if o not in before]
    helper = {o.name for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.objects}
    bpy.context.view_layer.update()
    parts = [o for o in new if o.type == "MESH" and o.name not in helper and o.data.polygons]
    for o in _stage(parts):
        parts.remove(o)
    if len(parts) < 3:
        for o in new:
            bpy.data.objects.remove(o)
        raise ValueError(f"the model has only {len(parts)} separate piece(s)")
    _plain_steel(parts)
    _tame(parts)
    lo, hi = _box(parts)
    mid, d = (lo + hi) / 2, hi - lo
    k = tall / d.z if tall else (long / max(d.x, d.y) if long else 1.0)
    spin = Matrix.Rotation(math.radians(front), 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector((mid.x, mid.y, lo.z)))
    axis = max(range(3), key=lambda i: d[i])
    way = Vector([1.0 if i == axis else 0.0 for i in range(3)])
    out = []
    for i, o in enumerate(parts):
        w = spin @ o.matrix_world
        me = o.data.copy()
        me.transform(w)
        a, b = _box([o])
        off = (spin.to_3x3() @ (way * ((a + b) / 2 - mid)[axis])) * amount
        c = bpy.data.objects.new(f"{label or 'part'} {i + 1}", me)
        c["apart"] = list(off)
        (coll or bpy.context.scene.collection).objects.link(c)
        out.append(c)
    for o in new:
        bpy.data.objects.remove(o)
    if not isinstance(m, str):
        USED[m["uid"]] = shelf.credit(m)
        for c in out:
            c["asset"] = m["uid"]
    return out


def polish(parts):
    """Break up a strip light on plain metal. Keep the maker's roughness maps where there are any."""
    from .materials import Net

    for mat in {m for o in parts for m in o.data.materials if m and m.node_tree}:
        for b in list(mat.node_tree.nodes):
            if b.type != "BSDF_PRINCIPLED":
                continue
            metal, rough = b.inputs["Metallic"], b.inputs["Roughness"]
            if metal.links or metal.default_value < 0.5 or rough.links or rough.default_value > 0.6:
                continue
            n = Net(mat.node_tree)
            r = rough.default_value
            n.put(rough, n.ramp(n.noise(n.objvec(), 18, 3), 0.28, 0.72, max(0.035, r - 0.02), r + 0.045))


def known(*want, limit=None):
    """Models that have been looked at and found good, by what they are for (library/known.json)."""
    import json

    with open(os.path.join(os.path.dirname(__file__), "..", "library", "known.json"), encoding="utf-8") as fh:
        out = [k for k in json.load(fh) if all(w in k["for"] or w == k["name"] for w in want)]
    return out[:limit]


def stock(k, coll, turn=0):
    """A known model at its real size with that size baked in, for placing many of. Returns the object
    and its (width, depth, height)."""
    src = load(shelf.fetch(k["model"]), k["model"]["uid"])
    d = extent(src)
    me = src.data.copy()
    me.transform(Matrix.Rotation(math.radians(k["front"] + turn), 4, "Z") @ Matrix.Scale(k["long"] / max(d.x, d.y), 4))
    o = bpy.data.objects.new(k["name"], me)
    o["asset"] = k["model"]["uid"]
    coll.objects.link(o)
    USED[k["model"]["uid"]] = shelf.credit(k["model"])
    return o, extent(o)


def fetch_all(ks):
    """Downloads several known models side by side; returns those that could be had."""
    from concurrent.futures import ThreadPoolExecutor

    def one(k):
        try:
            shelf.fetch(k["model"])
            return k
        except Exception as e:
            log(f"models: {k['name']} not available ({e})")

    with ThreadPoolExecutor(4) as ex:
        return [k for k in ex.map(one, ks) if k]


def lit_windows(o, share, power=5.0):
    """Night: lights some windows of a building that has them only in its picture. Dark glass on an
    upright wall is a window; each room-sized cell is on or off, and has its own colour."""
    from .materials import Net

    for i, m in enumerate(o.data.materials):
        if m is None or m.node_tree is None:
            continue
        m = o.data.materials[i] = m.copy()
        b = next((x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"), None)
        if b is None or not b.inputs["Base Color"].links:
            continue
        n = Net(m.node_tree)
        lum = n.n("ShaderNodeRGBToBW", Color=b.inputs["Base Color"].links[0].from_socket).outputs[0]
        geo_ = m.node_tree.nodes.new("ShaderNodeNewGeometry")
        up = n.math("ABSOLUTE", n.n("ShaderNodeSeparateXYZ", Vector=geo_.outputs["True Normal"]).outputs[2])
        cell = n.n("ShaderNodeVectorMath", {"operation": "SNAP"})
        n.put(cell.inputs[0], m.node_tree.nodes.new("ShaderNodeTexCoord").outputs["Object"])
        cell.inputs[1].default_value = (3.1, 3.1, 3.4)
        dice = n.n("ShaderNodeTexWhiteNoise", Vector=cell.outputs[0])
        on = n.math("MULTIPLY", n.math("LESS_THAN", dice.outputs["Value"], share), n.math("MULTIPLY", n.ramp(lum, 0.085, 0.03), n.math("LESS_THAN", up, 0.35)))
        n.put(b.inputs["Emission Color"], n.mix(n.ramp(n.n("ShaderNodeSeparateColor", Color=dice.outputs["Color"]).outputs[1], 0.6, 0.8), "#FFB061", "#DCE6FF"))
        n.put(b.inputs["Emission Strength"], n.math("MULTIPLY", on, power))


def forget():
    _masters.clear()
    USED.clear()


def sheet(path, out, width=1280):
    """One picture of the model from four sides, to judge it and find its front. Left to right it has
    been turned by 0, 90, 180 and 270 degrees; `front` is the turn of the one that faces the camera."""
    from . import light, render

    o = load(path)
    d = extent(o)
    r = math.hypot(d.x, d.y) / 2 * 1.04
    k = 1 / max(r, d.z * 0.5, 1e-6)
    copies = []
    for i in range(4):
        c = bpy.data.objects.new(f"side {i}", o.data)
        c.scale = (k,) * 3
        c.location = ((i - 1.5) * 2.1, 0, -d.z * k / 2)
        c.rotation_euler.z = math.radians(90 * i)
        bpy.context.scene.collection.objects.link(c)
        copies.append(c)
    cam = bpy.data.objects.new("look", bpy.data.cameras.new("look"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", 8.4
    a = math.radians(14)
    cam.location, cam.rotation_euler = (0, -20 * math.cos(a), 20 * math.sin(a)), (math.pi / 2 - a, 0, 0)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    w = light.world()
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.32, 0.33, 0.35, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    s = light.sun(210, 45, 3.0, "#FFFFFF", 4.0)
    render.configure(width, round(width * 0.27), 30, 1, "preview", samples=16, motion_blur=False)
    bpy.context.scene.render.resolution_percentage = 100
    took = render.still(out, 1)
    for x in (*copies, cam, s):
        bpy.data.objects.remove(x)
    return {"faces": len(o.data.polygons), "size": [round(v, 4) for v in d], "materials": len(o.data.materials), "seconds": took}
