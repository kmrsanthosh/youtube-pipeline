// The topic scout: real view counts read from YouTube, titles ranked blind among real ones, and a slate
// that says what was measured and what wasn't.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { breakoutsOf, minutesOf, spread, YouTubeRadar, type RadarFilm, type TopicRadar } from "../src/adapters/topic-radar";
import { loadBible, loadConfig } from "../src/core/config";
import type { Llm } from "../src/core/llm-call";
import { audienceOf, judgeTitles, panel, runScout } from "../src/stages/scout";

const NOW = new Date("2026-12-26T12:00:00Z");
const film = (o: Partial<RadarFilm> = {}): RadarFilm => ({ id: "x", title: "The Collapse of a Brand", channel: "A", subs: 5000, views: 200_000, ageDays: 30, minutes: 15, times: 10, ...o });
const dirs: string[] = [];
const temp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "scout-"));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** A small YouTube: channels with films, and one search that finds the films given. */
function tube(channels: Record<string, { subs: number; films: { id: string; title: string; views: number; days: number; length?: string; privacy?: string }[] }>, found: string[] = []) {
  const calls: string[] = [];
  const all = Object.entries(channels).flatMap(([c, x]) => x.films.map((f) => ({ ...f, c })));
  const api = async (what: string, p: Record<string, string>) => {
    calls.push(what);
    const ids = (p.id ?? "").split(",");
    if (what === "search") return { items: found.map((videoId) => ({ id: { videoId } })) };
    if (what === "playlistItems") return { items: all.filter((f) => `UU${f.c.slice(2)}` === p.playlistId).map((f) => ({ contentDetails: { videoId: f.id } })) };
    if (what === "channels") {
      const which = p.forHandle ? [`UC${p.forHandle}`] : p.mine ? ["UCme"] : ids;
      return { items: which.filter((c) => channels[c]).map((c) => ({ id: c, statistics: { subscriberCount: String(channels[c]!.subs) } })) };
    }
    return { items: all.filter((f) => ids.includes(f.id)).map((f) => ({ id: f.id, snippet: { title: f.title, channelId: f.c, channelTitle: f.c, publishedAt: new Date(NOW.getTime() - f.days * 86_400_000).toISOString() }, statistics: { viewCount: String(f.views) }, contentDetails: { duration: f.length ?? "PT12M" }, status: { privacyStatus: f.privacy ?? "public" } })) };
  };
  return { api, calls };
}
const usual = (c: string, views: number, title = "The Fall of a Company") => Array.from({ length: 6 }, (_, i) => ({ id: `${c}${i}`, title: `${title} ${i}`, views, days: 20 + i }));

