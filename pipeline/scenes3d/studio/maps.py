"""Maps as objects on a table: countries are cut slabs, a chosen one lifts and lights, routes draw
themselves with a light at the front. Outlines are Natural Earth (public domain), as packed in the
project's own world-atlas and us-atlas files."""
import json
import math
import os

import bmesh
import bpy
from mathutils import Vector

from . import geo, light, nodes
from . import materials as mt
from .core import collection, key, log

ATLAS = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "node_modules"))
FILES = {"world": ("world-atlas", "countries-50m.json", "countries"), "world fine": ("world-atlas", "countries-10m.json", "countries"), "us": ("us-atlas", "states-10m.json", "states")}


def load(which="world"):
    """[(id, name, [polygon = [ring, hole, …] of (lon, lat)])] from a TopoJSON atlas."""
    pack, name, layer = FILES[which]
    with open(os.path.join(ATLAS, pack, name), encoding="utf-8") as fh:
        t = json.load(fh)
    (sx, sy), (tx, ty) = t["transform"]["scale"], t["transform"]["translate"]
    arcs = []
    for a in t["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in a:
            x, y = x + dx, y + dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(ids):
        out = []
        for i in ids:
            pts = arcs[i] if i >= 0 else arcs[~i][::-1]
            out += pts[1:] if out else pts
        return out[:-1] if out and out[0] == out[-1] else out

    feats = []
    for g in t["objects"][layer]["geometries"]:
        if g["type"] == "Polygon":
            polys = [[ring(r) for r in g["arcs"]]]
        elif g["type"] == "MultiPolygon":
            polys = [[ring(r) for r in p] for p in g["arcs"]]
        else:
            continue
        feats.append((str(g.get("id", "")), g["properties"]["name"], polys))
    return feats


class View:
    """An equal-area picture of part of the world (Lambert azimuthal), so sizes compare fairly."""

    def __init__(self, lon, lat, span=40.0, width=4.0):
        self.lon, self.lat = math.radians(lon), math.radians(lat)
        self.k = width / (2 * math.sin(math.radians(span) / 2))
        self.span = span

    def __call__(self, lon, lat):
        a, b = math.radians(lon) - self.lon, math.radians(lat)
        s0, c0 = math.sin(self.lat), math.cos(self.lat)
        cosc = s0 * math.sin(b) + c0 * math.cos(b) * math.cos(a)
        if cosc < -0.6:
            return None
        k = math.sqrt(2 / (1 + cosc)) * self.k
        return (k * math.cos(b) * math.sin(a), k * (c0 * math.sin(b) - s0 * math.cos(b) * math.cos(a)))


def _slab(name, polys, view, h, mat, coll, limit, top=None):
    bm = bmesh.new()
    any_ = False
    for poly in polys:
        rings = []
        for r in poly:
            pts = [view(*p) for p in r]
            if any(p is None for p in pts):
                rings = []
                break
            slim = []
            for p in pts:  # points closer than a hair only make trouble for the bevel
                if not slim or (p[0] - slim[-1][0]) ** 2 + (p[1] - slim[-1][1]) ** 2 > 1.6e-5:
                    slim.append(p)
            if len(slim) > 3:
                rings.append(slim)
        if not rings or all(abs(x) > limit or abs(y) > limit for x, y in rings[0]):
            continue
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(rings[0], rings[0][1:] + rings[0][:1]))) / 2
        if area < 4e-5:
            continue
        edges = []
        for r in rings:
            vs = [bm.verts.new((x, y, h)) for x, y in r]
            edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
        res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
        faces = [f for f in res["geom"] if isinstance(f, bmesh.types.BMFace)]
        for f in faces:
            if f.normal.z < 0:
                f.normal_flip()
        for e in edges:  # the sides
            if e.is_valid:
                a, b = e.verts
                q = bm.faces.new((a, b, bm.verts.new((b.co.x, b.co.y, 0)), bm.verts.new((a.co.x, a.co.y, 0))))
                q.material_index = 1
        any_ = True
    if not any_:
        bm.free()
        return None
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = geo.from_bm(name, bm, mat, coll, angle=30)
    o.data.materials.append(top or mat)
    return o


