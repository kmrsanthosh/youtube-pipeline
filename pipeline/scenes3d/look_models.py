# Finds downloadable models and pictures each from four sides, for choosing between them. Run headless:
#   blender -b --factory-startup --python look_models.py -- job.json
# job.json: {"out_dir": …, "each": 4, "things": [{"id": …, "find": ["wording", …]}]}, or with "models":
# [{"id": …, "file": ….glb}] for files that are there. Writes <n>.png for each, and done.json with what was found.
import json
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def main():
    from studio import load

    with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as fh:
        job = json.load(fh)
    out, started, seen = job["out_dir"], time.time(), {}
    done = {"ok": True}
    with open(os.path.join(out, "state.json"), "w", encoding="utf-8") as fh:
        json.dump({"pid": os.getpid()}, fh)
    try:
        import bpy

        from studio import core, models, shelf

        core.log_to(os.path.join(out, "log.txt"))
        shelf.ROOT = job.get("shelf") or shelf.ROOT
        load.turn(out=out)
        todo, n = list(job.get("models", [])), 0
        for t in job.get("things", []):
            try:
                found = [m for m in shelf.search(t["find"], int(job.get("each", 4)) + 3) if m["bytes"] < 90e6 and m["uid"] not in t.get("not", [])]
            except OSError as e:
                core.log(f"look: {e}")
                done["searchFailed"] = str(e)[:200]
                continue
            got = 0
            for m in found:
                if got == int(job.get("each", 4)):
                    break
                try:
                    n, got = n + 1, got + 1
                    todo.append({"id": str(n), "thing": t["id"], "row": m, "file": shelf.fetch(m)})
                except (OSError, ValueError) as e:
                    got -= 1
                    core.log(f"look: {m['name']}: {e}")
        for m in todo:
            try:
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.ops.preferences.addon_enable(module="cycles")
                models.forget()
                seen[m["id"]] = {"ok": True, "thing": m.get("thing"), "row": m.get("row"), **models.sheet(m["file"], os.path.join(out, m["id"] + ".png"))}
            except Exception as e:  # one bad file must not cost the others
                traceback.print_exc()
                seen[m["id"]] = {"ok": False, "thing": m.get("thing"), "error": f"{type(e).__name__}: {e}"[:300]}
            core.log(f"look: {m['id']} {seen[m['id']].get('error', 'ok')}")
    except Exception as e:
        traceback.print_exc()
        done = {"ok": False, "busy": type(e).__name__ == "Busy", "error": f"{type(e).__name__}: {e}"}
    done.update(seconds=round(time.time() - started, 1), models=seen)
    with open(os.path.join(out, "done.json.tmp"), "w", encoding="utf-8") as fh:
        json.dump(done, fh)
    load.replace(os.path.join(out, "done.json.tmp"), os.path.join(out, "done.json"))


main()
