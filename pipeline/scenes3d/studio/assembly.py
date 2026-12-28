"""An illustrative inspection line. Dimensions in metres. No third-party geometry."""
from math import pi, cos, sin

from mathutils import Vector

from . import camera, core, geo, light, materials as mt


def build(s, spec):
    cam = spec["camera"]
    product = spec.get("product", "cartons")
    shot = cam.get("shot", "wide")
    steel = mt.metal("steel", rough=0.29, brushed=0.55)
    enamel = mt.paint("#344956", 0.42, metal=0.42)
    ochre = mt.paint("#D67425", 0.38, metal=0.32)
    black = mt.rubber()
    shell = mt.plastic("#252C33", 0.23)
    lens = mt.plastic("#080D12", 0.10)
    if spec.get("look") == "paper":  # card has no gleam that would lift a dark product off a dark line
        shell = mt.plastic("#F2EAD8", 0.5)
    kraft = mt.paint("#B48154", 0.86, edge=0.08, grime=0.1)
    white = mt.emit("#C4E6FF", 1.7)
    amber = mt.emit("#FF7924", 5)
    cyan = mt.emit("#84FCE8", 3)
    box = geo.box
    light.world("#263441", 0.35)
    box("Epoxy", (21, 32, 0.1), (0, 0, -0.1), enamel)
    for x in (-5, 5):
        box("Wall", (0.15, 30, 5), (x, 0, 0), enamel)
        for y in range(-6, 14, 2):
            box("Bay", (0.18, 0.21, 4.6), (x * 0.96, y, 0), steel)
            box("Glazing", (0.04, 1.7, 1.7), (x * 0.98, y + 1, 1.9), white)
            for h in (2.32, 2.75, 3.18):
                box("Mullion", (0.08, 1.8, 0.04), (x * 0.97, y + 1, h), enamel)
    box("Far wall", (10, 0.18, 5), (0, 13.3, 0), enamel)
    box("Ceiling", (10, 32, 0.12), (0, 0, 4.8), black)
    for x in (-3.65, -1.78, -0.72, 0.72, 1.78, 3.65):
        box("Safety stripe", (0.045, 23, 0.002), (x, 1, 0.001), ochre)
        geo.cyl("Duct", 0.09, 25, (x, 12, 4.15), steel, rot=(pi/2, 0, 0))
    for x in (-4.22, 4.22):
        for i in range(-2, 6):
            y = 2.2*i
            for z in (0.08, 0.78, 1.48):
                box("Rack", (1.05, 2.12, 0.06), (x,y,z), ochre)
                for j in range(3):
                    box("Bin", (0.84, 0.58, 0.43), (x,y+(j-1)*0.66,z+0.06), kraft if (i+j)%3 else enamel)
            box("Post", (0.09, 0.09, 2.22), (x*0.9,y+1.04,0), steel)
    for x in (-2.5, 0, 2.5):
        box("Conveyor", (0.66, 24, 0.12), (x, 2, 0.73), black)
        for side in (-1, 1):
            xx = x + side * 0.35
            box("Rail", (0.05, 24, 0.12), (xx, 2, 0.77), steel)
            box("Edge", (0.02, 24, 0.024), (xx, 2, 0.89), ochre)
            for i in range(-3, 7):
                y = i * 2.0 + 0.76
                box("Foot", (0.09, 0.12, 0.75), (xx, y, 0), enamel)
                box("Column", (0.082, 0.13, 1.46), (xx, y, 0.72), enamel)
                box("Sleeve", (0.088, 0.14, 0.08), (xx, y, 1.42), ochre)
                box("Sensor", (0.035, 0.09, 0.04), (xx-side*0.046, y, 1.08), lens)
                box("Status", (0.04, 0.01, 0.014), (xx, y-0.067, 1.17), amber)
                geo.tube("Harness", [(xx, y, 1.46), (xx+side*0.1, y, 1.33), (xx, y, 1.14)], 0.009, black)
                if side == 1:
                    box("Cross head", (0.78, 0.22, 0.11), (x, y, 2.09), steel)
                    box("Strip", (0.56, 0.09, 0.012), (x, y, 2.075), white)
                    box("Diffuser", (1.08, 1.44, 0.06), (x, y, 4.35), white)
                    if -2 <= i <= 3:
                        light.lamp("AREA", "Inspection", (x, y, 2.06), (x, y, 0.85), 32, 0.6, 7200, size_y=0.1)
        for i in range(-7, 17):
            root = core.empty("Carrier")
            parts = [box("Pallet", (0.47, 0.52, 0.027), (0, 0, 0), black)]
            if product == "vacuum":
                for name, radius, z, height, material in [
                    ("Tyre", 0.162, 0.027, 0.045, black), ("Bumper", 0.18, 0.047, 0.051, shell),
                    ("Bead", 0.177, 0.098, 0.005, steel), ("Face", 0.173, 0.103, 0.009, lens),
                    ("Deck", 0.142, 0.112, 0.002, shell), ("Control", 0.033, 0.114, 0.002, steel),
                    ("Button", 0.029, 0.116, 0.003, lens), ("Pilot", 0.005, 0.119, 0.001, cyan),
                ]:
                    parts.append(geo.cyl(name, radius, height, (0, 0, z), material, seg=96, edge=0.001))
                for j in range(5):
                    a = j*pi/12 + pi/3
                    parts.append(geo.cyl("Fastener", 0.002, 0.002, (0.15*cos(a), 0.15*sin(a), 0.112), steel))
                parts.append(box("Receiver", (0.08, 0.025, 0.015), (0,-0.12,0.114), lens))
            else:
                parts.extend([box("Carton", (0.37, 0.41, 0.24), (0, 0, 0.027), kraft),
                              box("Tape", (0.05, 0.412, 0.002), (0, 0, 0.267), ochre)])
            for o in parts:
                o.parent = root
            if x == 0 and i == 0:
                hero = root
            # A single indexed advance ending under the inspection lamp.
            root.location = (x, i*0.78 + 0.76, 0.85)
            if s.frames > 1:
                core.key(root, "location", root.location.y, 1, 1)
                core.key(root, "location", i*0.78, max(2, round(0.84*s.frames)), 1)
    light.lamp("AREA", "Rim", (-1.4, 1.1, 1.75), (0, 0, 1), 55, 1.2, 8500, size_y=0.23)
    light.lamp("AREA", "Work lamp", (1.2, -0.3, 1.64), (0, 0, 1), 74, 0.72, 3000, size_y=0.16)
    light.lamp("AREA", "Skylight", (-2, 4, 4.2), (0, 4, 0), 400, 3.5, 7600)
    wide = shot in ("establishing", "wide")
    detail = shot in ("macro", "close")
    if wide:
        start, end, lens_mm = (1.7, -3, 3.9), (1.26, -2.3, 1.65), 30
    elif detail:
        start, end, lens_mm = (0.49, -0.08, 1.28), (0.36, -0.35, 1.17), 59
    else:
        start, end, lens_mm = (0.8, -0.48, 1.64), (0.6, -0.71, 1.37), 49
    if cam.get("move") == "static":
        start = end
    if cam.get("move") == "pull":
        start, end = end, start
    if cam.get("eye") == "top":
        start, end = (0.23, -0.14, 1.96), (0.01, -0.08, 1.72)
    s.cam = camera.make(lens_mm, 3.6 if wide else 4.5)
    target = Vector((0, 0, 0.965 if product == "vacuum" else 1.07))
    aims = [target + Vector((0, y, 0)) for y in (0.76, 0.64, 0.36, 0.1, 0.0, 0.0)]
    if wide:
        aims = [target + Vector((0, 1.4, 0)), target]
    camera.path(s.cam, [start, end], aims, s.frames, ease="smooth")
    s.subject = lambda: target + Vector((0, hero.location.y, 0))
    s.exposure = -0.38
    s.finish, s.near, s.low_key = "noir", 0.025, True
    s.haze = dict(haze=0.45, haze_color="#7393AA", haze_near=2.6, haze_far=14)
