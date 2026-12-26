"""Rooms made for one film from a plain description (plans.py): their size, walls, windows, lamps, the piece of
furniture in the middle, shelves, and models from the library along the walls. Built from the parts of sets.py."""
import math

from mathutils import Vector

from . import assets, geo, light, plans, props
from . import materials as mt
from .core import bbox
from .sets import door, fill_shelves, on_wall, shell, window  # noqa: F401

GOODS = ["can_rusted", "cleaner_tin_01", "ceramic_vase_01", "wicker_basket_01", "plastic_bottle_gallon", "oil_tin", "CheeseBox_01", "russian_food_cans_01", "jug_01", "wooden_crate_02"]


def _wood(name):
    return mt.surface(plans.WOODS[name]) if plans.WOODS[name] else mt.paint("#CFCDC6", 0.35, 0.2)


def room(s, period=None, plan=None):
    """What nobody built beforehand. The side the camera looks from stays open, as in every set."""
    p = s.plan = plans.plan(plan or {})
    w, d, h = s.size = (p["width"], p["depth"], p["height"])
    age = max(0.15, min(1.0, (2025 - p["year"]) / 70))
    wood, dark = _wood(p["wood"]), mt.metal("gunmetal", 0.4)
    walls = mt.surface(plans.WALLS[p["walls"]]) if plans.WALLS[p["walls"]] else mt.wall_paint(plans.PAINTS[p["paint"]], age)
    trim = wood if p["wood"] not in ("steel", "white") else mt.paint("#CFC8B8", 0.5, 0.25)
    glass, panes = plans.windows(p)
    at, other = p["windowsAt"], "right" if p["windowsAt"] == "left" else "left"
    du = (w / 2 - 0.85) * (1 if at == "left" else -1)  # the door, away from the windows
    openings = {at: glass, **({"back": [(du, 0, 0.92, 2.08)]} if p["door"] else {})}
    rough = p["walls"] in ("corrugated iron", "concrete", "old brick")
    roof = mt.surface("corrugated iron") if p["ceiling"] == "iron roof" else mt.wall_paint("#CFCBC0", age)
    shell(s, mt.surface(plans.FLOORS[p["floor"]]), walls, roof, openings, None if rough else trim, beams=(mt.surface("dark planks"), 1.3) if p["ceiling"] == "beams" else None)
    s.view = {"day": "bethnal_green_entrance", "late sun": "between_bridges"}  # a street, not a bare sky
    frame = mt.paint("#CFC8B8", 0.5, 0.25) if p["windows"] == "wide" else dark if p["windows"] in ("factory", "glass wall", "high strip") else trim
    for g in glass:
        window(s, at, *g, grid=panes, frame=frame, sill=p["windows"] in ("small", "tall", "wide"), bar=0.035 if p["windows"] == "factory" else 0.045, blind=34 if p["blinds"] else None)
    if p["door"]:
        door(s, "back", du, mat=trim, glazed=rough is False and p["centre"] == "counter")
    _lower(s, p, trim, glass, at, du)
    s.taken = {"back": [(du - 0.62, du + 0.62)] if p["door"] else [], "left": [], "right": []}
    s.panes = {at: [(u - gw / 2, u + gw / 2, z) for u, z, gw, _ in glass]}
    s.lit = p["lamps"] == "strip lights"
    _lamps(s, p, other)
    top = _middle(s, p, wood, dark)
    if p["shelves"] != "none":
        _shelving(s, p, "back" if w >= d * 0.7 else other, wood)
    # What is on it tells the years; the rest the story puts there.
    if top:
        x, y, z = top
        if p["centre"] == "desk":
            if p["year"] < 1986:
                props.telephone((x + 0.56, y + 0.12, z), 160, s.coll)
            else:
                props.monitor((x - 0.46, y - 0.03, z), 194, s.coll, 0.5, old=p["year"] < 2004)
            props.papers((x + 0.08, y + 0.08, z), 5, 0.09, s.coll, s.seed, turn=180)
            props.folder((x + 0.36, y - 0.2, z), -20, 0.02, "#B9975E", s.coll)
        elif p["centre"] in ("table", "long table"):
            props.papers((x - 0.2, y, z), 3, 0.07, s.coll, s.seed, turn=175)
            props.mug((x + 0.36, y + 0.16, z), s.coll)
        if p["lamps"] == "desk lamp":
            props.bankers_lamp((x - 0.62 if p["centre"] == "desk" and p["year"] < 1986 else x + 0.24, y + 0.06, z), 90, s.coll, on=12)
            s.practicals_at = [(x - 0.6, y + 0.06, z + 0.3)]
    s.cam("wide", (w * 0.28, -d / 2 - 0.6, 1.5), (-0.2, 0.4, 1.05), 26, 4, (-0.4, 0.4, 0))
    s.cam("medium", (0.9, -1.9, 1.35), (0, 0.6, 1.1), 42, 2.4, (-0.3, 0.2, 0))


