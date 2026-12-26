"""Larger places: an aircraft hangar, an airport apron, a banking hall, a farm. Each fills a Set in
the same way as the rooms in sets.py, so moods, marks and camera angles work the same."""
import math

import bpy

from . import aircraft, geo, land, light, nodes, plants, props
from . import materials as mt
from .core import collection


def hangar(s, period="modern"):
    """A steel-trussed hangar with an aircraft in it, doors open to the light behind."""
    from .sets import shell, window

    s.size = (46, 52, 15)
    w, d, h = s.size
    wins = [(u, 7.5, 6.0, 3.4) for u in (-20, -12, -4, 4, 12, 20)]
    shell(s, mt.surface("hangar floor"), mt.surface("corrugated iron"), mt.surface("corrugated iron"), {"left": wins, "right": wins, "back": [(0, 0, 38, 11.5)]})
    for side in ("left", "right"):
        for x in wins:
            window(s, side, *x, grid=(6, 3), frame=mt.metal("gunmetal"), sill=False, bar=0.07)
    st = mt.paint("#59636A", 0.5, 0.35, grime=0.5)
    for i in range(7):  # roof trusses
        y = -d / 2 + 4 + i * 7.4
        for z0, r in ((h - 2.4, 0.11), (h - 0.5, 0.11)):
            geo.tube("Chord", [(-w / 2, y, z0), (w / 2, y, z0)], r, st, s.coll, 8, smooth_path=False)
        for k in range(18):
            x = -w / 2 + k * w / 18
            geo.tube("Web", [(x, y, h - 2.4 if k % 2 else h - 0.5), (x + w / 18, y, h - 0.5 if k % 2 else h - 2.4)], 0.06, st, s.coll, 6, smooth_path=False)
        for sx in (-1, 1):
            geo.box("Column", (0.4, 0.4, h), (sx * (w / 2 - 0.4), y, 0), st, s.coll, edge=0.02)
    for x in (-11, 0, 11):
        for y in (-16, -3, 10):
            props.pendant((x, y, h - 2.5), 1.2, s.coll, on=2600, radius=0.5, color="#39413F", glow=4300, spot=120)
    for x in (-19, 19):  # the doors, slid open
        geo.box("Door leaf", (7, 0.25, 11.5), (x, d / 2 + 0.3, 0), mt.paint("#8B9088", 0.5, 0.4, grime=0.6), s.coll, edge=0.03)
    geo.box("Apron", (300, 260, 0.1), (0, d / 2 + 130, -0.11), mt.surface("concrete"), s.coll, edge=0)
    a = aircraft.airliner("propliner" if period not in ("modern", "1980s") else "jetliner", s.coll, gear=True)
    k = 0.62 if period in ("modern", "1980s") else 1.0
    a["root"].scale = (k,) * 3
    bpy.context.view_layer.update()
    from .core import bbox

    lo, _ = bbox([o for o in a["root"].children_recursive if o.type == "MESH"])
    a["root"].location = (0, 3, -lo.z)
    a["root"].rotation_euler.z = math.radians(62)
    s.aircraft = a
    y = mt.paint("#C9A227", 0.6, 0.9, "#8A8378")
    for x in (-13, 13):
        geo.box("Line", (0.14, d - 2, 0.002), (x, 0, 0), y, s.coll, edge=0)
    for x, yy, t in ((-9.5, -13, 20), (10, -11, 200)):  # work stands with a toolbox beside
        for z in (0.5, 1.0, 1.5, 2.0):
            geo.box("Step", (0.9, 0.32, 0.04), (x, yy + z * 0.6, z), mt.metal("aluminium", 0.4, grime=0.4), s.coll)
        for dx in (-0.45, 0.45):
            geo.tube("Rail", [(x + dx, yy, 0), (x + dx, yy + 1.35, 2.05), (x + dx, yy + 1.35, 3.05), (x + dx, yy + 2.2, 3.05), (x + dx, yy + 2.2, 0)], 0.03, y, s.coll, smooth_path=False)
        geo.box("Platform", (0.95, 0.9, 0.05), (x, yy + 1.75, 2.05), mt.metal("aluminium", 0.4, grime=0.4), s.coll)
    s.model("tool_cart", (-7.4, -12.6, 0), 200)
    s.model("metal_toolbox", (8.4, -11.8, 0), 40)
    s.practicals_at = []
    s.shafts = []
    s.mark("nose", (-2.2, -14.6, 0), 20, "hands behind")
    s.mark("beside", (-0.9, -14.9, 0), -30, "talk open")
    s.mark("walk from", (3, -9.5, 0), 0, "stand")
    s.mark("walk to", (0.5, -21, 0), 0, "stand")
    s.subject = (0, -5, 2.6)
    s.cam("wide", (9.5, -24.5, 1.7), (-0.5, 1, 3.4), 24, 8, (-1.6, 1.6, 0))
    s.cam("low", (-7.5, -21.5, 0.6), (0.5, 0, 3.2), 24, 5.6, (1.2, 0.8, 0.1))
    s.cam("medium", (1.0, -19.4, 1.5), (-1.4, -13.5, 1.6), 40, 2.8, (-0.5, 0.5, 0))
    s.cam("high", (15, -22, 10.5), (-1, 1, 1.5), 28, 8, (-2, 1, -1))


