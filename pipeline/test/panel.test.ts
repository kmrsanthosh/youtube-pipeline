import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LiveRun, piece, progress, readLive, readTimings } from "../src/core/progress";
import { VideoStore } from "../src/core/store";
import { STAGE_NAMES, TUTORIAL_STAGE_NAMES } from "../src/pipeline";
import { estimator, filmMinutes, LABELS, nextStep, PHASES, remaining, track, TUTORIAL_PHASES, type TrackInput } from "../src/ui/tracking";

const at = "2026-12-25T10:00:00.000Z";
const NOW = Date.parse(at);
const states = (done: readonly string[], more: Record<string, { status: "waiting" | "failed" | "blocked"; message?: string }> = {}) =>
  ({ stages: Object.fromEntries([...done.map((n) => [n, { status: "done", inputHash: "", finishedAt: at }]), ...Object.entries(more).map(([n, s]) => [n, { inputHash: "", finishedAt: at, ...s }])]) }) as TrackInput["state"];
const upTo = (stage: (typeof STAGE_NAMES)[number]) => STAGE_NAMES.slice(0, STAGE_NAMES.indexOf(stage));
const live = (stage: string | null, secondsAgo: number, p: number | null = null) => ({ pid: 1, since: at, stage, stageSince: new Date(NOW - secondsAgo * 1000).toISOString(), progress: p, note: null, beat: at });
const base = { names: STAGE_NAMES, timings: [], filmMinutes: 10, estimate: estimator([]), now: NOW };
const say = (t: ReturnType<typeof track>, more: Partial<Parameters<typeof nextStep>[0]> = {}) => nextStep({ sample: false, track: t, live: false, published: null, shorts: [{ n: 1, published: null }], hasAnalytics: false, now: NOW, ...more });

describe("control panel: phases", () => {
  it("cover every step once, in the pipeline's order, and every step has a label", () => {
    expect(PHASES.flatMap((p) => p.stages)).toEqual([...STAGE_NAMES]);
    expect(TUTORIAL_PHASES.flatMap((p) => p.stages)).toEqual([...TUTORIAL_STAGE_NAMES]);
    for (const n of [...STAGE_NAMES, ...TUTORIAL_STAGE_NAMES]) expect(LABELS[n], n).toBeDefined();
  });
});

describe("control panel: estimates", () => {
  it("scale with the film and learn from real runs, using the longest run of each film", () => {
    const usual = estimator([])("render", 10).seconds;
    expect(estimator([])("render", 20).seconds).toBeGreaterThan(usual * 1.5);
    const learned = estimator([{ minutes: 10, timings: [{ stage: "render", at, seconds: usual * 2 }, { stage: "render", at, seconds: 3 }] }]);
    expect(learned("render", 10)).toEqual({ seconds: usual * 2, from: 1 });
    expect(learned("qa", 10).from).toBe(0);
  });
  it("trust a step's own speed more the further along it is", () => {
    expect(remaining(600, 0, null)).toBe(600);
    expect(remaining(600, 900, null)).toBe(60); // overrun: never zero while it works
    expect(remaining(600, 900, 0.9)).toBeLessThan(110);
    expect(remaining(600, 900, 0.9)).toBeGreaterThan(80);
  });
  it("know the film's length from the voice, else the script, else the usual length", () => {
    const s = { minWords: 1000, maxWords: 2000 };
    expect(filmMinutes(120_000, 900, s, 150)).toBe(2);
    expect(filmMinutes(null, 900, s, 150)).toBe(6);
    expect(filmMinutes(null, null, s, 150)).toBe(10);
  });
});

