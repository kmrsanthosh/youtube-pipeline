"""Aircraft, lofted from sections the way they are drawn: a fuselage of rings, wings of real airfoil
sections, engines turned on a lathe. Generic types, no airline and no maker's name."""
import math

import bmesh
import bpy
from mathutils import Vector

from . import geo, props
from . import materials as mt
from .core import collection, key, new_object


def loft(name, rings, mat=None, coll=None, caps=True, closed=True, uv=None, angle=40):
    """Skins a list of rings (each the same number of points). UV: metres along and around."""
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("UVMap")
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    along = [0.0]
    for a, b in zip(rings, rings[1:]):
        along.append(along[-1] + (sum((Vector(p) for p in b), Vector()) / n - sum((Vector(p) for p in a), Vector()) / n).length)
    widest = max(rings, key=lambda r: sum((Vector(r[i]) - Vector(r[i - 1])).length for i in range(n)))
    around = [0.0]
    for i in range(n):
        around.append(around[-1] + (Vector(widest[(i + 1) % n]) - Vector(widest[i])).length)
    for i in range(len(rings) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f = bm.faces.new((vs[i][j], vs[i][k], vs[i + 1][k], vs[i + 1][j]))
            for lp, (u, v) in zip(f.loops, ((along[i], around[j]), (along[i], around[j + 1]), (along[i + 1], around[j + 1]), (along[i + 1], around[j]))):
                lp[layer].uv = (u, v)
    if caps:
        for r in (vs[0], vs[-1]):
            try:
                bm.faces.new(r)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return geo.from_bm(name, bm, mat, coll, uv=False, angle=angle)


def airfoil(n=22, thick=0.12, camber=0.02):
    """A NACA four-digit section, nose at 0 and tail at 1: [(x, z), …] round the outline."""
    out = []
    for i in range(n + 1):
        x = 0.5 * (1 + math.cos(math.pi * i / n))
        out.append((x, 1))
    for i in range(1, n):
        x = 0.5 * (1 - math.cos(math.pi * i / n))
        out.append((x, -1))
    pts = []
    for x, s in out:
        t = 5 * thick * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x**3 - 0.1036 * x**4)
        c = camber * (2 * 0.4 * x - x * x) / 0.16 if x < 0.4 else camber * ((1 - 0.8) + 0.8 * x - x * x) / 0.36
        pts.append((x, c + s * t))
    return pts


def wing(name, stations, mat, coll, vertical=False, mirror=False, camber=0.02):
    """stations: [(span, nose x, chord, height, thickness, twist°), …] from root to tip. The nose
    of the aircraft points to -X."""
    objs = []
    for side in ((1, -1) if mirror else (1,)):
        rings = []
        for span, x0, chord, z, thick, twist in stations:
            a = math.radians(twist)
            ring = []
            for x, h in airfoil(22, thick, 0 if vertical else camber):
                dx, dz = (x - 0.3) * chord, h * chord
                dx, dz = dx * math.cos(a) + dz * math.sin(a), -dx * math.sin(a) + dz * math.cos(a)
                p = (x0 + 0.3 * chord + dx, side * span, z + dz)
                ring.append((p[0], p[2] - z, z + span) if vertical else p)
            rings.append(ring)
        objs.append(loft(name, rings, mat, coll, angle=50))
    return objs


