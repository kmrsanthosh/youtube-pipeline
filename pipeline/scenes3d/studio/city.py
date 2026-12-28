"""Streets and cities. A handful of buildings are modelled with real window recesses, cornices and
roof plant; blocks, pavements, lamps, trees and cars follow planning rules; Geometry Nodes places
hundreds of them. By night, each window decides for itself whether someone is home."""
import math

import bmesh
import bpy

from . import geo, light, models, nodes, plants
from . import materials as mt
from .core import collection, kelvin, log, rng


@mt.cached
def windows(night=0.0, tint="#1C2A33", warm=0.75):
    """Window glass; night: the share of rooms with the lights on."""
    m, n, b = mt.blank("windows")
    a = n.t.nodes.new("ShaderNodeAttribute")
    a.attribute_name = "room"
    info = n.t.nodes.new("ShaderNodeObjectInfo").outputs["Random"]
    pos = n.t.nodes.new("ShaderNodeObjectInfo").outputs["Location"]
    wn = n.n("ShaderNodeTexWhiteNoise", {"noise_dimensions": "4D"}, W=n.math("ADD", n.math("MULTIPLY", a.outputs["Fac"], 97.0), info))
    n.put(wn.inputs["Vector"], pos)
    lit = n.math("LESS_THAN", wn.outputs[0], night)
    tone = n.n("ShaderNodeSeparateColor", Color=wn.outputs[1])
    col = n.mix(n.math("LESS_THAN", tone.outputs[1], warm), "#BFD9FF", n.mix(tone.outputs[2], "#FFB46A", "#FFD9A8"))
    n.put(b.inputs["Base Color"], tint)
    b.inputs["Metallic"].default_value = 0.0
    n.put(b.inputs["Roughness"], n.ramp(tone.outputs[0], 0, 1, 0.03, 0.12))
    b.inputs["Specular IOR Level"].default_value = 0.9
    n.put(b.inputs["Emission Color"], col)
    # Rooms are not light boxes: things stand in them, and lamps hang near the ceiling.
    uv = n.t.nodes.new("ShaderNodeTexCoord").outputs["UV"]
    wide = n.n("ShaderNodeMapping", Vector=uv)
    wide.inputs["Scale"].default_value = (1.5, 0.5, 1)
    tall = n.n("ShaderNodeMapping", Vector=uv)
    tall.inputs["Scale"].default_value = (0.35, 2.6, 1)
    stuff = n.math("MULTIPLY", n.ramp(n.noise(wide.outputs[0], 1.6, 3), 0.42, 0.55, 0.3, 1.0), n.ramp(n.noise(tall.outputs[0], 1.2, 2), 0.38, 0.5, 0.55, 1.0))
    inside = n.math("MULTIPLY", stuff, n.ramp(n.noise(uv, 0.4, 3), 0.3, 0.7, 0.45, 1.0))
    n.put(b.inputs["Emission Strength"], n.math("MULTIPLY", n.math("MULTIPLY", lit, inside), n.ramp(tone.outputs[0], 0, 1, 0.35, 2.6)))
    return m


STYLES = {
    # bay width, storey height, window share (w, h), recess, wall surface, cornice
    "brick": (1.9, 3.3, 0.50, 0.58, 0.16, lambda: mt.photo("red_brick", grime=0.35, sat=0.85), True),
    "stone": (2.2, 3.7, 0.48, 0.62, 0.24, lambda: mt.photo("sandstone_blocks_05", grime=0.4, sat=0.7), True),
    "concrete": (2.6, 3.4, 0.74, 0.52, 0.20, lambda: mt.photo("concrete_wall_008", grime=0.4), False),
    "glass": (1.6, 3.9, 0.93, 0.92, 0.05, lambda: mt.metal("gunmetal", 0.35), False),
    "stucco": (2.4, 3.2, 0.42, 0.55, 0.14, lambda: mt.photo("white_stucco", tint="#CDB79A", tint_amount=0.5, grime=0.35), True),
}


