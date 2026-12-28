// A usage limit in the middle of a film: recognised, waited for, and carried on from the call it cut off.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { forgetAnswers } from "../src/core/answers";
import { loadConfig } from "../src/core/config";
import { BudgetExceededError, Llm } from "../src/core/llm-call";
import { runStages, type Stage, type StageContext } from "../src/core/runner";
import { VideoStore } from "../src/core/store";
import { continuesAt, isClaudeLimit, readLimit, sessionReset } from "../src/core/usage-limit";
import { UsageLimitError, type LlmRequest } from "../src/ports/llm";
import { STAGE_NAMES } from "../src/pipeline";
import { estimator, nextStep, track } from "../src/ui/tracking";

const SAID = "You've hit your 5-hour limit · resets 1:30am (Asia/Kolkata)";
const utc = (s: string) => Date.parse(`2026-12-25T${s}:00Z`);

describe("reading the notice", () => {
  it("tells a limit from an answer that mentions one", () => {
    for (const s of [SAID, "You've hit your session limit · resets 4am", "You’ve reached your Fable limit for this week.", "You've hit your weekly limit", "You're out of extra usage", "Claude AI usage limit reached|1766700000"]) expect(isClaudeLimit(s), s).toBe(true);
    for (const s of ["The bank hit its limit in 2004.", "{\"title\":\"You've hit your limit\"}", `You've hit your 5-hour limit ${"and so on ".repeat(50)}`]) expect(isClaudeLimit(s), s).toBe(false);
  });
  it("turns the clock time into a moment, over midnight and in its own time zone", () => {
    expect(sessionReset(SAID, utc("17:00"))).toBe("2026-12-25T20:00:00.000Z"); // 10:30 pm in India: tomorrow, 1:30 am
    expect(sessionReset("resets 4am (Asia/Kolkata)", utc("19:00"))).toBe("2026-12-25T22:30:00.000Z");
    expect(sessionReset("resets 12pm (America/New_York)", utc("15:00"))).toBe("2026-12-25T17:00:00.000Z");
    expect(sessionReset(SAID, utc("20:05"))).toBe("2026-12-25T20:00:00.000Z"); // it reset while the message was on its way
  });
  it("doesn't guess when the time can't be a 5-hour reset", () => {
    expect(sessionReset(SAID, utc("06:00"))).toBeNull(); // 14 hours away
    expect(sessionReset("resets 1am (Mars/Base)", utc("17:00"))).toBeNull();
    expect(sessionReset("resets Dec 28, 4am (Asia/Kolkata)", utc("19:00"))).toBeNull();
  });
  it("carries on by itself only after a 5-hour limit", () => {
    const now = utc("17:00");
    expect(readLimit("Claude", SAID, now)).toMatchObject({ kind: "session", auto: true });
    expect(continuesAt(readLimit("Claude", SAID, now))).toBe(utc("20:02"));
    // Hit at the last minute: it leaves ten minutes between tries.
    expect(continuesAt(readLimit("Claude", SAID, utc("19:59")))).toBe(utc("20:09"));
    expect(continuesAt({ ...readLimit("Claude", SAID, now), auto: false })).toBeNull();
    for (const s of ["You've hit your weekly limit · resets 1:30am (Asia/Kolkata)", "You've hit your Opus limit · resets 1:30am (Asia/Kolkata)", "You've hit your monthly spend limit", "You've hit your 5-hour limit"]) expect(continuesAt(readLimit("Claude", s, now)), s).toBeNull();
  });
  it("reads when Codex can go on: today by the clock, another day by its date, on this computer's time", () => {
    const now = new Date(2026, 11, 25, 22, 30).getTime();
    const said = (when: string) => readLimit("OpenAI", `You've hit your usage limit. Upgrade to Pro, or try again at ${when}.`, now);
    expect(said("11:45 PM")).toMatchObject({ by: "OpenAI", kind: "session", resetsAt: new Date(2026, 11, 25, 23, 45).toISOString() });
    expect(said("Dec 26th, 2026 1:30 AM").resetsAt).toBe(new Date(2026, 11, 26, 1, 30).toISOString());
    expect(continuesAt(said("Dec 26th, 2026 1:30 AM"))).toBe(new Date(2026, 11, 26, 1, 32).getTime());
    // The weekly limit, days away, waits for you.
    for (const s of ["Dec 29th, 2026 1:30 AM", "9:00 AM", "some later time"]) expect(said(s), s).toMatchObject({ kind: "other", resetsAt: null });
  });
});