def engine(loc, length=4.2, r=1.15, mat=None, coll=None, scale=1.0, spin=None, fan=22):
    """A turbofan in its cowling: lip, fan, spinner, exhaust cone."""
    lip, hot = mt.metal("chrome", 0.16, grime=0.15), mt.metal("titanium", 0.38, grime=0.6)
    L = length
    p = [geo.lathe("Cowl", [(r * 0.90, 0.30), (r * 1.02, 0.5), (r * 1.08, 1.1), (r * 1.06, 2.0), (r * 0.94, L * 0.72), (r * 0.80, L * 0.80), (r * 0.76, L * 0.80), (r * 0.80, 1.2), (r * 0.86, 0.3)], mat=mat, coll=coll, seg=72, angle=60),
         geo.lathe("Lip", [(r * 0.86, 0.32), (r * 0.865, 0.12), (r * 0.90, 0.02), (r * 0.955, 0.0), (r * 1.0, 0.09), (r * 1.022, 0.34), (r * 1.02, 0.5), (r * 0.9, 0.3)], mat=lip, coll=coll, seg=72, angle=60),
         geo.lathe("Core", [(r * 0.5, L * 0.55), (r * 0.52, L * 0.78), (r * 0.40, L * 0.95), (r * 0.37, L * 0.95), (r * 0.42, L * 0.7)], mat=hot, coll=coll, seg=56, angle=60),
         geo.lathe("Plug", [(r * 0.24, L * 0.80), (r * 0.25, L * 0.92), (r * 0.02, L * 1.12), (0, L * 1.12)], mat=hot, coll=coll, seg=40, angle=60),
         geo.cyl("Dark", r * 0.84, 0.05, (0, 0, 1.6), mt.plastic("#050506", 0.8, 0.0, 0.0), coll, edge=0)]
    hub = new_object("Fan", None, coll)
    blade = mt.metal("gunmetal", 0.26, grime=0.2)
    b = _blade(r * 0.27, r * 0.845, 0.34 * r, 28, 62, blade, coll)
    parts = geo.ring_of(b, fan)
    parts.append(geo.lathe("Spinner", [(0, 0.38), (r * 0.10, 0.44), (r * 0.2, 0.6), (r * 0.285, 0.86), (r * 0.285, 1.1), (0, 1.1)], mat=mt.metal("gunmetal", 0.3), coll=coll, seg=40, angle=60))
    parts.append(geo.tube("Swirl", [(math.cos(a) * r * (0.05 + a * 0.026), math.sin(a) * r * (0.05 + a * 0.026), 0.42 + a * 0.052) for a in [i * 0.4 for i in range(15)]], 0.012 * r, mt.paint("#E8E4DA", 0.5, 0, grime=0.1), coll))
    for q in parts:
        q.parent = hub
    p.append(hub)
    g = props.group("engine", p, loc)
    g.rotation_euler = (0, math.radians(90), 0)
    g.scale = (scale,) * 3
    g["spin"] = spin or 0
    return g, hub


def _blade(r0, r1, chord, a0, a1, mat, coll, z=0.95, camber=0.08, n=7):
    rings = []
    for i in range(n):
        t = i / (n - 1)
        rr, a = r0 + (r1 - r0) * t, math.radians(a0 + (a1 - a0) * t)
        c = chord * (0.75 + 0.35 * math.sin(math.pi * min(1, t * 0.9 + 0.1)))
        ring = []
        for x, h in airfoil(8, 0.055, camber):
            u, v = (x - 0.5) * c, h * c
            ring.append((rr, u * math.sin(a) + v * math.cos(a), z + u * math.cos(a) - v * math.sin(a)))
        rings.append(ring)
    return loft("Blade", rings, mat, coll, angle=50)


KINDS = {
    # length, body radius, wing stations for one side, engines (span, x, height), tail, colours
    "jetliner": dict(length=58, r=2.7, sweep=1, engines=[(9.2, -9.2, -2.55, 1.15)], paint="#D4D6D6", band="#24435C"),
    "four engines": dict(length=66, r=3.0, sweep=1, engines=[(11, -10.0, -2.6, 1.0), (19.5, -2.0, -2.0, 1.0)], paint="#CFD2D3", band="#6A2A22"),
    "propliner": dict(length=33, r=1.65, sweep=0, engines=[(5.2, -5.4, -0.4, 0.8), (10.4, -4.2, 0.0, 0.8)], paint="#B9BEC2", band="#7A3320"),
}


