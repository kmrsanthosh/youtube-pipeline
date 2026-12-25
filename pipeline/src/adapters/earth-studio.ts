// Renders a camera move in Google Earth Studio, the way a person would: open the site, drop the
// project on it, press Render, collect the frames. It runs in a visible Chrome window with a profile
// of its own, which you sign in to once by hand; nothing about the script is hidden from Google, and
// Google's credit stays in every frame.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page } from "playwright";
import { GPU_ARGS } from "../core/gpu";
import { log } from "../core/log";
import { progress } from "../core/progress";

const STUDIO = "https://earth.google.com/studio/";

export interface EarthRenderer {
  signedIn(): boolean;
  /** Renders the project and leaves its numbered frames in `dir`. */
  render(project: Record<string, unknown>, frames: number, dir: string): Promise<void>;
}

export class NotSignedIn extends Error {}

function chromePath(): string {
  const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter((x): x is string => !!x);
  const found = [process.env.CHROME_PATH, ...roots.map((r) => path.join(r, "Google", "Chrome", "Application", "chrome.exe")), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => p && fs.existsSync(p));
  if (!found) throw new Error("Google Chrome isn't installed (Earth Studio works in no other browser). Set CHROME_PATH if it is somewhere unusual");
  return found;
}

/** Your one sign-in, in a plain Chrome window with no script attached. Resolves when you close it. */
export async function signInToEarth(profile: string): Promise<void> {
  fs.mkdirSync(profile, { recursive: true });
  const child = spawn(chromePath(), [`--user-data-dir=${path.resolve(profile)}`, "--no-first-run", "--no-default-browser-check", "--new-window", STUDIO], { stdio: "ignore" });
  await new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", () => resolve());
  });
}

/**
 * Earth Studio asks for a folder to put the frames in, with a dialog no script can answer. It gets
 * the browser's own private folder instead, and the frames are copied out from there.
 */
const PRIVATE_FOLDER = `globalThis.__name ??= (f) => f; // tsx wraps the functions below in this
window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("frames", { create: true });`;

