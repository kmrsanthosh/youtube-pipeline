"""The material library: photographed surfaces and procedural ones, all with wear.

Three layers make a surface read as real at a glance: colour that is not one flat value,
roughness that varies (this is what a moving light shows), and history: worn edges, grime in the
corners, dust on what faces up. `photo()` starts from a scanned CC0 texture at its true size;
the rest are built from noise. `finish()` adds the history to either.
"""
import bpy

from . import assets
from .core import lin

RES = "2k"
_cache = {}


def reset(res="2k"):
    global RES
    RES = res
    _cache.clear()


class Net:
    """A shorter way to write node trees: values, colours, sockets and nodes can be mixed freely."""

    def __init__(self, tree):
        self.t = tree

    def n(self, kind, props=None, **inputs):
        node = self.t.nodes.new(kind)
        for k, v in (props or {}).items():
            setattr(node, k, v)
        for k, v in inputs.items():
            self.put(node.inputs[k.replace("_", " ")] if k.replace("_", " ") in node.inputs else node.inputs[int(k[1:])], v)
        return node

    def put(self, sock, v):
        if v is None:
            return
        if isinstance(v, bpy.types.Node):
            v = next(o for o in v.outputs if o.enabled)
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            if sock.type == "RGBA":
                v = (v, v, v, 1.0) if isinstance(v, (int, float)) else lin(v)
            sock.default_value = v

    def math(self, op, a, b=0.0, c=None, clamp=False):
        m = self.t.nodes.new("ShaderNodeMath")
        m.operation, m.use_clamp = op, clamp
        self.put(m.inputs[0], a)
        self.put(m.inputs[1], b)
        if c is not None:
            self.put(m.inputs[2], c)
        return m.outputs[0]

    def mix(self, f, a, b, blend="MIX"):
        m = self.t.nodes.new("ShaderNodeMix")
        m.data_type, m.blend_type = "RGBA", blend
        self.put(m.inputs[0], f)
        self.put(m.inputs[6], a)
        self.put(m.inputs[7], b)
        return m.outputs[2]

    def ramp(self, f, lo, hi, a=0.0, b=1.0):
        """Maps lo..hi of f to a..b, smoothly and clamped."""
        m = self.t.nodes.new("ShaderNodeMapRange")
        m.interpolation_type = "SMOOTHSTEP"
        for i, v in enumerate((f, lo, hi, a, b)):
            self.put(m.inputs[i], v)
        return m.outputs[0]

    def noise(self, vec, scale, detail=6.0, rough=0.55, distort=0.0):
        n = self.n("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=rough, Distortion=distort)
        self.put(n.inputs["Vector"], vec)
        return n.outputs[0]

    def objvec(self, sx=1.0, sy=1.0, sz=1.0):
        c = self.t.nodes.new("ShaderNodeTexCoord")
        m = self.n("ShaderNodeMapping", Vector=c.outputs["Object"])
        m.inputs["Scale"].default_value = (sx, sy, sz)
        return m.outputs[0]

    def bump(self, height, strength=0.2, dist=0.01, normal=None):
        b = self.n("ShaderNodeBump", Strength=strength, Distance=dist, Height=height)
        self.put(b.inputs["Normal"], normal)
        return b.outputs[0]


def blank(name):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    n = Net(m.node_tree)
    return m, n, m.node_tree.nodes["Principled BSDF"]


def cached(fn):
    def go(*a, **k):
        key = (fn.__name__, repr(a), repr(sorted(k.items())))
        if key not in _cache or _cache[key].name not in bpy.data.materials:
            _cache[key] = fn(*a, **k)
        return _cache[key]

    go.__name__ = fn.__name__
    go.__doc__ = fn.__doc__
    return go


def finish(n, bsdf, color, rough, normal, edge=0.0, edge_color="#B9B4AA", grime=0.0, dust=0.0, seed=0.0):
    """Adds history to a surface: worn edges, grime where air does not reach, dust on top."""
    vec = n.objvec()
    if grime:
        ao = n.n("ShaderNodeAmbientOcclusion", {"samples": 6}, Distance=0.35)
        dirt = n.math("MULTIPLY", n.ramp(ao.outputs["AO"], 0.95, 0.25), n.ramp(n.noise(vec, 5 + seed, 8, 0.65), 0.3, 0.65))
        dirt = n.math("MULTIPLY", dirt, grime)
        color = n.mix(dirt, color, "#1C1712")
        rough = n.math("ADD", rough, n.math("MULTIPLY", dirt, 0.3), clamp=True)
    if edge:
        bev = n.n("ShaderNodeBevel", {"samples": 4}, Radius=0.012)
        geo = n.t.nodes.new("ShaderNodeNewGeometry")
        dot = n.n("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"})
        n.put(dot.inputs[0], bev.outputs[0])
        n.put(dot.inputs[1], geo.outputs["Normal"])
        near = n.ramp(dot.outputs["Value"], 0.995, 0.86)
        worn = n.math("MULTIPLY", near, n.ramp(n.noise(vec, 14, 9, 0.7), 0.62 - edge * 0.35, 0.72 - edge * 0.2))
        color = n.mix(worn, color, edge_color)
        rough = n.math("SUBTRACT", rough, n.math("MULTIPLY", worn, 0.12), clamp=True)
    if dust:
        geo = n.t.nodes.new("ShaderNodeNewGeometry")
        up = n.n("ShaderNodeSeparateXYZ", Vector=geo.outputs["Normal"])
        d = n.math("MULTIPLY", n.ramp(up.outputs[2], 0.55, 0.95), n.ramp(n.noise(vec, 9, 8, 0.7), 0.35, 0.75))
        d = n.math("MULTIPLY", d, dust)
        color = n.mix(d, color, "#A89F90")
        rough = n.math("ADD", rough, n.math("MULTIPLY", d, 0.4), clamp=True)
    n.put(bsdf.inputs["Base Color"], color)
    n.put(bsdf.inputs["Roughness"], rough)
    if normal is not None:
        n.put(bsdf.inputs["Normal"], normal)


