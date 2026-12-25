// The model's answers within one step, kept only when a usage or spending limit cuts the step off, so
// that carrying on repeats the call that was cut off and not the ones before it. A step that ends in any
// other way forgets them: a fact check, a rewrite or a "try again" always asks the model afresh.
import fs from "node:fs";
import type { LlmRequest, LlmResult } from "../ports/llm";
import { sha256, type VideoStore } from "./store";

const fileOf = (stage: string) => `answers/${stage}.json`;
interface Kept {
  key: string;
  label: string;
  result: LlmResult;
}

/** Everything that decides an answer: the same question to the same model with the same material. */
export const answerKey = (req: LlmRequest, route: { provider: string; model: string; effort: string }) =>
  sha256(JSON.stringify([req.label, req.role, route.provider, route.model, route.effort, req.system, req.input, req.tools ?? [], req.output?.name ?? null]));

export class AnswerBook {
  private readonly given: Kept[];
  /** Each kept answer is used once, so a step that asks the same thing twice gets two answers. */
  private readonly unused: Kept[];
  private state: "open" | "kept" | "dropped" = "open";

  constructor(
    private readonly store: VideoStore,
    private readonly stage: string,
  ) {
    let before: Kept[] = [];
    try {
      before = store.readJson<Kept[]>(fileOf(stage));
    } catch {
      // none kept, or unreadable: ask again
    }
    this.given = [...before];
    this.unused = [...before];
  }

  take(key: string): LlmResult | null {
    const i = this.unused.findIndex((a) => a.key === key);
    return i < 0 ? null : this.unused.splice(i, 1)[0]!.result;
  }

  put(key: string, label: string, result: LlmResult): void {
    if (this.state === "dropped") return;
    this.given.push({ key, label, result });
    if (this.state === "kept") this.save(); // a call that was still running when the limit stopped another
  }

  keep(): void {
    this.state = "kept";
    if (this.given.length) this.save();
  }

  drop(): void {
    this.state = "dropped";
    forgetAnswers(this.store, [this.stage]);
  }

  private save(): void {
    this.store.writeJson(fileOf(this.stage), this.given);
  }
}

export function forgetAnswers(store: VideoStore, stages: readonly string[]): void {
  for (const s of stages) fs.rmSync(store.path(fileOf(s)), { force: true });
}
