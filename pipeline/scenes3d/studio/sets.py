"""Places where things happen. Every set gives back marks (where people stand or sit), camera
angles that are known to work in it, its windows and its lamps; `mood()` then lights it.

Rooms are built as rooms are: walls with thickness and openings, skirting, frames, sills, and
furniture against walls or on the floor. The side the camera looks from stays open.
"""
import math

import bpy
from mathutils import Matrix, Vector

from . import assets, geo, light, props
from . import materials as mt
from .core import bbox, collection, empty, log, rng


class Set:
    def __init__(self, name, seed=0, mood="lamp light"):
        self.name, self.seed, self.mood = name, seed, mood
        self.coll = collection("Set")
        self.marks, self.cams = {}, {}
        self.windows, self.subject = [], (0, 0, 1)
        self.size = (6, 6, 3)
        self.rng = rng(seed, name)
        self.outside = None

    def model(self, name, loc=(0, 0, 0), turn=0.0, **k):
        k.setdefault("coll", self.coll)
        return assets.place(name, loc, turn, **k)

    def mark(self, name, loc, turn=0.0, pose="stand"):
        self.marks[name] = {"loc": loc, "turn": turn, "pose": pose}

    def cam(self, name, loc, aim, lens=35, fstop=2.8, move=(0, 0, 0)):
        """move: how far the camera travels (metres) in its best move at this angle."""
        self.cams[name] = {"loc": loc, "aim": aim, "lens": lens, "fstop": fstop, "move": move}


# ---- building a room ----------------------------------------------------------------------------
WALLS = {"back": (0, 0, 1), "left": (90, -1, 0), "right": (-90, 1, 0), "front": (180, 0, -1)}


def on_wall(s, wall, u, z=0.0, off=0.0):
    """A place on a wall: u metres from its middle, z up, off into the room. Returns (point, turn)."""
    turn, sx, sy = WALLS[wall]
    w, d, _ = s.size
    base = Vector((sx * w / 2, sy * d / 2, z))
    r = Matrix.Rotation(math.radians(turn), 3, "Z")
    return base + r @ Vector((u, -off, 0)), turn


def wall(s, side, mat, openings=(), thick=0.18, height=None, skirting=None, rail=None):
    """openings: [(u, z, w, h), …]; one that starts at the floor is a doorway."""
    turn, _, _ = WALLS[side]
    w, d, h = s.size
    h = height or h
    L = (w if side in ("back", "front") else d) + (2 * thick if side in ("back", "front") else 0)
    outline = [(-L / 2, 0)]
    doors = sorted((o for o in openings if o[1] <= 0), key=lambda o: o[0])
    for u, _, ow, oh in doors:
        outline += [(u - ow / 2, 0), (u - ow / 2, oh), (u + ow / 2, oh), (u + ow / 2, 0)]
    outline += [(L / 2, 0), (L / 2, h), (-L / 2, h)]
    holes = [[(u - ow / 2, z), (u + ow / 2, z), (u + ow / 2, z + oh), (u - ow / 2, z + oh)] for u, z, ow, oh in openings if z > 0]
    p, _ = on_wall(s, side, 0, 0, -thick)
    o = geo.prism(f"Wall {side}", outline, thick, p, mat, s.coll, (math.radians(90), 0, math.radians(turn)), edge=0, holes=holes, angle=20)
    if skirting:
        edges = [-L / 2 + (thick if side in ("back", "front") else 0), *[x for u, _, ow, _ in doors for x in (u - ow / 2 - 0.06, u + ow / 2 + 0.06)], L / 2 - (thick if side in ("back", "front") else 0)]
        for a, b in zip(edges[::2], edges[1::2]):
            if b - a > 0.05:
                q, t = on_wall(s, side, (a + b) / 2, 0, 0.009)
                geo.box("Skirting", (b - a, 0.018, 0.14), q, skirting, s.coll, (0, 0, math.radians(t)), edge=0.006)
    if rail:
        q, t = on_wall(s, side, 0, rail[1], 0.012)
        geo.box("Rail", (L - 2 * thick, 0.03, 0.06), q, rail[0], s.coll, (0, 0, math.radians(t)), edge=0.008)
    return o


def window(s, side, u, z, w, h, grid=(2, 2), frame=None, glass=True, sill=True, bar=0.045, blind=None, frosted=False):
    f = frame or mt.paint("#CFC8B8", 0.5, 0.3)
    q, t = on_wall(s, side, u, z, -0.09)
    parts = []
    for x in (-1, 1):
        parts.append(geo.box("Jamb", (bar, 0.09, h), (x * (w - bar) / 2, 0, 0), f, s.coll))
    for y in (0, h - bar):
        parts.append(geo.box("Rail", (w, 0.09, bar), (0, 0, y), f, s.coll))
    nx, ny = grid
    for i in range(1, nx):
        parts.append(geo.box("Bar", (bar * 0.6, 0.05, h), (-w / 2 + w * i / nx, 0, 0), f, s.coll))
    for j in range(1, ny):
        parts.append(geo.box("Bar", (w, 0.05, bar * 0.6), (0, 0, h * j / ny - bar * 0.3), f, s.coll))
    if glass:
        g = geo.box("Pane", (w - bar, 0.004, h - bar), (0, 0.01, bar / 2), mt.glass(rough=0.35 if frosted else 0.0, dirt=0.8), s.coll, edge=0)
        parts.append(g)
    if sill:
        parts.append(geo.box("Sill", (w + 0.12, 0.2, 0.03), (0, -0.14, -0.03), f, s.coll, edge=0.008))
    props.group("window", parts, q, t)
    if blind is not None:
        p, _ = on_wall(s, side, u, z + h / 2, 0.05)
        props.blinds(p, w + 0.06, h, t, blind, s.coll, seed=s.seed)
    c, _ = on_wall(s, side, u, z + h / 2, -0.2)
    inward = Matrix.Rotation(math.radians(t), 3, "Z") @ Vector((0, -1, 0))
    s.windows.append((c, (w, h), inward))


def door(s, side, u, w=0.92, h=2.08, mat=None, open_deg=0, glazed=False):
    m = mat or mt.surface("walnut")
    q, t = on_wall(s, side, u, 0, 0.0)
    parts = []
    for x in (-1, 1):
        parts.append(geo.box("Architrave", (0.08, 0.03, h + 0.08), (x * (w / 2 + 0.04), -0.015, 0), m, s.coll, edge=0.006))
    parts.append(geo.box("Architrave", (w + 0.16, 0.03, 0.08), (0, -0.015, h), m, s.coll, edge=0.006))
    hinge = empty("Hinge", (-w / 2, 0.05, 0), s.coll)
    hinge.rotation_euler.z = math.radians(-open_deg)
    slab = [geo.box("Door", (w - 0.01, 0.045, h - 0.01), (w / 2, 0, 0.005), m, s.coll, edge=0.004)] if not glazed else [
        geo.box("Stile", (0.11, 0.045, h - 0.01), (0.06, 0, 0.005), m, s.coll), geo.box("Stile", (0.11, 0.045, h - 0.01), (w - 0.06, 0, 0.005), m, s.coll),
        geo.box("Panel", (w - 0.2, 0.04, 0.95), (w / 2, 0, 0.005), m, s.coll), geo.box("Top", (w - 0.2, 0.045, 0.14), (w / 2, 0, h - 0.15), m, s.coll), geo.box("Pane", (w - 0.2, 0.006, h - 1.1), (w / 2, 0, 0.95), mt.glass(rough=0.4), s.coll, edge=0)]
    if not glazed:
        for z, ph in ((0.2, 0.62), (0.98, 0.9)):
            for x in (0.28, 0.72):
                slab.append(geo.box("Panel", (w * 0.32, 0.055, ph), (w * x, 0, z), m, s.coll, edge=0.012))
    br = mt.metal("brass", 0.25)
    slab.append(geo.sphere("Knob", 0.028, (w - 0.08, -0.06, 1.0), br, s.coll, 24))
    slab.append(geo.cyl("Rose", 0.03, 0.045, (w - 0.08, -0.0, 1.0), br, s.coll, (math.radians(90), 0, 0)))
    for o in slab:
        o.parent = hinge
    parts.append(hinge)
    return props.group("door", parts, q, t)


