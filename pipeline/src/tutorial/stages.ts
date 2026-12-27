// The tutorial branch (plan: Tutorial pipeline). Docs research → spec (checkpoint S, because the
// next step acts in your accounts) → explore → codify → narration → the shared editor, fact check
// and checkpoint B → voice → record (paced to the narration) → vision verify → render.
import fs from "node:fs";
import path from "node:path";
import { wordCount } from "../checks/lint";
import { log } from "../core/log";
import { progress } from "../core/progress";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { z } from "zod";
import { DossierSchema, ScriptLlm, ScriptSchema, TimingsSchema, type Claim, type Dossier, type LedgerEntry, type Outline, type Script } from "../schemas";
import { makeResearchStage } from "../stages/research";
import { checkVerify, openBrowser, perform, profileDirFor, snapshot } from "./browser";
import { DEMO_URL } from "./demo-app";
import {
  ActionLlm,
  CodifiedSchema,
  DemoSpecLlm,
  LogEntrySchema,
  RecordingSchema,
  TutorialRequestSchema,
  type Codified,
  type DemoSpec,
  type LogEntry,
  type Recording,
} from "./schemas";

const request = (ctx: StageContext) => ctx.store.read("request.json", TutorialRequestSchema);
const today = () => new Date().toISOString().slice(0, 10);

// ---------- T2a: official docs research (the shared research stage, fenced to the docs) ----------

export function makeDocsStage(rules: { minSources: number; minPrimarySources: number; maxShareFromOneSource: number }): Stage {
  return makeResearchStage({
    name: "docs",
    discoverPrompt: "tutorial-docs",
    out: "docs-dossier.json",
    rules,
    extraVars: (ctx) => {
      const r = request(ctx);
      return { tool: r.tool, task: r.task, domains: r.docsDomains.join(", ") || "the vendor's own sites" };
    },
    allowedDomains: (ctx) => request(ctx).docsDomains,
  });
}

// ---------- T2b: demo spec and original test ----------

export const specStage: Stage = {
  name: "spec",
  inputs: () => ["request.json", "docs-dossier.json"],
  outputs: ["spec.json"],
  prompts: ["tutorial-spec"],
  run: async (ctx) => {
    const r = request(ctx);
    const docs = ctx.store.read("docs-dossier.json", DossierSchema);
    const p = loadPrompt(ctx.root, "tutorial-spec", {
      tool: r.tool,
      task: r.task,
      startHint: r.startUrl ? ` (use ${r.startUrl})` : "",
      claims: docs.claims.map((c) => `${c.id} | ${c.text}`).join("\n"),
    });
    const spec = await ctx.llm.json({
      role: "writer",
      label: "tutorial.spec",
      system: channelBrief(ctx.bible) + "\n\n" + p.text,
      input: [{ type: "text", text: "Write the demo spec." }],
      output: { name: "demo_spec", schema: DemoSpecLlm },
    });
    if (r.startUrl) spec.startUrl = r.startUrl;
    const host = new URL(spec.startUrl).hostname;
    if (!spec.allowedDomains.some((d) => host === d || host.endsWith(`.${d}`))) spec.allowedDomains.push(host);
    const ids = new Set(docs.claims.map((c) => c.id));
    for (const s of spec.steps) s.claims = s.claims.filter((c) => ids.has(c));
    if (!spec.verify.length) throw new Error("the spec has no verify check; code can't confirm the task worked");
    ctx.store.writeJson("spec.json", spec);
    ctx.store.writeText("spec.md", specMarkdown(r.tool, spec));
    return { status: "done", message: `${spec.steps.length} steps; original test: ${spec.originalTest.measure}` };
  },
};

