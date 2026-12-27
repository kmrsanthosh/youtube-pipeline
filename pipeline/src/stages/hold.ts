// Keeping people watching (part of the editor stage). The script is scored as a viewer would, on the qualities
// that go with views; what sags is cut or rewritten; and a new version replaces the old one only when it wins a
// blind comparison. Then five other openings compete with the one there is.
import { paceIssues } from "../checks/pace";
import { wordCount } from "../checks/lint";
import { styleReport } from "../checks/style";
import { log } from "../core/log";
import { stopsTheRun } from "../core/llm-call";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import { CLEAR_WIN, bestOf, storyPanel } from "../core/story-panel";
import { HoldFixLlm, OpeningsLlm, ViewerCheckLlm, type Claim, type Paragraph, type ViewerCheckT } from "../schemas";

/**
 * Three films in four score below `aim`; for the loads, half carry less. Medians and quartiles of 126 films of 21
 * channels scored the same way. The first ten went with views within a channel; the loads didn't, but nobody
 * successful goes far above them.
 */
const PULL: Record<string, { aim: number; what: string }> = {
  openGrip: { aim: 7, what: "wanting to keep listening after 30 seconds" },
  openClear: { aim: 8.5, what: "a stranger follows the first 30 seconds" },
  openContradiction: { aim: 7, what: "two things at once that shouldn't both be true, in the first minute" },
  throughLine: { aim: 6.5, what: "one question pulls through the whole film" },
  obstacle: { aim: 6, what: "something definite stands in the way" },
  escalation: { aim: 5.5, what: "stakes or surprise grow" },
  tension: { aim: 5, what: "unease or suspense" },
  causal: { aim: 6, what: "each part follows by but or therefore" },
  handoffs: { aim: 5.5, what: "sections end by making the next one needed" },
  concrete: { aim: 7.5, what: "things, places and moments you can picture" },
};
const LOAD: Record<string, { most: number; what: string }> = {
  figures: { most: 6, what: "load of figures and dates" },
  hedging: { most: 3.5, what: "caveats slowing it down" },
  repeats: { most: 4.5, what: "saying again what is known" },
};
type Scores = ViewerCheckT["scores"];

/** What is short of the films people watch, worst first. */
export function shortfalls(s: Scores): string[] {
  const v = s as unknown as Record<string, number>;
  return [
    ...Object.entries(PULL).map(([k, p]) => ({ by: p.aim - v[k]!, line: `- ${p.what}: ${v[k]} of 10; the best quarter have ${p.aim} or more` })),
    ...Object.entries(LOAD).map(([k, p]) => ({ by: v[k]! - p.most, line: `- ${p.what}: ${v[k]} of 10; half of them stay under ${p.most}` })),
  ]
    .filter((x) => x.by > 0)
    .sort((a, b) => b.by - a.by)
    .map((x) => x.line);
}

const text = (ps: Paragraph[]) => ps.map((p) => p.text).join("\n\n");
const words = (ps: Paragraph[]) => wordCount(ps.map((p) => p.text).join(" "));

export interface HoldReport {
  checks: { scores: Scores; drags: ViewerCheckT["drags"] }[];
  rounds: { words: number; cut: string[]; changed: number; won: number | null; kept: boolean }[];
  openings: { approach: string; text: string; place: number | null }[];
  opening: string;
}

