// What a run is doing right now, and how long each step took. The runner keeps `live.json` in the
// video's folder up to date while it works and removes it when it stops, so the control panel can
// follow any run, whether the panel or a terminal started it. Finished steps go to `timings.jsonl`,
// which the panel's estimates learn from.
import fs from "node:fs";
import path from "node:path";
import { onLog } from "./log";
import type { VideoStore } from "./store";

export interface Live {
  pid: number;
  /** When this run started. */
  since: string;
  /** The step being worked on; null while it checks which steps are already done. */
  stage: string | null;
  stageSince: string | null;
  /** How much of the step is done, 0 to 1, when the step can tell. */
  progress: number | null;
  /** The last thing it logged. */
  note: string | null;
  /** It is another film's turn (turns.ts): what this one waits for, and since when. */
  waiting?: { for: string; since: string } | null;
  beat: string;
}

export interface Timing {
  stage: string;
  at: string;
  seconds: number;
}

const LIVE = "live.json";
const TIMINGS = "timings.jsonl";
const BEAT_MS = 10_000;
/** A step can block Node for minutes (hashing a film, a long ffmpeg call), so a quiet run isn't a dead one. */
const DEAD_MS = 45 * 60_000;

let current: LiveRun | null = null;

/** Called by a step that knows how far along it is (0 to 1). */
export function progress(fraction: number): void {
  current?.progress(fraction);
}

/** For a step made of several pieces of work: what follows is piece `i` of `n`, and `progress` counts within it. */
export function piece(i: number, n: number): void {
  current?.piece(i, n);
}

/** The run has to wait for something another film is using. Call what it returns when the wait is over. The time isn't counted as work. */
export function waiting(what: string): () => void {
  return current?.wait(what) ?? (() => undefined);
}

export class LiveRun {
  private state: Live;
  private slice: [number, number] = [0, 1];
  private wrote = 0;
  private waits = 0;
  private readonly timer: NodeJS.Timeout;

  constructor(private readonly store: VideoStore) {
    const now = new Date().toISOString();
    this.state = { pid: process.pid, since: now, stage: null, stageSince: null, progress: null, note: null, beat: now };
    this.write(true);
    this.timer = setInterval(() => this.write(true), BEAT_MS);
    this.timer.unref();
    onLog((m) => {
      this.state.note = m.slice(0, 300);
      this.write();
    });
    current = this;
  }

  begin(stage: string): void {
    this.slice = [0, 1];
    this.state = { ...this.state, stage, stageSince: new Date().toISOString(), progress: null, note: null };
    this.write(true);
  }

  piece(i: number, n: number): void {
    this.slice = [i, n];
    this.progress(0);
  }

  progress(fraction: number): void {
    const [i, n] = this.slice;
    if (!Number.isFinite(fraction) || !(n > 0)) return;
    this.state.progress = (i + Math.max(0, Math.min(1, fraction))) / n;
    this.write();
  }

  wait(what: string): () => void {
    if (!this.waits++) this.state.waiting = { for: what, since: new Date().toISOString() };
    this.write(true);
    let over = false;
    return () => {
      if (over) return;
      over = true;
      const w = this.state.waiting;
      if (--this.waits || !w) return;
      // The step's clock moves on by as long as it stood still.
      if (this.state.stageSince) this.state.stageSince = new Date(Date.parse(this.state.stageSince) + Date.now() - Date.parse(w.since)).toISOString();
      this.state.waiting = null;
      this.write(true);
    };
  }

  /** The step is over. Only finished work is timed: a failure says nothing about how long the step takes. */
  finish(done: boolean): void {
    const { stage, stageSince } = this.state;
    if (done && stage && stageSince) {
      const row: Timing = { stage, at: new Date().toISOString(), seconds: Math.round((Date.now() - Date.parse(stageSince)) / 100) / 10 };
      this.store.appendJsonl(TIMINGS, row);
    }
    this.state = { ...this.state, stage: null, stageSince: null, progress: null };
    this.write(true);
  }

  close(): void {
    clearInterval(this.timer);
    onLog(null);
    if (current === this) current = null;
    fs.rmSync(this.store.path(LIVE), { force: true });
  }

  private write(now = false): void {
    if (!now && Date.now() - this.wrote < 700) return;
    this.wrote = Date.now();
    this.state.beat = new Date().toISOString();
    try {
      this.store.writeJson(LIVE, this.state);
    } catch {
      // The panel may be reading it at this moment (Windows refuses the swap): the next beat gets through.
      fs.rmSync(`${this.store.path(LIVE)}.tmp-${process.pid}`, { force: true });
    }
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The run working on this video, or null. A run that was killed leaves its file behind, so its process is checked. */
export function readLive(dir: string, now = Date.now()): Live | null {
  try {
    const live = JSON.parse(fs.readFileSync(path.join(dir, LIVE), "utf8")) as Live;
    return alive(live.pid) && now - Date.parse(live.beat) < DEAD_MS ? live : null;
  } catch {
    return null;
  }
}

export function readTimings(dir: string): Timing[] {
  const file = path.join(dir, TIMINGS);
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .flatMap((l) => {
      try {
        return l.trim() ? [JSON.parse(l) as Timing] : [];
      } catch {
        return []; // a line cut short by a stopped run
      }
    });
}
