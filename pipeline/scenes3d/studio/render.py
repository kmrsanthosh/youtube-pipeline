"""Rendering: quality profiles, the graphics card, and frames that survive an interruption."""
import json
import os
import struct
import time

import bpy

from .core import log

PROFILES = {
    # samples, noise threshold, resolution share, texture size, what it is for
    "preview": dict(samples=24, noise=0.12, scale=0.5, res="1k"),
    "development": dict(samples=48, noise=0.06, scale=0.75, res="2k"),
    "standard": dict(samples=96, noise=0.03, scale=1.0, res="2k"),
    "high": dict(samples=160, noise=0.02, scale=1.0, res="2k"),
    "final": dict(samples=256, noise=0.012, scale=1.0, res="4k"),
}


def card():
    """Turns on the graphics card for Cycles; returns its name, or None when there is only the CPU."""
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.refresh_devices()
        found = [d for d in prefs.devices if d.type == kind]
        if found:
            for d in prefs.devices:
                d.use = d.type == kind
            return kind, found[0].name
    return None, None


def configure(width=1920, height=1080, fps=30, frames=120, profile="standard", engine="CYCLES", samples=None, volumes=False, motion_blur=True, look="AgX - Medium High Contrast", exposure=0.0, seed=0, need=""):
    sc = bpy.context.scene
    p = PROFILES[profile]
    r = sc.render
    r.engine = {"CYCLES": "CYCLES", "EEVEE": "BLENDER_EEVEE"}[engine]
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, round(100 * p["scale"])
    r.fps, sc.frame_start, sc.frame_end = fps, 1, frames
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    r.image_settings.compression = 15
    r.use_persistent_data = True  # nothing that stands still is loaded again for the next frame
    r.use_motion_blur, r.motion_blur_shutter = motion_blur, 0.5
    r.compositor_device = "GPU"
    r.threads_mode = "AUTO"  # every processor thread
    paper = bool(sc.get("paper"))  # AgX rolls every colour off towards grey, as film does; card keeps the colour it was dyed
    sc.view_settings.view_transform = "Khronos PBR Neutral" if paper else "AgX"
    sc.view_settings.look = "None" if paper else look
    sc.view_settings.exposure = exposure
    kind, name = card()
    if need and need.lower() not in (name or "").lower():
        raise WrongCard(name or "no graphics card")
    if engine == "CYCLES":
        c = sc.cycles
        c.device = "GPU" if kind else "CPU"
        c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples or p["samples"], True, p["noise"]
        if profile == "standard" and not samples and "room_mist" in sc:
            # Long indirect paths indoors, especially through a light shaft.
            c.samples, c.adaptive_threshold = (36, 0.05) if sc["room_mist"] else (56, 0.042)
        c.use_denoising = True
        c.denoiser = "OPTIX" if kind == "OPTIX" else "OPENIMAGEDENOISE"
        c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 8, 3, 4, 8
        c.volume_bounces, c.transparent_max_bounces = 0, 16
        c.volume_biased, c.volume_step_rate, c.volume_max_steps = True, 4.0, 64
        # In a room with mist few samples meet many lamps: without a limit some leave red sparks on skin.
        c.sample_clamp_indirect, c.sample_clamp_direct = 6.0, 6.0 if sc.get("room_mist") else 0.0
        c.caustics_reflective = c.caustics_refractive = False
        c.blur_glossy = 1.0
        c.use_light_tree = True
        c.seed = seed
        c.use_animated_seed = not paper  # the grain of the card must not swim
        if paper:
            c.sample_clamp_indirect = 4.0
        c.use_auto_tile = False
        r.use_simplify = True
        c.texture_limit_render = {"1k": "1024", "2k": "2048", "4k": "4096"}[p["res"]]
    else:
        e = sc.eevee
        e.taa_render_samples = samples or max(32, p["samples"] // 2)
        e.use_raytracing = True
        e.ray_tracing_options.resolution_scale = "1"
        e.shadow_ray_count, e.shadow_step_count = 3, 8
        e.use_overscan, e.overscan_size = True, 5
        e.volumetric_tile_size, e.volumetric_samples, e.use_volumetric_shadows = "2", 128, True
    log(f"render: {engine} {profile}, {r.resolution_x * r.resolution_percentage // 100} px wide, on {name or 'the CPU'} ({kind})")
    return name


class WrongCard(RuntimeError):
    pass


def whole_png(path):
    """True for a finished PNG. An interrupted render leaves one that is cut short."""
    try:
        with open(path, "rb") as fh:
            if fh.read(8) != b"\x89PNG\r\n\x1a\n":
                return False
            fh.seek(-12, os.SEEK_END)
            tail = fh.read(12)
        return struct.unpack(">I", tail[:4])[0] == 0 and tail[4:8] == b"IEND"
    except (OSError, struct.error):
        return False


def frames(out_dir, first, last, step=1, tick=None):
    """Renders the frames that are not there yet, one file each, and notes the speed.
    Run again after an interruption, it carries on from the first missing frame."""
    sc = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)
    took, kept = [], 0
    for f in range(first, last + 1, step):
        path = os.path.join(out_dir, f"f_{f:04d}.png")
        if whole_png(path):
            kept += 1
            continue
        t = time.time()
        sc.frame_set(f)
        tmp = os.path.join(out_dir, f"part_{f:04d}.png")
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        os.replace(tmp, path)
        took.append(time.time() - t)
        if tick:
            tick(f, took[-1])
    stats = {"rendered": len(took), "kept": kept, "secondsPerFrame": round(sum(took) / len(took), 2) if took else 0, "slowest": round(max(took), 2) if took else 0}
    with open(os.path.join(out_dir, "frames.json"), "w", encoding="utf-8") as fh:
        json.dump(stats, fh)
    log(f"frames: {stats}")
    return stats


def still(path, frame=1):
    sc = bpy.context.scene
    sc.frame_set(frame)
    sc.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return round(time.time() - t, 2)