def _img(n, path, uv, color=False):
    im = bpy.data.images.load(path, check_existing=True)
    if not color:
        im.colorspace_settings.name = "Non-Color"
    t = n.n("ShaderNodeTexImage", Vector=uv)
    t.image = im
    return t.outputs[0]


@cached
def photo(name, scale=1.0, tint=None, tint_amount=0.6, bright=1.0, sat=1.0, rough=1.0, bump=1.0, wet=0.0, edge=0.0, grime=0.0, dust=0.0, fallback="#8A8378", object_space=False):
    """A scanned Poly Haven surface at its real size (mesh UVs are in metres), varied over large
    distances so the tile never shows. wet: 0..1 adds a film of water with puddles."""
    m, n, b = blank(name)
    files = assets.texture_files(name, RES)
    if not files or "diff" not in files:
        vec = n.objvec()
        c = n.mix(n.ramp(n.noise(vec, 3, 10, 0.65), 0.3, 0.7), fallback, tuple(x * 0.6 for x in lin(fallback)[:3]))
        finish(n, b, c, 0.75, n.bump(n.noise(vec, 40, 8), 0.2), edge, "#B9B4AA", grime, dust)
        return m
    uvn = n.t.nodes.new("ShaderNodeTexCoord")
    src = uvn.outputs["Object" if object_space else "UV"]
    s = 1 / (files["size"] * scale)
    mp = n.n("ShaderNodeMapping", Vector=src)
    mp.inputs["Scale"].default_value = (s, s, s)
    uv = mp.outputs[0]
    # A second, turned and shifted copy blended in by large soft noise hides the repeat.
    mp2 = n.n("ShaderNodeMapping", Vector=src)
    mp2.inputs["Scale"].default_value = (s, s, s)
    mp2.inputs["Location"].default_value = (0.37, 0.61, 0)
    big = n.noise(n.objvec(), 0.45 / max(0.3, files["size"] * scale / 2), 3)
    k = n.ramp(big, 0.47, 0.56)
    col = n.mix(k, _img(n, files["diff"], uv, True), _img(n, files["diff"], mp2.outputs[0], True))
    if tint:
        col = n.mix(tint_amount, col, n.mix(1.0, col, tint, "MULTIPLY"))
        bright = bright * (1 + tint_amount * 0.9)
    hs = n.n("ShaderNodeHueSaturation", Saturation=sat, Value=bright, Color=col)
    shade = n.ramp(n.noise(n.objvec(), 0.9, 5), 0.25, 0.75, 0.86, 1.08)
    col = n.mix(1.0, hs.outputs[0], n.n("ShaderNodeCombineColor", Red=shade, Green=shade, Blue=shade), "MULTIPLY")
    r = n.mix(k, _img(n, files["rough"], uv), _img(n, files["rough"], mp2.outputs[0])) if "rough" in files else 0.7
    r = n.math("MULTIPLY", r, rough, clamp=True)
    nor = None
    if "nor" in files:
        nm = n.n("ShaderNodeNormalMap", Strength=bump, Color=n.mix(k, _img(n, files["nor"], uv), _img(n, files["nor"], mp2.outputs[0])))
        nor = nm.outputs[0]
    if "metal" in files:
        n.put(b.inputs["Metallic"], _img(n, files["metal"], uv))
    if wet:
        pud = n.ramp(n.noise(n.objvec(), 0.55, 5, 0.6), 0.62 - wet * 0.22, 0.7 - wet * 0.16)
        col = n.mix(n.math("ADD", n.math("MULTIPLY", pud, 0.55), 0.35 * wet), col, "#050505")
        r = n.mix(pud, n.math("MULTIPLY", r, 1 - 0.45 * wet), 0.03)
        flat = n.t.nodes.new("ShaderNodeNewGeometry")
        nor = n.mix(pud, nor, flat.outputs["Normal"]) if nor is not None else None
    finish(n, b, col, r, nor, edge, "#B9B4AA", grime, dust)
    return m


