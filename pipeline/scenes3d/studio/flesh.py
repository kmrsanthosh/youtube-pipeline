"""What people are made of: skin with light in it, wet eyes, brows, cloth. Used to build the cast."""
import bpy
import numpy as np

from .materials import Net


def _new(name):
    m = bpy.data.materials.new(name)
    t = m.node_tree
    t.nodes.clear()
    out, b = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeBsdfPrincipled")
    t.links.new(b.outputs[0], out.inputs[0])
    return m, t, b


def _image(t, path, data=False):
    n = t.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(path, check_existing=True)
    if data:
        n.image.colorspace_settings.name = "Non-Color"
    return n


def _noise(t, scale, detail=6, kind="ShaderNodeTexNoise"):
    c = next((n for n in t.nodes if n.type == "TEX_COORD"), None) or t.nodes.new("ShaderNodeTexCoord")
    n = t.nodes.new(kind)
    n.inputs["Scale"].default_value = scale
    if kind == "ShaderNodeTexVoronoi" and hasattr(n, "voronoi_dimensions"):
        n.voronoi_dimensions = "2D"  # the UVs already lie flat
    if "Detail" in n.inputs:
        n.inputs["Detail"].default_value = 0 if kind == "ShaderNodeTexVoronoi" else detail
    t.links.new(c.outputs["UV"], n.inputs["Vector"])  # on the skin, so it goes along with a pose
    return n.outputs[0]


def _range(t, x, a, b, lo, hi):
    n = t.nodes.new("ShaderNodeMapRange")
    t.links.new(x, n.inputs[0])
    for i, v in enumerate((a, b, lo, hi)):
        n.inputs[i + 1].default_value = v
    return n.outputs[0]


def _bump(t, height, strength, distance, under=None):
    n = t.nodes.new("ShaderNodeBump")
    n.inputs["Strength"].default_value, n.inputs["Distance"].default_value = strength, distance
    t.links.new(height, n.inputs["Height"])
    if under:
        t.links.new(under, n.inputs["Normal"])
    return n.outputs[0]


def jaw(me, eyes):
    """Mark the cheeks and chin in rest space. The mask follows the face through a pose."""
    def fade(x):
        return max(0.0, min(1.0, x))

    def weight(p):
        x, y, z = p - eyes
        x, down = abs(x), -z
        front = fade((0.057 - y) / 0.03) * fade((0.088 - x) / 0.02)
        cheek = fade((down - 0.059 + 0.55 * x) / 0.019)
        lips = fade((x - 0.021) / 0.013) + fade((down - 0.077) / 0.012)
        return front * cheek * min(1.0, lips) * fade((0.134 - down) / 0.026)

    a = me.attributes.new("jaw", "FLOAT", "POINT")
    a.data.foreach_set("value", [weight(v.co) for v in me.vertices])


# Where a face differs from the rest of the skin, on the picture that every body shares: u, v, its size both ways, how much.
ZONES = {
    "flush": [(0.870, 0.4832, 0.014, 0.016, 0.7), (0.880, 0.540, 0.028, 0.028, 0.6), (0.880, 0.426, 0.028, 0.028, 0.6), (0.851, 0.630, 0.032, 0.026, 0.9), (0.851, 0.336, 0.032, 0.026, 0.9), (0.948, 0.4832, 0.014, 0.022, 0.4)],
    "tired": [(0.845, 0.518, 0.017, 0.021, 1.0), (0.845, 0.448, 0.017, 0.021, 1.0)],
    "oil": [(0.800, 0.4832, 0.030, 0.050, 0.7), (0.862, 0.4832, 0.026, 0.013, 1.0), (0.943, 0.4832, 0.014, 0.020, 0.5), (0.872, 0.535, 0.018, 0.018, 0.3), (0.872, 0.431, 0.018, 0.018, 0.3)],
    "lips": [(0.909, 0.4832, 0.0145, 0.022, 1.0)],
}
NAILS = [(0.4077, 0.0821), (0.4134, 0.0460), (0.4451, 0.0158), (0.5005, 0.0181), (0.5366, 0.0574)]  # one hand; the other is its mirror image


