"""Numbers as things on a desk. Money is counted in copper halfpennies, everything else in cut
blocks. Heights are true to the values: nothing is squeezed, cropped or drawn from another base."""
import math

import bpy
from mathutils import Vector

from . import assets, geo, light, nodes, props
from . import materials as mt
from .core import collection, key, rng

GROW = 26  # frames a column takes to rise
SPACING = 0.112


def coin(coll, bright=False):
    """An old bronze coin of our own: rim, beading and a plain cartwheel. No country, no portrait."""
    r = 0.0235
    m = mt.metal("copper" if bright else "brass", 0.27 if bright else 0.40, grime=0.2 if bright else 0.9)
    b = geo.lathe("Coin", geo.curve([(0, 0), (0, 0), (r, 0), (r, 0), (r, 0.0034), (r, 0.0034), (r * 0.93, 0.0034), (r * 0.93, 0.0034), (r * 0.91, 0.0028), (r * 0.91, 0.0028), (0, 0.0028)], 1), mat=m, coll=coll, seg=72)
    parts = [b]
    for i in range(48):
        a = 2 * math.pi * i / 48
        parts.append(geo.sphere("Bead", 0.0003, (0.875 * r * math.cos(a), 0.875 * r * math.sin(a), 0.00285), m, coll, 8))
    for i in range(6):
        a = math.pi * i / 6
        parts.append(geo.box("Spoke", (1.3 * r, 0.0009, 0.0004), (0, 0, 0.0027), m, coll, (0, 0, a), edge=0))
    parts.append(geo.lathe("Hub", [(0, 0.0036), (0.0022, 0.0034), (0.0034, 0.0027), (0, 0.0027)], mat=m, coll=coll, seg=24))
    return geo.join(parts, "Coin")


def desk(coll, seed=0):
    """A dark desk at night with one lamp just out of the picture, and things far out of focus."""
    top = geo.box("Desk", (3.6, 2.4, 0.05), (0, 0.35, -0.05), mt.photo("rosewood_veneer1", rough=1.35, edge=0.3, sat=0.4, tint="#6E4A30", tint_amount=0.5, bright=0.30, dust=0.05), coll)
    r = rng(seed, "desk")
    props.books((-0.62, 0.62, 0), 0.34, coll, seed, r.uniform(-8, 8))
    props.papers((0.58, 0.50, 0), 5, 0.05, coll, seed, 24)
    props.mug((0.74, 0.30, 0), coll)
    props.bankers_lamp((-0.30, 0.66, 0), 12, coll, on=5)
    light.world("#0B0D11", 0.5)
    return top


def build(template, bars, starts, frames, seed=0, aspect=16 / 9):
    """bars: [{label, value, highlight}]. Returns (camera path, feet) — the feet carry the labels."""
    coll = collection("Data")
    desk(coll, seed)
    hidden = collection("Data parts")
    bpy.context.view_layer.layer_collection.children["Data parts"].exclude = True
    n = len(bars)
    top = max((abs(b["value"]) for b in bars), default=1) or 1
    H = 0.150
    gap = min(SPACING, 0.50 / max(1, n - 1)) if n > 1 else SPACING
    r = rng(seed, "data")
    feet = []
    for i, b in enumerate(bars):
        x = (i - (n - 1) / 2) * gap
        h = H * abs(b["value"]) / top
        f0 = max(1, int(starts[i]) if i < len(starts) else 1)
        feet.append(Vector((x, -0.026, 0)))
        if template == "coins":
            c = coin(hidden, b.get("highlight", False))
            thick = 0.0034
            count = max(1, round(h / thick)) if h > 0 else 0
            for k in range(count):
                o = c.copy()
                coll.objects.link(o)
                o.location = (x + r.gauss(0, 0.00032), r.gauss(0, 0.00032), k * thick)
                o.rotation_euler = (0, 0, r.uniform(0, 6.28))
                t = f0 + GROW * (k / max(1, count - 1)) ** 0.8 if count > 1 else f0
                z = k * thick
                for f, dz in ((t - 5, 0.05), (t, 0.0)):
                    key(o, "location", z + dz, f, 2, "QUAD")
                for f, hide in ((1, True), (max(2, t - 5), False)):
                    o.hide_render = hide
                    o.keyframe_insert("hide_render", frame=f)
        else:
            m = mt.paint("#C2410C", 0.38, 0.3, "#F0A070", 0.15, 0.03, coat=0.2) if b.get("highlight") else mt.paint("#6F8AA0", 0.42, 0.35, "#C9D2D8", 0.15, 0.0)
            o = geo.box("Block", (0.05, 0.05, max(h, 0.0004)), (x, 0, 0), m, coll, (0, 0, math.radians(r.uniform(-2, 2))), edge=0.0012)
            for f, s in ((f0, 0.002), (f0 + GROW, 1.0)):
                key(o, "scale", s, f, 2, "CUBIC")
            for f, hide in ((1, True), (max(2, f0), False)):
                o.hide_render = hide
                o.keyframe_insert("hide_render", frame=f)
    wide = max(0.30, gap * (n - 1) + 0.16)
    lens = 50
    d = max(wide / 0.86, (H + 0.05) * aspect / 0.84) * lens / 36
    aim = Vector((0, 0, H * 0.22))
    pts = []
    for a in (-13, 5):
        a = math.radians(a)
        k = 1.05 if a < 0 else 0.96
        pts.append(aim + Vector((math.sin(a) * d * k, -math.cos(a) * d * k, 0.30 * d)))
    c = Vector((0, 0, H * 0.4))
    light.lamp("AREA", "Key", (-0.62, -0.30, 0.55), c, 9, 0.22, 4700, coll=coll)
    light.lamp("AREA", "Edge", (0.75, 0.30, 0.36), c, 5, 0.2, 6800, 0.4, coll=coll)
    light.lamp("AREA", "Fill", (0.4, -0.9, 0.5), c, 3.2, 0.8, 5600, coll=coll)
    return {"points": pts, "aim": aim, "lens": lens, "fstop": 5.6, "feet": feet, "focus": Vector((0, -0.01, H * 0.3)), "scale": top}


__all__ = ["build", "coin", "desk", "assets", "nodes"]
