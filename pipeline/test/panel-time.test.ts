// The panel shows Indian time whatever clock the computer is on. app.js is a browser script, so its time code is cut out and run here.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { homeStamp, slotText } from "../src/core/schedule";

const js = fs.readFileSync(path.join(__dirname, "../src/ui/app.js"), "utf8").replace(/\r\n/g, "\n");
const cut = js.slice(js.indexOf('const IST = "Asia/Kolkata"'), js.indexOf("const money ="));
const days = js.match(/^const DAYS = .*$/m)![0];
type Slot = { day: string; time: string };
const t = new Function(`${days}\n${cut}\nreturn { istLog, istNote, when, slotOn, newYorkSlot, IST, NEW_YORK };`)() as {
  istLog(s: string): string; istNote(s: string): string; when(s: string): string; slotOn(day: string, time: string, from: string, to: string): Slot; newYorkSlot(day: string, time: string, saved: Slot): Slot; IST: string; NEW_YORK: string;
};

afterEach(() => void vi.useRealTimers());

describe("Indian time in the panel", () => {
  it("turns UTC in logs and step notes into IST, and leaves film positions alone", () => {
    expect(t.istLog("20:01:09 rendering\n05:57:00 ✗ failed\nshot v7 at 13:27 (6.2s)\n")).toBe("01:31:09 rendering\n11:27:00 ✗ failed\nshot v7 at 13:27 (6.2s)\n");
    expect(t.istNote("approved 2026-12-24T20:20")).toBe(`approved ${t.when("2026-12-24T20:20:00Z")}`);
    expect(t.when("2026-12-24T20:20:00Z")).toMatch(/25.*1:50.*IST$/);
    expect(t.istNote("picture at 3:40")).toBe("picture at 3:40");
  });
  it("says publish times in IST", () => {
    expect(slotText("2027-01-03T15:00:00.000Z")).toBe("Sunday, January 3 at 8:30 PM IST");
    expect(homeStamp("2027-01-02T21:00:00.000Z")).toBe("2027-01-03 02:30");
  });
  it("shows a New York slot in IST and saves it back unchanged on every day of the year", () => {
    vi.useFakeTimers();
    for (let d = 0; d < 366; d++) {
      vi.setSystemTime(Date.UTC(2027, 0, 1 + d, (d * 7) % 24, 30));
      for (const s of [{ day: "sunday", time: "10:00" }, { day: "friday", time: "16:00" }]) {
        const here = t.slotOn(s.day, s.time, t.NEW_YORK, t.IST);
        expect(t.newYorkSlot(here.day, here.time, s)).toEqual(s);
      }
    }
    vi.setSystemTime(Date.UTC(2027, 0, 5));
    expect(t.slotOn("sunday", "10:00", t.NEW_YORK, t.IST)).toEqual({ day: "sunday", time: "20:30" });
    expect(t.newYorkSlot("monday", "19:00", { day: "sunday", time: "10:00" })).toEqual({ day: "monday", time: "08:30" });
    vi.setSystemTime(Date.UTC(2027, 5, 10));
    expect(t.slotOn("friday", "16:00", t.NEW_YORK, t.IST)).toEqual({ day: "saturday", time: "01:30" });
  });
});