@cached
def paint(color="#64819A", rough=0.45, edge=0.35, under="#7C7A75", grime=0.4, dust=0.15, coat=0.0, metal=0.0, peel=0.12):
    """Painted metal or wood: faint orange peel, chipped to what is under it at the edges."""
    m, n, b = blank("paint")
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 2.2, 7, 0.6), 0.25, 0.8, 0, 0.35), color, tuple(x * 0.72 for x in lin(color)[:3]))
    r = n.ramp(n.noise(v, 7, 8, 0.65), 0.2, 0.8, max(0.04, rough - 0.12), min(1, rough + 0.14))
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.06
    finish(n, b, c, r, n.bump(n.noise(v, 160, 3), peel, 0.002), edge, under, grime, dust)
    return m


@cached
def wall_paint(color="#CDBF9F", age=0.3):
    """Emulsion on a plastered wall: the roller's fine grain, a hand's unevenness, a little yellowing with age."""
    m, n, b = blank("wall paint")
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 0.55, 5, 0.6), 0.3, 0.75, 0, 0.25 + 0.4 * age), color, tuple(x * k for x, k in zip(lin(color)[:3], (0.84, 0.80, 0.72))))
    c = n.mix(n.ramp(n.noise(v, 14, 4), 0.35, 0.7, 0, 0.10), c, tuple(x * 0.8 for x in lin(color)[:3]))
    nor = n.bump(n.noise(v, 2.6, 3), 0.10, 0.01)
    finish(n, b, c, n.ramp(n.noise(v, 6, 5), 0.3, 0.7, 0.62, 0.78), n.bump(n.noise(v, 420, 2), 0.12, 0.0006, nor), 0.0, "#888888", 0.12 * age, 0.0)
    return m