def airliner(kind="jetliner", coll=None, spin=420, gear=False, night=False):
    """Returns {"root", "fans", "size"}. The nose points to -X; origin at the middle of the wing root."""
    k = KINDS[kind]
    coll = coll or collection("Aircraft")
    L, R = k["length"], k["r"]
    metal = kind == "propliner"
    skin = mt.aircraft(k["paint"], 1.4 if not metal else 1.0, 0.3 if not metal else 0.24, 0.55, 0.25 if not metal else 0.92)
    wingm = mt.aircraft("#A9AEB1", 1.2, 0.34, 0.7, 0.6 if not metal else 0.92)
    band = mt.aircraft(k["band"], 1.4, 0.3, 0.45, 0.1)
    root = new_object("Aircraft", None, coll)
    made = []
    nose = -L * 0.44

    def section(t):
        """Radius, and height of the centre, at a share t of the length."""
        n0 = 0.115 if not metal else 0.13
        if t < n0:
            u = t / n0
            return R * math.sqrt(max(0, 1 - (1 - u) ** 2.05)) ** 1.05, -R * 0.30 * (1 - u) ** 1.8
        if t > 0.64:
            u = (t - 0.64) / 0.36
            return R * (1 - u**1.75 * 0.955), R * 0.70 * u**1.7
        return R, 0

    rings, n = [], 56
    ts = [0.0006, 0.003, 0.008, 0.016, 0.028, 0.045, 0.065, 0.09, 0.115] + [0.115 + 0.525 * i / 24 for i in range(1, 25)] + [0.64 + 0.36 * i / 18 for i in range(1, 19)]
    for t in ts:
        r, z = section(t)
        rings.append([(nose + L * t, r * math.sin(2 * math.pi * j / n), z + r * math.cos(2 * math.pi * j / n)) for j in range(n)])
    body = loft("Fuselage", rings, skin, coll, angle=60)

    def patch(name, edge, mat, lift=0.012, nu=24, nv=5):
        """A piece of skin that follows the body: edge(u) gives (t, angle from the top) of both sides."""
        rows = []
        for i in range(nu + 1):
            (t0, a0), (t1, a1) = edge(i / nu)
            row = []
            for j in range(nv + 1):
                t, a = t0 + (t1 - t0) * j / nv, math.radians(a0 + (a1 - a0) * j / nv)
                r, z = section(t)
                row.append((nose + L * t - lift * (0.6 if t < 0.1 else 0), (r + lift) * math.sin(a), z + (r + lift) * math.cos(a)))
            rows.append(row)
        return loft(name, rows, mat, coll, caps=False, closed=False, angle=60)

    if not metal:  # the coloured band: narrow at the nose, sweeping up into the fin
        for sd in (-1, 1):
            def edge(u, sd=sd):
                t = 0.045 + 0.90 * u
                w = min(1.0, u / 0.10) ** 0.6
                up = max(0.0, (u - 0.72) / 0.28) ** 1.8 * 58
                return (t, sd * (90 - 13 * w - up)), (t, sd * (90 + 9 * w - up * 0.45))
            made.append(patch("Band", edge, band, 0.010, 70, 6))
    made.append(body)
    glass = mt.emit("#FFE2B0", 5) if night else mt.plastic("#07090B", 0.05, 0.0, 0.0)
    pitch = 0.53 if not metal else 0.95
    count = int(L * 0.60 / pitch)
    pane = geo.box("Window", (0.25 if not metal else 0.42, 0.05, 0.36 if not metal else 0.42), (0, 0, 0), glass, coll, edge=0.02, base=False)
    frame = geo.box("Window frame", (0.31 if not metal else 0.5, 0.036, 0.42 if not metal else 0.5), (0, 0, 0), mt.metal("aluminium", 0.35), coll, edge=0.016, base=False)
    zw = R * 0.16
    for side in (-1, 1):
        for i in range(count):
            t = 0.15 + 0.64 * i / count
            if abs(t - 0.36) < 0.008 or abs(t - 0.55) < 0.008:
                continue
            r, z = section(t)
            y = side * math.sqrt(max(0, r * r - zw * zw))
            for src in (pane, frame):
                o = src.copy()
                coll.objects.link(o)
                o.location, o.rotation_euler.x = (nose + L * t, y, z + zw), math.radians(-side * math.degrees(math.asin(zw / r)) * -1)
                made.append(o)
    for src in (pane, frame):
        bpy.data.objects.remove(src)
    # Cockpit glass: panes that follow the nose, with metal between them.
    k0, k1 = (0.030, 0.052) if not metal else (0.052, 0.082)
    for sd in (-1, 1):
        for a0, a1, back in ((3, 37, 0.0), (40, 60, 0.004), (63, 80, 0.010)):
            def pane_edge(u, sd=sd, a0=a0, a1=a1, back=back):
                a_ = a0 + (a1 - a0) * u
                drop = 0.10 * (k1 - k0) * u
                return (k0 + back + drop * 4, sd * a_), (k1 + back + drop * 2 - (0.004 if a0 > 60 else 0) * u, sd * a_)
            made.append(patch("Cockpit frame", lambda u, e=pane_edge: ((e(u)[0][0] - 0.0016, e(u)[0][1]), (e(u)[1][0] + 0.0016, e(u)[1][1])), mt.metal("gunmetal", 0.4), 0.010, 10, 5))
            made.append(patch("Cockpit glass", lambda u, e=pane_edge: e(0.04 + u * 0.92), mt.plastic("#07090B", 0.04, 0.0, 0.0), 0.022, 10, 5))
    s = L / 58
    if k["sweep"]:
        st = [(0, -8.5 * s, 11.5 * s, -R * 0.52, 0.135, 2), (R * 0.95, -7.4 * s, 10.4 * s, -R * 0.50, 0.13, 2), (9.0 * s, -1.6 * s, 7.0 * s, -R * 0.50 + 0.75 * s, 0.115, 1), (18 * s, 4.9 * s, 4.6 * s, -R * 0.50 + 1.75 * s, 0.105, 0), (27.0 * s, 11.4 * s, 2.5 * s, -R * 0.50 + 3.0 * s, 0.10, -1), (28.4 * s, 13.0 * s, 1.6 * s, -R * 0.50 + 4.2 * s, 0.09, -1), (28.9 * s, 14.2 * s, 0.9 * s, -R * 0.50 + 5.8 * s, 0.08, -1)]
        tail = [(0, 23.0 * s, 5.2 * s, R * 0.55, 0.10, 0), (9.8 * s, 28.6 * s, 2.0 * s, R * 0.55 + 1.2 * s, 0.09, 0)]
        fin = [(0, 19.8 * s, 8.4 * s, R * 0.7, 0.10, 0), (2.0 * s, 21.9 * s, 6.9 * s, R * 0.7, 0.10, 0), (9.6 * s, 28.4 * s, 3.1 * s, R * 0.7, 0.09, 0)]
    else:
        st = [(0, -4.2, 5.4, -R * 0.55, 0.17, 2), (R, -4.1, 5.3, -R * 0.55, 0.17, 2), (9, -3.0, 4.0, -R * 0.55 + 0.75, 0.15, 1), (17.5, -1.6, 2.2, -R * 0.55 + 1.6, 0.12, 0), (18.6, -1.1, 1.0, -R * 0.55 + 1.75, 0.1, 0)]
        tail = [(0, 13.0, 3.1, R * 0.4, 0.11, 0), (6.4, 13.9, 1.6, R * 0.4 + 0.2, 0.1, 0), (6.8, 14.3, 0.8, R * 0.4 + 0.2, 0.1, 0)]
        fin = [(0, 11.9, 4.6, R * 0.5, 0.11, 0), (2.0, 12.9, 3.6, R * 0.5, 0.1, 0), (4.9, 14.3, 2.0, R * 0.5, 0.09, 0), (5.3, 14.8, 1.0, R * 0.5, 0.09, 0)]
    made += wing("Wing", st, wingm, coll, mirror=True)
    made += wing("Tailplane", tail, wingm, coll, mirror=True, camber=0)
    made += wing("Fin", fin, band if not metal else skin, coll, vertical=True)

    def under(span):
        """Nose x, chord and height of the wing at a span."""
        for a, b in zip(st, st[1:]):
            if a[0] <= span <= b[0]:
                u = (span - a[0]) / (b[0] - a[0])
                return [a[i] + (b[i] - a[i]) * u for i in range(6)]
        return st[-1]

    # Flap and aileron joints, and the fairings under them: small, but they give the wing its scale.
    seam = mt.plastic("#1A1C1E", 0.7, 0.0, 0.0)
    for side in (-1, 1):
        for a, b, share in ((R * 1.1, st[-3][0] * 0.62, 0.74), (st[-3][0] * 0.65, st[-3][0] * 0.95, 0.76)):
            pts = []
            for q in range(7):
                sp = a + (b - a) * q / 6
                _, x0, ch, z, th, _t = under(sp)
                pts.append((x0 + ch * share, side * sp, z + ch * th * 0.36))
            made.append(geo.tube("Joint", pts, 0.022 * s, seam, coll, smooth_path=False))
        for q in range(4 if k["sweep"] else 0):
            sp = R * 1.6 + (st[-3][0] - R * 2.2) * q / 3.4
            _, x0, ch, z, th, _t = under(sp)
            f = geo.sphere("Fairing", 0.30 * s, (x0 + ch * 0.86, side * sp, z - ch * 0.045), wingm, coll, 20, (6.0, 0.9, 1.0))
            made.append(f)
    fans = []
    for span, x, z, sc in k["engines"]:
        for side in (-1, 1):
            _, x0, ch, zw_, th, _t = under(span * (s if k["sweep"] else 1))
            sp = span * (s if k["sweep"] else 1)
            if k["sweep"]:
                e, hub = engine((x0 - 3.3 * sc, side * sp, zw_ - 1.62 * sc), 4.6, 1.2, mt.aircraft("#C9CDCF", 1.1, 0.28, 0.4, 0.3), coll, sc)
                pylon = [(x0 - 1.4 * sc, side * sp, zw_ - 0.5 * sc), (x0 + ch * 0.45, side * sp, zw_ - 0.2)]
                w0 = 0.17 * sc
                o = loft("Pylon", [[(px + dx * 1.9 * sc, py + dy, pz + dz) for dx, dy in ((-0.7, 0), (-0.2, w0), (0.6, w0 * 0.8), (1.0, 0), (0.6, -w0 * 0.8), (-0.2, -w0))] for (px, py, pz), dz in ((pylon[0], -0.1 * sc), (pylon[0], 0.35 * sc), (pylon[1], 0.12))], skin, coll)
                made.append(o)
            else:
                e, hub = radial_engine((x0 - 1.9, side * sp, zw_ + 0.05), coll)
            fans.append(hub)
            made.append(e)
    for x, y, z, c in ((st[-1][1] + st[-1][2] * 0.4, -st[-1][0], st[-1][3], "#FF2A18"), (st[-1][1] + st[-1][2] * 0.4, st[-1][0], st[-1][3], "#22D36B")):
        made.append(geo.sphere("Navigation light", 0.09, (x, y, z), mt.emit(c, 60), coll, 12))
    beacon = geo.sphere("Beacon", 0.13, (0, 0, R + 0.02), mt.emit("#FF2A18", 90), coll, 12)
    made.append(beacon)
    if gear:
        made += landing_gear(R, s, coll)
    for o in made:
        if o.parent is None:
            o.parent = root
    return {"root": root, "fans": fans, "size": (L, 2 * st[-1][0], R * 2 + 10 * s), "body": body, "beacon": beacon}


