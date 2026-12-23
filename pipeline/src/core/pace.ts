// Free archives allow so many requests a minute. One queue per service keeps to that, instead of
// being refused and then waiting much longer.
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Pace {
  private tail: Promise<unknown> = Promise.resolve();
  private recent: number[] = [];
  private notBefore = 0;

  /** `perMinute` as a function, so it can depend on settings read later. */
  constructor(private readonly perMinute: () => number) {}

  /** Runs fn when its turn comes: one request at a time, never more than perMinute in any minute. */
  run<T>(fn: () => Promise<T>): Promise<T> {
    const turn = this.tail.then(async () => {
      for (let ms = this.delay(); ms > 0; ms = this.delay()) await wait(ms);
      this.recent.push(Date.now());
      return fn();
    });
    this.tail = turn.catch(() => undefined);
    return turn;
  }

  /** The service asked for a rest. */
  rest(ms: number): void {
    this.notBefore = Math.max(this.notBefore, Date.now() + ms);
  }

  private delay(): number {
    const now = Date.now();
    this.recent = this.recent.filter((t) => now - t < 60_000);
    const most = Math.max(1, this.perMinute());
    const full = this.recent.length >= most ? this.recent[this.recent.length - most]! + 60_000 - now : 0;
    return Math.max(full, this.notBefore - now);
  }
}
