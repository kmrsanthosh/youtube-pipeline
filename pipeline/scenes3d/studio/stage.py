"""Any scene at all. A scene is a place, the things in it, the people, what happens, the light and the
camera, given as data; nothing here is a template for one subject.

A scene is a moment held still. People and things don't move: the camera, the focus and sometimes the
light do ("alive": true brings the older, moving version back).

    {"kind": "scene", "place": "open" | "studio" | "model" | "air" | "land desert" | "city" | any set of sets.py,
     "mood": …, "ground": …,
     "things": [{"id": "plane", "model": {…found by shelf…}, "long": 29, "front": 90,
                 "at": [x, y] | "centre", "on": id, "beside": id, "side": "left|right|front|behind",
                 "turn": deg, "count": n, "arrange": "row|grid|ring|scatter", "gap": m,
                 "does": "nothing|apart", "amount": …}],
     "people": [{"cast", "pose", "face", "at", "beside": id | "person 1", "faces": id | "person 2"}],
     "glow": id (place "model": the part in orange),
     "camera": {"on": id | "people" | "all", "shot": …, "move": …, "angle": deg, "eye": "low|eye|high|top", "to": id,
                "light": "steady|comes up|silhouette"}}

Metres, +Z up, and things face -Y. Ready-made models come first: a thing is a model from shelf.py, a Poly
Haven model ("poly": id), and only when neither could be had one of the engine's own props ("own": name)."""
import math

import bpy
from mathutils import Quaternion, Vector

from . import assets, camera, check, core, geo, light, looks, machines, models, nodes, people, plants, props, rooms, sets
from . import materials as mt
from .core import collection, key, rng

SIDES = {"right": (1, 0), "left": (-1, 0), "front": (0, -1), "behind": (0, 1)}


class Thing:
    def __init__(self, name, objs):
        self.id, self.objs, self.flat = name, objs, None  # flat: the height other things stand on, when it isn't its top
        self.on, self.roots, self.moved = None, [], False

    def box(self):
        return core.bbox(self.objs)

    def top(self):
        return self.box()[1].z

    def centre(self):
        lo, hi = self.box()
        return (lo + hi) / 2


# ---- places --------------------------------------------------------------------------------------
def _place(s, spec):
    """Builds the place; returns (its Set, the middle of its free floor, how much room there is)."""
    from . import build

    name, mood = spec.get("place", "studio"), spec.get("mood", "day")
    if name in sets.SETS:
        st = sets.build(name, seed=spec.get("seed", 0), period=spec.get("period"), mood=mood, plan=spec.get("room"))
        return st, Vector((0, 0, 0)), min(st.size[0], st.size[1]) / 2 - 0.4
    st = sets.Set(name, spec.get("seed", 0), mood)
    if name == "open":
        st.size = (400, 400, 60)
        g = spec.get("ground", "concrete")
        mat = mt.surface(g) if g in mt.SURFACES else mt.surface("concrete")
        geo.box("Ground", (6000, 6000, 0.1), (0, 0, -0.1), mat, st.coll, edge=0)
        night = mood not in ("day", "late sun")
        if g != "sand":
            _treeline(st.coll, spec.get("seed", 0), snow=g == "snow")
        s.haze = dict(haze=0.95, haze_color="#0B1118" if night else "#B9C4CC" if mood == "day" else "#B79A84", haze_near=60, haze_far=700)
        return st, Vector((0, 0, 0)), 150
    if name in ("studio", "model"):
        st.size = (60, 60, 20) if name == "studio" else (4000, 4000, 600)
        return st, Vector((0, 0, 0)), 25 if name == "studio" else 900
    if name == "air":
        build.air(s, spec)
        return st, Vector((0, 0, 0)), 500
    if name == "city" or name.startswith("land"):
        sub = {**spec, "mood": {"lamp light": "night", "cold": "night", "late sun": "dusk", "day": "day"}.get(mood, "dusk"), "move": "street"} if name == "city" else {**spec, "land": name.split(" ", 1)[-1]}
        (build.city_scene if name == "city" else build.landscape)(s, sub)
        bpy.data.objects.remove(s.cam)
        s.cam = None
        at = Vector(getattr(s, "origin", (0, 0, 0)))
        return st, at, 60
    raise ValueError(f"no place '{name}'; known: open, studio, air, city, land desert|hills|lake|mountains|sea, {', '.join(sets.SETS)}")


def _treeline(coll, seed, snow=False):
    """Trees far off, all the way round: open ground is not empty to the horizon."""
    r = rng(seed, "treeline")
    plants.hidden()
    kinds = [plants.sized([plants.conifer(seed * 7 + k) if snow or k == 2 else plants.broadleaf(seed * 7 + k, leaves=2600)], 1.0)[0] for k in range(3)]
    points = []
    for i in range(420):
        a, far = 2 * math.pi * r.random(), 210 + 330 * r.random() ** 1.5
        if math.sin(a * 3 + seed) + 0.5 * math.sin(a * 7) > -0.75:  # with gaps in it
            points.append((far * math.cos(a), far * math.sin(a), 0, r.uniform(0, 6.3), r.uniform(9, 17), r.randrange(3)))
    nodes.place_many("Treeline", kinds, points, coll)


# ---- things --------------------------------------------------------------------------------------
def _make(t, coll, s):
    """One copy of a thing, standing at the origin. Downloaded models first, own props last."""
    size = {k: t[k] for k in ("long", "tall") if t.get(k)}
    tries = [("model", m) for m in ([t["model"]] if t.get("model") else []) + list(t.get("others") or [])]
    for _, m in tries:
        try:
            if t.get("does") == "apart":
                try:
                    return models.bring_apart(m, **size, front=t.get("front", 0), coll=coll, label=t["id"])
                except ValueError as e:  # all of a piece: better whole than an empty stage
                    s.notes.append(f"{t['id']} could not be opened ({e}); it stands whole")
            return [models.bring(m, **size, front=m.get("front", t.get("front", 0)) if isinstance(m, dict) else t.get("front", 0), coll=coll, label=t["id"])]
        except Exception as e:
            assets.MISSING.append({"kind": "model", "id": t["id"], "error": f"{type(e).__name__}: {e}"[:200]})
            core.log(f"stage: {t['id']}: {e}")
    if t.get("poly"):
        o = assets.place(t["poly"], coll=coll, height=t.get("tall"), label=t["id"])
        if o:
            if t.get("long") and not t.get("tall"):
                o.scale = (t["long"] / max(o.dimensions.x / o.scale.x, o.dimensions.y / o.scale.y, 1e-6),) * 3
            return [o]
    if t.get("own") == "railway":
        return railway(coll)
    if t.get("own") == "papers":
        return props.papers((0, 0, 0), 5, 0.035, coll, s.spec.get("seed", 0) + sum(map(ord, t["id"])))  # it can be read from where the camera stands
    if t.get("own") == "money":
        return [props.money((0, 0, 0), (2, 2), 5, coll, s.spec.get("seed", 0))]
    make = getattr(props, str(t.get("own", "")).replace(" ", "_"), None) if t.get("own") in OWN else None
    if make:
        o = make(coll=coll)
        return o if isinstance(o, list) else [o]
    s.notes.append(f"nothing could be found for '{t['id']}'; it is not in the scene")
    return None


def railway(coll=None, long=260.0):
    """Two rails on sleepers in a bed of stones, running along Y: for a train to stand on."""
    steel, wood, bed = mt.metal("steel", 0.35), mt.surface("oak"), mt.surface("soil")
    # A bank that goes well into the ground, so that no edge of it hangs in the air on a slope.
    parts = [geo.prism("Bed", [(-7.5, -4), (7.5, -4), (2.1, 0.12), (-2.1, 0.12)], long, (0, long / 2, 0), bed, coll, (math.pi / 2, 0, 0), edge=0)]
    for x in (-0.75, 0.75):
        parts += [geo.box("Rail foot", (0.14, long, 0.03), (x, 0, 0.26), steel, coll, edge=0), geo.box("Rail", (0.07, long, 0.13), (x, 0, 0.28), steel, coll, edge=0.01)]
    one = geo.box("Sleeper", (2.5, 0.24, 0.16), (0, 0, 0.11), wood, coll, edge=0.015)
    n = int(long / 0.65)
    m = one.modifiers.new("Along", "ARRAY")
    m.use_relative_offset, m.use_constant_offset, m.constant_offset_displace, m.count = False, True, (0, 0.65, 0), n
    one.location.y = -long / 2 + 0.3
    return [*parts, one]


OWN = {"table", "desk", "carton", "crate_pallet", "filing_cabinet", "mug", "telephone", "folder", "office_chair", "plain_chair", "papers", "money"}


class _Top:
    def __init__(self, o):
        self.o = o

    def box(self):
        """Of its widest flat part: the top of a desk, not the desk with its handles."""
        parts = [x for x in (self.o, *self.o.children_recursive) if x.type == "MESH"]

        def wide(b):
            return (b[1].x - b[0].x) * (b[1].y - b[0].y) + b[1].z * 0.01

        return max((core.bbox([x]) for x in parts), key=wide) if parts else core.bbox([self.o])


def _furniture(st, name, home=None):
    """The piece of the set called this (the desk of the office, the counter of the shop): the widest, and of several alike the nearest."""
    if not name:
        return []
    word = str(name).lower()
    found = [_Top(o) for o in st.coll.all_objects if word in o.name.lower() and (o.type == "MESH" or o.children)]

    def wide(t):
        a, b = t.box()
        return (b.x - a.x) * (b.y - a.y) if min(b.x - a.x, b.y - a.y) > 0.3 else 0

    def far(t):
        a, b = t.box()
        return ((a + b) / 2 - home).to_2d().length if home else 0

    return sorted((t for t in found if wide(t) > 0), key=lambda t: (-round(wide(t), 1), far(t)))[:1]