@cached
def wall_tiles(color="#DAD8CE", wide=0.15, high=0.075):
    """Glazed wall tiles laid like bricks, in grey grout."""
    m, n, b = blank("wall tiles")
    uv = n.t.nodes.new("ShaderNodeTexCoord").outputs["UV"]
    k = lin(color)[:3]
    br = n.n("ShaderNodeTexBrick", Vector=uv, Scale=1.0, Color1=(*k, 1), Color2=(*(0.86 * x for x in k), 1), Mortar=(0.16, 0.155, 0.145, 1), **{"Mortar Size": 0.0025, "Mortar Smooth": 0.3, "Brick Width": wide, "Row Height": high})
    v = n.objvec()
    joint = br.outputs["Fac"]
    nor = n.bump(n.math("SUBTRACT", 1, joint), 0.5, 0.0015, n.bump(n.noise(v, 9, 2), 0.05, 0.004))
    finish(n, b, br.outputs["Color"], n.math("ADD", n.math("MULTIPLY", joint, 0.6), n.ramp(n.noise(v, 7, 5), 0.3, 0.7, 0.08, 0.2)), nor, 0.0, "#888888", 0.15, 0.0)
    return m


@cached
def metal(kind="steel", rough=0.32, brushed=0.0, grime=0.3, dust=0.0, edge=0.0):
    """Bare metal: steel, aluminium, brass, copper, gold, chrome, iron. brushed: 0..1."""
    base = {"steel": "#A7A9AC", "aluminium": "#D5D8DB", "brass": "#C9A227", "copper": "#C97B4A", "gold": "#E2B04A", "chrome": "#E8EAEC", "iron": "#5B5A59", "gunmetal": "#3E4246", "titanium": "#8F8A84"}[kind]
    m, n, b = blank(kind)
    v = n.objvec()
    b.inputs["Metallic"].default_value = 1.0
    c = n.mix(n.ramp(n.noise(v, 4, 7), 0.3, 0.75, 0, 0.4), base, tuple(x * 0.7 for x in lin(base)[:3]))
    smudge = n.ramp(n.noise(v, 6, 9, 0.7, 0.6), 0.35, 0.7, max(0.03, rough - 0.1), rough + 0.16)
    nor = n.bump(n.noise(v, 220, 4), 0.05, 0.001)
    if brushed:
        streak = n.noise(n.objvec(3, 3, 420), 3, 3)
        nor = n.bump(streak, 0.12 * brushed, 0.001)
        b.inputs["Anisotropic"].default_value = 0.6 * brushed
    finish(n, b, c, smudge, nor, edge, "#E8E8E8", grime, dust)
    return m


@cached
def rust(paint_color=None, amount=0.5):
    """Rust eating through paint (or bare iron), with streaks running down from it."""
    m, n, b = blank("rust")
    v = n.objvec()
    patch = n.noise(v, 2.6, 12, 0.68)
    run = n.noise(n.objvec(9, 9, 0.7), 2.0, 6)
    mask = n.ramp(n.math("ADD", n.math("MULTIPLY", patch, 0.75), n.math("MULTIPLY", run, 0.25)), 0.62 - amount * 0.3, 0.68 - amount * 0.24)
    rc = n.mix(n.noise(v, 18, 10, 0.7), "#5A2A12", "#A2572A")
    top = paint_color or "#6B6964"
    n.put(b.inputs["Metallic"], n.math("MULTIPLY", n.math("SUBTRACT", 1.0, mask), 0.0 if paint_color else 0.9))
    c = n.mix(mask, top, rc)
    r = n.ramp(mask, 0, 1, 0.42, 0.92)
    h = n.math("ADD", n.math("MULTIPLY", mask, 0.6), n.math("MULTIPLY", n.noise(v, 50, 8, 0.7), 0.4))
    finish(n, b, c, r, n.bump(h, 0.45, 0.004), 0.0, "#888888", 0.45, 0.0)
    return m


@cached
def plastic(color="#22252A", rough=0.42, grain=0.25, dust=0.12, sss=0.0):
    """Moulded plastic with a fine leather grain and handled patches."""
    m, n, b = blank("plastic")
    v = n.objvec()
    vor = n.n("ShaderNodeTexVoronoi", Scale=620.0, Vector=v)
    r = n.ramp(n.noise(v, 11, 8, 0.7), 0.3, 0.75, max(0.05, rough - 0.1), rough + 0.12)
    b.inputs["Subsurface Weight"].default_value = sss
    finish(n, b, color, r, n.bump(vor.outputs[0], grain, 0.0006), 0.0, "#888888", 0.25, dust)
    return m


