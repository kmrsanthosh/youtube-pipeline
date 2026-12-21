# Blender template renderer (plan stage 9, tier 2). Run headless:
#   blender -b --factory-startup --python render_shot.py -- settings.json
# It reads one settings file, builds the scene from a template in the Paper desk house style,
# renders PNG frames with EEVEE, and writes <out_dir>/done.json ({"ok": true} or the error).
# Templates are code, not free-form: the data, camera path and seed change; the style does not.
import json
import math
import os
import random
import sys
import time
import traceback

import bpy
from mathutils import Matrix, Vector

PAPER = "#E9E0CF"
DESK = "#E2D8C6"
SHEET = "#EFE8DA"
BLOCK = "#CFC6B5"
SIGNAL = "#C2410C"


def hex_rgba(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    # Materials take linear colour; convert from sRGB.
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


def node_tree(mat):
    try:
        mat.use_nodes = True  # deprecated (always on) in newer Blender; harmless where it exists
    except Exception:
        pass
    return mat.node_tree


def paper_material(name, color, roughness=0.92, bump=0.08, fibre_scale=60.0):
    """Matte paper: a flat colour with fine fibre noise in the bump and a touch in the colour."""
    mat = bpy.data.materials.new(name)
    nt = node_tree(mat)
    bsdf = nt.nodes.get("Principled BSDF")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = fibre_scale
    noise.inputs["Detail"].default_value = 8.0
    bmp = nt.nodes.new("ShaderNodeBump")
    bmp.inputs["Strength"].default_value = bump
    nt.links.new(noise.outputs["Fac"], bmp.inputs["Height"])
    nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = 0.06
    mix.inputs["A"].default_value = hex_rgba(color)
    mix.inputs["B"].default_value = hex_rgba("#B9AE98")
    nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
    # Keep the variation subtle: scale the noise down before it drives the mix.
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 0.12
    nt.links.new(noise.outputs["Fac"], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_box(name, size, material, bevel=0.02):
    """A box with its origin at the centre of its base, so scaling Z grows it up from the desk."""
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.transform(Matrix.Translation((0, 0, 0.5)))
    obj.scale = size
    obj.data.materials.append(material)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    bpy.ops.object.shade_smooth()
    return obj


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def key_scale_z(obj, full_z, start, frames, steps=6):
    """Grows an object from the desk with an ease-out, keyed at a few points."""
    for i in range(steps + 1):
        t = i / steps
        obj.scale.z = max(0.001, full_z * ease_out(t))
        obj.keyframe_insert("scale", index=2, frame=start + round(t * frames))


def build_desk(rng):
    world = bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    wnt = node_tree(world)
    bg = wnt.nodes.get("Background")
    bg.inputs[0].default_value = hex_rgba(DESK)
    bg.inputs[1].default_value = 0.5

    bpy.ops.mesh.primitive_plane_add(size=600)  # big enough that its edge never shows
    desk = bpy.context.active_object
    desk.name = "Desk"
    desk.data.materials.append(paper_material("DeskPaper", DESK, roughness=0.95, bump=0.05, fibre_scale=90))


def build_lights():
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 2.7
    sun_data.angle = math.radians(14)  # soft-edged shadows, like a window
    sun_data.color = (1.0, 0.96, 0.9)
    sun = bpy.data.objects.new("Sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(14), math.radians(28))
    bpy.context.scene.collection.objects.link(sun)

    fill_data = bpy.data.lights.new("Fill", type="AREA")
    fill_data.energy = 140
    fill_data.size = 8
    fill_data.color = (0.92, 0.95, 1.0)
    fill = bpy.data.objects.new("Fill", fill_data)
    fill.location = (-6, -5, 6)
    fill.rotation_euler = (math.radians(55), 0, math.radians(-50))
    bpy.context.scene.collection.objects.link(fill)


def template_desk_bars(s, rng):
    """Matte paper blocks on the desk, the highlighted one in the accent colour."""
    bars = s["bars"]
    vmax = max(abs(b["value"]) for b in bars) or 1
    n = len(bars)
    spacing = 1.7
    tallest = 3.0
    mats = {True: paper_material("Accent", SIGNAL, 0.85), False: paper_material("Block", BLOCK)}
    for i, b in enumerate(bars):
        h = max(0.04, abs(b["value"]) / vmax * tallest)
        obj = add_box(f"Bar{i}", (0.95, 0.95, h), mats[bool(b["highlight"])], bevel=0.035)
        obj.location = ((i - (n - 1) / 2) * spacing + rng.uniform(-0.04, 0.04), rng.uniform(-0.05, 0.05), 0)
        obj.rotation_euler.z = math.radians(rng.uniform(-3.5, 3.5))  # set down by hand, not by robot
        key_scale_z(obj, h, start=4 + i * 5, frames=28)
    return (n - 1) * spacing + 1, tallest


def template_paper_stacks(s, rng):
    """Piles of paper sheets, one pile per value: the more money, the taller the pile."""
    bars = s["bars"]
    vmax = max(abs(b["value"]) for b in bars) or 1
    n = len(bars)
    spacing = 1.9
    sheet_h = 0.045
    max_sheets = 58
    mats = {True: paper_material("AccentSheet", SIGNAL, 0.85, 0.04), False: paper_material("Sheet", SHEET, 0.9, 0.04)}
    meshes = {}
    for i, b in enumerate(bars):
        count = max(1, round(abs(b["value"]) / vmax * max_sheets))
        hl = bool(b["highlight"])
        cx = (i - (n - 1) / 2) * spacing
        for k in range(count):
            if hl not in meshes:
                obj = add_box(f"S{i}_{k}", (1.2, 0.62, sheet_h), mats[hl], bevel=0.004)
                meshes[hl] = obj.data
            else:
                obj = bpy.data.objects.new(f"S{i}_{k}", meshes[hl])
                bpy.context.scene.collection.objects.link(obj)
                obj.scale = (1.2, 0.62, sheet_h)
                mod = obj.modifiers.new("Bevel", "BEVEL")
                mod.width = 0.004
            z = k * sheet_h * 1.02
            obj.location = (cx + rng.uniform(-0.035, 0.035), rng.uniform(-0.03, 0.03), z)
            obj.rotation_euler.z = math.radians(rng.uniform(-4, 4))
            # Each sheet drops onto the pile, one after another.
            start = 2 + i * 6 + k
            obj.location.z = z + 0.7
            obj.keyframe_insert("location", index=2, frame=start)
            obj.location.z = z
            obj.keyframe_insert("location", index=2, frame=start + 5)
    return (n - 1) * spacing + 1.3, max_sheets * sheet_h


TEMPLATES = {"desk_bars": template_desk_bars, "paper_stacks": template_paper_stacks}


def build_camera(span, height, frames, rng):
    target = bpy.data.objects.new("Target", None)
    # Aim a little below the middle, leaving the top of the frame clear for the heading.
    target.location = (0, 0, height * 0.3)
    bpy.context.scene.collection.objects.link(target)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 50
    cam_data.dof.use_dof = True  # shallow focus: the tabletop-miniature look of the house style
    cam_data.dof.focus_object = target
    cam_data.dof.aperture_fstop = 2.4
    cam = bpy.data.objects.new("Camera", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    dist = max(10.0, span * 2.1 + height * 1.4 + 4.5)
    a0 = math.radians(-14 + rng.uniform(-4, 4))
    a1 = a0 + math.radians(7 + rng.uniform(0, 3))
    for frame, a, d in ((1, a0, dist), (frames, a1, dist * 0.93)):
        cam.location = (math.sin(a) * d, -math.cos(a) * d, d * 0.36 + height * 0.35)
        cam.keyframe_insert("location", frame=frame)


def configure(s):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    try:
        scene.eevee.taa_render_samples = int(s.get("samples", 48))
    except Exception:
        pass
    scene.view_settings.view_transform = "Standard"  # keep the house colours as specified
    scene.render.resolution_x = int(s["width"])
    scene.render.resolution_y = int(s["height"])
    scene.render.resolution_percentage = 100
    scene.render.fps = int(s["fps"])
    scene.frame_start = 1
    scene.frame_end = int(s["frames"])
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(s["out_dir"], "f_")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :]
    with open(argv[0], encoding="utf-8") as fh:
        s = json.load(fh)
    os.makedirs(s["out_dir"], exist_ok=True)
    done = os.path.join(s["out_dir"], "done.json")
    started = time.time()
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        rng = random.Random(int(s.get("seed", 1)))
        configure(s)
        build_desk(rng)
        build_lights()
        span, height = TEMPLATES[s["template"]](s, rng)
        build_camera(span, height, int(s["frames"]), rng)
        if s.get("preview_frame"):
            bpy.context.scene.frame_set(int(s["preview_frame"]))
            bpy.context.scene.render.filepath = os.path.join(s["out_dir"], "preview.png")
            bpy.ops.render.render(write_still=True)
        else:
            bpy.ops.render.render(animation=True)
        result = {"ok": True, "seconds": round(time.time() - started, 1), "blender": bpy.app.version_string}
    except Exception as e:  # the pipeline falls back to the Remotion version of the shot
        result = {"ok": False, "error": f"{type(e).__name__}: {e}", "trace": traceback.format_exc()[-2000:]}
    with open(done + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(result, fh)
    os.replace(done + ".tmp", done)


main()