def zones(me, eyes, bones):
    """Mark in rest space what differs from place to place: blood, oil, lips, nails, knuckles, the wet rim of the
    lids. Also `rest`, the place of each point before any pose, so that pores have one size and no seam, and `limb`,
    the same along the arm, for veins."""
    from mathutils.kdtree import KDTree

    n = len(me.vertices)
    co, nor, uvs, uv, at = np.zeros(n * 3), np.zeros(n * 3), np.zeros(len(me.loops) * 2), np.zeros((n, 2)), np.zeros(len(me.loops), int)
    me.vertices.foreach_get("co", co)
    me.vertices.foreach_get("normal", nor)
    me.uv_layers[0].data.foreach_get("uv", uvs)
    me.loops.foreach_get("vertex_index", at)
    co, nor = co.reshape(-1, 3), nor.reshape(-1, 3)
    uv[at] = uvs.reshape(-1, 2)

    def put(name, value, kind="FLOAT", key="value"):
        me.attributes.new(name, kind, "POINT").data.foreach_set(key, np.asarray(value, dtype=np.float32).ravel())

    def fade(x, a, b):
        t = np.clip((x - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)

    mark = {}
    for name, spots in ZONES.items():
        mark[name] = np.max([w * fade(np.hypot((uv[:, 0] - u) / a, (uv[:, 1] - v) / b), 1.25, 0.45 if name != "lips" else 0.95) for u, v, a, b, w in spots], axis=0)
    mark["nail"] = np.max([fade(np.hypot(uv[:, 0] - u, uv[:, 1] - v), 0.0052, 0.0036) for a, v in NAILS for u in (a, 1.1241 - a)], axis=0)
    hand, back, limb = np.zeros(n), np.zeros(n), np.zeros((n, 3))
    for side in ("Left", "Right"):
        p = {b.name.split(side)[1]: np.array(b.head_local) for b in bones if side in b.name}
        axis = p["HandMiddle1"] - p["ForeArm"]
        long = np.linalg.norm(axis)
        axis /= long
        palm = np.cross(p["HandMiddle1"] - p["Hand"], p["HandIndex1"] - p["HandPinky1"])
        palm *= -np.sign(palm[2]) / np.linalg.norm(palm)
        along = (co - p["ForeArm"]) @ axis
        mine = fade(along, -0.03, 0.06) * (np.sign(co[:, 0]) == np.sign(axis[0]))
        up = fade(nor @ -palm, -0.1, 0.6) * mine
        hand, back = np.maximum(hand, mine * (0.3 + 0.7 * fade(along, long * 0.5, long * 0.75))), np.maximum(back, up * fade(along, long + 0.03, long - 0.02))
        limb += (mine > 0)[:, None] * np.stack([(co - p["ForeArm"]) @ np.cross(axis, palm), (co - p["ForeArm"]) @ palm, along], 1)
        for joint, x in p.items():
            if joint[-1] in "123" and "Hand" in joint:
                size = (0.021, 0.013, 0.010)[int(joint[-1]) - 1]
                mark["flush"] = np.maximum(mark["flush"], up * fade(np.linalg.norm(co - x, axis=1), size * 1.5, size * 0.7) * 0.65)
    globe = KDTree(len(eyes.vertices))
    for i, v in enumerate(eyes.vertices):
        globe.insert(v.co, i)
    globe.balance()
    mark["wet"] = [float(max(0.0, 1 - max(0.0, globe.find(v.co)[2] - 0.0008) / 0.0012)) if abs(x) < 0.02 else 0.0 for v, x in zip(me.vertices, uv[:, 0] - 0.838)]
    for name, value in {**mark, "hand": hand, "back": back}.items():
        put(name, value)
    put("rest", co, "FLOAT_VECTOR", "vector")
    put("limb", limb, "FLOAT_VECTOR", "vector")


def _pixel(n):
    """The size of a pixel on the thing, in metres: relief finer than that must be gone, or it flickers when the
    camera moves. Without a camera it is large and there is no fine relief."""
    def of(path):
        return n.n("ShaderNodeAttribute", {"attribute_type": "VIEW_LAYER", "attribute_name": path}).outputs["Fac"]

    wide = n.math("MULTIPLY", n.math("MAXIMUM", of("render.resolution_x"), of("render.resolution_y")), n.math("MULTIPLY", of("render.resolution_percentage"), 0.01))
    lens = n.math("MAXIMUM", n.math("MULTIPLY", of("camera.data.lens"), wide), 1.0)
    return n.math("DIVIDE", n.math("MULTIPLY", n.n("ShaderNodeCameraData").outputs["View Distance"], 36.0), lens)


def skin(photo, age=0.6, beard=0.0, dark=False, veins=0.4, tone=None, lined=0.0):
    """Skin from a photograph of skin and what `zones` marked: light goes in and comes out red, blood and tone are
    uneven, only nose, forehead and lips are oily, pores and creases stand out in raking light."""
    m, t, b = _new("skin")
    im = _image(t, photo)
    n = Net(t)

    def of(name, out="Fac"):
        return n.n("ShaderNodeAttribute", {"attribute_name": name}).outputs[out]

    def times(*x):
        r = x[0]
        for y in x[1:]:
            r = n.math("MULTIPLY", r, y)
        return r

    def cells(scale, feature="F1"):
        return n.n("ShaderNodeTexVoronoi", {"feature": feature}, Vector=rest, Scale=scale).outputs["Distance"]

    rest, limb, hand, lips, oil, nail, wet = of("rest", "Vector"), of("limb", "Vector"), of("hand"), of("lips"), of("oil"), of("nail"), of("wet")
    size = _pixel(n)
    fine, mid = n.ramp(size, 0.0004, 0.0010, 1, 0), n.ramp(size, 0.0010, 0.0026, 1, 0)

    # Colour: the photograph, then blood, tiredness and patches that no two square centimetres share.
    hs = n.n("ShaderNodeHueSaturation", Color=im.outputs[0], Value=0.95 if dark else 0.74, Saturation=0.92 if dark else 1.04)
    patch, speck = n.noise(rest, 42, 3), n.noise(rest, 210, 3, 0.65)
    bare = n.mix(1.0, hs.outputs[0], tone, "MULTIPLY") if tone else hs.outputs[0]
    color = n.mix(n.ramp(patch, 0.34, 0.68), bare, (1.05, 0.90, 0.88), "MULTIPLY")
    color = n.mix(n.ramp(speck, 0.38, 0.72), color, (0.90, 0.84, 0.80), "MULTIPLY")
    color = n.mix(times(of("flush"), n.ramp(patch, 0.2, 0.8, 0.65, 1.15)), color, (0.98, 0.78, 0.78) if dark else (1.03, 0.79, 0.75), "MULTIPLY")
    color = n.mix(lips, color, (0.88, 0.66, 0.68), "MULTIPLY")
    color = n.mix(of("tired"), color, (0.82, 0.72, 0.74), "MULTIPLY")
    branch = n.noise(n.n("ShaderNodeMapping", Vector=limb, Scale=(1, 1, 0.34)), 38, 1, 0.35, 0.8)
    vein = times(n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", branch, 0.5)), 0.0, 0.075, 1, 0), n.ramp(n.noise(limb, 21, 1), 0.44, 0.62), of("back"), min(1.0, veins))
    color = n.mix(times(vein, 0.5), color, (0.80, 0.90, 0.92), "MULTIPLY")
    if beard:
        dots = n.math("ADD", 0.36, times(n.math("SUBTRACT", n.ramp(cells(720), 0.10, 0.42, 0.85, 0.2), 0.36), fine))  # from afar only a shadow
        color = n.mix(times(of("jaw"), beard, dots), color, (0.13, 0.16, 0.19), "MULTIPLY")
    color = n.mix(times(nail, 0.55), color, (0.50, 0.30, 0.25) if dark else (0.72, 0.46, 0.38))
    n.put(b.inputs["Base Color"], color)
    b.inputs["Subsurface Weight"].default_value = 0.8
    b.inputs["Subsurface Radius"].default_value = (1.0, 0.36, 0.20)
    b.inputs["Subsurface Scale"].default_value = 0.0013 if dark else 0.0019

    # Shine: dry and broad, a second and tighter one where the skin is oily.
    rough = n.math("ADD", n.ramp(patch, 0.3, 0.7, 0.54, 0.62), n.ramp(speck, 0.3, 0.7, -0.05, 0.05))
    rough = n.math("ADD", rough, n.math("ADD", times(oil, -0.115), times(n.math("SUBTRACT", 1, fine), 0.03)))
    for where, value in ((hand, 0.60), (lips, 0.47), (nail, 0.36), (wet, 0.12)):
        rough = n.math("ADD", rough, times(where, n.math("SUBTRACT", value, rough)))
    n.put(b.inputs["Roughness"], rough)
    n.put(b.inputs["Coat Weight"], n.math("MAXIMUM", times(oil, n.ramp(speck, 0.35, 0.65, 0.06, 0.20)), n.math("MAXIMUM", times(lips, 0.12), wet)))
    n.put(b.inputs["Coat Roughness"], n.ramp(wet, 0, 1, 0.33, 0.08))
    b.inputs["Coat IOR"].default_value = 1.4

    # Relief, from the lines of the photograph down to single pores.
    grey = n.n("ShaderNodeRGBToBW", Color=im.outputs[0]).outputs[0]
    lines = n.bump(times(grey, n.ramp(hand, 0, 1, 1, 1.8)), 0.24 + 0.39 * max(0.0, age - 0.45) / 0.5 + 0.9 * lined, 0.0022 + 0.0012 * lined)
    lines = n.bump(vein, 0.5, 0.0016, lines)
    smooth = n.math("SUBTRACT", 1, n.math("MAXIMUM", nail, wet))
    grooves = times(n.noise(n.n("ShaderNodeMapping", Vector=rest, Scale=(1, 0.2, 0.16)), 1100, 2), lips)
    folds = n.math("ADD", n.noise(rest, 330, 3, 0.6), n.math("ADD", times(n.ramp(cells(430, "DISTANCE_TO_EDGE"), 0, 0.12), hand, 0.45), grooves))
    folds = n.bump(times(folds, mid, smooth), 0.25 + 0.17 * age, 0.00034, lines)
    pore = n.math("ADD", n.ramp(cells(860), 0.05, 0.45), n.noise(rest, 1500, 2))
    pore = n.bump(times(pore, fine, smooth, n.math("SUBTRACT", 1, times(lips, 0.7))), 0.34, 0.00022, folds)
    n.put(b.inputs["Normal"], pore)
    n.put(b.inputs["Coat Normal"], folds)
    m["beard"] = beard
    return m


def eye(photo):
    """An eye: the picture of the ball under a clear wet shell, which alone carries the catch light. The lid keeps
    light off it, the white is never white, and the iris is as dark as irises are."""
    m, t, b = _new("eye")
    n = Net(t)
    im = _image(t, photo)
    u, v = (n.n("ShaderNodeSeparateXYZ", Vector=n.n("ShaderNodeTexCoord").outputs["UV"]).outputs[i] for i in (0, 1))
    other = n.math("GREATER_THAN", n.math("ADD", u, v), 1.0)  # the picture holds both eyes, one above the other
    x = n.math("SUBTRACT", u, n.math("MULTIPLY_ADD", other, 0.4130, 0.2925))
    y = n.math("SUBTRACT", v, n.math("MULTIPLY_ADD", other, 0.4060, 0.2975))
    far = n.math("SQRT", n.math("MULTIPLY_ADD", x, x, n.math("MULTIPLY", y, y)))
    white = n.mix(n.ramp(far, 0.13, 0.32), (0.94, 0.89, 0.86), (0.86, 0.62, 0.55))
    iris = n.n("ShaderNodeHueSaturation", Color=im.outputs[0], Saturation=0.80, Value=0.33).outputs[0]
    ball = n.mix(n.ramp(far, 0.104, 0.122), iris, n.mix(1.0, im.outputs[0], white, "MULTIPLY"))
    ring = n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", far, 0.110)), 0.0, 0.016, 0.55, 0.0)
    ball = n.mix(ring, ball, (0.25, 0.24, 0.25), "MULTIPLY")
    lid = n.math("MAXIMUM", n.ramp(y, 0.03, 0.13, 0, 0.7), n.ramp(n.math("ABSOLUTE", x), 0.19, 0.32, 0, 0.5))
    n.put(b.inputs["Base Color"], n.mix(lid, ball, (0.30, 0.22, 0.20), "MULTIPLY"))
    b.inputs["Roughness"].default_value = 0.5
    b.inputs["Specular IOR Level"].default_value = 0.2
    n.put(b.inputs["Subsurface Weight"], n.ramp(far, 0.11, 0.13, 0, 0.35))
    b.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.3)
    b.inputs["Subsurface Scale"].default_value = 0.0012
    ripple = n.bump(n.noise(n.objvec(), 260, 2), 0.08, 0.0004)
    shell = n.n("ShaderNodeMixShader")
    outside = n.math("SUBTRACT", 1, n.n("ShaderNodeNewGeometry").outputs["Backfacing"])  # from within it would throw the light back and leave the eye dark
    n.put(shell.inputs[0], n.math("MULTIPLY", n.n("ShaderNodeFresnel", IOR=1.376, Normal=ripple).outputs[0], outside))
    n.put(shell.inputs[1], n.n("ShaderNodeBsdfTransparent"))
    n.put(shell.inputs[2], n.n("ShaderNodeBsdfAnisotropic", Roughness=0.06, Normal=ripple))
    both = n.n("ShaderNodeMixShader")
    n.put(both.inputs[0], n.math("GREATER_THAN", u, 0.87))  # where the picture has its clear spot
    n.put(both.inputs[1], b)
    n.put(both.inputs[2], shell)
    t.links.new(both.outputs[0], next(x for x in t.nodes if x.type == "OUTPUT_MATERIAL").inputs[0])
    return m


def card(photo, amount=1.0, grey=0.0):
    """Brows and lashes: a picture of hairs on a clear sheet. amount thins them."""
    m, t, b = _new("hairs")
    im = _image(t, photo)
    mix = t.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = grey
    t.links.new(im.outputs[0], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.20, 0.17, 0.15, 1)
    t.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    k = t.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = amount
    t.links.new(im.outputs[1], k.inputs[0])
    t.links.new(k.outputs[0], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.65
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


def cap(photo, melanin, grey=0.0, solid=False):
    """The dark layer under the strands. It only has to hide the scalp. solid: also where the picture has holes."""
    m, t, b = _new("hair cap")
    k = max(0.004, 0.16 * (1 - melanin) ** 1.6)
    c = tuple(x * (1 - 0.6 * grey) + 0.12 * grey for x in (k, k * 0.62, k * 0.38))
    b.inputs["Base Color"].default_value = (*c, 1)
    im = _image(t, photo)
    n = Net(t)
    edge = n.n("ShaderNodeAttribute", {"attribute_name": "hairline"}).outputs["Fac"]
    fade = n.ramp(n.math("ADD", edge, _range(t, _noise(t, 165, 2), 0.3, 0.7, -0.2, 0.2)), 0.1, 0.75)
    alpha = n.math("SUBTRACT", 1, fade)
    if im.image.depth == 32 and not solid:
        alpha = n.math("MULTIPLY", im.outputs[1], alpha)
    n.put(b.inputs["Alpha"], alpha)
    b.inputs["Roughness"].default_value = 1.0
    b.inputs["Specular IOR Level"].default_value = 0.0
    return m


FABRICS = {  # roughness from .. to, shine drawn out along the thread, its turn (a twill runs at a slant), sheen, weave depth, relief of the picture, mix of the yarn
    "suit": (0.70, 0.92, 0.40, 0.125, 0.42, 1.0, 0.40, 0.11),
    "trousers": (0.70, 0.92, 0.40, 0.125, 0.42, 1.0, 0.40, 0.11),
    "shirt": (0.58, 0.82, 0.30, 0.0, 0.16, 0.7, 1.00, 0.04),
    "work": (0.70, 0.94, 0.40, 0.125, 0.12, 1.5, 1.20, 0.09),
    "knit": (0.80, 0.98, 0.20, 0.25, 0.60, 1.6, 1.35, 0.08),
}


def _plain(image):
    """The colour of the cloth itself: what most of the picture shows, in linear light."""
    import numpy as np

    px = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(px)
    c = px.reshape(-1, image.channels)[::7, :3]
    c = c[(c.max(1) > 0.04) & (c.max(1) < 0.6)]
    c = np.median(c, 0) if len(c) else np.zeros(3)
    return tuple(float(x) for x in np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


PALE = {"dark": (0.20, 0.34), "denim": (0.36, 0.52)}  # what is lighter than this keeps its own colour


def _light(image, where):
    """How light the cloth that is to be dyed is, on average, in linear light."""
    import numpy as np

    px = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(px)
    c = px.reshape(-1, image.channels)[::7]
    c = c[c[:, 3] > 0.5, :3] if image.channels == 4 else c[:, :3]
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722])
    c = c[(c > 0.002) & (c < PALE.get(where, (2.0,))[0])]
    return max(0.004, float(np.median(c))) if len(c) else 0.1


def wool(photo, nor=None, bump=None, tint=None, kind="suit", dye=None):
    """Woven cloth: its picture, its folds, and a weave fine enough to be felt and not seen. The thread draws
    the highlight out in one direction. Clothes are worn stiff (cloth.py), so nothing
    sets "squeeze" any more, and it counts as 0."""
    low, high, along, slant, fuzz, deep, relief, yarn = FABRICS[kind]
    m, t, b = _new("cloth")
    im = _image(t, photo)
    hs = t.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Hue"].default_value, hs.inputs["Saturation"].default_value, hs.inputs["Value"].default_value = tint or (0.5, 1.0, 1.0)
    n = Net(t)
    if kind in ("suit", "trousers"):  # shadows painted into the picture go: the light of the scene makes its own
        n.put(hs.inputs["Color"], n.mix(1.0, im.outputs[0], tuple(0.8 * x for x in _plain(im.image)), "LIGHTEN"))
    else:
        t.links.new(im.outputs[0], hs.inputs["Color"])
    col = hs.outputs[0]
    if dye:  # (colour, for "all", "dark", "denim" or "top"): light and shade of the picture stay; a white shirt and a tie keep theirs
        grey = n.n("ShaderNodeRGBToBW", Color=im.outputs[0]).outputs[0]
        shade = n.math("MINIMUM", n.math("MAXIMUM", n.math("DIVIDE", grey, _light(im.image, dye[1])), 0.35), 1.7)
        if dye[1] == "top":  # creases painted into the picture of the shirt; clothes are worn without any
            shade = n.math("ADD", 0.8, n.math("MULTIPLY", shade, 0.2))
        dyed = n.mix(1.0, dye[0], n.n("ShaderNodeCombineColor", Red=shade, Green=shade, Blue=shade), "MULTIPLY")
        much = n.math("SUBTRACT", 1, n.n("ShaderNodeAttribute", {"attribute_name": "undyed"}).outputs["Fac"])
        if dye[1] in PALE:
            much = n.math("MULTIPLY", much, n.ramp(grey, *PALE[dye[1]], 1, 0))
        col = n.mix(n.math("MULTIPLY", much, 0.8 if dye[1] == "denim" else 1), col, dyed)
        # The fuzz of dyed wool has its colour too; white fuzz turns burgundy into pink.
        b.inputs["Sheen Tint"].default_value = (*(0.25 + 0.75 * x / max(dye[0]) for x in dye[0]), 1)
    hem = n.n("ShaderNodeAttribute", {"attribute_name": "hem"}).outputs["Fac"]
    crease = n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", hem, 0.72)), 0.0, 0.14, 1, 0)
    if im.image.depth == 32:
        t.links.new(im.outputs[1], b.inputs["Alpha"])
    b.inputs["Sheen Weight"].default_value = fuzz
    b.inputs["Sheen Roughness"].default_value = 0.52
    under = None
    if nor:
        nm = t.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = relief
        t.links.new(_image(t, nor, True).outputs[0], nm.inputs["Color"])
        under = nm.outputs[0]
    elif bump:
        under = _bump(t, _image(t, bump, True).outputs[0], 0.5 * relief, 0.004)
    # Irregular warp and weft keep a moving camera from picking up a regular grid.
    uv = n.n("ShaderNodeTexCoord").outputs["UV"]
    warp = n.noise(n.n("ShaderNodeMapping", Vector=uv, Scale=(1, 0.16, 1)), 1250, 1)
    weft = n.noise(n.n("ShaderNodeMapping", Vector=uv, Scale=(0.2, 1, 1)), 1040, 1)
    weave = n.math("ADD", warp, weft)
    # From further off a thread is finer than a pixel and breaks up into blotches: let it go before that.
    near = n.ramp(n.n("ShaderNodeCameraData").outputs["View Distance"], 0.6, 1.3, 1, 0)
    weave = n.math("ADD", 1.0, n.math("MULTIPLY", n.math("SUBTRACT", weave, 1.0), near))
    # Yarn is spun from lighter and darker wool. Coarser than the weave, it carries the cloth a few metres further. White cloth is even.
    spun = n.noise(n.n("ShaderNodeMapping", Vector=uv, Scale=(1, 0.45, 1)), 620, 2)
    far = n.ramp(n.n("ShaderNodeCameraData").outputs["View Distance"], 1.2, 3.6, yarn, 0.25 * yarn)
    far = n.math("MULTIPLY", far, n.ramp(n.n("ShaderNodeRGBToBW", Color=col).outputs[0], 0.12, 0.45, 1, 0.1))
    tone = n.math("ADD", 1.0, n.math("MULTIPLY", n.math("SUBTRACT", spun, 0.5), n.math("MULTIPLY", far, 4.0)))
    cloth = n.mix(crease, col, (0.74, 0.74, 0.74), "MULTIPLY")
    n.put(b.inputs["Base Color"], n.mix(1.0, cloth, n.n("ShaderNodeCombineColor", Red=tone, Green=tone, Blue=tone), "MULTIPLY"))
    squeeze = n.n("ShaderNodeAttribute", {"attribute_name": "squeeze"}).outputs["Fac"]
    n.put(b.inputs["Roughness"], n.math("ADD", n.ramp(weave, 0.56, 1.44, low, high), n.math("MULTIPLY", squeeze, 0.08)))
    b.inputs["Anisotropic"].default_value, b.inputs["Anisotropic Rotation"].default_value = along, slant
    t.links.new(n.n("ShaderNodeTangent", {"direction_type": "UV_MAP"}).outputs[0], b.inputs["Tangent"])
    crumple = n.math("MULTIPLY", n.noise(uv, 150, 3, 0.6, 0.6), n.math("ADD", 0.12, squeeze))
    folds = _bump(t, crumple, 0.6, 0.0016, under)
    detail = n.math("SUBTRACT", weave, n.math("MULTIPLY", crease, 3.5))
    t.links.new(_bump(t, detail, 0.35, 0.0007 * deep, folds), b.inputs["Normal"])
    return m


def leather(color=(0.012, 0.009, 0.007)):
    m, t, b = _new("shoe leather")
    b.inputs["Base Color"].default_value = (*color, 1)
    t.links.new(_range(t, _noise(t, 30), 0.3, 0.7, 0.22, 0.45), b.inputs["Roughness"])
    t.links.new(_bump(t, _noise(t, 90), 0.15, 0.002), b.inputs["Normal"])
    return m


def plastic(color=(0.01, 0.009, 0.008)):
    m, _, b = _new("spectacles")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = 0.2
    b.inputs["Coat Weight"].default_value = 0.6
    return m
