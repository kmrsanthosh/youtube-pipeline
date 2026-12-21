// The golden set (plan: "Model swaps are tested first"). Approved past videos are re-run through
// script → editor → fact check with the current setup and with a candidate (other models, effort
// or prompts), in sandboxes that never touch the real videos. The candidate is adopted only if it
// does at least as well: no more unsupported claims, no more schema failures, at least an even
// record with a blind judge. Cost and time are reported beside it.
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { styleIssues } from "./checks/style";
import { ConfigSchema, type Bible, type Config } from "./core/config";
import { Llm } from "./core/llm-call";
import { log } from "./core/log";
import { FileCostSink, readCosts, runStages } from "./core/runner";
import { VideoStore } from "./core/store";
import { buildContext, type Adapters } from "./pipeline";
import { DossierSchema, FactcheckSchema, ScriptSchema } from "./schemas";
import { editorStage } from "./stages/editor";
import { factcheckStage } from "./stages/factcheck";
import { scriptStage } from "./stages/script";

const GOLDEN = ["data", "golden.json"];

export function goldenList(dataRoot: string): string[] {
  const f = path.join(dataRoot, ...GOLDEN);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as string[]) : [];
}

export function goldenAdd(dataRoot: string, id: string): string[] {
  const store = new VideoStore(dataRoot, id);
  if (!store.exists()) throw new Error(`no video "${id}"`);
  if (!store.state().approvals.B || !store.has("dossier.json") || !store.has("outline.json") || !store.has("script.json")) {
    throw new Error(`${id} needs an approved script (checkpoint B) to join the golden set`);
  }
  const list = [...new Set([...goldenList(dataRoot), id])];
  fs.mkdirSync(path.join(dataRoot, "data"), { recursive: true });
  fs.writeFileSync(path.join(dataRoot, ...GOLDEN), JSON.stringify(list, null, 2));
  return list;
}

function deepMerge<T>(base: T, over: unknown): T {
  if (over === null || typeof over !== "object" || Array.isArray(over)) return over as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) out[k] = k in out ? deepMerge(out[k], v) : v;
  return out as T;
}

/** A candidate: config overrides (YAML) and/or a folder of replacement prompt files. */
export function candidateSetup(root: string, base: Config, opts: { configFile?: string; promptsDir?: string; workDir: string }): { root: string; config: Config } {
  let config = base;
  if (opts.configFile) {
    const over = parseYaml(fs.readFileSync(opts.configFile, "utf8"));
    const parsed = ConfigSchema.safeParse(deepMerge(base, over));
    if (!parsed.success) throw new Error(`candidate config is invalid: ${parsed.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ")}`);
    config = parsed.data;
  }
  if (!opts.promptsDir) return { root, config };
  // A private copy of the code root with the candidate's prompts laid over the current ones.
  const croot = path.join(opts.workDir, "candidate-root");
  fs.rmSync(croot, { recursive: true, force: true });
  for (const d of ["prompts", "bible"]) fs.cpSync(path.join(root, d), path.join(croot, d), { recursive: true });
  fs.copyFileSync(path.join(root, "config.yaml"), path.join(croot, "config.yaml"));
  for (const f of fs.readdirSync(opts.promptsDir).filter((n) => n.endsWith(".md"))) fs.copyFileSync(path.join(opts.promptsDir, f), path.join(croot, "prompts", f));
  return { root: croot, config };
}

export interface ArmResult {
  id: string;
  ok: boolean;
  error: string | null;
  unsupported: number;
  uncited: number;
  blocking: number;
  styleFlags: number;
  repairs: number;
  words: number;
  usd: number;
  seconds: number;
  scriptFile: string | null;
}