def apron(s, period="modern"):
    """An airport apron: an aircraft at its stand, terminal behind, marked concrete, light masts."""
    from . import city

    s.size = (120, 120, 40)
    night = 0.0 if s.mood in ("day", "late sun") else 0.55
    hidden = collection("Apron parts")
    bpy.context.view_layer.layer_collection.children["Apron parts"].exclude = True
    geo.box("Concrete", (900, 900, 0.1), (0, 0, -0.1), mt.photo("concrete_floor_worn_001", grime=0.25, wet=0.45 if night else 0), s.coll, edge=0)
    joint = mt.plastic("#1B1B1A", 0.8, 0.0, 0.0)
    for i in range(-12, 13):
        geo.box("Joint", (0.03, 180, 0.002), (i * 7.5, 0, 0), joint, s.coll, edge=0)
        geo.box("Joint", (180, 0.03, 0.002), (0, i * 7.5, 0), joint, s.coll, edge=0)
    yl = mt.paint("#D8A81C", 0.55, 0.6, "#7C7A75")
    geo.tube("Taxi line", [(-60, -34, -0.095), (-20, -30, -0.095), (-3, -12, -0.095), (0, 8, -0.095)], 0.10, yl, s.coll, 8)
    a = aircraft.airliner("propliner" if period in ("1920s", "1960s") else "jetliner", s.coll, gear=True, night=night > 0)
    from .core import bbox

    bpy.context.view_layer.update()
    lo, _ = bbox([o for o in a["root"].children_recursive if o.type == "MESH"])
    a["root"].location = (0, 12, -lo.z)
    a["root"].rotation_euler.z = math.radians(78)
    s.aircraft = a
    glass = city.building("terminal", 44, 18, 3, "glass", night, True, s.seed + 5, hidden)
    nodes.place_many("Terminal", [glass], [(-66 + 44 * i, 66, 0, 0, 1.0, 0) for i in range(4)], s.coll)
    [geo.cyl("Shaft", 2.6, 30, (58, 74, 0), mt.surface("concrete wall"), s.coll, r2=2.1), geo.cyl("Cab", 4.2, 3.6, (58, 74, 30), mt.emit("#CFE6EA", 1.2) if night else mt.plastic("#0B1114", 0.06, 0, 0), s.coll, r2=5.2), geo.cyl("Cab roof", 5.6, 0.7, (58, 74, 33.6), mt.paint("#C9C4B8"), s.coll)]
    for x in (-44, 0, 44):  # light masts
        geo.cyl("Mast", 0.28, 22, (x, 50, 0), mt.metal("steel", 0.4, grime=0.5), s.coll, r2=0.16)
        geo.box("Lamp head", (3.4, 0.5, 0.7), (x, 49.7, 22), mt.emit("#FFE6BE", 22) if night else mt.metal("steel"), s.coll)
        if night:
            light.lamp("SPOT", "Practical", (x, 49, 22), (x * 0.4, 8, 0), 42000, 0.5, 3600, spot=95, blend=0.6, coll=s.coll)
    for i, (x, y) in enumerate(((-13, 2), (-15.5, 4.5), (14, 6))):
        c = city.car(f"Service {i}", ("#C9A227", "#C9C4B8", "#C2551C")[i], s.coll, night > 0, i)
        c.location, c.rotation_euler.z = (x, y, 0), math.radians((30, 210, 160)[i])
    for i in range(6):
        geo.lathe("Cone", [(0.0, 0.7), (0.03, 0.7), (0.15, 0.04), (0.21, 0.035), (0.21, 0), (0, 0)], (-7 + i * 2.8, -7.5 - (i % 2) * 0.4, 0), mt.plastic("#D2470F", 0.45), s.coll, seg=32)
    s.practicals_at = []
    s.mark("nose", (-4.5, -21, 0), 25, "hands behind")
    s.mark("beside", (-3.2, -21.6, 0), -30, "talk")
    s.mark("walk from", (3.5, -14, 0), 0, "stand")
    s.mark("walk to", (-1.5, -29, 0), 0, "stand")
    s.subject = (0, 0, 4)
    s.cam("wide", (17, -41, 1.8), (-1.5, 6, 6.2), 28, 8, (-2.4, 2.0, 0))
    s.cam("low", (-13, -33, 0.6), (0.5, 2, 5.4), 24, 5.6, (1.8, 1.0, 0.1))
    s.cam("medium", (-1.4, -27.5, 1.6), (-4.0, -19, 2.1), 40, 2.8, (-0.5, 0.6, 0))
    s.cam("tele", (30, -88, 3.0), (0, 8, 5), 85, 5.6, (-3, 1, 0))


