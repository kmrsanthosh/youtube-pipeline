// Stage 1: scout (weekly). Phase 1 version: model-driven with web search. Competitor tracking
// through the YouTube Data API joins in Phase 3, once the API keys exist.
import fs from "node:fs";
import path from "node:path";
import type { Bible, Config } from "../core/config";
import type { Llm } from "../core/llm-call";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { HistoryRow } from "../core/runner";
import { SlateLlm, type Slate } from "../schemas";

/** Expected-value weights; tune from analytics later (stage 15). */
const WEIGHTS: Record<keyof Slate["topics"][number]["scores"], number> = {
  demand: 0.22,
  competition: 0.1,
  tier1Appeal: 0.16,
  sponsorFit: 0.08,
  durability: 0.12,
  primarySources: 0.14,
  legalSafety: 0.12,
  productionEase: 0.06,
};

export function expectedValue(scores: Slate["topics"][number]["scores"]): number {
  let total = 0;
  for (const [k, w] of Object.entries(WEIGHTS)) total += w * Math.max(0, Math.min(10, scores[k as keyof typeof WEIGHTS]));
  return Math.round(total * 10) / 10;
}

export async function runScout(opts: {
  root: string;
  config: Config;
  bible: Bible;
  llm: Llm;
  history: HistoryRow[];
  seeds: string[];
  count?: number;
  now?: Date;
}): Promise<{ dir: string; slate: (Slate["topics"][number] & { ev: number })[] }> {
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const prompt = loadPrompt(opts.root, "scout", {
    today,
    count: opts.count ?? 12,
    covered: opts.history.length ? opts.history.map((h) => `- ${h.topic}`).join("\n") : "(none yet)",
    seeds: opts.seeds.length ? `Ideas from the editor to consider:\n${opts.seeds.map((s) => `- ${s}`).join("\n")}` : "",
  });
  // Two calls: search and take notes, then write the slate as structured output. Web search
  // results carry citations, which can't be combined with an enforced JSON format in one request.
  const system = channelBrief(opts.bible) + "\n\n" + prompt.text;
  const notes = await opts.llm.text({
    role: "scout",
    label: "scout.search",
    system,
    input: [{ type: "text", text: "Research candidate topics and write detailed notes for each, with URLs. Don't format them as JSON yet." }],
    tools: [{ kind: "web_search", maxUses: 15 }],
  });
  const out = await opts.llm.json({
    role: "scout",
    label: "scout.slate",
    system,
    input: [
      { type: "text", text: `Your research notes:\n${notes.text}` },
      { type: "text", text: "Build the slate from these notes." },
    ],
    output: { name: "slate", schema: SlateLlm },
  });

  // Topics with no new source and no new angle drop off the slate.
  const kept = out.topics.filter((t) => t.originality.newAngle.trim() && t.originality.unusedSources.length > 0);
  const ranked = kept.map((t) => ({ ...t, ev: expectedValue(t.scores) })).sort((a, b) => b.ev - a.ev).slice(0, 10);

  const dir = path.join(opts.root, "scout", today);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "slate.json"), JSON.stringify(ranked, null, 2) + "\n");
  fs.writeFileSync(path.join(dir, "slate.md"), slateMarkdown(ranked, today));
  return { dir, slate: ranked };
}

function slateMarkdown(slate: (Slate["topics"][number] & { ev: number })[], date: string): string {
  const lines = [`# Topic slate, ${date}`, "", "Pick 1–2 with: `npm run pipe -- new --from-slate " + date + " --pick <number>`", ""];
  slate.forEach((t, i) => {
    lines.push(
      `## ${i + 1}. ${t.question}  (score ${t.ev}${t.exploration ? ", exploration slot" : ""})`,
      "",
      t.pitch,
      "",
      `*Lane:* ${t.lane.replace(/_/g, " ")} · *${t.evergreen ? "Evergreen" : "News-pegged"}*`,
      "",
      `**Evidence:** ${t.evidence}`,
      "",
      `**Originality ledger**`,
      `- Existing videos: ${t.originality.existingVideos.map((v) => `${v.title}${v.url ? ` (${v.url})` : ""}: ${v.note}`).join("; ") || "none found"}`,
      `- Sources they didn't use: ${t.originality.unusedSources.join("; ")}`,
      `- New angle: ${t.originality.newAngle}`,
      "",
    );
  });
  return lines.join("\n");
}