@cached
def rubber(color="#16171A", tread=False):
    m, n, b = blank("rubber")
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 8, 8, 0.7), 0.35, 0.8, 0, 0.5), color, "#4A4640")
    b.inputs["Sheen Weight"].default_value = 0.15
    finish(n, b, c, 0.78, n.bump(n.noise(v, 90, 6), 0.25, 0.002), 0.0, "#888888", 0.3, 0.3)
    return m


@cached
def glass(tint="#F2F6F5", rough=0.0, dirt=0.25, thin=True):
    """Window or lamp glass. thin: a single pane that lets light and shadow rays straight through."""
    m, n, b = blank("glass")
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["IOR"].default_value = 1.45
    n.put(b.inputs["Base Color"], tint)
    v = n.objvec()
    n.put(b.inputs["Roughness"], n.ramp(n.noise(v, 3, 9, 0.7), 0.4, 0.8, rough, rough + 0.18 * dirt))
    if thin:
        if "Thin Wall" in b.inputs:
            b.inputs["Thin Wall"].default_value = True
        out = n.t.nodes["Material Output"]
        lp, tr = n.t.nodes.new("ShaderNodeLightPath"), n.n("ShaderNodeBsdfTransparent", Color=tint)
        mx = n.t.nodes.new("ShaderNodeMixShader")
        n.put(mx.inputs[0], n.math("MAXIMUM", lp.outputs["Is Shadow Ray"], lp.outputs["Is Diffuse Ray"]))
        n.put(mx.inputs[1], b.outputs[0])
        n.put(mx.inputs[2], tr.outputs[0])
        n.put(out.inputs["Surface"], mx.outputs[0])
    return m


@cached
def mirror(color="#8A8782"):
    """A one-way mirror: it gives back a quarter of the light, enough to tell who sits opposite."""
    m, n, b = blank("mirror")
    b.inputs["Metallic"].default_value = 1.0
    n.put(b.inputs["Base Color"], color)
    n.put(b.inputs["Roughness"], n.ramp(n.noise(n.objvec(), 3, 9, 0.7), 0.4, 0.8, 0.0, 0.05))
    return m


@cached
def plaster(color="#E9E4DA"):
    """The skin of the studio's people: matte white porcelain. Never a real person's likeness."""
    m, n, b = blank("plaster")
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 9, 7), 0.3, 0.8, 0, 0.35), color, "#CFC5B6")
    b.inputs["Subsurface Weight"].default_value = 0.12
    b.inputs["Subsurface Scale"].default_value = 0.012
    b.inputs["Coat Weight"].default_value = 0.08
    b.inputs["Coat Roughness"].default_value = 0.35
    finish(n, b, c, n.ramp(n.noise(v, 26, 6), 0.3, 0.7, 0.42, 0.6), n.bump(n.noise(v, 150, 5), 0.05, 0.001), 0.0, "#888888", 0.18, 0.0)
    return m


@cached
def cloth(color="#2B3444", rough=0.9, weave=900.0, fold=0.25):
    m, n, b = blank("cloth")
    v = n.objvec()
    wv = n.n("ShaderNodeTexVoronoi", {"distance": "MANHATTAN"}, Scale=weave, Vector=v)
    c = n.mix(n.ramp(n.noise(v, 30, 8, 0.7), 0.3, 0.7, 0, 0.3), color, tuple(x * 0.55 for x in lin(color)[:3]))
    b.inputs["Sheen Weight"].default_value = 0.35
    b.inputs["Sheen Roughness"].default_value = 0.4
    n.put(b.inputs["Sheen Tint"], color)
    nor = n.bump(n.noise(v, 5, 4, 0.5, 1.5), fold, 0.02)
    finish(n, b, c, rough, n.bump(wv.outputs[0], 0.25, 0.0006, nor), 0.0, "#888888", 0.1, 0.0)
    return m