def _lower(s, p, trim, glass, at, du):
    """Panels, tiles or a band of paint on the lower part of the walls, broken by windows and the door."""
    up = plans.LOWER[p["lower"]]
    if not up:
        return
    mat = trim if p["lower"] == "wood panels" else mt.wall_tiles() if p["lower"] == "tiled" else mt.wall_paint("#4C5A4E" if p["paint"] not in ("dark green", "navy", "dark red") else "#B9AE93")
    for side in ("back", "left", "right"):
        L = s.size[0] if side == "back" else s.size[1]
        top = min([up, *[g[1] - 0.04 for g in glass if side == at]])  # it stops under the sills
        if top < 0.3:
            continue
        runs = [(-L / 2, L / 2)]
        if side == "back" and p["door"]:
            runs = [(-L / 2, du - 0.56), (du + 0.56, L / 2)]
        for a, b in runs:
            if b - a < 0.15:
                continue
            q, t = on_wall(s, side, (a + b) / 2, 0.0 if p["lower"] != "wood panels" else 0.02, 0.01)
            if p["lower"] == "wood panels":
                n = max(1, round((b - a) / 0.68))
                step = (b - a) / n
                for i in range(n):
                    q, t = on_wall(s, side, a + step * (i + 0.5), 0.14, 0.02)
                    geo.box("Panel", (step - 0.04, 0.035, top - 0.16), q, mat, s.coll, (0, 0, math.radians(t)), edge=0.01)
            else:
                geo.box("Lower wall", (b - a, 0.014, top), q, mat, s.coll, (0, 0, math.radians(t)), edge=0.002)
            q, t = on_wall(s, side, (a + b) / 2, top - 0.01, 0.02)
            geo.box("Dado", (b - a, 0.045, 0.045), q, trim, s.coll, (0, 0, math.radians(t)), edge=0.01)


