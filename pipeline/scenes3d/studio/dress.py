"""Dresses a paper room: the bare walls of a set become sheets that overlap, with a darker one along the floor and,
where the camera looks and nothing else hangs, a window cut from layers with a paper town behind it."""
import math

import bpy
from mathutils import Matrix, Vector

from . import cards, core
from .sets import on_wall

SIDES = ("back", "left", "right")
FIXED = ("Panel", "Dado", "Skirting", "Architrave", "Rail", "Jamb", "Bar", "Sill", "Door", "Lower wall", "Mullion", "Beam")
WOODS = ("#8C5A34", "#A87B48", "#BE925E", "#CDA673", "#D9C7A6")


def beneath(subject, wall):
    """The wood for a desk or a table: what stands on it and who sits at it are seen against it."""
    score = [min([cards.apart(w, x) for x in subject] + [cards.apart(w, wall) + 14]) for w in WOODS]
    return next((w for w, s in zip(WOODS, score) if s >= 38), WOODS[score.index(max(score))])


def _length(st, side):
    return st.size[0] if side == "back" else st.size[1]


def _across(st, side, p):
    """(along the wall, height, off the wall) of a point."""
    base, _ = on_wall(st, side, 0, 0, 0)
    u, _ = on_wall(st, side, 1, 0, 0)
    n, _ = on_wall(st, side, 0, 0, 1)
    d = Vector(p) - base
    return d.dot(u - base), d.z, d.dot(n - base)