def bank(s, period="1920s"):
    """A banking hall: columns, a marble floor, brass counters, tall windows. Halfpenny's own room."""
    from .sets import shell, window

    s.size = (13, 20, 8.2)
    w, d, h = s.size
    stone, marble = mt.surface("grey plaster"), mt.surface("terrazzo")
    brass, wood = mt.metal("brass", 0.24, grime=0.35), mt.surface("walnut")
    wins = [(u, 1.7, 1.9, 5.0) for u in (-7.4, -2.5, 2.4, 7.3)]
    shell(s, marble, mt.surface("plaster wall"), mt.surface("plaster wall"), {"left": wins, "right": wins, "back": [(0, 0, 2.6, 4.2)]}, skirting=stone)
    for side in ("left", "right"):
        for x in wins:
            window(s, side, *x, grid=(3, 7), frame=mt.metal("gunmetal", 0.4), bar=0.05)
    prof = [(0.52, 0), (0.52, 0.16), (0.46, 0.18), (0.49, 0.26), (0.42, 0.34), (0.40, 0.5), (0.385, 2.6), (0.335, 6.2), (0.36, 6.3), (0.36, 6.36), (0.34, 6.4), (0.46, 6.62), (0.0, 6.62)]
    col = geo.lathe("Column", prof, (0, 0, 0), stone, s.coll, seg=64)
    for i in range(20):  # flutes
        a = 2 * math.pi * i / 20
        cu = geo.cyl("Flute", 0.045, 5.55, (0.402 * math.cos(a), 0.402 * math.sin(a), 0.62), None, s.coll, seg=12, edge=0)
        geo.cut(col, cu)
    spots = [(sx * 4.35, y) for sx in (-1, 1) for y in (-7.4, -2.6, 2.2, 7.0)]
    for x, y in spots:
        o = col.copy()
        s.coll.objects.link(o)
        o.location = (x, y, 0)
        geo.box("Plinth", (1.12, 1.12, 0.10), (x, y, -0.04), stone, s.coll, edge=0.01)
        geo.box("Capital", (1.02, 1.02, 0.16), (x, y, 6.62), stone, s.coll, edge=0.015)
    bpy.data.objects.remove(col)
    for x in (-4.35, 4.35):
        geo.box("Architrave", (0.9, d, 0.55), (x, 0, 6.78), stone, s.coll, edge=0.02)
        geo.box("Cornice", (1.15, d, 0.16), (x, 0, 7.33), stone, s.coll, edge=0.03)
    # The counter across the back, with brass grilles and lamps.
    for i in range(-2, 3):
        x = i * 1.42
        geo.box("Counter", (1.38, 0.62, 1.08), (x, 4.6, 0), wood, s.coll, edge=0.008)
        geo.box("Counter panel", (1.1, 0.03, 0.72), (x, 4.28, 0.18), wood, s.coll, edge=0.012)
        geo.box("Counter top", (1.42, 0.74, 0.045), (x, 4.58, 1.08), marble, s.coll, edge=0.012)
        for dx in (-0.69, 0.69):
            geo.cyl("Post", 0.02, 1.0, (x + dx, 4.62, 1.125), brass, s.coll, seg=20)
        geo.box("Rail", (1.42, 0.035, 0.05), (x, 4.62, 2.1), brass, s.coll)
        for k in range(11):
            u = -0.6 + k * 0.12
            if abs(u) > 0.2:
                geo.cyl("Bar", 0.006, 0.96, (x + u, 4.62, 1.14), brass, s.coll, seg=10, edge=0)
        props.bankers_lamp((x + 0.48, 4.42, 1.125), 180, s.coll, on=16)
    s.practicals_at = [(i * 1.42 + 0.48, 4.42, 1.5) for i in range(-2, 3)]
    # The vault beyond the doorway
    steel = mt.metal("steel", 0.24, brushed=0.4, grime=0.2)
    vault(s, (0, d / 2 + 0.35, 2.05), steel, brass)
    for y in (-5, 0.6):  # writing tables in the hall
        props.table((1.7, 0.75, 0.98), (0, y, 0), 0, mt.surface("walnut"), None, s.coll)
        props.bankers_lamp((0.0, y, 0.98), 90, s.coll, on=16)
        props.papers((-0.5, y, 0.98), 3, 0.08, s.coll, y)
        s.practicals_at.append((0, y, 1.35))
    for y in (-6, 0, 6):
        geo.tube("Chain", [(0, y, h), (0, y, 5.3)], 0.012, brass, s.coll, smooth_path=False)
        geo.lathe("Lamp bowl", [(0, 5.0), (0.22, 5.02), (0.38, 5.14), (0.44, 5.3), (0.42, 5.3), (0.36, 5.16), (0, 5.04)], (0, y, 0), mt.emit("#FFD9A0", 4), s.coll, seg=48)
        light.practical((0, y, 5.45), 160, 2900, 0.25, s.coll)
    s.outside = None
    s.mark("teller", (0, 5.35, 0), 0, "look at paper")
    s.mark("customer", (-0.1, 3.55, 0), 180, "stand relaxed")
    s.mark("hall", (0.9, -2.4, 0), 25, "hands behind")
    s.mark("hall left", (-1.0, -2.2, 0), -30, "talk open")
    s.mark("table", (0.9, 0.55, 0), -90, "look at paper")
    s.mark("walk from", (0.7, 3.2, 0), 0, "stand")
    s.mark("walk to", (0.9, -8.0, 0), 0, "stand")
    s.subject = (0, 1, 1.6)
    s.cam("wide", (1.9, -9.4, 1.6), (-0.4, 2.5, 2.7), 24, 5.6, (-0.8, 1.1, 0))
    s.cam("low", (-1.7, -7.4, 0.5), (0.3, 1, 2.3), 24, 4, (0.6, 0.7, 0.05))
    s.cam("medium", (1.3, -5.6, 1.5), (0.0, -2.2, 1.35), 42, 2.4, (-0.4, 0.4, 0))
    s.cam("counter", (1.35, 1.5, 1.65), (-0.1, 4.7, 1.35), 40, 2.4, (-0.3, 0.35, 0))


