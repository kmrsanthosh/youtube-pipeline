import { describe, expect, it } from "vitest";
import { insertParams } from "../src/adapters/youtube";
import { timedSentences, traceRetention } from "../src/checks/retention";
import { chapterStamp, titleProblems, titleSkeleton, validChapters } from "../src/checks/titles";

const claims = [{ text: "Membership fees were $3.3 billion in fiscal 2025.", quote: "fee income was $3.3 billion", value: 3.3 }];
const base = { recentTitles: [] as string[], alarmWords: ["shocking", "insane"], claims, extraNumbers: [67] };

describe("title checks", () => {
  it("passes an honest, specific title", () => {
    expect(titleProblems("Northgate Doesn't Sell Groceries. It Sells Membership.", base)).toEqual([]);
    expect(titleProblems("The $3.3B Club Behind Your Weekly Shop", base)).toEqual([]);
  });
  it("rejects bait, shouting and invented numbers", () => {
    expect(titleProblems("The SHOCKING Truth About Northgate!", base).join()).toMatch(/alarm word.*exclamation/);
    expect(titleProblems("WHY NORTHGATE IS WINNING Right Now", base).join()).toMatch(/shouting capitals/);
    expect(titleProblems("Why Northgate Makes 80% of Its Profit Up Front", base).join()).toMatch(/80%/);
  });
  it("rejects a recent title's template, whatever the company", () => {
    const recent = ["How Costco Really Makes Its Money"];
    expect(titleSkeleton("How Northgate Really Makes Its Money")).toEqual(titleSkeleton(recent[0]!));
    expect(titleProblems("How Northgate Really Makes Its Money", { ...base, recentTitles: recent }).join()).toMatch(/template/);
    expect(titleProblems("The Membership Card That Runs a Grocery Empire", { ...base, recentTitles: recent })).toEqual([]);
  });
});

describe("chapters", () => {
  it("formats timestamps the way YouTube reads them", () => {
    expect(chapterStamp(0)).toBe("0:00");
    expect(chapterStamp(65_400)).toBe("1:05");
    expect(chapterStamp(3_723_000)).toBe("1:02:03");
  });
  it("starts at 0:00, keeps chapters 10s apart, and needs three", () => {
    const c = validChapters([
      { startMs: 1200, title: "Hook" },
      { startMs: 6000, title: "Too soon" },
      { startMs: 40_000, title: "Middle" },
      { startMs: 90_000, title: "End" },
    ]);
    expect(c).toEqual([
      { at: "0:00", title: "Hook" },
      { at: "0:40", title: "Middle" },
      { at: "1:30", title: "End" },
    ]);
    expect(validChapters([{ startMs: 0, title: "A" }, { startMs: 30_000, title: "B" }])).toEqual([]);
  });
});

describe("retention traced to sentences", () => {
  const words = [
    ...["Fees", "were", "$3.3", "billion.", "That", "is", "a", "lot."].map((t, i) => ({ text: t, startMs: i * 5000, endMs: i * 5000 + 4000, paragraph: "p1" })),
    ...["Then", "came", "the", "boring", "part."].map((t, i) => ({ text: t, startMs: 40_000 + i * 8000, endMs: 40_000 + i * 8000 + 7000, paragraph: "p2" })),
  ];
  const ss = timedSentences(words);
  it("splits narration into timed sentences", () => {
    expect(ss.map((s) => s.text)).toEqual(["Fees were $3.3 billion.", "That is a lot.", "Then came the boring part."]);
    expect(ss[2]!.startMs).toBe(40_000);
  });
  it("names the sentence where viewers left", () => {
    const duration = 80_000;
    const curve = Array.from({ length: 101 }, (_, i) => {
      const r = i / 100;
      const watch = r < 0.55 ? 1 - r * 0.4 : 0.78 - (r - 0.55) * 0.3 - (r >= 0.6 ? 0.2 : 0);
      return { ratio: r, watch };
    });
    const rep = traceRetention(curve, duration, ss);
    expect(rep.drops[0]!.sentence).toBe("Then came the boring part.");
    expect(rep.at30s).toBeGreaterThan(0.8);
  });
});

describe("upload request", () => {
  it("always uploads private, scheduled, not for kids, with explicit placement and A/S flags", () => {
    const p = insertParams({
      file: "x.mp4", title: "T", description: "D", tags: [], categoryId: "27", language: "en",
      publishAt: "2027-01-08T15:00:00.000Z", notifySubscribers: true, containsSyntheticMedia: false, hasPaidProductPlacement: false,
    });
    expect(p.part).toEqual(["snippet", "status", "paidProductPlacementDetails"]);
    expect(p.requestBody?.status).toMatchObject({ privacyStatus: "private", publishAt: "2027-01-08T15:00:00.000Z", selfDeclaredMadeForKids: false, containsSyntheticMedia: false });
    expect(p.requestBody?.paidProductPlacementDetails).toEqual({ hasPaidProductPlacement: false });
  });
});