function specMarkdown(tool: string, s: DemoSpec): string {
  return [
    `# Demo spec: ${tool}`,
    "",
    `**Goal:** ${s.goal}`,
    `**Version:** ${s.toolVersion} · **Start:** ${s.startUrl} · **Allowed domains:** ${s.allowedDomains.join(", ")}${s.risky ? " · **RISKY: creates or sends something real**" : ""}`,
    "",
    "## Prerequisites",
    ...s.prerequisites.map((x) => `- ${x}`),
    "",
    "## Steps",
    ...s.steps.map((x, i) => `${i + 1}. **${x.title}**: ${x.instruction} [${x.claims.join(", ")}]`),
    "",
    `**Expected result:** ${s.expectedResult}`,
    `**Verified by:** ${s.verify.map((v) => `${v.type} "${v.value}"`).join("; ")}`,
    "",
    "## Common mistakes",
    ...s.commonMistakes.map((x) => `- ${x}`),
    "",
    `**Original test:** ${s.originalTest.question} (measured as ${s.originalTest.measure})`,
    "",
  ].join("\n");
}

/** Checkpoint S: the next stage drives a browser in your accounts, so you approve the spec first. */
export const specReviewStage: Stage = {
  name: "specreview",
  inputs: () => ["spec.json"],
  outputs: [],
  prompts: [],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.S ?? null),
  run: async (ctx) => {
    const hash = ctx.store.hashFiles(["spec.json"]);
    const a = ctx.store.state().approvals.S;
    if (a && a.hash === hash) return { status: "done", message: `spec approved ${a.at.slice(0, 16)}` };
    const dir = path.relative(process.cwd(), ctx.store.dir) || ".";
    return {
      status: "waiting",
      message:
        `checkpoint S: read ${path.join(dir, "spec.md")} (edit spec.json if needed). The next step drives a browser in your ${request(ctx).tool} account. ` +
        `Sign in first with: npm run pipe -- browser-login "${request(ctx).tool}" <url>. Then: npm run pipe -- approve ${ctx.store.id} --tutorial${ctx.store.root.includes("demo") ? " --demo" : ""}`,
    };
  },
};

// ---------- T3: explore ----------

export const exploreStage: Stage = {
  name: "explore",
  inputs: () => ["spec.json"],
  outputs: ["explore/log.json"],
  prompts: ["tutorial-explore"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.S ?? null),
  run: async (ctx) => {
    if (!ctx.store.state().approvals.S) throw new Error("explore needs the spec approved (checkpoint S)");
    const spec = ctx.store.read("spec.json", DemoSpecLlm);
    const r = request(ctx);
    const t = ctx.config.tutorial;
    const prompt = loadPrompt(ctx.root, "tutorial-explore", {
      tool: r.tool,
      goal: spec.goal,
      steps: spec.steps.map((s, i) => `${i}. ${s.title}: ${s.instruction}`).join("\n"),
    });
    const { context, page } = await openBrowser({
      profileDir: profileDirFor(ctx.dataRoot, r.tool),
      headless: t.headless,
      allowedDomains: spec.allowedDomains,
      maskSelectors: t.maskSelectors,
      maskPatterns: t.maskPatterns,
    });
    const risky = spec.risky ? null : new RegExp(t.riskyPattern, "i");
    const entries: LogEntry[] = [];
    let outcome: "done" | "fail" | "limit" = "limit";
    let reason = "";
    try {
      await page.goto(spec.startUrl, { waitUntil: "domcontentloaded" });
      for (let i = 0; i < t.maxExploreActions; i++) {
        const snap = await snapshot(page);
        const history = entries
          .slice(-15)
          .map((e) => `${e.ok ? "ok " : "ERR"} ${e.action} ${e.target.role ?? ""} "${e.target.name ?? e.target.text ?? ""}" ${e.value ?? ""}${e.error ? ` → ${e.error}` : ""}`)
          .join("\n");
        const a = await ctx.llm.json({
          role: "explorer",
          label: `explore #${i + 1}`,
          system: prompt.text,
          input: [{ type: "text", text: `Actions so far:\n${history || "(none)"}\n\nURL: ${page.url()}\n\nPage snapshot:\n${snap}\n\nNext action?` }],
          output: { name: "action", schema: ActionLlm },
        });
        if (a.action === "done" || a.action === "fail") {
          outcome = a.action;
          reason = a.why;
          entries.push({ ...a, ok: a.action === "done", error: null, url: page.url(), at: new Date().toISOString() });
          break;
        }
        let error: string | null = null;
        try {
          await perform(page, a, { human: false, riskyPattern: risky, allowedDomains: spec.allowedDomains });
          await page.waitForTimeout(400);
        } catch (e) {
          error = (e as Error).message.split("\n")[0]!.slice(0, 300);
        }
        entries.push({ ...a, ok: !error, error, url: page.url(), at: new Date().toISOString() });
        log.info(`explore: ${error ? "✗" : "✓"} ${a.action} ${a.target.name ?? a.target.text ?? a.value ?? ""}${error ? ` (${error})` : ""}`);
      }
      fs.mkdirSync(ctx.store.path("explore"), { recursive: true });
      await page.screenshot({ path: ctx.store.path("explore/final.png") });
    } finally {
      await context.close();
    }
    ctx.store.writeJson("explore/log.json", { outcome, reason, entries });
    if (outcome !== "done") {
      return { status: "blocked", message: `the explorer ${outcome === "limit" ? "ran out of actions" : `gave up: ${reason}`}. Read explore/log.json; fix the spec or sign in, then rerun --from explore` };
    }
    const failed = entries.filter((e) => !e.ok && e.action !== "fail").length;
    return { status: "done", message: `${entries.length - 1} actions, ${failed} failed along the way` };
  },
};