@cached
def paper(color="#EFE8DB", lines=False, age=0.3):
    """Office paper; lines: grey bars where text would be, so nothing on it can be read."""
    m, n, b = blank("paper")
    v = n.objvec()
    c = n.mix(n.ramp(n.noise(v, 5, 7, 0.6), 0.35, 0.8, 0, age), color, "#C9B998")
    if lines:
        uv = n.t.nodes.new("ShaderNodeTexCoord").outputs["Generated"]
        sp = n.n("ShaderNodeSeparateXYZ", Vector=uv)
        row = n.math("MULTIPLY", sp.outputs[1], 34)
        ink = n.math("GREATER_THAN", n.math("FRACT", row), 0.55)
        end = n.n("ShaderNodeTexWhiteNoise", {"noise_dimensions": "1D"}, W=n.math("FLOOR", row))
        inside = n.math("MULTIPLY", n.math("GREATER_THAN", sp.outputs[0], 0.12), n.math("LESS_THAN", sp.outputs[0], n.math("ADD", 0.5, n.math("MULTIPLY", end.outputs[0], 0.38))))
        block = n.math("MULTIPLY", n.math("LESS_THAN", sp.outputs[1], 0.86), n.math("GREATER_THAN", sp.outputs[1], 0.1))
        words = n.math("GREATER_THAN", n.noise(n.n("ShaderNodeCombineXYZ", X=n.math("MULTIPLY", sp.outputs[0], 60), Y=n.math("FLOOR", row)), 1.0, 1), 0.42)
        k = n.math("MULTIPLY", n.math("MULTIPLY", ink, inside), n.math("MULTIPLY", block, words))
        c = n.mix(n.math("MULTIPLY", k, 0.72), c, "#2A2724")
    b.inputs["Subsurface Weight"].default_value = 0.05
    finish(n, b, c, 0.88, n.bump(n.noise(v, 300, 5), 0.06, 0.0005), 0.0, "#888888", 0.0, 0.0)
    return m


@cached
def leather(color="#3A2418", rough=0.45):
    m, n, b = blank("leather")
    v = n.objvec()
    vor = n.n("ShaderNodeTexVoronoi", {"feature": "DISTANCE_TO_EDGE"}, Scale=170.0, Vector=v)
    c = n.mix(n.ramp(n.noise(v, 6, 8, 0.65), 0.3, 0.75), color, tuple(min(1, x * 1.9) for x in lin(color)[:3]))
    h = n.math("ADD", n.ramp(vor.outputs[0], 0, 0.14), n.math("MULTIPLY", n.noise(v, 9, 6, 0.6, 1.2), 0.8))
    b.inputs["Coat Weight"].default_value = 0.1
    finish(n, b, c, n.ramp(n.noise(v, 8, 6), 0.3, 0.7, rough - 0.1, rough + 0.15), n.bump(h, 0.3, 0.0015), 0.35, tuple(min(1, x * 3) for x in lin(color)[:3]), 0.35, 0.0)
    return m


@cached
def emit(color="#FFD9A0", strength=8.0, screen=False):
    """A glowing surface. screen: with scan lines and a soft edge, for monitors and televisions."""
    m, n, b = blank("emit")
    n.put(b.inputs["Base Color"], "#0A0A0A")
    s = strength
    if screen:
        uv = n.t.nodes.new("ShaderNodeTexCoord").outputs["Generated"]
        s = n.ramp(n.noise(uv, 4, 2), 0.2, 0.8, strength * 0.45, strength)
    n.put(b.inputs["Emission Color"], color)
    n.put(b.inputs["Emission Strength"], s)
    b.inputs["Roughness"].default_value = 0.2
    return m


@cached
def water(color="#0B2A33", scale=1.0, rough=0.03):
    m, n, b = blank("water")
    v = n.objvec()
    n.put(b.inputs["Base Color"], color)
    n.put(b.inputs["Roughness"], n.ramp(n.noise(v, 0.05, 4), 0.35, 0.7, rough, rough + 0.14))
    b.inputs["IOR"].default_value = 1.33
    h = n.math("ADD", n.noise(v, 1.6 * scale, 8, 0.6, 0.4), n.math("MULTIPLY", n.noise(v, 9 * scale, 6, 0.6), 0.25))
    n.put(b.inputs["Normal"], n.bump(h, 0.5, 0.12))
    return m