describe("a run that a limit stops", () => {
  const root = path.resolve(__dirname, "..");
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "limit-"));
  /** A model that answers, until `stopAt` says which call fails and how. */
  const setup = () => {
    const store = VideoStore.create(data, "limit", null);
    const asked: string[] = [];
    const fail = new Map<string, () => Error>();
    const client = { name: "t", capabilities: {}, run: async (r: LlmRequest) => {
      const e = fail.get(r.label);
      if (e) throw e();
      asked.push(r.label);
      return { text: JSON.stringify({ n: asked.length }), searchHits: [], usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 }, model: "m", servedByFallback: false, reportedUsd: 0 };
    } };
    const ctx = { root, dataRoot: data, store, config: loadConfig(root), notesFor: () => [], llm: new Llm(client as never, loadConfig(root), { record() {}, totalUsd: () => 0 }, 90) } as unknown as StageContext;
    const ask = async (label: string, text = label) => (await ctx.llm.json({ role: "writer", label, system: "s", input: [{ type: "text", text }], output: { name: "o", schema: z.object({ n: z.number() }) } })).n;
    const got: number[][] = [];
    const stage = (name: string, labels: string[]): Stage => ({ name, inputs: () => [], prompts: [], outputs: [], run: async () => { const ns: number[] = []; for (const l of labels) ns.push(await ask(l)); got.push(ns); return { status: "done" }; } });
    return { store, asked, fail, ctx, got, stage, ask };
  };
  const limit = () => new UsageLimitError(readLimit("Claude", SAID, utc("17:00")));

  it("pauses the step, and repeats only the call that was cut off", async () => {
    const t = setup();
    const stages = [t.stage("one", ["a"]), t.stage("two", ["b", "b", "c", "d"])];
    t.fail.set("c", limit);
    const r = await runStages(t.ctx, stages, { until: "two" });
    expect(r).toMatchObject({ stopped: "failed", stage: "two", limit: { kind: "session", until: "two" } });
    expect(t.store.state().stages.two).toMatchObject({ status: "failed", limit: { said: SAID, auto: true, resetsAt: "2026-12-25T20:00:00.000Z" } });
    // Cut off a second time, further on: everything so far is still kept.
    t.fail.clear();
    t.fail.set("d", limit);
    await runStages(t.ctx, stages);
    t.fail.clear();
    expect(await runStages(t.ctx, stages)).toEqual({ stopped: "complete" });
    expect(t.asked).toEqual(["a", "b", "b", "c", "d"]);
    expect(t.got.at(-1)).toEqual([2, 3, 4, 5]); // the same question asked twice keeps its two answers
    expect(t.store.state().stages.two!.limit).toBeUndefined();
    expect(t.store.has("answers/two.json")).toBe(false);
  });
  it("asks everything afresh after any other failure, and when you ask for the step again", async () => {
    const t = setup();
    const stages = [t.stage("two", ["b", "c"])];
    t.fail.set("c", () => new Error("offline"));
    await runStages(t.ctx, stages);
    expect(t.store.has("answers/two.json")).toBe(false);
    t.fail.set("c", limit);
    await runStages(t.ctx, stages);
    forgetAnswers(t.store, ["two"]); // what `rerun` does
    t.fail.clear();
    await runStages(t.ctx, stages);
    expect(t.asked).toEqual(["b", "b", "b", "c"]);
  });
  it("asks again when the material changed, and keeps answers over the spending limit too", async () => {
    const t = setup();
    let text = "old";
    const s: Stage = { ...t.stage("two", []), run: async () => { await t.ask("b"); await t.ask("e", text); await t.ask("c"); return { status: "done" }; } };
    t.fail.set("c", () => new BudgetExceededError("Budget reached"));
    // The budget guard throws before the model is called; here the model stands in for it.
    t.ctx.llm.json = ((json) => (o: never) => json.call(t.ctx.llm, o).catch((e: Error) => { throw e.cause instanceof BudgetExceededError ? e.cause : e; }))(t.ctx.llm.json) as never;
    const r = await runStages(t.ctx, [s]);
    expect(r.limit).toBeUndefined();
    t.fail.clear();
    text = "new";
    await runStages(t.ctx, [s]);
    expect(t.asked).toEqual(["b", "e", "e", "c"]);
  });
  it("keeps an answer that arrives after the limit stopped its neighbour", async () => {
    const t = setup();
    let release = () => {};
    const slow = new Promise<void>((r) => (release = r));
    let late: Promise<number> | undefined;
    const run = t.ctx.llm as unknown as { client: { run: (r: LlmRequest) => Promise<unknown> } };
    const real = run.client.run;
    run.client.run = async (r) => (r.label === "slow" ? slow.then(() => real(r)) : real(r));
    const s: Stage = { ...t.stage("two", []), run: async () => { await Promise.all([(late = t.ask("slow")), t.ask("c")]); return { status: "done" }; } };
    t.fail.set("c", limit);
    await runStages(t.ctx, [s]);
    release();
    await late;
    t.fail.clear();
    await runStages(t.ctx, [s]);
    expect(t.asked).toEqual(["slow", "c"]);
  });
  it("still waits for you the next time, if you said so", async () => {
    const t = setup();
    t.fail.set("a", limit);
    await runStages(t.ctx, [t.stage("one", ["a"])]);
    t.store.updateState((s) => void (s.stages.one!.limit!.auto = false));
    await runStages(t.ctx, [t.stage("one", ["a"])]);
    expect(t.store.state().stages.one!.limit!.auto).toBe(false);
  });
});

