// The stage runner. A stage re-runs only when its inputs (artifact files, prompt versions, the
// config it reads, your notes) changed since it last finished, so every stage is safe to re-run
// and a run resumes where it stopped.
import fs from "node:fs";
import path from "node:path";
import type { DataConnector, Fetcher } from "../ports/fetcher";
import type { Bible, Config } from "./config";
import { AnswerBook } from "./answers";
import { isLimit, type CostRow, type CostSink, type Llm } from "./llm-call";
import { UsageLimitError } from "../ports/llm";
import { log } from "./log";
import { LiveRun } from "./progress";
import { sha256, type VideoStore } from "./store";
import { introduce } from "./turns";
import { pausedStep, type Limit } from "./usage-limit";

export interface HistoryRow {
  id: string;
  topic: string;
  structure: string;
  titleShape: string;
  title: string;
  approvedAt: string;
  scriptFile: string;
}

export interface StageContext {
  /** Code root: config.yaml, bible/, prompts/. */
  root: string;
  /** Data root: videos/ and data/ (the demo uses a separate one). */
  dataRoot: string;
  config: Config;
  bible: Bible;
  store: VideoStore;
  llm: Llm;
  fetcher: Fetcher;
  data: DataConnector | null;
  history: () => HistoryRow[];
  appendHistory: (row: HistoryRow) => void;
  notesFor: (stage: string) => string[];
}

export interface StageOutcome {
  /** "again": the stage found something, put it right, and the run goes back to `from` to rebuild what that changed. */
  status: "done" | "waiting" | "blocked" | "again";
  message?: string;
  from?: string;
}

export interface Stage {
  name: string;
  /** Artifact files (relative to the video folder) the stage reads. */
  inputs: (ctx: StageContext) => string[];
  /** Prompt names whose versions feed the input hash. */
  prompts: string[];
  /** Files the stage writes; a missing one makes the stage run again. */
  outputs: string[];
  /** Config sections the stage depends on. */
  configKeys?: (keyof Config)[];
  /** Extra state that should trigger a re-run when it changes (e.g. an approval). */
  extraHash?: (ctx: StageContext) => string;
  run: (ctx: StageContext) => Promise<StageOutcome>;
}

export class FileCostSink implements CostSink {
  constructor(private readonly file: string) {}
  record(row: CostRow): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.appendFileSync(this.file, JSON.stringify(row) + "\n", "utf8");
  }
  totalUsd(): number {
    return readCosts(this.file).reduce((n, r) => n + r.usd, 0);
  }
}

export function readCosts(file: string): CostRow[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as CostRow);
}

function promptVersions(root: string, names: string[]): string {
  return names
    .map((n) => {
      const file = path.join(root, "prompts", `${n}.md`);
      return `${n}:${fs.existsSync(file) ? sha256(fs.readFileSync(file)) : "missing"}`;
    })
    .join(",");
}

export function stageHash(ctx: StageContext, stage: Stage): string {
  const parts = [
    ctx.store.hashFiles(stage.inputs(ctx)),
    promptVersions(ctx.root, stage.prompts),
    JSON.stringify((stage.configKeys ?? []).map((k) => ctx.config[k])),
    JSON.stringify(ctx.notesFor(stage.name)),
    stage.extraHash?.(ctx) ?? "",
  ];
  return sha256(parts.join("|"));
}

export interface RunResult {
  stopped: "complete" | "waiting" | "blocked" | "failed" | "until";
  stage?: string;
  message?: string;
  /** Failed only because a usage limit ran out. */
  limit?: Limit;
}

const MAX_TURNS = 8;

export async function runStages(ctx: StageContext, stages: Stage[], opts: { until?: string } = {}): Promise<RunResult> {
  introduce(ctx.store.state().topic);
  const live = new LiveRun(ctx.store);
  try {
    return await runEach(ctx, stages, opts, live);
  } finally {
    live.close();
  }
}

async function runEach(ctx: StageContext, stages: Stage[], opts: { until?: string }, live: LiveRun): Promise<RunResult> {
  let turns = 0;
  // Carrying on: the pause is over, whatever happens next. You may have asked it to wait for you the next time too.
  const paused = pausedStep(ctx.store.state().stages);
  if (paused) ctx.store.updateState((s) => void delete s.stages[paused.stage]);
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i]!;
    const hash = stageHash(ctx, stage);
    const prev = ctx.store.state().stages[stage.name];
    const outputsPresent = stage.outputs.every((o) => ctx.store.has(o));
    if (prev?.status === "done" && prev.inputHash === hash && outputsPresent) {
      log.info(`✓ ${stage.name} (up to date)`);
    } else {
      log.info(`▶ ${stage.name}`);
      live.begin(stage.name);
      let outcome: StageOutcome;
      const answers = new AnswerBook(ctx.store, stage.name);
      ctx.llm.answers = answers;
      try {
        outcome = await stage.run(ctx);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (isLimit(e)) answers.keep();
        else answers.drop();
        const limit = e instanceof UsageLimitError ? { ...e.limit, auto: paused?.limit.auto ?? true, ...(opts.until ? { until: opts.until } : {}) } : undefined;
        live.finish(false);
        ctx.store.updateState((s) => {
          s.stages[stage.name] = { status: "failed", inputHash: hash, finishedAt: new Date().toISOString(), message, ...(limit ? { limit } : {}) };
        });
        if (limit) log.warn(`${stage.name} paused: ${message}`);
        else log.error(`${stage.name} failed: ${message}`);
        return { stopped: "failed", stage: stage.name, message, ...(limit ? { limit } : {}) };
      }
      answers.drop();
      if (outcome.status === "again") {
        const back = stages.findIndex((s) => s.name === outcome.from);
        live.finish(false);
        ctx.store.updateState((s) => {
          delete s.stages[stage.name];
        });
        // Each stage limits its own rounds; this only stops a loop that a mistake in the code would make endless.
        if (back < 0 || back >= i || ++turns > MAX_TURNS) {
          const message = `can't go back from ${stage.name} to ${outcome.from ?? "?"}${turns > MAX_TURNS ? ` more than ${MAX_TURNS} times in one run` : ""}`;
          log.error(message);
          return { stopped: "failed", stage: stage.name, message };
        }
        log.info(`↺ ${stage.name}: ${outcome.message ?? "back"} (from ${outcome.from})`);
        i = back - 1;
        continue;
      }
      const status = outcome.status;
      // Hash again after the run: a checkpoint stage may have recorded an approval.
      const after = stageHash(ctx, stage);
      ctx.store.updateState((s) => {
        s.stages[stage.name] = {
          status,
          inputHash: after,
          finishedAt: new Date().toISOString(),
          ...(outcome.message ? { message: outcome.message } : {}),
        };
      });
      live.finish(outcome.status === "done");
      if (outcome.status !== "done") {
        log.info(`■ ${stage.name}: ${outcome.status}${outcome.message ? ` — ${outcome.message}` : ""}`);
        return { stopped: outcome.status, stage: stage.name, message: outcome.message };
      }
      log.info(`✓ ${stage.name}${outcome.message ? ` — ${outcome.message}` : ""}`);
    }
    if (opts.until === stage.name) return { stopped: "until", stage: stage.name };
  }
  return { stopped: "complete" };
}