// ---------- T4a: codify, the original test, and a reproducibility check ----------

export const codifyStage: Stage = {
  name: "codify",
  inputs: () => ["spec.json", "explore/log.json", "docs-dossier.json", "request.json"],
  outputs: ["codified.json", "dossier.json", "outline.json"],
  prompts: [],
  run: async (ctx) => {
    const spec = ctx.store.read("spec.json", DemoSpecLlm);
    const r = request(ctx);
    const { entries } = ctx.store.read("explore/log.json", z.object({ entries: z.array(LogEntrySchema) }));
    const good = entries.filter((e) => e.ok && e.action !== "done" && e.action !== "fail");
    const steps = spec.steps
      .map((s, i) => ({ title: s.title, actions: good.filter((e) => e.step === i).map((e) => ({ action: e.action as Codified["steps"][number]["actions"][number]["action"], target: e.target, value: e.value })) }))
      .filter((s) => s.actions.length > 0);
    const codified: Codified = { tool: r.tool, startUrl: spec.startUrl, allowedDomains: spec.allowedDomains, verify: spec.verify, steps };
    ctx.store.writeJson("codified.json", codified);
    ctx.store.writeText("codified.spec.ts", playwrightScript(codified));

    // Reproducibility: replay the codified path from the start, at full speed, and verify.
    const t = ctx.config.tutorial;
    const { context, page } = await openBrowser({ profileDir: profileDirFor(ctx.dataRoot, r.tool), headless: true, allowedDomains: spec.allowedDomains, maskSelectors: [], maskPatterns: [] });
    let verify: { type: string; value: string; ok: boolean }[] = [];
    let finalText = "";
    try {
      await page.goto(codified.startUrl, { waitUntil: "domcontentloaded" });
      for (const s of steps) for (const a of s.actions) await perform(page, a, { human: false, riskyPattern: spec.risky ? null : new RegExp(t.riskyPattern, "i"), allowedDomains: spec.allowedDomains });
      await page.waitForTimeout(500);
      verify = await checkVerify(page, spec.verify);
      finalText = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400);
    } finally {
      await context.close();
    }
    if (!verify.every((v) => v.ok)) {
      return { status: "blocked", message: `replaying the codified steps didn't reach the goal (${verify.filter((v) => !v.ok).map((v) => `${v.type} "${v.value}"`).join(", ")} failed)` };
    }

    // The original test: facts from the run log, written as a source so they pass the quote check.
    const docs = ctx.store.read("docs-dossier.json", DossierSchema);
    const actions = steps.reduce((n, s) => n + s.actions.length, 0);
    const failures = entries.filter((e) => !e.ok && e.error && e.action !== "fail");
    const lines = [
      `Tool: ${r.tool}. Task: ${r.task}. Tested on ${today()} (${spec.toolVersion}).`,
      `The working path took ${actions} actions across ${steps.length} steps.`,
      `The explorer tried ${entries.length - 1} actions in total, and ${failures.length} of them failed.`,
      ...failures.map((f) => `Failed action: ${f.action} ${f.target.role ?? "text"} "${f.target.name ?? f.target.text ?? ""}" (${(f.error ?? "").replace(/"/g, "'")}).`),
      `At the end of the run the page showed: ${verify.filter((v) => v.type === "text_visible").map((v) => v.value).join("; ") || finalText.slice(0, 160)}.`,
    ];
    const runFile = "sources/RUN.txt";
    ctx.store.writeText(runFile, lines.join("\n") + "\n");
    const n = docs.claims.length;
    const run = { id: "RUN", url: "run-log", title: `Recorded test run, ${today()}`, publisher: "This channel's own test", kind: "primary" as const, retrieved: today(), file: runFile, sha256: sha256(lines.join("\n")), chars: lines.join("\n").length };
    const runClaims: Claim[] = lines.slice(1).map((l, i) => {
      const num = /took (\d+) actions/.exec(l) ?? /, and (\d+) of them failed/.exec(l);
      return {
        id: `c${n + i + 1}`,
        text: l,
        kind: num ? "number" : "fact",
        value: num ? Number(num[1]) : null,
        unit: num ? (l.includes("failed") ? "failed actions" : "actions") : null,
        source: "RUN",
        quote: l,
        url: "run-log",
        retrieved: today(),
      };
    });
    const dossier: Dossier = { ...docs, sources: [...docs.sources, run], claims: [...docs.claims, ...runClaims] };
    ctx.store.writeJson("dossier.json", dossier);

    // The outline the shared stages read: one beat per section, the original test as the insight.
    const actionClaim = runClaims[0]!;
    const outline: Outline = {
      angles: [{ thesis: spec.goal, hook: spec.originalTest.question, whyItIsNew: "Recorded on a real account, with the run's own numbers", against: "" }],
      chosenAngle: 0,
      structure: "walkthrough",
      workingTitle: `How to ${r.task} in ${r.tool}`,
      thumbnail: "",
      titleShape: ctx.bible.title_shapes[0] ?? "",
      computedInsight: {
        question: "How many actions did the task really take?",
        inputs: [{ name: "actions", value: actions, claim: actionClaim.id, series: null }],
        expression: "actions",
        resultUnit: "actions",
        chartIdea: "Step list with the action count",
        limits: "",
        result: actions,
      },
      spine: { question: "", wants: "", obstacle: "", stake: "", answerAtBeat: 0 },
      beats: [
        { title: "What you'll build", purpose: "intro", turn: "", opensNext: "", claims: [], approxSeconds: 20 },
        ...steps.map((s) => ({ title: s.title, purpose: "step", turn: "", opensNext: "", claims: [], approxSeconds: 20 })),
        { title: "The result, and what the docs don't say", purpose: "outro", turn: "", opensNext: "", claims: runClaims.map((c) => c.id), approxSeconds: 25 },
      ],
      chapters: [
        { title: "What you'll build", beatIndex: 0 },
        ...steps.map((s, i) => ({ title: s.title, beatIndex: i + 1 })),
        { title: "Result and gotchas", beatIndex: steps.length + 1 },
      ],
    };
    ctx.store.writeJson("outline.json", outline);
    return { status: "done", message: `${steps.length} steps, ${actions} actions; replay verified; ${failures.length} failure(s) logged for the original test` };
  },
};

