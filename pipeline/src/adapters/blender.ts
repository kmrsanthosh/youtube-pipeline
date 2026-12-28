// Runs Blender headless with the template script. The Microsoft Store build can only be started
// through its launcher, which returns at once, so completion is detected by the done.json file
// the script writes. A normal install (blender.exe on PATH or BLENDER_BIN) is waited on directly.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onTheCard } from "../core/turns";

export const TEMPLATE_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "scenes3d", "render_shot.py");

const GPU_CHECK = path.join(path.dirname(TEMPLATE_SCRIPT), "gpu_check.py");

export interface BlenderSettings {
  template: "desk_bars" | "paper_stacks";
  bars: { label: string; value: number; highlight: boolean }[];
  /** The frame each bar starts to appear: when the narrator names it. */
  starts?: number[];
  fps: number;
  frames: number;
  width: number;
  height: number;
  samples: number;
  seed: number;
  out_dir: string;
  preview_frame?: number;
}

export interface BlenderResult {
  ok: boolean;
  seconds?: number;
  error?: string;
  /** The graphics card it rendered on. */
  gpu?: string;
  /** It stopped before rendering, because Blender chose a card other than `gpu.require`. */
  wrongCard?: boolean;
  /** It never got its turn at the card, which says nothing about the shot. */
  busy?: boolean;
  blender?: string;
}

/** Finds Blender: config/env path, then PATH, then the Microsoft Store launcher. */
export function findBlender(configured: string): { command: string; detached: boolean } | null {
  const candidates = [
    configured && configured !== "auto" ? configured : "",
    process.env.BLENDER_BIN ?? "",
    process.platform === "win32" ? "C:\\Program Files\\Blender Foundation\\Blender\\blender.exe" : "",
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return { command: c, detached: /launcher/i.test(c) };
  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    // App-execution aliases are reparse points that existsSync can't follow; lstat sees them.
    const store = path.join(process.env.LOCALAPPDATA, "Microsoft", "WindowsApps", "blender-launcher.exe");
    try {
      fs.lstatSync(store);
      return { command: store, detached: true };
    } catch {
      // not installed from the Store
    }
  }
  return null;
}

/** Blender itself waits too (scenes3d/studio/load.py), for one that outlived the run it belonged to. That wait doesn't use up its time. */
export const waitsItself = (outDir: string) => fs.existsSync(path.join(outDir, "waiting"));

export const runBlender = (...a: Parameters<typeof start>) => onTheCard(() => start(...a));

async function start(bin: { command: string; detached: boolean }, settingsFile: string, outDir: string, timeoutMs: number, requireGpu: string): Promise<BlenderResult> {
  const done = path.join(outDir, "done.json");
  const gpuFile = path.join(outDir, "gpu.txt");
  for (const f of [done, gpuFile, path.join(outDir, "waiting")]) fs.rmSync(f, { force: true });
  const args = ["-b", "--factory-startup", "--python", GPU_CHECK, "--python", TEMPLATE_SCRIPT, "--", settingsFile, requireGpu];
  const child = spawn(bin.command, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout?.on("data", (d: Buffer) => (log = (log + d.toString("utf8")).slice(-4000)));
  child.stderr?.on("data", (d: Buffer) => (log = (log + d.toString("utf8")).slice(-4000)));
  const exited = new Promise<number | null>((resolve) => child.on("close", resolve));
  child.on("error", () => undefined);

  let started = Date.now();
  for (;;) {
    if (waitsItself(outDir)) started = Date.now();
    if (fs.existsSync(done)) {
      try {
        const result = JSON.parse(fs.readFileSync(done, "utf8")) as BlenderResult;
        return { ...result, gpu: fs.existsSync(gpuFile) ? fs.readFileSync(gpuFile, "utf8") : "unknown" };
      } catch {
        // being written; try again
      }
    }
    if (Date.now() - started > timeoutMs) {
      child.kill();
      return { ok: false, error: `timed out after ${Math.round(timeoutMs / 60000)} min` };
    }
    // A directly-run Blender that exits without done.json crashed before the script finished.
    if (!bin.detached && child.exitCode !== null) {
      await exited;
      if (!fs.existsSync(done)) return { ok: false, error: `Blender exited with code ${child.exitCode}: ${log.slice(-600)}` };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}