def _make_room(st, top, box):
    """What the place itself has lying on its bench is cleared away where something of the story goes."""
    a, b = top.box()
    own = {o.name for o in (top.o, *top.o.children_recursive)}
    gone = 0
    for o in list(st.coll.all_objects):
        if o.type != "MESH" or o.name in own or o.hide_render:
            continue
        lo, hi = core.bbox([o])
        on_it = lo.z > b.z - 0.03 and lo.z < b.z + 0.1 and hi.z > b.z + 0.03 and lo.x > a.x - 0.3 and hi.x < b.x + 0.3 and lo.y > a.y - 0.3 and hi.y < b.y + 0.3
        if on_it and _clash((lo, hi), box):
            for part in (o, *([] if o.parent is None else o.parent.children_recursive)):
                part.hide_render = part.hide_viewport = True
            gone += 1
    return gone


def _surface(top, at, size):
    """How high something of this size stands on a piece of furniture or another thing at this place. Only that piece
    counts, and what lies flat on it (a blotter, a sheet): not the lamp or the vacuum cleaner that stands there too."""
    a, b = top.box()
    own = {o.name for o in (top.objs if isinstance(top, Thing) else (top.o, *top.o.children_recursive))}
    deps, found = bpy.context.evaluated_depsgraph_get(), []
    for dx in (-0.35, 0, 0.35):
        for dy in (-0.35, 0, 0.35):
            z = b.z + 0.5
            for _ in range(12):
                ok, hit, _n, _i, o, _m = bpy.context.scene.ray_cast(deps, Vector((at.x + dx * size.x, at.y + dy * size.y, z)), Vector((0, 0, -1)), distance=z - a.z)
                if not ok:
                    break
                if o.name in own or b.z - 0.01 < hit.z < b.z + 0.02:
                    if hit.z > a.z + 0.5 * (b.z - a.z):
                        found.append(hit.z)
                    break
                z = hit.z - 0.0005
    return max(found) if found else b.z


def _root(objs, name, coll):
    """An empty that carries all the pieces of a thing, so it is moved and turned as one."""
    e = core.empty(name + " root", (0, 0, 0), coll)
    for o in objs:
        if o.parent is None:
            o.parent = e
    return e


def _foot(objs):
    bpy.context.view_layer.update()
    lo, hi = core.bbox(objs)
    return lo, hi


def _clash(a, b, gap=0.0):
    (al, ah), (bl, bh) = a, b
    return al.x < bh.x + gap and ah.x > bl.x - gap and al.y < bh.y + gap and ah.y > bl.y - gap and al.z < bh.z - 0.02 and ah.z > bl.z + 0.02


def _free(want, size, taken, room, r):
    """The nearest place to `want` where a footprint of this size stands clear of everything."""
    for i in range(400):
        d = 0.0 if i == 0 else 0.18 * math.sqrt(i) * max(0.4, min(size.x, size.y))
        a = i * 2.39996
        p = want + Vector((math.cos(a) * d, math.sin(a) * d, 0))
        if i and max(abs(p.x), abs(p.y)) > room + max(abs(want.x), abs(want.y)):
            continue
        box = (Vector((p.x - size.x / 2, p.y - size.y / 2, p.z)), Vector((p.x + size.x / 2, p.y + size.y / 2, p.z + size.z)))
        if not any(_clash(box, b, 0.03) for b in taken):
            return p, i > 0
    return want, False