function playwrightScript(c: Codified): string {
  const lit = (s: string | null) => JSON.stringify(s ?? "");
  const loc = (t: { role: string | null; name: string | null; text: string | null }) =>
    t.role && t.name ? `page.getByRole(${lit(t.role)}, { name: ${lit(t.name)}, exact: true })` : `page.getByText(${lit(t.text)}, { exact: true })`;
  const body = c.steps.flatMap((s, i) => [
    `  // Step ${i + 1}: ${s.title}`,
    ...s.actions.map((a) =>
      a.action === "click" ? `  await ${loc(a.target)}.click();`
      : a.action === "fill" ? `  await ${loc(a.target)}.fill(${a.value?.includes("{{secret:") ? `process.env.${/\{\{secret:(\w+)\}\}/.exec(a.value)![1]}!` : lit(a.value)});`
      : a.action === "select" ? `  await ${loc(a.target)}.selectOption(${lit(a.value)});`
      : a.action === "press" ? `  await page.keyboard.press(${lit(a.value)});`
      : a.action === "navigate" ? `  await page.goto(${lit(a.value)});`
      : `  await page.waitForTimeout(1200);`,
    ),
  ]);
  return [
    `// Codified from the explorer's successful run. Replayed by the record stage and the drift detector.`,
    `import { test, expect } from "@playwright/test";`,
    ``,
    `test(${lit(`${c.tool}: tutorial path`)}, async ({ page }) => {`,
    `  await page.goto(${lit(c.startUrl)});`,
    ...body,
    ...c.verify.map((v) => (v.type === "url_contains" ? `  expect(page.url()).toContain(${lit(v.value)});` : `  await expect(page.getByText(${lit(v.value)}).first()).toBeVisible();`)),
    `});`,
    ``,
  ].join("\n");
}

