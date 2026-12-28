"""From a scene description to a scene. The description is plain JSON (see README): what the scene
is for, where it is, who is in it, the light and the camera. `make()` builds it, `settle()` checks
it, looks at a small render of it, and corrects what it can before the real render starts."""
import json
import math
import os
import time

import addon_utils
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

from . import aircraft, assets, camera, check, city, comp, core, data, geo, land, light, machines, maps, models, paper, people, render, sets, stage
from . import materials as mt

KINDS = {}


class Scene:
    """What the rest of the pipeline needs to know about a scene once it is built."""

    def __init__(self, spec):
        self.spec = spec
        self.frames, self.fps = int(spec.get("frames", 120)), int(spec.get("fps", 30))
        self.subject, self.people, self.labels, self.feet = None, [], [], []
        self.finish, self.exposure, self.haze = "neutral", 0.0, {}
        self.angles, self.cam, self.near = [], None, 0.12
        self.notes, self.volumes = [], False
        self.aspect = spec.get("width", 1920) / spec.get("height", 1080)


def kind(name):
    def wrap(f):
        KINDS[name] = f
        return f

    return wrap


def make(spec):
    if spec.get("kind") not in KINDS:
        raise ValueError(f"no scene kind '{spec.get('kind')}'; known: {', '.join(KINDS)}")
    t = time.time()
    core.clear()
    people.forget()
    models.forget()
    addon_utils.enable("cycles")
    addon_utils.enable("io_scene_gltf2")
    mt.reset(render.PROFILES[spec.get("profile", "standard")]["res"])
    assets.MISSING.clear()
    s = Scene(spec)
    KINDS[spec["kind"]](s, spec)
    cut = spec.get("look") == "paper" and spec["kind"] == "scene"
    bpy.context.scene["paper"] = cut  # render.configure develops it differently
    if cut:
        paper.turn(s, spec)
    finish(s)
    s.seconds = round(time.time() - t, 1)
    core.log(f"built: {spec['kind']} in {s.seconds}s")
    return s


def finish(s):
    for g in [g for g in bpy.data.node_groups if g.name.startswith("Finish")]:
        bpy.data.node_groups.remove(g)
    for e in list(bpy.context.scene.compositor_effects):
        bpy.context.scene.compositor_effects.remove(e)
    light.air(**s.haze)
    comp.look(s.finish, exposure=s.exposure)


KINDS["scene"] = stage.scene