def shell(s, floor, walls, ceiling=None, openings=None, skirting=None, front=False, rail=None, beams=None):
    w, d, h = s.size
    geo.box("Floor", (w + 0.4, d + 0.4 + 6, 0.1), (0, -3, -0.1), floor, s.coll, edge=0)
    if ceiling:
        geo.box("Ceiling", (w + 0.4, d + 0.4, 0.1), (0, 0, h), ceiling, s.coll, edge=0)
    for side in ("back", "left", "right", *(("front",) if front else ())):
        wall(s, side, walls, (openings or {}).get(side, ()), skirting=skirting, rail=rail)
    if beams:
        n = max(2, round(d / beams[1]))
        for i in range(n):
            geo.box("Beam", (w, 0.16, 0.2), (0, -d / 2 + d * (i + 0.5) / n, h - 0.2), beams[0], s.coll)


def fill_shelves(s, shelf, chance=0.8):
    """Finds the boards of a bookcase from its mesh and puts books on them."""
    if not shelf:
        return
    area = {}
    for p in shelf.data.polygons:
        if p.normal.z > 0.95:
            z = round(p.center.z * 50) / 50
            area[z] = area.get(z, 0) + p.area
    lo, hi = bbox(shelf)
    top = max(area.values())
    r = Matrix.Rotation(shelf.rotation_euler.z, 3, "Z")
    w = shelf.dimensions.x
    zs = sorted(z for z, a in area.items() if a > top * 0.35)
    levels = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 0.12]
    for i, z in enumerate(levels):
        room = (levels[i + 1] - z if i + 1 < len(levels) else 0) - 0.05
        if room < 0.14:
            continue
        q = shelf.location + r @ Vector((-w / 2 + 0.07, 0.02, z + 0.004))
        props.books(tuple(q), (w - 0.14) * s.rng.uniform(0.6, 1), s.coll, s.seed + i, math.degrees(shelf.rotation_euler.z), min(0.29, room), 0.19, 1 - chance)


def against(s, side, u, name=None, off=0.02, turn=0.0, obj=None, z=0.0, **k):
    """Puts a model with its back to a wall."""
    dep = assets.size(name).y if name else 0
    q, t = on_wall(s, side, u, z, dep / 2 + off)
    if obj:
        obj.location, obj.rotation_euler.z = q, math.radians(t + turn)
        return obj
    return s.model(name, q, t + turn, **k)


# ---- the sets -----------------------------------------------------------------------------------
def office(s, period="1960s"):
    """A manager's office: panelled wall, desk with a lamp, blinds, files. Modern or mid-century."""
    s.size = (6.4, 5.4, 2.9)
    modern = period in ("modern", "2000s", "2010s", "2020s")
    wood = mt.surface("walnut" if not modern else "oak")
    win = (0.3, 0.95, 1.7, 1.45)
    shell(s, mt.surface("parquet" if not modern else "carpet"), mt.surface("plaster wall"), mt.surface("plaster wall"), {"left": [win], "back": [(1.9, 0, 0.92, 2.08)]}, wood)
    window(s, "left", *win, grid=(2, 1), blind=34)
    door(s, "back", 1.9, mat=wood)
    # Panels to shoulder height behind the desk.
    for i in range(6):
        q, t = on_wall(s, "back", -2.85 + i * 0.68, 0.14, 0.02)
        geo.box("Panel", (0.64, 0.035, 1.16), q, wood, s.coll, (0, 0, math.radians(t)), edge=0.01)
    q, t = on_wall(s, "back", -1.15, 1.3, 0.03)
    geo.box("Dado", (4.1, 0.06, 0.05), q, wood, s.coll, edge=0.012)
    props.desk((1.75, 0.82, 0.75), (-0.35, 0.35, 0), 0, wood, s.coll)
    props.office_chair((-0.35, 1.08, 0), 0, "#241710" if not modern else "#17181A", s.coll)
    top = 0.75
    if modern:
        props.monitor((-0.8, 0.32, top), 180 + 14, s.coll, 0.56)
        assets.place("classic_laptop", (0.2, 0.3, top), 180, coll=s.coll)
    else:
        props.telephone((0.25, 0.5, top), 160, s.coll)
        assets.place("mantel_clock_01", (1.0, 2.55, 1.35), 0, coll=s.coll, height=0.24)
    props.bankers_lamp((-0.98, 0.42, top), 90, s.coll, on=0 if modern else 12)
    props.papers((-0.32, 0.42, top), 5, 0.09, s.coll, s.seed, turn=180)
    props.ream((0.36, 0.18, top), 0.055, 12, s.coll, s.seed)
    props.folder((0.12, 0.16, top), -20, 0.02, "#B9975E", s.coll)
    props.mug((-0.62, 0.62, top), s.coll)
    against(s, "right", 1.35, obj=props.filing_cabinet((0, 0, 0), 0, 4, "#59615A", s.coll), off=0)
    c = [o for o in s.coll.objects if o.name.startswith("filing cabinet")]
    c[-1].location.x -= 0.33
    b = props.filing_cabinet((0, 0, 0), 0, 4, "#59615A", s.coll)
    b.location, b.rotation_euler.z = c[-1].location + Vector((0, -0.5, 0)), c[-1].rotation_euler.z
    sh = against(s, "back", 0.72, "wooden_bookshelf_worn")
    fill_shelves(s, sh)
    against(s, "back", -2.0, "hanging_picture_frame_01", z=1.62, off=0.0)
    against(s, "back", -0.8, "hanging_picture_frame_02", z=1.66, off=0.0)
    s.model("potted_plant_02", (-2.65, 2.15, 0), 40)
    props.plain_chair((0.2, -0.85, 0), 180 - 12, s.coll) if modern else s.model("GreenChair_01", (0.3, -0.95, 0), 180 - 14)
    s.practicals_at = [(-0.98, 0.42, 1.05)]
    s.mark("desk", (-0.35, 1.03, 0), 0, "write")
    s.mark("visitor", (0.95, -0.55, 0), 155, "stand relaxed")
    s.mark("window", (-2.35, -0.35, 0), -78, "hands behind")
    s.mark("door", (1.85, 2.1, 0), 0, "stand")
    s.mark("beside desk", (0.95, 0.75, 0), -50, "look at paper")
    s.subject = (-0.35, 0.9, 1.05)
    s.cam("wide", (2.25, -3.3, 1.45), (-0.5, 0.7, 1.05), 28, 4, (-0.45, 0.55, 0.0))
    s.cam("medium", (0.75, -1.85, 1.3), (-0.35, 0.85, 1.05), 45, 2.4, (-0.25, 0.3, 0.0))
    s.cam("low", (-1.55, -1.5, 0.72), (-0.25, 1.0, 1.12), 35, 2.8, (0.35, 0.15, 0.02))
    s.cam("over the shoulder", (1.35, -1.35, 1.62), (-0.35, 0.95, 1.02), 50, 2.0, (-0.18, 0.12, -0.02))
    s.cam("detail", (0.55, -0.55, 1.18), (-0.35, 0.42, 0.78), 70, 2.4, (-0.2, 0.08, 0.02))
    s.cam("behind", (-1.35, 2.35, 1.55), (0.35, -0.6, 1.1), 32, 2.8, (0.3, -0.1, 0.0))


