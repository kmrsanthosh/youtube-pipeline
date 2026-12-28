# Builds and renders one scene from its description. Run headless:
#   blender -b --factory-startup --python make_scene.py -- scene.json
# Writes into the description's out_dir: f_0001.png… (or still.png), track.json, report.json, state.json
# while it works, and done.json at the end ({"ok": true, …} or the error). Frames that are already there
# are kept, so a render that was interrupted carries on where it stopped.
import json
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def main():
    from studio import load

    path = sys.argv[sys.argv.index("--") + 1]
    with open(path, encoding="utf-8") as fh:
        spec = json.load(fh)
    out = spec["out_dir"]
    os.makedirs(out, exist_ok=True)
    started = time.time()

    def write(name, value):
        tmp = os.path.join(out, f"{name}.{os.getpid()}.tmp")
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(value, fh)
        load.replace(tmp, os.path.join(out, name))

    write("state.json", {"pid": os.getpid(), "stage": "building"})
    done = {"ok": False, "error": "it stopped without a reason"}
    try:
        from studio import assets, build, check, core, models, render, shelf

        import bpy

        core.log_to(os.path.join(out, "log.txt"))
        assets.configure(spec.get("assets") or os.path.join(HERE, "..", "data", "blender-assets"), offline=bool(spec.get("offline")))
        shelf.ROOT = spec.get("shelf") or shelf.ROOT
        load.turn(out=out)
        profile = spec.get("profile", "standard")
        s = build.make(spec)
        write("state.json", {"pid": os.getpid(), "stage": "checking"})
        report = build.settle(s, out, int(spec.get("tries", 3)))
        report["used"] = [*assets.USED.values(), *models.USED.values()]
        report["buildSeconds"] = s.seconds
        report["angle"] = getattr(s, "angle", None)
        stop = [f for f in report["findings"] if f["level"] == "stop"]
        if stop:
            write("report.json", report)
            raise RuntimeError("; ".join(f"{f['what']}: {f['why']}" for f in stop))
        card = render.configure(spec.get("width", 1920), spec.get("height", 1080), s.fps, s.frames, profile, spec.get("engine", "CYCLES"), spec.get("samples"), s.volumes, need=spec.get("gpu", ""), seed=spec.get("seed", 0) % 1000)
        t = build.track(s)
        if t:
            write("track.json", t)
        if spec.get("save_blend"):
            bpy.ops.wm.save_as_mainfile(filepath=spec["save_blend"], compress=True, copy=True)
        if spec.get("stills"):
            report["measured"] = {}
            for f in spec["stills"]:
                at = os.path.join(out, f"still_{int(f)}.png")
                render.still(at, int(f))
                report["measured"][str(f)], faults = check.picture(at)
                faults = build.readable(s, report["measured"][str(f)], faults)
                report["findings"] += [x for x in faults if x not in report["findings"]]
        elif spec.get("still"):
            took = render.still(os.path.join(out, "still.png"), int(spec["still"]))
            report["stillSeconds"] = took
            report["subject"] = build.stage.seen(s)
            m, seen = check.picture(os.path.join(out, "still.png"))
            report["measured"], report["findings"] = m, report["findings"] + [f for f in build.readable(s, m, seen) if f not in report["findings"]]
        else:
            n = min(s.frames, int(spec.get("last") or s.frames))

            def tick(f, took):
                write("state.json", {"pid": os.getpid(), "stage": "rendering", "frame": f, "frames": n, "secondsPerFrame": round(took, 2)})

            report["frames"] = render.frames(out, 1, n, tick=tick)
            report["findings"] += check.sequence(out, 1, n, render.whole_png)
            lost = [f for f in report["findings"] if f["what"] == "frames" and f["level"] == "stop"]
            if lost:
                raise RuntimeError(lost[0]["why"])
        write("report.json", report)
        done = {"ok": True, "seconds": round(time.time() - started), "gpu": card, "blender": bpy.app.version_string, "findings": report["findings"]}
    except Exception as e:
        wrong = type(e).__name__ == "WrongCard"
        done = {"ok": False, "busy": type(e).__name__ == "Busy", "wrongCard": wrong, "gpu": str(e) if wrong else None, "error": f"{type(e).__name__}: {e}", "trace": traceback.format_exc()[-3000:]}
        traceback.print_exc()
        if "core" in locals():
            core.log(done["trace"])
    write("done.json", done)


main()