def vault(s, centre, steel, brass):
    """A round vault door, a little open, with its bolts and wheel."""
    x, y, z = centre
    parts = [geo.lathe("Vault door", geo.curve([(0, 0), (0, 0), (1.38, 0), (1.38, 0), (1.42, 0.05), (1.42, 0.05), (1.42, 0.3), (1.42, 0.3), (1.3, 0.34), (1.3, 0.34), (1.24, 0.6), (1.24, 0.6), (0, 0.6)], 3), mat=steel, coll=s.coll, seg=96),
             geo.lathe("Rings", [(1.0, -0.03), (1.08, -0.05), (1.16, -0.03), (1.16, 0.01), (1.0, 0.01)], mat=brass, coll=s.coll, seg=96), geo.lathe("Boss", geo.curve([(0, -0.16), (0.14, -0.15), (0.2, -0.08), (0.24, 0.0)]), mat=brass, coll=s.coll, seg=48)]
    for i in range(5):
        a = 2 * math.pi * i / 5
        parts.append(geo.tube("Spoke", [(0, 0, -0.2), (0.44 * math.cos(a), 0.44 * math.sin(a), -0.2)], 0.022, brass, s.coll, smooth_path=False))
        parts.append(geo.sphere("Knob", 0.04, (0.46 * math.cos(a), 0.46 * math.sin(a), -0.2), brass, s.coll, 20))
    for i in range(24):
        a = 2 * math.pi * i / 24
        parts.append(geo.cyl("Bolt", 0.035, 0.03, (1.29 * math.cos(a), 1.29 * math.sin(a), -0.02), steel, s.coll, seg=6))
    g = props.group("vault door", parts, (x, y, z))
    g.rotation_euler = (math.radians(-90), 0, 0)
    geo.box("Vault wall", (6, 0.5, 5), (x, y + 0.75, 0), mt.metal("gunmetal", 0.4, grime=0.5), s.coll)
    light.lamp("SPOT", "Practical", (x + 0.6, y - 1.6, 4.4), (x, y, z), 260, 0.1, 3000, spot=70, coll=s.coll)
    return g


