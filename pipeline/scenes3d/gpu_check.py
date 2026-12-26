# Runs in Blender just before render_shot.py: writes the graphics card Blender chose to
# <out_dir>/gpu.txt, and stops if it isn't the one the pipeline asked for.
#   blender ... --python gpu_check.py --python render_shot.py -- settings.json NVIDIA
# It also keeps a buffer (studio/load.py): low priority, one Blender at a time, and a pause before a
# frame when the card is hot or memory is short.
# A file of its own, because a change to render_shot.py re-renders every cached 3D shot.
import importlib.util
import json
import os
import sys
import time

import bpy
import gpu

_spec = importlib.util.spec_from_file_location("load", os.path.join(os.path.dirname(os.path.abspath(__file__)), "studio", "load.py"))
load = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(load)


def stop(out, result):
    done = os.path.join(out, "done.json")
    with open(done + ".tmp", "w", encoding="utf-8") as fh:
        json.dump({"ok": False, **result}, fh)
    os.replace(done + ".tmp", done)
    os._exit(1)


def keep_buffer(out):
    looked = [0.0]

    @bpy.app.handlers.persistent  # render_shot.py starts from an empty file, which drops the others
    def before_frame(*_):
        if time.time() - looked[0] < 2:
            return
        try:
            load.room()
        except load.NoRoom as e:
            stop(out, {"error": str(e)})
        looked[0] = time.time()

    bpy.app.handlers.render_pre.append(before_frame)
    load.polite()
    try:
        load.turn()
    except load.NoRoom as e:
        stop(out, {"error": str(e)})


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :]
    want = argv[1] if len(argv) > 1 else ""
    with open(argv[0], encoding="utf-8") as fh:
        out = json.load(fh)["out_dir"]
    os.makedirs(out, exist_ok=True)
    try:
        if hasattr(gpu, "init"):
            gpu.init()  # with no window, Blender sets up the card only when asked
        name = gpu.platform.renderer_get()
        vendor = gpu.platform.vendor_get()
    except Exception as e:
        name, vendor = f"unknown ({e})", ""
    with open(os.path.join(out, "gpu.txt"), "w", encoding="utf-8") as fh:
        fh.write(name)
    if want.lower() not in f"{vendor} {name}".lower():
        stop(out, {"wrongCard": True, "error": f"Blender chose {name}"})
    keep_buffer(out)


main()
