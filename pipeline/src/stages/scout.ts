// Stage 1: scout (weekly). Finds the stories most people would click and watch, in this order:
//   1. what people watch now: films that far outdid their own channel's usual views (adapters/topic-radar.ts);
//   2. candidates: the model reads that, searches the news, and works out about thirty stories, three titles each;
//   3. a blind panel: every title is ranked among real ones whose views are known, three times over;
//   4. the best are looked up on YouTube, so their audience is counted and not guessed;
//   5. code puts the numbers together, and the ten best make the slate.
// Why these weights: research_notes/"YouTube discovery"/topic_scout_study_2026-12.md.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { filmLine, SMALL_CHANNEL, type Radar, type RadarFilm, type SubjectField, type TopicRadar } from "../adapters/topic-radar";
import type { Bible, Config } from "../core/config";
import type { Llm } from "../core/llm-call";
import { log } from "../core/log";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { HistoryRow } from "../core/runner";
import { SlateLlm, type Slate } from "../schemas";

type Candidate = Slate["topics"][number];
/** What the model judged, and what was measured. A measure that couldn't be taken is null. */
export type TopicScores = Candidate["scores"] & { click: number | null; audience: number | null };
export type SlateTopic = Omit<Candidate, "scores"> & { title: string; scores: TopicScores; ev: number; beats: number | null; field: SubjectField | null };

/**
 * The goal is views, so what brings viewers decides nearly everything. In 614 titles from 60 channels, rated without
 * knowing how they did, the blind guess of who would click said most about views, and "something big or smug falls"
 * said most among single qualities. A subject that had just been a hit elsewhere was no better than others on small
 * channels, so its audience is proof that people watch, not a reason to copy. The rest makes sure that a film can be
 * made well, for viewers the channel is for. Measured on other people's films: tune it with this channel's own.
 */
const PARTS: { power: number; of: Partial<Record<keyof TopicScores, number>> }[] = [
  { power: 0.8, of: { click: 0.5, fall: 0.2, storyPull: 0.15, audience: 0.15 } }, // will people click, and stay?
  { power: 0.08, of: { tier1Appeal: 1 } },
  { power: 0.12, of: { primarySources: 0.5, legalSafety: 0.3, productionEase: 0.2 } }, // can it be made well?
];

export function expectedValue(scores: TopicScores): number {
  const s = (k: keyof TopicScores) => (scores[k] === null ? null : Math.max(0, Math.min(10, scores[k]!)) / 10);
  let total = 1;
  for (const p of PARTS) {
    // What couldn't be measured is left out, and the others count for more.
    const known = Object.entries(p.of).flatMap(([k, w]) => (s(k as keyof TopicScores) === null ? [] : [[s(k as keyof TopicScores)!, w] as const]));
    total *= (known.reduce((n, [v, w]) => n + v * w, 0) / known.reduce((n, [, w]) => n + w, 0)) ** p.power;
  }
  // YouTube shows a film on which it limits ads to fewer people, and one that invites a lawsuit may have to come down.
  const gate = Math.min(1, s("adSafety")! / 0.4, s("legalSafety")! / 0.4);
  return Math.round(total * gate * 100) / 10;
}

/** 0 to 10: how large an audience films on the subject found in two years, and whether small channels had a share in it. */
export function audienceOf(field: SubjectField): number {
  const top = field.films.slice(0, 3).map((f) => f.views);
  if (!top.length) return 2;
  const typical = top.reduce((n, v) => n + Math.log10(Math.max(1, v)), 0) / 3; // fewer than three films count as unwatched ones
  const size = Math.max(0, Math.min(1, (typical - 3) / 3));
  const small = Math.min(1, field.films.filter((f) => f.subs < SMALL_CHANNEL && f.views >= 100_000).length / 3);
  return Math.round((2 + 8 * (0.65 * size + 0.35 * small)) * 10) / 10;
}

const PANEL_ROUNDS = 3;
const PANEL_GROUP = 24;
const OrderLlm = z.object({ order: z.array(z.number().int()).describe("Every number once, the most clicked first") });

/**
 * Ranks titles by who would click, without saying which are ours. Each gets its average place, from 0 (last) to 1
 * (first), over several rounds in different company. Null where the model gave no usable answer.
 */
