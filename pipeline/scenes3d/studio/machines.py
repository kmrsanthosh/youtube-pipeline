"""Machines that work: every part is a solid with real edges, moves as the mechanism makes it move,
and can be pulled apart along its own axis or cut open to show the inside."""
import math

import bpy
from mathutils import Vector

from . import geo, props
from . import materials as mt
from .aircraft import _blade
from .core import collection, key, new_object


class Machine:
    """parts: name -> (object, explode direction × distance). Labels point at parts."""

    def __init__(self, name):
        self.name, self.parts, self.labels, self.spinners = name, {}, [], []
        self.coll = collection(name)
        self.root = new_object(name, None, self.coll)

    def add(self, name, objs, away=(0, 0, 0), label=None, at=None):
        e = new_object(name, None, self.coll)
        for o in objs:
            if o.parent is None:
                o.parent = e
        e.parent = self.root
        self.parts[name] = (e, Vector(away))
        if label:
            self.labels.append({"text": label, "part": name, "at": at or (0, 0, 0)})
        return e

    def explode(self, first, last, back=None, stagger=0.35, order=None):
        """Slides the parts apart between two frames, the outermost first; back: frames to close up."""
        names = order or sorted(self.parts, key=lambda n: -self.parts[n][1].length)
        n = max(1, len(names) - 1)
        span = (last - first) / (1 + stagger)
        for i, name in enumerate(names):
            e, away = self.parts[name]
            if away.length < 1e-6:
                continue
            f0 = first + stagger * span * i / n
            home = e.location.copy()
            key(e, "location", home, f0)
            key(e, "location", home + away, f0 + span)
            if back:
                b0 = back[0] + stagger * (back[1] - back[0]) / (1 + stagger) * (n - i) / n
                key(e, "location", home + away, b0)
                key(e, "location", home, b0 + (back[1] - back[0]) / (1 + stagger))

    def spin(self, frames, fps, rpm):
        for e, k in self.spinners:
            for f, v in ((1, 0.0), (frames + 1, 2 * math.pi * rpm * k / 60 * frames / fps)):
                key(e, "rotation_euler", v, f, 2, "LINEAR")


