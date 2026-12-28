// Each video is a folder of artifacts plus state.json. Artifacts are plain JSON/Markdown/text so
// you can open and read every one of them.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { LimitSchema } from "./usage-limit";

export const StageStatus = z.enum(["done", "failed", "waiting", "blocked"]);
export type StageStatus = z.infer<typeof StageStatus>;

export const StageStateSchema = z.object({
  status: StageStatus,
  inputHash: z.string(),
  finishedAt: z.string(),
  message: z.string().optional(),
  /** Set when a usage limit stopped it: it carries on once the limit resets. */
  limit: LimitSchema.optional(),
});
export type StageState = z.infer<typeof StageStateSchema>;

export const VideoStateSchema = z.object({
  id: z.string(),
  topic: z.string(),
  angleHint: z.string().nullable().default(null),
  createdAt: z.string(),
  stages: z.record(z.string(), StageStateSchema),
  /** The AI that makes this film, from the first call to the last. Missing in films from before each had its own (core/ai.ts). */
  ai: z.object({ provider: z.string(), model: z.string() }).optional(),
  /** Shorts and no long film: how many of them (core/shorts.ts). */
  shortsOnly: z.number().int().min(1).max(3).optional(),
  /** The film is finished and stays as it is: runs only make its Shorts, until they are done (`shorts <id>`). */
  justShorts: z.boolean().optional(),
  /** Notes you attach with `pipe rerun --note`, fed to the stage named. */
  notes: z.record(z.string(), z.array(z.string())).default({}),
  approvals: z
    .record(
      z.string(),
      z.object({
        at: z.string(),
        mode: z.enum(["manual", "auto"]),
        /** Fingerprint of what was approved; any later change voids the approval. */
        hash: z.string(),
        override: z.string().nullable().default(null),
        /** Final cut only: approving it also said to upload it. Older approvals never did, so they upload nothing by themselves. */
        upload: z.boolean().optional(),
      }),
    )
    .default({}),
});
export type VideoState = z.infer<typeof VideoStateSchema>;

export function sha256(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

export class VideoStore {
  readonly dir: string;
  constructor(
    readonly root: string,
    readonly id: string,
  ) {
    this.dir = path.join(root, "videos", id);
  }

  static create(root: string, topic: string, angleHint: string | null, now = new Date()): VideoStore {
    const date = now.toISOString().slice(0, 10);
    let id = `${date}-${slugify(topic) || "video"}`;
    let n = 2;
    fs.mkdirSync(path.join(root, "videos"), { recursive: true });
    // Making the folder claims the name: the same topic may be started twice at once, on two AIs.
    for (;;) {
      try {
        fs.mkdirSync(path.join(root, "videos", id));
        break;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
        id = `${date}-${slugify(topic) || "video"}-${n++}`;
      }
    }
    const store = new VideoStore(root, id);
    store.saveState({
      id,
      topic,
      angleHint,
      createdAt: now.toISOString(),
      stages: {},
      notes: {},
      approvals: {},
    });
    return store;
  }

  static list(root: string): string[] {
    const dir = path.join(root, "videos");
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, "state.json")))
      .map((d) => d.name)
      .sort();
  }

  exists(): boolean {
    return fs.existsSync(path.join(this.dir, "state.json"));
  }

  path(rel: string): string {
    return path.join(this.dir, rel);
  }

  has(rel: string): boolean {
    return fs.existsSync(this.path(rel));
  }

  state(): VideoState {
    return VideoStateSchema.parse(this.readJson("state.json"));
  }

  saveState(state: VideoState): void {
    this.writeJson("state.json", state);
  }

  updateState(fn: (s: VideoState) => void): VideoState {
    const s = this.state();
    fn(s);
    this.saveState(s);
    return s;
  }

  readText(rel: string): string {
    return fs.readFileSync(this.path(rel), "utf8");
  }

  writeText(rel: string, text: string): void {
    const file = this.path(rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Write then rename, so a crash never leaves half a file behind.
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, text, "utf8");
    fs.renameSync(tmp, file);
  }

  readJson<T = unknown>(rel: string): T {
    return JSON.parse(this.readText(rel)) as T;
  }

  read<T>(rel: string, schema: z.ZodType<T>): T {
    return schema.parse(this.readJson(rel));
  }

  writeJson(rel: string, data: unknown): void {
    this.writeText(rel, JSON.stringify(data, null, 2) + "\n");
  }

  appendJsonl(rel: string, row: unknown): void {
    const file = this.path(rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(row) + "\n", "utf8");
  }

  readJsonl<T = unknown>(rel: string): T[] {
    if (!this.has(rel)) return [];
    return this.readText(rel)
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as T);
  }

  /** Fingerprint of artifact files, used to decide whether a stage must re-run. */
  hashFiles(rels: string[]): string {
    const h = crypto.createHash("sha256");
    for (const rel of rels) {
      h.update(rel + "\0");
      if (this.has(rel)) updateFromFile(h, this.path(rel));
      else h.update("<missing>");
      h.update("\0");
    }
    return h.digest("hex");
  }
}

/** Feeds a file to a hash piece by piece: a full-length 4K film is larger than Node will read at once. */
function updateFromFile(h: crypto.Hash, file: string): void {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.allocUnsafe(8 << 20);
    for (let n = fs.readSync(fd, buf, 0, buf.length, null); n > 0; n = fs.readSync(fd, buf, 0, buf.length, null)) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Puts a finished file in the place of an earlier one. Windows refuses to rename over a file that is
 * open, and the panel's player keeps the film open, but it does let an open file be moved aside.
 */
export function replaceFile(from: string, to: string): void {
  const dir = path.dirname(to);
  const old = `${path.basename(to)}.old-`;
  const aside = path.join(dir, `${old}${Date.now()}`);
  const had = fs.existsSync(to);
  try {
    if (had) fs.renameSync(to, aside);
  } catch (e) {
    throw new Error(`${path.basename(to)} is open in another program (a video player?): close it and try again. The new one is ready as ${path.basename(from)}`, { cause: e });
  }
  try {
    fs.renameSync(from, to);
  } catch (e) {
    if (had) fs.renameSync(aside, to);
    throw e;
  }
  // One that can't be deleted yet goes the next time.
  for (const f of fs.readdirSync(dir)) {
    if (!f.startsWith(old)) continue;
    try {
      fs.rmSync(path.join(dir, f), { force: true });
    } catch {}
  }
}

export function sha256File(file: string): string {
  const h = crypto.createHash("sha256");
  updateFromFile(h, file);
  return h.digest("hex");
}
