// Free archives allow so many requests a minute. One queue per service keeps to that, instead of
// being refused and then waiting much longer. Films made at the same time share the queue: the archive
// counts them as one, and a refused search is a picture the film goes without.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inTurn } from "./turns";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Pace {
  private tail: Promise<unknown> = Promise.resolve();
  private recent: number[] = [];
  private notBefore = 0;
  private readonly file: string;

  /** `perMinute` as a function, so it can depend on settings read later. */
  constructor(
    private readonly service: string,
    private readonly perMinute: () => number,
  ) {
    this.file = path.join(os.tmpdir(), `${process.env.PIPELINE_TURNS || "halfpenny"}-pace-${service}.json`);
  }

  /** Runs fn when its turn comes: one request at a time, never more than perMinute in any minute. */
  run<T>(fn: () => Promise<T>): Promise<T> {
    const turn = this.tail.then(() =>
      inTurn(`pace-${this.service}`, null, async () => {
        this.read();
        for (let ms = this.delay(); ms > 0; ms = this.delay()) await wait(ms);
        this.recent.push(Date.now());
        try {
          return await fn();
        } finally {
          this.write();
        }
      }),
    );
    this.tail = turn.catch(() => undefined);
    return turn;
  }

  /** The service asked for a rest. */
  rest(ms: number): void {
    this.notBefore = Math.max(this.notBefore, Date.now() + ms);
  }

  /** What the other films asked for in the last minute. */
  private read(): void {
    try {
      const s = JSON.parse(fs.readFileSync(this.file, "utf8")) as { recent: number[]; notBefore: number };
      this.recent = s.recent;
      this.notBefore = Math.max(this.notBefore, s.notBefore);
    } catch {
      // the first request, or a file cut short: only this film's own are known
    }
  }

  private write(): void {
    try {
      fs.writeFileSync(this.file, JSON.stringify({ recent: this.recent, notBefore: this.notBefore }));
    } catch {
      // the next request writes it
    }
  }

  private delay(): number {
    const now = Date.now();
    this.recent = this.recent.filter((t) => now - t < 60_000);
    const most = Math.max(1, this.perMinute());
    const full = this.recent.length >= most ? this.recent[this.recent.length - most]! + 60_000 - now : 0;
    return Math.max(full, this.notBefore - now);
  }
}