def farm(s, period="1930s"):
    """A farmhouse and barn among fields, with trees, a track, posts and wire."""
    s.size = (120, 120, 30)
    hill, at = land.terrain("hills", 700, 34, 420, s.seed + 3, s.coll, mt.photo("aerial_grass_rock", grime=0.0, tint="#8C8458", tint_amount=0.35, sat=0.6), flatten=[(0, 10, 70, 0.12)])
    z0 = at(0, 0)
    hill.location.z = -z0
    boards = mt.photo("dark_wooden_planks", tint="#C9C2B0", tint_amount=0.75, bright=1.9, grime=0.5)
    red, roof, trim = mt.paint("#7A2A1E", 0.7, 0.7, "#8A8378", 0.6), mt.surface("corrugated iron"), mt.paint("#D9D3C2", 0.6, 0.5, "#7C7A75", 0.4)
    _gable(s, (6.5, 9, 0), 14, (8.0, 6.5, 3.2), 2.6, boards, roof, trim, s.mood not in ("day", "late sun"), porch=True)
    _gable(s, (-13, 17, 0), -24, (9.0, 12.0, 4.4), 4.2, red, roof, trim, False, barn=True)
    geo.box("Track", (3.0, 90, 0.08), (0.2, -24, -0.05), mt.photo("brown_mud_dry", tint="#A58A62", tint_amount=0.45, bright=1.25), s.coll, edge=0)
    for side in (-1, 1):
        ps = [(side * 3.2 + 0.15 * math.sin(i), -44 + i * 3.0) for i in range(17)]
        for i, (x, y) in enumerate(ps):
            geo.cyl("Post", 0.055, 1.25, (x, y, at(x, y) - z0 - 0.1), mt.photo("bark_brown_02", tint="#8C8478", tint_amount=0.8), s.coll, (math.radians(2 * math.sin(i * 7)), math.radians(2 * math.cos(i * 5)), 0), seg=10)
        for z in (0.45, 0.75, 1.05):
            geo.tube("Wire", [(x, y, at(x, y) - z0 + z) for x, y in ps], 0.004, mt.metal("iron", 0.5), s.coll, 5, smooth_path=False)
    tufts = plants.sized([plants.tuft(i, blades=40, dry=0.6) for i in range(4)], 0.42)
    r = s.rng
    spots = []
    for _ in range(26000):
        x, y = r.uniform(-26, 26), r.uniform(-46, 22)
        if abs(x - 0.2) < 1.4 + 0.3 * math.sin(y) or (2 < x < 11 and 5 < y < 14) or (-20 < x < -6 and 9 < y < 25):
            continue
        spots.append((x, y, at(x, y) - z0 - 0.02, r.uniform(0, 6), r.uniform(0.45, 1.25), r.randrange(4)))
    nodes.place_many("Grass", tufts, spots, s.coll)
    trees = plants.sized([plants.broadleaf(s.seed * 10 + i, leaves=5200) for i in range(3)], 9.0)
    grove = [(14, 18), (17.5, 9), (-3.5, 26), (21, 24), (-24, 28), (-29, 8), (30, 2)] + [(r.uniform(-140, 140), r.uniform(60, 180)) for _ in range(90)]
    nodes.place_many("Trees", trees, [(x, y, at(x, y) - z0 - 0.1, r.uniform(0, 6), r.uniform(0.75, 1.3), r.randrange(3)) for x, y in grove], s.coll)
    s.practicals_at = []
    s.mark("track", (0.3, -14, 0.02), 0, "hands in pockets")
    s.mark("porch", (4.9, 4.4, 0.0), 14, "stand relaxed")
    s.mark("walk from", (0.4, -8, 0.02), 0, "stand")
    s.mark("walk to", (0.1, -22, 0.02), 0, "stand")
    s.subject = (2, 4, 2)
    s.sun, s.sky = (118, 14, 5.5), ("kloofendal_48d_partly_cloudy_puresky", 0.5)
    s.cam("wide", (2.4, -27, 1.6), (0.6, 6, 3.3), 28, 8, (-1.0, 1.8, 0))
    s.cam("low", (-1.1, -21, 0.45), (1.5, 4, 2.8), 24, 5.6, (0.5, 1.2, 0.05))
    s.cam("medium", (1.4, -18.2, 1.5), (0.4, -13, 1.45), 45, 2.8, (-0.4, 0.4, 0))


