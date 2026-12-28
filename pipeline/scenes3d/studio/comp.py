"""The finish, done inside Blender: bloom, colour grade, vignette and grain.

Grain and glow must stay below notice. Values here are small on purpose; `look()` holds the ones
that belong together. The tree works on scene-linear light, before AgX makes the picture.
"""
import os

import bpy

from .core import lin, log
from .materials import Net

LOOKS = {
    # exposure, contrast, saturation, shadow tint, highlight tint, tint amount, bloom, vignette, grain
    "neutral": dict(contrast=0.06, sat=1.0, shadow="#8890A0", light="#FFF6E8", tint=0.12, bloom=0.08, vignette=0.22, grain=0.025),
    "noir": dict(contrast=0.075, sat=0.94, shadow="#688699", light="#FFEAD4", tint=0.20, bloom=0.115, vignette=0.31, grain=0.032),
    "warm desk": dict(contrast=0.10, sat=0.96, shadow="#8C7F78", light="#FFEBD0", tint=0.22, bloom=0.10, vignette=0.36, grain=0.03),
    "overcast": dict(contrast=0.08, sat=0.82, shadow="#7F919E", light="#F4F1E8", tint=0.22, bloom=0.08, vignette=0.24, grain=0.025),
    "golden": dict(contrast=0.065, sat=0.96, shadow="#748BA4", light="#FFE2BB", tint=0.22, bloom=0.12, vignette=0.24, grain=0.025),
    "blueprint": dict(contrast=0.05, sat=0.9, shadow="#7F95A8", light="#FFFFFF", tint=0.1, bloom=0.12, vignette=0.3, grain=0.02),
    "paper": dict(contrast=0.0, sat=1.0, shadow="#FFFFFF", light="#FFFFFF", tint=0.0, bloom=0.03, vignette=0.10, grain=0.0),  # the card has its own grain
}


def _builtin(name):
    f = os.path.join(bpy.utils.resource_path("LOCAL"), "datafiles", "assets", "nodes", "compositing_nodes_essentials.blend")
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    with bpy.data.libraries.load(f) as (src, dst):
        if name not in src.node_groups:
            return None
        dst.node_groups = [name]
    return dst.node_groups[0]


def look(name="neutral", exposure=0.0, **over):
    """Adds the finishing effect to the scene: exposure, bloom, grade, vignette, grain."""
    s = dict(LOOKS[name], **over)
    sc = bpy.context.scene
    tree = bpy.data.node_groups.new("Finish", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="INPUT", socket_type="NodeSocketColor")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    n = Net(tree)
    img = tree.nodes.new("NodeGroupInput").outputs[0]
    if exposure:
        img = n.n("CompositorNodeExposure", Image=img, Exposure=exposure).outputs[0]
    if s["bloom"]:
        g = tree.nodes.new("CompositorNodeGlare")
        g.inputs["Type"].default_value = "Bloom"
        g.inputs["Quality"].default_value = "High"
        # Keep a close halo on glints without spreading the key across a whole cheek.
        for k, v in (("Threshold", 1.35), ("Smoothness", 0.65), ("Maximum", 12.0), ("Clamp", True), ("Strength", s["bloom"]), ("Size", 0.43)):
            g.inputs[k].default_value = v
        if "Tint" in g.inputs and g.inputs["Tint"].type == "RGBA":
            n.put(g.inputs["Tint"], "#FFF1E7")
        n.put(g.inputs["Image"], img)
        img = g.outputs["Image"]
    # Tint shadows and lights apart: lift goes to one hue, gain to the other.
    lum = tree.nodes.new("CompositorNodeRGBToBW")
    n.put(lum.inputs[0], img)
    k = n.ramp(lum.outputs[0], 0.02, 0.6)

    def norm(c):
        c = lin(c)[:3]
        y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        return tuple(x / y for x in c)

    tone = n.mix(k, norm(s["shadow"]), norm(s["light"]))
    img = n.mix(s["tint"], img, n.mix(1.0, img, tone, "MULTIPLY"))
    if s["sat"] != 1:
        img = n.n("CompositorNodeHueSat", Image=img, Saturation=s["sat"]).outputs[0]
    if s["contrast"]:
        # Contrast about middle grey in stops, so highlights keep their colour.
        c = tree.nodes.new("CompositorNodeColorBalance")
        c.inputs["Type"].default_value = "Offset/Power/Slope (ASC-CDL)"
        vals = [i for i in c.inputs if i.type == "VALUE"]
        p = 1 + s["contrast"]
        for i in vals:
            if i.name == "Power":
                i.default_value = p
            if i.name == "Slope":
                i.default_value = 0.18 ** (1 / p - 1)
        n.put(c.inputs["Image"], img)
        img = c.outputs[0]
    for asset, amount in (("Vignette", s["vignette"]), ("Sensor Noise", s["grain"])):
        grp = _builtin(asset) if amount else None
        if not grp:
            continue
        node = tree.nodes.new("CompositorNodeGroup")
        node.node_tree = grp
        n.put(node.inputs["Image"], img)
        if asset == "Vignette":
            node.inputs["Factor"].default_value = amount
            node.inputs["Feather"].default_value = 0.9
            node.inputs["Scale"].default_value = (0.95, 0.95)
        else:
            node.inputs["Luminance Noise"].default_value = amount
            node.inputs["Chroma Noise"].default_value = amount * 0.10
            node.inputs["Animated"].default_value = True
        img = node.outputs["Image"]
    n.put(tree.nodes.new("NodeGroupOutput").inputs[0], img)
    try:  # Blender 5.3: a stack of effects on the scene
        sc.compositor_effects.clear()
        sc.compositor_effects.new("Finish", effect=None).node_group = tree
    except (AttributeError, TypeError):
        try:
            sc.compositor_effects.new("Finish").node_group = tree
        except AttributeError:  # 5.0 to 5.2
            sc.compositing_node_group = tree
    log(f"finish: {name}")
    return tree