# ---- people in places ----------------------------------------------------------------------------
@kind("reconstruction")
def reconstruction(s, spec):
    """People at marks in a set. They look real and are nobody: it is a reconstruction, never a likeness."""
    mood = spec.get("mood", "lamp light")
    if mood not in sets.MOODS:
        raise ValueError(f"no mood '{mood}'; known: {', '.join(sets.MOODS)}")
    st = sets.build(spec["set"], seed=spec.get("seed", 0), period=spec.get("period"), mood=mood)
    for i, p in enumerate(spec.get("people", [])):
        mark = p.get("mark") if p.get("mark") in st.marks else next((m for m in st.marks if not any(q.mark == m for q in s.people)), None)
        if mark is None:
            s.notes.append(f"no free place for person {i + 1}")
            continue
        if mark != p.get("mark"):
            s.notes.append(f"'{p.get('mark')}' is not a place in {st.name}; used '{mark}'")
        m = st.marks[mark]
        cast = p.get("cast") if p.get("cast") in people.CAST else people.CAST[(spec.get("seed", 0) + i * 5) % len(people.CAST)]
        a = people.Person(cast, name=f"{cast} {i + 1}", loc=m["loc"], turn=m["turn"])
        a.mark = mark
        to = p.get("walkTo")
        if to in st.marks and to != mark:
            end, start = Vector(st.marks[to]["loc"]), Vector(m["loc"])
            way = end - start  # they arrive as the shot ends, however long it is
            start = end - way.normalized() * min(way.length, 1.35 * s.frames / s.fps + 0.3)
            a.walk([start, end], s.frames, s.fps, seed=i)
            a.seated = False
        else:
            q = p.get("pose") if p.get("pose") in people.POSES else m["pose"]
            if (q in people.SEATED) != (m["pose"] in people.SEATED):
                q = m["pose"]  # a chair is for sitting, and only a chair is
            a.set(q)
            if people.HOLDS.get(q):
                a.give(people.HOLDS[q])
            beats = [(0, q)]
            for sec, nxt in p.get("then", []):
                if nxt in people.POSES and (nxt in people.SEATED) == (q in people.SEATED) and people.HOLDS.get(nxt) == people.HOLDS.get(q):
                    beats.append((sec, nxt, 1.0))
            a.act(beats, s.frames, s.fps, seed=i + spec.get("seed", 0))
            a.seated = q in people.SEATED
        s.people.append(a)
    first = spec.get("angle") if spec.get("angle") in st.cams else ("medium" if s.people and "medium" in st.cams else "wide")
    s.angles = [first, *[c for c in ("medium", "wide", "low", *st.cams) if c in st.cams and c != first]]
    s.angles = list(dict.fromkeys(s.angles))
    s.set = st
    best = None
    for name in s.angles:  # the asked-for angle, unless the people in it cannot be seen
        c = st.cams[name]
        good, who = _seen(s, c)
        if best is None or good > best[0]:
            best = (good, name, who)
        if good >= 1.0 or not s.people:
            break
    _, name, who = best
    if name != first:
        s.notes.append(f"camera '{first}' could not see the people; used '{name}'")
    c = st.cams[name]
    a = Vector(c["loc"])
    subject = who.head() if who else Vector(c["aim"])
    m = sets.mood(st, mood, subject, a, people=s.people)
    s.cam = camera.make(c["lens"], c["fstop"])
    move = Vector(c["move"]) * (0 if spec.get("move") == "static" else min(1.0, s.frames / 130))
    points = [a, a + move] if move.length > 1e-3 else [a]
    if spec.get("move") == "pull":
        points.reverse()
    pulls = [(0, subject), (1, subject)]
    if spec.get("rackTo") is not None and len(s.people) > 1:  # the focus changes hands once, mid-shot
        other = s.people[int(spec["rackTo"]) % len(s.people)]
        if other is not who:
            pulls = [(0, subject), (0.42, subject), (0.58, other.head()), (1, other.head())]
    elif who and any(p.get("walkTo") for p in spec.get("people", [])):
        sc, pulls = bpy.context.scene, []
        for i in range(9):
            sc.frame_set(1 + round((s.frames - 1) * i / 8))
            pulls.append((i / 8, who.head()))
        sc.frame_set(1)
    camera.path(s.cam, points, [c["aim"]], s.frames, focus=pulls, ease="drift")
    s.subject = who.head if who else subject
    s.finish, s.exposure = spec.get("finish") or m["finish"], m["exposure"]
    s.angle = name
    s.near = 0.10


def _seen(s, c):
    """How well one camera angle shows the people: the share of heads in the frame and in the clear."""
    if not s.people:
        return 1.0, None
    walks = any(p.get("walkTo") for p in s.spec.get("people", []))
    marks = [1, round(s.frames * 0.5), round(s.frames * 0.9)] if walks else [1]
    got = [_seen_at(s, c, f) for f in marks]
    bpy.context.scene.frame_set(1)
    return min(g[0] for g in got), next((g[1] for g in got if g[1]), None)


def _seen_at(s, c, frame):
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    eye, aim = Vector(c["loc"]), Vector(c["aim"])
    q = (aim - eye).to_track_quat("-Z", "Y").to_matrix()
    deps = bpy.context.evaluated_depsgraph_get()
    hw = 18 / c["lens"]
    own = {o.name for p in s.people for o in p.everything()}
    ok, who = 0, None
    for p in s.people:
        h = p.head()
        v = q.inverted() @ (h - eye)
        if v.z > -0.3:
            continue
        x, y = v.x / -v.z / hw, v.y / -v.z / (hw / s.aspect)
        if abs(x) > 0.93 or abs(y) > 0.9:
            continue
        hit, dist, _ = check.cast(eye, h - eye, (h - eye).length, deps)
        if hit is not None and dist < (h - eye).length - 0.35 and hit.name not in own:
            continue
        ok += 1
        if who is None or p is s.people[int(s.spec.get("focus", 0)) % len(s.people)]:
            who = p
    return ok / len(s.people), who


