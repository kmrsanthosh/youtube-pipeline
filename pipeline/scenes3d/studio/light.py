"""Lighting. Light starts from black: every lamp has a reason (a window, a lamp in the room, a rim
that separates someone from the dark), and the shadow side is left to show shape.

Schemes: `rig()` for a subject; `sky()` for outdoors; `window_light()` and `practical()` inside.
"""
import math

import bpy
from mathutils import Vector

from . import assets
from .core import empty, kelvin, lin, look_at, new_object
from .materials import Net

WARM, NEUTRAL, COOL, TEAL, SODIUM = kelvin(3000), kelvin(5200), kelvin(7800), lin("#2FA6A0")[:3], lin("#FF8A2A")[:3]


def _colour(c):
    if isinstance(c, (int, float)):
        return kelvin(c)
    return lin(c)[:3]


def lamp(kind, name, loc, target=None, energy=100, size=1.0, color=5200, size_y=None, spot=45, blend=0.4, only=None, coll=None, spread=None):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = energy, _colour(color)
    if kind == "AREA":
        d.size = size
        if size_y:
            d.shape, d.size_y = "RECTANGLE", size_y
        if spread:
            d.spread = math.radians(spread)
    elif kind == "SUN":
        d.angle = math.radians(size)
    else:
        d.shadow_soft_size = size
    if kind == "SPOT":
        d.spot_size, d.spot_blend = math.radians(spot), blend
    o = new_object(name, d, coll, loc)
    if target is not None:
        look_at(o, target)
    if kind == "AREA":
        o.visible_camera = o.visible_transmission = False  # not even through a window pane
    if only:  # this lamp touches these objects only (light linking)
        c = bpy.data.collections.new(name + "_only")
        for x in only:
            c.objects.link(x)
        o.light_linking.receiver_collection = c
    return o


def world(color="#050608", strength=1.0):
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    if w.node_tree is None:
        w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin(color), strength
    return w


def sky(name, strength=1.0, turn=0.0, res="2k", tint=None, sat=1.0, seen=1.0, fallback=("#7FA0BE", "#D8D2C4"), below=None):
    """A photographed sky lights the scene. seen: how bright the camera sees it, against its light.
    below: the haze under the horizon, for scenes high in the air, where the photograph has nothing."""
    w = world()
    n = Net(w.node_tree)
    bg = w.node_tree.nodes["Background"]
    path = assets.hdri(name, res)
    co = n.t.nodes.new("ShaderNodeTexCoord")
    if path:
        mp = n.n("ShaderNodeMapping", Vector=co.outputs["Generated"])
        mp.inputs["Rotation"].default_value[2] = math.radians(turn)
        t = n.n("ShaderNodeTexEnvironment", Vector=mp.outputs[0])
        t.image = bpy.data.images.load(path, check_existing=True)
        col = t.outputs[0]
    else:
        up = n.n("ShaderNodeSeparateXYZ", Vector=co.outputs["Generated"])
        col = n.mix(n.ramp(up.outputs[2], -0.02, 0.5), fallback[1], fallback[0])
    if sat != 1:
        col = n.n("ShaderNodeHueSaturation", Saturation=sat, Color=col).outputs[0]
    if tint:
        col = n.mix(1.0, col, tint, "MULTIPLY")
    if below:
        h = n.n("ShaderNodeSeparateXYZ", Vector=co.outputs["Generated"]).outputs[2]
        col = n.mix(n.ramp(h, 0.09, -0.01), col, tuple(x / max(strength, 1e-3) for x in lin(below)[:3]))
    n.put(bg.inputs[0], col)
    if seen != 1:
        lp = n.t.nodes.new("ShaderNodeLightPath")
        n.put(bg.inputs[1], n.math("MULTIPLY", strength, n.math("ADD", 1.0, n.math("MULTIPLY", n.math("MAXIMUM", lp.outputs["Is Camera Ray"], lp.outputs["Is Transmission Ray"]), seen - 1))))
    else:
        bg.inputs[1].default_value = strength
    return w