def interview(s, period="modern"):
    """A bare interview room: one lamp over a dark wooden table, two chairs, a dark mirror."""
    s.size = (4.6, 5.2, 2.8)
    conc = mt.surface("painted concrete")
    shell(s, mt.surface("concrete"), conc, conc, {"back": [(-1.45, 0, 0.92, 2.08)]}, None)
    door(s, "back", -1.45, mat=mt.paint("#47504F", 0.45, 0.5))
    q, _ = on_wall(s, "back", 0.75, 1.0, 0.012)
    geo.box("Mirror", (2.0, 0.02, 1.0), q, mt.mirror(), s.coll)
    geo.box("Mirror back", (2.06, 0.012, 1.06), q + Vector((0, 0.012, -0.03)), mt.metal("gunmetal"), s.coll)
    props.table((1.35, 0.78, 0.75), (0, 0.1, 0), 0, mt.surface("dark wood"), mt.metal("gunmetal", 0.4), s.coll, 0.028, 0.04)
    props.plain_chair((0, 0.95, 0), 0, s.coll)
    props.plain_chair((0.05, -0.78, 0), 180, s.coll)
    props.folder((0.12, -0.02, 0.75), 168, 0.014, "#B9975E", s.coll)
    props.papers((-0.22, 0.02, 0.75), 3, 0.06, s.coll, s.seed, turn=175)
    props.mug((0.42, 0.3, 0.75), s.coll)
    s.model("security_camera_01", (2.05, 2.35, 2.35), 215)
    props.pendant((0, 0.12, 1.98), 0.82, s.coll, on=42, glow=4600, spot=112)
    s.mark("suspect", (0, 0.90, 0), 0, "slump")
    s.mark("detective", (0.05, -0.76, 0), 180, "sit at desk")
    s.mark("standing", (-1.25, 0.25, 0), 60, "arms crossed")
    s.mark("wall", (1.75, 1.9, 0), -25, "arms crossed")
    s.subject = (0, 0.6, 1.0)
    s.cam("wide", (1.55, -2.9, 1.45), (0, 0.45, 0.95), 28, 4, (-0.3, 0.45, 0))
    s.cam("over the shoulder", (0.68, -1.55, 1.42), (-0.02, 0.8, 1.0), 45, 2.0, (-0.14, 0.12, 0))
    s.cam("medium", (-0.95, -1.35, 1.15), (0.0, 0.75, 0.98), 45, 2.4, (0.3, 0.12, 0))
    s.cam("low", (-1.35, -0.9, 0.62), (0.05, 0.6, 0.98), 28, 3.2, (0.25, 0.1, 0.03))
    s.cam("detail", (0.62, -0.3, 1.08), (0.0, 0.32, 0.79), 60, 2.4, (-0.16, 0.05, 0.02))


def boardroom(s, period="modern"):
    """A long table above the city: chairs down both sides, a wall of glass, a screen."""
    s.size = (8.6, 6.4, 3.1)
    wins = [(-2.85, 0.25, 2.7, 2.55), (0, 0.25, 2.7, 2.55), (2.85, 0.25, 2.7, 2.55)]
    shell(s, mt.surface("carpet"), mt.surface("grey plaster"), mt.surface("grey plaster"), {"back": wins}, mt.surface("walnut"))
    for w in wins:
        window(s, "back", *w, grid=(1, 1), frame=mt.metal("gunmetal", 0.4), sill=False)
    top = mt.photo("rosewood_veneer1", rough=0.45, edge=0.15)
    geo.prism("Table", [(-2.9, -0.62), (2.9, -0.62), (3.05, -0.4), (3.05, 0.4), (2.9, 0.62), (-2.9, 0.62), (-3.05, 0.4), (-3.05, -0.4)], 0.05, (0, 0, 0.70), top, s.coll, edge=0.012)
    for x in (-1.9, 1.9):
        geo.box("Pedestal", (0.7, 0.5, 0.70), (x, 0, 0), mt.metal("gunmetal", 0.4), s.coll)
    for i in range(5):
        x = -2.2 + i * 1.1
        for side in (-1, 1):
            t = 0 if side > 0 else 180
            props.office_chair((x + s.rng.uniform(-0.05, 0.05), side * (1.02 + s.rng.uniform(-0.02, 0.05)), 0), t + s.rng.uniform(-9, 9), "#1B1C1E", s.coll)
            if s.rng.random() < 0.75:
                props.papers((x, side * 0.34, 0.75), 2, 0.03, s.coll, i * 7 + side, turn=t)
    props.office_chair((-3.75, 0, 0), 90 + 180 - 180, "#1B1C1E", s.coll)
    for x in (-1.2, 0.9):
        props.mug((x, 0.12, 0.75), s.coll)
    # A long lamp over the table: warm against the city's cold.
    geo.box("Lamp body", (4.6, 0.1, 0.05), (0, 0, 2.05), mt.metal("gunmetal"), s.coll)
    geo.box("Lamp tube", (4.5, 0.07, 0.006), (0, 0, 2.044), mt.emit("#FFC98A", 7), s.coll, edge=0)
    for x in (-2, 2):
        geo.tube("Cord", [(x, 0, 2.1), (x, 0, 3.1)], 0.003, mt.rubber(), s.coll)
    light.lamp("AREA", "Practical", (0, 0, 2.03), (0, 0, 0), 48, 4.5, 2900, 0.07, coll=s.coll)
    s.outside = "rooftop_night"
    for i in range(5):
        x = -2.2 + i * 1.1
        s.mark(f"far {i + 1}", (x, 0.98, 0), 0, "sit at desk")
        s.mark(f"near {i + 1}", (x, -0.98, 0), 180, "sit at desk")
    s.mark("head", (-3.55, 0.0, 0), 90, "sit talk")
    s.mark("presenter", (3.75, 0.3, 0), -100, "talk open")
    s.mark("window", (2.3, 2.45, 0), 170, "hands behind")
    s.subject = (0, 0.6, 1.0)
    s.cam("wide", (3.7, -2.9, 1.7), (-0.9, 0.5, 0.95), 26, 4, (-0.6, 0.2, 0))
    s.cam("low", (3.3, -0.15, 1.02), (-2.6, 0.1, 1.05), 40, 2.2, (-0.5, 0, 0))
    s.cam("medium", (0.9, -2.75, 1.35), (0.1, 0.9, 1.05), 40, 2.4, (-0.5, 0.1, 0))
    s.cam("window", (0.2, -2.6, 1.5), (2.2, 2.4, 1.3), 40, 2.8, (0.3, 0.3, 0))
    s.cam("over the shoulder", (0.75, -1.75, 1.55), (-0.1, 0.95, 1.05), 50, 2.0, (-0.2, 0.08, 0))


