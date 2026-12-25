# Runs in Blender just before render_shot.py: writes the graphics card Blender chose to
# <out_dir>/gpu.txt, and stops if it isn't the one the pipeline asked for.
#   blender ... --python gpu_check.py --python render_shot.py -- settings.json NVIDIA
# A file of its own, because a change to render_shot.py re-renders every cached 3D shot.
import json
import os
import sys

import gpu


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
        done = os.path.join(out, "done.json")
        with open(done + ".tmp", "w", encoding="utf-8") as fh:
            json.dump({"ok": False, "wrongCard": True, "error": f"Blender chose {name}"}, fh)
        os.replace(done + ".tmp", done)
        os._exit(1)


main()