def sun(azimuth=135, height=25, energy=4.0, color=None, soft=0.6):
    """azimuth: where the light comes FROM, in degrees clockwise from +Y. Low suns are warm."""
    a, h = math.radians(azimuth), math.radians(height)
    d = Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h)))
    k = color or max(2300, min(5600, 2300 + height * 95))
    return lamp("SUN", "Sun", d * 50, (0, 0, 0), energy, soft, k)


SCHEMES = {
    # key, fill, rim as (energy factor, colour); key side and height in degrees; key softness
    "low key": dict(key=(1.0, 3200), fill=(0.02, 7800), rim=(0.9, 7800), side=58, up=38, soft=0.6),
    "high key": dict(key=(1.0, 5200), fill=(0.55, 5600), rim=(0.5, 5600), side=35, up=42, soft=2.2),
    "three point": dict(key=(1.0, 4300), fill=(0.16, 6500), rim=(0.8, 6500), side=42, up=36, soft=1.2),
    "teal orange": dict(key=(1.0, "#FF9A4A"), fill=(0.05, "#1F8E8C"), rim=(1.3, "#2FA6A0"), side=62, up=30, soft=0.7),
    "red gel": dict(key=(1.0, "#FF2A14"), fill=(0.0, 5000), rim=(0.6, "#FF5A2A"), side=75, up=25, soft=0.5),
    "silhouette": dict(key=(0.0, 5000), fill=(0.015, 7800), rim=(2.6, 6800), side=30, up=30, soft=0.5),
    "top light": dict(key=(1.0, 4000), fill=(0.02, 7000), rim=(0.35, 7000), side=5, up=84, soft=0.9),
}


def rig(target, cam_loc, scheme="low key", power=100.0, distance=2.6, flip=1, coll=None, rim_only=None):
    """Lights a subject relative to the camera. flip: +1 puts the key on the camera's left, -1 right."""
    s = SCHEMES[scheme]
    t = Vector(target)
    view = Vector(cam_loc) - t
    base = math.atan2(view.y, view.x)
    out = {}

    def at(side, up, dist):
        a, u = base + math.radians(side), math.radians(up)
        return t + Vector((math.cos(a) * math.cos(u), math.sin(a) * math.cos(u), math.sin(u))) * dist

    if s["key"][0]:
        out["key"] = lamp("AREA", "Key", at(-flip * s["side"], s["up"], distance), t, power * s["key"][0], s["soft"], s["key"][1], coll=coll)
    if s["fill"][0]:
        out["fill"] = lamp("AREA", "Fill", at(flip * 50, 15, distance * 1.5), t, power * s["fill"][0] * 2, 2.6, s["fill"][1], coll=coll)
    if s["rim"][0]:
        out["rim"] = lamp("AREA", "Rim", at(180 - flip * 32, 42, distance), t, power * s["rim"][0], 0.5, s["rim"][1], only=rim_only, coll=coll)
    return out


def window_light(centre, size, inward, energy=350, color=6500, shaft=0.0, coll=None):
    """Daylight through an opening: a large soft lamp just outside it, and optionally a sun beam."""
    c, i = Vector(centre), Vector(inward).normalized()
    o = lamp("AREA", "Window", c - i * 0.25, c + i, energy, size[0], color, size[1], coll=coll, spread=150)
    if shaft:
        side = Vector((-i.y, i.x, 0))
        lamp("SPOT", "Shaft", c - i * 7 + side * 2.6 + Vector((0, 0, 5.2)), c + Vector((0, 0, -0.2)), shaft * 1000, 0.08, 4200, spot=36, blend=0.15, coll=coll)
    return o


def practical(loc, energy=25, color=2700, radius=0.035, coll=None):
    """The bulb of a lamp that is in the picture."""
    return lamp("POINT", "Practical", loc, None, energy, radius, color, coll=coll)