def warehouse(s, period="modern"):
    """Racking to the roof, cartons on pallets, light falling from high windows through dust."""
    s.size = (16, 26, 7.5)
    w, d, h = s.size
    wall_m, steel = mt.surface("corrugated iron"), mt.paint("#6E5A3C", 0.5, 0.5)
    wins = [(u, 5.0, 3.0, 1.5) for u in (-9, -4.5, 0, 4.5, 9)]
    shell(s, mt.surface("hangar floor"), wall_m, mt.surface("corrugated iron"), {"left": wins, "back": [(0, 0, 3.6, 4.0)]})
    for x in wins:
        window(s, "left", *x, grid=(5, 2), frame=mt.metal("gunmetal"), sill=False)
    slat = geo.box("Shutter", (3.6, 0.03, 0.098), on_wall(s, "back", 0, 0, -0.08)[0], mt.paint("#8B9088", 0.45, 0.3, grime=0.6), s.coll, edge=0.012)
    geo.array(slat, 40, (0, 0, 0.1))
    # Roof lights over the aisle: what makes the air visible.
    s.shafts = [((0.2, y, h - 0.1), (-0.35, y - 1.2, 0)) for y in (-6.5, -1.5, 3.5, 8.5)]
    blue, orange = mt.paint("#2F4A66", 0.45, 0.5), mt.paint("#C2551C", 0.45, 0.5)
    # One rack bay, then copies of its mesh: uprights, beams, decks, loaded pallets.
    for side in (-1, 1):
        for row in range(2):
            x0 = side * (2.9 + row * 3.0)
            if abs(x0) > w / 2 - 0.9:
                continue
            for i in range(9):
                y = -d / 2 + 1.6 + i * 2.75
                for dy in (-0.5, 0.5):
                    geo.box("Upright", (0.09, 0.09, 6.0), (x0 + dy, y, 0), blue, s.coll, edge=0.004)
                for z in (0.55, 1.25, 1.95, 2.65, 3.35, 4.05, 4.75, 5.45):
                    geo.tube("Brace", [(x0 - 0.5, y, z), (x0 + 0.5, y, z + 0.55)], 0.014, blue, s.coll, smooth_path=False)
                if i == 8:
                    continue
                for z in (1.85, 3.6, 5.35):
                    for dy in (-0.5, 0.5):
                        geo.box("Beam", (0.05, 2.66, 0.11), (x0 + dy, y + 1.375, z - 0.13), orange, s.coll, edge=0.004)
                    geo.box("Deck", (1.05, 2.62, 0.02), (x0, y + 1.375, z - 0.02), mt.metal("steel", 0.5, grime=0.5), s.coll, edge=0)
                for z in (0, 1.85, 3.6, 5.35):
                    for k in (0, 1):
                        if s.rng.random() < (0.10 if z < 5 else 0.35):
                            continue
                        _pallet(s, (x0, y + 0.72 + k * 1.32, z), 90 + s.rng.uniform(-3, 3), 2 if z > 5 else s.rng.choice((2, 3, 3, 4)))
    for y in range(-10, 12, 5):
        props.pendant((0, y, 6.0), 1.5, s.coll, on=420, radius=0.32, color="#39413F", glow=4300, spot=110)
    s.model("hand_truck", (0.95, -4.2, 0), 160)
    _pallet(s, (-0.95, -1.4, 0), 78, 3)
    for x in (-1.75, 1.75):
        geo.box("Line", (0.09, d - 1, 0.002), (x, 0, 0.0), mt.paint("#C9A227", 0.6, 0.9, "#8A8378"), s.coll, edge=0)
    s.mark("aisle", (0.15, -5.0, 0), 0, "stand relaxed")
    s.mark("far aisle", (0.1, 7.5, 0), 0, "stand")
    s.mark("by pallet", (0.05, -2.0, 0), 80, "look at paper")
    s.mark("walk from", (0.2, 8, 0), 0, "stand")
    s.mark("walk to", (0.1, -8.5, 0), 0, "stand")
    s.subject = (0, -4, 1.1)
    s.cam("wide", (0.9, -11.6, 1.7), (-0.15, 2, 2.2), 24, 5.6, (-0.5, 1.3, 0))
    s.cam("low", (-1.0, -9.0, 0.5), (0.25, -2, 1.7), 24, 4, (0.3, 0.9, 0.05))
    s.cam("medium", (0.9, -8.2, 1.45), (0.05, -4.0, 1.25), 45, 2.4, (-0.4, 0.5, 0))
    s.cam("high", (1.0, -11.5, 5.6), (-0.1, 1.0, 1.0), 26, 5.6, (0, 0.8, -1.2))


_pal = {}


def _pallet(s, loc, turn, layers):
    """Loaded pallets repeat: a few joined meshes, placed many times."""
    k = (layers, s.rng.randrange(4))
    if k not in _pal or _pal[k].name not in bpy.data.objects:
        g = props.crate_pallet((0, 0, 0), 0, s.coll, layers, seed=k[1])
        parts = [o for o in g.children]
        bpy.context.view_layer.update()
        o = geo.join(parts, f"Pallet {k}")
        bpy.data.objects.remove(g)
        o.hide_render = True
        o.location.z = -50
        _pal[k] = o
    o = _pal[k].copy()
    o.hide_render = False
    s.coll.objects.link(o)
    o.location, o.rotation_euler.z = loc, math.radians(turn)
    return o