def building(name, w, d, floors, style="brick", night=0.0, shop=True, seed=0, coll=None, roof=True):
    """One building as a single mesh. Windows are cut into the walls, not painted on them."""
    bay, storey, ww, wh, depth, wall, cornice = STYLES[style]
    r = rng(seed, name, style)
    ground = 4.4 if shop else storey
    bm = bmesh.new()
    room = bm.faces.layers.float.new("room")
    glass, trims = [], []

    def side(o, u, length, z0, h, rows, win_w, win_h, mat_glass):
        """One face of the building as a grid of bays, each with a recessed window."""
        n = max(1, round(length / bay))
        for j in range(rows):
            for i in range(n):
                a, b = length * i / n, length * (i + 1) / n
                zb, zt = z0 + h * j, z0 + h * (j + 1)
                mw, mh = (b - a) * (1 - win_w) / 2, h * (1 - win_h) / 2
                sill = zb + mh * 1.15
                quad = lambda x0, x1, y0, y1, k=0.0: [bm.verts.new((o[0] + u[0] * x + u[1] * k, o[1] + u[1] * x - u[0] * k, z)) for x, z in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
                out = quad(a, b, zb, zt)
                inn = quad(a + mw, b - mw, sill, sill + h * win_h)
                back = quad(a + mw, b - mw, sill, sill + h * win_h, -depth)
                for k in range(4):
                    q = (k + 1) % 4
                    bm.faces.new((out[k], out[q], inn[q], inn[k]))
                    bm.faces.new((inn[k], inn[q], back[q], back[k]))
                f = bm.faces.new(back)
                f.material_index = mat_glass
                f[room] = r.random()
                glass.append(f)

    corners = [((-w / 2, -d / 2), (1, 0), w), ((w / 2, -d / 2), (0, 1), d), ((w / 2, d / 2), (-1, 0), w), ((-w / 2, d / 2), (0, -1), d)]
    for o, u, length in corners:
        if shop:
            side(o, u, length, 0, ground, 1, 0.86, 0.72, 2)
        side(o, u, length, ground if shop else 0, storey, floors - (1 if shop else 0), ww, wh, 1)
    top = ground + storey * (floors - 1) if shop else storey * floors
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)

    def slab(x, y, z, sx, sy, sz, mat=3):
        v = bmesh.ops.create_cube(bm, size=1.0)["verts"]
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=v)
        bmesh.ops.translate(bm, vec=(x, y, z + sz / 2), verts=v)
        for f in {f for q in v for f in q.link_faces}:
            f.material_index = mat
            trims.append(f)

    slab(0, 0, top, w, d, 0.06, 4)
    if cornice:
        for k, (o, h) in enumerate(((0.55, 0.28), (0.34, 0.3), (0.16, 0.5))):
            slab(0, 0, top - 0.35 + (2 - k) * 0.02 - k * 0.32, w + 2 * o, d + 2 * o, h)
        slab(0, 0, ground, w + 0.3, d + 0.3, 0.32)
    for x, y, sx, sy in ((0, -d / 2 + 0.12, w, 0.24), (0, d / 2 - 0.12, w, 0.24), (-w / 2 + 0.12, 0, 0.24, d), (w / 2 - 0.12, 0, 0.24, d)):
        slab(x, y, top, sx, sy, 0.9)
    if roof:
        slab(r.uniform(-w / 5, w / 5), r.uniform(-d / 5, d / 5), top, w * 0.28, d * 0.3, 3.0)
        for _ in range(r.randrange(2, 6)):
            slab(r.uniform(-w / 2.6, w / 2.6), r.uniform(-d / 2.6, d / 2.6), top, r.uniform(1, 2.4), r.uniform(1, 2), r.uniform(0.7, 1.5), 5)
        if style in ("brick", "stone") and r.random() < 0.7:  # a wooden water tank on legs
            x, y = r.uniform(-w / 4, w / 4), r.uniform(-d / 4, d / 4)
            for a in (-1, 1):
                for c in (-1, 1):
                    slab(x + a, y + c, top, 0.14, 0.14, 2.4, 5)
            for rad, z, h, r2 in ((1.55, 2.4, 2.7, 1.45), (1.65, 5.1, 1.1, 0.05)):
                v = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=rad, radius2=r2, depth=h)["verts"]
                bmesh.ops.translate(bm, vec=(x, y, top + z + h / 2), verts=v)
                for f in {f for q in v for f in q.link_faces}:
                    f.material_index = 6
    bmesh.ops.recalc_face_normals(bm, faces=trims)
    # The walls were built facing out; check one and flip all if the winding came out inside.
    walls = [f for f in bm.faces if f.material_index in (0, 1, 2)]
    bm.normal_update()
    probe = next(f for f in glass if abs(f.normal.y) > 0.9)
    if probe.normal.y * probe.calc_center_median().y < 0:
        bmesh.ops.reverse_faces(bm, faces=walls)
    o = geo.from_bm(name, bm, None, coll, angle=25)
    trim = mt.photo("concrete_wall_008", bright=1.15, grime=0.3)
    for m in (wall(), windows(night * (0.55 if style == "glass" else 1.0)), windows(min(1.0, night * 1.6), "#20262A", 0.9), trim, mt.photo("asphalt_02", bright=0.8), mt.paint("#7D8283", 0.5, 0.3, grime=0.5), mt.surface("plywood")):
        o.data.materials.append(m)
    o["height"] = top
    return o