def not_in(mirrors):
    """A lamp outside the picture must not show in a dark mirror as a bright spot that nothing explains."""
    if not mirrors:
        return
    c = bpy.data.collections.new("No lamps in it")
    for o in mirrors:
        c.objects.link(o)
    for x in c.collection_objects:
        x.light_linking.link_state = "EXCLUDE"
    for o in bpy.context.scene.objects:
        if o.type == "LIGHT" and o.light_linking.receiver_collection is None:
            o.light_linking.receiver_collection = c
        elif o.type == "MESH" and o.data.materials and all(m and m.name.startswith("emit") for m in o.data.materials):
            for x in [o, *(o.parent.children if o.parent else ())]:
                if x.type == "MESH":
                    x.visible_glossy = x.visible_transmission = False  # both: the silver lies behind glass. The lamp still gives the shine on the table


def catchlight(people, eye, subject, color=5200):
    """A small softbox just off the lens. Keep its reflection out of shoes and glasses."""
    eyes = [p.parts["eyes"] for p in people if "eyes" in p.parts]
    if not eyes:
        return
    # A shoulder in front of the camera can be much nearer than the face in focus.
    near = min((p.head() for p in people), key=lambda h: (h - subject).length)
    d = max(0.25, (eye - near).length)
    side = (near - eye).cross(Vector((0, 0, 1))).normalized()
    at = eye - side * (0.09 * d) - Vector((0, 0, 0.16 * d))
    glint = lamp("AREA", "Eyes", at, near, 2.4 * d * d, 0.115 * d, color, size_y=0.075 * d, only=eyes)
    glint.visible_diffuse = False
    glint.data.use_shadow = False