@cached
def aircraft(color="#C9CDD0", panel=1.1, rough=0.34, dirt=0.55, metallic=0.55, accent=None, rivets=True):
    """Aircraft skin: panels that each reflect a little differently, seams, rivets, oil streaks."""
    m, n, b = blank("aircraft")
    uv = n.t.nodes.new("ShaderNodeTexCoord").outputs["UV"]
    br = n.n("ShaderNodeTexBrick", {"offset": 0.0, "squash": 1.0}, Vector=uv, Scale=1.0 / panel, Mortar_Size=0.0045, Mortar_Smooth=0.2, Brick_Width=1.9, Row_Height=0.72)
    br.inputs["Color1"].default_value = (0.25, 0.25, 0.25, 1)
    br.inputs["Color2"].default_value = (0.85, 0.85, 0.85, 1)
    br.inputs["Mortar"].default_value = (0, 0, 0, 1)
    seam, tone = br.outputs["Factor" if "Factor" in br.outputs else 1], br.outputs["Color"]
    v = n.objvec()
    c = n.mix(n.math("MULTIPLY", tone, 0.13), color, tuple(x * 0.66 for x in lin(color)[:3]))
    streak = n.noise(n.objvec(0.5, 7, 7), 1.5, 9, 0.68)
    grime = n.math("MULTIPLY", n.ramp(streak, 0.46, 0.72), dirt)
    c = n.mix(n.math("MULTIPLY", grime, 0.6), c, "#2A2622")
    c = n.mix(n.math("MULTIPLY", seam, 0.42), c, "#1A1918")
    b.inputs["Metallic"].default_value = metallic
    r = n.math("ADD", n.math("ADD", rough - 0.07, n.math("MULTIPLY", tone, 0.14)), n.math("MULTIPLY", grime, 0.35), clamp=True)
    h = n.math("SUBTRACT", 1.0, seam)
    if rivets:
        vor = n.n("ShaderNodeTexVoronoi", Scale=1.0, Randomness=0.0)
        mp = n.n("ShaderNodeMapping", Vector=uv)
        mp.inputs["Scale"].default_value = (18 / panel, 18 / panel, 1)
        n.put(vor.inputs["Vector"], mp.outputs[0])
        near = n.n("ShaderNodeTexBrick", {"offset": 0.0}, Vector=uv, Scale=1.0 / panel, Mortar_Size=0.03, Mortar_Smooth=0.0, Brick_Width=1.9, Row_Height=0.72)
        riv = n.math("MULTIPLY", n.math("LESS_THAN", vor.outputs["Distance"], 0.2), near.outputs[1])
        h = n.math("ADD", h, n.math("MULTIPLY", riv, 0.35))
        c = n.mix(n.math("MULTIPLY", riv, 0.10), c, "#3A3835")
    warp = n.bump(n.noise(v, 1.3, 3), 0.18, 0.05)
    finish(n, b, c, r, n.bump(h, 0.22, 0.004, warp), 0.12, "#DADADA", 0.0, 0.0)
    return m


@cached
def stage_floor(size):
    """The dark, worn, half polished floor of the black stage. It is lost in the dark behind the subject,
    long before it turns into the wall. size: that of the setup, in metres."""
    m = photo("concrete_floor_worn_001", rough=0.30, sat=0.4, bright=0.26, dust=0.035, bump=0.7, object_space=True).copy()
    n, b = Net(m.node_tree), m.node_tree.nodes["Principled BSDF"]
    far = n.ramp(n.n("ShaderNodeSeparateXYZ", Vector=n.objvec()).outputs[1], 0.1 * size, 1.75 * size)
    n.put(b.inputs["Specular IOR Level"], n.math("SUBTRACT", 0.5, n.math("MULTIPLY", far, 0.5)))
    n.put(b.inputs["Base Color"], n.mix(far, b.inputs["Base Color"].links[0].from_socket, "#000000"))
    return m


