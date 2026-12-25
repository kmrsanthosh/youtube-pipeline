// Stage 1: scout (weekly). Phase 1 version: model-driven with web search. Competitor tracking
// through the YouTube Data API joins in Phase 3, once the API keys exist.
import fs from "node:fs";
import path from "node:path";
import type { Bible, Config } from "../core/config";
import type { Llm } from "../core/llm-call";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { HistoryRow } from "../core/runner";
import { SlateLlm, type Slate } from "../schemas";

type Scores = Slate["topics"][number]["scores"];

/**
 * What a video earns is views times what each view is worth, so the two are multiplied, not added:
 * a huge audience no advertiser wants, or a rich subject nobody clicks, can't score well on one
 * strength alone. Whether we can make it well and safely comes in the same way. The weights are
 * judgement, not measurement; tune them from the channel's own analytics once there are some.
 */
const PARTS: { power: number; of: Partial<Record<keyof Scores, number>> }[] = [
  // Will people come, and stay? In 408 videos from 14 explainer channels, everyday subjects and things in
  // trouble each drew about half as much again as the same channel's other videos (research_notes/
  // "YouTube discovery"/explainer_channels_study_2026-12.md). Weighted modestly: the study looked for hits.
  { power: 0.5, of: { demand: 0.3, storyPull: 0.27, everyday: 0.15, trouble: 0.1, competition: 0.1, durability: 0.08 } },
  { power: 0.3, of: { tier1Appeal: 0.35, advertiserValue: 0.3, adSafety: 0.2, sponsorFit: 0.15 } }, // what is a view worth?
  { power: 0.2, of: { primarySources: 0.45, legalSafety: 0.4, productionEase: 0.15 } }, // can we make it well, and safely?
];

export function expectedValue(scores: Scores): number {
  const s = (k: keyof Scores) => Math.max(0, Math.min(10, scores[k])) / 10;
  let total = 1;
  for (const p of PARTS) total *= Object.entries(p.of).reduce((n, [k, w]) => n + w * s(k as keyof Scores), 0) ** p.power;
  // A subject YouTube limits ads on, or one that invites a lawsuit, isn't rescued by anything else.
  const gate = Math.min(1, s("adSafety") / 0.4, s("legalSafety") / 0.4);
  return Math.round(total * gate * 100) / 10;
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
      ...(t.title ? [`**Title:** ${t.title}`, "", `**Thumbnail:** ${t.thumbnail}`, ""] : []),
      t.pitch,
      "",
      `*Lane:* ${t.lane.replace(/_/g, " ")} · *${t.evergreen ? "Evergreen" : "News-pegged"}*`,
      "",
      `**Scores:** viewers ${t.scores.demand}, story ${t.scores.storyPull}, everyday ${t.scores.everyday}, trouble ${t.scores.trouble}, room ${t.scores.competition} · US/UK/CA/AU ${t.scores.tier1Appeal}, advertisers ${t.scores.advertiserValue}, ad safety ${t.scores.adSafety}, sponsors ${t.scores.sponsorFit}`,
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
