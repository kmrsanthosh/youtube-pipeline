import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, pipelineRoot } from "../src/core/config";
import { nextSlot, videoSlots, type Slot } from "../src/core/schedule";

const NY = "America/New_York";
const sunday: Slot = { day: "sunday", time: "10:00" };
const friday: Slot = { day: "friday", time: "16:00" };
const next = (s: Slot, after: string, taken: string[] = []) => nextSlot(s, NY, new Date(after), taken).toISOString();

describe("publish schedule", () => {
  it("keeps New York time through both clock changes", () => {
    expect(next(sunday, "2026-12-23T00:00:00Z")).toBe("2026-12-27T15:00:00.000Z");
    // US clocks change on 14 March and 7 November 2027, hours before the slot.
    expect(next(sunday, "2027-03-08T00:00:00Z")).toBe("2027-03-14T14:00:00.000Z");
    expect(next(sunday, "2027-11-01T12:00:00Z")).toBe("2027-11-07T15:00:00.000Z");
  });

  it("moves on a week once the slot has passed, or when another video holds it", () => {
    expect(next(sunday, "2026-12-27T14:59:00Z")).toBe("2026-12-27T15:00:00.000Z");
    expect(next(sunday, "2026-12-27T15:00:00Z")).toBe("2027-01-03T15:00:00.000Z");
    expect(next(sunday, "2026-12-23T00:00:00Z", ["2026-12-27T15:00:00Z"])).toBe("2027-01-03T15:00:00.000Z");
  });

  it("uses New York's weekday, not UTC's", () => {
    // 02:00 UTC on Saturday is still Friday evening in New York.
    expect(next({ day: "friday", time: "22:00" }, "2027-01-09T02:00:00Z")).toBe("2027-01-09T03:00:00.000Z");
  });

  it("gives each video its own week, with its Short after it", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "slots-"));
    const s = { timeZone: NY, video: sunday, short: friday };
    const now = new Date("2026-12-23T00:00:00Z");
    expect(videoSlots(root, "a", s, now)).toEqual({ video: "2026-12-27T15:00:00.000Z", short: "2027-01-01T21:00:00.000Z" });
    fs.mkdirSync(path.join(root, "videos", "a"), { recursive: true });
    fs.writeFileSync(path.join(root, "videos", "a", "publish.json"), JSON.stringify({ publishAt: "2026-12-27T15:00:00.000Z" }));
    expect(videoSlots(root, "b", s, now)).toEqual({ video: "2027-01-03T15:00:00.000Z", short: "2027-01-08T21:00:00.000Z" });
    // Uploaded already: the Short is placed after the real publish time, even long afterwards.
    expect(videoSlots(root, "a", s, new Date("2027-02-01T00:00:00Z")).short).toBe("2027-02-05T21:00:00.000Z");
  });

  it("reads the channel's slots from config.yaml", () => {
    expect(loadConfig(pipelineRoot()).publish.schedule).toEqual({ timeZone: NY, video: sunday, short: friday });
  });
});