def factory(s, period="1920s"):
    """A brick machine hall: iron columns, tall steel windows, belts and benches."""
    s.size = (14, 20, 6.4)
    w, d, h = s.size
    brick, iron = mt.surface("factory brick"), mt.paint("#37423F", 0.5, 0.6, grime=0.6)
    wins = [(u, 1.5, 2.3, 3.6) for u in (-7.6, -3.8, 0, 3.8, 7.6)]
    shell(s, mt.surface("concrete"), brick, mt.surface("dark planks"), {"left": wins, "right": wins, "back": [(-3, 1.5, 2.3, 3.6), (3, 1.5, 2.3, 3.6)]}, beams=(iron, 3.8))
    for side in ("left", "right"):
        for x in wins:
            window(s, side, *x, grid=(4, 6), frame=iron, bar=0.05)
    for u in (-3, 3):
        window(s, "back", u, 1.5, 2.3, 3.6, grid=(4, 6), frame=iron)
    for x in (-3.1, 3.1):
        for i in range(6):
            y = -d / 2 + 1.9 + i * 3.8
            geo.lathe("Column", [(0.17, 0), (0.17, 0.12), (0.1, 0.2), (0.085, 3), (0.1, h - 0.55), (0.2, h - 0.4), (0.2, h - 0.3)], (x, y, 0), iron, s.coll, seg=24)
        geo.tube("Shaft", [(x, -d / 2, 4.7), (x, d / 2, 4.7)], 0.035, mt.metal("steel", 0.3), s.coll, smooth_path=False)
    belt = mt.leather("#2E2118", 0.6)
    for x in (-1, 1):
        for i in range(5):
            y = -7.2 + i * 3.8
            name = ("drill_press_01", "old_drill_press")[i % 2]
            m = s.model(name, (x * 4.6, y, 0), 90 * x, height=1.9 if i % 2 == 0 else 1.7)
            geo.cyl("Pulley", 0.32, 0.12, (x * 3.1 - 0.06, y, 4.7), iron, s.coll, (0, math.radians(90), 0))
            if m:
                for dz in (-0.02, 0.02):
                    geo.tube("Belt", [(x * 3.1, y - 0.3 * (1 if dz > 0 else -1), 4.7), (x * 4.5, y + dz * 4, 1.75)], 0.018, belt, s.coll, smooth_path=False)
            t = props.table((1.7, 0.7, 0.86), (x * 4.7, y + 1.8, 0), 90, mt.surface("worn table"), iron, s.coll)
            t.name = "bench"  # what a scene means by it, and not the bench vice
            for n, dx in (("bench_vice_01", 0.5), ("metal_toolbox", -0.4)):
                s.model(n, (t.location.x, t.location.y + dx, 0.86), s.rng.uniform(0, 360))
    s.model("tool_cart", (1.7, -5.4, 0), 30)
    for i in range(3):
        s.model("wooden_crate_01", (-1.75 + 0.1 * i, -5.6 + 0.85 * i, 0), 12 * i)
    for y in (-6, -1, 4):
        props.pendant((0, y, 3.7), 2.6, s.coll, on=70, radius=0.24, glow=2900)
    s.mark("bench left", (-3.75, -3.4, 0), 110, "lean on desk")
    s.mark("bench right", (3.75, 0.4, 0), -110, "look at paper")
    s.mark("floor", (0.3, -2.6, 0), 10, "hands behind")
    s.mark("floor left", (-0.95, -1.9, 0), 35, "talk open")
    s.mark("far", (1.2, 4.6, 0), 0, "carry box")
    s.subject = (0, -2.4, 1.2)
    s.cam("wide", (1.5, -9.2, 1.75), (-0.3, 1.5, 1.95), 24, 5.6, (-0.8, 1.0, 0))
    s.cam("medium", (1.15, -5.9, 1.4), (-0.25, -2.2, 1.25), 40, 2.4, (-0.35, 0.35, 0))
    s.cam("low", (-1.4, -6.9, 0.55), (0.6, -1, 1.7), 24, 4, (0.5, 0.6, 0))


def shop(s, period="modern"):
    """A shop counter after hours: till, shelves of goods, the street beyond the glass."""
    s.size = (6.4, 6.0, 3.0)
    wins = [(-1.35, 0.55, 3.2, 2.1)]
    shell(s, mt.surface("terrazzo"), mt.surface("plaster wall"), mt.surface("grey plaster"), {"left": [(0.2, 0.55, 3.4, 2.05)], "back": [(2.2, 0, 0.92, 2.08)]}, mt.surface("walnut"))
    del wins
    window(s, "left", 0.2, 0.55, 3.4, 2.05, grid=(2, 1), frame=mt.surface("walnut"))
    door(s, "back", 2.2, mat=mt.surface("walnut"))
    wood = mt.surface("oak")
    geo.box("Counter", (2.6, 0.7, 0.92), (0.1, 0.55, 0), wood, s.coll, edge=0.01)
    geo.box("Counter top", (2.75, 0.82, 0.04), (0.1, 0.55, 0.92), mt.surface("walnut"), s.coll, edge=0.01)
    for i in range(4):
        geo.box("Panel", (0.56, 0.03, 0.66), (-0.83 + i * 0.62, 0.2, 0.12), mt.surface("walnut"), s.coll, edge=0.012)
    s.model("CashRegister_01", (0.85, 0.55, 0.96), 0)
    props.money((-0.05, 0.42, 0.96), (2, 2), 4, s.coll, s.seed, 12)
    goods = ["can_rusted", "cleaner_tin_01", "ceramic_vase_01", "wicker_basket_01", "plastic_bottle_gallon", "oil_tin", "CheeseBox_01", "russian_food_cans_01", "jug_01", "wooden_crate_02"]
    for k, z in enumerate((0.35, 0.85, 1.35, 1.85, 2.3)):
        geo.box("Shelf", (4.0, 0.36, 0.03), (-0.9, 2.78, z), wood, s.coll)
        x = -2.8
        while x < 1.0:
            n = s.rng.choice(goods)
            sz = assets.size(n)
            f = min(1.0, 0.4 / max(sz.z, 0.01))
            rep = s.rng.randrange(1, 4)
            for _ in range(rep):
                if x + sz.x * f > 1.0:
                    break
                s.model(n, (x + sz.x * f / 2, 2.78, z + 0.03), s.rng.uniform(-9, 9), scale=f)
                x += sz.x * f + 0.02
            x += 0.05
    for x in (-2.92, -0.9, 1.12):
        geo.box("Side", (0.03, 0.36, 2.65), (x, 2.78, 0), wood, s.coll)
    for x in (-0.8, 0.9):
        props.pendant((x, 0.4, 2.05), 0.95, s.coll, on=42, radius=0.17, glow=2850)
    s.outside = "hansaplatz"
    s.mark("counter", (0.05, 1.25, 0), 0, "look at paper")
    s.mark("customer", (-0.15, -0.4, 0), 180, "stand relaxed")
    s.mark("window", (-2.4, 0.9, 0), -88, "hands in pockets")
    s.subject = (0.05, 1.0, 1.2)
    s.cam("wide", (2.3, -3.3, 1.5), (-0.5, 1.2, 1.15), 26, 4, (-0.5, 0.4, 0))
    s.cam("medium", (1.0, -1.9, 1.35), (0.0, 1.2, 1.2), 45, 2.4, (-0.25, 0.25, 0))
    s.cam("over the shoulder", (0.65, -1.35, 1.6), (0.0, 1.2, 1.2), 50, 2.0, (-0.15, 0.1, 0))
    s.cam("detail", (0.5, -0.35, 1.35), (0.02, 0.45, 1.0), 60, 2.4, (-0.2, 0.05, 0))