describe("the radar", () => {
  const world = {
    UCbig: { subs: 2_000_000, films: [...usual("big", 100_000), { id: "bighit", title: "Why Everyone Hates This Printer", views: 900_000, days: 40 }, { id: "bignew", title: "Out Yesterday", views: 9_000_000, days: 1 }, { id: "bigshort", title: "A Short", views: 9_000_000, days: 30, length: "PT50S" }] },
    UCsmall: { subs: 4000, films: [...usual("small", 2000), { id: "smallhit", title: "The Clerk Who Stole $53 Million", views: 800_000, days: 15 }] },
    UCrevenge: { subs: 900, films: [...usual("revenge", 3000, "They Stole His Bonus, He Quit, the Company Collapsed"), { id: "revengehit", title: "The CEO Fired the Wrong Employee. 24 Hours Later He Lost Everything", views: 900_000, days: 15 }] },
    UCdrama: { subs: 9000, films: [...usual("drama", 3000, "The Duke Nobody Loved"), { id: "dramahit", title: "Nobody Wanted Her Until He Lost Everything", views: 700_000, days: 15 }] },
    UCme: { subs: 3, films: [{ id: "mine", title: "Our Film", views: 12, days: 2 }, { id: "waiting", title: "Not Out Yet", views: 0, days: 1, privacy: "private" }] },
  };
  const radar = (file: string, o = {}) => {
    const t = tube(world, ["smallhit", "dramahit", "revengehit"]);
    return { ...t, r: new YouTubeRadar(t.api, { watch: ["big"], discover: ["stole millions"], maxUnits: 5000, file, own: true, ...o }) };
  };
  it("finds films far above their channel's usual, follows small channels it found, and leaves fiction out", async () => {
    const file = path.join(temp(), "channels.json");
    const { r } = radar(file);
    const seen = await r.scan(NOW);
    expect(seen.breakouts.map((f) => [f.id, f.times])).toEqual([["smallhit", 400], ["bighit", 9]]);
    expect(seen.own.map((f) => f.id)).toEqual(["mine"]);
    expect(seen.ordinary.length).toBeGreaterThan(5);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ handles: { big: "UCbig" }, found: ["UCsmall"] });
    expect(r.units).toBeLessThan(130);
  });
  it("counts only films that name the subject", async () => {
    const { r } = radar(path.join(temp(), "c.json"));
    const f = await r.look("clerk stole millions", ["clerk"], NOW);
    expect(f.films).toMatchObject([{ id: "smallhit", views: 800_000, subs: 4000 }]);
  });
  it("stops at its share of the day's lookups", async () => {
    const { r, calls } = radar(path.join(temp(), "c.json"), { maxUnits: 50 });
    await expect(r.look("x", ["x"], NOW)).rejects.toThrow(/used up/);
    expect(calls).toEqual([]);
  });
  it("gives up quietly when YouTube says the day's quota is gone, and forgets no channel", async () => {
    const file = path.join(temp(), "c.json");
    fs.writeFileSync(file, JSON.stringify({ handles: { big: "UCbig" }, found: ["UCsmall"] }));
    let n = 0;
    const r = new YouTubeRadar(async () => { n++; throw new Error("quotaExceeded"); }, { watch: ["big"], discover: ["a"], maxUnits: 5000, file });
    expect((await r.scan(NOW)).breakouts).toEqual([]);
    expect(n).toBeLessThan(3);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).found).toEqual(["UCsmall"]);
  });
  it("reads lengths, limits channels to two hits, and samples from worst to best", () => {
    expect([minutesOf("PT12M30S"), minutesOf("PT1H2M"), minutesOf("P1DT1M"), minutesOf("")]).toEqual([12.5, 62, 1441, 0]);
    expect(breakoutsOf([1, 2, 3].map((n) => film({ id: `h${n}`, times: n * 5 }))).map((f) => f.id)).toEqual(["h3", "h2"]);
    const many = Array.from({ length: 300 }, (_, i) => film({ id: `f${i}`, channel: `c${i % 60}`, times: i / 30 }));
    const s = spread(many, 20).map((f) => f.times!);
    expect(s).toHaveLength(20);
    expect(s).toEqual([...s].sort((a, b) => a - b));
  });
});

/** Ranks the longest title first: a taste that can be checked. */
const byLength = { json: async (req: { input: { text: string }[] }) => ({ order: req.input[0]!.text.split("\n").map((l) => ({ n: Number(l.split(".")[0]), len: l.slice(l.indexOf(" ")).length })).sort((a, b) => b.len - a.len).map((x) => x.n) }) } as unknown as Llm;

describe("the blind panel", () => {
  const real = Array.from({ length: 30 }, (_, i) => "r".repeat(10 + i));
  it("takes each topic's best title and says how many real ones it beats", async () => {
    const got = await judgeTitles(byLength, "", [{ titles: ["a", "b".repeat(60), "c".repeat(20)] }, { titles: ["d"] }], real);
    expect(got[0]).toMatchObject({ title: "b".repeat(60), beats: 100, click: 10 });
    expect(got[1]).toMatchObject({ title: "d", beats: 0 });
  });
  it("leaves out answers that skip titles or fail, instead of guessing", async () => {
    const lazy = { json: async () => ({ order: [1, 2] }) } as unknown as Llm;
    const broken = { json: async () => { throw new Error("no"); } } as unknown as Llm;
    for (const llm of [lazy, broken]) expect(await panel(llm, "", real)).toEqual(real.map(() => null));
    expect((await judgeTitles(broken, "", [{ titles: ["a"] }], real))[0]).toEqual({ title: "a", click: null, beats: null });
  });
});