def car(name="Car", color="#7A1F1A", coll=None, lights=False, seed=0):
    """A plain saloon of no make, good enough to pass by. Joined into one mesh."""
    body = mt.paint(color, 0.22, 0.05, grime=0.25, dust=0.25, coat=0.8, peel=0.04)
    trim, gl, ch, tyre = mt.plastic("#121316", 0.4, 0.05), mt.plastic("#0C1013", 0.04, 0.0, 0.0), mt.metal("chrome", 0.12), mt.rubber()
    low = [(-2.2, 0.32), (-2.24, 0.62), (-2.12, 0.86), (-1.0, 0.98), (1.15, 0.98), (2.1, 0.93), (2.22, 0.7), (2.18, 0.32)]
    p = [geo.prism("Lower", low, 1.74, (0, 0.87, 0), body, coll, (math.radians(90), 0, 0), edge=0.09)]
    cab = [(-1.05, 0.95), (-0.35, 1.40), (0.95, 1.42), (1.75, 0.95)]
    p.append(geo.prism("Glass", cab, 1.46, (0, 0.73, 0), gl, coll, (math.radians(90), 0, 0), edge=0.07))
    p.append(geo.prism("Roof", [(-0.42, 1.385), (0.98, 1.4), (0.94, 1.455), (-0.3, 1.45)], 1.36, (0, 0.68, 0), body, coll, (math.radians(90), 0, 0), edge=0.03))
    for x in (0.25,):
        for y in (-0.735, 0.735):
            p.append(geo.box("Pillar", (0.07, 0.02, 0.46), (x, y, 0.95), body, coll))
    for x in (-1.38, 1.36):
        for y in (-0.8, 0.8):
            p.append(geo.lathe("Tyre", [(0.2, -0.1), (0.31, -0.1), (0.33, -0.06), (0.33, 0.06), (0.31, 0.1), (0.2, 0.1)], (x, y, 0.33), tyre, coll, (math.radians(90), 0, 0), 32))
            p.append(geo.lathe("Rim", [(0, 0.07), (0.05, 0.075), (0.17, 0.05), (0.205, 0.095), (0.205, -0.09), (0, -0.09)], (x, y, 0.33), ch, coll, (math.radians(90 if y < 0 else -90), 0, 0), 24))
            p.append(geo.cyl("Arch", 0.385, 0.1, (x, y + (0.02 if y > 0 else 0.08), 0.35), trim, coll, (math.radians(90), 0, 0), edge=0.01))
    for x, m in ((-2.19, mt.emit("#FFF2D8", 14 if lights else 0.3)), (2.16, mt.emit("#FF2A18", 6 if lights else 0.2))):
        for y in (-0.62, 0.62):
            p.append(geo.box("Light", (0.06, 0.3, 0.1), (x, y, 0.66), m, coll, edge=0.02))
    p.append(geo.box("Bumper", (0.12, 1.7, 0.14), (-2.2, 0, 0.38), ch, coll, edge=0.03))
    p.append(geo.box("Bumper", (0.12, 1.7, 0.14), (2.18, 0, 0.38), ch, coll, edge=0.03))
    bpy.context.view_layer.update()
    return geo.join(p, name)