async function runArm(arm: string, root: string, config: Config, bible: Bible, adapters: Adapters, id: string, dataRoot: string, workDir: string): Promise<ArmResult> {
  const src = new VideoStore(dataRoot, id);
  const sandboxRoot = path.join(workDir, arm);
  const box = new VideoStore(sandboxRoot, id);
  fs.rmSync(box.dir, { recursive: true, force: true });
  fs.mkdirSync(box.dir, { recursive: true });
  for (const f of ["dossier.json", "outline.json", "sources.json"]) if (src.has(f)) fs.copyFileSync(src.path(f), box.path(f));
  if (src.has("sources")) fs.cpSync(src.path("sources"), box.path("sources"), { recursive: true });
  const st = src.state();
  box.saveState({ ...st, stages: {}, notes: {}, approvals: {} });
  const ctx = buildContext(root, box, adapters, { config, bible });
  // Similarity to past scripts doesn't apply here: the golden video's own approved script would
  // count as a near-copy of a re-run of itself.
  ctx.history = () => [];
  ctx.llm = new Llm(adapters.llm, config, new FileCostSink(box.path("costs.jsonl")), Infinity);
  const started = Date.now();
  let error: string | null = null;
  const r = await runStages(ctx, [scriptStage, editorStage, factcheckStage]).catch((e: Error) => ({ stopped: "failed" as const, message: e.message }));
  if (r.stopped === "failed") error = r.message ?? "failed";
  const costs = readCosts(box.path("costs.jsonl"));
  const base = {
    id,
    usd: costs.reduce((n, c) => n + c.usd, 0),
    seconds: (Date.now() - started) / 1000,
    repairs: costs.filter((c) => /\((repair|fix)\)/.test(c.label)).length,
  };
  if (error || !box.has("factcheck.json")) {
    return { ...base, ok: false, error: error ?? "no fact check", unsupported: 0, uncited: 0, blocking: 0, styleFlags: 0, words: 0, scriptFile: null };
  }
  const fc = box.read("factcheck.json", FactcheckSchema);
  const script = box.read("script.json", ScriptSchema);
  return {
    ...base,
    ok: true,
    error: null,
    unsupported: fc.issues.filter((i) => i.type === "unsupported" || i.type === "contradicted").length,
    uncited: fc.issues.filter((i) => i.type === "uncited_fact").length,
    blocking: fc.issues.filter((i) => i.severity === "block").length,
    styleFlags: styleIssues(script.paragraphs, bible.ai_tells.phrases, bible.ai_tells.notXbutY).length,
    words: script.wordCount,
    scriptFile: box.path("script.json"),
  };
}

const JudgeLlm = z.object({
  a: z.object({ accuracy: z.number(), clarity: z.number(), voice: z.number(), hook: z.number(), pacing: z.number() }),
  b: z.object({ accuracy: z.number(), clarity: z.number(), voice: z.number(), hook: z.number(), pacing: z.number() }),
  preferred: z.enum(["A", "B", "tie"]),
  why: z.string(),
});

/** Blind pairwise judgement: the judge sees "Script A" and "Script B" in a random order. */
async function judge(llm: Llm, bible: Bible, dossierSummary: string, baseline: string, candidate: string, seed: number): Promise<"baseline" | "candidate" | "tie"> {
  const flip = seed % 2 === 1;
  const [a, b] = flip ? [candidate, baseline] : [baseline, candidate];
  const out = await llm.json({
    role: "analyst",
    label: "eval.judge",
    system:
      `You judge two narration scripts for the same documentary, written for this channel:\n${bible.positioning}\n\nVoice: ${bible.voice.narrator}\n\n` +
      "Score each from 1 to 10 on accuracy (says only what the research supports), clarity (a half-watching TV viewer can follow), voice (sounds like a person, not a machine), hook (the first lines make you stay) and pacing (no padding, a new beat every couple of minutes). Then say which you'd publish, or tie. You don't know who wrote either.",
    input: [
      { type: "text", text: `The research summary:\n${dossierSummary}` },
      { type: "text", text: `Script A:\n${a}` },
      { type: "text", text: `Script B:\n${b}` },
      { type: "text", text: "Judge them." },
    ],
    output: { name: "judgement", schema: JudgeLlm },
  });
  if (out.preferred === "tie") return "tie";
  const aWins = out.preferred === "A";
  return aWins !== flip ? "baseline" : "candidate";
}

export interface EvalReport {
  label: string;
  date: string;
  rows: { id: string; baseline: ArmResult; candidate: ArmResult; judge: string }[];
  verdict: { adopt: boolean; reasons: string[] };
  file: string;
}

