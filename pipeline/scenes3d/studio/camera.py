"""The camera. A shot is chosen by what it must say; a move only happens when it adds something.

`shoot()` takes a subject, a shot type and a move, works out distance from the lens and the size
wanted in the frame, and keys the path. Focus follows an empty, so it can be pulled.
"""
import math

import bpy
from mathutils import Vector

from .core import bbox, empty, fcurves, look_at, new_object

# How much of the frame height the subject fills, the lens (mm) and the f-stop at human scale.
SHOTS = {
    "establishing": (0.35, 24, 8.0), "wide": (0.55, 28, 5.6), "full": (0.85, 35, 4.0), "medium": (1.4, 45, 2.8),
    "close": (2.4, 70, 2.2), "macro": (1.1, 100, 4.0), "tele": (0.7, 135, 4.0), "drone": (0.4, 24, 11.0),
    "hero": (0.75, 32, 4.0), "over the shoulder": (1.5, 50, 2.0),
}
SENSOR = 36.0
# An upright picture (a Short) is narrow: at the same lens the camera would have to stand far too close to fill it.
UPRIGHT = 1.5


def lens_for(lens, aspect):
    """The lens that gives an upright picture the perspective this one gives a wide picture."""
    return lens * UPRIGHT if aspect < 1 else lens


def distance_for(size, lens, fill, aspect=16 / 9):
    """How far a camera must be for something of this size to fill that share of the frame height."""
    fov_h = 2 * math.atan(SENSOR / aspect / 2 / lens)
    return size / fill / (2 * math.tan(fov_h / 2))


def make(lens=45, fstop=2.8, name="Camera"):
    d = bpy.data.cameras.new(name)
    d.lens, d.sensor_width, d.clip_start, d.clip_end = lens, SENSOR, 0.02, 20000
    d.sensor_fit = "HORIZONTAL"  # the lens means the picture's width, upright ones included: all framing counts on it
    d.dof.use_dof = fstop < 22
    d.dof.aperture_fstop = fstop
    d.dof.aperture_blades = 7
    o = new_object(name, d)
    if not bpy.context.scene.camera:
        bpy.context.scene.camera = o
    return o


def _ease(t, kind):
    if kind == "linear":
        return t
    if kind == "settle":  # quick to start, eases to rest
        return 1 - (1 - t) ** 2.4
    if kind == "smooth":
        return t * t * (3 - 2 * t)
    # "drift": starts and ends already moving, as a documentary move cut in the middle does
    return 0.82 * t + 0.18 * t * t * (3 - 2 * t)