// ---------- Narration ----------

export const tutorialScriptStage: Stage = {
  name: "script",
  inputs: () => ["dossier.json", "codified.json", "spec.json", "outline.json"],
  outputs: ["script.draft.json"],
  prompts: ["tutorial-script"],
  run: async (ctx) => {
    const r = request(ctx);
    const spec = ctx.store.read("spec.json", DemoSpecLlm);
    const codified = ctx.store.read("codified.json", CodifiedSchema);
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const n = codified.steps.length;
    const p = loadPrompt(ctx.root, "tutorial-script", {
      tool: r.tool,
      task: r.task,
      count: n + 2,
      version: spec.toolVersion,
      date: today(),
      stepLines: codified.steps
        .map((s, i) => `${i + 2}. beat ${i + 1}, step "${s.title}" (25–70 words). On screen: ${s.actions.map((a) => `${a.action} ${a.target.name ?? a.target.text ?? a.value ?? ""}${a.action === "fill" && a.value && !a.value.includes("{{secret") ? ` = "${a.value}"` : ""}`).join("; ")}.`)
        .join("\n"),
      outroLine: `${n + 2}. beat ${n + 1}, the result and the original test (50–90 words): what the screen shows now, how many actions it really took, and any failure or docs mismatch from the run, with one practical tip.`,
    });
    const out = await ctx.llm.json({
      role: "writer",
      label: "tutorial.script",
      system: channelBrief(ctx.bible) + "\n\n" + p.text,
      input: [{ type: "text", text: `Claims (id | source | text):\n${dossier.claims.map((c) => `${c.id} | ${c.source} | ${c.text}`).join("\n")}` }, { type: "text", text: "Write the narration." }],
      output: { name: "script", schema: ScriptLlm },
    });
    // One paragraph per section, in order: the recording is paced to these.
    const byBeat = new Map<number, (typeof out.paragraphs)[number]>();
    for (const para of out.paragraphs) if (!byBeat.has(para.beat)) byBeat.set(para.beat, para);
    const missing = Array.from({ length: n + 2 }, (_, i) => i).filter((b) => !byBeat.has(b));
    if (missing.length) throw new Error(`the narration is missing sections for beats ${missing.join(", ")}`);
    const paragraphs = Array.from({ length: n + 2 }, (_, b) => ({ ...byBeat.get(b)!, id: `p${b + 1}`, beat: b, visualOnly: false }));
    const script: Script = { paragraphs, cutMemo: out.cutMemo, wordCount: wordCount(paragraphs.map((x) => x.text).join(" ")), revision: 0 };
    ctx.store.writeJson("script.draft.json", script);
    return { status: "done", message: `${script.wordCount} words over ${n + 2} sections` };
  },
};

