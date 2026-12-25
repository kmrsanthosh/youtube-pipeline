// End to end with the scripted model: research → checkpoint B → edits → approval → export.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeFetcher, FakeLlm, FakeTts } from "../src/adapters/fake";
import { loadBible, loadConfig, type Config } from "../src/core/config";
import { VideoStore } from "../src/core/store";
import { buildContext, runVideo } from "../src/pipeline";
import { DossierSchema, FactcheckSchema, ScriptSchema } from "../src/schemas";
import { approveScript, markdownToParagraphs, scriptToMarkdown } from "../src/stages/review";

const ROOT = path.resolve(__dirname, "..");
let dataRoot: string;
let config: Config;

beforeAll(() => {
  process.env.PIPELINE_QUIET = "1";
  dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-test-"));
  const base = loadConfig(ROOT);
  // These tests walk through the approvals, which the channel itself skips.
  config = { ...base, script: { ...base.script, minWords: 100 }, checkpoints: { A: "manual", B: "manual", C: "manual" } };
});
afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

function ctxFor(store: VideoStore, llm = new FakeLlm()) {
  return {
    llm,
    ctx: buildContext(ROOT, store, { llm, fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts() }, { config, bible: loadBible(ROOT, "documentary") }),
  };
}

describe("documentary pipeline (demo fixtures)", () => {
  let store: VideoStore;

  it("runs research to checkpoint B, verifying quotes and repairing the script", async () => {
    store = VideoStore.create(dataRoot, "How does Northgate Wholesale really make money?", null);
    const { ctx } = ctxFor(store);
    const r = await runVideo(ctx);
    expect(r).toMatchObject({ stopped: "waiting", stage: "review" });

    const dossier = store.read("dossier.json", DossierSchema);
    expect(dossier.claims).toHaveLength(12);
    expect(dossier.rejected).toHaveLength(1);
    expect(dossier.rejected[0]!.reason).toMatch(/quote check/);
    expect(dossier.standards.passed).toBe(true);

    const fc = store.read("factcheck.json", FactcheckSchema);
    expect(fc.rounds).toBe(1);
    expect(fc.passed).toBe(true);
    const script = store.read("script.json", ScriptSchema);
    expect(script.paragraphs[2]!.text).not.toMatch(/80%/);
    expect(store.has("review.html")).toBe(true);
    expect(store.readJsonl<{ effort?: string }>("costs.jsonl").every((r) => r.effort)).toBe(true);
  });

  it("makes no model calls when nothing changed", async () => {
    const { ctx, llm } = ctxFor(store);
    const r = await runVideo(ctx);
    expect(r.stopped).toBe("waiting");
    expect(llm.calls).toEqual([]);
  });

  it("saves your edits, re-checks them, then approves and exports", async () => {
    const md = store.readText("script.md");
    store.writeText("script.md", md.replace("Back in fiscal 2021", "Four years earlier, in fiscal 2021"));
    expect(approveScript({ store })).toMatchObject({ kind: "edited" });
    expect(store.readJsonl("edits.jsonl")).toHaveLength(1);

    let { ctx, llm } = ctxFor(store);
    let r = await runVideo(ctx);
    expect(r.stopped).toBe("waiting");
    // Only the fact check re-ran, with no automatic repair of your words.
    expect(llm.calls.every((c) => c.startsWith("factcheck.claims") || c.startsWith("factcheck.policy"))).toBe(true);
    expect(store.read("script.json", ScriptSchema).paragraphs[3]!.text).toMatch(/Four years earlier/);

    expect(approveScript({ store })).toMatchObject({ kind: "approved" });
    ({ ctx, llm } = ctxFor(store));
    r = await runVideo(ctx, { until: "export" });
    expect(r.stopped).toBe("until");
    expect(store.readText("outputs/narration.txt")).toMatch(/Four years earlier/);
    expect(store.readText("outputs/sources.md")).toMatch(/10-K/);
    expect(ctx.history().map((h) => h.id)).toEqual([store.id]);
  });

  it("does not re-open an approved video when history changes", async () => {
    const { ctx, llm } = ctxFor(store);
    expect((await runVideo(ctx, { until: "export" })).stopped).toBe("until");
    expect(llm.calls).toEqual([]);
  });

  it("plans shots, logs every asset's license and times the narration", async () => {
    const { ctx } = ctxFor(store);
    const r = await runVideo(ctx, { until: "voice" });
    expect(r).toMatchObject({ stopped: "until", stage: "voice" });
    const plan = store.readJson<{ shots: { id: string; type: string; startWord: number }[]; estimated: { evidenceShare: number } }>("visualplan.json");
    expect(plan.shots.length).toBe(17); // the anchor in the edited paragraph still matches
    expect(plan.shots[0]!.startWord).toBe(0);
    expect(plan.estimated.evidenceShare).toBeGreaterThan(0.4);
    const ledger = store.readJson<{ entries: { id: string }[] }>("assets/ledger.json");
    expect(ledger.entries.map((e) => e.id)).toContain("render-v1");
    const timings = store.readJson<{ words: { startMs: number }[]; durationMs: number }>("voice/timings.json");
    const words = store.readText("outputs/narration.txt").split(/\s+/).filter(Boolean).length;
    expect(timings.words).toHaveLength(words);
    expect(timings.words.every((w, i, a) => i === 0 || w.startMs >= a[i - 1]!.startMs)).toBe(true);
    expect(store.readText("voice/captions.srt")).toMatch(/00:00:00,\d{3} --> /);
  }, 60_000);

  it("rotates the structure for the next video", async () => {
    const next = VideoStore.create(dataRoot, "Northgate, part two", null);
    const { ctx } = ctxFor(next);
    await runVideo(ctx, { until: "outline" });
    const outline = next.readJson<{ structure: string }>("outline.json");
    expect(outline.structure).not.toBe("follow_the_money");
  });

  it("goes past the script by itself when every check passed, and stops when one didn't", async () => {
    const auto = (s: VideoStore) => {
      const { ctx } = ctxFor(s);
      return { ...ctx, config: { ...ctx.config, checkpoints: { ...ctx.config.checkpoints, B: "auto" as const } } };
    };
    const own = path.join(dataRoot, "hands-off"); // no earlier film to be compared with
    const s = VideoStore.create(own, "How does Northgate Wholesale really make money?", null);
    expect(await runVideo(auto(s), { until: "export" })).toMatchObject({ stopped: "until", stage: "export" });
    expect(s.state().approvals.B).toMatchObject({ mode: "auto" });

    // The same story again: nobody reads it, so the check that it repeats an earlier script has to hold it.
    const again = VideoStore.create(own, "How does Northgate Wholesale make its money?", null);
    expect(await runVideo(auto(again), { until: "export" })).toMatchObject({ stopped: "waiting", stage: "review" });
    expect(again.read("factcheck.json", FactcheckSchema).issues).toMatchObject([{ type: "similar_to_past_script", severity: "block" }]);
    expect(again.state().approvals.B).toBeUndefined();
  }, 30_000);

  it("refuses approval while blocking issues remain, unless overridden", () => {
    const s = VideoStore.create(dataRoot, "blocked example", null);
    s.writeJson("script.json", { paragraphs: [{ id: "p1", beat: 0, text: "Text.", claims: [], visualOnly: false }], cutMemo: [], wordCount: 1, revision: 0 });
    s.writeJson("factcheck.json", {
      rounds: 2,
      passed: false,
      issues: [{ paragraph: "p1", source: "code", type: "untraced_number", detail: "45%", severity: "block" }],
      checks: [],
      similarity: { maxOverlap: 0, against: null },
    });
    s.writeText("script.md", scriptToMarkdown(s.read("script.json", ScriptSchema), "T"));
    s.updateState((st) => {
      st.stages.review = { status: "waiting", inputHash: "x", finishedAt: new Date().toISOString() };
    });
    expect(approveScript({ store: s }).kind).toBe("refused");
    expect(approveScript({ store: s }, { override: "45% is from my own count" })).toMatchObject({ kind: "approved" });
  });
});

describe("script.md round trip", () => {
  it("keeps text, claims and flags, and renumbers new paragraphs", () => {
    const script = {
      paragraphs: [
        { id: "p1", beat: 0, text: "First.", claims: ["c1", "c2"], visualOnly: false },
        { id: "p2", beat: 1, text: "As you can see.", claims: [], visualOnly: true },
      ],
      cutMemo: [],
      wordCount: 4,
      revision: 0,
    };
    const md = scriptToMarkdown(script, "Title") + "\n<!-- new | beat 2 | claims: c3 -->\nAdded by hand.\n";
    const back = markdownToParagraphs(md);
    expect(back).toEqual([
      ...script.paragraphs,
      { id: "p3", beat: 2, text: "Added by hand.", claims: ["c3"], visualOnly: false },
    ]);
  });
});
