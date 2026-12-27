// Which version would people stay with? Plans, drafts and openings are put to the model blind, in changing order.
// Asked about real films of one channel, it named the more watched one in 84 of 100 pairs from the first 45 seconds
// and in 92 from the script; from the title alone in 86, so much of that is the subject. Whether it is as good at
// telling versions of one film apart can't be tested from outside: it chooses, it doesn't promise.
import { z } from "zod";
import { blindRank } from "./blind-rank";
import type { Llm } from "./llm-call";
import { loadPrompt } from "./prompts";

const Order = z.object({ order: z.array(z.number().int()).describe("Every version's number once, the one people stay with longest first") });

/** Each version's average place, 0 (last) to 1 (first); null where no usable answer came. With two versions it is the share of rounds won. */
export function storyPanel(llm: Llm, root: string, what: "plans" | "drafts" | "openings", versions: string[], title = ""): Promise<(number | null)[]> {
  const system = loadPrompt(root, "story-panel", { what: { plans: "plans for a documentary", drafts: "narration scripts of a documentary", openings: "openings, the first 45 seconds or so of narration," }[what] }).text;
  return blindRank(
    versions.length,
    async (g, i) =>
      (
        await llm.json({
          role: "editor",
          effort: "low",
          label: `panel.${what} ${i}`,
          system,
          input: [...(title ? [{ type: "text" as const, text: `The film's title: ${title}` }] : []), ...g.map((v, k) => ({ type: "text" as const, text: `Version ${k + 1}:\n${versions[v]}` }))],
          output: { name: "story_order", schema: Order },
        })
      ).order,
    { rounds: 0, group: versions.length, orders: turns(versions.length), what: `panel.${what}` },
  );
}

/** At least six rounds, with every version in every place equally often: a judge who likes whatever comes first can't tip it. */
export function turns(n: number): number[][] {
  const rounds = n * Math.ceil(6 / n);
  return Array.from({ length: rounds }, (_, r) => Array.from({ length: n }, (_, i) => (r + i * (Math.floor(r / n) % 2 ? n - 1 : 1)) % n));
}

/** The index of the best placed version; the first one when nobody could say. */
export const bestOf = (places: (number | null)[]): number => places.reduce<number>((best, p, i) => ((p ?? -1) > (places[best] ?? -1) ? i : best), 0);

/** What a change needs to replace what is there: five rounds of six. By chance it would win four of six one time in three. */
export const CLEAR_WIN = 0.8;