def turbofan(cut=250.0, coll=None):
    """A two-shaft turbofan lying along X, its casings cut open. Cold parts are steel, hot ones are
    stained; the flame is only a glow. Dimensions follow a mid-size airliner engine."""
    M = Machine("Turbofan")
    c = M.coll
    steel, ti, dark = mt.metal("steel", 0.24, grime=0.05), mt.metal("titanium", 0.3, grime=0.05), mt.metal("gunmetal", 0.3, grime=0.2)
    hot, brass = mt.metal("copper", 0.34, grime=0.25), mt.metal("brass", 0.25, grime=0.2)
    shell_m, inner = mt.paint("#C9C4B8", 0.32, 0.25, "#8A8C8E", 0.15, 0.05), mt.paint("#C2410C", 0.4, 0.2, grime=0.1, dust=0.0)

    def casing(name, prof, mat, away, label=None, at=None, cutm=None):
        o = geo.lathe(name, prof, mat=mat, coll=c, seg=120, sweep=cut, angle=35)
        geo.bevel(o, 0.004, 2, 40)
        if cutm:  # the sawn faces are painted, as in a museum
            o.data.materials.append(cutm)
            for p in o.data.polygons:
                if abs(p.normal.z) < 0.02 and len(p.vertices) > 8:
                    p.material_index = 1
        e = M.add(name, [o], away, label, at)
        e.rotation_euler.z = turn
        return e

    turn = math.radians(-62)  # the opening faces the viewer and the light above

    def row(z, r0, r1, chord, n, mat, a0=25, a1=58):
        b = _blade(r0, r1, chord, a0, a1, mat, c, z=z, camber=0.07, n=6)
        return geo.ring_of(b, n)

    def disc(z, r, h, mat, bore=0.09):
        return geo.lathe("Disc", [(bore, z - h * 0.8), (r * 0.45, z - h * 0.35), (r * 0.8, z - h * 0.3), (r, z - h / 2), (r, z + h / 2), (r * 0.8, z + h * 0.3), (r * 0.45, z + h * 0.35), (bore, z + h * 0.8)], mat=mat, coll=c, seg=72)

    # Fan and its case
    fan = [*row(0.28, 0.29, 0.955, 0.36, 22, ti, 24, 63), geo.lathe("Spinner", [*geo.curve([(0, -0.30), (0.07, -0.265), (0.17, -0.12), (0.255, 0.08), (0.288, 0.28), (0.288, 0.42)]), (0, 0.42)], mat=dark, coll=c, seg=64, angle=60)]
    e = M.add("Fan", fan, (0, 0, -1.5), "Fan", (0, 0.62, 0.2))
    M.spinners.append((e, 1.0))
    casing("Fan case", geo.curve([(0.968, 0.1), (0.955, -0.12), (0.975, -0.34), (1.01, -0.42), (1.055, -0.34), (1.105, 0.0), (1.12, 0.5), (1.10, 1.0), (1.03, 1.38), (1.03, 1.38), (1.0, 1.38), (1.0, 1.38), (0.985, 1.0), (0.968, 0.5), (0.968, 0.1)]), shell_m, (0, 0, -0.75), "Fan case", (0, 1.09, 0.6), inner)
    flange = []
    for z, r in ((1.30, 1.052), (2.55, 0.532), (2.70, 0.572)):
        for i in range(int(cut / 9)):
            a = math.radians(4 + i * 9)
            flange.append(geo.cyl("Bolt", 0.011, 0.02, (r * math.cos(a), r * math.sin(a), z), dark, c, (0, math.radians(90), 0), seg=6, edge=0.001))
            flange[-1].rotation_euler = (0, math.radians(90), a)
    M.bolts = flange
    for o in flange[: len(flange) // 3]:
        o.parent = M.parts["Fan case"][0]
    vanes = row(1.02, 0.56, 0.972, 0.2, 36, steel, 6, 10)
    casing_ring = geo.lathe("Splitter", [(0.55, 0.62), (0.565, 0.60), (0.58, 0.70), (0.58, 1.2), (0.55, 1.2)], mat=steel, coll=c, seg=96)
    M.add("Guide vanes", [*vanes, casing_ring], (0, 0, -0.35), None)
    # Compressor: stages shrink as the air is squeezed
    comp, stat = [], []
    for i in range(8):
        z = 0.86 + i * 0.125
        r1, r0 = 0.52 - i * 0.027, 0.27 + i * 0.013
        comp += row(z, r0, r1 - 0.006, 0.062, 34 + 2 * i, steel, 30, 55)
        comp.append(disc(z, r0, 0.075, dark))
        if i < 7:
            stat += [geo.lathe("Stator ring", [(r1 - 0.004, z + 0.045), (r1 + 0.012, z + 0.045), (r1 + 0.012, z + 0.082), (r1 - 0.004, z + 0.082)], mat=dark, coll=c, seg=90, sweep=cut)]
    comp.append(geo.lathe("Drum", [(0.255, 0.80), (0.27, 0.84), (0.355, 1.76), (0.33, 1.80), (0.09, 1.80), (0.09, 0.80)], mat=dark, coll=c, seg=72))
    e = M.add("Compressor", comp, (0, 0, 0.1), "Compressor", (0, 0.42, 1.25))
    M.spinners.append((e, 1.6))
    M.add("Stators", stat, (0, 0, 0.1))
    casing("Core casing", geo.curve([(0.545, 0.78), (0.545, 0.78), (0.572, 0.78), (0.572, 0.78), (0.52, 1.25), (0.435, 1.78), (0.545, 1.98), (0.58, 2.25), (0.55, 2.48), (0.475, 2.62), (0.475, 2.62), (0.45, 2.62), (0.45, 2.62), (0.525, 2.46), (0.55, 2.25), (0.515, 1.99), (0.405, 1.80), (0.49, 1.25), (0.545, 0.78)]), mt.metal("aluminium", 0.3, grime=0.25), (0, 1.0, 0.25), "Casing", (0, 0.56, 1.0), inner)
    for o in M.bolts[len(M.bolts) // 3 : 2 * len(M.bolts) // 3]:
        o.parent = M.parts["Casing"][0] if "Casing" in M.parts else M.parts["Core casing"][0]
    # Fuel and bleed pipes round the core
    for k, (a, r) in enumerate(((25, 0.58), (70, 0.57), (118, 0.59), (160, 0.57), (205, 0.58))):
        a = math.radians(a)
        p = [(rr * math.cos(a + da), rr * math.sin(a + da), z) for rr, z, da in ((r + 0.01, 0.95, 0), (r - 0.02, 1.3, 0.06), (0.49, 1.7, 0.16), (r + 0.03, 1.98, 0.2), (r + 0.03, 2.25, 0.32), (0.56, 2.5, 0.34))]
        geo.tube("Pipe", p, 0.011 if k % 2 else 0.016, brass if k % 2 else steel, c).parent = M.parts["Core casing"][0]
    # Combustor: a perforated ring with a fire in it
    can = geo.lathe("Liner", geo.curve([(0.30, 1.92), (0.34, 1.895), (0.44, 1.93), (0.485, 2.06), (0.485, 2.32), (0.43, 2.48), (0.43, 2.48), (0.42, 2.47), (0.42, 2.47), (0.473, 2.31), (0.473, 2.07), (0.435, 1.945), (0.34, 1.91), (0.30, 1.935)]), mat=hot, coll=c, seg=96, sweep=cut)
    noz = [geo.cyl("Nozzle", 0.03, 0.07, (0.385 * math.cos(a), 0.385 * math.sin(a), 1.93), brass, c, seg=20) for a in [math.radians(cut) * (i + 0.5) / 13 for i in range(13)]]
    fire = geo.lathe("Flame", [(0.35, 1.99), (0.43, 2.02), (0.435, 2.3), (0.40, 2.42), (0.36, 2.42), (0.345, 2.3)], mat=flame(), coll=c, seg=96, sweep=cut - 4)
    M.add("Combustor", [can, *noz, fire], (0, 0, 0.75), "Combustor", (0, 0.45, 2.2)).rotation_euler.z = turn
    # Turbines
    turb = []
    for i in range(5):
        z = 2.60 + i * 0.145
        r1, r0 = 0.44 + i * 0.045, 0.30 + i * 0.006
        turb += row(z, r0, r1, 0.085, 46, hot if i < 2 else ti, 45, 62)
        turb.append(disc(z, r0, 0.08, dark))
    e = M.add("Turbine", turb, (0, 0, 1.25), "Turbine", (0, 0.5, 2.9))
    M.spinners.append((e, 1.3))
    X_BOLTS = M.bolts[2 * len(M.bolts) // 3 :]
    casing("Exhaust", geo.curve([(0.50, 2.56), (0.50, 2.56), (0.525, 2.56), (0.525, 2.56), (0.60, 2.85), (0.685, 3.25), (0.665, 3.7), (0.565, 4.1), (0.565, 4.1), (0.55, 4.1), (0.55, 4.1), (0.645, 3.7), (0.662, 3.25), (0.58, 2.85), (0.50, 2.56)]), ti, (0, 0, 1.75), "Exhaust nozzle", (0, 0.66, 3.6), inner)
    for o in X_BOLTS:
        o.parent = M.parts["Exhaust"][0]
    M.add("Plug", [geo.lathe("Plug", [(0.0, 3.3), *geo.curve([(0.30, 3.3), (0.33, 3.45), (0.27, 3.85), (0.14, 4.2), (0.02, 4.38), (0, 4.385)])], mat=hot, coll=c, seg=64, angle=60)], (0, 0, 2.35))
    shaft = M.add("Shaft", [geo.lathe("Shaft", [(0, 0.3), (0.062, 0.3), (0.062, 3.32), (0, 3.32)], mat=mt.metal("chrome", 0.12), coll=c, seg=40)], (0, 0, 0.0), "Shaft", (0, 0.06, 2.1))
    M.spinners.append((shaft, 1.0))
    M.root.rotation_euler = (0, math.radians(90), 0)
    M.root.rotation_mode = "XYZ"
    M.length = 4.8
    return M


@mt.cached
def flame():
    m, n, b = mt.blank("flame")
    v = n.objvec(5, 5, 3)
    f = n.ramp(n.noise(v, 2.2, 5, 0.6, 0.8), 0.32, 0.68)
    n.put(b.inputs["Base Color"], "#120502")
    n.put(b.inputs["Emission Color"], n.mix(f, "#FF3B08", "#FFC060"))
    n.put(b.inputs["Emission Strength"], n.math("ADD", 1.6, n.math("MULTIPLY", f, 9)))
    return m


def piston_engine(cylinders=4, coll=None, bore=0.043, stroke=0.045, rod=0.14, pitch=0.105):
    """An in-line engine with its block cut away. Crank, rods and pistons are tied by the real
    geometry: height = r·cos(a) + √(l² − r²·sin²(a))."""
    M = Machine("Engine")
    c = M.coll
    steel, alu, iron = mt.metal("steel", 0.2, grime=0.1), mt.metal("aluminium", 0.3, grime=0.2), mt.paint("#7A3A22", 0.4, 0.3, "#9A9C9E", 0.2, 0.05)
    M.cyl = []
    L = cylinders * pitch
    phases = {4: (0, 180, 180, 0), 6: (0, 120, 240, 240, 120, 0)}.get(cylinders, [360 / cylinders * i for i in range(cylinders)])
    crank = []
    for i in range(cylinders + 1):
        crank.append(geo.cyl("Journal", 0.026, 0.03, (0, 0, -L / 2 + i * pitch - 0.015), steel, c, seg=48))
    for i, ph in enumerate(phases):
        a = math.radians(ph)
        z = -L / 2 + (i + 0.5) * pitch
        px, py = stroke * math.cos(a), stroke * math.sin(a)
        crank.append(geo.cyl("Pin", 0.021, 0.034, (px, py, z - 0.017), steel, c, seg=48))
        for dz in (-0.029, 0.017):
            web = geo.prism("Web", [(0.034, -0.026), (stroke + 0.024, -0.024), (stroke + 0.032, 0), (stroke + 0.024, 0.024), (0.034, 0.026), (-0.02, 0.058), (-0.055, 0.052), (-0.07, 0.0), (-0.055, -0.052), (-0.02, -0.058)], 0.012, (0, 0, z + dz), steel, c, (0, 0, a), edge=0.0025)
            crank.append(web)
    crank.append(geo.lathe("Flywheel", [(0, 0), (0.05, 0), (0.05, 0.006), (0.12, 0.008), (0.135, 0.002), (0.135, 0.03), (0.12, 0.026), (0, 0.026)], (0, 0, L / 2 + 0.03), steel, c, seg=96))
    for i in range(48):  # starter ring teeth
        a = 2 * math.pi * i / 48
        crank.append(geo.box("Tooth", (0.007, 0.0085, 0.02), (0.1375 * math.cos(a), 0.1375 * math.sin(a), L / 2 + 0.035), steel, c, (0, 0, a), edge=0.001))
    crank.append(geo.lathe("Pulley", [(0, 0), (0.06, 0), (0.062, 0.004), (0.054, 0.011), (0.062, 0.018), (0.06, 0.022), (0, 0.022)], (0, 0, -L / 2 - 0.055), mt.metal("gunmetal", 0.35), c, seg=72))
    ce = M.add("Crankshaft", crank, (0, 0, 0), "Crankshaft", (0, 0, 0))
    M.spinners.append((ce, 1.0))
    M.crank = ce
    for i, ph in enumerate(phases):
        z = -L / 2 + (i + 0.5) * pitch
        b = bore
        p = [geo.lathe("Piston", [(0, 0.018), (b - 0.006, 0.018), (b - 0.006, -0.036), (b - 0.0012, -0.036), (b - 0.0012, 0.004), (b - 0.004, 0.0045), (b - 0.004, 0.007), (b - 0.0012, 0.0075), (b - 0.0012, 0.011), (b - 0.004, 0.0115), (b - 0.004, 0.014), (b - 0.0012, 0.0145), (b - 0.0012, 0.024), (b - 0.004, 0.026), (0, 0.026)], (0, 0, 0), alu, c, (0, math.radians(90), 0), seg=72),
             geo.cyl("Gudgeon", 0.0095, 0.06, (0, 0, -0.03), steel, c, seg=32)]
        pe = M.add(f"Piston {i + 1}", p, (0.13, 0, 0), "Piston" if i == 1 else None, (0.02, 0, 0))
        eye = [(rod * 0 + 0.030 * math.cos(math.radians(a)), 0.030 * math.sin(math.radians(a))) for a in range(28, 333, 15)]
        top = [(rod + 0.0165 * math.cos(math.radians(a)), 0.0165 * math.sin(math.radians(a))) for a in range(-150, 151, 20)]
        hole = lambda x, r, n=28: [(x + r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        r_ = [geo.prism("Rod", [*eye, *[(x, -y) for x, y in ((0.045, 0.011), (rod - 0.028, 0.0085))], *top, (rod - 0.028, 0.0085), (0.045, 0.011)], 0.02, (0, 0, -0.01), steel, c, edge=0.0022, holes=[hole(0, 0.0215), hole(rod, 0.0097, 20)], angle=30)]
        for s in (-1, 1):
            r_.append(geo.cyl("Rod bolt", 0.0045, 0.05, (-0.026, s * 0.026, 0), mt.metal("gunmetal", 0.3), c, (0, math.radians(90), 0), seg=6))
        re = M.add(f"Rod {i + 1}", r_, (0.06, 0, 0), "Connecting rod" if i == 1 else None, (0.08, 0, 0))
        pe.location, re.location = (stroke + rod, 0, z), (stroke, 0, z)
        M.cyl.append((pe, re, math.radians(ph), z))
    # The block, cut in half along the cylinders, and the head with its valves.
    deck = stroke + rod + 0.034
    w = 0.075
    half = geo.box("Block", (deck - 0.06, w, L + 0.02), (0.06 + (deck - 0.06) / 2, w / 2 + 0.0005, -L / 2 - 0.01), iron, c, edge=0.004)
    for i in range(cylinders):
        z = -L / 2 + (i + 0.5) * pitch
        cutter = geo.cyl("Bore", bore, deck + 0.2, (-0.05, 0, z), None, c, (0, math.radians(90), 0), seg=72, edge=0)
        geo.cut(half, cutter)
        cutter.parent = None
        lin_ = geo.lathe("Liner", [(bore + 0.0002, 0.10), (bore + 0.0035, 0.10), (bore + 0.0035, deck), (bore + 0.0002, deck)], (0, 0, z), steel, c, (0, math.radians(90), 0), seg=72, sweep=180)
        M.add(f"Liner {i + 1}", [lin_], (0, 0.0, 0))
    M.add("Block", [half], (0, 0.34, 0), "Cylinder block", (0.16, 0.05, 0))
    for o in c.objects:
        if o.get("cutter"):
            o.parent = M.parts["Block"][0]
    head = [geo.box("Head", (0.055, w, L + 0.02), (deck + 0.0295, w / 2 + 0.0005, -L / 2 - 0.01), alu, c, edge=0.004), geo.box("Gasket", (0.0018, w, L + 0.02), (deck + 0.0009, w / 2 + 0.0005, -L / 2 - 0.01), mt.metal("copper", 0.4), c, edge=0)]
    M.add("Head", head, (0.24, 0.12, 0), "Cylinder head", (deck + 0.03, 0.05, 0))
    M.valves = []
    for i, ph in enumerate(phases):
        z = -L / 2 + (i + 0.5) * pitch
        for s in (-1, 1):
            v = [geo.lathe("Valve", [(0, 0), (0.0165, 0.0), (0.0175, 0.0025), (0.006, 0.010), (0.0033, 0.02), (0.0033, 0.105), (0, 0.105)], mat=steel, coll=c, rot=(0, math.radians(90), 0), seg=40)]
            coil = [(0.062 + 0.034 * k / 72, 0.0092 * math.cos(k * 0.55), 0.0092 * math.sin(k * 0.55)) for k in range(73)]
            v.append(geo.tube("Spring", coil, 0.0013, mt.metal("gunmetal", 0.25), c, smooth_path=False))
            e = M.add(f"Valve {i + 1}{'a' if s < 0 else 'b'}", v, (0.33, 0, 0), "Valve" if i == 1 and s > 0 else None, (0.1, 0, 0))
            e.location = (deck + 0.001, -0.004, z + s * 0.021)
            M.valves.append((e, math.radians(ph), s))
    M.r, M.l, M.length = stroke, rod, L
    M.root.rotation_euler = (0, math.radians(-90), 0)
    return M


def run_piston(M, frames, fps=30, rpm=60, step=1):
    """Turns the crank and moves everything that hangs on it. Keyed each frame: it is exact."""
    for f in range(1, frames + 1, step):
        a0 = 2 * math.pi * rpm / 60 * (f - 1) / fps
        M.crank.rotation_euler.z = a0
        M.crank.keyframe_insert("rotation_euler", index=2, frame=f)
        for pe, re, ph, z in M.cyl:
            a = a0 + ph
            x, y = M.r * math.cos(a), M.r * math.sin(a)
            top = x + math.sqrt(M.l**2 - y * y)
            pe.delta_location.x = top - (M.r + M.l)
            pe.keyframe_insert("delta_location", index=0, frame=f)
            re.delta_location = (x - M.r, y, 0)
            re.rotation_euler.z = math.atan2(-y, top - x)
            re.keyframe_insert("delta_location", frame=f)
            re.keyframe_insert("rotation_euler", index=2, frame=f)
        for e, ph, s in M.valves:
            c = math.cos((a0 + ph) / 2 + s * 0.9 + (0.0 if s > 0 else 1.57))
            e.delta_location.x = -0.009 * max(0.0, c - 0.72) / 0.28
            e.keyframe_insert("delta_location", index=0, frame=f)


def studio_floor(color="#2A2D31", coll=None, size=30.0, rough=0.46):
    """The dark sweep that machines are shown on: a floor that rises into the wall without a corner."""
    k = size / 30
    pts = [(-size / 2, 0), (size * 0.12, 0)] + [(size * 0.12 + 3 * k * math.sin(math.radians(a)), 3 * k * (1 - math.cos(math.radians(a)))) for a in range(5, 91, 5)] + [(size * 0.12 + 3 * k, 14 * k)]
    me = bpy.data.meshes.new("Sweep")
    me.from_pydata([(x, y, z) for y, z in pts for x in (size, -size)], [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pts) - 1)])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = new_object("Sweep", me, coll)
    m, n, b = mt.blank("sweep")
    v = n.objvec()
    n.put(b.inputs["Base Color"], n.mix(n.ramp(n.noise(v, 0.7 / k, 6, 0.6), 0.3, 0.7), color, tuple(x * 0.72 for x in mt.lin(color)[:3])))
    n.put(b.inputs["Roughness"], n.ramp(n.noise(v, 1.6 / k, 8, 0.7), 0.3, 0.7, rough - 0.05, rough + 0.10))
    me.materials.append(m)
    if me.polygons[0].normal.z < 0:
        me.flip_normals()
    return o


def studio_light(size, centre=(0, 0, 0), warm=3900, cool=7200, power=1.0, back="#33506A", eye=None):
    """Large soft boxes, as a product photographer sets them: one long box above for the highlight
    that draws the shape, a cool edge from behind, a warm low key, and a glow on the wall."""
    c = Vector(centre)
    s = size
    p = power * s * s
    # The boxes stand where the camera is, not where the axes are: the key lights the side that is seen.
    a = math.atan2(eye[0] - c.x, c.y - eye[1]) if eye is not None else 0.0
    at = lambda x, y, z: tuple(c + Vector(((x * math.cos(a) - y * math.sin(a)) * s, (x * math.sin(a) + y * math.cos(a)) * s, z * s)))
    from . import light

    return [light.lamp("AREA", "Strip above", at(0.0, -0.15, 1.05), c, 28 * p, s * 1.5, 5600, s * 0.35),
            light.lamp("AREA", "Edge", at(0.75, 0.85, 0.55), c, 30 * p, s * 0.5, cool, s * 0.9),
            light.lamp("AREA", "Edge left", at(-0.95, 0.65, 0.35), c, 16 * p, s * 0.3, cool, s * 0.8),
            light.lamp("AREA", "Key", at(-0.7, -1.0, 0.45), c, 30 * p, s * 0.55, warm, s * 0.55),
            light.lamp("AREA", "Front fill", at(0.6, -1.3, 0.12), c, 8 * p, s * 1.0, 6200, s * 0.6),
            light.lamp("AREA", "Wall glow", at(0.0, 0.9, -0.12), at(0.1, 2.2, 0.35), 9 * p, s * 1.6, back, s * 0.3)]


__all__ = ["Machine", "turbofan", "piston_engine", "run_piston", "studio_floor", "studio_light", "props", "bpy"]
