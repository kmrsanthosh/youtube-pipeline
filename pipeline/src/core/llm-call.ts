// Every model call goes through here: routing from config, budget guard, cost ledger, and our own
// schema validation with one repair attempt.
import type { z } from "zod";
import { UsageLimitError, type LlmClient, type LlmRequest, type LlmResult, type LlmUsage } from "../ports/llm";
import { answerKey, type AnswerBook } from "./answers";
import { priceFor, routeFor, type Config, type Effort } from "./config";
import { log } from "./log";

export interface CostRow {
  ts: string;
  label: string;
  role: string;
  model: string;
  /** Missing in rows written before December 23, 2026. */
  effort?: Effort;
  usage: LlmUsage;
  usd: number;
  servedByFallback: boolean;
}

export interface CostSink {
  record(row: CostRow): void;
  totalUsd(): number;
}

export class BudgetExceededError extends Error {}

/** The model couldn't be reached (signed out, offline, over its limits), as opposed to answering badly. */
export class ModelUnavailableError extends Error {}

/** Problems that must stop a stage, so that it resumes later, instead of being worked around in the film. */
export const stopsTheRun = (e: unknown) => e instanceof BudgetExceededError || e instanceof ModelUnavailableError || e instanceof UsageLimitError;

/** Limits: the answers so far were fine, so they are kept for when the step carries on. */
export const isLimit = (e: unknown) => e instanceof BudgetExceededError || e instanceof UsageLimitError;

export class SchemaError extends Error {
  constructor(
    readonly label: string,
    readonly issues: string,
  ) {
    super(`Output for "${label}" failed validation after a repair attempt:\n${issues}`);
  }
}

export function costOf(config: Config, model: string, u: LlmUsage): number {
  const p = priceFor(config, model);
  const search = (u.webSearches / 1000) * config.prices.webSearchPer1000;
  if (!p) return search;
  return (
    (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) /
      1_000_000 +
    search
  );
}

export class Llm {
  /** The running stage's answers (set by the runner). */
  answers: AnswerBook | null = null;

  constructor(
    private readonly client: LlmClient,
    private readonly config: Config,
    private readonly costs: CostSink,
    private readonly budgetUsd: number,
  ) {}

  get capabilities() {
    return this.client.capabilities;
  }

  get concurrency(): number {
    return this.client.concurrency ?? 3;
  }

  /** Free-form call (e.g. research with web search). */
  async text(req: Omit<LlmRequest, "output">): Promise<LlmResult> {
    return this.raw(req);
  }

  /** Structured call: the result is validated with zod; one repair call on failure. */
  async json<T>(req: Omit<LlmRequest<T>, "output"> & { output: { name: string; schema: z.ZodType<T> } }): Promise<T> {
    const first = await this.raw(req);
    const parsed = parseJson(first.text, req.output.schema);
    if (parsed.ok) return parsed.value;

    log.warn(`${req.label}: output failed validation, asking for one repair`);
    const repair = await this.raw({
      ...req,
      label: `${req.label} (repair)`,
      input: [
        ...req.input,
        {
          type: "text",
          text:
            `Your previous answer did not match the required JSON schema.\n\nPrevious answer:\n${first.text}\n\n` +
            `Problems:\n${parsed.issues}\n\nReturn the corrected JSON only.`,
        },
      ],
    });
    const second = parseJson(repair.text, req.output.schema);
    if (second.ok) return second.value;
    throw new SchemaError(req.label, second.issues);
  }

  private async raw(req: LlmRequest): Promise<LlmResult> {
    const route = routeFor(this.config, req.role);
    const effort = req.effort ?? route.effort;
    const book = this.answers;
    const key = book ? answerKey(req, { ...route, effort }) : "";
    const before = book?.take(key);
    if (before) {
      log.info(`✓ ${req.label}: answered before the pause, used again`);
      return before;
    }
    const spent = this.costs.totalUsd();
    if (spent >= this.budgetUsd) {
      throw new BudgetExceededError(
        `Budget reached: $${spent.toFixed(2)} spent of $${this.budgetUsd.toFixed(2)} before "${req.label}". ` +
          `Raise budgets in config.yaml to continue.`,
      );
    }
    const started = Date.now();
    log.info(`→ ${req.label} [${route.model}, effort ${effort}]`);
    const result = await this.client.run(req, { provider: route.provider, model: route.model, effort }).catch((e: unknown) => {
      if (e instanceof UsageLimitError) throw e;
      throw new ModelUnavailableError((e as Error)?.message ?? String(e), { cause: e });
    });
    book?.put(key, req.label, result);
    const usd = result.reportedUsd ?? costOf(this.config, result.model, result.usage);
    this.costs.record({
      ts: new Date().toISOString(),
      label: req.label,
      role: req.role,
      model: result.model,
      effort,
      usage: result.usage,
      usd,
      servedByFallback: result.servedByFallback,
    });
    log.info(
      `← ${req.label} ${((Date.now() - started) / 1000).toFixed(0)}s, ` +
        (route.provider === "claude-code" || (route.provider === "codex" && !process.env.CODEX_API_KEY) ? `≈$${usd.toFixed(3)} at API rates (covered by your plan)` : `$${usd.toFixed(3)}`) +
        (result.servedByFallback ? " (answered by the refusal fallback model)" : ""),
    );
    return result;
  }
}

export function parseJson<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; issues: string } {
  let data: unknown;
  try {
    data = JSON.parse(stripFence(text));
  } catch (e) {
    return { ok: false, issues: `Not valid JSON: ${(e as Error).message}` };
  }
  const r = schema.safeParse(data);
  if (r.success) return { ok: true, value: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => `- ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n"),
  };
}

function stripFence(text: string): string {
  const t = text.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t);
  return m?.[1] ?? t;
}