def lab(s, period="modern"):
    """A white laboratory at night: benches, glassware, a microscope under a cold lamp."""
    s.size = (7, 6, 2.9)
    shell(s, mt.surface("tiles"), mt.surface("grey plaster"), mt.surface("grey plaster"), {"back": [(0, 1.1, 4.6, 1.3)]}, None)
    window(s, "back", 0, 1.1, 4.6, 1.3, grid=(4, 1), frame=mt.metal("aluminium", 0.4), blind=20)
    white, topm = mt.paint("#C9CDCB", 0.35, 0.15), mt.plastic("#1B1E20", 0.22, 0.05)
    for y, L in ((0.2, 3.8), (2.6, 6.4)):
        geo.box("Bench", (L - 0.1, 0.62, 0.86), (0, y, 0), white, s.coll)
        geo.box("Bench top", (L, 0.72, 0.035), (0, y, 0.86), topm, s.coll, edge=0.006)
        for i in range(int(L / 0.6)):
            geo.box("Door", (0.57, 0.02, 0.72), (-L / 2 + 0.35 + i * 0.6, y - 0.315, 0.09), white, s.coll, edge=0.006)
    top = 0.895
    s.model("industrial_microscope", (0.55, 0.22, top), 170)
    s.model("chemistry_set", (-0.75, 0.25, top), 10)
    s.model("bunsen_burner", (-1.45, 0.3, top), 0)
    props.papers((1.25, 0.12, top), 4, 0.07, s.coll, s.seed, turn=170)
    glass = mt.glass("#EAF4F2", 0.0, 0.1, thin=False)
    for i in range(7):
        x, k = -2.4 + i * 0.75, s.rng.uniform(0.8, 1.25)
        geo.lathe("Flask", [(0, 0), (0.05 * k, 0.0), (0.055 * k, 0.01), (0.018 * k, 0.1 * k), (0.017 * k, 0.15 * k), (0.021 * k, 0.155 * k), (0.0155 * k, 0.15 * k), (0.0155 * k, 0.1 * k), (0.05 * k, 0.013), (0, 0.008)], (x, 2.5 + s.rng.uniform(-0.1, 0.1), top), glass, s.coll, seg=40)
    props.monitor((2.1, 2.6, top), 4, s.coll, 0.5, "#A9D6E4")
    s.model("metal_stool_01", (0.1, 1.25, 0), 0, height=0.66)
    for x in (-1.6, 1.6):
        geo.box("Tube light", (1.3, 0.2, 0.05), (x, 0.2, 2.8), white, s.coll)
        geo.box("Tube", (1.2, 0.12, 0.01), (x, 0.2, 2.788), mt.emit("#DFF2FF", 9), s.coll, edge=0)
        light.lamp("AREA", "Practical", (x, 0.2, 2.77), (x, 0.2, 0), 55, 1.2, 6200, 0.15, coll=s.coll)
    s.mark("bench", (0.5, 0.86, 0), 0, "lean on desk")
    s.mark("beside", (-1.0, 0.95, 0), 8, "look at paper")
    s.mark("near", (1.7, -0.75, 0), 165, "arms crossed")
    s.subject = (0.4, 0.6, 1.15)
    s.cam("wide", (2.5, -3.2, 1.55), (-0.2, 0.7, 1.05), 26, 4, (-0.5, 0.4, 0))
    s.cam("medium", (1.35, -1.75, 1.3), (0.35, 0.7, 1.15), 45, 2.4, (-0.25, 0.25, 0))
    s.cam("detail", (0.05, -0.75, 1.25), (0.5, 0.25, 1.05), 60, 2.6, (0.2, 0.08, 0))


def archive(s, period="1960s"):
    """Rows of files and boxes under single bulbs: where the paper trail is found."""
    s.size = (5.4, 12, 2.9)
    shell(s, mt.surface("concrete"), mt.surface("painted concrete"), mt.surface("painted concrete"))
    st = mt.paint("#5C6660", 0.45, 0.5)
    box_m = [mt.paper("#A88B60", age=0.7), mt.paper("#8F7B5C", age=0.7), mt.paint("#4A5A58", 0.7, 0.4)]
    for side in (-1, 1):
        for i in range(5):
            y0 = -5.2 + i * 2.1
            x = side * 1.55
            for dy in (0, 2.0):
                for dx in (-0.24, 0.24):
                    geo.box("Post", (0.035, 0.035, 2.5), (x + dx, y0 + dy, 0), st, s.coll, edge=0)
            for z in (0.12, 0.6, 1.08, 1.56, 2.04):
                geo.box("Shelf", (0.5, 2.03, 0.025), (x, y0 + 1.0, z), st, s.coll, edge=0)
                y = y0 + 0.08
                while y < y0 + 1.75:
                    wd = s.rng.uniform(0.09, 0.32)
                    if s.rng.random() < 0.88:
                        hh = s.rng.uniform(0.24, 0.36)
                        b = geo.box("Box", (0.4 * s.rng.uniform(0.9, 1.05), wd - 0.008, hh), (x + s.rng.uniform(-0.02, 0.02) - side * 0.02, y + wd / 2, z + 0.026), s.rng.choice(box_m), s.coll, (0, 0, math.radians(s.rng.gauss(0, 1.2))), edge=0.004)
                        if s.rng.random() < 0.7:
                            geo.box("Label", (0.001, min(0.08, wd * 0.6), 0.05), (b.location.x - side * 0.205, y + wd / 2, z + 0.12 + s.rng.uniform(0, 0.05)), mt.paper(), s.coll, edge=0)
                    y += wd
    for y in (-3.4, 0.2, 3.8):
        props.pendant((0, y, 2.15), 0.75, s.coll, on=38, radius=0.16, glow=2800, spot=135)
    props.table((0.9, 0.62, 0.75), (0.0, 4.9, 0), 0, mt.surface("worn table"), st, s.coll)
    props.papers((0, 4.85, 0.75), 6, 0.12, s.coll, s.seed)
    props.folder((0.25, 4.95, 0.75), 20, 0.03, coll=s.coll)
    s.mark("aisle", (0.05, -0.5, 0), 0, "look at paper")
    s.mark("shelf", (-0.55, -1.5, 0), 95, "look at paper")
    s.mark("table", (0, 5.35, 0), 0, "lean on desk")
    s.subject = (0.0, -0.5, 1.2)
    s.cam("wide", (0.35, -5.6, 1.55), (-0.05, 1.5, 1.2), 26, 4, (-0.3, 1.1, 0))
    s.cam("medium", (0.5, -3.4, 1.35), (-0.05, -0.5, 1.25), 45, 2.2, (-0.3, 0.4, 0))
    s.cam("low", (-0.6, -3.5, 0.45), (0.2, 0.3, 1.45), 24, 3.5, (0.3, 0.5, 0))


def home(s, period="1980s"):
    """A living room in the evening: sofa, lamp, television throwing its light."""
    s.size = (6.2, 5.6, 2.7)
    win = (0.4, 0.8, 1.9, 1.5)
    shell(s, mt.surface("old floorboards"), mt.surface("plaster wall"), mt.surface("plaster wall"), {"left": [win], "back": [(2.2, 0, 0.92, 2.08)]}, mt.paint("#CFC8B8", 0.5, 0.2))
    window(s, "left", *win, grid=(2, 2))
    door(s, "back", 2.2, mat=mt.paint("#CFC8B8", 0.45, 0.3), open_deg=0)
    geo.box("Rug", (2.7, 1.9, 0.012), (-0.1, -0.1, 0), mt.photo("wool_boucle", tint="#8A5A44", tint_amount=0.6), s.coll, edge=0.004)
    s.model("sofa_02", (-0.35, 1.45, 0), 0)
    s.model("ArmChair_01", (1.75, 0.35, 0), -65)
    t = s.model("CoffeeTable_01", (-0.25, 0.1, 0.012), 0)
    top = bbox(t)[1].z if t else 0.45
    props.papers((-0.3, 0.1, top), 5, 0.12, s.coll, s.seed)
    props.mug((0.15, 0.2, top), s.coll)
    s.model("side_table_01", (-1.75, 1.5, 0), 0)
    st = bbox(s.coll.objects[-1])[1].z if assets.masters("side_table_01") else 0.5
    base = geo.lathe("Lamp", [(0, 0), (0.08, 0), (0.09, 0.05), (0.05, 0.16), (0.02, 0.24), (0.012, 0.3), (0, 0.3)], (-1.75, 1.5, st), mt.plastic("#7A4A2A", 0.2, 0, 0), s.coll)
    del base
    shade = geo.lathe("Lamp shade", [(0.17, 0.27), (0.11, 0.52), (0.108, 0.52), (0.168, 0.27)], (-1.75, 1.5, st), mt.emit("#FFC98A", 2.4), s.coll)
    shade.visible_shadow = False
    light.practical((-1.75, 1.5, st + 0.4), 95, 2650, 0.06, s.coll)
    fill_shelves(s, against(s, "right", -0.9, "wooden_bookshelf_worn"), 0.7)
    against(s, "back", -0.35, "fancy_picture_frame_01", z=1.45, off=0.0)
    s.model("potted_plant_01", (-2.6, 2.3, 0), 0)
    s.mark("sofa", (-0.65, 1.22, 0), 0, "slump")
    s.mark("sofa right", (0.15, 1.22, 0), -8, "sit")
    s.mark("window", (-2.35, -0.2, 0), -80, "phone")
    s.mark("standing", (1.1, 1.35, 0), 25, "phone")
    s.subject = (-0.5, 1.1, 0.9)
    s.cam("wide", (2.2, -3.0, 1.4), (-0.5, 0.9, 0.85), 26, 4, (-0.4, 0.4, 0))
    s.cam("medium", (0.9, -1.8, 1.1), (-0.5, 1.2, 0.85), 42, 2.4, (-0.3, 0.2, 0))
    s.cam("low", (-1.5, -1.7, 0.6), (-0.35, 1.2, 0.95), 32, 2.8, (0.3, 0.15, 0))