export async function panel(llm: Llm, system: string, titles: string[], seed = 7): Promise<(number | null)[]> {
  let state = seed;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const places = titles.map((): number[] => []);
  const groups: number[][] = [];
  for (let round = 0; round < PANEL_ROUNDS; round++) {
    const order = titles.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const n = Math.max(1, Math.round(order.length / PANEL_GROUP));
    // Dealt out like cards, so that no group is much smaller than the others.
    groups.push(...Array.from({ length: n }, (_, g) => order.filter((_, i) => i % n === g)).filter((g) => g.length > 1));
  }
  await Promise.all(
    groups.map(async (g, i) => {
      try {
        const { order } = await llm.json({ role: "scout", effort: "medium", label: `scout.panel ${i + 1}`, system, input: [{ type: "text", text: g.map((t, k) => `${k + 1}. ${titles[t]}`).join("\n") }], output: { name: "title_order", schema: OrderLlm } });
        const valid = [...new Set(order)].filter((k) => k >= 1 && k <= g.length);
        if (valid.length < g.length * 0.9) return;
        valid.forEach((k, at) => places[g[k - 1]!]!.push(1 - at / (valid.length - 1)));
      } catch (e) {
        log.warn(`scout: a panel round was lost (${(e as Error).message.slice(0, 120)})`);
      }
    }),
  );
  return places.map((p) => (p.length ? p.reduce((a, b) => a + b, 0) / p.length : null));
}

/** The best title of each candidate, how the panel placed it, and how many real titles that beats (in per cent). */
export async function judgeTitles(llm: Llm, system: string, topics: { titles: string[] }[], real: string[]): Promise<{ title: string; click: number | null; beats: number | null }[]> {
  const ours = topics.flatMap((t, topic) => t.titles.map((title) => ({ topic, title })));
  const places = await panel(llm, system, [...ours.map((o) => o.title), ...real]);
  const field = places.slice(ours.length).filter((p): p is number => p !== null);
  return topics.map((t, topic) => {
    const mine = ours.flatMap((o, i) => (o.topic === topic && places[i] !== null ? [{ title: o.title, place: places[i]! }] : [])).sort((a, b) => b.place - a.place);
    const best = mine[0];
    if (!best) return { title: t.titles[0] ?? "", click: null, beats: null };
    return { title: best.title, click: Math.round(best.place * 100) / 10, beats: field.length >= 10 ? Math.round((100 * field.filter((p) => p < best.place).length) / field.length) : null };
  });
}

function describeRadar(radar: Radar | null): string {
  if (!radar?.breakouts.length) return "No view counts could be read this week. Don't invent any.";
  const list = (films: RadarFilm[]) => films.map((f) => `- ${filmLine(f)}`).join("\n");
  const small = radar.breakouts.filter((f) => f.subs < SMALL_CHANNEL);
  const large = radar.breakouts.filter((f) => f.subs >= SMALL_CHANNEL);
  return [
    `From small channels (the closest to this one):\n${list(small) || "- none"}`,
    `From large channels:\n${list(large) || "- none"}`,
    ...(radar.own.length ? [`This channel's own films so far, which count for more than anybody else's once there are ten or so:\n${list(radar.own)}`] : []),
  ].join("\n\n");
}

export async function runScout(opts: {
  root: string;
  config: Config;
  bible: Bible;
  llm: Llm;
  history: HistoryRow[];
  seeds: string[];
  radar?: TopicRadar | null;
  count?: number;
  now?: Date;
}): Promise<{ dir: string; slate: SlateTopic[] }> {
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const dir = path.join(opts.root, "scout", today);
  const radar = await watchNow(opts.radar ?? null, dir, now);
  const prompt = loadPrompt(opts.root, "scout", {
    today,
    count: opts.count ?? opts.config.scout.candidates,
    covered: opts.history.length ? opts.history.map((h) => `- ${h.topic}`).join("\n") : "(none yet)",
    seeds: opts.seeds.length ? `Ideas from the editor to consider:\n${opts.seeds.map((s) => `- ${s}`).join("\n")}` : "",
    watching: describeRadar(radar),
  });
  // Two calls: search and take notes, then write the slate as structured output. Web search
  // results carry citations, which can't be combined with an enforced JSON format in one request.
  const system = channelBrief(opts.bible) + "\n\n" + prompt.text;
  const notes = await opts.llm.text({
    role: "scout",
    label: "scout.search",
    system,
    input: [{ type: "text", text: "Research candidate topics and write notes for each, with URLs: what happened, who it happened to, the oddest documented detail, and which primary sources exist. Don't format them as JSON yet." }],
    tools: [{ kind: "web_search", maxUses: 40 }],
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
  const kept = out.topics.filter((t) => t.originality.newAngle.trim() && t.originality.unusedSources.length > 0).map((t) => ({ ...t, titles: t.titles.length ? t.titles : [t.question] }));
  const judged = await judgeTitles(opts.llm, loadPrompt(opts.root, "scout-panel").text, kept, (radar?.ordinary ?? []).map((f) => f.title));
  const score = (t: (typeof kept)[number], i: number, field: SubjectField | null): SlateTopic => {
    const scores = { ...t.scores, click: judged[i]!.click, audience: field ? audienceOf(field) : null };
    return { ...t, title: judged[i]!.title, beats: judged[i]!.beats, scores, field, ev: expectedValue(scores) };
  };
  // A story nobody has looked up may not have happened as remembered: those with a source go first.
  const byValue = (a: SlateTopic, b: SlateTopic) => Number(sourced(b)) - Number(sourced(a)) || b.ev - a.ev;
  // A lookup costs a hundredth of the day's allowance, so only stories that could make the slate get one.
  const first = kept.map((t, i) => ({ i, t: score(t, i, null) })).sort((a, b) => byValue(a.t, b.t)).slice(0, 16);
  const ranked: SlateTopic[] = [];
  for (const { i, t } of first) ranked.push(score(kept[i]!, i, await fieldOf(opts.radar ?? null, t, now)));
  const slate = ranked.sort(byValue).slice(0, 10);

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "slate.json"), JSON.stringify(slate, null, 2) + "\n");
  fs.writeFileSync(path.join(dir, "slate.md"), slateMarkdown(slate, today, radar));
  return { dir, slate };
}

