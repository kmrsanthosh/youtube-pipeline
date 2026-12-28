// Which AI makes a film: Claude or OpenAI's GPT. It is chosen when the film is started and kept until
// the film is done, so that several can be made at the same time, each on its own AI, and changing the
// default never turns a film halfway. The AI is the only difference: prompts, effort, checks, voice,
// 3D and rendering are the same code and the same settings for both.
import { CLAUDE_MODEL, priceFor, type Config } from "./config";
import { readCosts } from "./runner";
import type { VideoStore } from "./store";

export const AIS = { claude: { name: "Claude", provider: "claude-code" }, codex: { name: "OpenAI", provider: "codex" } } as const;
export type AiChoice = keyof typeof AIS;
export const isAiChoice = (s: unknown): s is AiChoice => typeof s === "string" && Object.hasOwn(AIS, s);

export interface Ai {
  provider: string;
  model: string;
}

/** The provider and model behind a choice. Claude through its API stays there if config.yaml says so. */
export function aiFor(config: Config, choice: AiChoice): Ai {
  if (choice === "codex") return { provider: AIS.codex.provider, model: config.llm.codex.model };
  return config.llm.default.provider === "codex" ? { provider: AIS.claude.provider, model: CLAUDE_MODEL } : { ...config.llm.default };
}

export const choiceOf = (ai: Ai): AiChoice => (ai.provider === "codex" ? "codex" : "claude");

/** The film's AI. One from before films had their own goes on with the one that has worked on it so far. */
export function aiOf(store: VideoStore, config: Config): Ai {
  const kept = store.state().ai;
  if (kept) return kept;
  const last = readCosts(store.path("costs.jsonl")).at(-1)?.model;
  if (!last) return { ...config.llm.default };
  return { ...aiFor(config, last.startsWith("claude") ? "claude" : "codex"), model: last };
}

/** The settings for one film: one AI does every job in it, with the effort config.yaml gives each job. */
export function withAi(config: Config, ai: Ai): Config {
  const roles = Object.fromEntries(Object.entries(config.llm.roles).map(([role, { provider: _p, model: _m, ...rest }]) => [role, rest])) as Config["llm"]["roles"];
  return { ...config, llm: { ...config.llm, default: { ...ai }, roles } };
}

/** The film's settings; its AI is written down, so that it keeps it. */
export function settingsFor(store: VideoStore, config: Config): Config {
  const ai = aiOf(store, config);
  if (!store.state().ai) store.updateState((s) => void (s.ai = ai));
  return withAi(config, ai);
}

/**
 * The most a film may use. `budgets.perVideoUsd` is meant for Claude's prices; on a subscription the sum only
 * measures work, so a dearer model gets the same amount of work, not the same sum. Paid by the call, a dollar is a dollar.
 */
export function videoLimit(config: Config, ai: Ai = config.llm.default): number {
  const most = config.budgets.perVideoUsd;
  if (ai.provider !== "codex" || process.env.CODEX_API_KEY) return most;
  const [its, usual] = [priceFor(config, ai.model), priceFor(config, CLAUDE_MODEL)];
  return its && usual ? most * Math.max(1, its.output / usual.output) : most;
}
