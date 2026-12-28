// Shorts as a choice: switched off for a film, made on their own for a finished one, or made with no film at all.
// And what the pipeline believes about YouTube: what YouTube says. Nothing here reaches it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FakeFetcher, FakeLlm, FakeTts } from "../src/adapters/fake";
import { loadBible, loadConfig } from "../src/core/config";
import type { Stage, StageContext } from "../src/core/runner";
import { videoSlots } from "../src/core/schedule";
import { retireDeleted, setShortsOff, shortDir, shortFile, shortsWanted } from "../src/core/shorts";
import { VideoStore } from "../src/core/store";
import { publish, syncPublished } from "../src/ops";
import { buildContext, runVideo, SHORTS_STAGE_NAMES, STAGE_NAMES } from "../src/pipeline";
import type { LlmRequest } from "../src/ports/llm";
import type { PublishRecord } from "../src/schemas";
import { FINAL_FILES, finalFiles } from "../src/stages/qa";
import { makeShortsStage } from "../src/stages/shorts";
import { makeUploadStage } from "../src/stages/upload";
import { estimator, nextStep, PHASES, phasesWith, SHORTS_PHASES, track } from "../src/ui/tracking";
import { FakeYouTube } from "./fixtures/youtube";

vi.mock("../src/stages/owned", async (real) => ({ ...(await real<object>()), writeGuide: async () => {} }));

const ROOT = path.resolve(import.meta.dirname, "..");
const config = loadConfig(ROOT);
const bible = loadBible(ROOT, "documentary");
const roots: string[] = [];
const newRoot = () => (roots.push(fs.mkdtempSync(path.join(os.tmpdir(), "shorts-only-"))), roots.at(-1)!);
beforeAll(() => void (process.env.PIPELINE_QUIET = "1"));
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

/** The scripted model, with a say in what it answers. */
class Llm extends FakeLlm {
  asked: LlmRequest[] = [];
  constructor(private readonly hook: (req: LlmRequest, asked: LlmRequest[]) => unknown = () => undefined) {
    super();
  }
  override async run(...a: Parameters<FakeLlm["run"]>) {
    this.asked.push(a[0]);
    const own = this.hook(a[0], this.asked);
    const r = await super.run(...a);
    return own === undefined ? r : { ...r, text: JSON.stringify(own), json: own };
  }
}
const contextFor = (store: VideoStore, llm: FakeLlm) =>
  buildContext(ROOT, store, { llm, fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts(400) }, { config: { ...config, blender: { ...config.blender, enabled: false } }, bible });
const project = (root: string, topic: string, count?: number) => {
  const s = VideoStore.create(root, topic, null);
  if (count) s.updateState((x) => void (x.shortsOnly = count));
  return s;
};
const labels = (l: Llm) => l.asked.map((r) => r.label);
const text = (r: LlmRequest) => [r.system, ...r.input.map((p) => (p.type === "text" ? p.text : ""))].join("\n");

