// When a video goes public. The slots are weekly times on the audience's clock (New York), not UTC,
// so they stay put when the clocks change. Why these slots: README, "When to publish".
import fs from "node:fs";
import path from "node:path";

export const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export interface Slot {
  day: (typeof DAYS)[number];
  /** 24-hour "HH:MM" in the schedule's time zone. */
  time: string;
}

const HOUR = 3_600_000;
/** Time to upload, for YouTube to process the 4K version, and to do the Studio checklist. */
const LEAD_MS = 6 * HOUR;

/** How far the zone's clock is ahead of UTC at that moment, in ms. */
function offsetMs(at: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(at)
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at / 1000) * 1000;
}

/** The first slot after `after` that no other video holds (`taken`: ISO times). */
export function nextSlot(slot: Slot, timeZone: string, after: Date, taken: string[] = []): Date {
  const [h, m] = slot.time.split(":").map(Number) as [number, number];
  const held = new Set(taken.map((t) => new Date(t).getTime()));
  const local = new Date(after.getTime() + offsetMs(after.getTime(), timeZone));
  const ahead = (DAYS.indexOf(slot.day) - local.getUTCDay() + 7) % 7;
  for (let week = 0; ; week++) {
    const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + ahead + week * 7, h, m);
    // Twice, because the first guess can sit on the other side of a clock change.
    const guess = wall - offsetMs(wall, timeZone);
    const at = wall - offsetMs(guess, timeZone);
    if (at > after.getTime() && !held.has(at)) return new Date(at);
  }
}

/** Publish times already given to this channel's other videos. */
function takenTimes(dataRoot: string, file: string, exceptId: string): string[] {
  const dir = path.join(dataRoot, "videos");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((id) => {
    const f = path.join(dir, id, file);
    return id !== exceptId && fs.existsSync(f) ? [(JSON.parse(fs.readFileSync(f, "utf8")) as { publishAt: string }).publishAt] : [];
  });
}

/** The next free slots for a video and its Short. The Short always follows its long video. */
export function videoSlots(dataRoot: string, id: string, schedule: { timeZone: string; video: Slot; short: Slot }, now = new Date()): { video: string; short: string } {
  const earliest = new Date(now.getTime() + LEAD_MS);
  const own = path.join(dataRoot, "videos", id, "publish.json");
  const video = fs.existsSync(own)
    ? new Date((JSON.parse(fs.readFileSync(own, "utf8")) as { publishAt: string }).publishAt)
    : nextSlot(schedule.video, schedule.timeZone, earliest, takenTimes(dataRoot, "publish.json", id));
  const short = nextSlot(schedule.short, schedule.timeZone, video > earliest ? video : earliest, takenTimes(dataRoot, "shorts/publish.json", id));
  return { video: video.toISOString(), short: short.toISOString() };
}