# ---- numbers -------------------------------------------------------------------------------------
@kind("data")
def data_scene(s, spec):
    d = data.build(spec.get("template", "blocks"), spec["bars"], spec.get("starts", []), s.frames, spec.get("seed", 0), s.aspect)
    s.cam = camera.make(d["lens"], d["fstop"])
    camera.path(s.cam, d["points"], [d["aim"]], s.frames, focus=[(0, d["focus"]), (1, d["focus"])])
    s.feet, s.subject, s.finish, s.exposure, s.near = d["feet"], None, "warm desk", 0.35, 0.05


# ---- outside -------------------------------------------------------------------------------------
@kind("city")
def city_scene(s, spec):
    mood = spec.get("mood", "dusk")
    night = {"day": 0.0, "dusk": 0.34, "night": 0.42}[mood]
    c = city.city((9, 9), night, spec.get("seed", 1), era=spec.get("era", "modern"))
    city.drive(c, s.frames, s.fps)
    if mood == "day":
        light.sky("kloofendal_48d_partly_cloudy_puresky", 0.75, turn=40, below="#B4C2CE")
        light.sun(238, 24, 4.2, 4300, 0.5)
        s.finish, s.haze = "neutral", dict(haze=0.6, haze_color="#B4C2CE", haze_near=150, haze_far=1500)
    elif mood == "dusk":
        light.sky("belfast_sunset_puresky", 0.34, turn=200, below="#A38C88")
        light.sun(250, 5, 0.8, 2900, 1.0)
        s.finish, s.haze, s.exposure = "golden", dict(haze=0.86, haze_color="#A38C88", haze_near=150, haze_far=1500), 0.15
    else:
        light.sky("qwantani_night_puresky", 0.05, seen=1.3, below="#141A24")
        light.lamp("SUN", "Moon", (30, 60, 60), (0, 0, 0), 0.10, 2.0, 9000)
        s.finish, s.haze, s.exposure = "noir", dict(haze=0.6, haze_color="#141A24", haze_near=120, haze_far=1000), 0.7
    X, _ = c["size"]
    s.origin = (0, c["pitch"][1] / 2, 0)  # the middle of a street
    top = c["tallest"]
    s.cam = camera.make(32, 22)
    s.cam.data.clip_start = 0.5
    k = min(1.0, s.frames / 180)
    if spec.get("move") == "street":
        px, _ = c["pitch"]
        pts, aim = [(px / 2, -190, 9), (px / 2, -190 + 60 * k, 13)], [(px / 2 - 3, 0, 26), (px / 2 - 8, 60, 44)]
        s.cam.data.lens = 24
    else:
        pts, aim = [(-X * 0.42, -X * 0.52, 128), (-X * 0.42 + 70 * k, -X * 0.52 + 45 * k, 118)], [(0, 0, top * 0.40)]
    camera.path(s.cam, pts, aim, s.frames, ease="smooth" if s.frames > 60 else "drift")
    s.subject, s.near = Vector(aim[0]) if spec.get("move") == "street" else None, 1.0