describe("Shorts with no film", () => {
  const PICTURES = "the pictures are another test's business";
  const upToPictures = (req: LlmRequest) => {
    if (req.label.startsWith("shorts.pictures")) throw new Error(PICTURES);
    return undefined;
  };

  it("go from the research straight to the Short, and check its facts before a word is voiced", async () => {
    const s = project(newRoot(), "How does Northgate Wholesale really make money?", 1);
    const llm = new Llm(upToPictures);
    const ctx = contextFor(s, llm);
    expect(ctx.stages.map((x) => x.name)).toEqual([...SHORTS_STAGE_NAMES]);
    expect(await runVideo(ctx)).toMatchObject({ stopped: "failed", stage: "shorts", message: PICTURES });
    expect(labels(llm).filter((l) => !l.startsWith("research"))).toEqual(["shorts", "shorts: facts", "shorts: policy", "shorts.pictures 1"]);
    const asked = text(llm.asked.find((r) => r.label === "shorts")!);
    expect(asked).toContain("There is no long film this time");
    expect(asked).toContain("Topic: How does Northgate Wholesale really make money?");
    expect(asked).not.toMatch(/\{\{|Long video title/);
    expect(s.readJson<{ checks: unknown[] }>("shorts/facts.json").checks.length).toBeGreaterThan(5);
    expect(["outline.json", "script.json", "final.mp4"].filter((f) => s.has(f))).toEqual([]);
  }, 40_000);

  it("are written again when a sentence says more than its source", async () => {
    const s = project(newRoot(), "How does Northgate Wholesale really make money?", 1);
    const llm = new Llm((req, asked) => {
      const first = asked.filter((r) => r.label === "shorts: facts").length === 1;
      if (req.label === "shorts: facts" && first) return { checks: [], uncitedFacts: [{ paragraph: "s4", sentence: "You buy it again every year." }] };
      if (req.label.startsWith("shorts: facts (missed)")) return { checks: [] , uncitedFacts: [] };
      return upToPictures(req);
    });
    await runVideo(contextFor(s, llm));
    const again = llm.asked.find((r) => r.label === "shorts (revision 1)")!;
    expect(text(again)).toMatch(/segment 4: uncited fact: You buy it again every year\./);
    expect(text(again)).toMatch(/segment 1: unchecked claim/); // silence is not approval
    expect(labels(llm).filter((l) => l === "shorts: facts")).toHaveLength(2);
  }, 40_000);

  it("take the first weekly slots that are free, and leave them to nobody else", () => {
    const root = newRoot();
    const now = new Date("2026-12-28T12:00:00Z"); // a Monday
    const slots = (s: VideoStore | string) => videoSlots(root, typeof s === "string" ? s : s.id, config.publish.schedule, now);
    const [one, three] = [project(root, "one", 1), project(root, "three", 3)];
    expect(slots(one).shorts).toEqual(["2026-12-29T21:00:00.000Z"]);
    expect(slots(three).shorts).toEqual(["2026-12-29T21:00:00.000Z", "2027-01-01T21:00:00.000Z", "2027-01-05T21:00:00.000Z"]);
    one.writeJson("shorts/publish.json", { publishAt: "2026-12-29T21:00:00.000Z" });
    expect(slots(three).shorts).toEqual(["2027-01-01T21:00:00.000Z", "2027-01-05T21:00:00.000Z", "2027-01-08T21:00:00.000Z"]);
    // A film's first Short has Tuesdays, its second Fridays, whoever filled the others.
    three.writeJson("shorts/publish.json", { publishAt: "2027-01-08T21:00:00.000Z" });
    expect(slots("a film")).toEqual({ video: "2027-01-03T15:00:00.000Z", shorts: ["2027-01-05T21:00:00.000Z", "2027-01-15T21:00:00.000Z"] });
  });

  it("go up by themselves, with their own sources and no film to point to", async () => {
    const root = newRoot();
    const s = project(root, "alone", 2);
    s.writeJson("dossier.json", { ...EMPTY_DOSSIER, sources: [SOURCE], claims: [CLAIM] });
    s.writeJson("qa.json", { passed: true, checks: [] });
    for (const n of [1, 2]) {
      s.writeText(`${shortDir(n)}/short-youtube.mp4`, `${n}`);
      s.writeText(`${shortDir(n)}/short-long.mp4`, `${n}`);
      s.writeJson(shortFile(n), { title: `Short ${n}`, caption: "A card that costs you. #retail #money_talk", segments: [{ claims: ["c1"] }], lifelike: n === 2, cuts: { youtube: { file: `${shortDir(n)}/short-youtube.mp4`, seconds: 40 } } });
    }
    const yt = new FakeYouTube();
    const run = () => makeUploadStage(() => yt).run({ root: ROOT, dataRoot: root, config, bible, store: s } as unknown as StageContext);
    await expect(run()).rejects.toThrow(/aren't approved/);
    s.updateState((x) => void (x.approvals.C = { at: "", mode: "auto", hash: s.hashFiles(finalFiles(s)), override: null, upload: true }));
    expect(await run()).toMatchObject({ status: "done", message: expect.stringMatching(/^on YouTube\. Short 1 goes public .* IST; Short 2 goes public .* IST$/) });
    expect(yt.uploads.map((u) => u.title)).toEqual(["Short 1", "Short 2"]);
    expect(yt.uploads[0]!.description).toBe(["A card that costs you.", "", "Sources", "- Annual report (Northgate): https://example.com/report", "", "Researched, written and narrated with AI tools; facts checked against the sources listed.", "", "#retail #money_talk"].join("\n"));
    expect(yt.uploads.map((u) => u.containsSyntheticMedia)).toEqual([false, true]);
    expect(yt.uploads[0]!.tags).toEqual(["retail", "money talk"]);
    expect(new Set(yt.uploads.map((u) => u.publishAt)).size).toBe(2);
    s.writeText("shorts/short-youtube.mp4", "another cut");
    fs.rmSync(s.path("shorts/publish.json"));
    yt.there = [];
    await expect(run()).rejects.toThrow(/changed since you approved/);
  });
});

describe("Shorts switched off", () => {
  const stage = makeShortsStage(() => new FakeTts(400), { images: () => null, footage: () => null, pages: () => null, aerial: () => null });

  it("cost nothing, count for nothing, and can be switched on again", async () => {
    const s = project(newRoot(), "film alone");
    const ctx = contextFor(s, new Llm(() => { throw new Error("nobody should be asked"); }));
    const before = stage.extraHash!(ctx);
    setShortsOff(s, true);
    expect(shortsWanted(s, config)).toBe(0);
    expect(await stage.run(ctx)).toEqual({ status: "done", message: "off: no Shorts for this film" });
    expect(stage.extraHash!(ctx)).not.toBe(before); // switched on, the step runs again
    setShortsOff(s, false);
    expect(shortsWanted(s, config)).toBe(config.publish.schedule.shorts.length);
    expect(stage.extraHash!(ctx)).toBe(before);
  });

  it("stop while they are being made", async () => {
    const s = project(newRoot(), "How does Northgate Wholesale really make money?");
    const quiet = new Llm();
    await runVideo(contextFor(s, quiet), { until: "outline" });
    s.writeJson("package/package.json", PACKAGE);
    const llm = new Llm((req) => {
      if (req.label === "shorts 2") setShortsOff(s, true);
      return undefined;
    });
    expect(await stage.run(contextFor(s, llm))).toMatchObject({ status: "done", message: expect.stringMatching(/^off/) });
    expect(labels(llm).some((l) => l.startsWith("shorts.pictures"))).toBe(false);
    expect(s.has(shortFile(1))).toBe(false);
    expect(s.has("shorts/draft.json")).toBe(true); // what was written is there if they are switched on again
  }, 40_000);
});

describe("only the Shorts of a finished film", () => {
  it("leave the film alone, also when the run is continued later", async () => {
    const s = project(newRoot(), "finished");
    s.updateState((x) => void (x.justShorts = true));
    const ran: string[] = [];
    let trouble = true;
    const ctx = contextFor(s, new Llm());
    ctx.stages = STAGE_NAMES.map((name): Stage => ({ name, inputs: () => [], outputs: [], prompts: [], run: async () => {
      ran.push(name);
      if (name === "shorts" && trouble) throw new Error("usage limit");
      return { status: "done" };
    } }));
    expect(await runVideo(ctx)).toMatchObject({ stopped: "failed", stage: "shorts" });
    trouble = false;
    expect(await runVideo(ctx)).toMatchObject({ stopped: "complete" });
    expect(ran).toEqual(["shorts", "shorts", "upload"]);
    expect(s.state().justShorts).toBeUndefined();
  });
});

describe("Shorts you deleted on YouTube", () => {
  it("make room for new ones when you ask, and only the deleted ones", () => {
    const s = project(newRoot(), "old look");
    for (const [n, gone] of [[1, true], [2, false]] as const) {
      s.writeJson(shortFile(n), { title: `old ${n}` });
      s.writeJson(`${shortDir(n)}/publish.json`, { videoId: `v${n}`, gone });
    }
    expect(retireDeleted(s)).toEqual([1]);
    expect([s.has(shortFile(1)), s.has("shorts/publish.json"), s.has("shorts/publish.deleted.json")]).toEqual([false, false, true]);
    expect([s.has(shortFile(2)), s.has("shorts/2/publish.json")]).toEqual([true, true]);
    expect(retireDeleted(s)).toEqual([]);
  });
});

describe("what is really on YouTube", () => {
  const record = (videoId: string, publishAt: string): PublishRecord => ({ videoId, url: `https://youtu.be/${videoId}`, publishAt, uploadedAt: "", title: "", thumbnail: true, captions: true, playlist: false });
  const film = (root: string, title: string) => {
    const s = project(root, title);
    s.writeText("final.mp4", title);
    s.writeJson("qa.json", {});
    s.writeText("package/captions.srt", "");
    s.writeText("package/thumbnail-1.png", "");
    s.writeJson("package/package.json", { ...PACKAGE, chosen: [title] });
    for (const f of ["outline.json", "script.json", "dossier.json"]) s.writeJson(f, {});
    s.updateState((x) => {
      x.stages.package = { status: "done", inputHash: "", finishedAt: "" };
      x.approvals.C = { at: "", mode: "auto", hash: s.hashFiles(FINAL_FILES), override: null, upload: true };
    });
    s.read = ((rel: string, schema: { parse: (x: unknown) => unknown }) => (/^(dossier|outline|script)\.json$/.test(rel) ? {} : schema.parse(s.readJson(rel)))) as typeof s.read;
    return s;
  };
  const context = (root: string, store: VideoStore) => ({ root: ROOT, dataRoot: root, config, bible, store }) as unknown as StageContext;

  it("a film deleted there holds no slot, isn't sent again by itself, and can be sent again by you", async () => {
    const root = newRoot();
    const s = film(root, "Deleted");
    const slot = videoSlots(root, "next", config.publish.schedule).video;
    s.writeJson("publish.json", record("old", slot));
    expect(videoSlots(root, "next", config.publish.schedule).video).not.toBe(slot);
    const yt = new FakeYouTube();
    await syncPublished(root, yt);
    expect(s.readJson("publish.json")).toMatchObject({ gone: true, public: false });
    expect(videoSlots(root, "next", config.publish.schedule).video).toBe(slot);
    expect(await makeUploadStage(() => yt).run(context(root, s))).toMatchObject({ status: "done", message: expect.stringContaining("deleted on YouTube") });
    expect(yt.uploads).toEqual([]);
    await publish(context(root, s), { at: slot, thumbnail: 1, dryRun: false, to: yt });
    expect(s.readJson<PublishRecord>("publish.json")).toMatchObject({ videoId: "vid1" });
    expect(s.readJson<PublishRecord>("publish.json").gone).toBeUndefined();
  });

  it("a film you uploaded by hand is found by its title and never sent twice", async () => {
    const root = newRoot();
    const [s, other] = [film(root, "By hand"), film(root, "Not there")];
    const yt = new FakeYouTube();
    yt.there = [{ videoId: "mine", title: "By hand", uploadedAt: new Date(Date.now() + 1000).toISOString() }, { videoId: "older", title: "Not there", uploadedAt: "2020-01-01T00:00:00Z" }];
    yt.remote.set("mine", { privacy: "public", publishAt: "2026-12-27T17:05:34Z", upload: "processed", reason: null });
    await makeUploadStage(() => yt).run(context(root, s));
    expect(yt.uploads).toEqual([]);
    expect(s.readJson("publish.json")).toMatchObject({ videoId: "mine", public: true, publishAt: "2026-12-27T17:05:34.000Z" });
    expect(other.has("publish.json")).toBe(false); // the same title, but from before that film was made
  });

  it("isn't asked when nothing was ever finished", async () => {
    const root = newRoot();
    project(root, "just begun");
    const yt = new FakeYouTube();
    yt.latest = yt.status = async () => { throw new Error("asked"); };
    expect(await syncPublished(root, yt)).toEqual([]);
  });
});

describe("control panel", () => {
  const at = "2026-12-28T10:00:00.000Z", now = Date.parse(at), later = "2026-12-30T10:00:00.000Z";
  const done = (names: readonly string[]) => ({ stages: Object.fromEntries(names.map((n) => [n, { status: "done" as const, inputHash: "", finishedAt: at }])) });
  const base = { live: null, timings: [], filmMinutes: 10, estimate: estimator([]), now };
  const say = (names: readonly string[], more: Partial<Parameters<typeof nextStep>[0]>) => nextStep({ sample: false, track: track({ ...base, names, state: done(names) }), live: false, published: null, shorts: [], hasAnalytics: true, now, ...more });

  it("shows only the steps there are", () => {
    expect(SHORTS_PHASES.flatMap((p) => p.stages)).toEqual([...SHORTS_STAGE_NAMES]);
    const without = STAGE_NAMES.filter((n) => n !== "shorts" && n !== "upload");
    expect(phasesWith(PHASES, without).flatMap((p) => p.stages)).toEqual(without);
    expect(phasesWith(PHASES, without).at(-1)!.name).toBe("Packaging");
  });
  it("counts the time for as many Shorts as there will be, and learns only from ones that were made", () => {
    const e = estimator([{ minutes: 10, shorts: 0, timings: [{ stage: "shorts", at, seconds: 0.1 }] }]);
    expect(e("shorts", 10, 2)).toEqual({ seconds: estimator([])("shorts", 10, 1).seconds * 2, from: 0 });
    expect(track({ ...base, names: ["shorts"], shorts: 1, state: { stages: {} } }).total).toBe(e("shorts", 10, 1).seconds);
  });
  it("says what is next, with and without a film", () => {
    const up = (more = {}) => ({ publishAt: later, ...more });
    expect(say(SHORTS_STAGE_NAMES, { alone: true, shorts: [{ n: 1, published: null }] })).toMatchObject({ who: "ready", title: "Upload the Short" });
    expect(say(SHORTS_STAGE_NAMES, { alone: true, shorts: [{ n: 1, published: up() }] })).toMatchObject({ who: "wait" });
    expect(say(SHORTS_STAGE_NAMES, { alone: true, shorts: [{ n: 1, published: up({ public: true }) }], hasAnalytics: false })).toMatchObject({ who: "done", title: "Published" });
    expect(say(STAGE_NAMES, { published: { publishAt: at }, missing: 2 })).toMatchObject({ who: "ready", title: "Make its Shorts" });
    expect(say(STAGE_NAMES, { published: up({ public: true }), missing: 2, shorts: [{ n: 1, published: up({ gone: true }) }] })).toMatchObject({ who: "ready", title: "Make new Shorts" });
    expect(say(STAGE_NAMES, { published: up({ public: true }) })).toMatchObject({ who: "done" }); // made public early in Studio
    expect(say(STAGE_NAMES, { published: up({ gone: true, problem: "It isn't on YouTube any more." }), missing: 2 })).toMatchObject({ who: "done", title: "Deleted from YouTube" });
  });
});

const PACKAGE = {
  titles: [], chosen: ["A film"], thumbnails: [{ file: "package/thumbnail-1.png", words: "x", display: null, style: "number" }], description: "About it.", tags: [], chapters: [],
  flags: { containsSyntheticMedia: false, selfDeclaredMadeForKids: false, hasPaidProductPlacement: false }, categoryId: "27", defaultLanguage: "en", playlistId: null, localizations: {},
};
const SOURCE = { id: "S1", url: "https://example.com/report", title: "Annual report", publisher: "Northgate", kind: "primary", retrieved: "2026-12-28", file: "sources/S1.txt", sha256: "", chars: 1000 };
const CLAIM = { id: "c1", text: "It costs $65.", kind: "number", value: 65, unit: "USD", source: "S1", quote: "$65", url: SOURCE.url, retrieved: "2026-12-28" };
const EMPTY_DOSSIER = { topic: "x", summary: "", timeline: [], entities: [], disputed: [], surprising: [], openQuestions: [], dataSeries: [], rejected: [], standards: { sources: 1, primarySources: 1, maxShare: 1, maxShareSource: "S1", passed: true, problems: [] } };