def evidence(s, period="modern"):
    """A board of papers, portraits and red string in a dark room, under one lamp."""
    s.size = (5.4, 5, 2.9)
    shell(s, mt.surface("old floorboards"), mt.surface("grey plaster"), mt.surface("grey plaster"))
    q, _ = on_wall(s, "back", 0, 1.55, 0.03)
    props.cork_board(q, 0, (2.9, 1.55), s.coll, s.seed, 14)
    props.desk((1.6, 0.7, 0.75), (-0.1, 1.2, 0), 180, None, s.coll)
    props.papers((-0.3, 1.2, 0.75), 7, 0.2, s.coll, s.seed)
    props.folder((0.35, 1.15, 0.75), 14, 0.03, coll=s.coll)
    props.bankers_lamp((-0.72, 1.3, 0.75), 0, s.coll, on=7)
    light.lamp("SPOT", "Practical", (0.0, 0.1, 2.75), (0.05, 2.45, 1.45), 260, 0.05, 3100, spot=62, blend=0.7, coll=s.coll)
    s.mark("board", (0.75, 1.05 - 0.75, 0), 172, "hands in pockets")
    s.mark("board left", (-0.95, 0.35, 0), 195, "arms crossed")
    s.subject = (0, 2.4, 1.5)
    s.cam("wide", (1.3, -2.1, 1.5), (0.0, 2.2, 1.35), 28, 4, (-0.3, 0.5, 0))
    s.cam("medium", (0.2, -0.6, 1.6), (0.1, 2.45, 1.5), 40, 2.8, (-0.25, 0.35, 0))
    s.cam("detail", (0.95, 1.55, 1.75), (0.1, 2.45, 1.55), 50, 2.4, (-0.5, 0.0, 0))


def street(s, period="modern"):
    """A street at night or by day, with fronts, lamps, parked cars and a wet road."""
    from . import city

    city.street(s, period, 0.0 if s.mood in ("day", "late sun") else 0.4)


from . import places, rooms  # noqa: E402  (they use the builders above)

SETS = {f.__name__: f for f in (street, office, interview, boardroom, warehouse, factory, shop, lab, archive, home, evidence, places.bank, places.hangar, places.apron, places.farm, rooms.room)}

OUTDOORS = {"street", "apron", "farm", "open"}

MODELS = {  # fetched together before the set is built
    "street": ["fire_hydrant", "metal_trash_can", "water_manhole_cover"],
    "office": ["classic_laptop", "mantel_clock_01", "wooden_bookshelf_worn", "hanging_picture_frame_01", "hanging_picture_frame_02", "potted_plant_02", "GreenChair_01"],
    "interview": ["security_camera_01"], "boardroom": [], "warehouse": ["hand_truck"],
    "factory": ["drill_press_01", "old_drill_press", "bench_vice_01", "metal_toolbox", "tool_cart", "wooden_crate_01"],
    "shop": ["CashRegister_01", "can_rusted", "cleaner_tin_01", "ceramic_vase_01", "wicker_basket_01", "plastic_bottle_gallon", "oil_tin", "CheeseBox_01", "russian_food_cans_01", "jug_01", "wooden_crate_02"],
    "lab": ["industrial_microscope", "chemistry_set", "bunsen_burner", "metal_stool_01"], "archive": [],
    "home": ["sofa_02", "ArmChair_01", "CoffeeTable_01", "side_table_01", "wooden_bookshelf_worn", "fancy_picture_frame_01", "potted_plant_01"], "evidence": [],
    "hangar": ["tool_cart", "metal_toolbox"],
}


def build(name, seed=0, period=None, mood="lamp light", plan=None):
    if name not in SETS:
        raise KeyError(f"no set called '{name}'; known: {', '.join(SETS)}")
    assets.prefetch(models=MODELS.get(name, ()))
    s = Set(name, seed, mood)
    _pal.clear()
    SETS[name](s, **({"period": period} if period else {}), **({"plan": plan} if name == "room" else {}))
    bpy.context.view_layer.update()
    log(f"set: {name}, {len(s.coll.objects)} objects")
    return s


# ---- light for a room ---------------------------------------------------------------------------
MOODS = {
    # lamps in the room, daylight through windows (power per m², colour), sun beam, haze, sky seen outside
    "lamp light": dict(practical=1.0, window=12, color="#5B86B8", shaft=0, haze=0.018, sky=("rooftop_night", 0.22), finish="noir", exposure=0.35),
    "day": dict(practical=0.0, window=170, color=6300, shaft=0, haze=0.008, sky=("kloofendal_overcast_puresky", 1.6), finish="neutral", exposure=0.0),
    "late sun": dict(practical=0.18, window=20, color=5200, shaft=14, haze=0.04, sky=("belfast_sunset_puresky", 1.2), finish="golden", exposure=0.1),
    "cold": dict(practical=0.9, window=16, color="#7FB4C8", shaft=0, haze=0.012, sky=("rooftop_night", 0.4), finish="overcast", exposure=0.2),
    "teal and amber": dict(practical=1.0, window=55, color="#1FA79E", shaft=0, haze=0.024, sky=("rooftop_night", 0.25), finish="noir", exposure=0.3),
    "red and blue": dict(practical=0.0, window=46, color="#2A62FF", shaft=0, haze=0.03, sky=("rooftop_night", 0.15), finish="noir", exposure=0.3),
    "red": dict(practical=0.0, window=40, color="#FF2A14", shaft=0, haze=0.03, sky=("rooftop_night", 0.15), finish="noir", exposure=0.3),
}


# Places of work where the lamps are on in the daytime too
LIT_BY_DAY = {"warehouse", "factory", "lab", "archive", "bank", "hangar"}