def radial_engine(loc, coll):
    """A piston engine in a round cowl, with cylinders behind a three-blade propeller."""
    cowl, dark = mt.metal("aluminium", 0.24, grime=0.4), mt.metal("gunmetal", 0.45, grime=0.6)
    p = [geo.lathe("Cowl", [(0.55, 0.05), (0.66, 0.0), (0.76, 0.12), (0.80, 0.5), (0.80, 1.2), (0.74, 1.35), (0.72, 1.3), (0.74, 0.6), (0.62, 0.15)], mat=cowl, coll=coll, seg=56, angle=60),
         geo.lathe("Nacelle", [(0.72, 1.25), (0.66, 2.2), (0.42, 4.2), (0.05, 5.6), (0, 5.6)], mat=cowl, coll=coll, seg=40, angle=60), geo.lathe("Case", [(0, 0.1), (0.2, 0.12), (0.26, 0.4), (0.26, 0.9), (0, 0.9)], mat=dark, coll=coll, seg=32)]
    cylm = geo.lathe("Cylinder", [q for i in range(9) for q in ((0.11, 0.26 + i * 0.045), (0.135, 0.265 + i * 0.045), (0.135, 0.28 + i * 0.045), (0.11, 0.285 + i * 0.045))] + [(0.09, 0.68), (0, 0.68)], (0, 0, 0.55), dark, coll, (0, math.radians(90), 0), 20)
    p += geo.ring_of(cylm, 9)
    hub = new_object("Propeller", None, coll)
    bl = _blade(0.16, 1.9, 0.27, 28, 72, mt.metal("aluminium", 0.3, grime=0.35), coll, z=-0.22, camber=0.05, n=9)
    parts = geo.ring_of(bl, 3)
    parts.append(geo.lathe("Spinner", [(0, -0.62), (0.09, -0.55), (0.19, -0.3), (0.21, -0.1), (0, -0.1)], mat=cowl, coll=coll, seg=32, angle=60))
    for q in parts:
        q.parent = hub
    p.append(hub)
    g = props.group("radial engine", p, loc)
    g.rotation_euler = (0, math.radians(90), 0)
    return g, hub


