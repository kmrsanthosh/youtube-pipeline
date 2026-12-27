// The contest between titles and thumbnails: blind ranking, what may win, and the real videos it is measured against.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findRivals, latestRadar } from "../src/adapters/rivals";
import type { RadarFilm, TopicRadar } from "../src/adapters/topic-radar";
import { titleProblems } from "../src/checks/titles";
import { beatsShare, blindRank } from "../src/core/blind-rank";
import { alike, bestPairs, finalistsOf, type PairResult } from "../src/stages/contest";

const dirs: string[] = [];
const temp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "contest-"));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe("ranking blind", () => {
  const worth = Array.from({ length: 40 }, (_, i) => (i * 7) % 40);
  const honest = async (g: number[]) => g.map((x, i) => ({ x, i })).sort((a, b) => worth[b.x]! - worth[a.x]!).map((o) => o.i + 1);
  it("finds the best and the worst, whatever company they are dealt into", async () => {
    const p = (await blindRank(40, honest, { rounds: 4, group: 13, what: "t" })) as number[];
    expect(p[worth.indexOf(39)]).toBe(1);
    expect(p[worth.indexOf(0)]).toBe(0);
    expect(p[worth.indexOf(30)]!).toBeGreaterThan(p[worth.indexOf(8)]!);
  });
  it("ignores half answers and made-up numbers, and passes on a usage limit", async () => {
    expect(await blindRank(10, async () => [1, 2, 99], { rounds: 2, group: 10, what: "t" })).toEqual(Array(10).fill(null));
    expect(await blindRank(4, async () => { throw new Error("broken"); }, { rounds: 1, group: 4, what: "t" })).toEqual(Array(4).fill(null));
  });
  it("says how many real ones a place beats, and nothing when there are too few", () => {
    const real = Array.from({ length: 20 }, (_, i) => i / 20);
    expect(beatsShare(0.5, real)).toBe(50);
    expect(beatsShare(0.5, real.slice(0, 5))).toBeNull();
    expect(beatsShare(null, real)).toBeNull();
  });
});

describe("the pairs that are kept", () => {
  const r = (title: string, thumb: number, place: number): PairResult => ({ title, thumb, place, beats: null });
  const key = (i: number) => ["a", "a", "b", "c", "d"][i]!;
  it("takes the best first, and never the same idea or title twice", () => {
    const got = bestPairs([r("One Employee Hid $151 Million", 0, 0.9), r("Other Words Entirely Here", 1, 0.88), r("One Employee Hid $151 Million", 2, 0.87), r("Nobody Checked the Books", 2, 0.5), r("Macy's Christmas Problem", 3, 0.6)], key);
    expect(got.map((p) => [p.title, p.thumb])).toEqual([["One Employee Hid $151 Million", 0], ["Macy's Christmas Problem", 3], ["Nobody Checked the Books", 2]]);
  });
  it("sends the best to the last ranking, two at most from one idea", () => {
    const got = finalistsOf([r("A", 0, 0.9), r("B", 1, 0.8), r("C", 0, 0.7), r("D", 2, 0.6), r("E", 3, 0.5)], key);
    expect(got.map((p) => p.title)).toEqual(["A", "B", "D", "E"]);
    expect(finalistsOf([r("A", 0, 0.1), r("D", 2, 0.6)], key, 1).map((p) => p.title)).toEqual(["D"]);
  });
  it("leaves room for other titles, and fills an empty place from those that missed the last ranking", () => {
    const all = [r("A", 0, 0.9), r("A", 2, 0.8), r("A", 3, 0.7), r("A", 4, 0.6), r("B", 2, 0.2), r("C", 4, 0.1)];
    expect(finalistsOf(all, key).filter((p) => p.title === "A")).toHaveLength(3);
    const got = bestPairs([all[0]!, all[1]!], key, all.slice(2));
    expect(got.map((p) => [p.title, p.thumb])).toEqual([["A", 0], ["B", 2], ["C", 4]]);
  });
  it("passes over a near-copy while there is something else, and uses it when there isn't", () => {
    const near = [r("The Employee Who Hid $151 Million", 0, 0.9), r("Employee Hid $151 Million", 2, 0.85), r("Nobody Checked the Books", 3, 0.4)];
    expect(alike(near[0]!.title, near[1]!.title)).toBe(true);
    expect(bestPairs([...near, r("Macy's Christmas Problem", 4, 0.3)], key).map((p) => p.thumb)).toEqual([0, 3, 4]);
    expect(bestPairs(near, key).map((p) => p.thumb)).toEqual([0, 2, 3]);
  });
});

describe("real videos to compare with", () => {
  const film = (id: string, o: Partial<RadarFilm> = {}): RadarFilm => ({ id, title: `Film ${id}`, channel: "c", subs: 1, views: 1, ageDays: 9, minutes: 9, times: 1, ...o });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(3000)]);
  const radar = { breakouts: [film("h1"), film("h2", { title: "Reborn as a CEO, He Lost Everything" })], ordinary: [film("o1"), film("h1"), film("gone")], own: [] };
  it("reads the scout's newest look, fetches each picture once, and skips fiction and missing pictures", async () => {
    const root = temp();
    for (const [d, x] of [["2026-12-01", { ...radar, breakouts: [] }], ["2026-12-26", radar]] as const) {
      fs.mkdirSync(path.join(root, "scout", d), { recursive: true });
      fs.writeFileSync(path.join(root, "scout", d, "radar.json"), JSON.stringify(x));
    }
    expect(latestRadar(root)!.day).toBe("2026-12-26");
    const asked: string[] = [];
    const fetcher = async (url: string) => (asked.push(url), url.includes("gone") ? null : jpeg);
    const now = new Date("2026-12-27");
    const got = (await findRivals(root, null, { fetcher, now }))!;
    expect([got.hits.map((h) => h.title), got.ordinary.map((h) => h.title)]).toEqual([["Film h1"], ["Film o1"]]);
    const before = asked.filter((u) => !u.includes("gone")).length;
    await findRivals(root, null, { fetcher, now });
    expect(asked.filter((u) => !u.includes("gone"))).toHaveLength(before);
  });
  it("looks at YouTube itself only when there is no recent look", async () => {
    const root = temp();
    let scans = 0;
    const live: TopicRadar = { units: 0, scan: async () => (scans++, radar), look: async (query) => ({ query, films: [] }) };
    const opts = { fetcher: async () => jpeg, now: new Date("2026-12-27") };
    expect((await findRivals(root, live, opts))!.hits).toHaveLength(1);
    await findRivals(root, live, opts);
    expect(scans).toBe(1);
    expect(await findRivals(temp(), null, opts)).toBeNull();
  });
});

describe("title rules", () => {
  const check = (t: string) => titleProblems(t, { recentTitles: [], alarmWords: [], claims: [], extraNumbers: [] });
  it("allows one ending that trails off, and nothing louder", () => {
    expect(check("It's Finally Falling Apart...")).toEqual([]);
    expect(check("Wait... It's Falling Apart")).toContain("bait punctuation");
    expect(check("What Happened Here??")).toContain("bait punctuation");
  });
  it("allows up to 70 characters", () => {
    expect(check("a".repeat(70))).toEqual([]);
    expect(check("a".repeat(71))).toHaveLength(1);
  });
});