def _before(p, eye, off=45):
    """Where the lamp of a face hangs: (the head, the way to the lamp). It is `off` degrees or more beside the
    lens, on the side the face is turned to, so that the cheek nearer to the camera falls into shadow. A bowed
    head gets it lower."""
    from . import core

    head, up = p.head(), (p.rig.matrix_world.to_3x3() @ p.rig.pose.bones["mixamorig:Head"].matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
    look = p.rig.matrix_world.to_3x3() @ Vector((0, -1, 0))
    if "eyes" in p.parts:
        lo, hi = core.bbox([p.parts["eyes"]])
        look = (lo + hi) / 2 - head
    look = (look - up * look.dot(up)).normalized()
    lens = math.atan2(eye.y - head.y, eye.x - head.x)
    turn = (math.atan2(look.y, look.x) - lens + math.pi) % (2 * math.pi) - math.pi
    a = lens + math.copysign(math.radians(off) + 0.4 * max(0.0, abs(turn) - math.radians(60)), turn)
    h = max(math.radians(6), min(math.radians(42), math.radians(34) + 0.6 * math.asin(max(-1.0, min(1.0, look.z)))))
    return head, Vector((math.cos(a) * math.cos(h), math.sin(a) * math.cos(h), math.sin(h)))


def face_key(p, eye, color=5200, power=14.0, far=1.9, also=()):
    """The one lamp a person is seen by. Its cone closes towards the knees, so the face stays the brightest
    thing. also: what else it falls on (the floor, a table), where the person then throws a shadow."""
    from . import check

    head, way = _before(p, eye, 62)
    hit, gap, _ = check.cast(head + way * 0.3, way, far, bpy.context.evaluated_depsgraph_get())
    if hit is not None:  # something stands there: hang it nearer
        far = max(0.6, 0.15 + gap)
    return lamp("AREA", "Key", head + way * far, head - Vector((0, 0, 0.08)), power * 0.72 * (far / 1.9) ** 2, 0.76 * far / 1.9, color, only=[*p.everything(), *also], spread=75)


def sunbeam(p, eye, color, power, blockers):
    """A shaft of low sun that falls on a face from the side, as from a window outside the picture. Walls and
    shelves don't stop it, only blockers do. The mist of a room is too thin to show it, so a tube that only
    adds light is drawn along it."""
    from . import geo

    head, way = _before(p, eye, 78)
    aim = head - Vector((0, 0, 0.12))
    o = lamp("SPOT", "Sunbeam", aim + way * 14, aim, power, 0.05, color, spot=3.6, blend=0.3)
    o.visible_volume_scatter = False  # the tube shows the shaft, without the noise
    c = bpy.data.collections.new("Sunbeam_stops")
    for x in blockers:
        c.objects.link(x)
    o.light_linking.blocker_collection = c
    m, n, glow = glow_material("Sunbeam haze")
    z = n.n("ShaderNodeSeparateXYZ", Vector=n.objvec()).outputs[2]
    g = n.t.nodes.new("ShaderNodeNewGeometry").outputs
    soft = n.math("POWER", n.math("ABSOLUTE", n.n("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, i0=g["Normal"], i1=g["Incoming"]).outputs["Value"]), 2.5)
    streak = n.ramp(n.noise(n.objvec(5, 5, 0.25), 1.0, 3), 0.25, 0.75, 0.55, 1.2)
    glow(_colour(color), n.math("MULTIPLY", n.math("MULTIPLY", soft, streak), n.math("MULTIPLY", n.ramp(z, 0.25, 1.3), power * 8e-6)))
    tube = geo.cyl("Sunbeam haze", 0.40, 12, (0, 0, 0), m, seg=64, edge=0)
    tube.location, tube.rotation_euler = aim, way.to_track_quat("Z", "Y").to_euler()
    tube["haze"] = True
    tube.visible_shadow = tube.visible_diffuse = tube.visible_glossy = tube.visible_transmission = False
    return o


def glow_material(name):
    """A material that only adds light to what is behind it: (it, its nodes, how to finish it)."""
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    try:  # Never spend light samples on glow visible only to the lens.
        m.cycles.emission_sampling = "NONE"
    except (AttributeError, TypeError, ValueError):
        pass
    n = Net(m.node_tree)

    def glow(tint, strength):
        lit = n.n("ShaderNodeEmission", Color=tint, Strength=strength)
        n.put(m.node_tree.nodes["Material Output"].inputs["Surface"], n.n("ShaderNodeAddShader", i0=n.n("ShaderNodeBsdfTransparent"), i1=lit))

    return m, n, glow


def _haze_sheet(size, corners, loc, view):
    """A sheet that only adds light: (it, its nodes, how to finish it)."""
    me = bpy.data.meshes.new("Mist")
    me.from_pydata([tuple(c * size for c in p) for p in corners], [], [(0, 1, 2, 3)])
    o = new_object("Mist", me, loc=loc)
    o.rotation_euler.z = math.atan2(-view.x, view.y)
    o["haze"] = True
    o.visible_shadow = o.visible_diffuse = o.visible_transmission = False
    m, n, glow = glow_material("Stage haze")
    me.materials.append(m)
    return o, n, glow


def _glow(n, x, z, reach, power, left, right, depth):
    """Mist as it looks round two lamps, one on either side: thick near each, thin between them, and
    never in patches. x, z: the sheet's own axes. Returns (tint, strength)."""
    lobes = []
    for at in (-1.07, 1.07):
        dx, dz = n.math("DIVIDE", n.math("SUBTRACT", x, at), reach[0]), n.math("DIVIDE", z, reach[1])
        lobes.append(n.math("EXPONENT", n.math("MULTIPLY", n.math("ADD", n.math("MULTIPLY", dx, dx), n.math("MULTIPLY", dz, dz)), -1.0)))
    both = n.math("ADD", *lobes)
    edge = n.ramp(n.math("ABSOLUTE", x), 2.0, 2.95, 1, 0)
    # Slice the same turbulent field at different depths. Stretch it along the floor.
    coord = n.n("ShaderNodeCombineXYZ", X=x, Y=n.math("MULTIPLY", z, 1.95), Z=depth)
    drift = n.ramp(n.noise(coord, 1.3, 3, 0.45, 0.5), 0.22, 0.78, 0.62, 1.28)
    return n.mix(n.math("DIVIDE", lobes[1], n.math("MAXIMUM", both, 1e-4)), left, right), n.math("MULTIPLY", n.math("MULTIPLY", both, edge), n.math("MULTIPLY", drift, power))


def against_the_light(centre, eye, size, color, shapes=()):
    """Turns a lit scene into dark shapes before a glow: everything that shines from the camera's side is taken down
    to almost nothing, the edges from behind stay, and a soft light hangs in the air behind the subject.
    shapes: the objects that are to be dark. The lamps and the sun of a place go on shining, but not on them."""
    view = centre - eye
    view.z = 0
    view.normalize()
    big = max(1.0, size.x, size.y, size.z)
    bpy.context.view_layer.update()  # the lamps of a place hang in their shades
    dark = None
    if shapes:
        dark = bpy.data.collections.new("In the dark")
        for x in shapes:
            dark.objects.link(x)
        for x in dark.collection_objects:
            x.light_linking.link_state = "EXCLUDE"
    for o in [o for o in bpy.context.scene.objects if o.type == "LIGHT"]:
        if o.data.type == "SUN" or o.name.startswith(("Practical", "Shaft")):
            before = (o.matrix_world.translation - centre).dot(view) < 0.6 * big
            if dark and not o.light_linking.receiver_collection and (o.data.type == "SUN" or before):
                o.light_linking.receiver_collection = dark
            if before and o.data.type != "SUN":
                o.data.energy *= 0.22  # the near half of the place sinks into the dark, so that the eye goes to the glow
        elif (o.matrix_world.translation - centre).dot(view) < 0.15 * big or o.name.startswith(("Eyes", "Lamp above", "Fill", "Front fill")):
            o.data.energy *= 0.035
        elif o.name.startswith(("Edge", "Rim")):
            o.data.energy *= 1.5
    at = centre + view * big * 1.35 + Vector((0, 0, 0.12 * size.z))
    o, n, glow = _haze_sheet(big, ((-3, 0, -2), (3, 0, -2), (3, 0, 2), (-3, 0, 2)), at, view)
    x, _, z = n.n("ShaderNodeSeparateXYZ", Vector=n.objvec(1 / big, 1 / big, 1 / big)).outputs
    far = lambda q, reach: n.math("POWER", n.math("DIVIDE", q, reach), 2.0)
    sun = n.math("EXPONENT", n.math("MULTIPLY", n.math("ADD", far(n.math("ABSOLUTE", x), 0.62), far(n.math("ABSOLUTE", z), 0.52)), -1.0))
    wide = n.math("EXPONENT", n.math("MULTIPLY", n.math("ADD", far(n.math("ABSOLUTE", x), 1.35), far(n.math("ABSOLUTE", z), 0.95)), -1.0))
    drift = n.ramp(n.noise(n.n("ShaderNodeCombineXYZ", X=x, Y=n.math("MULTIPLY", z, 2.0), Z=3.0), 1.4, 3, 0.45, 0.5), 0.22, 0.78, 0.7, 1.2)
    floor = n.n("ShaderNodeSeparateXYZ", Vector=n.n("ShaderNodeNewGeometry").outputs["Position"]).outputs["Z"]
    k = n.math("MULTIPLY", n.math("ADD", n.math("MULTIPLY", sun, 0.55), n.math("MULTIPLY", wide, 0.20)), n.math("MULTIPLY", drift, n.ramp(floor, 0.0, 0.22 * big)))
    glow(_colour(color), k)
    lamp("AREA", "Backlight", centre + view * big * 1.7 + Vector((0, 0, 0.75 * big)), centre, 46 * big * big, big * 1.1, color)


def ground_mist(t, view, size, left, right):
    """Mist on the floor, seen from above: two thin layers that slide over each other when the camera turns."""
    for up, power in ((0.03, 0.05), (0.32, 0.035)):
        o, n, glow = _haze_sheet(size, ((-3, -2.4, 0), (3, -2.4, 0), (3, 2.4, 0), (-3, 2.4, 0)), Vector((t.x, t.y, up)), view)
        o.visible_glossy = False
        x, y, _ = n.n("ShaderNodeSeparateXYZ", Vector=n.objvec(1 / size, 1 / size, 1 / size)).outputs
        tint, strength = _glow(n, x, y, (0.65, 1.1), power * 1.4, left, right, up / size)
        glow(tint, n.math("MULTIPLY", strength, n.ramp(n.math("ABSOLUTE", y), 1.4, 2.35, 1, 0)))


def stage_mist(t, view, size, left, right, front):
    """Backlit mist at three depths: two banks behind the subject that slide past each other when the
    camera goes round, and a low wisp before its feet (`front`: how far it reaches towards the lens).
    The camera sees light added along the ray, with no volume to sample on every bounce. Every bank thins
    out to nothing above the floor, so that no line shows where they meet."""
    for depth, height, reach, power, high in ((1.55 * size, 0.02, (1.1, 0.78), 0.065, 0.14), (0.74 * size, -0.22, (0.84, 0.46), 0.044, 0.14), (-front, 0.0, (1.4, 0.8), 0.022, 0.12)):
        o, n, glow = _haze_sheet(size, ((-3, 0, -2), (3, 0, -2), (3, 0, 2), (-3, 0, 2)), t + view * depth + Vector((0, 0, size * height)), view)
        x, _, z = n.n("ShaderNodeSeparateXYZ", Vector=n.objvec(1 / size, 1 / size, 1 / size)).outputs
        tint, strength = _glow(n, x, z, reach, power, left, right, depth / size)
        floor = n.n("ShaderNodeSeparateXYZ", Vector=n.n("ShaderNodeNewGeometry").outputs["Position"]).outputs["Z"]
        rise = n.ramp(floor, 0, size * high)
        if depth < 0:
            o.visible_glossy = False
            rise = n.math("MULTIPLY", rise, n.ramp(floor, size * 0.16, size * 0.5, 1, 0))
        elif depth > size:
            # A broad soft reflection of the two sources through the far bank.
            # Limit it to glossy rays so the mist never burns out in direct view.
            reflected = n.n("ShaderNodeLightPath").outputs["Is Glossy Ray"]
            across = n.math("SUBTRACT", n.math("ABSOLUTE", x), 1.07)
            falloff = n.math("EXPONENT", n.math("MULTIPLY", n.math("MULTIPLY", across, across), -16))
            boost = n.math("MULTIPLY_ADD", n.math("MULTIPLY", reflected, falloff), 3.5, 1)
            strength = n.math("MULTIPLY", strength, boost)
        glow(tint, n.math("MULTIPLY", strength, rise))

    # A low wedge of haze, starting on the floor behind the action. Its projected
    # depth overlaps both upright banks even as the camera comes down to eye level.
    corners = ((-3, 0, 0), (3, 0, 0), (3, 1.65, 0.42), (-3, 1.65, 0.42))
    o, n, glow = _haze_sheet(size, corners, Vector((t.x, t.y, 0)), view)
    o.visible_glossy = False
    x, y, _ = n.n("ShaderNodeSeparateXYZ", Vector=n.objvec(1 / size, 1 / size, 1 / size)).outputs
    tint, strength = _glow(n, x, n.math("SUBTRACT", y, 0.9), (1.15, 0.65), 0.072, left, right, 3.1)
    fade = n.math("MULTIPLY", n.ramp(y, 0, 0.6), n.ramp(y, 1.1, 1.64, 1, 0))
    glow(tint, n.math("MULTIPLY", strength, fade))


def haze(lo, hi, density=0.02, anisotropy=0.45, color="#FFFFFF", noise=0.0):
    """Air you can see: a box of thin mist, so beams and depth show."""
    lo, hi = Vector(lo), Vector(hi)
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new("Haze")
    bm.to_mesh(me)
    bm.free()
    o = new_object("Haze", me, None, (lo + hi) / 2)
    o.scale = hi - lo
    o["haze"] = True
    o.display_type = "WIRE"
    m = bpy.data.materials.new("Haze")
    if m.node_tree is None:
        m.use_nodes = True
    n = Net(m.node_tree)
    out = m.node_tree.nodes["Material Output"]
    m.node_tree.nodes.remove(m.node_tree.nodes["Principled BSDF"])
    v = n.n("ShaderNodeVolumeScatter", Color=color, Density=density, Anisotropy=anisotropy)
    if noise:
        f = n.noise(n.objvec(*(hi - lo)), 0.35, 4)
        n.put(v.inputs["Density"], n.math("MULTIPLY", density, n.ramp(f, 0.35, 0.7, 1 - noise, 1 + noise)))
    n.put(out.inputs["Volume"], v.outputs[0])
    me.materials.append(m)
    return o


def air(haze=0.0, haze_color="#B4C2CE", haze_near=100, haze_far=1500):
    """Aerial perspective: every surface fades toward the colour of the air with its distance from the
    camera. It is part of the surfaces, not painted over the picture: a picture has one distance per pixel,
    so ridges got outlines and thin clouds broke up. Call it once everything is in the scene."""
    if not haze:
        return
    g = bpy.data.node_groups.get("Air")
    if g is None:
        g = bpy.data.node_groups.new("Air", "ShaderNodeTree")
        g.interface.new_socket("Shader", in_out="INPUT", socket_type="NodeSocketShader")
        g.interface.new_socket("Shader", in_out="OUTPUT", socket_type="NodeSocketShader")
    g.nodes.clear()
    n = Net(g)
    d = n.math("MULTIPLY", n.math("SUBTRACT", g.nodes.new("ShaderNodeCameraData").outputs["View Distance"], haze_near), 1.1 / haze_far)
    f = n.math("MULTIPLY", n.math("SUBTRACT", 1.0, n.math("EXPONENT", n.math("MULTIPLY", n.math("MAXIMUM", d, 0.0), -1.0))), haze, clamp=True)
    seen = g.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"]  # it must not light anything
    mix = g.nodes.new("ShaderNodeMixShader")
    n.put(mix.inputs[0], n.math("MULTIPLY", f, seen))
    n.put(mix.inputs[1], g.nodes.new("NodeGroupInput").outputs[0])
    n.put(mix.inputs[2], n.n("ShaderNodeEmission", Color=haze_color).outputs[0])
    n.put(g.nodes.new("NodeGroupOutput").inputs[0], mix.outputs[0])
    for m in bpy.data.materials:
        t = m.node_tree
        if t is None or m.library or any(w in m.name.lower() for w in ("haze", "cloud", "volume")):
            continue
        for o in [x for x in t.nodes if x.type == "OUTPUT_MATERIAL"]:
            ln = next(iter(o.inputs["Surface"].links), None)
            if ln is None or (ln.from_node.type == "GROUP" and ln.from_node.node_tree == g):
                continue
            src, node = ln.from_socket, t.nodes.new("ShaderNodeGroup")
            node.node_tree = g
            t.links.new(src, node.inputs[0])
            t.links.new(node.outputs[0], o.inputs["Surface"])


def cloud_shadow(size=400, height=120, cover=0.45, seed=0):
    """A sheet the camera never sees, that throws the shadows of passing clouds on a landscape."""
    from . import geo

    m = bpy.data.materials.new("CloudShadow")
    if m.node_tree is None:
        m.use_nodes = True
    n = Net(m.node_tree)
    tr, bs = n.t.nodes.new("ShaderNodeBsdfTransparent"), n.t.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (0, 0, 0, 1)
    mx = n.t.nodes.new("ShaderNodeMixShader")
    f = n.noise(n.objvec(1, 1, 1), 6.0 / size, 6, 0.55)
    n.put(mx.inputs[0], n.ramp(f, 0.52 - cover * 0.1, 0.6, 0, 0.62))
    n.put(mx.inputs[1], tr.outputs[0])
    n.put(mx.inputs[2], bs.outputs[0])
    n.put(n.t.nodes["Material Output"].inputs["Surface"], mx.outputs[0])
    o = geo.box("CloudShadow", (size, size, 0.1), (seed * 37 % 50, 0, height), m, edge=0)
    o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
    return o


def blink(lamp_obj, frame_on, power=None, ramp=6):
    """Fades a lamp in, for reveals where one light after another comes on."""
    d = lamp_obj.data
    p = power or d.energy
    d.energy = 0
    d.keyframe_insert("energy", frame=frame_on)
    d.energy = p
    d.keyframe_insert("energy", frame=frame_on + ramp)


__all__ = [n for n in dir() if not n.startswith("_")] + ["empty"]