/** Runs in the page: every finished file in the private folder, with its size. */
async function listFrames(): Promise<{ path: string; size: number }[]> {
  const out: { path: string; size: number }[] = [];
  const walk = async (dir: FileSystemDirectoryHandle, at: string): Promise<void> => {
    for await (const [name, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (h.kind === "directory") await walk(h as FileSystemDirectoryHandle, `${at}${name}/`);
      // Its half-written files come and go while we look.
      else await (h as FileSystemFileHandle).getFile().then((f) => out.push({ path: at + name, size: f.size }), () => undefined);
    }
  };
  await walk(await navigator.storage.getDirectory(), "");
  return out;
}
async function readFrame(file: string): Promise<string> {
  const parts = file.split("/");
  let dir = await navigator.storage.getDirectory();
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  const blob = await (await dir.getFileHandle(parts.at(-1)!)).getFile();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
async function emptyFolder(): Promise<void> {
  const root = await navigator.storage.getDirectory();
  await root.removeEntry("frames", { recursive: true }).catch(() => undefined);
  await root.getDirectoryHandle("frames", { create: true }); // Earth Studio remembers this folder from last time
}

const text = (page: Page) => page.evaluate(() => document.body?.innerText ?? "").catch(() => "");

export class EarthStudio implements EarthRenderer {
  constructor(private readonly profile: string) {}

  signedIn(): boolean {
    return fs.existsSync(path.join(this.profile, "Default"));
  }

  async render(project: Record<string, unknown>, frames: number, dir: string): Promise<void> {
    const { chromium } = await import("playwright");
    const context: BrowserContext = await chromium.launchPersistentContext(path.resolve(this.profile), {
      executablePath: chromePath(),
      headless: false,
      viewport: null,
      // The window may sit behind your other work without the render slowing down.
      args: [...GPU_ARGS, "--window-size=1400,900", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
    });
    const page = context.pages()[0] ?? (await context.newPage());
    try {
      await page.addInitScript(PRIVATE_FOLDER);
      await page.goto(STUDIO, { waitUntil: "domcontentloaded", timeout: 90_000 });
      const start = page.getByRole("button", { name: "Blank project" });
      await start.waitFor({ state: "visible", timeout: 60_000 }).catch(async () => {
        const at = new URL(page.url());
        if (/signup/.test(at.pathname)) throw new NotSignedIn("this Google account has no access to Earth Studio yet: ask for it on the form at earth.google.com/studio/signup");
        if (at.hostname !== "earth.google.com") throw new NotSignedIn("Google is asking for a sign-in: run npm run pipe -- earth-login");
        throw new Error("Earth Studio's start screen didn't appear");
      });
      await page.evaluate(emptyFolder);
      await this.start(page, project);
      await this.collect(page, frames, dir);
      await this.sources(page, dir);
    } catch (e) {
      if (!(e instanceof NotSignedIn)) {
        fs.mkdirSync(path.dirname(dir), { recursive: true });
        const shot = path.join(path.dirname(dir), "earth-studio-problem.png");
        await page.screenshot({ path: shot }).then(() => log.warn(`Earth Studio's window when it stopped: ${shot}`), () => undefined);
      }
      throw e;
    } finally {
      await page.evaluate(emptyFolder).catch(() => undefined);
      await context.close().catch(() => undefined);
    }
  }

  private async start(page: Page, project: Record<string, unknown>): Promise<void> {
    const name = (project.settings as { name: string }).name;
    await page.getByRole("button", { name: "Dismiss", exact: true }).click({ timeout: 1500 }).catch(() => undefined); // "recover what you were working on?"
    await page.evaluate(([json, file]) => {
      const dt = new DataTransfer();
      dt.items.add(new File([json!], file!, { type: "application/json" }));
      for (const type of ["dragenter", "dragover", "drop"]) document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, [JSON.stringify(project), `${name}.esp`]);
    await page.waitForFunction((n) => document.title.includes(n), name, { timeout: 60_000 }).catch(() => {
      throw new Error("Earth Studio didn't open the project file");
    });
    await page.waitForTimeout(3000);
    await page.getByRole("button", { name: "Render", exact: true }).first().click({ timeout: 60_000 });
    const local = page.locator('input[name="renderDestination"][value="local"]');
    await local.waitFor({ state: "attached", timeout: 60_000 });
    // First-time tips lie over the dialog, sometimes one after another.
    const tips = async () => {
      for (let i = 0; i < 4; i++) {
        const tip = page.getByText("Got it", { exact: true }).filter({ visible: true }).first();
        if (!(await tip.click({ timeout: 1500 }).then(() => true, () => false))) return;
      }
    };
    await tips();
    // Some accounts open on Google's cloud video instead: frames made here are sharper and need no waiting in a queue.
    if (!(await local.isChecked())) await page.getByText("Image sequence (.jpeg)").first().click({ timeout: 10_000 });
    await tips();
    if (!(await local.isChecked())) throw new Error("couldn't choose image frames in the render dialog");
    const go = page.getByRole("button", { name: "Start", exact: true }).first();
    await go.waitFor({ state: "visible", timeout: 15_000 });
    // What Google requires, and what keeps the picture clean. Its defaults are right; if they ever change, stop.
    const dialog = await text(page);
    if (!/Attribution position\s*Bottom right/i.test(dialog)) throw new Error("the render dialog no longer puts Google's credit at the bottom right");
    if (!/Map style\s*Clean/i.test(dialog)) throw new Error("the render dialog no longer leaves the map labels out");
    const chosen = async () => !/choose folder/i.test(await text(page));
    if (!(await chosen())) {
      await page.getByRole("button", { name: /choose folder/i }).first().click({ timeout: 10_000 });
      await page.waitForTimeout(1000);
      if (!(await chosen())) throw new Error("Earth Studio didn't take the folder for its frames");
    }
    await go.click({ timeout: 10_000 });
    await go.waitFor({ state: "hidden", timeout: 30_000 }).catch(() => {
      throw new Error("Earth Studio didn't start rendering");
    });
  }

  /** Earth Studio lists whose pictures it used in a text file, written last. */
  private async sources(page: Page, dir: string): Promise<void> {
    for (let i = 0; i < 10; i++) {
      const f = (await page.evaluate(listFrames)).find((x) => /\.txt$/i.test(x.path) && x.size > 0);
      if (f) return fs.writeFileSync(path.join(dir, "ImagerySources.txt"), Buffer.from(await page.evaluate(readFrame, f.path), "base64"));
      await page.waitForTimeout(1000);
    }
    log.warn("Earth Studio left no list of imagery sources: only Google Earth is credited");
  }

  /** Copies the frames out while they are made, so a long render never fills the browser's memory. */
  private async collect(page: Page, frames: number, dir: string): Promise<void> {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const have = new Map<string, number>();
    let moved = Date.now();
    for (;;) {
      const files = (await page.evaluate(listFrames)).filter((f) => /\.jpe?g$/i.test(f.path) && f.size > 0);
      for (const f of files) {
        if (have.get(f.path) === f.size) continue;
        const data = Buffer.from(await page.evaluate(readFrame, f.path).catch(() => ""), "base64");
        // Still being written: it comes round again.
        if (data.length !== f.size || data[data.length - 2] !== 0xff || data[data.length - 1] !== 0xd9) continue;
        fs.writeFileSync(path.join(dir, path.posix.basename(f.path)), data);
        have.set(f.path, f.size);
        moved = Date.now();
        progress(have.size / frames);
        if (have.size % 30 === 0) log.info(`Earth Studio: ${have.size} of about ${frames} frames`);
      }
      const said = await text(page);
      if (have.size >= frames && !/Rendered:?\s*\d+\s*\/\s*\d+|Rendering/i.test(said)) return;
      if (have.size > frames) return;
      if (/Continue Rendering/i.test(said)) await page.getByRole("button", { name: "Continue Rendering" }).first().click({ timeout: 2000 }).catch(() => undefined);
      if (Date.now() - moved > 180_000) {
        if (have.size >= frames) return;
        throw new Error(`Earth Studio stopped after ${have.size} of ${frames} frames`);
      }
      await page.waitForTimeout(2000);
    }
  }
}