def street_lamp(coll=None, on=True):
    pole = mt.paint("#2E3534", 0.45, 0.3)
    p = [geo.lathe("Pole", [(0.13, 0), (0.13, 0.5), (0.075, 0.6), (0.05, 6.2), (0, 6.2)], mat=pole, coll=coll, seg=16), geo.tube("Arm", [(0, 0, 6.1), (0.3, 0, 6.6), (1.4, 0, 6.8)], 0.035, pole, coll), geo.box("Head", (0.7, 0.24, 0.12), (1.65, 0, 6.72), pole, coll, edge=0.03),
         geo.box("Glow", (0.55, 0.18, 0.02), (1.65, 0, 6.7), mt.emit("#FFB468", 30 if on else 0.2), coll, edge=0)]
    bpy.context.view_layer.update()
    return geo.join(p, "Street lamp")


def city(blocks=(9, 9), night=0.35, seed=1, coll=None, tall=1.0, era="modern", block=(62, 44), road=15.0, traffic=True):
    """A gridded city: towers rise toward the middle, streets keep their lamps, trees and cars."""
    coll = coll or collection("City")
    r = rng(seed, "city")
    hidden = collection("City parts")
    bpy.context.view_layer.layer_collection.children["City parts"].exclude = True
    kinds, foot = [], []
    # style, footprint, floors: low buildings first, towers last.
    recipe = [("brick", 14, 18, 5), ("stucco", 15, 18, 4), ("stone", 18, 18, 7), ("brick", 19, 18, 8), ("concrete", 22, 19, 9), ("stone", 21, 20, 13), ("brick", 22, 20, 15), ("concrete", 24, 21, 19)]
    if era == "modern":
        recipe += [("glass", 26, 21, 27), ("glass", 24, 22, 38), ("concrete", 25, 21, 31)]
    else:
        recipe += [("stone", 24, 21, 22), ("brick", 24, 21, 20), ("stone", 23, 20, 29)]
    solo = []
    ready = models.fetch_all(models.known("building", "city")) if era == "modern" else []
    if len(ready) >= 4:  # ready-made buildings; the ones below are for when they cannot be had
        got = sorted((models.stock(k, hidden) for k in ready), key=lambda x: x[1].z)
        for o, d in got:
            if night > 0:
                models.lit_windows(o, night * 0.5, 0.9)
            if d.y > 38 or d.x > 66:  # needs a block to itself
                solo.append((o, d))
                continue
            kinds.append(o)
            foot.append((d.x + 0.4, d.y, d.z))
        block, recipe = (68, 72), []
    for i, (st, w, d, f) in enumerate(recipe):
        kinds.append(building(f"b{i}", w, d, f, st, night, True, seed * 100 + i, hidden))
        foot.append((w, d, kinds[-1]["height"]))
    points, lamps, trees, cars, beacons, alone = [], [], [], [], [], []
    bw, bd = block
    px, py = bw + road, bd + road
    nx, ny = blocks
    X, Y = nx * px, ny * py
    for i in range(nx):
        for j in range(ny):
            cx, cy = (i - (nx - 1) / 2) * px, (j - (ny - 1) / 2) * py
            if (i, j) == (nx // 2 + 1, ny // 2 - 1):  # one block is a square with trees
                trees += [(cx + r.uniform(-bw / 2.4, bw / 2.4), cy + r.uniform(-bd / 2.4, bd / 2.4), 0.2, r.uniform(0, 6), r.uniform(1.0, 1.6), 0) for _ in range(26)]
                continue
            centre = math.hypot(cx / X, cy / Y) * 2
            if solo and centre < 0.75 and r.random() < 0.55:
                k = r.randrange(len(solo))
                d = solo[k][1]
                fit = min(1.0, (bw - 4) / d.x, (bd - 4) / d.y)
                up = min(1.0, fit * 1.35) * r.uniform(0.85, 1.1)
                alone.append((cx, cy, 0.18, r.choice((0, math.pi)), (fit, fit, up), k))
                if d.z * up > 90:
                    beacons.append((cx, cy, d.z * up + 4))
                continue
            for row in (-1, 1):
                x = -bw / 2 + 1.0
                while x < bw / 2 - 12:
                    lvl = max(0.0, 1.15 - centre * 1.35) * tall
                    k = min(len(kinds) - 1, max(0, int(r.gauss(lvl * (len(kinds) - 1), 2.0))))
                    while foot[k][0] > bw / 2 - 0.8 - x and k > 0:
                        k -= 1
                    w, d, h = foot[k]
                    if x + w > bw / 2:
                        break
                    s = r.uniform(0.86, 1.22)
                    depth = min(1.0, (bd / 2 - 1.6) / d)
                    points.append((cx + x + w / 2, cy + row * (bd / 2 - 1.2 - d * depth / 2), 0.18, 0 if row < 0 else math.pi, (1, depth, s), k))
                    if h * s > 90:
                        beacons.append((points[-1][0], points[-1][1], h * s + 4))
                    x += w + (0.0 if r.random() < 0.7 else 2.5)
            for sx in (-1, 1):
                for u in range(-1, 2):
                    lamps.append((cx + u * bw / 3, cy + sx * (bd / 2 + 1.3), 0.15, math.radians(90 * sx), 1.0, 0))
                    if r.random() < 0.6:
                        trees.append((cx + (u + 0.5) * bw / 3, cy + sx * (bd / 2 + 0.6), 0.15, r.uniform(0, 6), r.uniform(0.7, 1.05), 0))
    # Low outskirts, thinning toward the horizon: without them the city stands on a table top.
    for i in range(-nx, 2 * nx):
        for j in range(-ny, 2 * ny):
            if 0 <= i < nx and 0 <= j < ny:
                continue
            cx, cy = (i - (nx - 1) / 2) * px, (j - (ny - 1) / 2) * py
            out = max(abs(cx) / X, abs(cy) / Y) - 0.5  # 0 at the edge of the centre, 1 at the last block
            for row in (-1, 1):
                x = -bw / 2 + 1.0
                while x < bw / 2 - 12:
                    k = min(len(kinds) - 1, r.choice((0, 0, 1, 1, 2, 3) if out > 0.25 else (0, 1, 2, 3, 3, 4)))  # not every building may have arrived
                    w, d, h = foot[k]
                    if x + w > bw / 2:
                        break
                    if r.random() > 0.55 * out:
                        points.append((cx + x + w / 2, cy + row * (bd / 2 - 1.2 - d / 2), 0.0, 0 if row < 0 else math.pi, (1, 1, r.uniform(0.7, 1.1)), k))
                    x += w + r.uniform(0, 6)
    ground = nodes.grid("Road", 14000, 2, coll, mat=mt.photo("asphalt_02", bright=0.85, grime=0.1, wet=0.35 if night > 0.2 else 0))
    ground.location.z = 0.0
    walk = geo.prism("Pavement", [(-bw / 2 - 2.2, -bd / 2 - 2.2), (bw / 2 + 2.2, -bd / 2 - 2.2), (bw / 2 + 2.2, bd / 2 + 2.2), (-bw / 2 - 2.2, bd / 2 + 2.2)], 0.16, (0, 0, 0), mt.photo("concrete_pavement", grime=0.2), hidden, edge=0.03)
    nodes.place_many("Pavements", [walk], [((i - (nx - 1) / 2) * px, (j - (ny - 1) / 2) * py, 0, 0, 1.0, 0) for i in range(nx) for j in range(ny)], coll)
    nodes.place_many("Buildings", kinds, points, coll)
    if alone:
        nodes.place_many("Towers", [o for o, _ in solo], alone, coll)
    dash = geo.box("Dash", (3.0, 0.14, 0.004), (0, 0, 0.004), mt.paint("#D9D3C2", 0.7, 0.7, "#5A5752"), hidden, edge=0)
    marks = [(-X / 2 + u * 7.0, (j - (ny - 2) / 2) * py, 0, 0, 1.0, 0) for j in range(-1, ny) for u in range(int(X / 7))] + [((i - (nx - 2) / 2) * px, -Y / 2 + u * 7.0, 0, math.pi / 2, 1.0, 0) for i in range(-1, nx) for u in range(int(Y / 7))]
    nodes.place_many("Markings", [dash], marks, coll)
    nodes.place_many("Lamps", [street_lamp(hidden, night > 0)], lamps, coll)
    if trees:
        nodes.place_many("Trees", plants.sized([plants.broadleaf(seed * 10 + i, hidden, 2600) for i in range(3)], 7.0), [(*p[:5], r.randrange(3)) for p in trees], coll)
    movers = []
    if traffic:
        cars_ = models.fetch_all(models.known("car"))
        fleet = [models.stock(k, hidden, -90)[0] for k in cars_] if len(cars_) > 1 else [car(f"car{i}", c, hidden, night > 0, i) for i, c in enumerate(("#7A1F1A", "#23303A", "#C9C4B8", "#1A1B1D", "#5B6A70", "#C9A227"))]
        for lane, sign in ((-3.1, 1), (3.1, -1)):
            pts = []
            for j in range(-1, ny):
                y = (j - (ny - 2) / 2) * py + lane
                x = -X / 2
                while x < X / 2:
                    x += r.uniform(9, 46)
                    pts.append((x, y, 0.0, 0 if sign < 0 else math.pi, 1.0, r.randrange(len(fleet))))
            o = nodes.place_many(f"Traffic {sign}", [_copy(c, hidden) for c in fleet], pts, coll)
            movers.append((o, sign))
        for lane, sign in ((-3.1, 1), (3.1, -1)):
            pts = []
            for i in range(-1, nx):
                x = (i - (nx - 2) / 2) * px + lane
                y = -Y / 2
                while y < Y / 2:
                    y += r.uniform(9, 50)
                    pts.append((x, y, 0.0, -math.pi / 2 * sign * -1, 1.0, r.randrange(len(fleet))))
            o = nodes.place_many(f"Cross traffic {sign}", [_copy(c, hidden) for c in fleet], pts, coll)
            movers.append((o, -sign * 10))
    if night > 0:
        for b in beacons:
            geo.sphere("Beacon", 0.7, b, mt.emit("#FF2A18", 40), coll, 12)
    log(f"city: {len(points)} buildings of {len(kinds)} kinds, {len(lamps)} lamps, {len(trees)} trees")
    return {"coll": coll, "size": (X, Y), "movers": movers, "pitch": (px, py), "tallest": max([p[4][2] * foot[p[5]][2] for p in points] + [p[4][2] * solo[p[5]][1].z for p in alone])}


def _copy(o, coll):
    c = o.copy()
    coll.objects.link(c)
    return c


def drive(c, frames, fps=30, speed=9.0):
    """Moves the traffic along its streets at an even speed."""
    for o, way in c["movers"]:
        axis = 0 if abs(way) == 1 else 1
        s = 1 if way > 0 else -1
        for f in (1, frames):
            o.location[axis] = s * speed * (f - 1) / fps
            o.keyframe_insert("location", index=axis, frame=f)
        from .core import fcurves

        for fc in fcurves(o):
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"


def street(s, period="modern", night=0.4):
    """A street for people to walk in: two rows of fronts, wet road, pools of lamplight."""
    hidden = collection("Street parts")
    bpy.context.view_layer.layer_collection.children["Street parts"].exclude = True
    r = s.rng
    s.size = (22, 90, 30)
    styles = [("brick", 13, 5), ("stone", 15, 6), ("stucco", 11, 4), ("brick", 16, 7), ("concrete", 17, 6)] if period in ("modern", "1980s") else [("brick", 13, 5), ("stone", 15, 6), ("stucco", 11, 4), ("brick", 16, 6), ("stone", 14, 5)]
    fronts = [building(f"f{i}", w, 12, f, st, night, True, s.seed * 10 + i, hidden) for i, (st, w, f) in enumerate(styles)]
    for side in (-1, 1):
        y, pts = -34, []
        while y < 62:
            k = r.randrange(len(fronts))
            w = styles[k][1]
            pts.append((side * (7.6 + 6), y + w / 2, 0.15, math.radians(90 * side), 1.0, k))
            y += w
        nodes.place_many(f"Fronts {side}", [_copy(f, hidden) for f in fronts], pts, s.coll)
        geo.box("Pavement", (3.4, 110, 0.15), (side * 6.0, 14, 0), mt.photo("concrete_pavement", grime=0.35, wet=0.35 if night else 0), s.coll, edge=0.02)
        lamp = [(side * 4.75, yy, 0.15, math.radians(180 if side > 0 else 0), 0.8, 0) for yy in range(-22, 60, 16)]
        nodes.place_many(f"Lamps {side}", [street_lamp(hidden, night > 0)], lamp, s.coll)
        if night:
            for x, yy, *_ in lamp:
                light.lamp("SPOT", "Practical", (x - side * 1.3, yy, 5.45), (x - side * 1.6, yy, 0), 900, 0.12, 2300, spot=128, blend=0.6, coll=s.coll)
    end = _copy(fronts[1], hidden)
    nodes.place_many("End", [end], [(-8 + 15 * i, 66, 0.15, 0, 1.3, 0) for i in range(3)], s.coll)
    geo.box("Road", (8.6, 120, 0.1), (0, 14, -0.1), mt.surface("wet asphalt") if night else mt.surface("asphalt"), s.coll, edge=0)
    dash = geo.box("Dash", (0.12, 2.6, 0.003), (0, -28, 0.0), mt.paint("#D9D3C2", 0.7, 0.7, "#5A5752"), s.coll, edge=0)
    geo.array(dash, 14, (0, 6.5, 0))
    for i, (x, yy, c) in enumerate(((-3.2, -4.5, "#23303A"), (3.25, 6.5, "#7A1F1A"), (-3.2, 13.0, "#C9C4B8"), (3.25, 24.0, "#1A1B1D"))):
        v = car(f"Parked {i}", c, s.coll, False, i)
        v.location, v.rotation_euler.z = (x, yy, 0), math.radians(90 + r.uniform(-1.5, 1.5))
    s.model("fire_hydrant", (4.75, -2.6, 0.15), 200, part=0)
    s.model("metal_trash_can", (-4.9, 1.4, 0.15), 0)
    s.model("water_manhole_cover", (0.9, -5.5, -0.036), 20, part=0)
    s.practicals_at = []
    s.mark("pavement", (5.6, -5.0, 0.15), -12, "stand relaxed")
    s.mark("road", (-0.4, -4.2, 0), 0, "stand")
    s.mark("walk from", (-0.6, 6, 0), 0, "stand")
    s.mark("walk to", (-0.4, -9.5, 0), 0, "stand")
    s.mark("under lamp", (-5.3, -6.0, 0.15), 40, "phone")
    s.subject = (-0.4, -4.2, 1.2)
    s.cam("wide", (1.7, -14.5, 1.5), (-0.5, 3, 2.7), 28, 4, (-0.7, 1.3, 0))
    s.cam("low", (0.9, -11.0, 0.35), (-0.5, 0, 2.0), 24, 4, (-0.4, 0.8, 0.02))
    s.cam("medium", (0.9, -8.6, 1.55), (-0.45, -4.0, 1.3), 50, 2.2, (-0.3, 0.35, 0))


MOON = kelvin(9000)