def _spots(t, size, r):
    """Offsets of the copies of a thing from its middle."""
    n, gap = max(1, min(int(t.get("count") or 1), 400)), t.get("gap")
    if n == 1:
        return [(0, 0, 0)]
    gx, gy = size.x + (gap if gap is not None else 0.25 * size.x), size.y + (gap if gap is not None else 0.25 * size.y)
    how = t.get("arrange", "row")
    if how == "grid":
        c = math.ceil(math.sqrt(n * gy / gx))
        rows = math.ceil(n / c)
        return [((i % c - (c - 1) / 2) * gx, (i // c - (rows - 1) / 2) * gy, 0) for i in range(n)]
    if how == "ring":
        rad = max(size.x, size.y) * n / (2 * math.pi) * 1.35 + (gap or 0)
        return [(rad * math.sin(a), -rad * math.cos(a), math.degrees(a)) for a in (2 * math.pi * i / n for i in range(n))]
    if how == "scatter":
        wide = math.sqrt(n) * max(gx, gy) * 0.9
        out = []
        for _ in range(n * 40):
            p = (r.uniform(-wide, wide), r.uniform(-wide, wide), r.uniform(-180, 180))
            if all(abs(p[0] - q[0]) > gx * 0.8 or abs(p[1] - q[1]) > gy * 0.8 for q in out):
                out.append(p)
            if len(out) == n:
                break
        return out
    return [((i - (n - 1) / 2) * gx, 0, 0) for i in range(n)]


def _act(s, root, t, size, i=0):
    """What a thing does during the shot. In a held moment nothing does: a machine is shown already open."""
    does, n = t.get("does"), s.frames
    k = t.get("amount")
    if not s.spec.get("alive"):
        if t.get("model") and s.spec.get("place") == "air":
            root.rotation_euler.y += math.radians(5)  # caught in a slight bank
        return
    if does == "drive":  # along its own front, passing its place halfway through
        way = Vector((math.sin(root.rotation_euler.z), -math.cos(root.rotation_euler.z), 0)) * (k or 6.0) * n / s.fps
        home = root.location.copy()
        for f, u in ((1, -0.5), (n + 1, 0.5)):
            key(root, "location", tuple(home + way * u), f, interp="LINEAR")
    elif does == "turn":
        z = root.rotation_euler.z
        for f, u in ((1, 0), (n + 1, 1)):
            key(root, "rotation_euler", z + math.radians(k or 40) * u, f, 2, "LINEAR")
    elif does in ("rise", "drop"):
        at = 1 + round(n * 0.08) + i * 3
        home, h = root.location.copy(), size.z
        off = -h * 1.05 if does == "rise" else max(1.5, h * 2.5)
        for f, u in ((at, off), (at + 26, 0.0)):
            key(root, "location", home.z + u, f, 2)
    elif does == "apart":  # together, then opened out and held
        for o in root.children:
            off = Vector(o.get("apart", (0, 0, 0))) * (k or 1.0)
            for f, u in ((1 + round(n * 0.12), 0.0), (1 + round(n * 0.62), 1.0)):
                key(o, "location", tuple(off * u), f)
    elif does == "fly":
        home, turn = root.location.copy(), root.rotation_euler.copy()
        for f in range(1, n + 7, 6):
            u, x = (f - 1) / max(1, n - 1), f / s.fps
            key(root, "location", tuple(home + Vector((0, 0.10 * math.sin(x * 0.7), 0.16 * math.sin(x * 0.9 + 1))) * max(1, size.x / 40)), f)
            key(root, "rotation_euler", (turn.x + math.radians(-1.2 + 2.4 * u), turn.y + math.radians((k or 7) * (0.5 + 0.5 * u)), turn.z), f)


# ---- camera --------------------------------------------------------------------------------------
EYES = {"low": -0.32, "eye": 0.08, "high": 0.55, "top": 1.6}
SHARE = {"establishing": 0.42, "wide": 0.58, "full": 0.80, "medium": 1.15, "close": 1.9, "macro": 3.2, "tele": 0.72, "hero": 0.86}


# How much of a person a shot shows, down from the top of the head, in metres
BUST = {"hero": 1.0, "medium": 0.78, "close": 0.36, "macro": 0.22}


def _aim(s, spec, things, st):
    """What the shot is of: (centre, size of its box, its objects)."""
    on = (spec.get("camera") or {}).get("on")
    objs = []
    one = str(on or "").split(" ")
    if one[0] == "person" and one[-1].isdigit() and 0 < int(one[-1]) <= len(s.people):
        objs = s.people[int(one[-1]) - 1].everything()
    elif on == "people" or (on is None and s.people and not things):
        objs = [o for p in s.people for o in p.everything()]
    elif on in things:
        objs = things[on].objs
    elif on != "all" and things:
        objs = next(iter(things.values())).objs
    else:
        objs = [o for t in things.values() for o in t.objs] + [o for p in s.people for o in p.everything()]
    if not objs:
        return Vector((0, 0, 1.0)), Vector((3, 3, 2)), []
    lo, hi = core.bbox(objs)
    who = [p for p in s.people if p.parts["body"] in objs]
    part = BUST.get((spec.get("camera") or {}).get("shot"))
    if who and part and not any(o in t.objs for t in things.values() for o in objs):  # a person is their head, shoulders and hands, not their shoes
        heads = [p.head() for p in who]
        lo.z = max(lo.z, min(h.z for h in heads) + 0.14 - part)
        if len(who) == 1 and part < 0.5:
            r = part * 0.6
            lo.x, lo.y, hi.x, hi.y = heads[0].x - r, heads[0].y - r, heads[0].x + r, heads[0].y + r
    return (lo + hi) / 2, hi - lo, objs


def _clear(s, eye, pts, own, deps):
    """How much of the subject is seen from `eye`, by looking at points on its surface, and what is in the way."""
    got, blocks = 0, {}
    for p in pts:
        gap = (p - eye).length
        hit, dist, _ = check.cast(eye, p - eye, gap, deps)
        if hit is None or hit.name in own or dist > gap * 0.97 or hit.name.startswith("Sea"):
            got += 1
        else:
            blocks[hit.name] = blocks.get(hit.name, 0) + 1
    return got / max(1, len(pts)), blocks


def _crowded(eye, aim, lens, aspect, near, own, deps):
    """The share of the frame taken by something else standing close before the lens."""
    q = (aim - eye).to_track_quat("-Z", "Y").to_matrix()
    hw = 18 / lens
    n = 0
    for u in (-0.85, -0.42, 0, 0.42, 0.85):
        for v in (-0.6, 0, 0.6):
            hit, dist, p = check.cast(eye, q @ Vector((u * hw, v * hw / aspect, -1)), near, deps)
            n += hit is not None and hit.name not in own and p.z > 0.06
    return n / 15


def _strike(s, st, eye, pts, own, deps):
    """What a crew does before the camera rolls: small things of the room that stand in the way are carried off."""
    room = {o.name: o for o in st.coll.all_objects if o.type == "MESH"}
    gone = []
    for _ in range(4):
        share, blocks = _clear(s, eye, pts, own, deps)
        found = [room[n] for n in blocks if n in room]
        moved = False
        for o in found:
            lo, hi = core.bbox([o])
            carries = any(w in o.name.lower() for w in ("top", "table", "desk", "counter"))  # what lies on it would hang in the air
            if max(hi - lo) < 2.6 and not o.hide_render and not carries:
                o.hide_render = o.hide_viewport = moved = True
                gone.append(o.name)
        if not moved:
            break
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
    if gone:
        s.notes.append(f"{len(gone)} thing(s) of the room were taken out of the camera's way")


def _points(objs, centre, size, most=2500):
    """Points spread over the surface of the subject, in the world, for framing it."""
    import numpy as np

    deps, out = bpy.context.evaluated_depsgraph_get(), []
    for o in objs:
        if o.type != "MESH":
            continue
        e = o.evaluated_get(deps)
        n = len(e.data.vertices)
        if not n:
            continue
        co = np.empty(n * 3, np.float32)
        e.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        co = co[:: max(1, n * len(objs) // most)]
        m = np.array(e.matrix_world)
        out.append(co @ m[:3, :3].T + m[:3, 3])
    if out:
        return np.concatenate(out)
    h = size / 2
    return np.array([[centre.x + x * h.x, centre.y + y * h.y, centre.z + z * h.z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])


def _fit(pts, centre, way, lens, share, aspect, sides=1.0):
    """How far the camera must stand, on the side `way` points to, for the subject to fill this share
    of the frame: of its height, or of its width when it is a wide thing. `sides`: how much of that width counts."""
    import numpy as np

    q = way.to_track_quat("Z", "Y").to_matrix()
    v = (pts - np.array(centre)) @ np.array(q)  # x right, y up, z toward the camera
    hw = 18 / lens
    hh = hw / aspect
    lo, hi = 0.02, 40000.0
    for _ in range(48):
        d = math.sqrt(lo * hi)
        z = d - v[:, 2]
        if share > 1:  # close: only part of it is in the picture, so depth is measured from its middle
            z = np.full_like(z, d)
        if z.min() <= d * 0.05:
            lo = d
            continue
        w, h = sides * np.ptp(v[:, 0] / z) / (2 * hw), np.ptp(v[:, 1] / z) / (2 * hh)
        if max(w, h) > share:
            lo = d
        else:
            hi = d
    return hi


def _where(objs):
    """The middle of the subject's parts at the current frame: enough to follow it by."""
    ps = [o.matrix_world.translation for o in objs]
    return sum(ps, Vector()) / len(ps) if ps else Vector()


def _route(s, objs, n=9):
    """How far the subject is from its place in mid-shot, at n moments: people walk, things drive, fly and fall."""
    sc = bpy.context.scene
    now, here = sc.frame_current, _where(objs)
    out = []
    for i in range(n):
        sc.frame_set(1 + round((s.frames - 1) * i / (n - 1)))
        out.append(_where(objs) - here)
    sc.frame_set(now)
    return out


def _heads(s, eye, aim, lens, main=None):
    """Whether somebody's body is in the picture and their head is not: 2 when it is cut off above, 1 when a side
    cuts into it. Someone who only stands in front of the main person, may be cut by the sides."""
    q = (aim - eye).to_track_quat("-Z", "Y").to_matrix().transposed()
    hw = 18 / lens
    hh = hw / s.aspect
    worst = 0
    for p in s.people:
        head = p.head()
        hips = p.rig.matrix_world @ p.rig.pose.bones[people.P + "Hips"].head
        top, chest = (q @ (v - eye) for v in (head, hips.lerp(head, 0.6)))
        if chest.z > -0.05 or top.z > -0.05:
            continue
        x, y, r = top.x / -top.z, top.y / -top.z, 0.14 / -top.z
        if (abs(chest.x / -chest.z) > hw * 1.05 or abs(chest.y / -chest.z) > hh * 1.05) and (abs(x) - r > hw or abs(y) - r > hh):
            continue  # none of them is in the picture
        if y + r > hh * 0.97:
            worst = 2
        elif (main is None or p in main) and (abs(x) + r > hw * 0.98 or y - r < -hh * 0.98):
            worst = max(worst, 1)
    return worst


def _middle(pts, eye, centre):
    """Where to look from `eye` so that what is seen of the subject sits in the middle of the frame."""
    import numpy as np

    way = (eye - centre)
    q = way.to_track_quat("Z", "Y").to_matrix()
    v = (pts - np.array(centre)) @ np.array(q)
    d = way.length
    z = d - v[:, 2]
    ok = z > d * 0.05
    if not ok.any():
        return centre.copy()
    x, y = v[ok, 0] / z[ok], v[ok, 1] / z[ok]
    return centre + q @ Vector((float(x.min() + x.max()) / 2 * d, float(y.min() + y.max()) / 2 * d, 0))


def _over(s, st, indoors):
    """Past the shoulder of the second person into the face of the first."""
    to, by = s.people[0].head(), s.people[1].head()
    way = Vector((to.x - by.x, to.y - by.y, 0))
    gap, way = way.length, way.normalized()
    side = Vector((-way.y, way.x, 0))
    deps = bpy.context.evaluated_depsgraph_get()
    own = {o.name for o in s.people[0].everything()}
    lens = camera.lens_for(max(35, min(60, 34 * gap)), s.aspect)
    half = math.atan(camera.SENSOR / 2 / lens)
    best = None
    for sign in (1, -1):
        # The face a third in from one edge; the head in front cut by the other. The further apart the two stand, the
        # longer the lens, and the closer the camera comes to the line between them.
        k = min((0.12 + 0.01 * i for i in range(50)), key=lambda k: abs(math.atan(k / 0.72) - math.atan(k / (0.72 + gap)) - 1.02 * half))
        k *= sign
        eye = by - way * 0.72 + side * k + Vector((0, 0, 0.10))
        if indoors:
            eye.x, eye.y = max(0.2 - st.size[0] / 2, min(st.size[0] / 2 - 0.2, eye.x)), max(-st.size[1] / 2 - 2.0, min(st.size[1] / 2 - 0.2, eye.y))
        clear = 0
        for dx, dz in ((0, 0), (0.09, 0), (-0.09, 0), (0, -0.3), (0.15, -0.35), (-0.15, -0.35)):
            p = to + side * dx + Vector((0, 0, dz))
            hit, dist, _ = check.cast(eye, p - eye, (p - eye).length, deps)
            clear += hit is None or hit.name in own or dist > (p - eye).length - 0.12
        if best is None or clear > best[0]:
            best = (clear, eye, k)
    _, eye, k = best
    # Turned towards the head in front by a fifth of the picture.
    aim = to - side * math.copysign(math.tan(0.28 * half) * (0.72 + gap), k) + Vector((0, 0, -0.10))
    s.cam = camera.make(lens, 2.0)
    s.cam.data.clip_start = 0.02
    focus = s.people[0].eye_focus(eye)
    camera.path(s.cam, [eye + side * k * 0.22 - way * 0.12, eye], [aim], s.frames, focus=[(0, focus), (1, focus)])
    s.near, s.own, s.pulls = 0.04, s.people[0].everything(), False
    s.subject = to.copy()
    lo, hi = core.bbox(s.own)
    return (lo + hi) / 2, eye, hi - lo


def _out(eye, centre, lens, aspect, front, deps):
    """How much of the picture looks out through the side of a room that was left open for the camera."""
    view = (centre - eye).normalized()
    side = view.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(view)
    n = 0
    for x in (-0.95, -0.7, -0.45, 0.45, 0.7, 0.95):
        for z in (-0.2, 0.5):
            way = (view + side * x * 18 / lens + up * z * 18 / lens / aspect).normalized()
            hit, gap, _ = check.cast(eye, way, 60.0, deps)
            n += way.y < 0 and (hit is None or (eye + way * gap).y < front - 0.3)
    return n / 12


def _shoot(s, spec, things, st, room, indoors):
    c = spec.get("camera") or {}
    if c.get("shot") == "over the shoulder" and len(s.people) > 1:
        return _over(s, st, indoors)
    shot = c.get("shot") if c.get("shot") in SHARE else "full"
    centre, size, objs = _aim(s, spec, things, st)
    of_people = str(c.get("on")).startswith(("people", "person")) or not things
    alive = bool(spec.get("alive"))
    share = 0.95 if shot == "medium" and not of_people else 0.9 if of_people and shot in BUST else SHARE[shot]  # a thing is shown whole, a person from the waist up
    if not alive and not c.get("space") and objs and all("apart" in o for o in objs):
        if objs[0].get("laid_out"):
            share = 0.83  # leave room for projecting parts near the ends of an arc
        elif shot == "full":
            share = 0.88
    lens = c.get("lens") or camera.SHOTS[shot][1]
    if indoors and shot in ("wide", "establishing", "full"):
        lens = min(lens, 30)
    lens = camera.lens_for(lens, s.aspect)
    upright = s.aspect < 1
    wide = max(size.x, size.y)
    box = (centre - size / 2, centre + size / 2)
    deps = bpy.context.evaluated_depsgraph_get()
    rise = EYES.get(c.get("eye"), 0.12)
    if not of_people and size.z < 0.12 * wide:  # a sheet of paper seen from its own height is a line
        rise = max(rise, 0.6)
    w, d = st.size[0] / 2 - 0.25, st.size[1] / 2 - 0.25
    want, best = float(c.get("angle", 32)), None
    faces = [p.root.matrix_world.to_3x3() @ Vector((0, -1, 0)) for p in s.people if p.parts["body"] in objs] if of_people else []
    show = abs(want) <= 100 and c.get("light") != "silhouette"  # their faces are part of the picture
    if len(faces) == 1:  # round somebody from their own front, whichever way they stand in the room
        want += math.degrees(math.atan2(faces[0].x, -faces[0].y))
    pts3 = _points(objs, centre, size)
    if of_people and shot in BUST:
        lo, hi = box[0] - Vector((0.02, 0.02, 0.02)), box[1] + Vector((0.02, 0.02, 0.02))
        part = pts3[((pts3 >= lo) & (pts3 <= hi)).all(axis=1)]
        pts3 = part if len(part) > 60 else pts3
    place_has_walls = spec.get("place") in sets.SETS
    wet = lambda dist: max(3.5, 0.045 * dist) if spec.get("place") == "land sea" else -1e9  # clear of the waves
    own = {o.name for o in objs}
    marks = [Vector(p) for p in pts3[:: max(1, len(pts3) // 40)]][:40]
    main = [p for p in s.people if p.parts["body"] in objs] if of_people else None
    heads_count = shot not in ("close", "macro") and (alive or c.get("move") != "overhead")  # whether heads can be lost here
    space = c.get("space")  # room left for words, on a thumbnail
    for off in (0, 14, -14, 28, -28, 45, -45, 65, -65, 90, -90, 120, -120, 150, 180):
        for up in (rise, rise + 0.14, rise + 0.32):
            a = math.radians(want + off)
            way = Vector((math.sin(a), -math.cos(a), up)).normalized()
            dist = _fit(pts3, centre, way, lens, share, s.aspect, 0.82 if upright and of_people and shot in BUST else 1.0)  # in a narrow picture elbows may touch the sides
            eye = centre + way * dist
            floor = getattr(s, "floor_at", None)
            z0 = floor(eye.x, eye.y) if floor else 0.0
            if spec.get("place") != "air":
                eye.z = max(eye.z, z0 + min(0.35, 0.25 * dist + 0.02), box[0].z + 0.02, wet(dist))
            squeezed = 0.0
            if indoors:
                x, y = max(-w, min(w, eye.x)), max(-d - 2.5, min(d, eye.y))
                squeezed = (Vector((x, y, 0)) - Vector((eye.x, eye.y, 0))).length / dist
                eye.x, eye.y, eye.z = x, y, min(eye.z, st.size[2] - 0.3)
            seen, _ = _clear(s, eye, marks, own, deps)
            good = seen - abs(off) / 420 - (up - rise) * 0.25 - squeezed * 0.8 - 0.7 * _crowded(eye, centre, lens, s.aspect, dist * 0.55, own, deps)
            if indoors:
                good -= 1.2 * _out(eye, centre, lens, s.aspect, -st.size[1] / 2, deps)
            if heads_count:
                good -= 0.15 * _heads(s, eye, centre, lens, main)
            if show and faces:  # from behind their ear on, a face is lost
                look = Vector((eye.x - centre.x, eye.y - centre.y, 0)).normalized()
                good -= 0.6 * sum(max(0.0, math.degrees(math.acos(max(-1.0, min(1.0, f.dot(look))))) - 75) for f in faces) / 105 / len(faces)
            if best is None or good > best[0]:
                best = (good, seen, eye, dist, off)
        if best[1] > 0.93 and best[0] > 0.85:
            break
    good, seen, eye, dist, off = best
    if off:
        s.notes.append(f"camera moved {off} degrees round for a clear view")
    if seen < 0.97 and place_has_walls:
        _strike(s, st, eye, marks, own, deps)
        deps = bpy.context.evaluated_depsgraph_get()
        seen, _ = _clear(s, eye, marks, own, deps)
    s.hidden = 1 - seen
    aim = _middle(pts3, eye, centre) if share <= 1 else centre.copy()
    if share > 1 and of_people and s.people:  # close on a person is close on the face
        aim.z = max(aim.z, box[1].z - 0.8 * dist * 18 / lens / s.aspect)
    for i in range(9):  # nobody loses their head to the edge of the picture
        cut = 0 if not heads_count else _heads(s, centre + (eye - centre) * 0.87, aim, lens, main)
        if not cut or cut == 1 and i > 3:
            break
        dist, aim.z = dist * 1.1, aim.z + 0.03 * dist * (cut == 2) * (1 - abs((eye - centre).normalized().z))
        eye = centre + (eye - centre) * 1.1
        if indoors:
            eye = Vector((max(-w, min(w, eye.x)), max(-d - 2.5, min(d, eye.y)), min(eye.z, st.size[2] - 0.3)))
    if shot in ("wide", "establishing") and spec.get("place") != "air" and not upright:
        aim.z += 0.04 * dist
    if upright and share <= 1:  # the words of a Short stand in its lower part: what it is about, a little above the middle
        half = dist * 18 / lens / s.aspect
        up = (eye - aim).to_track_quat("Z", "Y").to_matrix().col[1]
        top = max((Vector(p) - aim).dot(up) for p in pts3[:: max(1, len(pts3) // 400)]) / half
        aim.z -= min(0.13, 0.74 - top) * half  # and air above the highest part of it
    if space in ("left", "right"):
        side = (centre - eye).cross(Vector((0, 0, 1))).normalized()
        aim += side * dist * (18 / lens) * (-0.42 if space == "left" else 0.42)
    who = [p for p in s.people if p.parts["body"] in objs]
    stop = camera.SHOTS[shot][2] * max(1.0, min(4.0, 3.0 / max(dist, 0.1)))
    if not alive and of_people and len(who) == 1 and shot in ("hero", "medium"):
        stop = 2.5 * max(1.0, min(4.0, 1.8 / max(dist, 0.1)))
    if of_people and len(who) == 1 and shot == "close" and not space:
        # Leave a little space in front of a three-quarter face.
        side = (centre - eye).cross(Vector((0, 0, 1))).normalized()
        ahead = who[0].root.matrix_world.to_3x3() @ Vector((0, -1, 0))
        aim += side * side.dot(ahead) * dist * (5.0 / lens)
    s.cam = camera.make(lens, c.get("fstop") or stop)
    s.cam.data.clip_start = max(0.01, min(0.5, dist * 0.02))
    s.cam.data.clip_end = 40000
    v = eye - centre
    flat = Vector((-v.y, v.x, 0)).normalized()
    k = min(1.0, s.frames / 150) * float(c.get("amount", 1.0))
    move = c.get("move", "push")
    pts = [] if not alive else {
        "static": [eye], "push": [centre + v * (1 + 0.05 * k), centre + v * (1 - 0.13 * k)], "pull": [centre + v * (1 - 0.13 * k), centre + v * (1 + 0.05 * k)],
        "arc": [eye - flat * dist * 0.16 * k, eye + v * 0.012 * k, eye + flat * dist * 0.16 * k],
        "track": [eye - flat * dist * 0.10 * k, eye + flat * dist * 0.10 * k],
        "rise": [eye - Vector((0, 0, min(dist * 0.10 * k, max(0, eye.z - 0.25)))), eye + Vector((0, 0, dist * 0.16 * k))],
    }.get(move, [eye])
    roll = 0.0
    if not alive:
        pts, aims = _travel(s, move, eye, centre, aim, size, c, indoors, st, marks, own)
    route = _route(s, objs) if alive else [Vector()]
    ride = route[-1] - route[0]
    ride.z = 0.0
    if ride.length < 0.05 * dist:
        ride = None
    if alive:
        aims = [aim + (p - eye) for p in pts] if move == "track" else [aim]
    if ride:  # the camera turns with what moves, and goes with it as far as it must to keep it in the picture
        along = 0.46 if move == "track" else max(0.0, 0.5 - 0.25 * dist / ride.length)
        pts = [eye] if move == "track" else pts
        pts = [pts[0], pts[-1]] if len(pts) < 3 else pts
        pts = [p + ride * along * (2 * i / (len(pts) - 1) - 1) for i, p in enumerate(pts)]
        aims = [aim - ride * 0.48, aim, aim + ride * 0.48]
    floor = getattr(s, "floor_at", None)
    for p in pts:
        p.z = max(p.z, wet(dist), (floor(p.x, p.y) + 0.3) if floor else -1e9)
    if indoors:
        for p in pts:
            p.x, p.y, p.z = max(-w, min(w, p.x)), max(-d - 2.5, min(d, p.y)), max(0.2, min(p.z, st.size[2] - 0.25))
    to = things.get(c.get("to"))
    near = centre + (eye - centre).normalized() * min(dist * 0.2, 0.3 * min(size)) if objs else centre
    if of_people and who:  # the eyes are sharp, whatever else is
        near = min(who, key=lambda p: (p.head() - eye).length).eye_focus(eye)
    arrival = min(0.90, max(0.25, c.get("focusAt") or 0.6))
    pulls = [(0, near), (arrival - 0.2, near), (arrival, to.centre()), (1, to.centre())] if to else [(i / max(1, len(route) - 1), near + p) for i, p in enumerate(route)]
    if len(pulls) == 1:
        pulls.append((1.0, pulls[0][1]))
    camera.path(s.cam, pts, aims, s.frames, focus=pulls, ease=c.get("easing") or ("settle" if move in ("descend", "reveal") else "drift"), roll=roll, breathe=0.5 * dist / 10 if spec.get("place") == "air" else 0)
    if to:
        s.cam.data.dof.aperture_fstop = min(s.cam.data.dof.aperture_fstop, 2.0)
    s.near = max(0.02, min(0.12, dist * 0.04))
    mid = _where(objs)
    s.subject, s.own = (lambda: centre + _where(objs) - mid) if ride else centre, objs
    if not alive and move == "reveal":  # it begins on a detail: what counts then is what the camera looks at
        s.subject = lambda: aims[0].lerp(aims[-1], (bpy.context.scene.frame_current_final - 1) / max(1, s.frames - 1))
    s.pulls = bool(to)
    return centre, eye, size


def _travel(s, move, eye, centre, aim, size, c, indoors, st, marks, own):
    """The way of the camera through a moment that stands still. It is what moves, so it moves with purpose:
    (points, where it looks at each). Shortened until nothing comes in its way."""
    v = eye - aim
    dist, a0 = v.length, math.atan2(v.x, -v.y)
    up0 = math.asin(max(-1.0, min(1.0, v.z / dist)))
    long = max(0.6, min(1.25, s.frames / s.fps / 5.0)) * float(c.get("amount", 1.0))
    top = Vector((aim.x, aim.y, centre.z + size.z * 0.36))
    side = Vector((math.cos(a0), math.sin(a0), 0))
    turn = 1 if float(c.get("angle", 30)) >= 0 else -1  # round towards the front, so the best view comes last

    whole = c.get("shot") in ("full", "wide", "establishing", "hero")  # framed to the edge already: it may not come much nearer

    def at(da, up, far=1.0, to=aim):
        up = max(math.radians(-24), min(math.radians(80), up))
        a = a0 + math.radians(da)
        return to + Vector((math.sin(a) * math.cos(up), -math.cos(a) * math.cos(up), math.sin(up))) * dist * far

    def way(k):
        d = math.radians
        if move == "static":
            return [at(-1.2 * k, up0), at(1.2 * k, up0, 0.98)], [aim]
        if move == "pull":
            return [at(3 * k * turn, up0, 1 - (0.05 if whole else 0.20) * k), at(-2 * k * turn, up0 + d(2 * k), 1 + (0.21 if whole else 0.16) * k)], [aim]
        if move == "arc":
            return [at(turn * 14 * k * (1 - i / 3), up0 + d(3 * k * (1 - i / 3)), 1 + 0.035 * k * (1 - i / 3)) for i in range(7)], [aim]
        if move in ("slide", "track"):
            # On a long lens, pan back enough to keep a face inside the middle third.
            # It comes to rest on the picture that was framed, not past it.
            pan = side * dist * min(0.065, 2.4 / s.cam.data.lens) * k
            return [eye - side * dist * 0.25 * k, eye + side * dist * 0.03 * k], [aim - pan * 1.8, aim + pan * 0.2]
        if move == "sink":  # from above down to eye level: it ends face to face
            return [at(5 * k * turn, up0 + d(26 * k * (1 - i / 4)), 1.12 - 0.12 * i / 4) for i in range(5)], [aim]
        if move == "rise":
            return [at(-3 * k * turn, up0 + d(-5 * k + 25 * k * i / 4), 1 + 0.10 * k * i / 4) for i in range(5)], [aim]
        if move == "overhead":  # looking down, slowly turning, as over a map
            for far in (1.05, 1.2, 1.35, 1.5, 1.65):  # as high as it takes to have the people round it in the picture
                pts = [at(turn * 30 * k * (1 - i / 4), d(66), far) for i in range(9)]
                if not any(_heads(s, p, aim, s.cam.data.lens) for p in pts[::2]):
                    break
            return pts, [aim]
        if move == "descend":  # one long way in, from high and far off down to the subject: how a film opens
            # In a room only as far as its walls and ceiling let it.
            far, high = (0.45, 14) if indoors else (1.5, 24)
            return [at(turn * 26 * k * (1 - i / 8) ** 1.4, up0 + d(high * k * (1 - i / 8) ** 1.2), 1 + far * k * (1 - i / 8) ** 1.5) for i in range(9)], [aim]
        if move == "reveal":  # from a detail out to the whole
            return [top + (eye - top) * (1 - 0.62 * k), at(4 * k * turn, up0 + d(3 * k), 0.8), at(0, up0, 1.04)], [top, aim.lerp(top, 0.3), aim]
        # push: from further off to the picture that was framed, which is the best one there is: never through it to a worse one
        return [at(7 * k * turn, up0 + d(2 * k), 1 + 0.32 * k), at(0, up0, 1 - 0.02 * k)], [aim]

    w, d = st.size[0] / 2 - 0.2, st.size[1] / 2 - 0.2
    floor = getattr(s, "floor_at", None)
    deps = bpy.context.evaluated_depsgraph_get()
    first, _ = _clear(s, eye, marks, own, deps)
    best = None
    for k in (1.0, 0.75, 0.55, 0.38, 0.22):
        pts, aims = way(k * long)
        worst = 1.0
        for p in pts:
            if indoors:
                p.x, p.y, p.z = max(-w, min(w, p.x)), max(-d - 2.5, min(d, p.y)), max(0.15, min(p.z, st.size[2] - 0.2))
            elif s.spec.get("place") != "air":
                p.z = max(p.z, 0.12, floor(p.x, p.y) + 0.3 if floor else 0.12)
            seen, _ = _clear(s, p, marks, own, deps)
            hit, near, _ = check.cast(p, aim - p, dist, deps)
            worst = min(worst, seen, 0.0 if hit is not None and hit.name not in own and near < 0.25 else 1.0)
        if best is None or worst > best[0] + 0.03:
            best = (worst, pts, aims, k)
        if worst > first - 0.12:
            break
    if best[3] < 1:
        s.notes.append(f"the camera goes {best[3]:.0%} of its way, so that nothing hides the subject")
    return best[1], best[2]


# ---- the dark stage ------------------------------------------------------------------------------
# The two colours that stand behind people on the dark stage, left and right, and the light on their faces
STAGE_LIGHT = {
    "red": ("#FF1E12", "#1B7F95", 5600), "red and blue": ("#FF1E12", "#1E63FF", 5600), "teal and amber": ("#FF9A3C", "#19A7A0", 4300),
    "cold": ("#3E8FD0", "#9CC8E8", 6400), "lamp light": ("#FFA24D", "#2C4E78", 3300), "day": ("#C9DCEB", "#FFF1DC", 5400), "late sun": ("#FFB45E", "#5C7FA8", 4300),
}


def _dark_stage(s, centre, eye, size, mood, st):
    """People and things in black space: an edge of colour from behind on either side, the same two colours
    in pools on a dark floor, mist, and one soft key on each face. Everything stands in the light of lamps
    that also reach the floor, so it throws a shadow there."""
    left, right, face = STAGE_LIGHT.get(mood, STAGE_LIGHT["red"])
    t = Vector(centre)
    heads = [p.head() for p in s.people]
    if heads:
        t.z = max(t.z, sum(h.z for h in heads) / len(heads) - 0.25)
    view = (t - eye)
    view.z = 0
    view.normalize()
    side = Vector((-view.y, view.x, 0))
    big = max(1.2, size.x, size.y, size.z * 0.8)
    p = big * big
    who = [o for x in s.people for o in x.everything()]
    objs = [o for k, th in s.things.items() if k != "table" for o in th.objs]
    table = s.things["table"].objs if "table" in s.things else []
    chairs = [o for o in st.coll.all_objects if o.type == "MESH"]
    # The sweep turns with the setup. A wall fixed at +Y used to swallow one rim in side views.
    floor = machines.studio_floor(size=big * 14)
    mt.assign(floor, mt.stage_floor(big))
    floor.location = (t.x, t.y, 0)
    floor.rotation_euler.z = math.atan2(-view.x, view.y)
    light.world("#020304", 1.0)
    lamp = light.lamp
    light.catchlight(s.people, eye, t, face)
    for sign, color in ((1, left), (-1, right)):
        at = t + view * big * 1.9 + side * big * 2.7 * sign + Vector((0, 0, 1.5 * big))
        for only, power in ((who + chairs, 230), (objs + table[1:], 60 if who else 110)):  # metal takes a rim far more readily than cloth
            if only:
                lamp("AREA", "Edge", at, t, power * p, big * 0.52, color, size_y=big * 1.45, only=only)
        pool = lamp("SPOT", "Floor", at, Vector((t.x, t.y, 0)) + view * big * 0.45 + side * big * 0.8 * sign, 1900 * p, 0.3 * big, color, spot=62, blend=1.0, only=[floor])
        if (s.spec.get("camera") or {}).get("move") == "overhead":
            pool.data.spot_size = math.radians(36)
            pool.data.energy *= 1.45
        pool.visible_glossy = False  # the floor mirrors the mist and the people, not the lamps
    if objs:
        k = 0.25 if who else 1.0
        if not who:  # a long white line to describe the curve of polished parts
            lamp("AREA", "Strip", t - view * big * 0.8 - side * big + Vector((0, 0, 0.4 * big)), t, 19 * p, big * 0.23, 5600, size_y=big * 1.45, only=objs)
            # Pick out the lowest pieces without washing the highlights off the main casting.
            low = [o for o in objs if "apart" in o and core.bbox([o])[1].z < t.z - big * 0.19]
            if low:
                lamp("AREA", "Bounce", t - view * big * 0.88 + side * big * 0.55 - Vector((0, 0, 0.32 * big)), t, 5 * p, big * 0.3, 4600, size_y=big * 0.7, only=low)
        lamp("AREA", "Key", t - view * big * 1.15 + side * big * 0.75 + Vector((0, 0, 0.75 * big)), t, 26 * k * p, big * 0.42, face, only=objs + ([] if who else [floor]))
    for x in s.people:
        light.face_key(x, eye, face, also=[floor, *table, *chairs])
    # A little neutral bounce under the brow, even when the rim is deep blue.
    fill = tuple(0.6 * x + 0.4 * y for x, y in zip(core.lin(right), core.kelvin(face))) if who else right
    lamp("AREA", "Key fill", t - view * big * 1.4 - side * big * 1.1, t, 2.6 * p, big, fill, only=who + objs + chairs)
    above = lamp("SPOT", "Lamp above", t + Vector((0, 0, 1.9 * big)), t, (45 if who else 132) * p, 0.21 * big, face, spot=54, blend=0.75)
    above.visible_glossy = not who  # no white spot on a table top that nothing in the picture explains
    if (s.spec.get("camera") or {}).get("move") != "overhead" and (eye - t).normalized().z < 0.8:
        light.stage_mist(t, view, big, left, right, 0.12 - float(((_points(who + objs + table, t, size) - t[:]) @ view[:]).min()))
    else:  # from above the upright banks are seen edge on
        above.data.spot_size = math.radians(32)
        above.data.spot_blend = 0.94
        above.data.energy *= 2.3
        light.ground_mist(t, view, big, left, right)
    s.finish, s.exposure, s.low_key = "noir", 0.35, True


def _light_up(s):
    """The light comes up on what stood in the dark: a shape first, then a face."""
    n = s.frames
    for o in bpy.context.scene.objects:
        if o.type == "LIGHT" and o.name.startswith(("Key", "Side", "Front fill", "Bounce", "Strip", "Eyes", "Lamp above")):
            e = o.data.energy
            for f, k in ((1, 0.015), (1 + round(n * 0.12), 0.015), (1 + round(n * 0.42), 1.0)):
                o.data.energy = e * k
                o.data.keyframe_insert("energy", frame=f)


def _scale_model(s, spec, centre, eye, size):
    """Everything in white clay on a dark table, as an architect builds it, and one part of it lit in orange: the
    thing the shot is about. It is built at its real size, so the lens has to do what a lens does to something
    small: only a thin slice of it is sharp."""
    lit = spec.get("glow") or (spec.get("camera") or {}).get("on")
    white, glow = mt.clay(), mt.clay(True)
    for k, t in s.things.items():
        for o in {x for o in t.objs for x in (o, *o.children_recursive)}:
            if o.type in ("MESH", "CURVE"):
                mt.assign(o, glow if k == lit else white)
                for p in o.data.polygons if o.type == "MESH" else ():
                    p.material_index = 0
    for p in s.people:
        for o in p.everything():
            if hasattr(o.data, "materials"):
                o.data.materials.clear()
                o.data.materials.append(white)
                for q in getattr(o.data, "polygons", ()):
                    q.material_index = 0
    objs = [o for t in s.things.values() for o in t.objs] + [o for p in s.people for o in p.everything()]
    lo, hi = core.bbox(objs)
    big = max(hi.x - lo.x, hi.y - lo.y, 0.8 * (hi.z - lo.z), 0.2)
    mid = (lo + hi) / 2
    # The board it is glued to, on the table.
    t = 0.022 * big
    geo.box("Board", (hi.x - lo.x + 0.22 * big, hi.y - lo.y + 0.22 * big, t), (mid.x, mid.y, -t), white, None, edge=0.004 * big)
    wood = mt.photo("rosewood_veneer1", scale=big / 0.75, rough=0.75, sat=0.55, bright=0.42)
    geo.box("Table", (big * 40, big * 40, t), (mid.x, mid.y, -2 * t), wood, None, edge=0)
    c = Vector((mid.x, mid.y, (lo.z + hi.z) / 2))
    view = Vector((c.x - eye.x, c.y - eye.y, 0)).normalized()
    side = Vector((-view.y, view.x, 0))
    left, right, face = STAGE_LIGHT.get(spec.get("mood", "lamp light"), STAGE_LIGHT["lamp light"])
    p = big * big
    light.world("#030405", 1.0)
    light.lamp("AREA", "Key", c + view * big * 0.5 - side * big * 1.5 + Vector((0, 0, 1.5 * big)), c, 46 * p, big * 0.38, face)
    light.lamp("AREA", "Edge", c + view * big * 1.9 + side * big * 1.6 + Vector((0, 0, 0.9 * big)), c, 34 * p, big * 0.7, right)
    light.lamp("AREA", "Key fill", c - view * big * 2.0 + side * big * 1.2 + Vector((0, 0, 1.0 * big)), c, 3.2 * p, big * 1.4, "#9FB6CC")
    for o in bpy.context.scene.objects:
        if o.type == "LIGHT":
            o.visible_glossy = False  # no lamp mirrored in the table
    if lit in s.things:  # it throws its colour on its neighbours
        a, b = s.things[lit].box()
        light.lamp("POINT", "Glow", (a.x / 2 + b.x / 2, a.y / 2 + b.y / 2, b.z + 0.10 * big), None, 0.35 * p, 0.06 * big, "#FF7A18")
    s.cam.data.dof.aperture_fstop = max(0.004, 5.0 * 0.55 / big)
    s.finish, s.exposure, s.low_key = "noir", 0.25, True


def round_table(coll, r=0.85, h=0.75):
    """A dark table on one foot, for the stage: something can stand on it, and people can stand round it."""
    m = mt.surface("dark wood")
    top = geo.lathe("table top", [(0, h - 0.05), (r - 0.04, h - 0.05), (r, h - 0.03), (r, h - 0.008), (r - 0.008, h), (0, h)], mat=m, coll=coll)
    foot = geo.lathe("table foot", [(0, 0), (r * 0.52, 0), (r * 0.52, 0.03), (r * 0.2, 0.09), (r * 0.13, 0.3), (r * 0.16, h - 0.12), (r * 0.42, h - 0.05), (0, h - 0.05)], mat=m, coll=coll)
    return [top, foot]


# ---- the whole -----------------------------------------------------------------------------------
def seen(s):
    """Where the subject is in the picture at the current frame: its middle and size, as shares, from the top left."""
    from bpy_extras.object_utils import world_to_camera_view

    objs = getattr(s, "own", None)
    if not objs:
        return None
    lo, hi = core.bbox(objs)
    sc = bpy.context.scene
    ps = [world_to_camera_view(sc, sc.camera, Vector(p)) for p in _points(objs, (lo + hi) / 2, hi - lo, 1200)]
    ps = [p for p in ps if p.z > 0]
    if not ps:
        return None
    cut = lambda v: max(0.0, min(1.0, v))
    x0, x1, y0, y1 = cut(min(p.x for p in ps)), cut(max(p.x for p in ps)), cut(1 - max(p.y for p in ps)), cut(1 - min(p.y for p in ps))
    return {"x": round((x0 + x1) / 2, 4), "y": round((y0 + y1) / 2, 4), "width": round(x1 - x0, 4), "height": round(y1 - y0, 4)}


def _lay_out(objs, spec, thing, aspect):
    """Present a lone tall exploded assembly along the long dimension of the frame.
    Turn the entire rigid assembly around its centre before placing it on the sweep."""
    c = spec.get("camera") or {}
    if (aspect < 1.4 or spec.get("place", "studio") != "studio" or spec.get("people")
            or len(spec["things"]) != 1 or thing.get("count", 1) != 1 or thing.get("on")
            or c.get("space") or c.get("shot", "full") not in ("full", "medium", "hero")
            or c.get("move") in ("overhead", "reveal") or c.get("eye") == "top"):
        return
    lo, hi = _foot(objs)
    d = hi - lo
    if d.z < 1.4 * max(d.x, d.y):
        return
    # Start just off broadside to show the top faces, with a slight uphill diagonal.
    a = math.radians(float(c.get("angle", 32)) - float(thing.get("turn", 0)) + 1)
    axis = Vector((math.cos(a), math.sin(a), 0.36)).normalized()
    spin = Vector((0, 0, 1)).rotation_difference(axis) @ Quaternion((0, 0, 1), math.radians(-34))
    centre = (lo + hi) * 0.5
    for o in objs:
        o.location = spin @ (o.location - centre)
        o.rotation_euler = spin.to_euler()
        o["laid_out"] = True


def scene(s, spec):
    if spec.get("place") == "assembly":
        from . import assembly
        return assembly.build(s, spec)
    r = rng(spec.get("seed", 0), "stage")
    place = spec.get("place", "studio")
    st, home, room = _place(s, spec)
    indoors = place in sets.SETS and place not in sets.OUTDOORS
    pieces = (spec.get("room") or {}).get("along") if place == "room" else None
    if pieces:
        def bring(t):
            objs = _make(t, st.coll, s)
            return (_root(objs, t["id"], st.coll), objs) if objs else None

        rooms.along(st, pieces, bring)
    bpy.context.view_layer.update()
    # What already stands in the place, as boxes to keep clear of
    taken = []
    if place in sets.SETS:
        for o in st.coll.all_objects:
            if o.type == "MESH" and not o.get("haze"):
                lo, hi = core.bbox([o])
                if hi.z > 0.08 and lo.z < 2.0 and max(hi.x - lo.x, hi.y - lo.y) < 0.7 * max(st.size[:2]):
                    taken.append((lo, hi))
    things, coll = {}, collection("Things")
    wants = [t.get("on") for t in spec.get("things") or []] + ["table" for p in spec.get("people") or [] if p.get("pose") in people.AT_TABLE or "table" in (p.get("beside"), p.get("faces"))]
    if place not in sets.SETS and place != "air" and "table" in wants and "table" not in [t.get("id") for t in spec.get("things") or []]:
        things["table"] = Thing("table", round_table(coll))
        taken.append(core.bbox(things["table"].objs))
        bpy.context.view_layer.update()
    floor = getattr(s, "floor_at", None)
    for n, t in enumerate(spec.get("things") or []):
        t = {**t, "id": str(t.get("id") or f"thing {n + 1}")}
        objs = _make(t, coll, s)
        if not objs:
            continue
        if not spec.get("alive") and t.get("does") == "apart" and all("apart" in o for o in objs):
            # Open once, before measuring, placing or copying. Keep the bottom bolt above the floor.
            lo, hi = _foot(objs)
            span = hi - lo
            k = t.get("amount") or (0.30 if span.z > max(span.x, span.y) else 0.62)
            for o in objs:
                o.location += Vector(o["apart"]) * k
            _lay_out(objs, spec, t, s.aspect)
            bottom = _foot(objs)[0].z
            for o in objs:
                o.location.z -= bottom
            models.polish(objs)
        root = _root(objs, t["id"], coll)
        lo, hi = _foot(objs)
        size, z = hi - lo, 0.0
        ref = things.get(t.get("on")) or things.get(t.get("beside"))
        want = Vector((home.x, home.y, 0))
        if isinstance(t.get("at"), (list, tuple)):
            want += Vector((float(t["at"][0]), float(t["at"][1]), 0))
        elif t.get("at") in st.marks:
            want = Vector(st.marks[t["at"]]["loc"])
        turn = math.radians(float(t.get("turn", 0)))
        root.rotation_euler.z = turn
        lo, hi = _foot(objs)
        size = hi - lo
        stand = [ref] if t.get("on") in things else _furniture(st, t.get("on"), home)
        if stand:
            a, b = stand[0].box()
            core.log(f"stage: {t['id']} goes on '{t['on']}', {tuple(round(v, 2) for v in a)} to {tuple(round(v, 2) for v in b)}")
            c = (a + b) / 2
            want = Vector((c.x, c.y, 0)) + (Vector((float(t["at"][0]), float(t["at"][1]), 0)) if isinstance(t.get("at"), (list, tuple)) else Vector((0, 0, 0)))
            z = (things[t["on"]].flat if t["on"] in things else None) or b.z
            if t.get("beside") in things and things[t["beside"]] is not stand[0]:  # two papers on one table are two papers
                q, w = things[t["beside"]].box()
                dx, dy = SIDES.get(t.get("side", "right"), (1, 0))
                gap = max(0.05, 0.18 * max(size.x, size.y))
                need = (w.x - q.x + gap + size.x, w.y - q.y + gap + size.y)
                if dx and need[0] > b.x - a.x and need[1] <= b.y - a.y or dy and need[1] > b.y - a.y and need[0] <= b.x - a.x:
                    dx, dy = dy, dx  # along a narrow bench, not over its edge
                want = Vector(((q.x + w.x) / 2 + dx * ((w.x - q.x + size.x) / 2 + gap), (q.y + w.y) / 2 + dy * ((w.y - q.y + size.y) / 2 + gap), 0))
                # Both move over, so that the pair and not the first of them lies in the middle, and neither hangs over the edge.
                back = Vector((dx * (size.x + gap) / 2, dy * (size.y + gap) / 2, 0))
                if not things[t["beside"]].moved and not isinstance(t.get("at"), (list, tuple)):
                    for o in things[t["beside"]].roots:
                        o.location -= back
                    things[t["beside"]].moved = True
                    want -= back
                    bpy.context.view_layer.update()
            elif t["on"] in things:
                p, _ = _free(Vector((want.x, want.y, z)), size, [things[k].box() for k in things if k != t["on"] and things[k].on == t["on"]], 0.5 * max(b.x - a.x, b.y - a.y), r)
                want = Vector((p.x, p.y, 0))
            if t["on"] not in things:  # it shares the table with what already lies there
                p, _ = _free(Vector((want.x, want.y, z)), size, [q for q in taken if q[1].z > z + 0.03 and q[0].z > z - 0.1], 0, r)
                if a.x < p.x < b.x and a.y < p.y < b.y:
                    want = Vector((p.x, p.y, 0))
        elif t.get("beside") in things:
            a, b = ref.box()
            dx, dy = SIDES.get(t.get("side", "right"), (1, 0))
            c, gap = (a + b) / 2, t.get("gap") if t.get("gap") is not None and not t.get("count") else 0.12 * max(size)
            want = Vector((c.x + dx * ((b.x - a.x + size.x) / 2 + gap), c.y + dy * ((b.y - a.y + size.y) / 2 + gap), 0))
        spots = _spots(t, size, r)
        if stand:  # a row runs the way the bench does
            a, b = stand[0].box()
            wide, deep = (max(p[i] for p in spots) - min(p[i] for p in spots) + size[i] for i in (0, 1))
            if wide > b.x - a.x and b.y - a.y > b.x - a.x or deep > b.y - a.y and b.x - a.x > b.y - a.y:
                k = max(size.x, size.y) / max(1e-6, min(size.x, size.y))
                spots = [(y * k, x * k, extra) for x, y, extra in spots]
        for i, (x, y, extra) in enumerate(spots):
            if i == 0:
                rt, group = root, objs
            else:
                rt, group = _copy(root, objs, coll)
            p = want + Vector((x, y, 0))
            if stand and not (t["on"] in things and things[t["on"]].flat):
                z = _surface(stand[0], p, size)  # measured where it ends up
            if place != "air" and not t.get("on") and not t.get("exact"):
                p, shifted = _free(p, size, taken, room, r)
                if shifted and i == 0:
                    s.notes.append(f"{t['id']} was moved to a free spot")
            ground = floor(p.x, p.y) if floor and not t.get("on") else 0.0
            rt.location = (p.x, p.y, z + ground + float(t.get("up", -0.14 * size.z if place == "land sea" and not t.get("on") else 0)))  # a ship lies in the water, not on it
            rt.rotation_euler.z = turn + math.radians(extra + (r.uniform(-1, 1) * float(t.get("loose", 2 if len(spots) > 1 else 0))))
            b = _foot(group)
            if stand and t["on"] not in things and _make_room(st, stand[0], b):
                s.notes.append(f"the {t['on']} was cleared for {t['id']}")
            if t.get("own") != "railway":
                taken.append(b)
            if i:
                things[t["id"]].objs += group
            else:
                things[t["id"]] = Thing(t["id"], list(group))
                things[t["id"]].on, things[t["id"]].roots = t.get("on"), [rt]
                if t.get("own") == "railway":
                    things[t["id"]].flat = b[1].z  # the top of the rails
            _act(s, rt, t, size, i)
    s.things = things
    bpy.context.view_layer.update()
    _people(s, spec, st, things, taken, home, room, floor)
    late = spec.get("alive") and any(t.get("does") == "apart" for t in spec.get("things") or [])  # framed as it is once it has opened
    bpy.context.scene.frame_set(round(s.frames * (0.65 if late else 0.5)))  # judged in mid-action, not before it begins
    bpy.context.view_layer.update()
    if True:
        centre, eye, size = _shoot(s, spec, things, st, room, indoors)
    bpy.context.scene.frame_set(1)
    if place == "studio" and (s.people or spec.get("mood") in ("red", "red and blue", "teal and amber")):
        _dark_stage(s, centre, eye, size, spec.get("mood", "red"), st)
    elif place == "model":
        _scale_model(s, spec, centre, eye, size)
    elif place == "studio":
        machines.studio_floor(size=max(max(size) * 14, 1.0))
        machines.studio_light(max(max(size) * 0.55, 0.05), centre, power=0.7, eye=eye)
        s.finish = "blueprint" if spec.get("mood") in (None, "day", "cold") else "warm desk"
        s.exposure = 0.0
    elif place == "open" or place in sets.SETS:
        m = sets.mood(st, spec.get("mood", "day"), centre, eye, people=s.people)
        s.finish, s.exposure = m["finish"], m["exposure"]
        if things:
            _shape(centre, eye, size, spec.get("mood", "day"), [o for t in things.values() for o in t.objs], indoors, st)
    s.finish = spec.get("finish") or s.finish
    s.set = st
    how = (spec.get("camera") or {}).get("light")
    if how == "comes up":
        _light_up(s)
    elif how == "silhouette" and place not in ("air", "model"):
        left, right, _ = STAGE_LIGHT.get(spec.get("mood", "red"), STAGE_LIGHT["red"])
        light.against_the_light(Vector(centre), Vector(eye), size, {"cold": "#7FB6E0", "day": "#CFE0EC"}.get(spec.get("mood"), left), {o for p in s.people for o in p.everything()} if s.people else {o for t in s.things.values() for o in t.objs})
        s.low_key = True


def _copy(root, objs, coll):
    e = core.empty(root.name + " copy", (0, 0, 0), coll)
    out = []
    for o in objs:
        c = o.copy()
        coll.objects.link(c)
        if o.parent == root:
            c.parent = e
        out.append(c)
    e.rotation_euler = root.rotation_euler
    return e, out


def _shape(centre, eye, size, mood, objs, indoors, st):
    """A key from the side and an edge from behind, on the things only, so they stand off the place."""
    if not objs:
        return
    big = max(size)
    view = (centre - eye).normalized()
    side = Vector((-view.y, view.x, 0)).normalized()
    m = sets.MOODS.get(mood, sets.MOODS["day"])
    k = {"day": 5, "late sun": 7}.get(mood, 14) * big * big
    warm = "#FFC48A" if mood in ("lamp light", "late sun", "teal and amber") else "#FFF1E2" if mood == "day" else m["color"]
    light.lamp("AREA", "Edge", centre + view * big * 1.1 - side * big * 0.9 + Vector((0, 0, big * 0.9)), centre, k * 1.6, big * 0.5, warm, only=objs, coll=st.coll)
    light.lamp("AREA", "Side", centre - view * big * 0.9 + side * big * 1.2 + Vector((0, 0, big * 0.8)), centre, k * 0.7, big * 0.9, warm if indoors else "#DCE8F4", only=objs, coll=st.coll)


def _other(name, n):
    """The index of the person that "person 2" means, or None."""
    one = str(name or "").split(" ")
    return int(one[1]) - 1 if len(one) == 2 and one[0] == "person" and one[1].isdigit() and 0 < int(one[1]) <= n else None


def _stand(s, spec, st, things, taken, home, room, floor):
    """Where everybody is and which way they face, before anybody is made: people stand by and turn to each other too."""
    out, used_cast = [], []
    folk = spec.get("people") or []
    talk = (spec.get("camera") or {}).get("shot") == "over the shoulder" and len(folk) > 1
    for i, p in enumerate(folk):
        file = p.get("file")
        cast = p.get("cast") if file or p.get("cast") in people.CAST else looks.nearest(p["look"], used_cast) if p.get("look") else people.CAST[(spec.get("seed", 0) + i * 5) % len(people.CAST)]
        used_cast.append(cast)
        q = p.get("pose") if p.get("pose") in people.POSES or p.get("pose") in people.MOVING else "stand relaxed"
        if talk and i < 2 and not p.get("faces"):
            p = {**p, "faces": f"person {2 - i}"}
        by = _other(p.get("beside"), i)  # only somebody who has a place already
        if p.get("beside") is None and q in people.AT_TABLE and "table" in things:
            p = {**p, "beside": "table", "faces": p.get("faces") or "table"}
        mark = st.marks.get(p.get("at") or p.get("mark")) if isinstance(p.get("at") or p.get("mark"), str) else None
        if mark is None and st.marks and by is None and not isinstance(p.get("at"), (list, tuple)) and p.get("beside") not in things:
            used = {x["mark"] for x in out}
            free = [m for m in st.marks if m not in used]  # somebody who sits gets a seat, somebody who stands doesn't
            name = next((m for m in free if (st.marks[m]["pose"] in people.SEATED) == (q in people.SEATED)), free[0] if free else None)
            mark = st.marks.get(name)
            p = {**p, "mark": name}
        turn, exact, chair = float(p.get("turn", 0)), None, False
        if mark:
            loc, turn = Vector(mark["loc"]), p.get("turn", mark["turn"])
            if (q in people.SEATED) != (mark["pose"] in people.SEATED):
                q = mark["pose"]
        else:
            if q in people.SEATED:
                chair = True
                if p.get("beside") is None and "table" in things:
                    p = {**p, "beside": "table", "faces": p.get("faces") or "table"}
            want = Vector((home.x, home.y, 0))
            if isinstance(p.get("at"), (list, tuple)):
                want += Vector((float(p["at"][0]), float(p["at"][1]), 0))
            elif by is not None:
                near = out[by]
                # Face to face at the distance of a conversation, or shoulder to shoulder.
                facing = _other(p.get("faces"), len(folk)) == by
                dx, dy = SIDES.get(p.get("side") or "right")
                want = near["loc"] + Vector((dx, dy, 0)) * (1.15 if facing else 0.72)
                want.z = 0
            elif p.get("beside") in things:
                a, b = things[p["beside"]].box()
                close = q in people.AT_TABLE or q in people.SEATED
                alone = len(folk) == 1 and close
                across = talk and i < 2 or _other(p.get("faces"), len(folk)) is not None
                dx, dy = SIDES.get(p.get("side") or ("behind" if alone else (("left", "right") if across else ("left", "right", "behind"))[i % (2 if across else 3)]))  # not in front: that is where the camera is
                c = (a + b) / 2
                aside = (b.x - a.x) / 2 + 0.55 if dy > 0 and b.z - a.z > 0.3 else 0.0  # behind something, but not hidden by it
                if close and abs(things[p["beside"]].top() - 0.75) < 0.12:  # hands on its edge
                    aside, gap = 0.0, 0.26 if q in people.AT_TABLE else 0.30
                else:
                    gap = 0.55
                want = Vector((c.x - aside + dx * ((b.x - a.x) / 2 + gap), c.y + dy * ((b.y - a.y) / 2 + gap), 0))
                if close:
                    exact = want.copy()
            else:
                want += Vector((i * 1.1, -0.6, 0))
            loc, _ = _free(want, Vector((0.55, 0.55, 1.75)), taken, room, None)
            loc = exact or loc
            loc.z = floor(loc.x, loc.y) if floor else 0.0
        taken.append((loc - Vector((0.28, 0.28, 0)), loc + Vector((0.28, 0.28, 1.75))))
        out.append(dict(p=p, cast=cast, file=file, q=q, loc=loc, turn=turn, chair=chair, mark=p.get("mark") or p.get("at") if mark else None, fixed=bool(mark) and q in people.SEATED))
    for i, x in enumerate(out):
        j = _other(x["p"].get("faces"), len(out))
        to = things[x["p"]["faces"]].centre() if x["p"].get("faces") in things else out[j]["loc"] if j is not None and j != i else None
        if to is not None and not (j is not None and x["fixed"]):  # a chair of the place stays where it is; the head turns
            v = to - x["loc"]
            x["turn"] = math.degrees(math.atan2(v.x, -v.y))
            if j is not None and not talk and len(out) > 1:
                # Turned a little to the camera, as on a stage: in full profile neither face can be read.
                front = (x["turn"] + 180) % 360 - 180
                x["turn"] = front - math.copysign(min(22.0, abs(front)), front)
    return out


def _people(s, spec, st, things, taken, home, room, floor):
    for i, x in enumerate(_stand(s, spec, st, things, taken, home, room, floor)):
        p, cast, file, q, loc, turn, chair = (x[k] for k in ("p", "cast", "file", "q", "loc", "turn", "chair"))
        a = people.Person(cast, name=f"{str(cast).replace('.', '')} {i + 1}", loc=tuple(loc), turn=turn, file=file)
        a.mark = x["mark"]
        if chair:
            props.plain_chair(loc=tuple(loc), turn=turn, coll=st.coll)
        a.face(p.get("face") if p.get("face") in people.FACES else None)
        to = p.get("walkTo") if spec.get("alive") else None
        if not spec.get("alive"):
            support = things.get(p.get("beside"))
            desk = support.top() - loc.z if support else people.DESK
            a.freeze(q, i + spec.get("seed", 0), lap=chair and p.get("beside") is None,
                     desk=desk if abs(desk - people.DESK) < 0.12 else people.DESK, again=sum(o.pose == q for o in s.people))
            if people.HOLDS.get(q):
                a.give(people.HOLDS[q])
            s.people.append(a)
            if i + 1 == len(spec["people"]):
                people.meet(s.people)
            continue
        end = Vector(st.marks[to]["loc"]) if isinstance(to, str) and to in st.marks else (Vector((home.x + float(to[0]), home.y + float(to[1]), loc.z)) if isinstance(to, (list, tuple)) else None)
        if end is not None and (end - loc).length > 0.5:
            way = end - loc
            a.walk([end - way.normalized() * min(way.length, 1.35 * s.frames / s.fps + 0.3), end], s.frames, s.fps, seed=i)
            a.seated = False
        else:
            a.set(q)
            if people.HOLDS.get(q):
                a.give(people.HOLDS[q])
            beats = [(0, q)] + [(sec, nx, 1.0) for sec, nx in p.get("then", []) if nx in people.POSES and (nx in people.SEATED) == (q in people.SEATED) and people.HOLDS.get(nx) == people.HOLDS.get(q)]
            a.act(beats, s.frames, s.fps, seed=i + spec.get("seed", 0))
            a.seated = q in people.SEATED
        s.people.append(a)
