// Uploading by itself: when it does, when it must not, and never twice. Nothing here reaches YouTube.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { YouTubePublisher, type Publisher, type RemoteStatus, type UploadRequest } from "../src/adapters/youtube";
import { loadBible, loadConfig, type Config } from "../src/core/config";
import type { StageContext } from "../src/core/runner";
import { nextSlot, videoSlots } from "../src/core/schedule";
import { applySettings, badSetting } from "../src/core/settings";
import { shortDir, shortFile } from "../src/core/shorts";
import { VideoStore } from "../src/core/store";
import { getYamlValue } from "../src/core/yaml-edit";
import { checkPublished, reschedule } from "../src/ops";
import type { PublishRecord } from "../src/schemas";
import { bytes, DESCRIPTION_BYTES, fitDescription, packageStage, shortCredits } from "../src/stages/package";
import { disclosure, disclosureKeys } from "../src/core/disclosure";
import { FINAL_FILES, finalStage } from "../src/stages/qa";
import { makeUploadStage, setHeld, uploadsItself } from "../src/stages/upload";

vi.mock("../src/stages/owned", async (real) => ({ ...(await real<object>()), writeGuide: async () => {} }));

const ROOT = path.resolve(__dirname, "..");
const config = loadConfig(ROOT);
const bible = loadBible(ROOT, "documentary");
const roots: string[] = [];
let root: string;
beforeEach(() => {
  process.env.PIPELINE_QUIET = "1";
  root = fs.mkdtempSync(path.join(os.tmpdir(), "upload-"));
  roots.push(root);
});
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

class FakeYouTube implements Publisher {
  uploads: UploadRequest[] = [];
  moved: [string, string][] = [];
  remote = new Map<string, RemoteStatus>();
  recent: string | null = null;
  fail: Error | null = null;
  async upload(r: UploadRequest, onProgress?: (pct: number) => void) {
    if (this.fail) throw this.fail;
    onProgress?.(100);
    this.uploads.push(r);
    const id = `vid${this.uploads.length}`;
    this.remote.set(id, { privacy: "private", publishAt: r.publishAt, upload: "uploaded", reason: null });
    return id;
  }
  async setThumbnail() {}
  async addCaptions() {}
  async addToPlaylist() {}
  async findRecent() {
    return this.recent;
  }
  async status(ids: string[]) {
    return new Map([...this.remote].filter(([id]) => ids.includes(id)));
  }
  async move(id: string, at: string) {
    this.moved.push([id, at]);
  }
}

/** A finished, packaged film with its Shorts, approved with or without the word to upload it. */
function film(topic: string, upload: boolean | undefined, shorts = 1): VideoStore {
  const store = VideoStore.create(root, topic, null);
  store.writeText("final.mp4", topic);
  store.writeJson("qa.json", {});
  store.writeText("package/captions.srt", "");
  store.writeText("package/thumbnail-1.png", "");
  store.writeJson("package/package.json", {
    titles: [], chosen: [`${topic} <b>`], thumbnails: [{ file: "package/thumbnail-1.png", words: "x", display: null, style: "number" }], description: "About it.", tags: [], chapters: [],
    flags: { containsSyntheticMedia: false, selfDeclaredMadeForKids: false, hasPaidProductPlacement: false }, categoryId: "27", defaultLanguage: "en", playlistId: null,
    localizations: { hi: { title: "हि", description: "हि".repeat(20) } },
  });
  for (const f of ["dossier.json", "outline.json", "script.json"]) store.writeJson(f, {});
  for (let n = 1; n <= shorts; n++) {
    const file = `${shortDir(n)}/short-youtube.mp4`;
    store.writeText(file, topic);
    store.writeJson(shortFile(n), { title: `${topic} short${n > 1 ? ` ${n}` : ""}`, caption: "Watch. #retail", cuts: { youtube: { file, seconds: 45 } } });
  }
  store.updateState((s) => {
    s.stages.package = { status: "done", inputHash: "", finishedAt: "" };
    s.approvals.C = { at: "", mode: "manual", hash: store.hashFiles(FINAL_FILES), override: null, ...(upload === undefined ? {} : { upload }) };
  });
  // The guide reads these through their schemas; it is mocked, so any shape does.
  store.read = ((rel: string, schema: { parse: (x: unknown) => unknown }) => (/^(dossier|outline|script)\.json$/.test(rel) ? {} : schema.parse(store.readJson(rel)))) as typeof store.read;
  return store;
}
const run = (store: VideoStore, to: Publisher | null | undefined, c: Config = config) =>
  makeUploadStage(to === undefined ? undefined : () => to).run({ root: ROOT, dataRoot: root, config: c, bible, store } as unknown as StageContext);
