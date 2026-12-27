"""Things in a room that the free library lacks, or that need to be exact: chairs people really sit
in, lamps with a bulb where the light comes from, blinds, papers, money, files, an evidence board."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

from . import geo, light
from . import materials as mt
from .core import new_object, rng


def group(name, objs, loc=(0, 0, 0), turn=0.0):
    """Hangs parts on one empty, so the thing moves as one."""
    e = new_object(name, None, objs[0].users_collection[0])
    for o in objs:
        if o.parent is None:
            o.parent = e
    e.location = loc
    e.rotation_euler.z = math.radians(turn)
    e["prop"] = name
    return e


def cushion(name, size, loc, mat, coll=None, puff=0.03, rot=(0, 0, 0)):
    """Upholstery: a soft box whose faces swell and whose edges are piped."""
    o = geo.box(name, size, loc, mat, coll, rot, edge=0)
    b = o.modifiers.new("Round", "BEVEL")
    b.width, b.segments = min(size) * 0.32, 3
    s = o.modifiers.new("Subdivision", "SUBSURF")
    s.levels = s.render_levels = 2
    t = bpy.data.textures.get("puff") or bpy.data.textures.new("puff", "CLOUDS")
    t.noise_scale = 0.35
    d = o.modifiers.new("Puff", "DISPLACE")
    d.texture, d.strength, d.texture_coords = t, puff * 0.5, "GLOBAL"
    return o


def office_chair(loc=(0, 0, 0), turn=0, leather="#241710", coll=None, seat=0.46):
    """A padded swivel chair. The top of its seat is at `seat` metres."""
    lm, st = mt.leather(leather), mt.metal("steel", 0.25)
    p = [cushion("Seat", (0.52, 0.5, 0.12), (0, 0.02, seat - 0.115), lm, coll),
         cushion("Back", (0.5, 0.11, 0.62), (0, 0.27, seat + 0.1), lm, coll, rot=(math.radians(-9), 0, 0)),
         geo.cyl("Stem", 0.028, seat - 0.2, (0, 0.02, 0.09), st, coll), geo.box("Plate", (0.26, 0.24, 0.03), (0, 0.02, seat - 0.14), mt.metal("gunmetal"), coll)]
    for s in (-1, 1):
        p.append(geo.tube("Arm", [(s * 0.27, 0.2, seat + 0.02), (s * 0.31, 0.16, seat + 0.2), (s * 0.31, -0.12, seat + 0.21), (s * 0.27, -0.16, seat - 0.05)], 0.014, st, coll))
        p.append(cushion("Pad", (0.055, 0.28, 0.03), (s * 0.31, 0.02, seat + 0.215), lm, coll, 0.0))
    for i in range(5):
        a = 2 * math.pi * i / 5 + 0.3
        c, s_ = math.cos(a), math.sin(a)
        p.append(geo.tube("Leg", [(0, 0.02, 0.12), (c * 0.15, 0.02 + s_ * 0.15, 0.1), (c * 0.3, 0.02 + s_ * 0.3, 0.075)], 0.016, st, coll))
        p.append(geo.cyl("Castor", 0.03, 0.03, (c * 0.3 - 0.015, 0.02 + s_ * 0.3, 0.032), mt.rubber(), coll, rot=(0, math.radians(90), a)))
    return group("office chair", p, loc, turn)


def plain_chair(loc=(0, 0, 0), turn=0, coll=None, seat=0.46, wood=None, metal_legs=True):
    """A bare interview-room chair: bent tube and two boards."""
    w, st = wood or mt.surface("plywood"), mt.metal("gunmetal", 0.35)
    p = [geo.box("Seat", (0.42, 0.42, 0.022), (0, 0, seat - 0.022), w, coll, edge=0.009), geo.box("Back", (0.42, 0.02, 0.24), (0, 0.235, seat + 0.2), w, coll, rot=(math.radians(-8), 0, 0), edge=0.009)]
    for s in (-1, 1):
        x = s * 0.19
        p.append(geo.tube("Frame", [(x, -0.19, 0.0), (x, -0.19, seat - 0.05), (x, -0.16, seat - 0.032), (x, 0.17, seat - 0.032), (x, 0.205, seat + 0.05), (x, 0.262, seat + 0.42)], 0.011, st, coll, smooth_path=False))
        p.append(geo.tube("Leg", [(x, 0.12, seat - 0.035), (x, 0.22, 0.0)], 0.011, st, coll, smooth_path=False))
    return group("plain chair", p, loc, turn)


def table(size=(1.6, 0.8, 0.75), loc=(0, 0, 0), turn=0, top=None, legs=None, coll=None, thick=0.035, leg=0.05, apron=True):
    w, d, h = size
    top, legs = top or mt.surface("walnut"), legs or top or mt.surface("walnut")
    p = [geo.box("Top", (w, d, thick), (0, 0, h - thick), top, coll, edge=0.006)]
    for x in (-1, 1):
        for y in (-1, 1):
            p.append(geo.box("Leg", (leg, leg, h - thick), (x * (w / 2 - leg), y * (d / 2 - leg), 0), legs, coll))
    if apron:
        for y in (-1, 1):
            p.append(geo.box("Apron", (w - 2.5 * leg, 0.02, 0.09), (0, y * (d / 2 - leg), h - thick - 0.09), legs, coll))
    return group("table", p, loc, turn)


def desk(size=(1.7, 0.8, 0.75), loc=(0, 0, 0), turn=0, wood=None, coll=None):
    """An executive desk: two drawer pedestals, a front panel, brass pulls."""
    w, d, h = size
    wd, br = wood or mt.surface("walnut"), mt.metal("brass", 0.3)
    p = [geo.box("Top", (w, d, 0.04), (0, 0, h - 0.04), wd, coll, edge=0.008), geo.box("Panel", (w - 0.1, 0.025, h - 0.12), (0, -d / 2 + 0.07, 0.06), wd, coll)]
    for s in (-1, 1):
        x = s * (w / 2 - 0.24)
        p.append(geo.box("Pedestal", (0.4, d - 0.1, h - 0.1), (x, 0, 0.05), wd, coll))
        p.append(geo.box("Plinth", (0.36, d - 0.16, 0.05), (x, 0, 0), wd, coll))
        for i, (z, dh) in enumerate(((0.10, 0.25), (0.37, 0.14), (0.53, 0.12))):
            p.append(geo.box("Drawer", (0.36, 0.02, dh - 0.012), (x, d / 2 - 0.045, z), wd, coll, edge=0.004))
            p.append(geo.tube("Pull", [(x - 0.05, d / 2 - 0.035, z + dh / 2), (x - 0.045, d / 2 - 0.01, z + dh / 2), (x + 0.045, d / 2 - 0.01, z + dh / 2), (x + 0.05, d / 2 - 0.035, z + dh / 2)], 0.004, br, coll))
    return group("desk", p, loc, turn)


def bankers_lamp(loc, turn=0, coll=None, on=22, shade="#1E5B40", glow=2700):
    """Brass and green glass. Its bulb is a real lamp, under the shade."""
    br = mt.metal("brass", 0.22)
    g = mt.plastic(shade, 0.12, 0.0, 0.0, sss=0.2)
    p = [geo.lathe("Base", [(0, 0), (0.095, 0), (0.095, 0.012), (0.07, 0.022), (0.02, 0.03), (0.012, 0.04), (0, 0.04)], mat=br, coll=coll),
         geo.tube("Stem", [(0, 0, 0.03), (0, 0.015, 0.15), (0, 0.045, 0.28), (0, 0.02, 0.345), (0, 0, 0.345)], 0.0075, br, coll)]
    # A half-barrel shade, open below.
    pts = [(0.075 * math.cos(math.radians(a)), 0.06 * math.sin(math.radians(a))) for a in range(-8, 190, 9)]
    inner = [(x * 0.93, y * 0.92) for x, y in reversed(pts)]
    sh = geo.prism("Shade", pts + inner, 0.27, (-0.135, 0, 0.315), g, coll, rot=(math.radians(90), 0, math.radians(90)), edge=0.0015, angle=40)
    p.append(sh)
    if on:
        p.append(geo.tube("Bulb", [(-0.09, 0, 0.33), (0.09, 0, 0.33)], 0.011, mt.emit("#FFD29A", 26), coll))
        b = light.lamp("AREA", "Practical", (0, 0, 0.318), (0, 0, 0), on, 0.2, glow, 0.06, coll=coll)
        p.append(b)
    return group("bankers lamp", p, loc, turn)


def pendant(loc, drop=1.0, coll=None, on=60, radius=0.21, color="#26302C", glow=3000, spot=120):
    """A hanging workshop lamp; loc is where the bulb is. It throws a cone, as they do."""
    x, y, z = loc
    p = [geo.lathe("Shade", [(0.035, 0.13), (0.05, 0.11), (0.075, 0.07), (radius, 0), (radius, -0.012), (radius * 0.98, -0.012), (0.07, 0.062), (0.033, 0.10)], (0, 0, 0), mt.paint(color, 0.35, 0.5), coll),
         geo.cyl("Cap", 0.03, 0.06, (0, 0, 0.12), mt.plastic(), coll), geo.tube("Cord", [(0, 0, 0.17), (0, 0, drop)], 0.004, mt.rubber(), coll)]
    if on:
        p.append(geo.sphere("Bulb", 0.032, (0, 0, 0.012), mt.emit("#FFE0B0", 60), coll, 20))
        p[-1].visible_shadow = False
        p.append(light.lamp("SPOT", "Practical", (0, 0, 0.02), (0, 0, -1), on * 4, 0.045, glow, spot=spot, blend=0.35, coll=coll))
    return group("pendant", p, loc)


def sheet(size=(0.21, 0.297), loc=(0, 0, 0), turn=0, lines=True, color="#EFE8DB", coll=None, curl=0.004, seed=0):
    """One sheet of paper that does not lie quite flat."""
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=8, y_segments=11, size=0.5)
    r = rng(seed, "sheet")
    a, b = r.uniform(0, 6), r.uniform(0.6, 1.4)
    for v in bm.verts:
        x, y = v.co.x, v.co.y
        v.co = (x * size[0], y * size[1], 0.0006 + curl * max(0, abs(x) * 2 - 0.55) ** 2 * b * 2 + curl * 0.35 * (1 + math.sin(3 * y + a)) * abs(x))
    o = geo.from_bm("Sheet", bm, mt.paper(color, lines, page=seed % 4 + 1), coll, loc, (0, 0, math.radians(turn)))
    s = o.modifiers.new("Thick", "SOLIDIFY")
    s.thickness = 0.00025
    return o


def papers(loc, n=6, spread=0.12, coll=None, seed=0, turn=0.0, **k):
    """Sheets someone has been working through."""
    r = rng(seed, "papers", loc)
    return [sheet(loc=(loc[0] + r.uniform(-spread, spread), loc[1] + r.uniform(-spread, spread), loc[2] + 0.0012 * i), turn=turn + r.gauss(0, 16), coll=coll, seed=seed * 31 + i, **k) for i in range(n)]


def ream(loc, h=0.05, turn=0, coll=None, seed=0, color="#EAE2D2"):
    """A stack of paper with uneven edges."""
    r = rng(seed, "ream")
    z, out = 0.0, []
    while z < h:
        t = min(h - z, r.uniform(0.004, 0.012))
        o = geo.box("Ream", (0.21, 0.297, t), (r.gauss(0, 0.0035), r.gauss(0, 0.0035), z), mt.paper(color), coll, (0, 0, math.radians(r.gauss(0, 1.4))), edge=0.0008)
        out.append(o)
        z += t
    return group("ream", out, loc, turn)


def folder(loc=(0, 0, 0), turn=0, thick=0.018, color="#B9975E", coll=None, seed=0):
    p = [geo.box("Back", (0.235, 0.315, 0.0014), (0, 0, 0), mt.paper(color, age=0.5), coll, edge=0), geo.box("Pages", (0.21, 0.297, thick), (0.004, 0, 0.0016), mt.paper(), coll, edge=0.0008),
         geo.box("Front", (0.235, 0.31, 0.0014), (0, 0, thick + 0.002), mt.paper(color, age=0.5), coll, (0, math.radians(-0.8), math.radians(0.6)), edge=0)]
    p.append(geo.box("Tab", (0.08, 0.016, 0.0014), (0.05, 0.162, 0.0003), mt.paper(color, age=0.5), coll, edge=0))
    return group("folder", p, loc, turn)


def money(loc, stacks=(3, 2), height=6, coll=None, seed=0, turn=0.0, color="#A9B39A"):
    """Banded bundles of notes. The paper carries only a border and a tone, no real design."""
    r = rng(seed, "money")
    note, band = banknote(color), mt.paper("#C2410C", age=0.1)
    out = []
    for i in range(stacks[0]):
        for j in range(stacks[1]):
            for k in range(max(1, height - r.randrange(0, 3))):
                x, y = (i - (stacks[0] - 1) / 2) * 0.17, (j - (stacks[1] - 1) / 2) * 0.078
                z, t = k * 0.0128, r.gauss(0, 1.6)
                p = (x + r.gauss(0, 0.002), y + r.gauss(0, 0.002), z)
                out.append(geo.box("Notes", (0.156, 0.066, 0.0122), p, note, coll, (0, 0, math.radians(t)), edge=0.0012))
                out.append(geo.box("Band", (0.03, 0.0668, 0.0128), (p[0], p[1], z - 0.0002), band, coll, (0, 0, math.radians(t)), edge=0.001))
    return group("money", out, loc, turn)


@mt.cached
def banknote(color="#A9B39A"):
    m, n, b = mt.blank("banknote")
    g = n.t.nodes.new("ShaderNodeTexCoord").outputs["Generated"]
    s = n.n("ShaderNodeSeparateXYZ", Vector=g)
    ex = n.math("MINIMUM", s.outputs[0], n.math("SUBTRACT", 1.0, s.outputs[0]))
    ey = n.math("MINIMUM", s.outputs[1], n.math("SUBTRACT", 1.0, s.outputs[1]))
    edge = n.math("MINIMUM", n.math("MULTIPLY", ex, 2.35), ey)
    frame = n.math("MULTIPLY", n.math("GREATER_THAN", edge, 0.07), n.math("LESS_THAN", edge, 0.13))
    dx, dy = n.math("MULTIPLY", n.math("SUBTRACT", s.outputs[0], 0.5), 2.35), n.math("SUBTRACT", s.outputs[1], 0.5)
    rad = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", dx, dx), n.math("MULTIPLY", dy, dy)))
    ring = n.math("MULTIPLY", n.math("LESS_THAN", rad, 0.3), 0.55)
    wave = n.n("ShaderNodeTexWave", {"wave_type": "RINGS"}, Scale=9.0, Distortion=6.0, Vector=g)
    k = n.math("MAXIMUM", n.math("MULTIPLY", frame, 0.7), n.math("MAXIMUM", ring, n.math("MULTIPLY", wave.outputs[0], n.math("MULTIPLY", n.math("GREATER_THAN", edge, 0.13), 0.35))))
    top = n.t.nodes.new("ShaderNodeNewGeometry")
    up = n.n("ShaderNodeSeparateXYZ", Vector=top.outputs["Normal"])
    face = n.math("GREATER_THAN", up.outputs[2], 0.7)
    lines = n.n("ShaderNodeTexWave", {"bands_direction": "Z"}, Scale=26.0, Distortion=1.5, Vector=g)
    side = n.mix(n.math("MULTIPLY", lines.outputs[0], 0.4), "#D8D3C0", "#8C8A78")
    c = n.mix(face, side, n.mix(k, color, "#3E4E42"))
    mt.finish(n, b, c, 0.85, n.bump(n.noise(n.objvec(), 200, 4), 0.05, 0.0004), grime=0.2)
    return m


@mt.cached
def bookcloth():
    """Every book its own colour, from muted bindings."""
    m, n, b = mt.blank("bookcloth")
    r = n.t.nodes.new("ShaderNodeObjectInfo").outputs["Random"]
    cr = n.t.nodes.new("ShaderNodeValToRGB")
    cr.color_ramp.interpolation = "CONSTANT"
    cols = ["#4A1F1A", "#23303A", "#5B4A2E", "#2C3B2C", "#6B6357", "#1D1C1E", "#7A3A20", "#3A3F55", "#8A7A58"]
    while len(cr.color_ramp.elements) < len(cols):
        cr.color_ramp.elements.new(0.5)
    for i, (e, c) in enumerate(zip(cr.color_ramp.elements, cols)):
        e.position, e.color = i / len(cols), mt.lin(c)
    n.put(cr.inputs[0], r)
    mt.finish(n, b, cr.outputs[0], 0.75, n.bump(n.noise(n.objvec(), 260, 4), 0.12, 0.0005), edge=0.2, grime=0.35, dust=0.35)
    return m


def books(loc, width, coll=None, seed=0, turn=0.0, height=0.25, depth=0.18, gap=0.12):
    """A row of books leaning on each other, with a gap or two."""
    r = rng(seed, "books", loc)
    x, out = 0.0, []
    while x < width - 0.03:
        if r.random() < gap and x > 0.1:
            x += r.uniform(0.03, 0.14)
            continue
        w, h = r.uniform(0.018, 0.052), height * r.uniform(0.72, 1.0)
        if x + w > width:
            break
        lean = math.radians(r.uniform(3, 9)) if r.random() < 0.08 else 0
        out.append(geo.box("Book", (w, depth * r.uniform(0.85, 1), h), (x + w / 2, r.uniform(-0.012, 0.006), 0), bookcloth(), coll, (0, lean, 0), edge=0.002))
        x += w + (h * math.sin(lean) if lean else 0.001)
    return group("books", out, loc, turn) if out else None


def filing_cabinet(loc=(0, 0, 0), turn=0, drawers=4, color="#5E665F", coll=None, open_drawer=None):
    pm, st = mt.paint(color, 0.42, 0.45), mt.metal("steel", 0.3)
    h = 0.33 * drawers + 0.05
    p = [geo.box("Case", (0.46, 0.62, h), (0, 0, 0), pm, coll, edge=0.006)]
    for i in range(drawers):
        z, out = 0.035 + i * 0.33, -0.3 if i == open_drawer else 0
        p.append(geo.box("Front", (0.42, 0.018, 0.305), (0, -0.318 + out, z), pm, coll, edge=0.005))
        p.append(geo.tube("Handle", [(-0.06, -0.33 + out, z + 0.2), (-0.055, -0.352 + out, z + 0.2), (0.055, -0.352 + out, z + 0.2), (0.06, -0.33 + out, z + 0.2)], 0.005, st, coll))
        p.append(geo.box("Label", (0.075, 0.004, 0.035), (0, -0.329 + out, z + 0.235), mt.paper(), coll, edge=0))
        if out:
            p.append(geo.box("Tray", (0.4, 0.3, 0.24), (0, -0.16, z + 0.01), pm, coll))
            p += [geo.box("File", (0.32, 0.003, 0.23), (0.0, -0.05 - 0.018 * j, z + 0.04), mt.paper("#B9975E"), coll, (math.radians(3), 0, 0), edge=0) for j in range(13)]
    return group("filing cabinet", p, loc, turn)


def blinds(centre, w, h, turn=0.0, tilt=38, coll=None, color="#D8D0C0", slat=0.05, seed=0):
    """A venetian blind: light through it falls in bars."""
    m = mt.paint(color, 0.5, 0.0, grime=0.2, dust=0.3)
    n = int(h / (slat * 0.86))
    one = geo.box("Slat", (w, slat, 0.0016), (0, 0, 0), m, coll, (math.radians(tilt), 0, 0), edge=0)
    r = rng(seed, "blind")
    p = geo.array(one, n, (0, 0, h / n))
    for o in p:
        o.rotation_euler.x += math.radians(r.gauss(0, 1.8))
        o.rotation_euler.y = math.radians(r.gauss(0, 0.12))
    for x in (-w * 0.36, w * 0.36):
        p.append(geo.tube("Tape", [(x, 0.0, 0), (x, 0.0, h)], 0.0022, mt.paper("#CFC5B0"), coll))
    p.append(geo.box("Rail", (w + 0.02, 0.05, 0.04), (0, 0, h), m, coll))
    return group("blinds", p, (centre[0], centre[1], centre[2] - h / 2), turn)


def mug(loc=(0, 0, 0), coll=None, color="#D9D2C4"):
    m = mt.plastic(color, 0.18, 0.0, 0.0)
    p = [geo.lathe("Mug", [(0, 0.004), (0.036, 0.0), (0.04, 0.01), (0.04, 0.092), (0.0385, 0.095), (0.036, 0.092), (0.036, 0.012), (0, 0.01)], mat=m, coll=coll), geo.cyl("Coffee", 0.0358, 0.001, (0, 0, 0.076), mt.water("#120A05", 6), coll, edge=0),
         geo.tube("Ear", [(0.038, 0, 0.075), (0.064, 0, 0.07), (0.064, 0, 0.032), (0.038, 0, 0.024)], 0.0055, m, coll)]
    return group("mug", p, loc, 40)


def telephone(loc=(0, 0, 0), turn=0, coll=None, color="#15161A", lifted=False):
    """A desk telephone of the wired kind."""
    pl = mt.plastic(color, 0.3, 0.1)
    p = [geo.prism("Body", [(-0.1, 0), (0.1, 0), (0.085, 0.075), (0.05, 0.095), (-0.05, 0.095), (-0.085, 0.075)], 0.2, (0, 0.1, 0), pl, coll, (math.radians(90), 0, 0), edge=0.012),
         geo.cyl("Dial", 0.052, 0.012, (0, -0.045, 0.092), mt.plastic("#C9C2B2", 0.3, 0.0), coll, (math.radians(24), 0, 0))]
    if not lifted:
        p.append(handset((0, 0.05, 0.118), coll, color))
    return group("telephone", p, loc, turn)


def handset(loc=(0, 0, 0), coll=None, color="#15161A"):
    pl = mt.plastic(color, 0.3, 0.1)
    p = [geo.tube("Grip", [(-0.095, 0, 0), (-0.05, 0, 0.022), (0.05, 0, 0.022), (0.095, 0, 0)], 0.0135, pl, coll)]
    for s in (-1, 1):
        p.append(geo.cyl("Ear", 0.03, 0.03, (s * 0.1, 0, -0.024), pl, coll, r2=0.022, edge=0.004))
    return group("handset", p, loc)


def smartphone(coll=None, on=True):
    p = [geo.box("Phone", (0.072, 0.008, 0.148), (0, 0, 0), mt.plastic("#0E0F12", 0.12, 0.0), coll, edge=0.0035)]
    if on:
        p.append(geo.box("Screen", (0.066, 0.0005, 0.14), (0, -0.0044, 0.004), mt.emit("#BFD8FF", 2.0, True), coll, edge=0))
    return group("smartphone", p)


def monitor(loc, turn=0, coll=None, size=0.55, glow="#9FC6D8", strength=2.2, old=False):
    """A screen that lights the face in front of it. old: a deep glass-tube one."""
    if old:
        w = size * 0.75
        pl = mt.plastic("#B9B09A", 0.45, 0.3, 0.3)
        p = [geo.box("Case", (w + 0.08, 0.1, w * 0.78 + 0.09), (0, 0, 0.07), pl, coll, edge=0.018), geo.box("Tube", (w * 0.8, 0.28, w * 0.62), (0, 0.17, 0.11), pl, coll, edge=0.05), geo.cyl("Foot", 0.13, 0.05, (0, 0.05, 0), pl, coll)]
        s = geo.box("Screen", (w, 0.012, w * 0.76), (0, -0.05, 0.115), mt.emit(glow, strength, True), coll, edge=0.02)
        z = 0.07 + w * 0.4
    else:
        w = size
        pl = mt.plastic("#101114", 0.35, 0.15)
        p = [geo.box("Case", (w + 0.012, 0.02, w * 0.565 + 0.02), (0, 0, 0.13), pl, coll, edge=0.004), geo.box("Neck", (0.05, 0.02, 0.2), (0, 0.025, 0.01), mt.metal("gunmetal"), coll), geo.box("Foot", (0.24, 0.17, 0.01), (0, 0.03, 0), mt.metal("gunmetal"), coll)]
        s = geo.box("Screen", (w, 0.002, w * 0.555), (0, -0.0105, 0.138), mt.emit(glow, strength, True), coll, edge=0)
        z = 0.13 + w * 0.28
    p.append(s)
    p.append(light.lamp("AREA", "Practical", (0, -0.07, z), (0, -1, z), strength * 3.2, w, glow, w * 0.56, coll=coll))
    p.append(geo.box("Keyboard", (0.43, 0.13, 0.018), (0, -0.34, 0), mt.plastic("#1A1B1E" if not old else "#B9B09A", 0.5, 0.4), coll, (math.radians(3), 0, 0)))
    for r in range(4):
        k = geo.box("Key", (0.0165, 0.0165, 0.006), (-0.19, -0.385 + r * 0.021, 0.02 + r * 0.0012), mt.plastic("#26272B" if not old else "#D2C9B4", 0.5, 0.2), coll, edge=0.0015)
        p += geo.array(k, 20, (0.02, 0, 0))
    return group("monitor", p, loc, turn)


def cork_board(loc, turn=0, size=(2.4, 1.4), coll=None, seed=0, cards=11, string="#B3261E"):
    """An evidence board: papers and blank portraits, pins, and red string between them."""
    r = rng(seed, "cork")
    w, h = size
    wood = mt.surface("oak")
    cork = mt.photo("plywood", tint="#C79A6A", tint_amount=0.5, rough=1.2, sat=0.6, bright=0.75)
    p = [geo.box("Cork", (w, 0.012, h), (0, 0, -h / 2), cork, coll, edge=0)]
    for x, z, sx, sz in ((0, h / 2, w + 0.07, 0.04), (0, -h / 2 - 0.04, w + 0.07, 0.04), (-w / 2 - 0.018, -h / 2, 0.036, h), (w / 2 + 0.018, -h / 2, 0.036, h)):
        p.append(geo.box("Frame", (sx, 0.035, sz), (x, 0, z), wood, coll))
    pins, tries = [], 0
    while len(pins) < cards and tries < 400:
        tries += 1
        portrait = len(pins) % 3 == 0
        cw, ch = (0.2, 0.26) if portrait else r.choice([(0.21, 0.297), (0.24, 0.16), (0.15, 0.1)])
        x, z = r.uniform(-w / 2 + cw / 2 + 0.05, w / 2 - cw / 2 - 0.05), r.uniform(-h / 2 + ch / 2 + 0.05, h / 2 - ch / 2 - 0.05)
        if any(abs(x - q[0]) < (cw + q[2]) / 2 + 0.03 and abs(z - q[1]) < (ch + q[3]) / 2 + 0.03 for q in pins):
            continue
        a = math.radians(r.gauss(0, 3.5))
        c = geo.box("Card", (cw, 0.0012, ch), (x, -0.0085, z), mt.paper("#EFE8DB" if not portrait else "#D9D2C6", lines=False), coll, (math.radians(r.uniform(-1.5, 0)), a, 0), edge=0, base=False)
        p.append(c)
        if portrait:
            p.append(geo.box("Print", (cw - 0.03, 0.0006, ch - 0.055), (x, -0.0098, z + 0.012), mt.paint("#3B4148", 0.35, 0, grime=0, dust=0), coll, (0, a, 0), edge=0, base=False))
            p.append(geo.cyl("Head", 0.036, 0.0008, (x, -0.0102, z + 0.035), mt.paint("#C9C1B4", 0.6, 0, grime=0, dust=0), coll, (math.radians(90), 0, 0), edge=0))
            p.append(geo.prism("Shoulders", [(-0.07, -0.07), (0.07, -0.07), (0.062, -0.03), (0.03, -0.008), (-0.03, -0.008), (-0.062, -0.03)], 0.0008, (x, -0.0102, z - 0.006), mt.paint("#C9C1B4", 0.6, 0, grime=0, dust=0), coll, (math.radians(90), 0, 0), edge=0))
        else:
            for i in range(int(ch / 0.028) - 1):
                p.append(geo.box("Line", ((cw - 0.05) * r.uniform(0.5, 1), 0.0005, 0.0045), (x, -0.0097, z + ch / 2 - 0.035 - i * 0.026), mt.paint("#4A4640", 0.9, 0, grime=0, dust=0), coll, (0, a, 0), edge=0, base=False))
        p.append(geo.sphere("Pin", 0.0075, (x, -0.02, z + ch / 2 - 0.016), mt.plastic(string, 0.2, 0.0, 0.0), coll, 14))
        pins.append((x, z, cw, ch, z + ch / 2 - 0.016))
    red = mt.cloth(string, weave=2000)
    hub = min(pins, key=lambda q: abs(q[0]) + abs(q[1]))
    for i, q in enumerate(pins):
        t = hub if i % 2 else pins[(i + 3) % len(pins)]
        if t is not q:
            p.append(geo.cable("String", (q[0], -0.022, q[4]), (t[0], -0.022, t[4]), 0.008, 0.002, red, coll, 5))
    return group("cork board", p, loc, turn)


CARTONS = ((3, 2, 0.34), (4, 2, 0.28), (3, 3, 0.24), (2, 2, 0.40))  # how many lie side by side on a pallet, and their height


def crate_pallet(loc=(0, 0, 0), turn=0, coll=None, layers=3, seed=0, missing=0.18):
    """A pallet of cardboard cartons, all of one kind, as goods come; layers is counted in cartons of 34 cm."""
    r = rng(seed, "pallet", loc)
    wood = mt.surface("plywood")
    p = [geo.box("Board", (1.2, 0.1, 0.02), (0, y, 0.124), wood, coll) for y in (-0.45, -0.27, -0.09, 0.09, 0.27, 0.45)]
    p += [geo.box("Block", (0.1, 0.1, 0.1), (x, y, 0.022), wood, coll) for x in (-0.55, 0, 0.55) for y in (-0.45, 0, 0.45)]
    p += [geo.box("Runner", (0.1, 1.0, 0.02), (x, 0, 0), wood, coll) for x in (-0.55, 0, 0.55)]
    nx, ny, sz = CARTONS[seed % len(CARTONS)]
    sx, sy, nz = 1.16 / nx, 0.96 / ny, round(layers * 0.34 / sz)
    words = r.choice(("THIS SIDE UP", "FRAGILE", "HANDLE WITH CARE", "KEEP DRY"))
    printed, labelled = r.random() < 0.7, r.choice((0.35, 0.9))
    for k in range(nz):
        lean = r.gauss(0, 0.006), r.gauss(0, 0.006)
        for i in range(nx):
            for j in range(ny):
                if k == nz - 1 and r.random() < missing:
                    continue
                at = ((i - (nx - 1) / 2) * sx + lean[0] + r.gauss(0, 0.003), (j - (ny - 1) / 2) * sy + lean[1] + r.gauss(0, 0.004), 0.146 + k * sz)
                p.append(box_of_card((sx - 0.012, sy - 0.012, sz - 0.003), at, math.radians(r.gauss(0, 1.4)), r, coll, words if printed else "", r.random() < labelled))
    return group("pallet", p, loc, turn)


def _letters(text, tall):
    """Flat letters around the origin: (points, faces)."""
    key = (text, tall)
    if key not in _letters.made:
        o = geo.text("Letters", text, tall, 0, mat=None)
        o.rotation_euler = (0, 0, 0)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        _letters.made[key] = [tuple(v.co[:2]) for v in me.vertices], [tuple(f.vertices) for f in me.polygons]
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    return _letters.made[key]


_letters.made = {}


def box_of_card(size, loc, turn, r, coll=None, words="", label=True):
    """One carton: walls that bulge a little, tape over the top seam, now and then a crushed corner, and on its
    sides what is printed or stuck there. It stands on loc."""
    a, b, h = size[0] / 2, size[1] / 2, size[2]
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=6, use_grid_fill=True)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], (v.co.z + 0.5) * h))

    def sheet(place, w, t, mat, cuts=4):
        """A strip that lies on the box; place turns (across, up) on it into a point."""
        g = [[bm.verts.new(place((u / cuts - 0.5) * w, (v / cuts - 0.5) * t)) for u in range(cuts + 1)] for v in range(cuts + 1)]
        for v in range(cuts):
            for u in range(cuts):
                bm.faces.new((g[v][u], g[v][u + 1], g[v + 1][u + 1], g[v + 1][u])).material_index = mat

    def side(way, x, z, tilt=0.0, off=0.0006):
        """On a wall: way is 0 to 3, x to the right as one looks at it, z up."""
        c, s = math.cos(tilt), math.sin(tilt)

        def at(u, v):
            u, v = x + u * c - v * s, z + u * s + v * c
            return Vector(((u, -b - off, v), (a + off, u, v), (-u, b + off, v), (-a - off, -u, v))[way])

        return at

    long = b > a  # the seam runs along the longer side
    wide = 0.05
    e = b if long else a
    sheet(lambda u, v: Vector((u, v, h + 0.0005) if long else (-v, u, h + 0.0005)), wide, 2 * e, 1)
    for way in ((0, 2) if long else (1, 3)):
        down = r.uniform(0.05, 0.08)
        sheet(side(way, 0, h - down / 2, off=0.0005), wide, down, 1)
        sheet(side(way, 0, 0.03, off=0.0005), wide, 0.06, 1)

    def write(at, text, tall, mat=3):
        points, faces = _letters(text, tall)
        vs = [bm.verts.new(at(x, y)) for x, y in points]
        for f in faces:
            bm.faces.new([vs[i] for i in f]).material_index = mat

    for way in range(4):
        half = a if way in (0, 2) else b
        if words:
            x = -half * 0.55
            for k in (-0.024, 0.024):
                at = side(way, x + k, h * 0.68)
                f = bm.faces.new([bm.verts.new(at(u, v)) for u, v in ((-0.005, -0.03), (0.005, -0.03), (0.005, 0.006), (0.016, 0.006), (0, 0.032), (-0.016, 0.006), (-0.005, 0.006))])
                f.material_index = 3
            sheet(side(way, x, h * 0.68 - 0.04), 0.085, 0.005, 3, 1)
            write(side(way, half * 0.28, h * 0.68), words, min(0.030, half * 1.15 / (0.62 * len(words))))
        if label and way in (0, 2, r.randrange(4)):
            x, z, tilt = half * 0.42 + r.gauss(0, 0.008), h * 0.36 + r.gauss(0, 0.006), r.gauss(0, 0.03)
            sheet(side(way, x, z, tilt), 0.105, 0.07, 2)
            u = -0.044
            bars = random.Random(len(words) * 7 + 3)  # the same goods, the same code
            while u < 0.03:
                w = bars.choice((0.0008, 0.0008, 0.0016, 0.0024))
                sheet(lambda s_, t_, u=u, w=w: side(way, x, z, tilt, 0.0010)(u + w / 2 + s_, 0.012 + t_), w, 0.028, 3, 1)
                u += w + bars.choice((0.0010, 0.0016, 0.0026))
            write(lambda s_, t_: side(way, x, z, tilt, 0.0010)(s_ - 0.008, t_ - 0.014), f"LOT {bars.randrange(1000, 9999)}  QTY {bars.choice((6, 12, 24))}", 0.0095)

    puff = [max(0.0, r.gauss(0.0028, 0.0018)) for _ in range(3)]
    hurt = r.random() < 0.14 and (r.choice((-1, 1)), r.choice((-1, 1)), r.uniform(0.010, 0.024))
    for v in bm.verts:
        x, y, z = v.co
        cx, cy, cz = (math.cos(min(1, abs(q)) * math.pi / 2) for q in (x / a, y / b, 2 * z / h - 1))
        v.co = Vector((x + math.copysign(puff[0] * cy * cz, x) * (abs(x) / a) ** 3, y + math.copysign(puff[1] * cx * cz, y) * (abs(y) / b) ** 3, z - puff[2] * cx * cy * z / h))
        if hurt:
            k = max(0.0, 1 - (v.co - Vector((hurt[0] * a, hurt[1] * b, h))).length / 0.12) ** 2 * hurt[2]
            v.co -= Vector((hurt[0] * k, hurt[1] * k, 1.3 * k))
    tone = r.random()
    o = geo.from_bm("Carton", bm, card(), coll, loc, (0, 0, turn))
    for m in (mt.plastic("#A07C4A", 0.3, 0.0, 0.1), mt.paper("#E4E0D6", age=0.15), mt.plastic("#1D1A18", 0.75, 0.0, 0.0)):
        o.data.materials.append(m)
    o.data.attributes.new("tone", "FLOAT", "POINT").data.foreach_set("value", [tone] * len(o.data.vertices))
    return geo.bevel(o, 0.004)


def carton(loc=(0, 0, 0), turn=0, coll=None, seed=0, words="THIS SIDE UP"):
    """A single carton of goods."""
    return box_of_card((0.46, 0.34, 0.32), loc, math.radians(turn), rng(seed, "carton", loc), coll, words)


@mt.cached
def card():
    m, n, b = mt.blank("carton")
    r = n.math("FRACT", n.math("ADD", n.t.nodes.new("ShaderNodeObjectInfo").outputs["Random"], n.n("ShaderNodeAttribute", {"attribute_name": "tone"}).outputs["Fac"]))
    v = n.objvec()
    c = n.mix(r, "#AF8653", "#86643C")
    c = n.mix(n.ramp(n.noise(v, 5, 9, 0.65), 0.35, 0.75, 0, 0.4), c, "#6E5233")
    flute = n.n("ShaderNodeTexWave", {"bands_direction": "X"}, Scale=60.0, Vector=v)
    mt.finish(n, b, c, 0.88, n.bump(n.math("ADD", n.math("MULTIPLY", flute.outputs[0], 0.2), n.noise(v, 12, 6)), 0.12, 0.002), edge=0.25, edge_color="#D2B083", grime=0.3, dust=0.25)
    return m
