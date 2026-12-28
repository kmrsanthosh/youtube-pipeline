"""Checks a scene before it is rendered, and the pictures after. Each finding says what is wrong,
with what, and how bad: "stop" (do not render), "fix" (visible fault) or "note"."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

from .core import bbox, fcurves


def _finite(v):
    return all(math.isfinite(x) for x in v)


def _see_through(o):
    if o.get("haze") or o.hide_render:
        return True
    for s in o.material_slots:
        m = s.material
        if m and any(w in m.name.lower() for w in ("glass", "haze", "cloud", "volume", "water")):
            return True
    return False


def cast(origin, direction, far, deps, skip=8):
    """The first solid thing along a ray: (object, distance, point)."""
    sc = bpy.context.scene
    o, d, gone = Vector(origin), Vector(direction).normalized(), 0.0
    for _ in range(skip):
        ok, p, _n, _i, obj, _m = sc.ray_cast(deps, o, d, distance=far - gone)
        if not ok:
            return None, far, None
        gone += (p - o).length
        if not _see_through(obj):
            return obj, gone, p
        o = p + d * 0.002
        gone += 0.002
    return None, far, None


def tail(frames, subject):
    """How suddenly the subject slides across the picture in the last frame's motion blur, as a share
    of its width: near 0 when camera and subject both go on, large when one of them stops there."""
    from bpy_extras.object_utils import world_to_camera_view

    sc, at = bpy.context.scene, []
    for sub in (0.0, 0.25):
        for f in (frames - 1, frames):
            sc.frame_set(f, subframe=sub)
            bpy.context.view_layer.update()
            p = world_to_camera_view(sc, sc.camera, Vector(subject() if callable(subject) else subject))
            at.append((p.x, p.y))
    (a0, b0, a1, b1) = at
    return math.hypot((b1[0] - b0[0]) - (a1[0] - a0[0]), (b1[1] - b0[1]) - (a1[1] - a0[1]))


def scene(frames=120, subject=None, people=(), missing=(), allow_near=0.12, samples=7, own=(), pulls=False):
    """The technical checks of a scene. subject: a point that must stay in view, or a function that gives it at the current frame."""
    sc = bpy.context.scene
    out = []

    def add(level, what, why):
        out.append({"level": level, "what": what, "why": why})

    for m in missing:
        add("note", m.get("id", "?"), f"{m.get('kind')} missing, a procedural stand-in was used: {m.get('error', '')[:120]}")
    for im in bpy.data.images:
        if im.source == "FILE" and im.filepath and not im.packed_file and not os.path.exists(bpy.path.abspath(im.filepath, library=im.library)):
            add("stop", im.name, "its image file is not on the disk")
    trees = [("material " + m.name, m.node_tree) for m in bpy.data.materials if m.node_tree] + [("group " + g.name, g) for g in bpy.data.node_groups]
    for name, t in trees:
        bad = sum(1 for ln in t.links if not ln.is_valid)
        if bad:
            add("fix", name, f"{bad} node link(s) do not fit their sockets")
        for n in t.nodes:
            if n.bl_idname == "NodeUndefined":
                add("stop", name, "holds a node this Blender does not know")
            if hasattr(n, "node_tree") and n.node_tree is None and n.type == "GROUP":
                add("stop", name, f"node '{n.name}' has lost its group")
            if n.type == "TEX_IMAGE" and n.image is None:
                add("fix", name, f"image node '{n.name}' has no image")
    shown = [o for o in sc.objects if not o.hide_render or fcurves(o)]
    for o in shown:
        if not (_finite(o.location) and _finite(o.scale) and _finite(o.rotation_euler)):
            add("stop", o.name, "its place, turn or size is not a number")
        elif max(map(abs, o.scale)) > 5000 or max(map(abs, o.location)) > 1e5:
            add("fix", o.name, "it is absurdly large or far away")
        if o.type == "MESH":
            if not o.data.polygons and not o.modifiers and not o.data.edges:
                add("note", o.name, "the mesh is empty")
            elif len(o.data.vertices) < 200000:
                a = np.empty(len(o.data.vertices) * 3, np.float32)
                o.data.vertices.foreach_get("co", a)
                if not np.isfinite(a).all():
                    add("stop", o.name, "the mesh holds points that are not numbers")
            if o.data.polygons and not any(s.material for s in o.material_slots) and not o.modifiers and o.visible_camera and not o.get("cutter"):
                add("fix", o.name, "it has no material and would render plain white")
        for m in o.modifiers:
            if m.type == "NODES" and m.node_group is None:
                add("stop", o.name, "its Geometry Nodes modifier has no group")
            if m.type == "BOOLEAN" and m.object is None:
                add("fix", o.name, "a cut has lost its cutter")
    n_bad = 0
    for o in [*sc.objects, *(x.data for x in sc.objects if x.type in ("CAMERA", "LIGHT"))]:
        for fc in fcurves(o):
            for k in fc.keyframe_points:
                if not _finite(k.co):
                    n_bad += 1
    if n_bad:
        add("stop", "animation", f"{n_bad} keyframe(s) are not numbers")

    cam = sc.camera
    if cam is None:
        add("stop", "camera", "the scene has none")
        return out
    # What the camera meets along the way
    from bpy_extras.object_utils import world_to_camera_view

    prev, speeds = None, []
    now = sc.frame_current
    near_hits, hidden, outside, soft, sunk, headless = [], [], [], [], [], []
    who = {o.name for p in people for o in p.everything()} | {o.name for o in own}
    for f in sorted({1 + round((frames - 1) * i / max(1, samples - 1)) for i in range(samples)}):
        sc.frame_set(f)
        cam = sc.camera
        deps = bpy.context.evaluated_depsgraph_get()
        mw = cam.matrix_world
        eye = mw.translation.copy()
        if prev is not None:
            speeds.append((eye - prev[1]).length / max(1, f - prev[0]) * sc.render.fps)
        prev = (f, eye)
        hw = 18 / cam.data.lens
        ok, _p, _n, _i, over, _m = sc.ray_cast(deps, eye, Vector((0, 0, 1)), distance=60)
        if ok and over.name.split(".")[0] in ("Sea", "Water", "Terrain", "Ground"):
            sunk.append((f, over.name))
        for p in people:
            h = p.head()  # not the middle of the whole body: arms that reach forward would move it towards the camera
            top, chest = (world_to_camera_view(sc, cam, h + Vector((0, 0, z))) for z in (0.12, -0.40))
            if chest.z > 1.1 and 0 < chest.x < 1 and 0 < chest.y < 1 and top.y > 1.03:
                headless.append((f, p.name))
        for u in (-0.9, -0.45, 0, 0.45, 0.9):
            for v in (-0.5, 0, 0.5):
                d = mw.to_3x3() @ Vector((u * hw, v * hw, -1))
                obj, dist, _ = cast(eye, d, allow_near * 40, deps)
                if obj is not None and dist < allow_near:
                    near_hits.append((f, obj.name, round(dist, 3)))
        if subject is not None:
            t = Vector(subject() if callable(subject) else subject)
            p = world_to_camera_view(sc, cam, t)
            if not (0.03 < p.x < 0.97 and 0.03 < p.y < 0.97 and p.z > 0):
                outside.append(f)
            else:
                gap = (t - eye).length
                dof = cam.data.dof
                if dof.use_dof and dof.focus_object and not (pulls and f > frames * 0.35):
                    # The blur of a point, as a share of the picture's width
                    lens, at = cam.data.lens / 1000, max(0.01, -(mw.inverted() @ dof.focus_object.matrix_world.translation).z)
                    far = max(0.01, -(mw.inverted() @ t).z)
                    if lens * lens / dof.aperture_fstop * abs(far - at) / (far * max(0.001, at - lens)) / 0.036 > 0.008:
                        soft.append(f)
                obj, dist, _ = cast(eye, t - eye, gap, deps)
                if obj is not None and dist < gap * 0.86 and obj.name not in who:
                    hidden.append((f, obj.name))
    if near_hits:
        add("fix", "camera", f"it nearly touches {near_hits[0][1]} ({near_hits[0][2]} m, frame {near_hits[0][0]})")
    if outside:
        add("fix", "framing", f"the subject is out of the picture at {'the start' if outside[0] == 1 else 'the end' if outside[-1] >= frames - 1 and len(outside) == 1 else f'frame {outside[0]}'} ({len(outside)} of {samples} moments)")
    if soft:
        add("fix", "camera", f"the subject is out of focus, first at frame {soft[0]}")
    if sunk:
        add("fix", "camera", f"it is below {sunk[0][1]} at frame {sunk[0][0]}")
    if len(headless) > samples / 2:
        add("fix", "framing", f"the picture cuts off the head of {headless[0][1]}")
    if len(hidden) > samples / 2:
        add("fix", "framing", f"{hidden[0][1]} hides the subject")
    if speeds and max(speeds) > 6 * (sum(speeds) / len(speeds) + 0.05):
        add("fix", "camera", "it jumps")
    if subject is not None and frames > 2 and tail(frames, subject) > 0.0015:
        add("fix", "camera", "it stops before the subject does, which smears the last frame")
    # People stand on something and do not stand in each other
    sc.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    feet = []
    for p in people:
        lo, hi = bbox(p.everything())
        root = p.root.matrix_world.translation
        feet.append((p.name, root.copy()))
        o = Vector((root.x, root.y, lo.z + 0.45))
        ok, pt, *_ = _down(o, deps, who)
        if not ok:
            add("fix", p.name, "there is no floor under them")
        elif abs(pt.z - lo.z) > 0.06 and not p.seated:
            add("fix", p.name, f"their feet are {abs(pt.z - lo.z) * 100:.0f} cm {'above' if lo.z > pt.z else 'below'} the floor")
        del hi
    for i, (a, pa) in enumerate(feet):
        for b, pb in feet[i + 1 :]:
            if (pa - pb).length < 0.42:
                add("fix", f"{a} and {b}", "they stand in the same place")
    sc.frame_set(now)
    return out


def _down(o, deps, skip):
    sc = bpy.context.scene
    for _ in range(12):
        ok, p, n, i, obj, m = sc.ray_cast(deps, o, Vector((0, 0, -1)), distance=5)
        if not ok:
            return False, None
        if obj.name not in skip and not _see_through(obj):
            return True, p
        o = p - Vector((0, 0, 0.003))
    return False, None


def picture(path, focus=None):
    """Measures one frame. focus: where the subject is, (x, y) from the top left, 0..1."""
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    a = a.reshape(h, w, 4)[::-1, :, :3]  # what is on the screen: display values, 0..1
    y = a @ np.array((0.2126, 0.7152, 0.0722), np.float32)
    m = {"mean": float(y.mean()), "contrast": float(y.std()), "black": float((y < 0.02).mean()), "white": float((y > 0.985).mean()), "p5": float(np.percentile(y, 5)), "p95": float(np.percentile(y, 95))}
    rg, yb = a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    m["colour"] = float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))
    g = np.abs(np.diff(y, axis=0))[:, :-1] + np.abs(np.diff(y, axis=1))[:-1]
    m["detail"] = float(g.mean())
    if focus:
        x0, y0 = int(max(0, (focus[0] - 0.09)) * w), int(max(0, (focus[1] - 0.14)) * h)
        x1, y1 = int(min(1, focus[0] + 0.09) * w), int(min(1, focus[1] + 0.14) * h)
        part = y[y0:y1, x0:x1]
        if part.size > 100:
            m["subject"] = float(part.mean())
            m["subjectContrast"] = float(part.std())
            m["subjectDetail"] = float(g[y0:y1, x0:x1].mean())
    out = []
    if m["p95"] < 0.04:
        out.append({"level": "stop", "what": "picture", "why": "it is black"})
    elif m["p95"] < 0.22:
        out.append({"level": "fix", "what": "picture", "why": "it is too dark to read on a phone"})
    if m["white"] > 0.12:
        out.append({"level": "fix", "what": "picture", "why": f"{m['white'] * 100:.0f}% of it is burnt out"})
    if m["contrast"] < 0.045:
        out.append({"level": "fix", "what": "picture", "why": "it is flat, with almost no contrast"})
    if "subject" in m and m["subject"] < 0.045 and m["subjectContrast"] < 0.04:
        out.append({"level": "fix", "what": "subject", "why": "it is lost in the dark"})
    return {k: round(v, 4) for k, v in m.items()}, out


def sequence(folder, first, last, whole):
    """After rendering: every frame is there, whole, and none is black or stuck."""
    out, tiny, prev = [], [], None
    lost = [f for f in range(first, last + 1) if not whole(os.path.join(folder, f"f_{f:04d}.png"))]
    if lost:
        out.append({"level": "stop", "what": "frames", "why": f"{len(lost)} missing or cut short, first {lost[0]}"})
    sizes = [os.path.getsize(os.path.join(folder, f"f_{f:04d}.png")) for f in range(first, last + 1) if f not in set(lost)]
    if sizes:
        mid = sorted(sizes)[len(sizes) // 2]
        for f, s in zip(range(first, last + 1), sizes):
            if s < mid * 0.2:
                tiny.append(f)
            prev = s
        if tiny:
            out.append({"level": "fix", "what": "frames", "why": f"{len(tiny)} are nearly empty, first {tiny[0]}"})
    del prev
    return out