def _lamps(s, p, other):
    w, d, h = s.size
    kind = p["lamps"]
    if kind == "hanging lamps":
        z = min(h - 0.55, 2.15 if h < 3.6 else h * 0.62)
        big = max(1.0, z / 2.1)
        nx, ny = max(1, round((w - 1) / (2.6 * big))), max(1, round((d - 1) / (3.0 * big)))
        for i in range(nx):
            for j in range(ny):
                x, y = (i - (nx - 1) / 2) * w / nx, 0.25 + (j - (ny - 1) / 2) * d / ny
                props.pendant((x, y, z), h - z, s.coll, on=42 * big * big, radius=0.17 * big, glow=2900, spot=118)
    elif kind == "strip lights":
        white = mt.paint("#C9CDCB", 0.4, 0.1)
        nx, ny = max(1, round(w / 3.0)), max(1, round(d / 3.2))
        z = min(h - 0.08, 4.2)
        for i in range(nx):
            for j in range(ny):
                x, y = (i - (nx - 1) / 2) * w / nx, 0.1 + (j - (ny - 1) / 2) * d / ny
                geo.box("Tube light", (1.3, 0.2, 0.05), (x, y, z), white, s.coll)
                geo.box("Tube", (1.2, 0.12, 0.01), (x, y, z - 0.012), mt.emit("#E4F0F6", 8), s.coll, edge=0)
                light.lamp("AREA", "Practical", (x, y, z - 0.03), (x, y, 0), 50 * (z / 2.8) ** 1.5, 1.2, 5200, 0.15, coll=s.coll)
                if h - z > 0.3:
                    for k in (-0.5, 0.5):
                        geo.tube("Cord", [(x + k, y, z + 0.05), (x + k, y, h)], 0.004, mt.rubber(), s.coll)
    elif kind == "wall lights":
        brass = mt.metal("brass", 0.3)
        for side, us in (("back", (-w * 0.2, w * 0.2)), (other, (-d * 0.12, d * 0.28))):
            for u in us:
                q, t = on_wall(s, side, u, 1.95, 0.1)
                shade = geo.lathe("Lamp shade", [(0.10, 0.0), (0.065, 0.17), (0.063, 0.17), (0.098, 0.0)], q, mt.emit("#FFC98A", 2.4), s.coll)
                shade.visible_shadow = False
                back, _ = on_wall(s, side, u, 1.99, 0.0)
                geo.tube("Arm", [back, q + Vector((0, 0, 0.04))], 0.008, brass, s.coll)
                light.practical(q + Vector((0, 0, 0.08)), 34, 2700, 0.05, s.coll)