@kind("landscape")
def landscape(s, spec):
    where = spec.get("land", "lake")
    seed = spec.get("seed", 4)
    s.cam = camera.make(30, 22)
    s.cam.data.clip_start = 0.5
    k = min(1.0, s.frames / 150)
    if where == "sea":
        land.water(900, 0, sea=True, frames=s.frames, wind=spec.get("wind", 7), fps=s.fps)
        light.sky("kloofendal_overcast_puresky", 0.9)
        light.sun(170, 14, 2.4, 4200, 1.0)
        camera.path(s.cam, [(0, -60, 3.0), (1.5, -52, 3.4)], [(0, 60, 1.5)], s.frames)
        s.finish, s.haze = "overcast", dict(haze=0.7, haze_color="#A3B2BD", haze_near=30, haze_far=700)
        return
    if where == "desert":
        o, at = land.terrain("desert", 1600, 150, 900, seed, mat=land.ground("desert", scale=0.45, zmax=150, rock_steep=0.66), flatten=[(0, -560, 90, 0.10)])
        light.sky("kloofendal_48d_partly_cloudy_puresky", 0.55, turn=20)
        light.sun(285, 11, 6.5, 3500, 0.5)
        z = at(0, -560)
        s.origin, s.floor_at = (0, -560, 0), at
        camera.path(s.cam, [(0, -600, z + 6), (14 * k, -560, z + 11)], [(0, 0, z + 20)], s.frames)
        s.finish, s.haze = "golden", dict(haze=0.6, haze_color="#D9C3A2", haze_near=200, haze_far=3500)
        return
    if where == "hills":
        o, at = land.terrain("hills", 2400, 520, 900, seed, mat=land.ground("green", zmax=400, scale=0.6), flatten=[(0, -800, 160, 0.10)])
        land.forest("Woods", o, "broadleaf", density=0.02, height=13, spacing=6, seed=seed, patches=0.9, patch=0.006, steepest=0.6)
        light.sky("kloofendal_48d_partly_cloudy_puresky", 0.75, turn=20)
        light.sun(250, 20, 4.2, 4000, 0.5)
        z = at(0, -860)
        s.origin, s.floor_at = (0, -800, 0), at
        camera.path(s.cam, [(-20, -900, z + 34), (20 * k, -860, z + 40)], [(0, 0, z + 60)], s.frames)
        s.finish, s.haze = "golden", dict(haze=0.8, haze_color="#B9C6D0", haze_near=100, haze_far=2200)
        return
    o, at = land.terrain("mountains", 9000, 1500, 1100, seed, flatten=[(0, -2300, 1100, 0.045)])
    z = at(0, -2300)
    s.origin, s.floor_at = (0, -2300 if where != "lake" else -2700, 0), at
    if where == "lake":
        land.water(3200, z + 8).location.y = -1700
    land.forest("Pines", o, "conifer", density=0.011, height=19, spacing=6, high=z + 330, low=z + 10, seed=2, patches=0.8, patch=0.004)
    light.sky("kloofendal_48d_partly_cloudy_puresky", 0.7, turn=20)
    light.sun(262, 18, 4.6, 4500, 0.5)
    c = light.cloud_shadow(12000, 3500, 0.45, seed)
    for f, x in ((1, 0.0), (s.frames + 1, 26.0 * s.frames / s.fps)):
        core.key(c, "location", x, f, 0, "LINEAR")
    h = max(at(x, y) for x in range(-160, 200, 40) for y in range(-3400, -3160, 40))
    camera.path(s.cam, [(-40, -3340, h + 26), (50 * k, -3270, h + 44)], [(0, 0, z + 330)], s.frames, ease="smooth" if s.frames > 60 else "drift")
    s.finish, s.haze = "golden", dict(haze=0.62, haze_color="#9FB4C8", haze_near=600, haze_far=9000)
    s.near = 2.0


@kind("aircraft")
def aircraft_scene(s, spec):
    a = aircraft.airliner(spec.get("type", "jetliner"))
    view = spec.get("view", "side")
    big = a["size"][0] / 58
    aircraft.fly(a, s.frames, s.fps, bank=(3, 9) if view != "below" else (-3, -9), seed=spec.get("seed", 0))
    air(s, spec)
    L = {"side": (35, (-40, -58, -2.5), (-34, -56, -1.0), (-3, 0, 1)), "front": (26, (-46, -22, -5.5), (-40, -26, -4), (-9, -2, 0.4)), "below": (24, (-30, -20, -17), (-24, -25, -16), (-3, 0, 0)), "chase": (30, (52, -30, 11), (46, -33, 10), (-4, 2, 0))}[view]
    lens, p0, p1, aim = L
    s.cam = camera.make(lens, 16)
    s.cam.data.clip_start, s.cam.data.clip_end = 0.5, 30000
    camera.path(s.cam, [Vector(p0) * big, Vector(p1) * big], [Vector(aim) * big], s.frames, breathe=0.6, focus=[(0, (0, 0, 0)), (1, (0, 0, 0))])
    s.subject, s.near = Vector((-6 * big, 0, 0.5)), 1.0