/** Read once a day: a second scout on the same day uses the same numbers. */
async function watchNow(radar: TopicRadar | null, dir: string, now: Date): Promise<Radar | null> {
  const file = path.join(dir, "radar.json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")) as Radar;
  if (!radar) {
    log.warn("scout: no view counts: sign in to YouTube (youtube-auth) or set YOUTUBE_API_KEY");
    return null;
  }
  try {
    const seen = await radar.scan(now);
    log.info(`scout: ${seen.breakouts.length} films having a hit now, ${radar.units} YouTube lookups used`);
    if (seen.breakouts.length) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(seen, null, 2) + "\n");
    }
    return seen;
  } catch (e) {
    log.warn(`scout: no view counts (${(e as Error).message.slice(0, 160)})`);
    return null;
  }
}

async function fieldOf(radar: TopicRadar | null, t: Candidate, now: Date): Promise<SubjectField | null> {
  if (!radar || !t.search.trim() || !t.names.length) return null;
  try {
    return await radar.look(t.search, t.names, now);
  } catch (e) {
    log.info(`scout: "${t.search}" wasn't looked up (${(e as Error).message.slice(0, 100)})`);
    return null;
  }
}

/** Did the scout find a page that confirms the story? */
const sourced = (t: { evidence: string }) => /https?:\/\//.test(t.evidence);

function slateMarkdown(slate: SlateTopic[], date: string, radar: Radar | null): string {
  const n = (x: number | null) => (x === null ? "not measured" : String(x));
  const lines = [
    `# Topic slate, ${date}`,
    "",
    "Pick 1–2 with: `npm run pipe -- new --from-slate " + date + " --pick <number>`",
    "",
    "The score is an estimate of how well a topic can do here, best first. It is good at leaving out films few people would click and much less good at telling a hit in advance.",
    ...(radar?.breakouts.length ? [] : ["", "**No view counts could be read, so nothing here is measured against real films.**"]),
    "",
  ];
  slate.forEach((t, i) => {
    lines.push(
      `## ${i + 1}. ${t.title || t.question}  (score ${t.ev}${t.exploration ? ", exploration slot" : ""})`,
      "",
      `**Question:** ${t.question}`,
      "",
      `**Thumbnail:** ${t.thumbnail}`,
      "",
      t.pitch,
      "",
      `**Would people click?** ${t.beats === null ? "Not measured." : `The blind panel put this title above ${t.beats}% of real ones from channels like this.`}${t.titles.length > 1 ? ` Other titles: ${t.titles.filter((x) => x !== t.title).map((x) => `"${x}"`).join(", ")}` : ""}`,
      "",
      `**Do people watch this?** ${t.field === null ? "Not looked up." : t.field.films.length ? `${t.field.films.length} films on it in two years. The most watched:` : `No film on it in two years among the results for "${t.field.query}".`}`,
      ...(t.field?.films.slice(0, 3).map((f) => `- [${filmLine(f)}](https://www.youtube.com/watch?v=${f.id})`) ?? []),
      "",
      `**Scores:** clicks ${n(t.scores.click)}, a fall ${t.scores.fall}, story ${t.scores.storyPull}, audience ${n(t.scores.audience)} · US/UK/CA/AU ${t.scores.tier1Appeal}, sources ${t.scores.primarySources}, legal safety ${t.scores.legalSafety}, ad safety ${t.scores.adSafety}`,
      "",
      `*Lane:* ${t.lane.replace(/_/g, " ")} · *${t.evergreen ? "Evergreen" : "News-pegged"}*`,
      "",
      `**Evidence:** ${t.evidence}`,
      ...(sourced(t) ? [] : ["", "**No source was found yet:** this rests on the model's memory. The research stage has to confirm it first."]),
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