def landing_gear(R, s, coll):
    st, ty, ch = mt.metal("steel", 0.35, grime=0.6), mt.rubber(), mt.metal("aluminium", 0.35, grime=0.5)
    out, ground = [], -R - 2.3 * s
    for x, y, wheels in ((-21 * s, 0, 1), (1.8 * s, -3.4 * s, 2), (1.8 * s, 3.4 * s, 2)):
        r = 0.62 * s if wheels > 1 else 0.45 * s
        out.append(geo.cyl("Strut", 0.12 * s, 2.2 * s, (x, y, ground + r), st, coll))
        out.append(geo.cyl("Oleo", 0.08 * s, 0.9 * s, (x, y, ground + r - 0.05), mt.metal("chrome", 0.1), coll))
        out.append(geo.tube("Brace", [(x - 1.4 * s, y, ground + 2.4 * s), (x, y, ground + r + 0.7 * s)], 0.05 * s, st, coll, smooth_path=False))
        for i in range(wheels):
            wx = x + (i - (wheels - 1) / 2) * 1.35 * s
            for dy in (-0.42 * s, 0.42 * s):
                out.append(geo.lathe("Tyre", [(r * 0.55, -0.2 * s), (r * 0.93, -0.19 * s), (r, -0.1 * s), (r, 0.1 * s), (r * 0.93, 0.19 * s), (r * 0.55, 0.2 * s)], (wx, y + dy, ground + r), ty, coll, (math.radians(90), 0, 0), 40))
                out.append(geo.lathe("Hub", [(0, -0.16 * s), (r * 0.3, -0.15 * s), (r * 0.56, -0.19 * s), (r * 0.56, 0.19 * s), (r * 0.3, 0.15 * s), (0, 0.16 * s)], (wx, y + dy, ground + r), ch, coll, (math.radians(90), 0, 0), 28))
    return out