const rec = (s: VideoStore, f = "publish.json") => s.readJson<PublishRecord>(f);

describe("uploading by itself", () => {
  it("sends the film and then its Short, private, in the next free slots", async () => {
    const yt = new FakeYouTube();
    const [a, b] = [film("one", true), film("two", true)];
    expect(await run(a, yt)).toMatchObject({ status: "done", message: expect.stringMatching(/goes public Sunday, .* IST; its Short Wednesday/) });
    expect(yt.uploads.map((u) => u.title)).toEqual(["one b", "one short"]);
    expect(yt.uploads[1]!.description).toContain("https://youtu.be/vid1");
    expect(Date.parse(rec(a, "shorts/publish.json").publishAt)).toBeGreaterThan(Date.parse(rec(a).publishAt));
    expect(fs.readdirSync(a.dir).concat(fs.readdirSync(a.path("shorts"))).filter((f) => f.includes("pending"))).toEqual([]);
    await run(b, yt);
    expect(Date.parse(rec(b).publishAt) - Date.parse(rec(a).publishAt)).toBeGreaterThan(6 * 86_400_000);
    // Again: everything is up, so nothing is sent.
    await run(a, yt);
    expect(yt.uploads).toHaveLength(4);
  });

  it("sends two Shorts on their own days, and picks up after the first when the second was cut off", async () => {
    const yt = new FakeYouTube();
    const s = film("pair", true, 2);
    const send = yt.upload.bind(yt);
    yt.upload = async (r, p) => {
      if (r.title === "pair short 2") throw new Error("socket hang up");
      return send(r, p);
    };
    await expect(run(s, yt)).rejects.toThrow("socket hang up");
    expect(yt.uploads.map((u) => u.title)).toEqual(["pair b", "pair short"]);
    yt.upload = send;
    expect(await run(s, yt)).toMatchObject({ status: "done", message: expect.stringMatching(/its Shorts Wednesday, .* IST and Saturday, .* IST$/) });
    expect(yt.uploads.map((u) => u.title)).toEqual(["pair b", "pair short", "pair short 2"]);
    expect(path.relative(s.dir, yt.uploads[2]!.file).replaceAll("\\", "/")).toBe("shorts/2/short-youtube.mp4");
    const day = (f: string) => new Date(rec(s, f).publishAt).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", hour: "numeric" });
    expect(day("shorts/publish.json")).toMatch(/^Tuesday.*4.PM/);
    expect(day("shorts/2/publish.json")).toMatch(/^Friday.*4.PM/);
  });

  it("leaves a Short without a weekly slot alone", async () => {
    const yt = new FakeYouTube();
    const one = { ...config, publish: { ...config.publish, schedule: { ...config.publish.schedule, shorts: [config.publish.schedule.shorts[1]!] } } };
    expect(await run(film("spare", true, 2), yt, one)).toMatchObject({ message: expect.stringMatching(/its Short Saturday/) });
    expect(yt.uploads.map((u) => u.title)).toEqual(["spare b", "spare short"]);
  });

  it("sends nothing you didn't approve for uploading", async () => {
    const yt = new FakeYouTube();
    const before = film("approved before this existed", undefined); // the Macy's film
    before.writeJson("publish.json", { videoId: "old", url: "", publishAt: "2026-12-27T15:00:00.000Z", uploadedAt: "", title: "", thumbnail: true, captions: true, playlist: false });
    const kept = film("kept back", false);
    const off = film("switched off", true);
    await run(before, yt);
    await run(kept, yt);
    await run(off, yt, { ...config, publish: { ...config.publish, auto: false } });
    expect(await run(film("demo", true), undefined)).toMatchObject({ status: "done", message: expect.stringContaining("nothing was sent") });
    expect(yt.uploads).toEqual([]);
    const robot = film("approved by QA before films uploaded by themselves", undefined);
    robot.updateState((s) => void (s.approvals.C!.mode = "auto"));
    expect(uploadsItself(robot, config)).toBe(false);
  });

  it("refuses a film that changed after you approved it", async () => {
    const yt = new FakeYouTube();
    const s = film("changed", true);
    s.writeText("final.mp4", "another cut");
    await expect(run(s, yt)).rejects.toThrow(/changed since you approved/);
    expect(yt.uploads).toEqual([]);
  });

  it("waits for a sign-in, and when the old one has expired", async () => {
    const s = film("signed out", true);
    expect(await run(s, null)).toMatchObject({ status: "waiting" });
    const yt = new FakeYouTube();
    yt.fail = new Error("invalid_grant");
    expect(await run(s, yt)).toMatchObject({ status: "waiting", message: expect.stringContaining("Sign in") });
  });

  it("doesn't send a film again when the connection dropped after it arrived", async () => {
    const yt = new FakeYouTube();
    const s = film("cut off", true);
    yt.fail = new Error("socket hang up");
    await expect(run(s, yt)).rejects.toThrow("socket hang up");
    expect(s.has("publish.pending.json")).toBe(true);
    // The unfinished upload holds its slot against other films.
    const other = videoSlots(root, "other", config.publish.schedule).video;
    expect(other).not.toBe(s.readJson<{ publishAt: string }>("publish.pending.json").publishAt);
    yt.fail = null;
    yt.recent = "arrived";
    await run(s, yt);
    expect(rec(s).videoId).toBe("arrived");
    expect(yt.uploads.map((u) => u.title)).toEqual(["cut off short"]);
  });

  it("tries again from scratch when YouTube said no, and says why in plain words", async () => {
    const yt = new FakeYouTube();
    const s = film("quota", true);
    yt.fail = Object.assign(new Error("Forbidden"), { response: { status: 403 }, errors: [{ reason: "quotaExceeded" }] });
    await expect(run(s, yt)).rejects.toThrow(/daily limit/);
    expect(s.has("publish.pending.json")).toBe(false);
  });

  it("sends nothing when the description is too long for YouTube, and leaves out only a translation that is", async () => {
    const yt = new FakeYouTube();
    const s = film("wordy", true);
    const pkg = s.readJson<{ description: string; localizations: Record<string, { title: string; description: string }> }>("package/package.json");
    s.writeJson("package/package.json", { ...pkg, description: "x".repeat(DESCRIPTION_BYTES + 1) });
    await expect(run(s, yt)).rejects.toThrow(/5,001 bytes/);
    expect(yt.uploads).toEqual([]);
    expect(s.has("publish.pending.json")).toBe(false);
    s.writeJson("package/package.json", { ...pkg, localizations: { ...pkg.localizations, es: { title: "Largo", description: "x".repeat(DESCRIPTION_BYTES + 1) } } });
    await run(s, yt);
    expect(Object.keys(yt.uploads[0]!.localizations!)).toEqual(["hi"]);
  });

  it("says a refusal in plain words when the reason sits inside YouTube's answer", async () => {
    const yt = new FakeYouTube();
    yt.fail = Object.assign(new Error("The request metadata specifies an invalid video description."), { response: { status: 400, data: { error: { errors: [{ reason: "invalidDescription" }] } } } });
    await expect(run(film("refused", true), yt)).rejects.toThrow(/refused the description/);
  });
});