describe("what the panel says", () => {
  const at = "2026-12-25T17:00:00.000Z";
  const say = (said: string, auto = true) => {
    const done = Object.fromEntries(STAGE_NAMES.slice(0, 3).map((n) => [n, { status: "done" as const, inputHash: "", finishedAt: at }]));
    const state = { stages: { ...done, [STAGE_NAMES[3]!]: { status: "failed" as const, inputHash: "", finishedAt: at, message: "x", limit: { ...readLimit("Claude", said, Date.parse(at)), auto } } } };
    const t = track({ names: STAGE_NAMES, state, live: null, timings: [], filmMinutes: 10, estimate: estimator([]) });
    expect(t.steps[3]!.status).toBe("paused");
    return nextStep({ sample: false, track: t, live: false, published: null, shorts: [], hasAnalytics: false });
  };
  it("is paused, not broken", () => {
    expect(say(SAID)).toMatchObject({ who: "paused", title: "Paused until Claude's limit resets", detail: expect.stringContaining("2026-12-25T20:02") });
    expect(say(SAID, false)).toMatchObject({ who: "you", detail: expect.stringContaining("2026-12-25T20:00") });
    expect(say("You've hit your weekly limit · resets Dec 28, 4am")).toMatchObject({ who: "you", detail: expect.stringContaining("weekly") });
  });
});

describe("the Claude Code adapter", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("reports the limit as a limit, and other failures as failures", async () => {
    vi.resetModules();
    vi.doMock("node:child_process", async (load) => {
      const real = await load<typeof import("node:child_process")>();
      return { ...real, spawn: (_: string, args: string[], o: object) => real.spawn(process.execPath, [path.resolve(__dirname, "fixtures", "fake-claude.cjs"), ...args], o) };
    });
    const { ClaudeCodeLlm } = await import("../src/adapters/claude-code");
    vi.stubEnv("FAKE_CLAUDE_LOG", path.join(fs.mkdtempSync(path.join(os.tmpdir(), "limit-log-")), "l"));
    const run = () => new ClaudeCodeLlm().run({ role: "writer", label: "t", system: "s", input: [{ type: "text", text: "x" }] }, { model: "m", effort: "low" });
    vi.stubEnv("FAKE_CLAUDE_FAIL", SAID);
    await expect(run()).rejects.toMatchObject({ limit: { by: "Claude", said: SAID } });
    vi.stubEnv("FAKE_CLAUDE_FAIL", "Not logged in");
    await expect(run()).rejects.toThrow(/claude -p failed/);
    vi.doUnmock("node:child_process");
  }, 30_000); // it starts real programs, which takes a while on a busy computer
});