/** `sound` says whether a paragraph's facts can be traced; one that can't is never taken. */
export async function keepWatching(ctx: StageContext, start: Paragraph[], o: { title: string; system: string; claims: Claim[]; sound: (p: Paragraph) => boolean }): Promise<{ paragraphs: Paragraph[]; report: HoldReport }> {
  const { minWords, maxWords, holdRounds } = ctx.config.script;
  const claims = `Verified claims you may cite:\n${o.claims.map((c) => `${c.id}: ${c.text}`).join("\n")}`;
  const report: HoldReport = { checks: [], rounds: [], openings: [], opening: "kept" };
  const known = new Set(o.claims.map((c) => c.id));
  const clean = (p: Paragraph): Paragraph => ({ ...p, text: p.text.replace(/\s+/g, " ").trim(), claims: p.claims.filter((c) => known.has(c)) });
  let now = start;

  for (let round = 1; round <= holdRounds; round++) {
    const check = await ctx.llm.json({
      role: "editor",
      label: `editor.viewer r${round}`,
      system: loadPrompt(ctx.root, "viewer-check").text,
      input: [{ type: "text", text: `Title: ${o.title}\n\n${now.map((p) => `[${p.id}] ${p.text}`).join("\n\n")}` }],
      output: { name: "viewer_check", schema: ViewerCheckLlm },
    });
    report.checks.push(check);
    const short = shortfalls(check.scores);
    const counts = paceIssues(now);
    if (!short.length && !check.drags.length && !counts.length) break;
    const fix = await ctx.llm.json({
      role: "editor",
      label: `editor.hold r${round}`,
      system: `${o.system}\n\n${loadPrompt(ctx.root, "hold-fix", {
        minWords,
        maxWords,
        words: words(now),
        scores: short.join("\n") || "- nothing falls short",
        drags: check.drags.map((d) => `- [${d.paragraphs.join(", ")}] ${d.why}. Cure: ${d.cure}`).join("\n") || "- nowhere",
        counts: counts.length ? styleReport(counts) : "- nothing out of the ordinary",
      }).text}`,
      input: [
        { type: "text", text: claims },
        { type: "text", text: `Title: ${o.title}\n\nThe script:\n\n${now.map((p) => `[${p.id}] beat ${p.beat}${p.hold ? " (hold: silence after it)" : ""}; cites ${p.claims.join(", ") || "nothing"}\n${p.text}`).join("\n\n")}` },
      ],
      output: { name: "hold_fix", schema: HoldFixLlm },
    });
    const next = applyFix(now, { cut: fix.cut, paragraphs: fix.paragraphs.map(clean) }, o.sound);
    const n = words(next);
    // A little under the minimum is fine: a film that never sags beats a full one.
    if (next.every((p, i) => p === now[i]) && next.length === now.length) break;
    const won = n >= minWords * 0.9 ? (await storyPanel(ctx.llm, ctx.root, "drafts", [text(next), text(now)], o.title))[0]! : null;
    const kept = won !== null && won >= CLEAR_WIN;
    report.rounds.push({ words: n, cut: fix.cut, changed: next.filter((p) => !now.includes(p)).length, won, kept });
    log.info(`editor: round ${round}, ${kept ? "the new version is kept" : "the old version stays"} (won ${won === null ? "nothing: too short or no answer" : `${Math.round(won * 100)}% of blind comparisons`})`);
    if (!kept) break;
    now = next;
  }

  const first = now.filter((p) => p.beat === now[0]!.beat);
  const after = now[first.length];
  if (!after) return { paragraphs: now, report };
  try {
    const out = await ctx.llm.json({
      role: "editor",
      label: "editor.openings",
      system: `${o.system}\n\n${loadPrompt(ctx.root, "openings").text}`,
      input: [
        { type: "text", text: claims },
        { type: "text", text: `Title: ${o.title}\n\nThe opening we have:\n${text(first)}\n\nThe paragraph that follows it:\n${after.text}\n\nThe rest, so that you know where it goes:\n${text(now.slice(first.length + 1))}` },
      ],
      output: { name: "openings", schema: OpeningsLlm },
    });
    const room = maxWords - words(now) + words(first);
    const usable = out.openings
      .map((x) => ({ approach: x.approach, paragraphs: x.paragraphs.map((p) => clean({ ...p, beat: first[0]!.beat, hold: false })).filter((p) => p.text) }))
      .filter((x) => x.paragraphs.length && x.paragraphs.every(o.sound) && words(x.paragraphs) <= Math.max(140, Math.min(room, words(first))));
    if (usable.length) {
      const all = [first, ...usable.map((x) => x.paragraphs)];
      const places = await storyPanel(ctx.llm, ctx.root, "openings", all.map((x) => `${text(x)}\n\n${after.text}`), o.title);
      report.openings = all.map((x, i) => ({ approach: i ? usable[i - 1]!.approach : "the one we had", text: text(x), place: places[i]! }));
      const best = bestOf(places);
      if (best > 0) {
        report.opening = usable[best - 1]!.approach;
        now = [...all[best]!.map((p, i) => ({ ...p, id: `o${i + 1}` })), ...now.slice(first.length)];
      }
    }
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    log.warn(`editor: no other openings (${(e as Error).message.slice(0, 120)})`);
  }
  return { paragraphs: now, report };
}

/** Cuts and rewrites, with the safety net: ids and beats are ours, untraceable facts are refused, and no beat is emptied. */
export function applyFix(from: Paragraph[], fix: { cut: string[]; paragraphs: Paragraph[] }, sound: (p: Paragraph) => boolean): Paragraph[] {
  const revised = new Map(fix.paragraphs.map((p) => [p.id, p]));
  const cut = new Set(fix.cut);
  for (const beat of new Set(from.map((p) => p.beat))) {
    const mine = from.filter((p) => p.beat === beat);
    if (mine.every((p) => cut.has(p.id))) cut.delete(mine[0]!.id);
  }
  return from
    .filter((p) => !cut.has(p.id))
    .map((p) => {
      const r = revised.get(p.id);
      if (!r?.text) return p;
      const next = { ...p, text: r.text, claims: r.claims, visualOnly: r.visualOnly, hold: r.hold === true };
      if (sound(next)) return next;
      log.warn(`editor: ${p.id} kept as it was (the rewrite has a number no cited claim supports)`);
      return p;
    });
}
