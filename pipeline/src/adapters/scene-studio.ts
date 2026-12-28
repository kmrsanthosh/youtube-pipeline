// Runs the scene engine (scenes3d/) in Blender, one job at a time: pictures of models to choose from,
// quick test pictures of a scene, or all of its frames. The engine keeps a buffer on the computer itself
// (scenes3d/studio/load.py) and carries on with the frames that are missing after an interruption.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Finding } from "../checks/staged";
import { onTheCard } from "../core/turns";
import { TEMPLATE_SCRIPT, waitsItself } from "./blender";

const HOME = path.dirname(TEMPLATE_SCRIPT);
export type StudioScript = "make_scene.py" | "look_models.py" | "make_people.py";
/** The free generator that make_people.py uses, with its data: a Blender profile of its own (scenes3d/README.md). */
const GENERATOR = path.join(HOME, "..", "data", "human-generator", "profile");
export const canMakePeople = () => fs.existsSync(path.join(GENERATOR, "extensions"));

export interface ModelRow {
  uid: string;
  name: string;
  author: string;
  license: string;
  path: string;
  faces?: number;
}
export interface UsedAsset {
  id: string;
  kind: string;
  title: string;
  authors: string[];
  source: string;
  library?: string;
  license?: string;
  licenseUrl?: string;
}
export interface StudioDone {
  ok: boolean;
  error?: string;
  seconds?: number;
  gpu?: string | null;
  wrongCard?: boolean;
  /** It never got its turn at the graphics card, which says nothing about the scene. */
  busy?: boolean;
  /** make_scene.py */
  findings?: Finding[];
  /** look_models.py: what was found, by number. */
  models?: Record<string, { ok: boolean; thing?: string | null; row?: ModelRow; size?: [number, number, number]; error?: string }>;
  searchFailed?: string;
  /** make_people.py: who could be made. */
  people?: Record<string, { ok: boolean; error?: string | null }>;
}
export interface SceneReport {
  used: UsedAsset[];
  findings: Finding[];
  subject?: { x: number; y: number; width: number; height: number } | null;
}
export type Studio = (script: StudioScript, job: Record<string, unknown>, dir: string, o: { timeoutMs: number; onFrame?: (frame: number, of: number) => void }) => Promise<StudioDone>;

const read = <T>(file: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null; // not there, or being written
  }
};

/** The cast's files are large: each is read again only when it has changed. */
const hashes = new Map<string, { at: string; hash: string }>();
function fileHash(f: string): string {
  const s = fs.statSync(f);
  const at = `${s.size} ${s.mtimeMs}`;
  const known = hashes.get(f);
  if (known?.at === at) return known.hash;
  const hash = createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  hashes.set(f, { at, hash });
  return hash;
}

/** Changes when the engine or its cast does, so that a scene made by an older one is made again. */
export function studioHash(): string {
  const h = createHash("sha256");
  const all = (dir: string, ending: string) => fs.readdirSync(dir).filter((x) => x.endsWith(ending)).sort().map((x) => path.join(dir, x));
  for (const f of [path.join(HOME, "make_scene.py"), path.join(HOME, "library", "known.json"), ...all(path.join(HOME, "studio"), ".py"), ...all(path.join(HOME, "library", "pages"), ".png"), ...all(path.join(HOME, "library", "people"), ".blend")]) h.update(fileHash(f));
  return h.digest("hex");
}

/** Changes when people would come out differently. */
export const peopleHash = () => createHash("sha256").update(studioHash() + fileHash(path.join(HOME, "make_people.py"))).digest("hex");

export const makeStudio = (bin: { command: string; detached: boolean }): Studio => (...a) => onTheCard(() => make(bin, ...a));

async function make(bin: { command: string; detached: boolean }, ...[script, job, dir, o]: Parameters<Studio>): Promise<StudioDone> {
  // Absolute: Blender works from its own folder.
  const out = path.resolve(dir);
  fs.mkdirSync(out, { recursive: true });
  const [done, state, file] = ["done.json", "state.json", "job.json"].map((f) => path.join(out, f)) as [string, string, string];
  for (const f of [done, state, path.join(out, "waiting")]) fs.rmSync(f, { force: true });
  fs.writeFileSync(file, JSON.stringify({ ...job, out_dir: out }, null, 1));
  const people = script === "make_people.py"; // the only script that needs an add-on, from a profile that has nothing else in it
  const child = spawn(bin.command, ["-b", ...(people ? [] : ["--factory-startup"]), "--python-exit-code", "1", "--python", path.join(HOME, script), "--", file], { windowsHide: true, stdio: "ignore", env: people ? { ...process.env, BLENDER_USER_RESOURCES: GENERATOR } : process.env });
  let failed: string | null = null;
  child.on("error", (e) => (failed = e.message));
  let started = Date.now();
  for (;;) {
    if (waitsItself(out)) started = Date.now();
    const result = read<StudioDone>(done);
    if (result) return result;
    const now = read<{ pid: number; frame?: number; frames?: number }>(state);
    if (now?.frame && now.frames) o.onFrame?.(now.frame, now.frames);
    if (failed) return { ok: false, error: `Blender did not start: ${failed}` };
    // The launcher of the Store version ends at once, so whether Blender is still there is asked of Blender itself.
    const gone = bin.detached ? now !== null && !alive(now.pid) : child.exitCode !== null;
    if (gone && !fs.existsSync(done)) return { ok: false, error: `Blender stopped before it finished${tail(out)}` };
    if (Date.now() - started > o.timeoutMs) {
      if (now) stop(now.pid); // only the Blender this call started: it wrote its own number down
      else child.kill();
      return { ok: false, error: `timed out after ${Math.round(o.timeoutMs / 60_000)} min` };
    }
    await new Promise((r) => setTimeout(r, 700));
  }
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};
const stop = (pid: number) => {
  try {
    process.kill(pid);
  } catch {
    // already gone
  }
};
const tail = (out: string) => {
  try {
    return `: ${fs.readFileSync(path.join(out, "log.txt"), "utf8").trim().split("\n").slice(-3).join(" / ").slice(-400)}`;
  } catch {
    return "";
  }
};
