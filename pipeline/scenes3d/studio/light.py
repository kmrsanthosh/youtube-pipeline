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