def air(s, spec):
    """High over mountains, between clouds. In a held moment nothing passes; the camera goes round the aircraft."""
    view = spec.get("view", "side")
    weather = spec.get("weather") or ("overcast" if spec.get("mood") in ("cold", "day") else "golden")
    ground, _ = land.terrain("mountains", 30000, 2100, 900, spec.get("seed", 3), mat=land.ground("green", zmax=1500, scale=5.0, rock_steep=0.7))
    ground.location = (0, 0, -3300)
    flows = bool(spec.get("alive")) or spec.get("kind") != "scene"
    for f, x in ((1, -300.0), (s.frames + 1, -300.0 + (150.0 * s.frames / s.fps if flows else 0))):
        core.key(ground, "location", x, f, 0, "LINEAR")
    r = core.rng(spec.get("seed", 0), "clouds")
    drift = 60.0 * s.frames / s.fps if flows else 0.0
    spots = {"side": [(-260, 420, -60), (150, 520, 10), (460, 640, -90), (-620, 760, 40), (20, 900, -140)], "front": [(300, 260, -70), (520, 60, 40), (380, -240, -110), (760, 300, -20)], "below": [(120, 160, 190), (-180, 260, 240), (320, -60, 260)], "chase": [(-420, 220, -80), (-700, -160, -30), (-520, 420, 40)]}[view]
    puffs = land.clouds([(x, y, z, r.uniform(70, 150)) for x, y, z in spots], seed=spec.get("seed", 0), density=0.05, ambient="#C8B49C" if weather == "golden" else "#B4BDC4")
    for o in puffs:
        for f, dx in ((1, 0.0), (s.frames + 1, drift)):
            core.key(o, "location", o.location.x if f == 1 else o.location.x + dx, f, 0, "LINEAR")
    if weather == "golden":
        light.sky("kloofendal_48d_partly_cloudy_puresky", 0.55, turn=20, below="#C2B2A0")
        light.sun(222, 15, 5.0, 3300, 0.5)
        s.finish, s.haze = "golden", dict(haze=1.0, haze_color="#C2B2A0", haze_near=1200, haze_far=9000)
    else:
        light.sky("kloofendal_overcast_puresky", 0.95, below="#A9B4BC")
        light.sun(200, 40, 1.4, 5600, 4.0)
        s.finish, s.haze = "overcast", dict(haze=1.0, haze_color="#A9B4BC", haze_near=900, haze_far=6500)
    s.volumes = True


# ---- machines ------------------------------------------------------------------------------------
@kind("machine")
def machine_scene(s, spec):
    what, show = spec.get("type", "turbofan"), spec.get("show", "running")
    light.world("#0A0D10", 0.6)
    open_ = (round(s.frames * 0.12), round(s.frames * 0.55))
    if what == "turbofan":
        M = machines.turbofan()
        M.spin(s.frames, s.fps, 22)
        x, back, size = (1.95, 1.0, 4.6) if show != "exploded" else (2.35, 1.42, 5.4)
        machines.studio_floor().location.z = -1.4
        s.cam = camera.make(50, 8)
        pts = [(x - 4.6, -9.4, 1.9), (x - 2.6, -9.8, 1.4)] if show != "exploded" else [(x - 4.4, -10.4, 2.4), (x - 3.0, -13.4, 2.6)]
        centre = Vector((x, 0, -0.05))
    elif what == "piston engine":
        M = machines.piston_engine(int(spec.get("cylinders", 4)))
        machines.run_piston(M, s.frames, s.fps, 50)
        machines.studio_floor(size=6).location.z = -0.2
        x, size = 0, 0.75
        s.cam = camera.make(60, 8)
        centre = Vector((0, 0, 0.10 if show != "exploded" else 0.16))
        pts = [(-0.62, -1.3, 0.40), (-0.25, -1.42, 0.30)] if show != "exploded" else [(-0.62, -1.45, 0.44), (-0.4, -1.95, 0.42)]
    else:
        raise ValueError(f"no machine '{what}'")
    if show == "exploded":
        M.explode(*open_)
    machines.studio_light(size, centre)
    camera.path(s.cam, pts, [centre], s.frames, focus=[(0, centre), (1, centre)])
    s.subject, s.finish, s.near = centre, "blueprint", 0.1
    if spec.get("labels", True):
        want = spec.get("name") or [lb["text"] for lb in M.labels]
        for lb in M.labels:
            if lb["text"] in want:
                s.labels.append((lb["text"], M.parts[lb["part"]][0], Vector(lb["at"]), open_[1] if show == "exploded" else 1))