def assign(obj, mat, faces=None):
    """Gives an object a material, or only the faces for which faces(polygon) is true."""
    me = obj.data
    if faces is None:
        me.materials.clear()
        me.materials.append(mat)
        return obj
    if mat.name not in [x.name for x in me.materials if x]:
        me.materials.append(mat)
    i = [x.name if x else "" for x in me.materials].index(mat.name)
    for p in me.polygons:
        if faces(p):
            p.material_index = i
    return obj


SURFACES = {
    # name in a scene spec -> how it is made
    "oak floor": lambda: photo("laminate_floor_02", rough=0.9, dust=0.1),
    "old floorboards": lambda: photo("wood_floor_worn", grime=0.3, dust=0.2),
    "dark planks": lambda: photo("dark_wooden_planks", grime=0.3, dust=0.15),
    "parquet": lambda: photo("herringbone_parquet", rough=0.75),
    "walnut": lambda: photo("rosewood_veneer1", rough=0.8, edge=0.3, sat=0.55, tint="#C9A27A", tint_amount=0.35, bright=0.8),
    "oak": lambda: photo("oak_veneer_01", edge=0.25),
    "worn table": lambda: photo("wood_table_worn", edge=0.3, grime=0.3),
    "dark wood": lambda: photo("rosewood_veneer1", rough=0.95, sat=0.6, bright=0.32, edge=0.15, dust=0.05, object_space=True),
    "plywood": lambda: photo("plywood", edge=0.15, grime=0.2),
    "concrete": lambda: photo("concrete_floor_worn_001", grime=0.35, dust=0.1),
    "concrete wall": lambda: photo("concrete_wall_008", grime=0.4),
    "hangar floor": lambda: photo("hangar_concrete_floor", rough=0.7, grime=0.3),
    "painted concrete": lambda: photo("painted_concrete", grime=0.35),
    "red brick": lambda: photo("red_brick", grime=0.4),
    "factory brick": lambda: photo("factory_brick", grime=0.4),
    "plaster wall": lambda: photo("beige_wall_001", grime=0.3),
    "grey plaster": lambda: photo("grey_plaster", grime=0.35),
    "asphalt": lambda: photo("asphalt_02", grime=0.1),
    "wet asphalt": lambda: photo("asphalt_02", wet=0.75),
    "tiles": lambda: photo("interior_tiles", grime=0.35),
    "terrazzo": lambda: photo("terrazzo_tiles", rough=0.7),
    "cobbles": lambda: photo("cobblestone_floor_08", grime=0.2),
    "corrugated iron": lambda: photo("corrugated_iron_02", grime=0.3),
    "rusty metal": lambda: photo("rusty_metal_02"),
    "metal plate": lambda: photo("metal_plate", edge=0.2),
    "carpet": lambda: photo("dirty_carpet"),
    "brown leather": lambda: leather(),
    "sand": lambda: photo("sand_01"),
    "snow": lambda: photo("snow_field_aerial"),
    "soil": lambda: photo("brown_mud_dry"),
    "rock": lambda: photo("rock_face_03"),
    "grass": lambda: photo("aerial_grass_rock"),
    "steel": lambda: metal("steel", brushed=0.6),
    "aluminium": lambda: metal("aluminium"),
    "brass": lambda: metal("brass", 0.25),
    "copper": lambda: metal("copper", 0.28),
    "painted metal": lambda: paint(),
    "rusted paint": lambda: rust("#4E6A62", 0.45),
    "black plastic": lambda: plastic(),
    "rubber": lambda: rubber(),
    "glass": lambda: glass(),
    "wool": lambda: cloth(),
    "paper": lambda: paper(),
    "plaster figure": lambda: plaster(),
    "water": lambda: water(),
    "aircraft skin": lambda: aircraft(),
    "lamp glow": lambda: emit(),
}


def surface(name):
    if name not in SURFACES:
        raise KeyError(f"no material called '{name}'; known: {', '.join(sorted(SURFACES))}")
    return SURFACES[name]()