export async function runEval(opts: {
  root: string;
  dataRoot: string;
  baseConfig: Config;
  bible: Bible;
  adapters: () => Adapters;
  label: string;
  candidateConfig?: string;
  candidatePrompts?: string;
  ids?: string[];
}): Promise<EvalReport> {
  const ids = opts.ids?.length ? opts.ids : goldenList(opts.dataRoot);
  if (!ids.length) throw new Error("the golden set is empty: add approved videos with `npm run pipe -- golden add <id>` (about ten is the target)");
  if (!opts.candidateConfig && !opts.candidatePrompts) throw new Error("give a candidate: --candidate <config overrides .yaml> and/or --prompts <folder of prompt files>");
  const date = new Date().toISOString().slice(0, 10);
  const workDir = path.resolve(opts.dataRoot, "evals", `${date}-${opts.label}`);
  fs.mkdirSync(workDir, { recursive: true });
  const cand = candidateSetup(opts.root, opts.baseConfig, { configFile: opts.candidateConfig, promptsDir: opts.candidatePrompts, workDir });
  const judgeLlm = new Llm(opts.adapters().llm, opts.baseConfig, new FileCostSink(path.join(workDir, "judge-costs.jsonl")), Infinity);
  const rows: EvalReport["rows"] = [];
  for (const [i, id] of ids.entries()) {
    log.info(`eval ${i + 1}/${ids.length}: ${id}`);
    const baseline = await runArm("baseline", opts.root, opts.baseConfig, opts.bible, opts.adapters(), id, opts.dataRoot, workDir);
    const candidate = await runArm("candidate", cand.root, cand.config, opts.bible, opts.adapters(), id, opts.dataRoot, workDir);
    let j = "n/a";
    if (baseline.ok && candidate.ok) {
      const text = (f: string) => ScriptSchema.parse(JSON.parse(fs.readFileSync(f, "utf8"))).paragraphs.map((p) => p.text).join("\n\n");
      const d = DossierSchema.parse(JSON.parse(fs.readFileSync(new VideoStore(opts.dataRoot, id).path("dossier.json"), "utf8")));
      j = await judge(judgeLlm, opts.bible, d.summary, text(baseline.scriptFile!), text(candidate.scriptFile!), i);
    }
    rows.push({ id, baseline, candidate, judge: j });
  }

  const sum = (k: keyof ArmResult, arm: "baseline" | "candidate") => rows.reduce((n, r) => n + Number(r[arm][k] ?? 0), 0);
  const reasons: string[] = [];
  const failsB = rows.filter((r) => !r.baseline.ok).length;
  const failsC = rows.filter((r) => !r.candidate.ok).length;
  if (failsC > failsB) reasons.push(`the candidate failed on ${failsC} video(s), the baseline on ${failsB}`);
  for (const [k, what] of [["unsupported", "unsupported or contradicted claims"], ["blocking", "blocking issues"], ["repairs", "schema repairs"]] as const) {
    if (sum(k, "candidate") > sum(k, "baseline")) reasons.push(`more ${what}: ${sum(k, "candidate")} against ${sum(k, "baseline")}`);
  }
  const judged = rows.filter((r) => r.judge !== "n/a");
  const wins = judged.filter((r) => r.judge === "candidate").length;
  const losses = judged.filter((r) => r.judge === "baseline").length;
  if (losses > wins) reasons.push(`the blind judge preferred the baseline ${losses} to ${wins}`);
  const adopt = reasons.length === 0;

  const file = path.join(workDir, "report.md");
  const pct = (a: number, b: number) => (b ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)}%` : "n/a");
  const md = [
    `# Golden-set evaluation: ${opts.label} (${date})`,
    "",
    `Candidate: ${[opts.candidateConfig && `config ${path.basename(opts.candidateConfig)}`, opts.candidatePrompts && `prompts from ${opts.candidatePrompts}`].filter(Boolean).join(" + ")}`,
    "",
    adopt ? "**Verdict: the candidate does at least as well. It can be adopted.**" : `**Verdict: keep the current setup.** ${reasons.join("; ")}.`,
    "",
    "| Video | Unsupported (B → C) | Uncited | Blocking | Style flags | Repairs | Words | Cost | Judge |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) =>
      r.baseline.ok && r.candidate.ok
        ? `| ${r.id} | ${r.baseline.unsupported} → ${r.candidate.unsupported} | ${r.baseline.uncited} → ${r.candidate.uncited} | ${r.baseline.blocking} → ${r.candidate.blocking} | ${r.baseline.styleFlags} → ${r.candidate.styleFlags} | ${r.baseline.repairs} → ${r.candidate.repairs} | ${r.baseline.words} → ${r.candidate.words} | $${r.baseline.usd.toFixed(2)} → $${r.candidate.usd.toFixed(2)} | ${r.judge} |`
        : `| ${r.id} | failed: ${r.baseline.error ?? r.candidate.error} | | | | | | | |`,
    ),
    "",
    `Totals: cost $${sum("usd", "baseline").toFixed(2)} → $${sum("usd", "candidate").toFixed(2)} (${pct(sum("usd", "candidate"), sum("usd", "baseline"))}); time ${Math.round(sum("seconds", "baseline"))}s → ${Math.round(sum("seconds", "candidate"))}s; judge: candidate ${wins}, baseline ${losses}, ties ${judged.length - wins - losses}.`,
    "",
    "Costs are API-rate estimates when running on a subscription. Sandboxes: baseline/ and candidate/ beside this report.",
    "",
  ].join("\n");
  fs.writeFileSync(file, md);
  fs.writeFileSync(path.join(workDir, "report.json"), JSON.stringify({ label: opts.label, date, rows, verdict: { adopt, reasons } }, null, 2));
  return { label: opts.label, date, rows, verdict: { adopt, reasons }, file };
}