# ---- maps ----------------------------------------------------------------------------------------
@kind("map")
def map_scene(s, spec):
    which = spec.get("map", "world")
    lit = spec.get("lit", [])
    feats = {n.lower(): p for _, n, p in maps.load(which)}
    pts = []
    for n in lit:
        polys = feats.get(n.lower(), [])
        if polys:  # the mainland, not every far island
            big = max(polys, key=lambda p: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p[0], p[0][1:] + p[0][:1]))))
            pts += big[0]
    pts += [tuple(p["at"]) for p in spec.get("pins", [])] + [tuple(q) for r in spec.get("routes", []) for q in r]
    if not pts:
        pts = [(-20, 0), (60, 55)]
    lon = [p[0] for p in pts]
    if max(lon) - min(lon) > 200:  # across the date line
        lon = [x + 360 if x < 0 else x for x in lon]
    la = [p[1] for p in pts]
    clon, clat = (min(lon) + max(lon)) / 2, (min(la) + max(la)) / 2
    spread = max((max(lon) - min(lon)) * math.cos(math.radians(clat)), (max(la) - min(la)) * 1.5)
    span = max(14 if which == "us" else 18, min(110, spread * 1.5))
    m = maps.table("world fine" if which == "world" and span < 30 else which, (clon, clat), span, 4.0, lit, palette=spec.get("palette", "slate"))
    up = 0.07
    step = s.frames * 0.4 / max(1, len(lit))
    for i, n in enumerate(list(m["lit"])):
        maps.lift(m, n, round(6 + i * step), 24, up)
    on = {n.lower() for n in m["lit"]}
    for i, p in enumerate(spec.get("pins", [])):
        f = int(p.get("frame", 12 + i * 14))
        at = maps.pin(m, *p["at"], f, raised=up if p.get("in", "").lower() in on else 0)
        if p.get("label"):
            s.labels.append((p["label"], None, at + Vector((0, 0, 0.2)), f + 9))
    for i, r in enumerate(spec.get("routes", [])):
        f = int(spec.get("routeFrame", s.frames * 0.25)) + i * 10
        maps.route(m, r, f, min(s.frames - 6, f + round(s.frames * 0.45)), over=up + 0.012)
    light.world("#0A0D10", 0.4)
    light.lamp("AREA", "Key", (-2.6, 1.9, 1.5), (0, 0, 0), 120, 0.8, 4300)
    light.lamp("AREA", "Fill", (3, -2, 2.5), (0, 0, 0), 45, 2, 7600)
    s.cam = camera.make(40, 4)
    camera.path(s.cam, [(-0.35, -3.35, 2.6), (0.12, -2.85, 2.1)], [(0, -0.05, 0)], s.frames, focus=[(0, (0, 0, 0.05)), (1, (0, 0, 0.05))])
    s.finish, s.exposure = "warm desk", 0.1
    if m["missing"]:
        s.notes.append("not in the atlas: " + ", ".join(m["missing"]))


