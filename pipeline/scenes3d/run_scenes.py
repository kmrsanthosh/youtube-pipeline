# Renders scene descriptions from the command line, one after the other, outside the video pipeline:
#   python run_scenes.py scenes.json [--timeout 600] [--only name,name] [--still 40] [--profile preview]
# scenes.json: a list of descriptions, each with a "name". Results go to <out>/<name>/.
import argparse
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))


def blender():
    for c in (os.environ.get("BLENDER_BIN"), shutil.which("blender"), r"C:\Program Files\Blender Foundation\Blender\blender.exe", os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "WindowsApps", "blender-launcher.exe")):
        if c and os.path.lexists(c):
            return c
    sys.exit("Blender was not found; set BLENDER_BIN")


def alive(pid):
    if os.name == "nt":
        return str(pid) in subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def run(spec, timeout, exe):
    out = spec["out_dir"]
    os.makedirs(out, exist_ok=True)
    done, state = os.path.join(out, "done.json"), os.path.join(out, "state.json")
    for f in (done, state, os.path.join(out, "still.png")):  # an old picture must not pass for a new one
        if os.path.exists(f):
            os.remove(f)
    path = os.path.join(out, "scene.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=1)
    ours = subprocess.Popen([exe, "-b", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(HERE, "make_scene.py"), "--", path], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    t, pid = time.time(), None
    while time.time() - t < timeout:
        if os.path.exists(done):
            with open(done, encoding="utf-8") as fh:
                return json.load(fh)
        if pid is None and os.path.exists(state):
            try:
                with open(state, encoding="utf-8") as fh:
                    pid = json.load(fh)["pid"]
            except (OSError, ValueError):
                pass
        elif pid and int(time.time() - t) % 10 == 0 and not (ours.poll() is None if ours.pid == pid else alive(pid)):  # the Store launcher starts Blender as somebody else's child
            time.sleep(1)
            if not os.path.exists(done):
                return {"ok": False, "error": "Blender stopped before it finished"}
        time.sleep(0.5)
    if pid is None or pid == ours.pid:
        ours.kill()
    elif pid:  # only the Blender this call started
        subprocess.run(["taskkill", "/PID", str(pid), "/F"] if os.name == "nt" else ["kill", str(pid)], capture_output=True)
    return {"ok": False, "error": f"timed out after {timeout} s"}


def main():
    a = argparse.ArgumentParser()
    a.add_argument("scenes")
    a.add_argument("--out", default="")
    a.add_argument("--timeout", type=float, default=600)
    a.add_argument("--only", default="")
    a.add_argument("--still", type=int, default=0)
    a.add_argument("--profile", default="")
    a.add_argument("--save-blend", action="store_true")
    o = a.parse_args()
    with open(o.scenes, encoding="utf-8") as fh:
        specs = json.load(fh)
    only = set(filter(None, o.only.split(",")))
    out = os.path.abspath(o.out or os.path.splitext(o.scenes)[0])
    todo = []
    for s in specs:
        if only and s["name"] not in only:
            continue
        s = {**s, "out_dir": os.path.join(out, s["name"])}
        if o.still:
            s["still"] = min(o.still, s.get("frames", 120))
        if o.profile:
            s["profile"] = o.profile
        if o.save_blend:
            s["save_blend"] = os.path.join(out, s["name"], f"{s['name']}.blend")
        todo.append(s)
    for home, _, files in os.walk(HERE):
        for f in files:
            if f.endswith(".py"):
                with open(os.path.join(home, f), encoding="utf-8") as fh:
                    compile(fh.read(), f, "exec")  # a typing mistake shows here, not after Blender has started
    exe, bad = blender(), 0
    for s in todo:  # never side by side: see studio/load.py
        r = run(s, o.timeout, exe)
        bad += not r["ok"]
        faults = [f"{f['level']}: {f['what']}: {f['why']}" for f in r.get("findings", []) if f["level"] != "note"]
        print(f"{s['name']}: {'ok' if r['ok'] else 'FAILED ' + r.get('error', '')} {r.get('seconds', '')}s", *faults, sep="\n   ", flush=True)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