def table(which="world", centre=(10, 50), span=40.0, width=4.0, lit=(), coll=None, height=0.045, palette="slate"):
    """Builds the map. lit: names of the places that matter; they get their own slabs and light."""
    coll = coll or collection("Map")
    view = View(*centre, span, width)
    land = {"slate": ("#6B7880", "#4A555C"), "paper": ("#D9CFBC", "#B7AB94"), "dark": ("#24282C", "#191C1F")}[palette]
    sea = {"slate": "#1B252D", "paper": "#8FA3AC", "dark": "#0B0D0F"}[palette]
    lm, side = mt.paint(land[0], 0.62, 0.35, "#8D989E", 0.35, 0.12, peel=0.25), mt.paint(land[1], 0.5, 0.2, grime=0.3)
    hm, hs = mt.paint("#C2410C", 0.6, 0.2, "#F0A070", 0.2, 0.0), mt.paint("#8E2E0A", 0.4, 0.1, grime=0.1, dust=0.0)
    limit = width * 1.5
    found, objs = {}, []
    names = {n.lower() for n in lit}
    for _id, name, polys in load(which):
        on = name.lower() in names
        o = _slab(name, polys, view, height, hm if on else lm, coll, limit, hs if on else side)
        if o:
            objs.append(o)
            if on:
                found[name] = o
    missing = names - {n.lower() for n in found}
    if missing:
        log(f"map: not in the atlas: {', '.join(sorted(missing))}")
    geo.box("Sea", (width * 5, width * 5, 0.1), (0, 0, -0.1), mt.paint(sea, 0.28, 0, grime=0.15, dust=0.1, peel=0.4), coll, edge=0)
    # Lines of latitude and longitude, engraved thinly in the sea.
    step = 5 if span < 35 else 10 if span < 80 else 20
    line = mt.paint("#7F8C94", 0.5, 0, grime=0, dust=0)
    for lon in range(-180, 180, step):
        pts = [view(lon, la) for la in range(-80, 81, 2)]
        pts = [(x, y, 0.0004) for p in pts if p for x, y in (p,) if abs(x) < limit and abs(y) < limit]
        if len(pts) > 2:
            geo.tube("Meridian", pts, 0.0011, line, coll, 4, smooth_path=False)
    for la in range(-80, 81, step):
        pts = [view(lo, la) for lo in range(-180, 181, 3)]
        run = []
        for p in pts + [None]:
            if p and abs(p[0]) < limit and abs(p[1]) < limit:
                run.append((*p, 0.0004))
            else:
                if len(run) > 2:
                    geo.tube("Parallel", run, 0.0011, line, coll, 4, smooth_path=False)
                run = []
    log(f"map: {len(objs)} slabs, {len(found)} lit")
    return {"view": view, "lit": found, "coll": coll, "height": height, "slabs": objs, "missing": sorted(missing)}


def lift(m, name, first, frames=24, up=0.09):
    """Raises a lit place out of the map."""
    o = m["lit"].get(name)
    if o:
        key(o, "location", 0.0, first, 2)
        key(o, "location", up, first + frames, 2)
    return o


def pin(m, lon, lat, first=1, coll=None, tall=0.2, color="#FFB468", raised=0.0):
    """A thin brass pin with a small light on it, dropping into place."""
    p = m["view"](lon, lat)
    x, y = p
    z = m["height"] + raised
    br = mt.metal("brass", 0.2)
    parts = [geo.cyl("Pin", 0.0035, tall, (0, 0, 0), br, m["coll"], seg=16), geo.sphere("Bead", 0.017, (0, 0, tall), mt.emit(color, 6), m["coll"], 24), geo.lathe("Foot", [(0, 0.004), (0.012, 0.003), (0.03, 0), (0, 0)], mat=br, coll=m["coll"], seg=32)]
    lamp = light.lamp("POINT", "Pin light", (0, 0, tall + 0.02), None, 0.12, 0.02, 2700, coll=m["coll"])
    from .props import group

    g = group("pin", [*parts, lamp], (x, y, z))
    if first > 1:
        for f, dz in ((first, 0.7), (first + 9, 0.0)):
            key(g, "location", z + dz, f, 2)
        for f, s in ((first - 1, 0.001), (first, 1.0)):
            for i in range(3):
                key(g, "scale", s, f, i, "CONSTANT")
    return Vector((x, y, z))


def route(m, stops, first, last, arch=0.16, color="#FF7A2A", radius=0.0065, dashed=False, over=0.004):
    """A line from place to place, rising in proportion to its length. stops: [(lon, lat), …]."""
    pts = []
    view = m["view"]
    for a, b in zip(stops, stops[1:]):
        p, q = Vector((*view(*a), 0)), Vector((*view(*b), 0))
        n = 48
        h = arch * min(1.6, (q - p).length)
        for i in range(n + 1):
            if pts and i == 0:
                continue
            t = i / n
            pts.append(p.lerp(q, t) + Vector((0, 0, m["height"] + over + h * 4 * t * (1 - t) * 0.6)))
    o = nodes.grow_line("Route", [tuple(p) for p in pts], radius, mt.emit(color, 2.6), first, last, m["coll"])
    head = geo.sphere("Traveller", radius * 2.6, tuple(pts[0]), mt.emit("#FFE0B0", 12), m["coll"], 20)
    lamp = light.lamp("POINT", "Traveller light", tuple(pts[0]), None, 0.16, 0.02, 2700, coll=m["coll"])
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + (b - a).length)
    for f in range(first, last + 1, 2):
        u = (f - first) / max(1, last - first)
        u = _smooth(u) * cum[-1]
        i = next((i for i in range(len(pts) - 1) if cum[i + 1] >= u), len(pts) - 2)
        k = (u - cum[i]) / max(1e-9, cum[i + 1] - cum[i])
        for x in (head, lamp):
            x.location = pts[i].lerp(pts[i + 1], k)
            x.keyframe_insert("location", frame=f)
    return o


def _smooth(t):
    return t * t * (3 - 2 * t)


def label(m, text, lon, lat, size=0.09, z=0.012, color="#EFE8DB", font=None, raised=0.0, turn=0.0):
    x, y = m["view"](lon, lat)
    return geo.text("Label", text, size, 0.006, (x, y, m["height"] + z + raised), (0, 0, math.radians(turn)), mt.paint(color, 0.6, 0, grime=0, dust=0), m["coll"], font=font)


__all__ = [n for n in dir() if not n.startswith("_")] + ["bpy"]