def _middle(s, p, wood, dark):
    """The piece in the middle, its chairs, and where people go: the first behind it, the second before it."""
    w, d, _ = s.size
    kind = p["centre"]
    win = -1 if p["windowsAt"] == "left" else 1
    leather, top = "#241710" if p["year"] < 1990 else "#17181A", None
    if kind == "desk":
        props.desk((1.75, 0.82, 0.75), (0, 0.35, 0), 0, wood, s.coll)
        props.office_chair((0, 1.08, 0), 0, leather, s.coll)
        props.plain_chair((0.62, -0.75, 0), 168, s.coll, wood=wood)
        s.mark("desk", (0, 1.03, 0), 0, "write")
        s.mark("visitor", (0.6, -0.71, 0), 168, "sit")
        s.mark("beside desk", (-1.25 * win, 0.65, 0), 50 * win, "look at paper")
        top = (0, 0.35, 0.75)
    elif kind == "table":
        props.table((1.5, 0.85, 0.75), (0, 0.1, 0), 0, wood, wood if p["wood"] != "steel" else dark, s.coll)
        for x, y, t in ((0, 0.98, 0), (0.05, -0.8, 180)):
            props.plain_chair((x, y, 0), t, s.coll, wood=wood)
        s.mark("far side", (0, 0.93, 0), 0, "sit at desk")
        s.mark("near side", (0.05, -0.78, 0), 180, "sit at desk")
        s.mark("standing", (-1.3 * win, 0.3, 0), 60 * win, "arms crossed")
        top = (0, 0.1, 0.75)
    elif kind == "long table":
        L = min(w - 2.2, 6.0)
        props.table((L, 1.15, 0.75), (0, 0, 0), 0, wood, dark if p["year"] > 1990 else wood, s.coll, leg=0.08)
        n = max(2, int(L // 1.05))
        for i in sorted(range(n), key=lambda i: abs(i - (n - 1) / 2)):
            x = (i - (n - 1) / 2) * L / n
            for side in (1, -1):
                props.office_chair((x + s.rng.uniform(-0.05, 0.05), side * 1.02, 0), (0 if side > 0 else 180) + s.rng.uniform(-8, 8), leather, s.coll)
                s.mark(f"{'far' if side > 0 else 'near'} {i + 1}", (x, side * 0.98, 0), 0 if side > 0 else 180, "sit at desk")
        s.mark("head", (L / 2 + 0.6, 0.3, 0), -75, "talk open")
        top = (0, 0, 0.75)
    elif kind in ("counter", "bench"):
        L = min(w - 1.8, 4.2 if kind == "counter" else 3.4)
        z = 0.94 if kind == "counter" else 0.9
        geo.box("Counter" if kind == "counter" else "Bench", (L, 0.66, z - 0.04), (0, 0.45, 0), wood, s.coll, edge=0.01)
        geo.box("Counter top" if kind == "counter" else "Bench top", (L + 0.12, 0.78, 0.04), (0, 0.45, z - 0.04), mt.surface("terrazzo") if kind == "counter" and p["wood"] == "white" else wood, s.coll, edge=0.01)
        n = max(2, round(L / 0.62))
        for i in range(n):
            geo.box("Panel", (L / n - 0.06, 0.03, z - 0.28), (-L / 2 + (i + 0.5) * L / n, 0.115, 0.12), wood, s.coll, edge=0.012)
        s.mark("behind", (0, 1.16, 0), 0, "look at paper" if kind == "counter" else "lean on desk")
        s.mark("before", (0.35, -0.45, 0), 172, "stand relaxed")
        s.mark("end", (-(L / 2 + 0.45) * win, 0.5, 0), 70 * win, "arms crossed")
        top = (0, 0.45, z)
    else:
        s.mark("middle", (0, 0.2, 0), 0, "stand relaxed")
        s.mark("beside", (0.95, 0.45, 0), -20, "stand")
    s.mark("window", (win * (w / 2 - 0.75), -0.25, 0), 78 * win, "hands behind")
    s.mark("wall", (-win * (w / 2 - 0.8), 0.9 if d > 5 else 0.6, 0), 30 * win, "arms crossed")
    s.subject = (0, 0.8 if kind != "nothing" else 0.2, 1.05)
    return top


def _shelving(s, p, side, wood):
    """Shelves along a wall with something on them: an empty shelf says that a business has closed."""
    L = (s.size[0] if side == "back" else s.size[1]) - 0.3
    runs, a = [], -L / 2
    for b, c in sorted(s.taken[side]):
        runs.append((a, b - 0.05))
        a = c + 0.05
    runs.append((a, L / 2))
    a, b = max(runs, key=lambda r: r[1] - r[0])
    b = min(b, a + 6.5)
    if b - a < 0.9:
        return
    s.taken[side].append((a, b))
    what, high = p["shelves"], min(2.3, s.size[2] - 0.3)
    st = mt.paint("#5C6660", 0.45, 0.5) if what in ("files", "boxes") else wood
    boxes = [mt.paper("#A88B60", age=0.7), mt.paper("#8F7B5C", age=0.7), mt.paint("#4A5A58", 0.7, 0.4)]
    dep = 0.4 if what in ("files", "boxes") else 0.34
    levels = [0.12 + i * (high - 0.12) / 5 for i in range(6)]

    def put(u, z):
        return on_wall(s, side, u, z, dep / 2 + 0.01)

    n = max(1, round((b - a) / 1.1))
    for i in range(n + 1):
        q, t = put(a + (b - a) * i / n, 0)
        geo.box("Side", (0.03, dep, high), q, st, s.coll, (0, 0, math.radians(t)))
    q, t = on_wall(s, side, (a + b) / 2, 0, 0.012)
    geo.box("Shelf back", (b - a, 0.012, high), q, st, s.coll, (0, 0, math.radians(t)), edge=0)
    for z in levels:
        q, t = put((a + b) / 2, z - 0.025)
        geo.box("Shelf", (b - a, dep, 0.025), q, st, s.coll, (0, 0, math.radians(t)))
    if what == "goods":
        assets.prefetch(models=GOODS)
    for k, z in enumerate(levels[:-1]):
        room_up = levels[1] - levels[0] - 0.05
        for i in range(n):
            u, end = a + (b - a) * i / n + 0.05, a + (b - a) * (i + 1) / n - 0.05
            if what == "books":
                if s.rng.random() < 0.9:
                    q, t = on_wall(s, side, u, z, dep / 2)
                    props.books(tuple(q), (end - u) * s.rng.uniform(0.6, 1), s.coll, s.seed + k * 17 + i, t, min(0.29, room_up), 0.19, 0.12)
                continue
            while u < end:
                if what == "goods":
                    name = s.rng.choice(GOODS)
                    size = assets.size(name)
                    f = min(1.0, room_up * 0.95 / max(size.z, 0.01), dep / max(size.y, 0.01))
                    for _ in range(s.rng.randrange(1, 4)):
                        if u + size.x * f > end:
                            break
                        q, t = put(u + size.x * f / 2, z)
                        s.model(name, tuple(q), t + s.rng.uniform(-9, 9), scale=f)
                        u += size.x * f + 0.02
                    u += 0.05
                    continue
                wide = s.rng.uniform(0.09, 0.2) if what == "files" else s.rng.uniform(0.24, 0.46)
                if u + wide > end:
                    break
                if s.rng.random() < 0.88:
                    tall = min(room_up, s.rng.uniform(0.24, 0.36))
                    q, t = put(u + wide / 2, z)
                    geo.box("Box", (wide - 0.008, dep * 0.9, tall), q, s.rng.choice(boxes), s.coll, (0, 0, math.radians(t + s.rng.uniform(-2, 2))))
                    if s.rng.random() < 0.7:
                        q, t = on_wall(s, side, u + wide / 2, z + tall * 0.45, dep * 0.95 + 0.012)
                        geo.box("Label", (min(0.08, wide * 0.6), 0.001, 0.05), q, mt.paper(), s.coll, (0, 0, math.radians(t)), edge=0)
                u += wide


def along(s, pieces, make):
    """Models from the library, with their backs to the walls. make(piece) gives a root and what hangs on it."""
    by = {}
    for t in pieces:
        for _ in range(max(1, min(8, int(t.get("count") or 1)))):
            by.setdefault(t.get("wall") if t.get("wall") in ("back", "left", "right") else "back", []).append(t)
    out, high_ones = [], {k: list(v) for k, v in s.taken.items()}  # the door and shelves reach up to where pictures hang
    for side, ts in by.items():
        L = (s.size[0] if side == "back" else s.size[1]) - 0.1
        ready = []
        for t in ts:
            made = make(t)
            if made:
                lo, hi = bbox(made[1])
                ready.append((t, made, lo, hi))
        for hung in (False, True):  # what hangs goes above what stands
            mine = [x for x in ready if bool(x[0].get("hangs")) == hung]
            taken = list(high_ones[side] if hung else s.taken[side])
            tall = [x[3].z - x[2].z for x in mine]
            low = min(tall, default=0)
            taken += [(a, b) for a, b, z in s.panes.get(side, ()) if hung or low > z]
            at = plans.fit(L, [x[3].x - x[2].x for x in mine], taken)
            for (t, (root, objs), lo, hi), u, high in zip(mine, at, tall):
                if u is None:  # no wall left for it
                    for o in objs:
                        o.hide_render = o.hide_viewport = True
                    continue
                if not hung:
                    s.taken[side].append((u - (hi.x - lo.x) / 2, u + (hi.x - lo.x) / 2))
                    if high > 1.3:
                        high_ones[side].append(s.taken[side][-1])
                z = max(1.62 - high / 2, 1.05) if hung else 0.0
                q, turn = on_wall(s, side, u, min(z, s.size[2] - high - 0.1), (hi.y - lo.y) / 2 + (0.005 if hung else 0.03))
                c = (lo + hi) / 2
                a = math.radians(turn)
                root.rotation_euler.z = a
                root.location = q - Vector((c.x * math.cos(a) - c.y * math.sin(a), c.x * math.sin(a) + c.y * math.cos(a), lo.z))
                out += objs
    return out