def mood(s, name="lamp light", subject=None, cam=None, rim=True, people=()):
    """Lights a set. The people get a thin edge of light from behind, off the camera's axis; those
    lamps touch only them (light linking), so no unexplained glow lands on a wall."""
    only = [o for p in people for o in p.everything()] or None
    if name not in MOODS:
        raise KeyError(f"no mood called '{name}'; known: {', '.join(MOODS)}")
    m = dict(MOODS[name])
    if name == "day" and (s.name in LIT_BY_DAY or getattr(s, "lit", False)):
        m["practical"], m["exposure"] = 1.0, 0.25
        for o in s.coll.objects:
            if o.type == "LIGHT" and o.name.startswith("Practical"):
                o.data.color = light.kelvin(5000)[:3]  # work lamps, not an evening's bulbs
    for o in s.coll.objects:
        if o.type == "LIGHT" and o.name.startswith("Practical"):
            o.data.energy *= m["practical"]
            if not m["practical"]:
                o.hide_render = True
    if not m["practical"]:
        for mat in bpy.data.materials:
            if mat.name.startswith("emit"):
                mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value *= 0.02
    if s.name in OUTDOORS:
        return _outdoors(s, name, m, subject, cam, only)
    sky, seen = m["sky"]
    light.sky(getattr(s, "view", {}).get(name) or (s.outside if s.outside and "night" in sky else sky), 0.02 if m["window"] < 60 else 0.25, seen=seen / (0.02 if m["window"] < 60 else 0.25))
    big = max((w[1][0] * w[1][1] for w in s.windows), default=1)
    for i, (c, size, inward) in enumerate(s.windows):
        share = size[0] * size[1]
        light.window_light(c, size, inward, m["window"] * share, m["color"], m["shaft"] if m["shaft"] and share > big * 0.5 else 0, s.coll)
    pane, _, glow = light.glow_material("Roof light haze")
    glow("#C9DCEB", 1.5)
    for a, b in getattr(s, "shafts", []) if m["shaft"] or m["window"] > 60 else []:
        # A roof light, so that the shaft begins somewhere. Late in the day it brings only the sky.
        light.lamp("SPOT", "Shaft", a, b, 900 * (3 if m["shaft"] else 1.5), 0.25, 6200, spot=24, blend=0.25, coll=s.coll)
        o = geo.box("Roof light", (1.1, 0.8, 0.03), Vector(a) + Vector((0, 0, 0.04)), pane, s.coll)
        o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False  # the lamp gives the light
    w, d, h = s.size
    # Save the volume for shafts of light. In a windowless room graze the far wall instead.
    mist = bool(m["haze"] and (s.windows or getattr(s, "shafts", None)))
    bpy.context.scene["room_mist"] = mist
    if mist:
        k = 2.4 / max(w, d, 3)
        light.haze((-w / 2 + 0.02, -d / 2 - 3, 0.01), (w / 2 - 0.02, d / 2 - 0.02, h - 0.01), m["haze"] * min(1.6, k * 2.2), 0.55)
    if subject is not None:
        t = Vector(subject)
        c = Vector(cam) if cam is not None else Vector((1, -3, 1.5))
        view = (t - c).normalized()
        side = Vector((-view.y, view.x, 0)).normalized()
        light.catchlight(people, c, t)
        if not s.windows and people:
            light.lamp("AREA", "Wall bounce", (w * 0.35, d * 0.36, h * 0.76), (0, d / 2, 1.2), 16, 0.8, "#75ABCA", size_y=1.4, coll=s.coll)
        if not s.windows and name in ("day", "late sun"):
            light.lamp("AREA", "Key", t - view * 1.6 + side * 1.9 + Vector((0, 0, 1.4)), t, 120, 1.6, m["color"], coll=s.coll)
        if rim:
            p = t + view * 1.5 - side * 1.3 + Vector((0, 0, 1.15))
            p.x, p.y = max(-w / 2 + 0.25, min(w / 2 - 0.25, p.x)), max(-d / 2, min(d / 2 - 0.25, p.y))
            p.z = min(h - 0.15, p.z)
            light.lamp("AREA", "Rim", p, t + Vector((0, 0, 0.25)), 34 if name != "day" else 14, 0.32, "#8FC3D9" if name not in ("late sun", "red", "red and blue") else ("#FFC98A" if name == "late sun" else "#FF3A1E"), size_y=0.85, only=only, coll=s.coll)
            at = [Vector(a) for a in getattr(s, "practicals_at", [])]
            if m["shaft"] and people:  # low sun, on the one the picture is of
                light.sunbeam(min(people, key=lambda q: (q.head() - t).length), c, 2900, 30000, only)
            elif m["practical"] and at:  # the lamp in the picture gets help from one just outside it
                near = min(at, key=lambda a: (a - t).length)
                k = near + (t - near) * 0.12 - Vector((view.x, view.y, 0)) * 0.55 + Vector((0, 0, 0.22))
                light.lamp("AREA", "Key", k, t, 7.5 * m["practical"], 0.3, 4600, only=only, coll=s.coll)
            elif m["practical"] and people:
                for q in people:
                    light.face_key(q, c, 3800 if name != "cold" else 5600, 9 * m["practical"])
            elif m["practical"]:
                light.lamp("AREA", "Key", t - view * 1.25 - side * 1.0 + Vector((0, 0, 0.5)), t, 9 * m["practical"], 0.6, 3800 if name != "cold" else 5600, coll=s.coll)
            f = t - view * 2.2 + side * 1.7 + Vector((0, 0, 0.5))
            light.lamp("AREA", "Fill", f, t, 8 if name not in ("day", "late sun") else 16, 1.8, "#94B6D3" if name == "late sun" else m["color"] if name != "lamp light" else 5600, only=only, coll=s.coll)
    light.not_in([o for o in s.coll.objects if o.name.startswith("Mirror")])
    return m


def _outdoors(s, name, m, subject, cam, only):
    """Open air: the sky does most of the work, a low sun or the street's own lamps the rest."""
    if name in ("day", "late sun"):
        light.sky(*(getattr(s, "sky", ("belfast_sunset_puresky", 0.55)) if name == "late sun" else ("kloofendal_overcast_puresky", 0.9)))
        if name == "late sun":
            az, up, power = getattr(s, "sun", (205, 14, 4.0))
            light.sun(az, up, power, 3300, 0.8)
    else:
        light.sky("qwantani_night_puresky", 0.05, seen=6.0)
        light.lamp("SUN", "Moon", (30, 60, 60), (0, 0, 0), 0.05 if name != "red" else 0.02, 2.0, m["color"], coll=s.coll)
    w, d, h = s.size
    if s.name != "open":  # there the distance does it, see light.air
        light.haze((-40, -30, -0.05), (40, 80, 26), {"day": 0.004, "late sun": 0.007}.get(name, 0.012), 0.6)
    if subject is not None and only:
        t, c = Vector(subject), Vector(cam)
        view = (t - c).normalized()
        side = Vector((-view.y, view.x, 0)).normalized()
        light.lamp("AREA", "Rim", t + view * 1.8 - side * 1.4 + Vector((0, 0, 1.3)), t, 60 if name not in ("day",) else 25, 0.5, "#FFB468" if name in ("lamp light", "late sun") else m["color"], only=only, coll=s.coll)
        light.lamp("AREA", "Fill", t - view * 2.4 + side * 1.6 + Vector((0, 0, 0.8)), t, 10, 1.6, "#9FC0E8", only=only, coll=s.coll)
    return m