// ---------- T4b: record, paced to the narration ----------

export const recordStage: Stage = {
  name: "record",
  inputs: () => ["codified.json", "voice/timings.json", "script.json"],
  outputs: ["record/recording.json", "record/recording.webm", "assets/ledger.json"],
  prompts: [],
  configKeys: ["tutorial"],
  run: async (ctx) => {
    const spec = ctx.store.read("spec.json", DemoSpecLlm);
    const c = ctx.store.read("codified.json", CodifiedSchema);
    const timings = ctx.store.read("voice/timings.json", TimingsSchema);
    const t = ctx.config.tutorial;
    const dir = ctx.store.path("record");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const { context, page } = await openBrowser({
      profileDir: profileDirFor(ctx.dataRoot, c.tool),
      headless: true,
      allowedDomains: c.allowedDomains,
      maskSelectors: t.maskSelectors,
      maskPatterns: t.maskPatterns,
      recordDir: dir,
    });
    const t0 = Date.now();
    const now = () => Date.now() - t0;
    const steps: Recording["steps"] = [];
    const sectionStartMs: number[] = [];
    const clicks: Recording["clicks"] = [];
    let verify: Recording["verify"] = [];
    let offset = 0;
    try {
      await page.goto(c.startUrl, { waitUntil: "load" });
      await page.mouse.move(800, 450);
      await page.waitForTimeout(400);
      offset = now(); // narration time 0 in the recording
      sectionStartMs.push(offset);
      const risky = spec.risky ? null : new RegExp(t.riskyPattern, "i");
      for (const [i, s] of c.steps.entries()) {
        progress(i / c.steps.length);
        const para = timings.paragraphs[i + 1];
        if (!para) throw new Error(`no narration section for step ${i + 1}`);
        const dur = para.endMs - para.startMs;
        const lead = Math.min(1500, dur * 0.3);
        const gap = Math.min(2600, (dur - lead) / Math.max(1, s.actions.length));
        const startMs = now();
        let late = 0;
        for (const [j, a] of s.actions.entries()) {
          const due = offset + para.startMs + lead + j * gap;
          if (due > now()) await page.waitForTimeout(due - now());
          const at = now();
          if (j === 0) {
            late = Math.max(0, at - due);
            sectionStartMs.push(offset + para.startMs + late);
          }
          const pt = await perform(page, a, { human: true, riskyPattern: risky, allowedDomains: c.allowedDomains });
          if (pt) clicks.push({ atMs: at + 700, x: pt.x, y: pt.y, step: i }); // the click lands after the cursor travels
        }
        await page.waitForTimeout(600);
        const shot = `record/step-${i + 1}.png`;
        await page.screenshot({ path: ctx.store.path(shot) });
        steps.push({ index: i, title: s.title, startMs, endMs: now(), screenshot: shot });
      }
      const outro = timings.paragraphs[c.steps.length + 1];
      sectionStartMs.push(Math.max(now(), offset + (outro?.startMs ?? timings.durationMs)));
      const end = Math.max(now(), offset + timings.durationMs) + 1200;
      if (end > now()) await page.waitForTimeout(end - now());
      verify = await checkVerify(page, c.verify);
      await page.screenshot({ path: ctx.store.path("record/final.png") });
    } finally {
      await context.close();
    }
    const video = (await page.video()?.path()) ?? null;
    if (!video || !fs.existsSync(video)) throw new Error("Playwright didn't save a recording");
    fs.renameSync(video, ctx.store.path("record/recording.webm"));
    const rec: Recording = {
      file: "record/recording.webm",
      sectionStartMs,
      width: 1600,
      height: 900,
      durationMs: now(),
      recordedAt: new Date().toISOString(),
      steps,
      clicks,
      verify,
      finalText: "",
      offsetMs: offset,
    };
    ctx.store.writeJson("record/recording.json", rec);
    const ledger: LedgerEntry[] = [
      {
        id: "recording",
        kind: "own_work",
        file: "record/recording.webm",
        source: `Screen recording of ${c.tool}, made by the pipeline on your own account`,
        sourceUrl: null,
        author: null,
        license: "Own recording (the tool's interface belongs to its maker; shown to demonstrate it)",
        licenseUrl: null,
        attribution: null,
        allowsTvAndLicensing: false,
        aiGenerated: false,
        retrieved: today(),
        sha256: sha256(fs.readFileSync(ctx.store.path("record/recording.webm"))),
      },
    ];
    ctx.store.writeJson("assets/ledger.json", { entries: ledger });
    const late = sectionStartMs.slice(1, -1).filter((s, i) => s - (offset + timings.paragraphs[i + 1]!.startMs) > 2500).length;
    if (!verify.every((v) => v.ok)) return { status: "blocked", message: `the recorded run didn't verify: ${verify.filter((v) => !v.ok).map((v) => v.value).join(", ")}` };
    return { status: "done", message: `${(rec.durationMs / 1000).toFixed(0)}s recorded, ${clicks.length} clicks${late ? `, ${late} step(s) ran late (the render retimes them)` : ""}` };
  },
};