describe("without waiting for you", () => {
  const auto = { ...config, checkpoints: { ...config.checkpoints, C: "auto" as const } };
  const check = { name: "narration", ok: true, detail: "", severity: "block" as const };
  /** A finished film nobody approved, with what QA said about it. */
  const fresh = (topic: string, passed: boolean) => {
    const s = film(topic, undefined, 2);
    s.updateState((st) => void delete st.approvals.C);
    s.writeJson("qa.json", { passed, checks: [{ ...check, ok: passed }] });
    return s;
  };
  const final = (s: VideoStore, c: Config) => finalStage.run({ root: ROOT, dataRoot: root, config: c, bible, store: s } as unknown as StageContext);

  it("is how the channel is set up", () => expect([config.checkpoints.B, config.checkpoints.C, config.publish.auto]).toEqual(["auto", "auto", true]));

  it("uploads and schedules a film that passed every check, with its Shorts", async () => {
    const yt = new FakeYouTube();
    const s = fresh("hands off", true);
    expect(await final(s, auto)).toMatchObject({ status: "done" });
    expect(await run(s, yt, auto)).toMatchObject({ status: "done" });
    expect(yt.uploads.map((u) => u.title)).toEqual(["hands off b", "hands off short", "hands off short 2"]);
    expect(yt.uploads.every((u) => Date.parse(u.publishAt) > Date.now())).toBe(true);
    expect(yt.uploads[1]!.description).toContain("facts checked against the sources listed");
    expect(yt.uploads[1]!.description).not.toContain("human");
  });

  it("stops for you when a check failed, or when you asked to watch each film", async () => {
    const bad = fresh("faulty", false);
    expect(await final(bad, auto)).toMatchObject({ status: "waiting" });
    expect(bad.state().approvals.C).toBeUndefined();
    expect(await final(fresh("watched", true), { ...auto, checkpoints: { ...auto.checkpoints, C: "manual" } })).toMatchObject({ status: "waiting" });
  });

  it("keeps back a film you held, and lets it go again", async () => {
    const yt = new FakeYouTube();
    const s = fresh("a test", true);
    setHeld(s, true);
    await final(s, auto);
    expect(await run(s, yt, auto)).toMatchObject({ status: "done", message: expect.stringContaining("not uploaded") });
    expect(yt.uploads).toEqual([]);
    setHeld(s, false);
    await run(s, yt, auto);
    expect(yt.uploads).toHaveLength(3);
  });

  it("says a human approved it only when one did", () => {
    const at = (mode: "manual" | "auto") => ({ at: "", mode, hash: "", override: null });
    const line = (B: "manual" | "auto", C: "manual" | "auto") => disclosure(bible, "description", { approvals: { B: at(B), C: at(C) } });
    expect(line("manual", "manual")).toMatch(/AI tools; reviewed and approved by a human\.$/);
    expect(line("manual", "auto")).toMatch(/AI tools; script reviewed and approved by a human\.$/);
    expect(line("auto", "auto")).toMatch(/AI tools; facts checked against the sources listed\.$/);
    for (const k of disclosureKeys(bible)) expect(disclosure(bible, k, { approvals: {} }), k).not.toMatch(/human|[{}]/);
  });
});

