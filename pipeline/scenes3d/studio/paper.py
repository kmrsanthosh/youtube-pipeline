"""Paper. Takes a finished scene (place, things, people, camera) and turns all of it into a model made of
coloured card: every surface becomes one of the cards of cards.py, downloaded models and people are folded from
few flat faces, land and sea are cut and creased, and the lamps are replaced by those of a photographer's table.

It is one step after everything else is built, so whatever the engine can stage, it can also stage in paper;
nothing in stage.py, sets.py or models.py has to know about it. `turn(s, spec)` is the way in."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from . import cards, core, dress, light, pattern
from . import materials as mt
from .cards import BRICK, CORE, CREAM, INK, OCHRE, SHEET, TONES
from .core import collection, lin, log, new_object

# mood -> key, fill and air colour, how strong each is, the sky one sees
LIGHT = {
    "day": ("#FFFAF2", "#F2F2EE", "#D2CFC8", 5.0, 1.4, 0.50, "#BFD0CC"),
    "late sun": ("#FFEFD8", "#E8E8EE", "#DCD2C4", 5.4, 1.0, 0.40, "#E9C48C"),
    "lamp light": ("#FFF1E0", "#E2E4EA", "#BFB8AE", 4.6, 0.9, 0.32, "#27415A"),
    "cold": ("#EEF4F8", "#DCE8F2", "#A9BCC8", 4.4, 1.2, 0.42, "#7F9CAD"),
    "teal and amber": ("#FFF3E4", "#D8E8E6", "#B0BBB6", 4.6, 1.0, 0.36, "#1B4A55"),
    "red": ("#FFEADC", "#F0CEC2", "#BC988C", 4.6, 0.9, 0.34, "#5C2224"),
    "red and blue": ("#FFEBDD", "#C4D2EE", "#A3A9BC", 4.6, 1.1, 0.34, "#27415A"),
}
LAND = {  # low, slope, high
    "desert": ("#CDA673", "#BE7F55", "#DB9A82"), "hills": ("#8E9C7C", "#5F7355", "#C9B27C"),
    "mountains": ("#7F9070", "#6C7B80", SHEET), "lake": ("#7F9070", "#6C7B80", SHEET),
}


def flat(me):
    for name in ("custom_normal", "sharp_face", "sharp_edge"):
        a = me.attributes.get(name)
        if a:
            me.attributes.remove(a)
    me.polygons.foreach_set("use_smooth", [False] * len(me.polygons))
    me.update()
    return me


# ---- the card itself -----------------------------------------------------------------------------
_cards = {}


def card(color, grain=1.0, edge=0.004, core_=CORE, crease=0.10, wear=0.75, lit=0.0, printed=None, uv=None, rough=1.0):
    """Matte card. edge: how far, in metres, the pale core shows at a fold or a cut. lit: how much of its own
    colour it gives off, for sheets no lamp reaches. printed: an image of a few card colours, laid on by its UVs.
    rough: how much of the pulp one sees: little on a face, more on a wall, which is seen from further off."""
    grain, edge = float(f"{grain:.2g}"), float(f"{edge:.2g}")
    key = (color, grain, edge, core_, crease, wear, lit, printed and printed.name, uv, rough)
    if key in _cards:
        return _cards[key]
    m = bpy.data.materials.new(f"card {color}")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()

    def N(kind, **k):
        x = n.new(kind)
        for a, v in k.items():
            setattr(x, a, v)
        return x

    def ranged(x, *v):
        r = N("ShaderNodeMapRange")
        for name, y in zip(("From Min", "From Max", "To Min", "To Max"), v):
            r.inputs[name].default_value = y
        l.new(x, r.inputs["Value"])
        return r.outputs[0]

    def mixed(f, a, b):
        x = N("ShaderNodeMix", data_type="RGBA")
        p, q = [i for i in x.inputs if i.type == "RGBA"]
        l.new(f, x.inputs[0])
        l.new(a, p)
        q.default_value = lin(b)
        return next(o for o in x.outputs if o.type == "RGBA")

    out, b, geo = N("ShaderNodeOutputMaterial"), N("ShaderNodeBsdfPrincipled"), N("ShaderNodeNewGeometry")
    b.inputs["Roughness"].default_value = 0.93
    b.inputs["Specular IOR Level"].default_value = 0.18
    l.new(b.outputs[0], out.inputs[0])
    where = geo.outputs["Position"]
    fibre, cloud = N("ShaderNodeTexNoise"), N("ShaderNodeTexNoise")
    fibre.inputs["Scale"].default_value, fibre.inputs["Detail"].default_value, fibre.inputs["Roughness"].default_value = 95 * grain, 6, 0.85
    cloud.inputs["Scale"].default_value, cloud.inputs["Detail"].default_value = 5.5 * grain, 4
    crinkle = N("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    crinkle.inputs["Scale"].default_value = 3.2 * grain
    for t in (fibre, cloud, crinkle):
        l.new(where, t.inputs["Vector"])
    # The colour is a little uneven, as dyed card is: more contrast in the fibres than in the clouds.
    add, half, tint = N("ShaderNodeMath", operation="ADD"), N("ShaderNodeMath", operation="MULTIPLY"), N("ShaderNodeHueSaturation")
    l.new(ranged(fibre.outputs[0], 0.38, 0.62, 0.14, 0.86), add.inputs[0])
    l.new(ranged(cloud.outputs[0], 0, 1, 0.25, 0.75), add.inputs[1])
    l.new(add.outputs[0], half.inputs[0])
    half.inputs[1].default_value = 0.5
    l.new(ranged(half.outputs[0], 0.34, 0.66, 1 - 0.17 * rough, 1 + 0.15 * rough), tint.inputs["Value"])
    if color == INK and not printed and rough == 1.0:
        color = "#3A322C"
    tint.inputs["Saturation"].default_value = 0.93  # light thrown from paper to paper brings the rest back
    if printed:
        im = N("ShaderNodeTexImage", image=printed)
        if uv and uv[0]:
            l.new(N("ShaderNodeUVMap", uv_map=uv[0]).outputs[0], im.inputs[0])
        if uv and uv[1]:
            src = im.inputs[0].links[0].from_socket if im.inputs[0].links else N("ShaderNodeTexCoord").outputs["UV"]
            mp = N("ShaderNodeMapping")
            for k, v in zip(("Location", "Rotation", "Scale"), uv[1]):
                mp.inputs[k].default_value = v
            l.new(src, mp.inputs[0])
            l.new(mp.outputs[0], im.inputs[0])
        l.new(im.outputs[0], tint.inputs["Color"])
    else:
        tint.inputs["Color"].default_value = lin(color)
    # Loose fibres lie in the pulp, a few lighter and a few darker than the card.
    long, laid = N("ShaderNodeTexNoise"), N("ShaderNodeMapping")
    laid.inputs["Rotation"].default_value, laid.inputs["Scale"].default_value = (0.5, 0.4, 0.7), (1, 7, 2.5)
    long.inputs["Scale"].default_value, long.inputs["Detail"].default_value = 48 * grain, 2
    l.new(where, laid.inputs["Vector"])
    l.new(laid.outputs[0], long.inputs["Vector"])
    shade = tint.outputs[0]
    for low, high, to, much in ((0.68, 0.78, core_, 0.07), (0.32, 0.22, "#3A2A1E", 0.10)):
        shade = mixed(ranged(long.outputs[0], low, high, 0, much * rough), shade, to)
    if wear:  # where a rounded normal leaves the flat one there is an edge, and the pale core shows
        bevel, dot = N("ShaderNodeBevel", samples=6), N("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        bevel.inputs["Radius"].default_value = edge
        l.new(bevel.outputs[0], dot.inputs[0])
        l.new(geo.outputs["True Normal"], dot.inputs[1])
        # Cut and folded by hand: along an edge the core shows here more, there hardly at all.
        hand, worn_ = N("ShaderNodeTexNoise"), N("ShaderNodeMath", operation="MULTIPLY")
        hand.inputs["Scale"].default_value, hand.inputs["Detail"].default_value = 14 * grain, 3
        l.new(where, hand.inputs["Vector"])
        l.new(ranged(dot.outputs["Value"], 0.995, 0.93, 0, wear), worn_.inputs[0])
        l.new(ranged(hand.outputs[0], 0.40, 0.62, 0.22, 1.0), worn_.inputs[1])
        shade = mixed(worn_.outputs[0], shade, core_)
    l.new(shade, b.inputs["Base Color"])
    if lit:
        l.new(shade, b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = lit
    fine, coarse = N("ShaderNodeBump"), N("ShaderNodeBump")
    if rough > 1:  # a large sheet never lies quite flat: light runs over it in soft waves
        wave, bow = N("ShaderNodeTexNoise"), N("ShaderNodeBump")
        wave.inputs["Scale"].default_value, wave.inputs["Detail"].default_value = 0.9 * grain, 1
        l.new(where, wave.inputs["Vector"])
        bow.inputs["Strength"].default_value, bow.inputs["Distance"].default_value = 0.5, 0.10 / grain
        l.new(wave.outputs[0], bow.inputs["Height"])
        l.new(bow.outputs[0], coarse.inputs["Normal"])
    fine.inputs["Strength"].default_value, fine.inputs["Distance"].default_value = 0.6, 0.0040 / grain
    coarse.inputs["Strength"].default_value, coarse.inputs["Distance"].default_value = crease * 0.4, 0.012 / grain
    l.new(ranged(crinkle.outputs["Distance"], 0, 0.05, 0, 1), coarse.inputs["Height"])
    l.new(fibre.outputs[0], fine.inputs["Height"])
    l.new(coarse.outputs[0], fine.inputs["Normal"])
    l.new(fine.outputs[0], b.inputs["Normal"])
    m["card"] = color
    if printed:
        m["printed"] = True
    _cards[key] = m
    return m


def glow(color, power, name="glow"):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    n.clear()
    e, o = n.new("ShaderNodeEmission"), n.new("ShaderNodeOutputMaterial")
    e.inputs[0].default_value, e.inputs[1].default_value = lin(color), power
    m.node_tree.links.new(e.outputs[0], o.inputs[0])
    return m


# ---- what colour a surface has -------------------------------------------------------------------
_pixels = {}


def pixels(im, most=1024):
    """An image as (h, w, 4) values as seen on a screen, thinned out; None when it can't be read."""
    if im.name not in _pixels:
        w, h = im.size
        if not w or not h:
            _pixels[im.name] = None
        else:
            a = np.empty(w * h * im.channels, np.float32)
            im.pixels.foreach_get(a)
            a = a.reshape(h, w, im.channels)
            k = max(1, max(w, h) // most)
            a = a[::k, ::k]
            if im.channels < 3:
                a = np.concatenate([a[..., :1]] * 3 + ([a[..., 1:]] if im.channels == 2 else []), -1)
            if a.shape[2] == 3:
                a = np.concatenate([a, np.ones((*a.shape[:2], 1), np.float32)], -1)
            if im.is_float:
                a[..., :3] = cards.to_screen(a[..., :3])
            _pixels[im.name] = a
    return _pixels[im.name]


def _of_image(im):
    a = pixels(im)
    if a is None:
        return np.full(3, 0.5)
    a = a[::4, ::4].reshape(-1, 4)
    k = a[:, 3:] + 1e-4
    c = a[:, :3] if im.colorspace_settings.name != "sRGB" else cards.to_linear(a[:, :3])
    return (c * k).sum(0) / k.sum()


MATHS = {
    "ADD": lambda a, b, c: a + b, "SUBTRACT": lambda a, b, c: a - b, "MULTIPLY": lambda a, b, c: a * b, "DIVIDE": lambda a, b, c: a / np.where(np.abs(b) < 1e-6, 1e-6, b),
    "MULTIPLY_ADD": lambda a, b, c: a * b + c, "MINIMUM": lambda a, b, c: np.minimum(a, b), "MAXIMUM": lambda a, b, c: np.maximum(a, b), "ABSOLUTE": lambda a, b, c: np.abs(a),
    "GREATER_THAN": lambda a, b, c: (a > b) * 1.0, "LESS_THAN": lambda a, b, c: (a < b) * 1.0, "POWER": lambda a, b, c: np.maximum(a, 0) ** b, "SQRT": lambda a, b, c: np.sqrt(np.maximum(a, 0)),
}


def average(sock, image=None, attr=None, deep=0):
    """About the colour (linear) that arrives at a socket, with noises at their middle, nothing worn and nothing dirty.
    image: a colour to use for every picture (the mean of a part of it); attr(name): the value of an attribute."""
    if not sock.links or deep > 30:
        v = getattr(sock, "default_value", 0.5)
        return np.array(v[:3], float) if hasattr(v, "__len__") else np.full(3, float(v))
    ln = sock.links[0]
    n, out = ln.from_node, ln.from_socket
    go = lambda s: average(s, image, attr, deep + 1)
    on = [i for i in n.inputs if i.enabled]
    t = n.type
    if t == "REROUTE":
        return go(n.inputs[0])
    if t == "TEX_IMAGE":
        if out.name == "Alpha" or n.image is None:
            return np.ones(3)
        return image if image is not None and n.image.colorspace_settings.name == "sRGB" else _of_image(n.image)
    if t in ("RGB", "VALUE"):
        v = out.default_value
        return np.array(v[:3], float) if hasattr(v, "__len__") else np.full(3, float(v))
    if t in ("MIX", "MIX_RGB"):
        f, a, b = (go(i) for i in on[:3])
        f = np.clip(f, 0, 1)
        how = n.blend_type
        r = {"MULTIPLY": a * b, "ADD": a + b, "SCREEN": 1 - (1 - a) * (1 - b), "LIGHTEN": np.maximum(a, b), "DARKEN": np.minimum(a, b), "SUBTRACT": a - b, "DIVIDE": a / np.maximum(b, 1e-4), "OVERLAY": np.where(a < 0.5, 2 * a * b, 1 - 2 * (1 - a) * (1 - b))}.get(how, b)
        return np.clip(a * (1 - f) + r * f, 0, None)
    if t == "HUE_SAT":
        c, y = go(n.inputs["Color"]), None
        y = float(c @ np.array((0.2126, 0.7152, 0.0722)))
        return np.clip((y + (c - y) * go(n.inputs["Saturation"])) * go(n.inputs["Value"]), 0, None)
    if t == "MATH":
        a, b, c = (go(n.inputs[i]) for i in range(3))
        r = MATHS.get(n.operation, lambda a, b, c: a)(a, b, c)
        return np.clip(r, 0, 1) if n.use_clamp else r
    if t == "MAP_RANGE":
        v, a, b, c, d = (go(n.inputs[k]) for k in ("Value", "From Min", "From Max", "To Min", "To Max"))
        k = (v - a) / np.where(np.abs(b - a) < 1e-6, 1e-6, b - a)
        return c + (d - c) * (np.clip(k, 0, 1) if n.clamp else k)
    if t == "RGBTOBW":
        return np.full(3, float(go(n.inputs[0]) @ np.array((0.2126, 0.7152, 0.0722))))
    if t in ("COMBINE_COLOR", "COMBXYZ"):
        return np.array([go(n.inputs[i])[0] for i in range(3)])
    if t in ("SEPARATE_COLOR", "SEPXYZ"):
        return np.full(3, go(n.inputs[0])[list(n.outputs).index(out)])
    if t == "GAMMA":
        return np.maximum(go(n.inputs[0]), 0) ** go(n.inputs[1])
    if t == "VALTORGB":
        return np.array(n.color_ramp.evaluate(float(go(n.inputs[0])[0]))[:3])
    if t in ("ATTRIBUTE", "VERTEX_COLOR"):
        v = attr(n.attribute_name if t == "ATTRIBUTE" else n.layer_name) if attr else None
        return np.zeros(3) if v is None and t == "ATTRIBUTE" else np.full(3, 0.8) if v is None else v
    return {"AMBIENT_OCCLUSION": np.ones(3), "VECT_MATH": np.ones(3), "CAMERA": np.ones(3), "LIGHT_PATH": np.zeros(3), "FRESNEL": np.full(3, 0.05), "NEW_GEOMETRY": np.zeros(3)}.get(t, np.full(3, 0.5))


def _shader(m):
    ns = m.node_tree.nodes if m and m.node_tree else ()
    return next((n for n in ns if n.type == "BSDF_PRINCIPLED"), None) or next((n for n in ns if n.type in ("BSDF_DIFFUSE", "EMISSION")), None)


def _picture(sock, deep=0):
    """The image node a base colour comes from, if it is a picture and nothing else but a tint."""
    if not sock.links or deep > 12:
        return None
    n = sock.links[0].from_node
    if n.type == "TEX_IMAGE":
        return n if n.image and sock.links[0].from_socket.name != "Alpha" else None
    if n.type in ("MIX", "MIX_RGB", "HUE_SAT", "GAMMA", "REROUTE", "BRIGHTCONTRAST"):
        for i in n.inputs:
            if i.enabled and i.type == "RGBA":
                got = _picture(i, deep + 1)
                if got:
                    return got
    return None


def _mapping(node):
    """(the UV map a picture is laid on by, how it is shifted and scaled)"""
    name, place = "", None
    s = node.inputs[0]
    while s.links:
        n = s.links[0].from_node
        if n.type == "UVMAP":
            name = n.uv_map
        if n.type == "MAPPING":
            place = tuple(tuple(n.inputs[k].default_value) for k in ("Location", "Rotation", "Scale"))
        if not n.inputs:
            break
        s = n.inputs[0]
    return name, place


def _blur(a, r):
    if r < 1:
        return a
    for ax in (0, 1):
        p = np.concatenate([a.take(range(-r, 0), ax), a, a.take(range(0, r + 1), ax)], ax)
        c = np.cumsum(p, ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((c.take(range(2 * r, 2 * r + n), ax) - np.concatenate([np.zeros_like(c.take([0], ax)), c.take(range(0, n - 1), ax)], ax)) / (2 * r + 1)).astype(np.float32)
    return a


def few_colours(found, among=cards.CARDS):
    """Card for each of the colours of a thing. Two that fall on one card but looked different stay different."""
    out = []
    for c in found:
        h = cards.nearest(c, among)
        while any(h == q for q, _ in out) and len(out) < 12:
            twin = next(k for q, k in out if q == h)
            h = cards.shade(h, 0.80 if cards.lab(c)[0] < cards.lab(twin)[0] else 1.18)
            if h in ("#FFFFFF", "#000000"):
                break
        out.append((h, c))
    return [h for h, _ in out]


_prints = {}


def printed(node, factor, uvs, among=cards.CARDS):
    """A picture redrawn in the few cards it comes closest to, as if each colour were cut out and glued on.
    uvs: where the thing uses it, so that the empty parts of the sheet don't count. Returns (image, main card)."""
    im = node.image
    key = (im.name, tuple(np.round(factor, 2)), len(among))
    if key in _prints:
        return _prints[key]
    a = pixels(im, 2048)
    if a is None:
        return None
    h, w = a.shape[:2]
    c = np.clip(cards.to_screen(cards.to_linear(_blur(a[..., :3], max(1, max(h, w) // 420))) * factor), 0, 1)
    q = uvs % 1.0
    used = c[np.minimum((q[:, 1] * h).astype(int), h - 1), np.minimum((q[:, 0] * w).astype(int), w - 1)]
    found = cards.clusters(used, 5) if among is cards.CARDS else cards.clusters(used, 3, 24.0)  # what only stands about in a room is cut more simply
    names = few_colours(found, among)
    g = (np.stack(np.meshgrid(*[np.arange(32)] * 3, indexing="ij"), -1).reshape(-1, 3) + 0.5) / 32
    near = np.argmin(((cards.lab(g)[:, None] - cards.lab(found)[None]) ** 2).sum(2), 1)
    k = np.minimum((c * 32).astype(int), 31)
    flat_ = np.array([cards.rgb("#3A322C" if x == INK else x) for x in names], np.float32)[near[k[..., 0] * 1024 + k[..., 1] * 32 + k[..., 2]]]
    new = bpy.data.images.new(f"cards {im.name}"[:60], w, h)
    new.pixels.foreach_set(np.concatenate([flat_, np.ones((h, w, 1), np.float32)], -1).ravel())
    new.pack()
    _prints[key] = (new, names[0]) if len(names) > 1 else (None, names[0])
    return _prints[key]


# ---- cutting and folding -------------------------------------------------------------------------
def on_bench(o):
    """The mesh of an object with its modifiers done, worked out in an empty scene of its own: in the real one every
    fold would have Blender look through a thousand other objects again. The object is used up."""
    b = bpy.data.scenes.get("Bench") or bpy.data.scenes.new("Bench")
    b.collection.objects.link(o)
    with bpy.context.temp_override(scene=b, view_layer=b.view_layers[0]):
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    bpy.data.objects.remove(o)
    return me


def islands(n, faces):
    """The loose pieces of a mesh, as lists of face numbers, the largest first."""
    up = list(range(n))

    def find(a):
        while up[a] != a:
            up[a] = up[up[a]]
            a = up[a]
        return a

    for f in faces:
        r = find(f[0])
        for v in f[1:]:
            up[find(v)] = r
    g = {}
    for i, f in enumerate(faces):
        g.setdefault(find(f[0]), []).append(i)
    return sorted(g.values(), key=len, reverse=True)


def few(me, budget, planar=0.0, weld=0.0):
    """The same mesh with at most about `budget` triangles, flat ones laid together, sharply folded. Keeps UVs and materials."""
    bm = bmesh.new()
    bm.from_mesh(me)
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    count = sum(len(f.verts) - 2 for f in bm.faces)
    over = count > budget
    if over:
        bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if over:  # no loose part may vanish: a screw is one more reason to believe the machine
        budget = max(budget, min(count, 10 * len(islands(len(me.vertices), [tuple(p.vertices) for p in me.polygons]))))
    if over or planar:
        t = bpy.data.objects.new("t", me)
        if count > budget:
            t.modifiers.new("few", "DECIMATE").ratio = budget / count
        if planar:
            d = t.modifiers.new("flat", "DECIMATE")
            d.decimate_type, d.angle_limit, d.delimit = "DISSOLVE", math.radians(planar), {"MATERIAL", "UV"}
        me = on_bench(t)
    return flat(me)


def made(name, V, F, mat, budget=0, planar=0.0, weld=0.0, coll=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    me.validate()
    me.materials.append(mat)
    me = few(me, budget or 10**9, planar, weld)
    return new_object(name, me, coll)


def plate(name, outline, thick, mat, loc=(0, 0, 0), rot=(0, 0, 0), holes=(), coll=None):
    """A sheet cut to an outline (x, y), with holes cut out of it."""
    cu = bpy.data.curves.new("cut", "CURVE")
    cu.dimensions, cu.fill_mode, cu.extrude = "2D", "BOTH", thick / 2
    for r in (outline, *holes):
        s = cu.splines.new("POLY")
        s.points.add(len(r) - 1)
        s.use_cyclic_u = True
        for p, q in zip(s.points, r):
            p.co = (q[0], q[1], 0, 1)
    me = on_bench(bpy.data.objects.new("t", cu))
    me.materials.clear()
    me.materials.append(mat)
    o = new_object(name, flat(me), coll, loc)
    o.rotation_mode = "XYZ"
    o.rotation_euler = rot
    return o


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def ring(r, n=28):
    return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def mass(points, radius, fine):
    """One closed skin round a cloud of points: hair, or a lined jacket, as a single sheet that can be folded."""
    me = bpy.data.meshes.new("points")
    me.from_pydata(points, [], [])
    o = bpy.data.objects.new("points", me)
    g = bpy.data.node_groups.new("Skin of points", "GeometryNodeTree")
    for way in ("INPUT", "OUTPUT"):
        g.interface.new_socket("G", in_out=way, socket_type="NodeSocketGeometry")
    chain = [g.nodes.new(t) for t in ("NodeGroupInput", "GeometryNodeMeshToPoints", "GeometryNodePointsToVolume", "GeometryNodeVolumeToMesh", "NodeGroupOutput")]
    chain[2].inputs["Radius"].default_value = radius
    chain[2].inputs["Voxel Amount"].default_value = fine
    for x, y in zip(chain, chain[1:]):
        g.links.new(x.outputs[0], y.inputs[0])
    o.modifiers.new("skin", "NODES").node_group = g
    out = on_bench(o)
    V, F = [tuple(v.co) for v in out.vertices], [tuple(p.vertices) for p in out.polygons]
    bpy.data.meshes.remove(out)
    bpy.data.node_groups.remove(g)
    # Stray hairs make crumbs and thorns of their own: only the pieces that count stay.
    if F:
        keep = [i for ids in islands(len(V), F) if len(ids) > 0.04 * len(F) for i in ids]
        V, F = part(V, F, keep)
    return V, F


def part(V, F, ids):
    at, out = {}, []
    for i in ids:
        out.append([at.setdefault(v, len(at)) for v in F[i]])
    pts = [None] * len(at)
    for v, k in at.items():
        pts[k] = V[v]
    return pts, out


def scatter(V, F, n):
    """Points spread evenly over a mesh, however coarse it is."""
    v = np.array(V)
    t = np.array([(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)])
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    size = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    g = np.random.default_rng(5)
    i = g.choice(len(t), n, p=size / size.sum())
    r, s = np.sqrt(g.random((n, 1))), g.random((n, 1))
    return [tuple(p) for p in ((1 - r) * a[i] + r * (1 - s) * b[i] + r * s * c[i]).tolist()]


def _alike(co):
    """Whether a part is the same left and right of its middle, so that it can be folded alike on both sides."""
    q = co[:: max(1, len(co) // 400)] * np.array([-1, 1, 1])
    d = np.sqrt(((q[:, None] - co[:: max(1, len(co) // 4000)][None]) ** 2).sum(2)).min(1)
    return np.quantile(d, 0.9) < 0.02 * float(np.linalg.norm(np.ptp(co, 0)))


def model_of(me, budget, weld, smallest, soft=False):
    """A downloaded model, folded part by part. In one go its hundred screws would use up the folds its body needs.
    smallest: parts under this size can't be made out from where the camera is, and are left out. soft: upholstery, whose buttons and dents would be
    folded into crumples: it is stretched smooth first and cut from fewer, larger pieces."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bm.to_mesh(me)
    bm.free()
    n, nf = len(me.vertices), len(me.polygons)
    if nf <= budget and not soft:
        return few(me, 10**9, 2.0)
    co, lv = np.empty(n * 3, np.float32), np.empty(len(me.loops), np.int32)
    me.vertices.foreach_get("co", co)
    me.loops.foreach_get("vertex_index", lv)
    co = co.reshape(-1, 3)
    total = np.empty(nf, np.int32)
    me.polygons.foreach_get("loop_total", total)
    ends = np.cumsum(total)
    groups = islands(n, [lv[b - c : b].tolist() for b, c in zip(ends.tolist(), total.tolist())])
    owner, sizes, counts = np.empty(nf, np.int32), [], []
    for i, ids in enumerate(groups):
        owner[ids] = i
        pts = co[np.concatenate([lv[ends[f] - total[f] : ends[f]] for f in ids])]
        sizes.append(float(np.linalg.norm(np.ptp(pts, 0))))
        counts.append(int((total[ids] - 2).sum()))
    sizes, counts = np.array(sizes), np.array(counts)
    keep = sizes >= min(smallest, 0.5 * sizes.max())
    share = np.where(keep, sizes**1.2, 0)
    goal = np.minimum(counts, np.maximum(8, budget * share / max(1e-9, share.sum())))
    # The large ones each by itself; the rest in a few heaps of like density.
    order = [i for i in np.argsort(-sizes) if keep[i]]
    alone = [i for i in order if counts[i] > 24][:36]
    left = [i for i in order if i not in set(alone)]
    heaps = [[i] for i in alone] + [h for h in ([i for i in left if lo <= counts[i] / goal[i] < hi] for lo, hi in ((0, 1.5), (1.5, 4), (4, 12), (12, 1e9))) if h]
    out = bmesh.new()
    for h in heaps:
        one = me.copy()
        b = bmesh.new()
        b.from_mesh(one)
        inside = np.isin(owner, h)
        bmesh.ops.delete(b, geom=[f for f, y in zip(b.faces, inside.tolist()) if not y], context="FACES")
        b.to_mesh(one)
        b.free()
        have, want = counts[h].sum(), goal[h].sum()
        if soft and len(h) == 1 and sizes[h[0]] > 0.45 * sizes.max():
            t = bpy.data.objects.new("t", one)
            r = t.modifiers.new("skin", "REMESH")
            r.mode, r.voxel_size = "VOXEL", max(0.004, 0.0125 * sizes[h[0]])
            m = t.modifiers.new("smooth", "SMOOTH")
            m.factor, m.iterations = 0.5, 10
            slot = int(np.bincount([p.material_index for p in one.polygons]).argmax())
            names = list(one.materials)
            one = on_bench(t)
            one.materials.clear()
            for x in names:
                one.materials.append(x)
            one.polygons.foreach_set("material_index", [slot] * len(one.polygons))
            have, want = 2 * len(one.polygons), max(160, want * 0.30)
        if have > want * 1.05:
            t = bpy.data.objects.new("t", one)
            d = t.modifiers.new("few", "DECIMATE")
            d.ratio = want / have
            pts = np.empty(len(one.vertices) * 3, np.float32)
            one.vertices.foreach_get("co", pts)
            if len(h) == 1 and len(pts) > 90 and _alike(pts.reshape(-1, 3)):
                d.use_symmetry, d.symmetry_axis = True, "X"
            one = on_bench(t)
        out.from_mesh(one)
        bpy.data.meshes.remove(one)
    out.to_mesh(me)
    out.free()
    return few(me, 10**9, 8.0 if soft else 2.0)


def by_parts(me, slot, m, among, factor, uvname):
    """One card for each part of a thing, in place of its picture: a shelf with peeling paint is a brown shelf.
    Adds the cards to `me` and hands them out; returns the colours it found, or None where that can't be done."""
    layer, im = me.uv_layers.get(uvname) or (me.uv_layers[0] if me.uv_layers else None), pixels(_picture(_shader(m).inputs[0]).image)
    if layer is None or im is None:
        return None
    n = len(me.polygons)
    which, start, total, area = (np.empty(n, t) for t in (np.int32, np.int32, np.int32, np.float32))
    for k, x in (("material_index", which), ("loop_start", start), ("loop_total", total), ("area", area)):
        me.polygons.foreach_get(k, x)
    uv, lv = np.empty(len(me.loops) * 2, np.float32), np.empty(len(me.loops), np.int32)
    layer.data.foreach_get("uv", uv)
    me.loops.foreach_get("vertex_index", lv)
    q = np.add.reduceat(uv.reshape(-1, 2), start) / total[:, None] % 1.0
    h, w = im.shape[:2]
    c = np.clip(cards.to_linear(im[np.minimum((q[:, 1] * h).astype(int), h - 1), np.minimum((q[:, 0] * w).astype(int), w - 1), :3]) * factor, 0, 1)
    mine = np.nonzero(which == slot)[0]
    if not len(mine):
        return None
    groups = islands(len(me.vertices), [lv[start[i] : start[i] + total[i]].tolist() for i in mine.tolist()])
    # The commonest colour of a part is its paint; the mean of paint, rust and dirt would be the grey of none of them.
    seen, a = cards.to_screen(c[mine]), area[mine].astype(float) + 1e-9
    some = np.random.default_rng(4).choice(len(mine), 4000, p=a / a.sum())
    found = cards.clusters(seen[some], 5)
    near = np.argmin(((cards.lab(seen)[:, None] - cards.lab(found)[None]) ** 2).sum(2), 1)
    vote = [int(np.argmax(np.bincount(near[ids], a[ids], len(found)))) for ids in groups]
    kept = sorted(set(vote))
    return few_colours([found[k] for k in kept], among), [(mine[ids], kept.index(v)) for ids, v in zip(groups, vote)]


def outside(V, F):
    """A skin round thin cloth has an outside and, a finger's breadth under it, a lining that would show through
    the folds. This keeps the outside: whatever looks out of the garment in some direction."""
    me = bpy.data.meshes.new("lined")
    me.from_pydata(V, [], F)
    me = few(me, 12000)
    V, F = [v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons]
    tree, sees, area = BVHTree.FromPolygons(V, F), [], [p.area for p in me.polygons]
    for p in me.polygons:
        n = p.normal.copy()
        u = n.orthogonal().normalized()
        w = n.cross(u)
        ways = [n] + [n * a + (u * math.cos(k * math.pi / 4) + w * math.sin(k * math.pi / 4)) for a in (1.4, 0.5) for k in range(8)]
        sees.append(sum(tree.ray_cast(p.center + n * 0.001, d.normalized(), 1.2)[0] is None for d in ways) / len(ways))
    bpy.data.meshes.remove(me)
    near, edges = [[] for _ in F], {}
    for i, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]):
            e = (min(a, b), max(a, b))
            if e in edges:
                near[i].append(edges[e])
                near[edges[e]].append(i)
            else:
                edges[e] = i
    out = [x > 0.10 for x in sees]
    for _ in range(4):  # one cut line, not a ragged one
        out = [sum(out[j] for j in near[i]) + out[i] > (len(near[i]) + 1) / 2 for i in range(len(F))]
    # A patch in an armpit sees nothing and is outside all the same; a crumb of the lining that sees out is not.
    whole, seen = sum(area), set()
    for i in range(len(F)):
        if i in seen:
            continue
        group, todo = [i], [i]
        seen.add(i)
        while todo:
            for j in near[todo.pop()]:
                if j not in seen and out[j] == out[i]:
                    seen.add(j)
                    group.append(j)
                    todo.append(j)
        if sum(area[j] for j in group) < 0.05 * whole:
            for j in group:
                out[j] = not out[j]
    return part([tuple(v) for v in V], F, [i for i, y in enumerate(out) if y])


# ---- people --------------------------------------------------------------------------------------
class Shape:
    """A part of a person as it stands: points in the world, faces, and what colour each piece of it has."""

    def __init__(self, o, dg):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        self.me, self.V, self.F = me, [tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons]
        self.mat = next((m for m in o.data.materials if m), None)
        self.uv = None
        if me.uv_layers and me.loops:
            self.uv = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers[0].data.foreach_get("uv", self.uv)
            self.uv = self.uv.reshape(-1, 2) % 1

        self.bones = [g.name for g in o.vertex_groups]

    def weights(self):
        """What every point weighs with each region of the body (pattern.REGIONS)."""
        w, of = np.zeros((len(self.V), 5), np.float32), [pattern.region(b) for b in self.bones]
        for i, v in enumerate(self.me.vertices):
            for g in v.groups:
                w[i, of[g.group]] += g.weight
        return w

    def spread(self, ids, w, n):
        """Points spread evenly over a piece, with their weights."""
        v = np.array(self.V)
        t = np.array([(f[0], f[i], f[i + 1]) for f in (self.F[k] for k in ids) for i in range(1, len(f) - 1)])
        a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
        size = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        g = np.random.default_rng(5)
        i = g.choice(len(t), n, p=size / size.sum())
        r, s = np.sqrt(g.random((n, 1))), g.random((n, 1))
        mix = lambda x: (1 - r) * x[t[i, 0]] + r * (1 - s) * x[t[i, 1]] + r * s * x[t[i, 2]]
        return mix(v), mix(w)

    def pieces(self):
        return islands(len(self.V), self.F)

    def picture(self, ids):
        """The colour painted on every face, as screen colours, or None without a picture."""
        if _shader(self.mat) is None or self.uv is None:
            return None
        node = next((n for n in self.mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB"), None)
        a = pixels(node.image) if node else None
        if a is None:
            return None
        q = np.array([self.uv[self.me.polygons[i].loop_start : self.me.polygons[i].loop_start + self.me.polygons[i].loop_total].mean(0) for i in ids])
        return a[(q[:, 1] * (a.shape[0] - 1)).astype(int), (q[:, 0] * (a.shape[1] - 1)).astype(int), :3]

    def painted(self, ids, body, w):
        """Some suits have shirt and tie only painted on. Returns the faces of (jacket, shirt, tie), or None."""
        c = self.picture(ids)
        if c is None:
            return None
        lab = cards.lab(c)
        white = (lab[:, 0] > 62) & (np.hypot(lab[:, 1], lab[:, 2]) < 18)
        if np.median(lab[:, 0]) > 48 or not 0.004 < white.mean() < 0.35:
            return None
        mid = np.array([np.mean([self.V[v] for v in self.F[i]], 0) for i in ids])
        trunk = np.array([w[list(self.F[i])].sum(0).argmax() == 0 for i in ids])
        s, a, _ = body.lines[0].place(mid)
        off = (a - pattern.FRONT + math.pi) % (2 * math.pi) - math.pi
        shirt = white & trunk & (np.abs(off) < 1.0) & (s > body.crotch)
        if shirt.sum() < 12:
            return None
        inside, step = np.zeros(len(ids), bool), 0.03 * body.size
        for x in np.arange(s[shirt].min(), s[shirt].max() + step, step):  # from edge to edge of the shirt: the tie is between
            row = np.abs(s - x) <= step
            if (row & shirt).sum() > 1:
                lo, hi = off[row & shirt].min(), off[row & shirt].max()
                inside |= row & trunk & (off >= lo) & (off <= hi)
        ids, tie = np.array(ids), inside & ~white
        return ids[~inside].tolist(), ids[inside].tolist(), ids[tie].tolist()

    def colour(self, ids=None):
        """(as it is worn, as it is in its picture), both screen colours."""
        b = _shader(self.mat)
        if b is None:
            return np.full(3, 0.4), np.full(3, 0.4)
        sock, raw = b.inputs[0], None
        nodes = [n for n in self.mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB"]
        ids = range(len(self.F)) if ids is None else ids
        if nodes and self.uv is not None:
            a = pixels(nodes[0].image)
            if a is not None:
                q = self.uv[[self.me.polygons[i].loop_start for i in ids]]
                raw = cards.to_linear(np.median(a[(q[:, 1] * (a.shape[0] - 1)).astype(int), (q[:, 0] * (a.shape[1] - 1)).astype(int), :3], 0))

        def attr(name):
            at = self.me.attributes.get(name)
            if at is None or at.domain != "POINT" or at.data_type != "FLOAT":
                return None
            v = np.empty(len(at.data), np.float32)
            at.data.foreach_get("value", v)
            return np.full(3, float(v[[self.F[i][0] for i in ids]].mean()))

        worn = cards.to_screen(np.clip(average(sock, raw, attr), 0, 1))
        return worn, cards.to_screen(raw) if raw is not None else worn


def sheet(name, V, F, mat, thick, coll=None):
    """An open sheet with the thickness of card, so that its cut edges show."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], F)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    if thick:
        o = bpy.data.objects.new("t", me)
        s = o.modifiers.new("card", "SOLIDIFY")
        s.thickness, s.offset, s.use_even_offset = thick, 0.0, False
        me = on_bench(o)
    return new_object(name, flat(me), coll)


def _fits(q, pieces):
    """How far a cut garment is from the real one: nine tenths of it are nearer than this."""
    V, F = pattern.join([(v, f) for _, v, f in pieces])
    tree = BVHTree.FromPolygons([Vector(v) for v in V], F)
    d = [tree.find_nearest(Vector(x))[3] for x in q[:: max(1, len(q) // 1200)].tolist()]
    return float(np.quantile([x if x is not None else 1.0 for x in d], 0.9))


def _clothes(p, k, shop, shape, put, coll, g, e):
    """Clothes, piece by piece: each has the card its cloth comes closest to. A garment is cut to a pattern; one that
    no pattern fits (a skirt, a cape) is folded as it falls. Returns the shirt's (size, card) and the
    garments that were cut."""
    linen, todo, body, w_of = None, [], None, {}
    for name, sh in shape.items():
        if not name.startswith("cloth"):
            continue
        w = sh.weights() if sh.bones else None
        if w is not None:
            w_of[name] = w
        for ids in sh.pieces():
            if len(ids) < 60:
                continue
            if w is not None:
                body = body or pattern.Body(lambda n: p.rig.matrix_world @ p.rig.pose.bones["mixamorig:" + n].head)
                parts_ = sh.painted(ids, body, w)
                if parts_:
                    ids, shirt, tie = parts_
                    log(f"paper: {p.name}, {name}: shirt ({len(shirt)} faces) and tie ({len(tie)}) were painted on the jacket ({len(ids)})")
                    for what, color, out_ in ((shirt, SHEET, -0.004), (tie, None, 0.004)):
                        if len(what) < 4:
                            continue
                        V, F = part(sh.V, sh.F, what)
                        s, a, d = body.lines[0].place(np.array(V))
                        V = [tuple(v) for v in body.lines[0].points(s, a, d + out_).tolist()]
                        todo.append([name, V, F, 0.3, color or cards.nearest(np.median(sh.picture(tie), 0)), color == SHEET, None, what])
                        if color == SHEET and linen is None:
                            linen = (len(what), SHEET)
            V, F = part(sh.V, sh.F, ids)
            worn, raw = sh.colour(ids)
            lo, hi = np.min(V, 0), np.max(V, 0)
            size = float(np.linalg.norm(hi - lo))
            white = cards.lab(worn)[0] > 72 and np.hypot(*cards.lab(worn)[1:]) < 16
            if size < 0.05:
                todo.append([name, V, F, size, None, None, None, ids])
                continue
            if white:
                color = SHEET
            elif size < 0.62 and np.hypot(*cards.lab(raw)[1:]) > 25:  # a tie is never dyed with the suit
                color = cards.nearest(raw)
            else:
                color = shop.cloth(worn, p.name)
            if white and (linen is None or len(ids) > linen[0]):
                linen = (len(ids), color)
            made_ = None
            if size > 0.40 and w is not None:
                made_ = pattern.Garment(body, *sh.spread(ids, w, 60000))
            todo.append([name, V, F, size, color, white, made_, ids])
    cut = [t[6] for t in todo if t[6]]
    for a in cut:
        for b in cut:
            if a is not b and b.over(a):
                a.under(b)
    patterned, worn_ = False, []
    for name, V, F, size, color, white, garment, ids in sorted(todo, key=lambda x: x[6] is None):
        if color is None:
            continue
        paper_ = card(color, g, e, crease=0.04, wear=0.30)
        if garment:
            pieces = garment.cut()
            why = pieces if isinstance(pieces, str) else None
            if not why:
                off = _fits(garment.used, pieces)
                why = f"it is {off * 100:.1f} cm off" if off > 0.050 * body.size else None
            if not why:
                patterned = True
                worn_.append(garment)
                for what, v, f in pieces:
                    put(name, sheet(what, v, f, paper_, 0.0030 * body.size, coll))
                more, buttons = garment.trimmings()
                for what, v, f, light_ in more:
                    c = cards.shade(color, light_) if color != SHEET else cards.shade(color, 0.90)
                    put(what, sheet(what, v, f, card(c, g, e, crease=0.03, wear=0.30), 0.0022 * body.size, coll))
                for at, way, r in buttons:
                    put("button", plate("button", ring(r, 12), 0.003, card(cards.shade(color, 0.62), g, e * 0.5, wear=0.2), at, Vector(way).to_track_quat("Z", "Y").to_euler(), coll=coll))
                log(f"paper: {p.name}, {name}: cut to a pattern, {off * 100:.1f} cm off")
                continue
            log(f"paper: {p.name}, {name}: folded as it falls, {why}")
        if size < 0.62 and not garment or garment and garment.share[1] + garment.share[2] < 0.04 and not isinstance(garment.fault, str):
            on = w_of[name][[v for i in ids for v in shape[name].F[i]]].sum(0) if name in w_of else np.zeros(5)
            for x in cut:
                if x is not garment and x.neck is not None and x.share[1] + x.share[2] > 0.04 and on[0] > 0.6 * on.sum():
                    V = x.tuck(V)
        if size > 0.55:  # one skin round all of it, then few large folds
            put(name, made(name, *outside(*mass(scatter(V, F, 90000), 0.0055 if white and size < 1.05 else 0.0080, min(420, int(size / 0.0048)))), paper_, int(max(260, (460 if size > 1.0 else 360) * k)), planar=6, coll=coll))
        else:
            put(name, made(name, V, F, paper_, int(max(60, min(900, 120 + len(ids) / 14) * max(k, 0.35))), weld=0.001, coll=coll))
    if not patterned:  # the buttons that came with it lie on the cloth as it fell, not on a pattern
        for name, V, F, size, color, *_ in todo:
            if color is None and size > 0.012 * 1.0:
                put("button", made("button", V, F, card("#5B4636", g, e * 0.5, wear=0.2), 60, coll=coll))
    return linen, worn_


def person(p, k, shop, seed=0):
    """Folds somebody from card, as they are posed. k: 1 near the camera, less further off, where fewer folds do."""
    dg = bpy.context.evaluated_depsgraph_get()
    head, coll, out = p.head(), collection("People"), {}
    g, e = shop.grain, shop.edge * 0.45
    shape = {n: Shape(o, dg) for n, o in p.parts.items() if n != "lashes"}
    limbs = (shape["body"].pieces()[1:2] or shape["body"].pieces())[0]  # an arm: on the face there are lips, brows and a beard
    bare = shape["body"].colour(limbs)[0]
    plain = cards.lab(bare)[0] > 72 and np.hypot(*cards.lab(bare)[1:]) < 9  # a figure in a white model
    tone = SHEET if plain else cards.skin(bare * (1 + 10.5 / max(20.0, cards.lab(bare)[0])))  # what the light under the skin adds
    skin = card(tone, g, e, crease=0.05, wear=0.35, rough=0.45)

    def put(name, o):
        n, i = name, 1
        while n in out:
            i += 1
            n = f"{name} {i}"
        o.name, o["person"] = f"{p.name}.{n}", p.name
        out[n] = o

    linen, patterns = _clothes(p, k, shop, shape, put, coll, g, e)
    body = shape["body"]
    hidden = np.zeros(len(body.V), bool)
    if patterns and body.bones:
        w = body.weights()
        for x in patterns:
            hidden |= x.hides(np.array(body.V), w)
    for ids in body.pieces():
        ids = [i for i in ids if not all(hidden[v] for v in body.F[i])]
        if len(ids) < 30:
            continue
        V, F = part(body.V, body.F, ids)
        near = (sum((Vector(v) for v in V), Vector()) / len(V) - head).length < 0.35  # the face keeps more folds than the rest
        put("body", made("skin", V, F, skin, int((1150 if near else 300) * max(k, 0.35)), weld=0.0015, coll=coll))
    if "body" not in out:
        out["body"] = p.parts["body"]
    # Hair
    cap = shape.get("hair")
    dark = cards.HAIR["dark"]
    if cap:
        b = _shader(cap.mat)
        dark = cards.hair(b.inputs[0].default_value[:3]) if b and not b.inputs[0].links else cards.hexa(cap.colour()[0])
    hair = card(dark, g, e, crease=0.1, wear=0.32, core_="#A89A88")
    if p.strands:
        d, w = p.strands.data, p.strands.evaluated_get(dg).matrix_world
        pts = np.empty(len(d.points) * 3, np.float32)
        d.points.foreach_get("position", pts)
        m = np.array(w)
        pts = pts.reshape(-1, 3)[:: max(1, len(d.points) // 60000)] @ m[:3, :3].T + m[:3, 3]
        # A lock that stands out by itself would be folded into a thorn.
        cell = np.floor(pts / 0.012).astype(int)
        _, at, n = np.unique(cell, axis=0, return_inverse=True, return_counts=True)
        pts = pts[n[at.ravel()] > max(3, 0.12 * np.median(n))]
        V, F = mass([tuple(x) for x in pts.tolist()], 0.0085, 70)
        if F:
            put("hair", made("hair", V, F, hair, int(400 * max(k, 0.4)), weld=0.001, coll=coll))
    elif cap:
        put("hair", made("hair", cap.V, cap.F, hair, int(400 * max(k, 0.4)), weld=0.001, coll=coll))
    if "brows" in shape:
        put("brows", made("brows", shape["brows"].V, shape["brows"].F, hair, 150, coll=coll))
    # Eyes: a ball, a cut disc for the iris that looks where they look, and a cut speck of light.
    ev = shape["eyes"].V
    put("eyes", made("eyes", ev, shape["eyes"].F, card("#F3EAD9", g, 0.0001, wear=0), 220, coll=coll))
    bone = "mixamorig:Head"
    ahead = (p.rig.matrix_world.to_3x3() @ p.rig.pose.bones[bone].matrix.to_3x3() @ p.rest[bone].to_3x3().inverted() @ Vector((0, -1, 0))).normalized()
    side = ahead.cross(Vector((0, 0, 1))).normalized()
    mid = sum(Vector(v).dot(side) for v in ev) / len(ev)
    turned = ahead.to_track_quat("Z", "Y").to_euler()
    p.irises = []
    for way in (-1, 1):
        ball = [Vector(v) for v in ev if (Vector(v).dot(side) - mid) * way > 0]
        if not ball:
            continue
        c = sum(ball, Vector()) / len(ball)
        reach = max((v - c).dot(ahead) for v in ball)
        p.irises.append(c + ahead * reach)
        put("iris", plate("iris", ring(0.0060, 14), 0.0012, card(INK, g, 0.0001, wear=0), c + ahead * (reach + 0.0006), turned, coll=coll))
        put("speck", plate("speck", ring(0.0013, 8), 0.0006, card(SHEET, g, 0.0001, wear=0), c + ahead * (reach + 0.0014) + Vector((0, 0, 0.0021)) + side * 0.0019, turned, coll=coll))
    # Between the collar and the neck one looks down into the clothes, where nobody is: a sheet of the shirt closes it.
    neck = p.rig.matrix_world @ p.rig.pose.bones["mixamorig:Neck"].head
    up = (head - neck).normalized()
    put("collar", plate("collar", ring(0.060, 12), 0.002, card(linen[1] if linen else tone, g, e, wear=0.0), neck - up * 0.020, up.to_track_quat("Z", "Y").to_euler(), coll=coll))
    put("shoes", made("shoes", shape["shoes"].V, shape["shoes"].F, card(SHEET if plain else INK, g, e, wear=0.4), 240, weld=0.001, coll=coll))
    if "glasses" in shape:
        put("glasses", made("glasses", shape["glasses"].V, shape["glasses"].F, card(INK, g, e * 0.3, wear=0.2), 900, coll=coll))
    if "hat" in shape:
        put("hat", made("hat", shape["hat"].V, shape["hat"].F, card(shop.cloth(shape["hat"].colour()[0], p.name + " hat"), g, e, wear=0.4), 260, weld=0.001, coll=coll))
    old = p.everything()
    p.parts, p.strands = out, None
    for sh in shape.values():
        bpy.data.meshes.remove(sh.me)
    for o in old:
        if o not in out.values():
            bpy.data.objects.remove(o)
    return out


# ---- the whole scene -----------------------------------------------------------------------------
class Shop:
    """What all the pieces of one scene share: how large they are in the picture, and which cards are taken."""

    def __init__(self, s, spec):
        sc = bpy.context.scene
        self.s, self.spec = s, spec
        self.mood = spec.get("mood") if spec.get("mood") in LIGHT else "day"
        self.tone = spec.get("paper") if spec.get("paper") in TONES else cards.MOOD_TONE.get(self.mood, "verdigris")
        self.eyes = []
        for f in sorted({1, (s.frames + 1) // 2, s.frames}):
            sc.frame_set(f)
            bpy.context.view_layer.update()
            self.eyes.append(s.cam.matrix_world.translation.copy())
        way = s.cam.matrix_world.to_3x3() @ Vector((0, 0, -1))  # as the shot ends, which is the picture that was framed
        focus = s.cam.data.dof.focus_object
        eye = self.eyes[-1]
        sc.frame_set(1)
        bpy.context.view_layer.update()
        far = (focus.matrix_world.translation - eye).length if focus else 3.0
        self.k = s.cam.data.lens / 36 * max(1, s.aspect if s.aspect < 1 else 1)
        own = [o for o in getattr(s, "own", None) or [] if o.type in ("MESH", "CURVE")]
        if own:
            lo, hi = core.bbox(own)
            self.at, self.size = (lo + hi) / 2, hi - lo
            far = max((self.at - eye).length, 0.05)
        else:
            self.at, self.size = eye + way * far, Vector((1, 1, 1)) * far * 0.4
        self.eye, self.way, self.far = eye, way, far
        self.wide = far / self.k  # metres across the picture, at the subject
        self.grain = 3.0 / self.wide if self.wide > 2 else 1.5 * (2 / self.wide) ** 0.6
        self.edge = 0.0018 * self.wide
        self.small, self.taken, self.shown = False, {}, []  # cards worn by people; cards of what the shot is about

    def main(self):
        """The three cards most of the subject is cut from."""
        return sorted(dict.fromkeys(self.shown), key=self.shown.count, reverse=True)[:3]

    @staticmethod
    def beside(h, wall, subject):
        """The same card, lighter or darker if it is too close to the wall behind or to the subject on it."""
        lost = lambda c: any(cards.apart(c, w) < 17 for w in wall) or any(cards.apart(c, x) < 26 for x in subject)
        if not lost(h):
            return h
        ways = [cards.shade(h, k) for k in ((1.35, 1.7, 2.1, 2.6, 0.75) if cards.lab(cards.rgb(h))[0] < 60 else (0.8, 1.25, 0.62))]
        ways = [c for c in ways if cards.lab(cards.rgb(c))[0] > 36] or ways  # a black floor shows neither paper nor shadow
        return next((c for c in ways if not lost(c)), max(ways, key=lambda c: min(cards.apart(c, x) for x in [*wall, *subject])))

    def pixels(self, lo, hi):
        """How large something is on the screen when the camera is nearest to it."""
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        return 1920 * self.k * 2 * r / max(0.15 * self.far, min((c - e).length for e in self.eyes) - r)

    def cloth(self, worn, who):
        h = cards.nearest(worn)
        if h == INK or cards.lab(cards.rgb(h))[0] < 24:  # a black suit swallows its own folds
            h = "#3B3A40" if who not in self.taken else h
        others = [c for n, c in self.taken.items() if n.split(" hat")[0] != who.split(" hat")[0]]
        if h in others and h != SHEET and cards.lab(cards.rgb(h))[0] < 72:  # two people in one colour can't be told apart
            h = next((c for c in cards.CARDS if c not in others and 14 < cards.apart(c, h) < 34 and cards.lab(cards.rgb(c))[0] < 60), cards.shade(h, 1.3))
        self.taken.setdefault(who, h)
        self.shown.append(h)
        return h

    @staticmethod
    def is_paper(m):
        """Typed pages and notes of money are paper already."""
        name = m.name.lower()
        return m in mt._cache.values() and (name.startswith("banknote") or name.startswith("paper") and any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes))

    # -- one surface
    def surface(self, m, me, model, thin, asked=True):
        """The card for a material, with the holes that its picture has."""
        b = _shader(m) if m and model else None
        kind, node = _holes(b, me, m) if b else (None, None)
        got = self._surface(m, me, model, thin, asked, kind == "glass")
        return _cut_out(got, node, _mapping(node)[0] or me.uv_layers[0].name) if kind == "mask" and got else got

    def _surface(self, m, me, model, thin, asked, pane):
        """The card for a material. me: the mesh it is on, for the part of its picture that is used."""
        worn, among = 0.45 if model else 0.75, cards.CARDS if model and asked else cards.ROOM
        edge = min(self.edge * (0.45 if model else 1.0), 0.12 * thin) if thin else self.edge
        name = m.name.lower() if m else ""
        if m is None:
            return card(CREAM, self.grain, edge)
        if m.get("card") or name.startswith("glow"):
            return m
        if self.is_paper(m):
            return m
        b = _shader(m)
        if b is None:
            return card(cards.nearest(cards.to_screen(np.array(m.diffuse_color[:3]))), self.grain, edge)
        if b.type == "BSDF_PRINCIPLED":
            power = float(np.max(average(b.inputs["Emission Strength"])))
            shine = average(b.inputs["Emission Color"])
            if name.startswith("emit") and power > 0.4:
                return glow(cards.hexa(cards.to_screen(np.clip(shine, 0, 1))), min(power, 9.0))
            if name.startswith("emit"):
                return card(SHEET, self.grain, edge)  # a lamp that is off
            if pane or float(average(b.inputs["Transmission Weight"])[0]) > 0.5 or "glass" in name or not b.inputs["Alpha"].links and b.inputs["Alpha"].default_value < 0.7:
                if thin and self.small:
                    return None  # the glass of a watch or a gauge: what is under it is what one wants to see
                return card("#8FB0BF" if self.mood != "lamp light" else "#6B8896", self.grain, edge)
        base = b.inputs["Base Color"] if b.type == "BSDF_PRINCIPLED" else b.inputs["Color"]
        mean = average(base, attr=lambda n: _vertex_colour(me, n))
        if b.type == "BSDF_PRINCIPLED" and float(average(b.inputs["Metallic"])[0]) > 0.5:
            mean = mean * (0.75 if _picture(base) else 0.42)  # metal is as dark as the room it mirrors
        if model and me.uv_layers:
            node = _picture(base)
            if node:
                name_, place = _mapping(node)
                uv = _uvs(me, m, name_)
                raw = _of_image(node.image)
                got = printed(node, np.clip(mean / np.maximum(raw, 1e-3), 0, 4), uv, among) if uv is not None else None
                if got:
                    self.shown.append(got[1])
                    return card(got[1], self.grain, edge, wear=worn, printed=got[0], uv=(name_, place)) if got[0] else card(got[1], self.grain, edge, wear=worn)
        h = cards.nearest(cards.to_screen(np.clip(mean, 0, 1)), among)
        if model:
            self.shown.append(h)
        return card(h, self.grain, edge, wear=worn)


def _holes(b, me, m):
    """What the picture on a surface leaves open: ("glass", None) for a pane, ("mask", its image node) for leaves
    or a fence cut out of a rectangle, (None, None) for what is solid."""
    if b.type != "BSDF_PRINCIPLED" or not b.inputs["Alpha"].links or not me.uv_layers:
        return None, None
    s = b.inputs["Alpha"]
    for _ in range(6):  # through whatever clips or scales it
        n = s.links[0].from_node
        if n.type == "TEX_IMAGE":
            break
        s = next((i for i in n.inputs if i.links), None)
        if s is None:
            return None, None
    else:
        return None, None
    a, uv = pixels(n.image) if n.image else None, _uvs(me, m, _mapping(n)[0])
    if a is None or uv is None:
        return None, None
    h, w = a.shape[:2]
    q = uv % 1.0
    v = a[np.minimum((q[:, 1] * h).astype(int), h - 1), np.minimum((q[:, 0] * w).astype(int), w - 1), 3 if s.links[0].from_socket.name == "Alpha" else 0]
    if (v > 0.9).mean() < 0.1 and v.mean() < 0.7:
        return "glass", None
    return ("mask", n) if (v < 0.1).mean() > 0.12 else (None, None)


def _cut_out(card_, node, uvs):
    """The same card, with the picture's outline cut out of it."""
    m = card_.copy()
    t = m.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL" and n.inputs[0].links)
    was = out.inputs[0].links[0].from_socket
    im, uv, mix, none, over = (t.nodes.new(k) for k in ("ShaderNodeTexImage", "ShaderNodeUVMap", "ShaderNodeMixShader", "ShaderNodeBsdfTransparent", "ShaderNodeMath"))
    im.image, uv.uv_map, over.operation, over.inputs[1].default_value = node.image, uvs, "GREATER_THAN", 0.5
    t.links.new(uv.outputs[0], im.inputs[0])
    t.links.new(im.outputs["Alpha" if node.image.channels == 4 else "Color"], over.inputs[0])
    t.links.new(over.outputs[0], mix.inputs[0])
    t.links.new(none.outputs[0], mix.inputs[1])
    t.links.new(was, mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    return m


def _without(me, slots):
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in slots], context="FACES")
    bm.to_mesh(me)
    bm.free()


def _vertex_colour(me, name):
    a = me.color_attributes.get(name) or (me.color_attributes[0] if me.color_attributes else None)
    if a is None or not len(a.data):
        return None
    v = np.empty(len(a.data) * 4, np.float32)
    a.data.foreach_get("color", v)
    return v.reshape(-1, 4)[:, :3].mean(0).astype(float)


def _uvs(me, m, name):
    """Points of its UV map that a material covers, more of them where a face is large."""
    layer = me.uv_layers.get(name) or (me.uv_layers[0] if me.uv_layers else None)
    if layer is None or not me.polygons:
        return None
    uv, at = np.empty(len(me.loops) * 2, np.float32), np.empty(len(me.polygons), np.int32)
    n, area, which = at.copy(), np.empty(len(me.polygons), np.float32), at.copy()
    layer.data.foreach_get("uv", uv)
    for k, a in (("loop_start", at), ("loop_total", n), ("area", area), ("material_index", which)):
        me.polygons.foreach_get(k, a)
    slots = [i for i, x in enumerate(me.materials) if x == m]
    area = np.where(np.isin(which, slots), area, 0) if slots else area
    if area.sum() <= 0:
        return None
    r = np.random.default_rng(3)
    f = r.choice(len(area), 5000, p=(area / area.sum()).astype(float) / float((area / area.sum()).astype(float).sum()))
    uv = uv.reshape(-1, 2)
    a, b, c = uv[at[f]], uv[at[f] + 1 + (r.random(len(f)) * (n[f] - 2)).astype(int)], uv[at[f] + n[f] - 1]
    s, t = np.sqrt(r.random((len(f), 1))), r.random((len(f), 1))
    return (1 - s) * a + s * (1 - t) * b + s * t * c


def _parts_to_drop(o):
    """Air, mist, panes: what a paper model has no paper for."""
    if o.get("haze") and not o.name.startswith("Cloud"):
        return True
    ms = [x.material for x in o.material_slots if x.material]
    return bool(ms) and all(any(w in m.name.lower() for w in ("haze", "volume", "mist")) or m.name.lower().startswith("glass") and m in mt._cache.values() for m in ms)


def turn(s, spec):
    """Everything into paper."""
    sc = bpy.context.scene
    _cards.clear(), _pixels.clear(), _prints.clear()
    shop = Shop(s, spec)
    place = spec.get("place", "studio")
    log(f"paper: {shop.tone}, {shop.wide:.2f} m across, grain {shop.grain:.2f}")
    for o in [o for o in bpy.data.objects if o.type == "LIGHT" and not (o.name.startswith("Practical") and not o.hide_render) or o.type == "MESH" and (_parts_to_drop(o) or o.name.startswith("Sweep"))]:
        bpy.data.objects.remove(o)
    if "room_mist" in sc:
        del sc["room_mist"]
    was = {}  # what stands for what: the lists of the scene still name the old objects
    for i, p in enumerate(s.people):
        old, near = p.everything(), min((p.head() - e).length for e in shop.eyes)
        k = max(0.22, min(1.0, 1920 * shop.k * 0.24 / near / 200))
        new = list(person(p, k, shop, i).values())
        for o in old:
            was[id(o)] = new
        log(f"paper: {p.name} folded, {sum(len(o.data.polygons) for o in new)} faces ({k:.2f})")
    folded = {o.name for p in s.people for o in p.everything()}
    bpy.context.view_layer.update()
    model = place == "model"
    if not model:
        _nature(s, spec, shop)
    _cover(s, spec, shop, was, folded)
    for name in ("own",):
        if getattr(s, name, None):
            s.own = list(dict.fromkeys(x for o in s.own for x in was.get(id(o), [o])))
    for t in getattr(s, "things", {}).values():
        t.objs = [x for o in t.objs for x in was.get(id(o), [o])]
    if place == "studio":
        _backdrop(s, shop)
    st = getattr(s, "set", None)
    if st is not None and getattr(st, "windows", None):
        _outside(st, shop)
    if st is not None and st.windows is not None and place not in ("studio", "model", "open", "street", "farm", "apron", "air", "city", "assembly") and not place.startswith("land"):
        dress.dress(s, shop, shop.wall or cards.ground(shop.tone, shop.main()), (plate, rect, card, glow))
    _lights(s, spec, shop)
    _sharp_eyes(s, shop)
    if "Bench" in bpy.data.scenes:
        bpy.data.scenes.remove(bpy.data.scenes["Bench"])
    s.finish, s.volumes = "paper", False
    s.exposure = 0.0
    if s.haze:
        s.haze = {**s.haze, "haze": 0.7 if s.haze.get("haze_far", 0) > 100 else 0.22, "haze_color": LIGHT[shop.mood][6]}  # indoors the air is clear
    bpy.context.view_layer.update()


GOODS = ("box", "carton", "crate", "can", "tin", "bottle", "package", "sign", "book_", "calendar", "clock")  # what is printed on them tells what they are
DRAWN = ("artwork", "canvas", "picture", "poster", "label", "leaves", "leaf", "map", "screen", "photo", "dial", "face")
FABRICS = ("#A87B48", "#C98A2B", "#6FA39B", "#8E9C7C", "#3F6C92", "#CDA673")
SOFT = ("sofa", "couch", "armchair", "ottoman", "pouf", "mattress", "cushion", "pillow", "loveseat")


def _near_wall(st, lo, hi):
    w, l, _ = st.size
    return lo.x < -w / 2 + 0.12 or hi.x > w / 2 - 0.12 or hi.y > l / 2 - 0.12


def _cover(s, spec, shop, was, folded):
    """Cuts every remaining object from card."""
    sc = bpy.context.scene
    st = getattr(s, "set", None)
    room = {o.name for o in st.coll.all_objects} if st is not None else set()
    asked = {o.name for t in getattr(s, "things", {}).values() for o in t.objs}
    masters = {o.name for c in bpy.data.collections if "originals" in c.name or c.name in ("Plants", "City parts") for o in c.objects}
    todo = [o for o in bpy.data.objects if o.type in ("MESH", "CURVE", "FONT", "SURFACE") and o.name not in folded and not o.get("cut") and not o.hide_render and (o.name in sc.objects or o.name in masters)]
    todo = [o for o in todo if not any(m.type == "NODES" for m in o.modifiers)]  # these only say where the originals go
    for o in todo:
        for m in list(o.modifiers):
            if m.type in ("BEVEL", "WEIGHTED_NORMAL", "SUBSURF"):
                o.modifiers.remove(m)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    glow_of = spec.get("glow") or (spec.get("camera") or {}).get("on") if spec.get("place") == "model" else None
    boxes = {o.name: core.bbox([o]) if o.name in sc.objects and o.name not in masters else (Vector((0, 0, 0)), Vector(o.dimensions)) for o in todo}
    h = st.size[2] if st is not None and spec.get("place") not in ("studio", "model", "open") else 0
    shell = {}
    if h and st.windows is not None:
        for o in todo:
            if o.name in room and o.type == "MESH":
                lo, hi = boxes[o.name]
                d = hi - lo
                what = "floor" if d.z < 0.25 and hi.z < 0.08 and min(d.x, d.y) > 0.6 * min(st.size[:2]) else "ceiling" if d.z < 0.35 and lo.z > h - 0.4 and min(d.x, d.y) > 0.6 * min(st.size[:2]) else "wall" if min(d.x, d.y) < 0.5 and d.z > 0.6 * h and max(d.x, d.y) > 0.3 * min(st.size[:2]) else None
                if what:
                    shell.setdefault(what, set()).update(x.name for x in o.data.materials if x)
    # What the shot is about is cut first: the walls take a paper it stands out from.
    shared = {o.data.name for o in todo if o.name in room}
    room |= {o.name for o in todo if o.data.name in shared and o.name not in asked}  # the library's own copy stands for all of them
    todo.sort(key=lambda o: (o.name not in asked, o.name in room))
    largest, uses = {}, {}
    for o in todo:
        px = (900.0 if max(o.dimensions) > 12 else 160.0) if o.name in masters else shop.pixels(*boxes[o.name])
        largest[o.data.name], uses[o.data.name] = max(px, largest.get(o.data.name, 0)), uses.get(o.data.name, 0) + 1
    done, wall = {}, None
    for o in todo:
        if wall is None and o.name in room:
            wall = cards.ground(shop.tone, shop.main())
            if shell and max(st.size[:2]) > 11:  # the far end of a hall lies in the dark: it is cut from a lighter sheet
                wall = cards.shade(wall, 1.12 if shop.mood in ("day", "cold") else 1.5)
        lo, hi = boxes[o.name]
        download = bool(o.get("asset")) or any(m and m not in mt._cache.values() and _shader(m) and _picture(_shader(m).inputs[0]) for m in o.data.materials) and not any(m and m.name.startswith(("ground", "windows", "leaf")) for m in o.data.materials)
        px = largest[o.data.name]  # one fold for all that share a mesh, fine enough for the nearest
        d = hi - lo
        thin = sorted(d)[0] or sorted(d)[1]
        role = None
        if o.name in room:
            names = {x.name for x in o.data.materials if x}
            role = next((r for r, ns in shell.items() if names and names <= ns), None)
        key = (o.data.name, o.type, len(o.modifiers), role, tuple(round(v, 3) for v in o.scale), o.name in asked)
        if key in done and not o.modifiers and o.type == "MESH":
            o.data = done[key]
            continue
        if glow_of is None and o.type == "MESH" and o.data.materials and all(m and shop.is_paper(m) for m in o.data.materials):
            if o.name in sc.objects and max(o.dimensions) < 0.5 and 0.0004 < min(o.dimensions) < 0.006:
                o.scale.z *= 0.3  # loose sheets lie flat on each other: curled ones went through one another as dark thorns
            continue  # a typed page, a note of money: it is what it is
        if o.name in sc.objects and o.name not in masters:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        else:
            me = o.data.copy() if o.type == "MESH" else bpy.data.meshes.new_from_object(o)
        before = list(me.materials)
        if glow_of is not None:  # the architect's model: white card, and one part of it in orange
            lit = getattr(s, "things", {}).get(glow_of)
            c = card("#D9743A", shop.grain, min(shop.edge, 0.12 * thin), lit=0.25) if lit and o in lit.objs else card(SHEET, shop.grain, min(shop.edge, 0.12 * thin))
            new = [c for _ in before] or [c]
        elif role:
            _, trim, floor = TONES[shop.tone]
            dark = shop.main()[:1]
            if dark and role == "floor" and cards.apart(floor, dark[0]) < 45 and cards.lab(cards.rgb(dark[0]))[0] < 40:
                floor = cards.shade(floor, 1.3)  # a black thing on a brown floor is a hole in it
            c = {"wall": wall, "ceiling": cards.shade(wall, 1.12), "floor": floor if max(st.size[:2]) < 11 else "#8E8B82"}[role]
            new = [card(c, min(shop.grain, 1.4), min(shop.edge, 0.2 * thin), rough=1.6) for _ in before]
        else:
            shop.small = download and max(d) < 1.0
            plain = download and o.name in room and not any(w in f"{o.name} {o.get('asset')}".lower() for w in GOODS)
            new, extra = [], []
            for slot, m in enumerate(before):
                b = _shader(m) if plain and m else None
                node = _picture(b.inputs["Base Color"]) if b and b.type == "BSDF_PRINCIPLED" and not any(w in m.name.lower() for w in DRAWN) and _holes(b, me, m)[0] is None else None
                got = None
                if node:
                    raw = np.maximum(_of_image(node.image), 1e-3)
                    got = by_parts(me, slot, m, [c for c in cards.ROOM if c != "#DB9A82"], np.clip(average(b.inputs["Base Color"]) / raw, 0, 4), _mapping(node)[0])
                if got:
                    edge = min(shop.edge * 0.6, 0.12 * thin) if thin else shop.edge
                    names, parts = got
                    at = [slot] + [len(before) + len(extra) + i for i in range(len(names) - 1)]
                    for ids, g in parts:
                        for i in ids.tolist():
                            me.polygons[i].material_index = at[g]
                    new.append(card(names[0], shop.grain, edge, wear=0.5))
                    extra += [card(c, shop.grain, edge, wear=0.5) for c in names[1:]]
                else:
                    new.append(shop.surface(m, me, download, thin, o.name in asked))
            new = [*new, *extra] or [card(CREAM, shop.grain)]
            if shell and o.name in room and wall and not download and o.name.startswith(dress.FIXED) and _near_wall(st, lo, hi):  # woodwork takes the colour of its wall
                new = [card(cards.shade(wall, 0.72 if o.name.startswith(("Skirting", "Lower wall")) else 1.06 if o.name.startswith(("Panel", "Door")) else 1.18), shop.grain, min(shop.edge, 0.12 * thin)) if m.get("card") else m for m in new]
            house = {i for i, m in enumerate(before) if m and m.name.startswith("windows")}
            if house:
                _lit_rooms(me, house, new, shop)
            if not any(new) and thin < 0.2 * max(d):  # nothing but the pane over a dial
                o.hide_render = True
                continue
            if None in new:
                if any(new):
                    _without(me, {i for i, m in enumerate(new) if m is None})
                new = [m or card("#8FB0BF", shop.grain, min(shop.edge, 0.12 * thin)) for m in new]
            elif o.name in asked and shop.taken and 0.35 < hi.z < 1.15 and any(w in o.name.lower() for w in ("table", "desk")):
                for i, m in enumerate(new):  # the table two people talk over
                    if m and m.get("card") and not m.get("printed") and cards.lab(cards.rgb(m["card"]))[0] < 66 and cards.lab(cards.rgb(m["card"]))[2] > 8:
                        new[i] = card(dress.beneath(list(shop.taken.values()), cards.ground(shop.tone, list(shop.taken.values()))), shop.grain, min(shop.edge * 0.6, 0.12 * thin), wear=0.5)
            elif shell and o.name in room and wall and max(d) > 0.3:
                # What would be lost against its wall, or swallow who sits on it or what stands on it, is cut from another sheet.
                stands_on, main = d.z < 0.06 or min(d.x, d.y) > 0.5, shop.main()[:2]
                table = stands_on and 0.35 < hi.z < 1.15 and d.z < 0.2 or d.z < 1.0 and min(d.x, d.y) > 0.55 and "table" in o.name.lower() or o.name.startswith(("Top", "Desk", "Panel", "Drawer")) and hi.z < 1.1
                for i, m in enumerate(new):
                    if m is None or not m.get("card") or m.get("printed"):
                        continue
                    l, a_, b_ = cards.lab(cards.rgb(m["card"]))
                    if any(w in o.name.lower() for w in SOFT):  # upholstery is cloth: a pale grey one would be a bathtub
                        c = m["card"] if min([cards.apart(m["card"], x) for x in [wall, *main]]) > 24 and np.hypot(a_, b_) > 14 else max(FABRICS, key=lambda c: min(24, *[cards.apart(c, x) for x in [wall, *main]]))
                    elif table and l < 66 and b_ > 8:  # wood
                        c = dress.beneath(main, wall)
                    else:
                        c = shop.beside(m["card"], [wall], main if stands_on and hi.z < 1.15 or "chair" in o.name.lower() else [])
                    if c != m["card"]:
                        new[i] = card(c, shop.grain, min(shop.edge * (0.6 if download else 1), 0.12 * thin), wear=0.5 if download else 0.75)
        which = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get("material_index", which)
        me.materials.clear()
        for m in new:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", which)
        kept = any(m is not None and m in before for m in new) or any(m and m.name.startswith("windows") for m in before)  # a house is made of straight pieces already
        scale = max(o.matrix_world.to_scale()) or 1.0
        if download:
            me = model_of(me, int(max(120, min(9000, 60 + 4.6 * px))), 0.0002 * max(d) / scale, 5.0 / max(px, 1) * d.length / scale, any(w in f"{o.name} {o.get('asset')}".lower() for w in SOFT) and max(d) > 0.3)
        elif not kept and len(me.polygons) > 40:
            me = few(me, int(max(48, min(1600, 24 + 1.1 * px))), 0.0, 0.0)
        elif not kept:
            flat(me)
        if o.type == "MESH" and not o.modifiers:
            done[key] = me
            o.data = me
        elif o.type == "MESH":
            o.modifiers.clear()
            o.data = me
        else:  # a curve can't hold a mesh: something else takes its place
            n = bpy.data.objects.new(o.name, me)
            for c in o.users_collection:
                c.objects.link(n)
            n.matrix_world = o.matrix_world.copy()
            was[id(o)] = [n]
            shop.keep = getattr(shop, "keep", []) + [o]
    for o in getattr(shop, "keep", []):
        o.hide_render = o.hide_viewport = True
    shop.wall = wall
    log(f"paper: {len(todo)} pieces cut, {len(done)} of them different")


def _sharp_eyes(s, shop):
    """The focus was on the middle of an eyeball. On a cut disc the lens has to be on the disc itself."""
    target = s.cam.data.dof.focus_object if s.cam else None
    irises = [i for p in s.people for i in getattr(p, "irises", [])]
    if not target or not irises:
        return
    sc = bpy.context.scene
    now = sc.frame_current
    sc.frame_set(s.frames)
    at, eye = target.matrix_world.translation.copy(), s.cam.matrix_world.translation.copy()
    near = min(irises, key=lambda i: (i - at).length)
    if (near - at).length < 0.06:
        target.delta_location = (eye - at).normalized() * max(0.0, (at - eye).length - (near - eye).length)
    sc.frame_set(now)


# ---- trees, land, water, clouds ------------------------------------------------------------------
def _lit_rooms(me, house, new, shop):
    """The windows of a house: dark sheets behind the openings, and by night some with somebody at home."""
    for i in house:
        new[i] = card("#3C5561", shop.grain, 0.0001, wear=0.0)
    share, room = {"day": 0.0, "cold": 0.0, "late sun": 0.12}.get(shop.mood, 0.38), me.attributes.get("room")
    if not share or not room or room.domain != "FACE":
        return
    new.append(glow("#F3C98B", 1.1))
    v = np.empty(len(me.polygons), np.float32)
    room.data.foreach_get("value", v)
    for p, on in zip(me.polygons, (v < share).tolist()):
        if on and p.material_index in house:
            p.material_index = len(new) - 1


def _tree(kind, seed):
    """A tree one unit tall. A conifer is a stack of folded cones, a broadleaf a few folded lumps on a trunk."""
    r = core.rng(seed, "paper tree")
    bm = bmesh.new()

    def add(make, mat, at=(0, 0, 0), **k):
        got = make(bm, **k)["verts"]
        turn_ = Matrix.Rotation(r.uniform(0, 6.3), 4, "Z")
        bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ turn_, verts=got)
        for f in {f for v in got for f in v.link_faces}:
            f.material_index = mat

    if kind == "conifer":
        add(bmesh.ops.create_cone, 1, (0, 0, 0.08), cap_ends=True, segments=6, radius1=0.022, radius2=0.018, depth=0.18)
        for i in range(4):
            t = i / 4
            add(bmesh.ops.create_cone, 0, (0, 0, 0.29 + 0.19 * i), cap_ends=True, segments=8, radius1=0.21 * (1 - 0.72 * t), radius2=0.01, depth=0.34 - 0.045 * i)
    else:
        add(bmesh.ops.create_cone, 1, (0, 0, 0.18), cap_ends=True, segments=6, radius1=0.026, radius2=0.016, depth=0.38)
        for x, y, z, q in ((0, 0, 0.66, 0.30), (0.17, 0.05, 0.55, 0.20), (-0.16, -0.06, 0.57, 0.21), (0.03, -0.14, 0.80, 0.18)):
            before = len(bm.verts)
            add(bmesh.ops.create_icosphere, 0, (x, y, z), subdivisions=1, radius=q)
            bm.verts.ensure_lookup_table()
            for v in bm.verts[before:]:
                v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * 0.12 * q
    me = bpy.data.meshes.new("Paper tree")
    bm.to_mesh(me)
    bm.free()
    return flat(me)


def _nature(s, spec, shop):
    place = spec.get("place", "")
    sc = bpy.context.scene
    greens = {"conifer": ("#3C5140", "#48604A", "#2F4A45"), "broadleaf": ("#5F7355", "#8E9C7C", "#6F8250")}
    for i, o in enumerate([o for o in bpy.data.objects if o.type == "MESH"]):
        kind = o.data.name.split(" ")[0].lower()
        if kind in greens and any(m and m.name.startswith("leaf") for m in o.data.materials):
            tall = max((v.co.z for v in o.data.vertices), default=1.0)
            me = _tree(kind, i)
            me.transform(Matrix.Scale(tall, 4))
            me.materials.append(card(greens[kind][i % 3], shop.grain, shop.edge))
            me.materials.append(card("#5B4636", shop.grain, shop.edge))
            o.data = me
            o["cut"] = True
        elif kind == "tuft":
            me = few(o.data.copy(), 60)
            me.materials.clear()
            me.materials.append(card(("#8E9C7C", "#C9B27C")[i % 2], shop.grain, shop.edge, wear=0.0))
            o.data, o["cut"] = me, True
    for o in [o for o in sc.objects if o.name.startswith("Terrain") and o.type == "MESH"]:
        _land(o, place.split(" ")[-1] if place.startswith("land") else "mountains", shop)
    for o in [o for o in sc.objects if o.name.split(".")[0] in ("Sea", "Water")]:
        _sea(o, shop, o.name.startswith("Sea"))
    puffs = [o for o in sc.objects if o.name.startswith("Cloud")]
    for i, o in enumerate(puffs):
        _cloud(o.location.copy(), max(o.scale) * 1.0, shop, i)
        bpy.data.objects.remove(o)
    if place in ("open", "street", "farm", "apron") or place.startswith("land"):
        way = Vector((shop.way.x, shop.way.y, 0)).normalized()
        side = Vector((way.y, -way.x, 0))
        r = core.rng(spec.get("seed", 0), "paper clouds")
        far = max(260.0, 30 * shop.far)
        if shop.mood in ("day", "late sun", "cold"):
            for i in range(6):
                x = (i - 2.5) / 2.5 * far * 0.62 + r.uniform(-0.08, 0.08) * far
                _cloud(Vector(shop.eye) + way * far * r.uniform(0.9, 1.2) + side * x + Vector((0, 0, far * r.uniform(0.13, 0.34))), far * r.uniform(0.045, 0.085), shop, i)


def _land(o, kind, shop):
    """Folded paper hills: the flat ground, the slopes and the tops each from their own sheet."""
    me = o.data
    n = int(round(math.sqrt(len(me.vertices))))
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    q = v.reshape(-1, 3)
    if n * n != len(q):
        me = few(me.copy(), 9000)
    else:
        # Folds as large as they look: small ones where the camera is, large ones on the horizon.
        q = q.reshape(n, n, 3)
        across = abs(q[0, -1, 0] - q[0, 0, 0]) > abs(q[-1, 0, 0] - q[0, 0, 0])
        q = q if across else q.transpose(1, 0, 2)
        x0, x1, y0, y1 = float(q[0, 0, 0]), float(q[0, -1, 0]), float(q[0, 0, 1]), float(q[-1, 0, 1])
        c, r, unit = o.matrix_world.inverted() @ Vector(shop.at), core.rng(5, "land"), max(0.3, shop.wide / 12)

        def line(at, lo, hi):
            lo, hi = min(lo, hi), max(lo, hi)
            xs = [at + math.copysign((math.exp(abs(i) / 14) - 1) * 14 * unit, i) for i in range(-130, 131)]
            return [lo, *(x for x in xs if lo + unit < x < hi - unit), hi]

        def height(x, y):
            i, j = (x - x0) / (x1 - x0) * (n - 1), (y - y0) / (y1 - y0) * (n - 1)
            i, j = min(max(i, 0), n - 1.001), min(max(j, 0), n - 1.001)
            a, b = int(i), int(j)
            i, j = i - a, j - b
            return float((q[b, a, 2] * (1 - i) + q[b, a + 1, 2] * i) * (1 - j) + (q[b + 1, a, 2] * (1 - i) + q[b + 1, a + 1, 2] * i) * j)

        X, Y = line(c.x, x0, x1), line(c.y, y0, y1)
        P, F, w = [], [], len(X)
        for j, y in enumerate(Y):
            for i, x in enumerate(X):
                if 0 < i < w - 1 and 0 < j < len(Y) - 1:
                    x += r.uniform(-0.3, 0.3) * min(X[i + 1] - X[i], X[i] - X[i - 1])
                    y_ = y + r.uniform(-0.3, 0.3) * min(Y[j + 1] - Y[j], Y[j] - Y[j - 1])
                else:
                    y_ = y
                P.append((x, y_, height(x, y_) + (r.uniform(-0.05, 0.05) * unit if math.hypot(x - c.x, y_ - c.y) > 2.5 * unit else 0)))
        for j in range(len(Y) - 1):
            for i in range(w - 1):
                a, b, d, e = j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i
                F += [(a, b, d), (a, d, e)] if (i + j) % 2 else [(a, b, e), (b, d, e)]
        me = bpy.data.meshes.new("Paper land")
        me.from_pydata(P, [], F)
        me = flat(me)
    z = v.reshape(-1, 3)[:, 2]
    low, high = float(np.percentile(z, 5)), float(np.percentile(z, 99.5))
    a, b, c = LAND.get(kind, LAND["mountains"])
    me.materials.clear()
    wide = max(shop.edge, 0.0009 * shop.wide)
    for h in (a, cards.shade(a, 0.90), b, cards.shade(b, 1.14), c):
        me.materials.append(card(h, shop.grain, wide, wear=0.35))
    for p in me.polygons:
        t = (p.center.z - low) / max(1e-6, high - low)
        steep = p.normal.z < 0.74
        near_ = math.hypot(p.center.x, p.center.y) / 6 + 1.5 * shop.wide
        patch = noise.noise(Vector((p.center.x, p.center.y, 0)) / near_ * 2.2 + Vector((7.3, 1.9, 0))) > 0.12  # wide sheets laid over one another
        p.material_index = (4 if t > 0.62 and p.normal.z > 0.55 and kind in ("mountains", "lake") else (2 if p.index % 3 else 3) if steep else (4 if t > 0.75 else 1 if patch else 0))
    o.data, o["cut"] = me, True


def _sea(o, shop, waves):
    """Water as creased sheets of blue and green, finer near the camera, with crests of white."""
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    c, r, n = shop.at, core.rng(3, "sea"), 110
    unit = max(0.35, shop.wide / 26)
    xs = [math.copysign((math.exp(abs(i) / 16) - 1) * 16 * unit, i) for i in range(-n, n + 1)]
    xs = [x for x in xs if abs(x) < 12000]
    tall = min(0.9, 0.05 * shop.wide) if waves else 0.012 * unit

    def up(x, y):
        return tall * (0.6 * math.sin(x * 0.21 / unit + 0.6 * math.sin(y * 0.11 / unit)) + 0.5 * math.sin((x * 0.13 + y * 0.31) / unit) + 0.35 * r.uniform(-1, 1))

    V = [(c.x + x + 0.25 * unit * r.uniform(-1, 1), c.y + y + 0.25 * unit * r.uniform(-1, 1), up(x, y)) for y in xs for x in xs]
    m, F = len(xs), []
    for j in range(m - 1):
        for i in range(m - 1):
            a, b, d, e = j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i
            F += [(a, b, d), (a, d, e)] if (i + j) % 2 else [(a, b, e), (b, d, e)]
    me = bpy.data.meshes.new("Paper sea")
    me.from_pydata(V, [], F)
    for h in ("#1B5866", "#2B6D7A", "#3F8390", SHEET):
        me.materials.append(card(h, shop.grain, 0.05 * unit, wear=0.25))
    for p in me.polygons:
        z = p.center.z / max(tall, 1e-6)
        p.material_index = 3 if waves and z > 1.08 else 0 if z < -0.1 else 1 if z < 0.45 else 2
    me = flat(me)
    if o.type == "MESH":
        o.location, o.scale = (0, 0, o.location.z), (1, 1, 1)
        o.data = me
    o["cut"] = True


def _cloud(at, size, shop, i):
    """Two sheets cut round a few circles, one before the other, facing the camera."""
    r = core.rng(i, "cloud sheet")
    face = Vector((shop.eye.x - at.x, shop.eye.y - at.y, 0)).normalized()
    for k, (c, z) in enumerate(((CREAM, 0.0), (SHEET, 0.10))):
        bumps = [(x * 0.42 * size, (0.26 + 0.30 * (1 - abs(x) / 2.6)) * size * r.uniform(0.85, 1.15)) for x in (-2, -1, 0, 1, 2)]
        top = []
        for j in range(61):
            x = (-1.32 + 2.64 * j / 60) * size
            y = max((math.sqrt(q * q - (x - b) ** 2) for b, q in bumps if abs(x - b) < q), default=0.0)
            if y > 0:
                top.append((x * (1 - 0.18 * k), y * (1 - 0.30 * k)))
        o = plate("Paper cloud", [*top, (top[-1][0], -0.05 * size), (top[0][0], -0.05 * size)], 0.02 * size, card(c, shop.grain * 0.5, 0.01 * size, lit=0.25), at + face * z * size, (math.pi / 2, 0, math.atan2(face.x, -face.y)))
        o["cut"] = True
        o.visible_shadow = False


# ---- backdrops -----------------------------------------------------------------------------------
def _torn(width, height, seed, foot, rough=1.0):
    r, pts, x = core.rng(seed, "torn"), [], -width / 2
    while x < width / 2:
        u = x / width * 14
        pts.append((x, height * (1 + 0.05 * math.sin(1.7 * u + seed) + 0.022 * math.sin(5.3 * u + 2 * seed)) + r.uniform(-1, 1) * 0.0006 * width * rough))
        x += width * r.uniform(0.0008, 0.0026)
    return [*pts, (width / 2, foot), (-width / 2, foot)]


def _backdrop(s, shop):
    """Behind whatever stands on the stage: sheets of the chapter's paper, torn along the top, one behind the other."""
    wall = cards.ground(shop.tone, shop.main())
    objs = [o for t in s.things.values() for o in t.objs] + [o for p in s.people for o in p.everything()]
    lo, hi = core.bbox(objs)
    t, view = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0)), Vector((shop.at.x - shop.eye.x, shop.at.y - shop.eye.y, 0))
    view = view.normalized() if view.length > 1e-3 else Vector((0, 1, 0))
    deep = max((Vector(((lo, hi)[i].x, (lo, hi)[j].y, 0)) - t).dot(view) for i in (0, 1) for j in (0, 1))
    big = max(hi.z - max(0, lo.z), 0.6 * max(hi.x - lo.x, hi.y - lo.y), 0.05)
    turned = math.atan2(-view.x, view.y)
    far = max(Vector((e.x - t.x, e.y - t.y, 0)).length for e in shop.eyes)
    size = 6 * (far + 4 * big)
    new_floor = plate("Paper floor", rect(-size, -size, size, size), 0.01 * big, card(cards.shade(wall, 0.92), shop.grain, shop.edge), (t.x, t.y, -0.005 * big))
    new_floor["cut"] = True
    top = hi.z
    if s.people:
        top = max(p.head().z for p in s.people)
    for i, (depth, high, k) in enumerate(((0.45, 0.34, 1.42), (0.85, 0.66, 1.22), (1.35, 0.0, 1.0))):
        away = deep + depth * big
        w = 2.6 * (far + away) / shop.k
        h = top * high if high else max(4 * big, 1.2 * w)
        at = t + view * away
        c = cards.shade(wall, k)
        for back, extra, color, thick in ((0.0, 0.0, c, 0.006), (0.010, 0.0022, CORE, 0.004)):  # the pale core of the sheet shows along the tear
            o = plate("Torn sheet", _torn(w, h + extra * w, 3 + i, -0.1 * big, 1.0 + back * 90), thick * big, card(color, shop.grain, 0.0006 * w, wear=0.5 if not back else 0), at + view * back * big, (math.pi / 2, 0, turned))
            o["cut"] = True


def _outside(st, shop):
    """What one sees through a window: a paper town in the sky's colour. High or frosted panes are tracing paper."""
    night = shop.mood in ("lamp light", "cold", "teal and amber", "red", "red and blue")
    walls = {}
    for c, size, inward in st.windows:
        walls.setdefault(tuple(round(v) for v in inward), []).append((Vector(c), size))
    for way, ws in walls.items():
        inward = Vector(way)
        along = Vector((-inward.y, inward.x, 0))
        if along.length < 0.5:
            continue
        mid = sum((c for c, _ in ws), Vector()) / len(ws)
        half = max(abs((c - mid).dot(along)) + w / 2 for c, (w, _) in ws) + 3.5
        sill, top = min(c.z - h / 2 for c, (_, h) in ws), max(c.z + h / 2 for c, (_, h) in ws)
        rot = (math.pi / 2, 0, math.atan2(along.y, along.x))
        sky = "#1D3246" if night else LIGHT[shop.mood][6] if shop.mood == "late sun" else "#F3E3C2"
        behind = plate("Paper sky", rect(-half, -1, half, top + 3), 0.01, glow(sky, 0.8 if night else 1.15), mid - inward * 2.6 - Vector((0, 0, mid.z)), rot)
        behind["cut"] = True
        behind.visible_diffuse = behind.visible_shadow = False
        if sill > 1.7:
            continue
        r = core.rng(int(abs(way[0]) * 3 + abs(way[1])), "paper town")
        tones = ("#27415A", "#22384D", "#1E3042") if night else ("#B9774A", "#D9A871", "#EBCB9A")
        for i, c in enumerate(tones):
            x, pts, lit = -half, [(-half, -1)], []
            while x < half:
                w, h = r.uniform(0.22, 0.55), sill + (top - sill) * (0.12 + 0.17 * i) + r.uniform(-0.16, 0.36)
                pts += [(x, h), (min(half, x + w), h)]
                lit += [rect(x + 0.05 + a * 0.085, h - 0.14 - b * 0.15, x + 0.092 + a * 0.085, h - 0.065 - b * 0.15) for a in range(int((w - 0.08) / 0.085)) for b in range(6) if x + w < half and r.random() < (0.28 if night else 0.6)]
                x += w
            o = plate("Paper town", [*pts, (half, -1)], 0.02, card(c, 0.8, 0.005, lit=0.45), mid - inward * (0.7 + 0.5 * i) - Vector((0, 0, mid.z)), rot, lit)
            o["cut"] = True
            if night:  # warm rooms behind the holes
                g = plate("Paper rooms", rect(-half, -1, half, sill + (top - sill) * (0.05 + 0.17 * i)), 0.004, glow("#FFC872", 1.1), mid - inward * (0.76 + 0.5 * i) - Vector((0, 0, mid.z)), rot)
                g["cut"] = True


# ---- light ---------------------------------------------------------------------------------------
def _lights(s, spec, shop):
    """One soft lamp from the upper left of the picture, a wide weak one from the right, and one on what is behind.
    Powers are in what arrives (watts a square metre), so a coin and a street are lit alike."""
    key, fill, air_, k_key, k_fill, k_air, sky = LIGHT[shop.mood]
    place, how = spec.get("place", "studio"), (spec.get("camera") or {}).get("light")
    st = getattr(s, "set", None)
    room = st is not None and place not in ("studio", "model", "open", "street", "farm", "apron", "air", "city") and not place.startswith("land")
    t, eye = Vector(shop.at), Vector(shop.eye)
    if s.people and any(o in p.everything() for p in s.people for o in getattr(s, "own", []) or []):
        t.z = max(t.z, min((p.head() for p in s.people), key=lambda h: (h - t).length).z - 0.15)
    view = Vector((t.x - eye.x, t.y - eye.y, 0))
    view = view.normalized() if view.length > 1e-3 else Vector((0, 1, 0))
    side = Vector((view.y, -view.x, 0))  # to the right of the picture
    d = max(0.9 * (t - eye).length, 1.3 * max(shop.size), 0.3)
    _world(air_, k_air, sky)
    lamps = []

    def at(right, up, back, far):
        p = t + (side * right + Vector((0, 0, up)) - view * back).normalized() * far
        if room:
            w, l, h = st.size
            mx, my = min(1.2, w / 5), min(1.2, l / 5)  # close to a wall it would burn a hole in it
            p.x, p.y, p.z = max(mx - w / 2, min(w / 2 - mx, p.x)), max(-l / 2 - 2.0, min(l / 2 - my, p.y)), min(h - 0.2, p.z)
        return p

    def lamp(name, p, to, much, size, color):
        far = (Vector(to) - p).length
        o = light.lamp("AREA", name, p, to, much * math.pi * far * far, size * far, color)
        lamps.append(o)
        return o

    if not room and place not in ("studio", "model", "assembly"):  # the open air: the sun is the lamp
        way = (view * 0.55 + side * 0.75 + Vector((0, 0, -0.80 if shop.mood != "late sun" else -0.42))).normalized()
        if how == "silhouette":
            way = (-view * 0.8 + side * 0.4 + Vector((0, 0, -0.45))).normalized()
        elif place in ("city", "street"):  # between houses: from where it reaches the street
            for a, b, c in ((0.55, 0.75, -0.80), (0.55, -0.75, -0.80), (0.8, 0.1, -0.9), (-0.5, 0.7, -0.9), (-0.5, -0.7, -0.9), (0.3, 0.3, -1.6), (-0.3, -0.3, -1.6), (0.05, 0.05, -1)):
                way = (view * a + side * b + Vector((0, 0, c))).normalized()
                if sc_ray(t - way * 1.2 * max(1.0, max(shop.size)), -way) is None:
                    break
            _world(air_, k_air * 2.2, sky)
        night = shop.mood not in ("day", "late sun", "cold")
        lamps.append(light.lamp("SUN", "Key", t - way * 50, t, (1.5 if night else 3.0 if shop.mood != "cold" else 2.2), 1.6, "#C9D6E8" if night else key))
        lamp("Fill", at(0.9, 0.35, 0.8, d), t, 1.5, 0.6, fill)
    else:
        dim = 0.05 if how == "silhouette" else 1.0
        lamp("Key", _free(s, shop, t, [at(*w, d) for w in ((-0.62, 0.72, 0.85), (-0.85, 0.55, 0.55), (-0.35, 0.60, 1.0), (0.62, 0.72, 0.85), (-0.95, 0.35, 0.25), (0.85, 0.50, 0.55), (-0.30, 0.22, 1.0), (0.45, 0.16, 1.0))]), t, k_key * dim, 0.17, key)
        lamp("Fill", at(0.95, 0.30, 0.70, d), t, k_fill * (0.15 if dim < 1 else 0.75), 0.6, fill)
        # From behind, over the shoulder: a lit edge that lifts a dark suit or a black machine off what is behind it.
        lamp("Rim", _free(s, shop, t, [at(*w, d) for w in ((0.60, 0.85, -0.80), (-0.60, 0.85, -0.80), (0.90, 0.70, -0.40), (-0.90, 0.70, -0.40), (0.25, 1.0, -0.60))]), t, k_key * 0.65, 0.22, "#F4F1EA")
        big = max(shop.size.z, 0.5 * max(shop.size.x, shop.size.y), 0.05)
        # One on the wall or the sheets behind, from above the left edge: what stands before it stays readable.
        hit = s.cam and sc_ray(t + view * 0.6 * max(shop.size), view)
        gap = min(hit or 2.2 * big, 5 * big)
        p = t + view * gap * 0.25 - side * 0.9 * big + Vector((0, 0, 1.25 * big))
        if room:
            w, l, h = st.size
            mx, my = min(1.2, w / 5), min(1.3, l / 5)
            p.x, p.y, p.z = max(mx - w / 2, min(w / 2 - mx, p.x)), max(-l / 2, min(l / 2 - my, p.y)), min(h - 0.15, p.z)
        lamp("Wash", p, t + view * (gap + 0.4 * big), 7.0 if how == "silhouette" else 1.7 if shop.mood == "day" else 2.2, 0.45, "#FFE3B8" if how == "silhouette" else key)
        if room and max(st.size[:2]) > 11 and how != "silhouette":  # a hall goes on behind the subject, and is not a black hole
            w, l, h = st.size
            q = t + view * min(9.0, 0.45 * max(w, l))
            q = Vector((max(1.5 - w / 2, min(w / 2 - 1.5, q.x)), max(1.5 - l / 2, min(l / 2 - 1.5, q.y)), h - 0.5))
            lamp("Hall", q, t + view * min(12.0, 0.6 * max(w, l)) + Vector((0, 0, 0.5)), 3.2, 0.6, key)
        if how == "silhouette":
            bpy.context.scene.world.node_tree.nodes["Air"].inputs[1].default_value *= 0.25
            s.low_key = True
        else:
            s.low_key = False
    for o in bpy.data.objects:
        if o.type == "LIGHT" and o.name.startswith("Practical"):
            o.data.energy *= 0.35  # it gives a warm pool, not the colour of the whole room
            o.data.color = [0.45 * c + 0.55 for c in o.data.color]
    if how == "comes up":  # a cut shape before a lit sheet, then a face
        for o in lamps:
            if o.name.startswith(("Key", "Fill")):
                e, n = o.data.energy, s.frames
                for f, k in ((1, 0.03), (1 + round(n * 0.12), 0.03), (1 + round(n * 0.42), 1.0)):
                    o.data.energy = e * k
                    o.data.keyframe_insert("energy", frame=f)
        a = bpy.context.scene.world.node_tree.nodes["Air"].inputs[1]
        full = a.default_value
        for f, k in ((1, 0.22), (1 + round(s.frames * 0.12), 0.22), (1 + round(s.frames * 0.42), 1.0)):
            a.default_value = full * k
            a.keyframe_insert("default_value", frame=f)


def _free(s, shop, t, places):
    """The first of these places for a lamp from which the subject is not in the shadow of something else."""
    dg, own = bpy.context.evaluated_depsgraph_get(), {o.name for o in getattr(s, "own", None) or []}
    pts = [t + Vector((x, y, z)) for x, y, z in ((0, 0, 0.45 * shop.size.z), (0.3 * shop.size.x, 0, 0.3 * shop.size.z), (-0.3 * shop.size.x, 0, 0.3 * shop.size.z), (0, 0.3 * shop.size.y, 0.4 * shop.size.z), (0, -0.3 * shop.size.y, 0.4 * shop.size.z))]
    best = None
    for p in places:
        clear = 0
        for q in pts:
            ok, _hit, _n, _i, o, _m = bpy.context.scene.ray_cast(dg, p, (q - p).normalized(), distance=(q - p).length)
            clear += not ok or o.name in own or (_hit - p).length > 0.96 * (q - p).length
        if best is None or clear > best[0]:
            best = (clear, p)
        if clear == len(pts):
            break
    return best[1]


def sc_ray(p, way):
    """How far it is from a point to whatever stands that way, or None."""
    ok, q, *_ = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), p, way, distance=1000)
    return (q - p).length if ok else None


def _world(color, power, seen):
    """The light of the air, and behind everything a sheet of the sky's colour with paper in it."""
    w = bpy.data.worlds.new("Paper world")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = mt.Net(w.node_tree)
    n.t.nodes.clear()
    co = n.n("ShaderNodeTexCoord").outputs["Generated"]
    grain = n.math("ADD", n.math("MULTIPLY", n.noise(co, 260, 6, 0.85), 0.30), n.math("MULTIPLY", n.noise(co, 5, 4), 0.25))
    sky = n.n("ShaderNodeHueSaturation", Color=lin(seen), Value=n.math("ADD", grain, 0.72))
    lit, look = n.n("ShaderNodeBackground", Color=lin(color), Strength=power), n.n("ShaderNodeBackground", Strength=1.0)
    lit.name = "Air"
    n.put(look.inputs[0], sky.outputs[0])
    mix = n.t.nodes.new("ShaderNodeMixShader")
    n.put(mix.inputs[0], n.n("ShaderNodeLightPath").outputs["Is Camera Ray"])
    n.put(mix.inputs[1], lit.outputs[0])
    n.put(mix.inputs[2], look.outputs[0])
    n.put(n.t.nodes.new("ShaderNodeOutputWorld").inputs[0], mix.outputs[0])