describe("control panel: where a video is", () => {
  it("counts the work until the next checkpoint and until the end", () => {
    const t = track({ ...base, state: states(upTo("render")), live: live("render", 600, 0.5) });
    expect(t.at).toBe("render");
    expect(t.stop?.stage).toBe("final");
    expect(t.stop!.seconds).toBeGreaterThan(500);
    expect(t.total).toBeGreaterThan(t.stop!.seconds);
    expect(t.done).toBeLessThan(0.4); // two Shorts are still to come, about three hours each
    expect(track({ ...base, shorts: 0, state: states(upTo("render")), live: live("render", 600, 0.5) }).done).toBeGreaterThan(0.5);
    expect(t.slow).toBe(false);
  });
  it("treats steps after a redone one as still to do, though they finished before", () => {
    const t = track({ ...base, state: states(STAGE_NAMES), live: live("voice", 5) });
    expect(t.steps.find((s) => s.name === "render")!.status).toBe("pending");
    expect(t.steps.find((s) => s.name === "research")!.status).toBe("done");
    expect(t.stop?.stage).toBe("final");
  });
  it("counts the timed films behind the time to the next stop apart from the rest", () => {
    const estimate = estimator([{ minutes: 10, timings: ["render", "qa"].map((stage) => ({ stage, at, seconds: 500 })) }]);
    const t = track({ ...base, estimate, state: states(upTo("render")), live: live("render", 5) });
    expect([t.basis, t.basisAll]).toEqual([1, 0]);
  });
  it("skips checkpoints that approve themselves, and flags a step that overruns", () => {
    const t = track({ ...base, state: states(upTo("script")), live: live("script", 3600), auto: ["B"] });
    expect(t.stop?.stage).toBe("final");
    expect(t.slow).toBe(true);
  });
  it("doesn't show a stop left over from an earlier run that got further", () => {
    const t = track({ ...base, state: states(upTo("earth"), { final: { status: "waiting" }, package: { status: "failed" } }), live: null });
    expect(t.at).toBe("earth");
    expect(t.steps.filter((s) => s.status === "waiting" || s.status === "failed")).toEqual([]);
  });
  it("has nothing left when every step is done", () => {
    const t = track({ ...base, state: states(STAGE_NAMES), live: null });
    expect(t).toMatchObject({ at: null, total: 0, stop: null, done: 1, running: false });
  });
});

describe("control panel: the next step", () => {
  const t = (state: TrackInput["state"], l: TrackInput["live"] = null) => track({ ...base, state, live: l });
  it("says who has to act", () => {
    expect(say(t(states(upTo("review"), { review: { status: "waiting" } })))).toMatchObject({ who: "you", title: "Review the script" });
    expect(say(t(states(upTo("final"), { final: { status: "waiting" } })))).toMatchObject({ who: "you", title: "Watch the video" });
    expect(say(t(states(upTo("voice"), { voice: { status: "failed", message: "Budget reached: $90" } }))).title).toMatch(/spending limit/);
    expect(say(t(states(upTo("render"), { render: { status: "failed", message: "out of memory\nstack" } })))).toMatchObject({ who: "you", detail: "out of memory" });
    expect(say(t(states(upTo("render")))).title).toBe("Continue");
    const running = t(states(upTo("render")), live("render", 10));
    expect(say(running, { live: true })).toMatchObject({ who: "work", title: "Rendering the film", detail: "Then it needs you: final check." });
  });
  it("walks a finished video through publishing", () => {
    const done = t(states(STAGE_NAMES));
    const past = { publishAt: "2026-12-20T15:00:00Z" };
    expect(say(done).title).toBe("Publish it");
    expect(say(done, { published: past }).title).toBe("Upload the Short");
    const [none, one, both] = [[null, null], [past, null], [past, past]].map((x) => x.map((published, i) => ({ n: i + 1, published })));
    expect(say(done, { published: past, shorts: none }).title).toBe("Upload the Shorts");
    expect(say(done, { published: past, shorts: one }).title).toBe("Upload Short 2");
    expect(say(done, { published: past, shorts: [one![0]!, { n: 2, published: { ...past, problem: "YouTube rejected it." } }] }).detail).toBe("Short 2: YouTube rejected it.");
    expect(say(done, { published: { publishAt: "2026-12-27T15:00:00Z" }, shorts: both }).who).toBe("wait");
    expect(say(done, { published: past, shorts: both }).title).toBe("Pull analytics");
    expect(say(done, { published: past, shorts: [] }).title).toBe("Pull analytics");
    expect(say(done, { published: past, shorts: both, hasAnalytics: true }).who).toBe("done");
    expect(say(done, { sample: true }).title).toBe("Test copy");
  });
});

describe("live progress on disk", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "panel-"));
  afterEach(() => fs.rmSync(path.join(dir, "videos"), { recursive: true, force: true }));
  it("follows a run, times finished steps only, and leaves nothing behind", () => {
    const store = VideoStore.create(dir, "Why?", null);
    const run = new LiveRun(store);
    run.begin("shorts");
    piece(1, 2);
    progress(0.5);
    run.begin("render"); // a new step starts from zero
    expect(readLive(store.dir)).toMatchObject({ stage: "render", progress: null, pid: process.pid });
    run.finish(true);
    run.begin("qa");
    run.finish(false);
    run.close();
    expect(readLive(store.dir)).toBeNull();
    expect(readTimings(store.dir).map((t) => t.stage)).toEqual(["render"]);
  });
  it("ignores what a killed run left behind", () => {
    const store = VideoStore.create(dir, "Why?", null);
    store.writeJson("live.json", { ...live("render", 5), pid: 2 ** 30, beat: new Date().toISOString() });
    expect(readLive(store.dir)).toBeNull();
  });
});