describe("after the upload", () => {
  it("moves dates, keeping the Short after its film", async () => {
    const yt = new FakeYouTube();
    const s = film("moving", true);
    await run(s, yt);
    const day = (n: number) => new Date(Date.parse(rec(s).publishAt) + n * 86_400_000).toISOString();
    await expect(reschedule(s, { at: day(9), short: null, to: yt })).rejects.toThrow(/Short 1 would go public first/);
    // Halfway to the film's slot, which can be less than a day off.
    const before = new Date((Date.now() + 20 * 60_000 + Date.parse(rec(s).publishAt)) / 2).toISOString();
    await expect(reschedule(s, { at: before, short: 1, to: yt })).rejects.toThrow(/can't go public first/);
    await reschedule(s, { at: day(9), short: 1, to: yt });
    await reschedule(s, { at: day(7), short: null, to: yt });
    expect(yt.moved.map(([id]) => id)).toEqual(["vid2", "vid1"]);
    await expect(reschedule(s, { at: day(9), short: 2, to: yt })).rejects.toThrow(/Short 2 isn't uploaded/);

    const pair = film("moving pair", true, 2);
    await run(pair, yt);
    await expect(reschedule(pair, { at: rec(pair, "shorts/2/publish.json").publishAt, short: null, to: yt })).rejects.toThrow(/Short 1 would go public first/);
    expect((await checkPublished(root, [pair.id], yt)).map((x) => x.short)).toEqual([null, 1, 2]);
  });

  it("takes over what YouTube says: a date changed in Studio, a rejection, a deletion", async () => {
    const yt = new FakeYouTube();
    const s = film("checked", true);
    await run(s, yt);
    yt.remote.set("vid1", { privacy: "private", publishAt: "2027-06-06T14:00:00Z", upload: "processed", reason: null });
    yt.remote.set("vid2", { privacy: "private", publishAt: null, upload: "rejected", reason: "duplicate" });
    await checkPublished(root, [s.id], yt);
    expect(rec(s)).toMatchObject({ publishAt: "2027-06-06T14:00:00.000Z", public: false, problem: null });
    expect(rec(s, "shorts/publish.json").problem).toMatch(/rejected it \(duplicate\)/);
    yt.remote.set("vid1", { privacy: "public", publishAt: null, upload: "processed", reason: null });
    yt.remote.delete("vid2");
    await checkPublished(root, [s.id], yt);
    expect(rec(s)).toMatchObject({ public: true, problem: null, publishAt: "2027-06-06T14:00:00.000Z" });
    expect(rec(s, "shorts/publish.json").problem).toMatch(/isn't on YouTube/);
  });

  it("saves when a film published early in Studio really went public, which frees the week it was planned for", async () => {
    const items = [
      { id: "vid1", status: { privacyStatus: "public" }, snippet: { publishedAt: "2026-12-27T17:05:34Z" } },
      // A private video's publishedAt is when it was uploaded, so its planned date counts.
      { id: "vid2", status: { privacyStatus: "private", publishAt: "2027-01-05T21:00:00Z" }, snippet: { publishedAt: "2026-12-27T17:03:37Z" } },
    ];
    const real = Object.assign(Object.create(YouTubePublisher.prototype) as YouTubePublisher, { yt: { videos: { list: async () => ({ data: { items } }) } } });
    const s = film("early", true);
    const planned = { url: "", uploadedAt: "", title: "", thumbnail: true, captions: true, playlist: false };
    s.writeJson("publish.json", { ...planned, videoId: "vid1", publishAt: "2027-01-03T15:00:00.000Z" });
    s.writeJson("shorts/publish.json", { ...planned, videoId: "vid2", publishAt: "2027-01-08T21:00:00.000Z" });
    const next = () => videoSlots(root, "next", config.publish.schedule, new Date("2026-12-28T00:00:00Z")).video;
    expect(next()).toBe("2027-01-10T15:00:00.000Z");
    await checkPublished(root, [s.id], real);
    expect(rec(s)).toMatchObject({ public: true, publishAt: "2026-12-27T17:05:34.000Z" });
    expect(rec(s, "shorts/publish.json")).toMatchObject({ public: false, publishAt: "2027-01-05T21:00:00.000Z" });
    expect(next()).toBe("2027-01-03T15:00:00.000Z");
  });
});

describe("what goes with it", () => {
  it("cuts a long description to YouTube's limit, last sources first, and keeps every credit", () => {
    const text = ["Hook", "", "Sources", ...Array.from({ length: 90 }, (_, i) => `- Source ${i} (Someone): https://example.com/${"x".repeat(40)}`), "", "Credits", "- Photo by A, CC BY 4.0", "", "Made with AI tools."].join("\n");
    const out = fitDescription(text);
    expect(bytes(out)).toBeLessThanOrEqual(DESCRIPTION_BYTES);
    expect(bytes(out)).toBeGreaterThan(DESCRIPTION_BYTES - 100);
    expect(out).toContain("- Source 0 ");
    expect(out).toMatch(/- and \d+ more\n\nCredits\n- Photo by A, CC BY 4\.0/);
    expect(fitDescription("short")).toBe("short");
  });

  it("shortens credits before it leaves out a source, and keeps all that a licence requires", () => {
    const pixabay = Array.from({ length: 12 }, (_, i) => `- "${"warehouse, storage, shelf, ".repeat(14)}box" by maker${i}, Pixabay Content License, via Pixabay`);
    const cc = ['- "Day 2 (1)" by TechCrunch, CC BY 2.0, via Flickr', '- "Money" by Andrew Magill from Boulder, USA, CC BY 2.0, via Flickr', '- "Day 2 (2)" by TechCrunch, CC BY 2.0, via Flickr'];
    const other = ['- 3D model "Doomba" by A Certain Duck (https://example.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), changed: placed, lit and scaled', "- Videos by Coverr (coverr.co)"];
    expect(shortCredits([...cc, ...pixabay.slice(0, 2), '- "Robot", Coverr License, via Coverr', '- "Moon" by NASA, Public domain, via Wikimedia Commons', ...other])).toEqual([
      '- "Day 2 (1)", "Day 2 (2)" by TechCrunch, CC BY 2.0, via Flickr', cc[1], ...other, "- Free to use, via Pixabay: maker0, maker1", "- Free to use, via Wikimedia Commons: NASA",
    ]);
    const sources = ["- One (A): https://a.example", "- Two (B): https://b.example"];
    const text = (list: string[]) => ["Hook", "", "Sources", ...list, "", "Credits", ...cc, ...pixabay, "", "Made with AI tools."].join("\n");
    expect(bytes(text(sources))).toBeGreaterThan(DESCRIPTION_BYTES);
    expect(fitDescription(text(sources))).toContain(sources.join("\n"));
    // One packaged earlier, which had lost its sources, gets them back.
    expect(fitDescription(text(["- and 2 more"]), () => sources)).toBe(fitDescription(text(sources)));
  });

  it("keeps the package of a film already on YouTube, and doesn't repackage when a slot changes", async () => {
    const s = film("kept package", true);
    for (const f of packageStage.outputs) if (!s.has(f)) s.writeText(f, "");
    const ctx = (c: Config) => ({ root: ROOT, dataRoot: root, config: c, bible, store: s }) as unknown as StageContext;
    const moved = { ...config, publish: { ...config.publish, auto: false, schedule: { ...config.publish.schedule, video: { day: "monday" as const, time: "09:00" } } } };
    expect(packageStage.extraHash!(ctx(moved))).toBe(packageStage.extraHash!(ctx(config)));
    s.writeJson("publish.json", {});
    expect(await packageStage.run(ctx(config))).toMatchObject({ status: "done", message: expect.stringContaining("kept") });
  });

  it("lets the panel change the slots and the switch, and nothing else about them", () => {
    const text = fs.readFileSync(path.join(ROOT, "config.yaml"), "utf8");
    const out = applySettings(text, { autoUpload: false, videoDay: "saturday", videoTime: "09:30", short1Day: "monday", short1Time: "17:00" });
    expect(getYamlValue(out, ["publish", "schedule"])).toEqual({ timeZone: "America/New_York", video: { day: "saturday", time: "09:30" }, shorts: [{ day: "monday", time: "17:00" }, { day: "friday", time: "16:00" }] });
    expect(getYamlValue(out, ["publish", "auto"])).toBe(false);
    expect(applySettings(out, { autoUpload: true, videoDay: "sunday", videoTime: "10:00", short1Day: "tuesday", short1Time: "16:00", short2Day: "friday", short2Time: "16:00" })).toBe(text);
    expect([badSetting({ videoDay: "someday" }), badSetting({ short2Time: "25:00" }), badSetting({ autoUpload: "yes" }), badSetting({ finalCheck: "never" })]).toEqual(["videoDay", "short2Time", "autoUpload", "finalCheck"]);
    expect(getYamlValue(applySettings(text, { finalCheck: "manual", scriptCheck: "manual" }), ["checkpoints"])).toEqual({ A: "manual", B: "manual", C: "manual" });
    expect(nextSlot({ day: "saturday", time: "09:30" }, "America/New_York", new Date("2026-12-25T00:00:00Z")).toISOString()).toBe("2026-12-26T14:30:00.000Z");
  });
});