def path(cam, points, aims, frames, start=1, ease="drift", focus=None, roll=0.0, step=1, breathe=0.0, seed=0):
    """Moves the camera along a smooth curve through points while it looks along aims.
    The path is keyed on every frame, so its speed is even whatever the spacing of the points, up to
    both ends: curves between fewer keys flatten at the first and the last, and the camera brakes."""
    pts, tgt = [Vector(p) for p in points], [Vector(a) for a in aims]

    def spline(ps, u):
        if len(ps) == 1:
            return ps[0].copy()
        x = u * (len(ps) - 1)
        i = min(int(x), len(ps) - 2)
        t = x - i
        a, b = ps[i], ps[i + 1]
        p0 = ps[i - 1] if i else a * 2 - b
        p3 = ps[i + 2] if i + 2 < len(ps) else b * 2 - a
        return 0.5 * (2 * a + (b - p0) * t + (2 * p0 - 5 * a + 4 * b - p3) * t * t + (3 * a - p0 - 3 * b + p3) * t**3)

    # Arc-length table: equal time covers equal distance.
    n = 120
    xs = [spline(pts, i / n) for i in range(n + 1)]
    ds = [0.0]
    for a, b in zip(xs, xs[1:]):
        ds.append(ds[-1] + (b - a).length)

    def at(u):
        if ds[-1] < 1e-6:
            return u
        want = u * ds[-1]
        for i in range(n):
            if ds[i + 1] >= want:
                return (i + (want - ds[i]) / max(1e-9, ds[i + 1] - ds[i])) / n
        return 1.0

    cam.rotation_mode = "QUATERNION"
    last = None
    keys = sorted({start + min(frames - 1, i) for i in range(0, frames + step - 1, step)})

    def on(f):
        t = _ease((f - start) / max(1, frames - 1), ease)
        return spline(pts, at(t)), spline(tgt, t)

    end = start + frames - 1
    if frames > 1:
        # One frame past the end: the last frame's motion blur looks beyond it, and a camera that
        # stops there while its subject goes on smears the subject.
        keys.append(end + 1)
    for f in keys:
        if f > end:
            (l0, a0), (l1, a1) = on(end - 1), on(end)
            loc, aim = l1 * 2 - l0, a1 * 2 - a0
        else:
            loc, aim = on(f)
        if breathe:  # a held camera is never perfectly still
            s = f / 30 + seed
            loc = loc + Vector((math.sin(s * 1.1) + 0.5 * math.sin(s * 2.7 + 1), math.sin(s * 0.9 + 2), math.sin(s * 1.3 + 4) + 0.4 * math.sin(s * 3.1))) * breathe * 0.01
        q = (aim - loc).to_track_quat("-Z", "Y")
        if roll:
            from mathutils import Quaternion

            q = q @ Quaternion((0, 0, 1), math.radians(roll))
        if last is not None and q.dot(last) < 0:
            q.negate()
        last = q
        cam.location, cam.rotation_quaternion = loc, q
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_quaternion", frame=f)
    for fc in fcurves(cam):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR" if step == 1 else "BEZIER"
            k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
    target = empty("Focus", tgt[0])
    cam.data.dof.focus_object = target
    pulls = focus or [(0.0, None), (1.0, None)]
    for t, p in pulls:
        f = start + round(t * (frames - 1))
        target.location = Vector(p) if p is not None else spline(tgt, _ease(t, ease))
        target.keyframe_insert("location", frame=f)
    return cam


def shoot(subject, shot="medium", move="push", frames=120, angle=25, height=None, aim=0.55, amount=0.14, size=None, lens=None, fstop=None, ease="drift", breathe=0.0, start=1, cam=None, fill=None, offset=(0, 0, 0)):
    """subject: objects or (centre, height). angle: degrees round from the subject's front (-Y).
    move: static | push | pull | arc | crane | track | rise. amount: how far, as a share of distance."""
    f, l, stop = SHOTS[shot]
    if isinstance(subject, tuple):
        c, h = Vector(subject[0]), subject[1]
        base = c - Vector((0, 0, h / 2))
    else:
        lo, hi = bbox(subject)
        h = max(hi.z - lo.z, (hi.x - lo.x) * 9 / 16)
        base = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    h = size or h
    l = lens or l
    d = distance_for(h, l, fill or f)
    target = base + Vector((0, 0, h * aim)) + Vector(offset)
    z = height if height is not None else target.z

    def pos(a, dist, up=0.0):
        a = math.radians(a)
        return Vector((target.x + math.sin(a) * dist, target.y - math.cos(a) * dist, z + up))

    k = amount
    moves = {
        "static": [pos(angle, d)],
        "push": [pos(angle, d * (1 + k)), pos(angle, d * (1 - k * 0.4))],
        "pull": [pos(angle, d * (1 - k * 0.4)), pos(angle, d * (1 + k))],
        "arc": [pos(angle - 60 * k, d), pos(angle, d * 0.97), pos(angle + 60 * k, d * 0.95)],
        "crane": [pos(angle, d, -d * k * 0.4), pos(angle, d, d * k)],
        "rise": [pos(angle, d * (1 - k), 0), pos(angle, d * (1 + k), d * k * 1.6)],
        "track": [pos(angle, d) + Vector((-d * k, 0, 0)), pos(angle, d) + Vector((d * k, 0, 0))],
    }
    cam = cam or make(l, fstop or stop)
    aims = [target + Vector((-d * k, 0, 0)), target + Vector((d * k, 0, 0))] if move == "track" else [target]
    return path(cam, moves[move], aims, frames, start, ease, breathe=breathe)


def cut_to(cam, frame):
    """Makes this camera the one rendered from a frame on: an edit inside one scene."""
    m = bpy.context.scene.timeline_markers.new(cam.name, frame=frame)
    m.camera = cam


__all__ = ["SHOTS", "distance_for", "make", "path", "shoot", "cut_to", "look_at"]
