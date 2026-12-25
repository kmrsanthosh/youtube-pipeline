// When a video goes public. The slots are weekly times on the audience's clock (New York), not UTC,
// so they stay put when the clocks change. Why these slots: README, "When to publish".
import fs from "node:fs";
import path from "node:path";
import { shortRecord } from "./shorts";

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
export function offsetMs(at: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(at)
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at / 1000) * 1000;
}

const DAY_MS = 24 * HOUR;
/** Which week (Monday to Sunday) a clock time falls in. 1 January 1970 was a Thursday, hence the 3. */
const weekOf = (wall: number) => Math.floor((Math.floor(wall / DAY_MS) + 3) / 7);

/**
 * The first slot after `after` in a week that no other video has (`taken`: ISO times). One a week: a video
 * on any day or hour of a week takes that whole week, so one moved to Saturday still sends the next film on.
 */
export function nextSlot(slot: Slot, timeZone: string, after: Date, taken: string[] = []): Date {
  const [h, m] = slot.time.split(":").map(Number) as [number, number];
  const held = new Set(taken.map((t) => weekOf(new Date(t).getTime() + offsetMs(new Date(t).getTime(), timeZone))));
  const local = new Date(after.getTime() + offsetMs(after.getTime(), timeZone));
  const ahead = (DAYS.indexOf(slot.day) - local.getUTCDay() + 7) % 7;
  for (let week = 0; ; week++) {
    const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + ahead + week * 7, h, m);
    // Twice, because the first guess can sit on the other side of a clock change.
    const guess = wall - offsetMs(wall, timeZone);
    const at = wall - offsetMs(guess, timeZone);
    if (at > after.getTime() && !held.has(weekOf(wall))) return new Date(at);
  }
}

/** Written before an upload starts and removed once its record is saved: it holds the slot, and marks an upload that may have been cut off. */
export const pendingOf = (record: string) => record.replace(/\.json$/, ".pending.json");

/** Publish times already given to this channel's other videos, one whose upload is still under way included. */
function takenTimes(dataRoot: string, file: string, exceptId: string): string[] {
  const dir = path.join(dataRoot, "videos");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((id) => {
    const f = [file, pendingOf(file)].map((x) => path.join(dir, id, x)).find((x) => fs.existsSync(x));
    return id !== exceptId && f ? [(JSON.parse(fs.readFileSync(f, "utf8")) as { publishAt: string }).publishAt] : [];
  });
}

/** The clock every time is shown on. Slots are still kept on the audience's clock (`publish.schedule.timeZone`). */
const HOME_ZONE = "Asia/Kolkata";

/** "Sunday, January 3 at 8:30 PM IST" */
export const slotText = (iso: string) =>
  `${new Date(iso).toLocaleString("en-US", { timeZone: HOME_ZONE, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} IST`;

/** "2027-01-03 20:30", in Indian time. */
export const homeStamp = (at: Date | string) => new Date(at).toLocaleString("sv-SE", { timeZone: HOME_ZONE }).slice(0, 16);

/**
 * The next free slots for a video and its Shorts, which always follow it. Each Short has a weekly slot of its
 * own (`shorts[0]` is Short 1's) and takes the first free one: a film out in midweek may get its second Short first.
 */
export function videoSlots(dataRoot: string, id: string, schedule: { timeZone: string; video: Slot; shorts: Slot[] }, now = new Date()): { video: string; shorts: string[] } {
  const earliest = new Date(now.getTime() + LEAD_MS);
  const own = path.join(dataRoot, "videos", id, "publish.json");
  const video = fs.existsSync(own)
    ? new Date((JSON.parse(fs.readFileSync(own, "utf8")) as { publishAt: string }).publishAt)
    : nextSlot(schedule.video, schedule.timeZone, earliest, takenTimes(dataRoot, "publish.json", id));
  const shorts = schedule.shorts.map((slot, i) => nextSlot(slot, schedule.timeZone, video > earliest ? video : earliest, takenTimes(dataRoot, shortRecord(i + 1), id)));
  return { video: video.toISOString(), shorts: shorts.map((s) => s.toISOString()) };
}
