"""What people are made of: skin with light in it, wet eyes, brows, cloth. Used to build the cast."""
import bpy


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
    if "Detail" in n.inputs:
        n.inputs["Detail"].default_value = detail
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


def skin(photo, age=0.6, beard=0.0, value=1.0):
    """Skin from a photograph of skin: light goes in and comes out red, pores and lines stand out in raking light."""
    m, t, b = _new("skin")
    im = _image(t, photo)
    tone = t.nodes.new("ShaderNodeHueSaturation")
    tone.inputs["Value"].default_value, tone.inputs["Saturation"].default_value = value, 1.0 + (1 - value) * 0.8
    t.links.new(im.outputs[0], tone.inputs["Color"])
    t.links.new(tone.outputs[0], b.inputs["Base Color"])
    b.inputs["Subsurface Weight"].default_value = 1.0
    b.inputs["Subsurface Radius"].default_value = (1.0, 0.32, 0.16)
    b.inputs["Subsurface Scale"].default_value = 0.0042
    t.links.new(_range(t, _noise(t, 45), 0.35, 0.65, 0.38, 0.56), b.inputs["Roughness"])
    grey = t.nodes.new("ShaderNodeRGBToBW")
    t.links.new(im.outputs[0], grey.inputs[0])
    lines = _bump(t, grey.outputs[0], 0.3 + 0.45 * max(0.0, age - 0.45) / 0.5, 0.0035)
    pores = _bump(t, _noise(t, 420, kind="ShaderNodeTexVoronoi"), 0.5, 0.0005, lines)
    t.links.new(pores, b.inputs["Normal"])
    m["beard"] = beard
    return m


def eye(photo):
    m, t, b = _new("eye")
    im = _image(t, photo)
    t.links.new(im.outputs[0], b.inputs["Base Color"])
    t.links.new(im.outputs[1], b.inputs["Alpha"])  # the clear shell in front of the iris
    b.inputs["Roughness"].default_value = 0.12
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.02
    b.inputs["Coat IOR"].default_value = 1.38
    b.inputs["Subsurface Weight"].default_value = 0.15
    b.inputs["Subsurface Scale"].default_value = 0.002
    return m


def card(photo, amount=1.0, grey=0.0):
    """Brows and lashes: a picture of hairs on a clear sheet. amount thins them."""
    m, t, b = _new("hairs")
    im = _image(t, photo)
    mix = t.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = grey
    t.links.new(im.outputs[0], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.45, 0.43, 0.41, 1)
    t.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    k = t.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = amount
    t.links.new(im.outputs[1], k.inputs[0])
    t.links.new(k.outputs[0], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.65
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


def cap(photo, melanin, grey=0.0):
    """The dark layer under the strands. It only has to hide the scalp."""
    m, t, b = _new("hair cap")
    k = max(0.004, 0.16 * (1 - melanin) ** 1.6)
    c = tuple(x * (1 - 0.6 * grey) + 0.12 * grey for x in (k, k * 0.62, k * 0.38))
    b.inputs["Base Color"].default_value = (*c, 1)
    im = _image(t, photo)
    if im.image.depth == 32:
        t.links.new(im.outputs[1], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 1.0
    b.inputs["Specular IOR Level"].default_value = 0.0
    return m


def wool(photo, nor=None, bump=None, tint=None):
    """Woven cloth: its picture, its folds, and a weave fine enough to be felt and not seen."""
    m, t, b = _new("cloth")
    im = _image(t, photo)
    hs = t.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Hue"].default_value, hs.inputs["Saturation"].default_value, hs.inputs["Value"].default_value = tint or (0.5, 1.0, 1.0)
    t.links.new(im.outputs[0], hs.inputs["Color"])
    t.links.new(hs.outputs[0], b.inputs["Base Color"])
    if im.image.depth == 32:
        t.links.new(im.outputs[1], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.88
    b.inputs["Sheen Weight"].default_value = 0.3
    b.inputs["Sheen Roughness"].default_value = 0.4
    under = None
    if nor:
        nm = t.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 1.35
        t.links.new(_image(t, nor, True).outputs[0], nm.inputs["Color"])
        under = nm.outputs[0]
    elif bump:
        under = _bump(t, _image(t, bump, True).outputs[0], 0.7, 0.004)
    folds = _bump(t, _noise(t, 9, 3), 0.35, 0.012, under)
    t.links.new(_bump(t, _noise(t, 700, kind="ShaderNodeTexVoronoi"), 0.25, 0.0004, folds), b.inputs["Normal"])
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