# ---- surfaces ------------------------------------------------------------------------------------
@kind("materials")
def materials_scene(s, spec):
    names = spec.get("surfaces") or ["walnut", "brass", "red brick", "wet asphalt", "copper", "rusted paint", "terrazzo", "brown leather", "steel", "glass", "concrete", "wool"]
    machines.studio_floor(size=14, color="#24272B")
    light.world("#0A0D10", 0.6)
    cols = 6
    for i, n in enumerate(names[:12]):
        x, y = (i % cols - (cols - 1) / 2) * 0.62, (i // cols) * 0.72
        m = mt.surface(n)
        geo.cyl("Foot", 0.17, 0.05, (x, y, 0), mt.plastic("#121315", 0.4), seg=64)
        b = geo.sphere(n, 0.20, (x, y, 0.255), m, seg=96)
        geo.uv_metres(b)
        geo.lathe("Collar", [(0.10, 0.05), (0.13, 0.05), (0.13, 0.062), (0.10, 0.062)], (x, y, 0), m, seg=64)
    machines.studio_light(2.6, (0, 0.3, 0.25))
    s.cam = camera.make(50, 8)
    camera.path(s.cam, [(-1.3, -4.9, 1.75), (1.1, -4.6, 1.5)], [(0, 0.3, 0.2)], s.frames, focus=[(0, (0, 0.1, 0.25)), (1, (0, 0.1, 0.25))])
    s.finish = "blueprint"


# ---- looking at it before the real render --------------------------------------------------------
def readable(s, m, seen):
    """What check.picture found, without the darkness of a stage that is meant to be dark."""
    if getattr(s, "low_key", False) and m["p95"] > 0.12:
        return [f for f in seen if "too dark to read" not in f["why"]]
    return seen


def settle(s, work, tries=3):
    """Checks the scene, renders it small, measures the picture and corrects the exposure.
    Returns {"findings", "measured", "tries"}; a finding of level "stop" means: do not render."""
    spec = s.spec
    found = check.scene(s.frames, s.subject, s.people, assets.MISSING, s.near, own=getattr(s, "own", ()), pulls=getattr(s, "pulls", False))
    if getattr(s, "hidden", 0) > 0.3:
        found.append({"level": "fix", "what": "framing", "why": f"{s.hidden:.0%} of the subject is hidden behind other things"})
    found += [{"level": "note", "what": "scene", "why": n} for n in s.notes]
    if any(f["level"] == "stop" for f in found):
        return {"findings": found, "measured": {}, "tries": 0}
    mid = int(spec.get("preview_frame") or round(s.frames * 0.62))
    m, seen, n = {}, [], 0
    path = os.path.join(work, "look.png")
    for n in range(1, tries + 1):
        render.configure(640, round(640 / s.aspect), s.fps, s.frames, "preview", samples=16, volumes=s.volumes, need=spec.get("gpu", ""))
        bpy.context.scene.render.resolution_percentage = 100
        render.still(path, mid)
        spot = None
        if s.subject is not None:
            p = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, Vector(s.subject() if callable(s.subject) else s.subject))
            spot = (p.x, 1 - p.y) if 0 < p.x < 1 and 0 < p.y < 1 else None
        m, seen = check.picture(path, spot)
        step = 0.0
        if m["white"] > 0.06:
            step = -0.45
        elif getattr(s, "low_key", False):  # a dark stage is meant to be dark
            step = min(0.6, 0.8 * math.log2(0.20 / max(0.05, m["p95"]))) if m["p95"] < 0.18 else 0.0
        elif m["p95"] < 0.42:
            step = min(1.0, 0.8 * math.log2(0.50 / max(0.05, m["p95"])))
        elif m.get("subject", 1) < 0.07 and m["p95"] < 0.8:
            step = 0.4
        if abs(step) < 0.1 or n == tries:
            break
        s.exposure += step
        finish(s)
        core.log(f"settle: exposure {step:+.2f} (p95 {m['p95']}, burnt {m['white']})")
    os.remove(path)
    return {"findings": found + readable(s, m, seen), "measured": m, "tries": n, "exposure": round(s.exposure, 2)}


def track(s):
    """Where labels belong, frame by frame, as shares of the picture from its top left."""
    sc = bpy.context.scene
    feet, labels = [], [{"text": t, "from": f0, "at": []} for t, _, _, f0 in s.labels]
    if not s.feet and not s.labels:
        return None
    for f in range(1, s.frames + 1):
        sc.frame_set(f)
        cam = sc.camera

        def spot(v, cam=cam):
            p = world_to_camera_view(sc, cam, v)
            return [round(p.x, 5), round(1 - p.y, 5)]

        feet.append([spot(v) for v in s.feet])
        for row, (_, obj, at, _f) in zip(labels, s.labels):
            row["at"].append(spot(obj.matrix_world @ at if obj else at))
    return {"feet": feet} if s.feet else {"labels": labels}


def save_json(path, value):
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(value, fh)
    os.replace(tmp, path)