describe("the slate", () => {
  const scores = { storyPull: 7, fall: 7, tier1Appeal: 7, adSafety: 9, primarySources: 7, legalSafety: 8, productionEase: 6 };
  const topic = (question: string, titles: string[], o = {}) => ({ question, titles, search: "x", names: ["x"], thumbnail: "a printer", pitch: "p", lane: "fraud", evergreen: true, scores, evidence: "https://example.com/case", originality: { existingVideos: [], unusedSources: ["s"], newAngle: "a" }, exploration: false, ...o });
  const slate = { topics: [topic("Short?", ["tiny"]), topic("Long?", ["x".repeat(50), "y"]), topic("No angle?", ["z".repeat(90)], { originality: { existingVideos: [], unusedSources: [], newAngle: "" } })] };
  const run = async (radar: TopicRadar | null) => {
    const root = temp();
    fs.cpSync(path.resolve("prompts"), path.join(root, "prompts"), { recursive: true });
    const config = loadConfig(path.resolve("."));
    const asked: string[] = [];
    const llm = { text: async (r: { system: string }) => (asked.push(r.system), { text: "notes" }), json: async (r: never) => ((r as { label: string }).label === "scout.slate" ? slate : (byLength as never as { json: (r: never) => unknown }).json(r)) } as unknown as Llm;
    return { ...(await runScout({ root, config, bible: loadBible(path.resolve("."), config.channel), llm, history: [], seeds: [], radar, now: NOW })), asked };
  };
  const radar: TopicRadar = { units: 0, scan: async () => ({ breakouts: [film({ title: "The Printer Everyone Hates" })], ordinary: Array.from({ length: 20 }, (_, i) => film({ title: "o".repeat(12 + i) })), own: [] }), look: async (query) => ({ query, films: [film({ id: "abc", views: 1_500_000 })] }) };
  it("puts the topic people would click first, with the films that prove an audience", async () => {
    const { slate: got, dir, asked } = await run(radar);
    expect(got.map((t) => t.question)).toEqual(["Long?", "Short?"]);
    expect(got[0]).toMatchObject({ title: "x".repeat(50), beats: 100, scores: { audience: audienceOf({ query: "x", films: [film({ views: 1_500_000 })] }) } });
    expect(asked[0]).toContain("The Printer Everyone Hates");
    const md = fs.readFileSync(path.join(dir, "slate.md"), "utf8");
    expect(md).toContain("above 100% of real ones");
    expect(md).toContain("youtube.com/watch?v=abc");
  });
  it("puts a story from memory below those with a source, and says so", async () => {
    const before = slate.topics[1]!.evidence;
    slate.topics[1]!.evidence = "From memory; no URL found.";
    try {
      const { slate: got, dir } = await run(radar);
      expect(got.map((t) => t.question)).toEqual(["Short?", "Long?"]);
      expect(fs.readFileSync(path.join(dir, "slate.md"), "utf8").match(/No source was found yet/g)).toHaveLength(1);
    } finally {
      slate.topics[1]!.evidence = before;
    }
  });
  it("still works without view counts, and says so", async () => {
    const { slate: got, dir } = await run(null);
    expect(got).toHaveLength(2);
    expect(got[0]!.scores.audience).toBeNull();
    expect(fs.readFileSync(path.join(dir, "slate.md"), "utf8")).toContain("No view counts could be read");
  });
  it("sees more audience in big films, and in small channels sharing it", () => {
    const f = (...views: number[]) => audienceOf({ query: "", films: views.map((v) => film({ views: v, subs: 1_000_000 })) });
    expect(f()).toBe(2);
    expect(f(2_000_000, 900_000, 500_000)).toBeGreaterThan(f(40_000, 20_000, 9000));
    expect(f(2_000_000, 900_000, 500_000)).toBeGreaterThan(f(2_000_000));
    expect(audienceOf({ query: "", films: [1, 2, 3].map(() => film({ views: 500_000 })) })).toBeGreaterThan(f(500_000, 500_000, 500_000));
  });
});