def fly(a, frames, fps=30, bank=(4, 9), pitch=2.0, drift=(0, 0, 0), rpm=300, seed=0):
    """Small, heavy movements. The world moves past; the aircraft itself hardly does."""
    root = a["root"]
    for f in range(1, frames + 1, 6):
        t = (f - 1) / max(1, frames - 1)
        s = f / fps + seed
        u = t * t * (3 - 2 * t)
        root.location = Vector(drift) * t + Vector((0, 0.10 * math.sin(s * 0.7), 0.16 * math.sin(s * 0.9 + 1)))
        root.rotation_euler = (math.radians(bank[0] + (bank[1] - bank[0]) * u + 0.35 * math.sin(s * 0.8)), math.radians(pitch + 0.25 * math.sin(s * 0.6 + 2)), 0)
        root.keyframe_insert("location", frame=f)
        root.keyframe_insert("rotation_euler", frame=f)
    turn(a["fans"], frames, fps, rpm)
    bs = a["beacon"]
    for f in range(1, frames, fps):
        for df, v in ((0, 1.0), (3, 0.0), (fps - 1, 0.0)):
            bs.scale = (max(0.01, v),) * 3
            bs.keyframe_insert("scale", frame=f + df)


def turn(hubs, frames, fps=30, rpm=300, axis=2):
    for h in hubs:
        for f, v in ((1, 0.0), (frames + 1, 2 * math.pi * rpm / 60 * frames / fps)):
            key(h, "rotation_euler", v, f, axis, "LINEAR")


__all__ = ["airliner", "fly", "turn", "engine", "radial_engine", "loft", "airfoil", "KINDS"]
