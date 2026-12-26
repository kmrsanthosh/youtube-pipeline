"""Small helpers over the Blender 5 Python interfaces, so nothing else has to know the version."""
import math
import random
import sys
import time

import bpy
from mathutils import Matrix, Vector

LOG = []
LOG_FILE = None


def log(*parts):
    line = " ".join(str(p) for p in parts)
    LOG.append(line)
    line = f"[studio {time.strftime('%H:%M:%S')}] {line}"
    print(line, flush=True)
    if LOG_FILE:
        with open(LOG_FILE, "a", encoding="utf-8") as fh:
            fh.write(line + "\n")


def log_to(path):
    """Also keeps the log in a file: Blender from the Microsoft Store shows its output to nobody."""
    global LOG_FILE
    LOG_FILE = path
    open(path, "w").close()


def lin(h, a=1.0):
    """'#RRGGBB' to the linear colour that materials and lamps take. A tuple is passed through."""
    if not isinstance(h, str):
        return (*h[:3], h[3] if len(h) > 3 else a)
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb], a)


def kelvin(k):
    """The linear colour of a lamp at a colour temperature (approximation by Tanner Helland)."""
    t = k / 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else (0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04)
    return lin("#%02x%02x%02x" % tuple(int(max(0, min(255, c))) for c in (r, g, b)))[:3]


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    LOG.clear()


def collection(name, parent=None):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def new_object(name, data, coll=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, data)
    o.location = loc
    o.rotation_euler = rot
    return link(o, coll)


def empty(name, loc=(0, 0, 0), coll=None):
    o = new_object(name, None, coll, loc)
    o.empty_display_size = 0.1
    return o


def look_at(obj, target):
    d = Vector(target) - obj.matrix_world.translation if obj.parent else Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def bbox(objs):
    """World-space bounds of objects, from their evaluated geometry."""
    deps = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in objs if isinstance(objs, (list, tuple, set)) else [objs]:
        if o.type not in ("MESH", "CURVE", "FONT"):
            continue
        e = o.evaluated_get(deps)
        for c in e.bound_box:
            v = e.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, v))
            hi = Vector(map(max, hi, v))
    return lo, hi


def descend(obj):
    return [obj, *obj.children_recursive]


def key(obj, path, value, frame, index=-1, interp=None):
    """Sets and keys a property; interp: BEZIER, LINEAR, CONSTANT, SINE, CUBIC, EXPO…"""
    if index >= 0:
        getattr(obj, path)[index] = value
    else:
        setattr(obj, path, value)
    obj.keyframe_insert(path, index=index, frame=frame)
    if interp:
        for fc in fcurves(obj):
            if fc.data_path == path and (index < 0 or fc.array_index == index):
                for k in fc.keyframe_points:
                    if abs(k.co.x - frame) < 0.01:
                        k.interpolation = interp


def fcurves(idblock):
    """All F-curves of a data-block. Actions are layered since Blender 5, so go through the slot."""
    ad = getattr(idblock, "animation_data", None)
    if not ad or not ad.action:
        return []
    out = []
    for layer in ad.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                if bag.slot == ad.action_slot:
                    out.extend(bag.fcurves)
    return out


def smooth(obj, angle=35):
    """Smooth shading that keeps edges sharper than the angle."""
    me = obj.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if hasattr(me, "set_sharp_from_angle"):
        me.set_sharp_from_angle(angle=math.radians(angle))
    return obj


def rng(seed, *salt):
    return random.Random("|".join(map(str, (seed, *salt))))


def argv():
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


__all__ = [n for n in dir() if not n.startswith("_")]