def _gable(s, loc, turn, size, rise, walls, roof, trim, lit, porch=False, barn=False):
    w, d, h = size
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + rise), (-w / 2, h)]
    p = [geo.prism("Walls", outline, d, (0, d / 2, 0), walls, s.coll, (math.radians(90), 0, 0), edge=0.01)]
    a = math.atan2(rise, w / 2)
    L = math.hypot(rise, w / 2) + 0.55
    for sx in (-1, 1):
        o = geo.box("Roof", (L, d + 0.9, 0.07), (0, 0, 0), roof, s.coll, edge=0.01, base=False)
        o.location = (sx * (L / 2 * math.cos(a)), 0, h + rise + 0.05 - L / 2 * math.sin(a))
        o.rotation_euler = (0, sx * a, 0)
        p.append(o)
    pane = mt.emit("#FFC27A", 3.2) if lit else mt.plastic("#0B0F12", 0.06, 0, 0)
    y = -d / 2 - 0.02
    if barn:
        for sx in (-1, 1):
            p.append(geo.box("Barn door", (1.75, 0.06, 3.3), (sx * 0.9, y, 0), walls, s.coll, edge=0.01))
            p.append(geo.box("Rail", (1.75, 0.03, 0.16), (sx * 0.9, y - 0.04, 0.2), trim, s.coll))
            p.append(geo.box("Rail", (1.75, 0.03, 0.16), (sx * 0.9, y - 0.04, 3.0), trim, s.coll))
            q = geo.box("Brace", (3.15, 0.03, 0.15), (sx * 0.9, y - 0.04, 1.7), trim, s.coll, base=False)
            q.rotation_euler.y = sx * math.radians(60)
            p.append(q)
        p.append(geo.box("Loft", (1.2, 0.06, 1.2), (0, y, h + 0.4), pane, s.coll))
    else:
        for x, zz, ww, hh in ((-2.5, 0.95, 1.0, 1.45), (2.5, 0.95, 1.0, 1.45), (0, h + 0.55, 0.8, 0.95)):
            p.append(geo.box("Pane", (ww, 0.03, hh), (x, y, zz), pane, s.coll, edge=0))
            for dx in (-ww / 2, 0, ww / 2):
                p.append(geo.box("Frame", (0.08 if dx else 0.04, 0.07, hh + 0.12), (x + dx, y - 0.02, zz - 0.06), trim, s.coll))
            for dz in (-0.05, hh / 2, hh):
                p.append(geo.box("Frame", (ww + 0.14, 0.07, 0.07), (x, y - 0.02, zz + dz), trim, s.coll))
        p.append(geo.box("House door", (0.95, 0.06, 2.1), (0, y, 0.18), mt.paint("#3E4E48", 0.5, 0.6), s.coll))
        p.append(geo.box("Chimney", (0.7, 0.7, 2.6), (1.4, 1.2, h + rise - 1.3), mt.surface("red brick"), s.coll))
    if porch:
        p.append(geo.box("Porch floor", (w, 1.9, 0.2), (0, y - 0.95, 0), walls, s.coll))
        for x in (-w / 2 + 0.15, -1.3, 1.3, w / 2 - 0.15):
            p.append(geo.box("Porch post", (0.12, 0.12, 2.45), (x, y - 1.75, 0.2), trim, s.coll))
        o = geo.box("Porch roof", (w + 0.4, 2.3, 0.06), (0, y - 0.98, 2.85), roof, s.coll, base=False)
        o.rotation_euler.x = math.radians(13)
        p.append(o)
    return props.group("Building", p, loc, turn)