// ---------- T5: vision verify ----------

const VisionLlm = z.object({
  resultShown: z.boolean(),
  personalDataVisible: z.boolean().describe("True if an email address, name, key, card number or similar is readable (not blurred)"),
  notes: z.string(),
});

export const tutorialVerifyStage: Stage = {
  name: "verify",
  inputs: () => ["record/recording.json"],
  outputs: ["verify.json"],
  prompts: [],
  run: async (ctx) => {
    const spec = ctx.store.read("spec.json", DemoSpecLlm);
    const rec = ctx.store.read("record/recording.json", RecordingSchema);
    const shots = [...rec.steps.map((s) => s.screenshot), "record/final.png"];
    const results: (z.infer<typeof VisionLlm> & { file: string })[] = [];
    for (const f of shots) {
      const png = fs.readFileSync(ctx.store.path(f)).toString("base64");
      const v = await ctx.llm.json({
        role: "qa_vision",
        label: `verify ${path.basename(f)}`,
        system: "You check frames of a screen-recorded software tutorial before it is published. Be strict about personal data and literal about what is on screen.",
        input: [
          { type: "image", mediaType: "image/png", base64: png },
          { type: "text", text: f.endsWith("final.png") ? `Does this screen show the expected result: "${spec.expectedResult}"? Is any personal data readable?` : "Is any personal data readable on this screen? (resultShown: true if the screen looks like a normal step of the task)" },
        ],
        output: { name: "vision_check", schema: VisionLlm },
      });
      results.push({ ...v, file: f });
    }
    ctx.store.writeJson("verify.json", { code: rec.verify, vision: results });
    const leaks = results.filter((r) => r.personalDataVisible);
    const final = results.at(-1)!;
    if (leaks.length) return { status: "blocked", message: `personal data readable in ${leaks.map((l) => l.file).join(", ")}: add a mask (tutorial.maskSelectors or maskPatterns) and rerun --from record` };
    if (!final.resultShown) return { status: "blocked", message: `the final screen doesn't show the expected result: ${final.notes}` };
    return { status: "done", message: `code checks passed; ${results.length} frames checked by eye, no personal data` };
  },
};

export { DEMO_URL };