def _hung(st, side, objs, near=0.45):
    """What is on or before a wall: [(from, to, bottom, top, how far it comes out, its name)]"""
    out = []
    for o, (lo, hi) in objs:
        pts = [_across(st, side, (x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
        us, zs, ds = zip(*pts)
        if min(ds) < near and max(ds) > -0.12 and max(us) - min(us) < 0.8 * _length(st, side):
            out.append((min(us), max(us), min(zs), max(zs), max(ds), o.name))
    return out


def _free(taken, a, b, least):
    """Stretches of a..b that nothing takes, the widest first."""
    out, x = [], a
    for lo, hi in sorted((max(a, t[0]), min(b, t[1])) for t in taken if t[1] > a and t[0] < b):
        if lo - x >= least:
            out.append((x, lo))
        x = max(x, hi)
    if b - x >= least:
        out.append((x, b))
    return sorted(out, key=lambda r: r[0] - r[1])


def _seen(cam, scene, p):
    from bpy_extras.object_utils import world_to_camera_view

    v = world_to_camera_view(scene, cam, Vector(p))
    return v if v.z > 0 else None


def dress(s, shop, wall, make):
    """make: paper.py's own tools (plate, rect, card, glow)."""
    st, sc = s.set, bpy.context.scene
    if st.size[2] > 4.2 or max(st.size[:2]) > 11:
        return  # a hall is dressed by what stands in it
    plate, rect, card, glow = make
    room = [(o, core.bbox([o])) for o in st.coll.all_objects if o.type == "MESH" and not o.hide_render and o.name in sc.objects and not o.get("cut")]
    room = [(o, b) for o, b in room if not o.name.startswith(("Wall", "Floor", "Ceiling", "Haze"))]
    h = st.size[2]
    trim = cards.shade(wall, 1.18)
    sc.frame_set(s.frames)
    bpy.context.view_layer.update()
    town = []

    def on(side, name, outline, off, thick, mat, holes=(), tilt=0.0):
        p, t = on_wall(st, side, 0, 0, off)
        o = plate(name, outline, thick, mat, p, (math.pi / 2, tilt, math.radians(t)), holes)
        o["cut"] = True
        return o

    for side in SIDES:
        L = _length(st, side)
        hung = _hung(st, side, room)
        r = core.rng(int(1000 * L) + SIDES.index(side), "sheets")
        n = on_wall(st, side, 0, 0, 1)[0] - on_wall(st, side, 0, 0, 0)[0]
        for o, _ in room:  # a picture hangs on the sheets, not behind them
            mine = next((x for x in hung if x[5] == o.name), None)
            if mine and mine[4] < 0.09 and mine[2] > 0.3 and o.get("asset"):
                o.matrix_world = Matrix.Translation(n * 0.012) @ o.matrix_world
        open_ = []  # doors and windows go through the wall
        for c, (w, wh), inward in st.windows:
            u, z, d = _across(st, side, c)
            if abs(d) < 0.5:
                open_.append((u - w / 2 - 0.10, u + w / 2 + 0.10, z - wh / 2 - 0.12, z + wh / 2 + 0.08))
        open_ += [(a - 0.02, b + 0.02, z0, z1) for a, b, z0, z1, _, n in hung if n.startswith(("Door", "Architrave"))]
        # Sheets as wide as card is sold, each a little over the next and none of them quite straight.
        x, i = -L / 2, 0
        while x < L / 2 - 0.05:
            w = min(r.uniform(0.95, 1.35), L / 2 - x)
            if not any(a < x + w and b > x for a, b, _, _ in open_):
                on(side, "Wall sheet", rect(x - 0.012, 0.0, x + w + 0.012, h - 0.01), 0.002 + 0.002 * (i % 2), 0.002, card(cards.shade(wall, r.uniform(0.93, 1.07)), min(shop.grain, 1.4), 0.004, wear=0.55, rough=1.6), tilt=r.uniform(-0.0022, 0.0022))
            x, i = x + w, i + 1
        if not any(n.startswith(("Panel", "Dado", "Lower wall")) for *_, n in hung):  # a second sheet along the floor
            up = min([0.92, *[z0 - 0.03 for _, _, z0, _ in open_ if z0 > 0.35]])
            for a, b in _free([t for t in open_ if t[2] < 0.35], -L / 2, L / 2, 0.15):
                on(side, "Lower sheet", rect(a, 0.0, b, up), 0.012, 0.006, card(cards.shade(wall, 0.74), min(shop.grain, 1.4), 0.005, wear=0.6, rough=1.6))
                on(side, "Edge strip", rect(a, up - 0.015, b, up + 0.035), 0.020, 0.008, card(trim, shop.grain, 0.004, wear=0.7))
        places = _free([(a - 0.06, b + 0.06) for a, b, z0, z1, _, _ in hung if z1 > 1.02] + [t[:2] for t in open_], -L / 2 + 0.12, L / 2 - 0.12, 1.25)
        for a, b in places:
            w = min(b - a - 0.15, 1.9)
            for u in ((a + b) / 2, a + w / 2 + 0.1, b - w / 2 - 0.1):
                v = _seen(s.cam, sc, on_wall(st, side, u, 1.65)[0])
                if v and 0.04 < v.x < 0.96 and 0.25 < v.y < 1.05:
                    town.append((min(abs(v.x - 0.28), abs(v.x - 0.72)) - 0.12 * w + (0.3 if v.y > 0.95 else 0), side, u, w))
    windowless = getattr(st, "plan", None) and st.plan.get("windows") == "none"
    shown = any((v := _seen(s.cam, sc, c)) and 0 < v.x < 1 and 0 < v.y < 1 for c, _, _ in st.windows)
    if town and not shown and not windowless:
        _, side, u, w = min(town)
        _window(on, rect, card, glow, shop, side, u, w, min(1.25, h - 1.30), trim, wall)
        s.paper_window = on_wall(st, side, u, 1.65, 0.3)[0]
    sc.frame_set(1)
    bpy.context.view_layer.update()


def _window(on, rect, card, glow, shop, side, u, w, high, trim, wall):
    """A shadow box: a lit sky, three rows of houses, and the frame cut from one sheet before them."""
    night = shop.mood in ("lamp light", "cold", "teal and amber", "red", "red and blue")
    z, r = 1.02, core.rng(int(100 * abs(u)) + 7, "window town")
    x0, x1 = u - w / 2, u + w / 2
    on(side, "Paper sky", rect(x0, z, x1, z + high), 0.012, 0.003, glow("#2C4A63" if night else "#F2D9A8", 0.75 if night else 1.0))
    tones = ("#22384D", "#1C2F42", "#16273A") if night else ("#D9A871", "#C08550", "#A5643C")
    for i, c in enumerate(tones):
        x, pts, lit = x0, [(x0, z)], []
        while x < x1 - 0.02:
            b = min(r.uniform(0.16, 0.36), x1 - x)
            top = z + high * (0.60 - 0.16 * i) * r.uniform(0.72, 1.08)
            pts += [(x, top), (x + b, top)]
            lit += [rect(x + 0.030 + q * 0.052, top - 0.075 - k * 0.085, x + 0.056 + q * 0.052, top - 0.032 - k * 0.085) for q in range(int((b - 0.045) / 0.052)) for k in range(7) if top - 0.075 - k * 0.085 > z + 0.02 and r.random() < (0.34 if night else 0.55)]
            x += b
        off = 0.030 + 0.026 * i
        on(side, "Paper town", [*pts, (x1, z)], off, 0.004, card(c, 1.6, 0.003, wear=0.6, lit=0.18), lit)
        if night:
            on(side, "Paper rooms", rect(x0, z, x1, z + high * (0.40 - 0.13 * i)), off - 0.008, 0.002, glow("#FFC872", 1.0))
    # The frame, its panes cut out, on a box as deep as the town
    nx, bar, rim = max(2, round(w / 0.6)), 0.032, 0.055
    pw = (w - (nx - 1) * bar) / nx
    split = z + high * 0.70
    panes = [rect(x0 + k * (pw + bar), a, x0 + k * (pw + bar) + pw, b) for k in range(nx) for a, b in ((z, split - bar / 2), (split + bar / 2, z + high))]
    c = card(trim, shop.grain, 0.004, wear=0.8)
    on(side, "Paper frame", rect(x0 - rim, z - rim, x1 + rim, z + high + rim), 0.112, 0.008, c, panes)
    for a, b, y0, y1 in ((x0 - 0.02, x0, z - 0.02, z + high + 0.02), (x1, x1 + 0.02, z - 0.02, z + high + 0.02), (x0, x1, z - 0.02, z), (x0, x1, z + high, z + high + 0.02)):
        on(side, "Paper box", rect(a, y0, b, y1), 0.056, 0.104, c)
    on(side, "Paper sill", rect(x0 - rim - 0.05, z - rim - 0.035, x1 + rim + 0.05, z - rim + 0.005), 0.090, 0.18, card(cards.shade(wall, 1.32), shop.grain, 0.004, wear=0.8))
