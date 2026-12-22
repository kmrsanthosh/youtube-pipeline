// Stage 6: visual plan. The model proposes shots that point at dossier data by id; code anchors
// them to the narration, checks every reference, and measures the mix rules.
import { untracedNumbers } from "../checks/numbers";
import { locate } from "../data/gazetteer";
import { checkMix, estimateWordStarts, findAnchor, scriptWords, timeShots, tokenize } from "../checks/visual";
import { chapterCards } from "../direct";
import { log } from "../core/log";
import { loadPrompt } from "../core/prompts";
import type { Stage, StageContext } from "../core/runner";
import {
  DossierSchema,
  OutlineSchema,
  ScriptSchema,
  VisualPlanLlm,
  type Dossier,
  type Outline,
  type Script,
  type Shot,
  type VisualPlan,
} from "../schemas";
import { APPROVAL_FILES } from "./review";

const MAX_3D = 3;
const ROUNDS = 2;
const STYLE: Record<string, string> = {
  paper_desk:
    "Paper desk: every story happens on one worn desk in late sun, with sheets of paper, index cards, taped-down charts drawn in ink, printed maps, archival prints, and real filings with the quoted line highlighted. A camera moves over it. One signal-orange accent per frame, on the number or line that proves the point.",
  drafting_table:
    "Drafting table: every scene is a technical drawing, with chalk-white line art on a blueprint grid, dimension lines for the numbers, and filings pinned to the board. One amber accent per frame.",
};

type DraftShot = (typeof VisualPlanLlm)["_output"]["shots"][number];

export const visualPlanStage: Stage = {
  name: "visualplan",
  inputs: () => ["dossier.json", "outline.json", ...APPROVAL_FILES],
  outputs: ["visualplan.json"],
  prompts: ["visualplan"],
  configKeys: ["visuals"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.B ?? null),
  run: async (ctx) => {
    if (!ctx.store.state().approvals.B) throw new Error("the visual plan needs an approved script (checkpoint B)");
    const script = ctx.store.read("script.json", ScriptSchema);
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const v = ctx.config.visuals;
    const notes = ctx.notesFor("visualplan");

    const prompt = loadPrompt(ctx.root, "visualplan", {
      style: STYLE[ctx.bible.visual_style] ?? ctx.bible.visual_style,
      minShot: v.shotSeconds[0],
      maxShot: v.shotSeconds[1],
      types: v.enabledTypes.join(", "),
      max3d: MAX_3D,
      minEvidence: Math.round(v.minEvidenceShare * 100),
      maxSame: v.maxSameTypeSeconds,
      series: dossier.dataSeries.length
        ? dossier.dataSeries.map((s) => `${s.id} | ${s.title} (${s.unit}) | ${s.points.map((p) => `${p.x}: ${p.y}`).join(", ")}`).join("\n")
        : "(none)",
      timeline: dossier.timeline.map((t, i) => `${i}: ${t.date} ${t.event}`).join("\n") || "(none)",
      claims: dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.value ?? ""}${c.unit ? " " + c.unit : ""} | ${c.text}`).join("\n"),
      notes: notes.length ? `Editor's notes:\n${notes.map((n) => `- ${n}`).join("\n")}` : "",
    });
    const cards = chapterCards(outline.chapters, script.paragraphs);
    const input = [
      {
        type: "text" as const,
        text:
          `Computed insight: ${outline.computedInsight.question} = ${outline.computedInsight.result} ${outline.computedInsight.resultUnit} ` +
          `(inputs: ${outline.computedInsight.inputs.map((i) => `${i.name} from ${i.claim ?? i.series}`).join(", ")}). Chart idea: ${outline.computedInsight.chartIdea}`,
      },
      { type: "text" as const, text: `Script:\n${script.paragraphs.map((p) => `[${p.id}] (claims ${p.claims.join(", ") || "none"}) ${p.text}`).join("\n\n")}` },
      ...(cards.length ? [{ type: "text" as const, text: `A chapter card is added automatically just before: ${cards.map((c) => `[${c.paragraph}] "${c.title}"`).join(", ")}. Start a new shot at the first words of each of those paragraphs.` }] : []),
      { type: "text" as const, text: "Write the shot list." },
    ];

    let draft = await ctx.llm.json({ role: "visual_planner", label: "visualplan", system: prompt.text, input, output: { name: "visual_plan", schema: VisualPlanLlm } });
    let result = buildPlan(ctx, draft.shots, script, dossier, outline);
    for (let round = 1; round <= ROUNDS && (result.errors.length || result.mix.problems.length || result.pacing.length); round++) {
      const problems = [...result.errors, ...result.mix.problems, ...result.pacing];
      log.info(`visualplan: ${problems.length} problems, asking for a revision (${round} of ${ROUNDS})`);
      const next = await ctx.llm.json({
        role: "visual_planner",
        label: `visualplan (fix ${round})`,
        system: prompt.text,
        input: [
          ...input,
          {
            type: "text",
            text: `Your shot list:\n${JSON.stringify(draft)}\n\nFix these problems and return the whole shot list, keeping what already works:\n${problems.map((p) => `- ${p}`).join("\n")}`,
          },
        ],
        output: { name: "visual_plan", schema: VisualPlanLlm },
      });
      const again = buildPlan(ctx, next.shots, script, dossier, outline);
      const score = (r: typeof result) => r.errors.length * 2 + r.mix.problems.length * 2 + r.pacing.length;
      // Keep whichever list is better: a revision can also make things worse.
      if (score(again) > score(result)) break;
      draft = next;
      result = again;
    }
    for (const p of result.pacing) log.warn(`visualplan: ${p}`);
    for (const e of result.errors) log.warn(`visualplan: dropped a shot: ${e}`);

    const plan: VisualPlan = {
      shots: result.shots,
      estimated: { evidenceShare: result.mix.evidenceShare, aiShare: result.mix.aiShare, problems: result.mix.problems },
    };
    ctx.store.writeJson("visualplan.json", plan);
    return {
      status: "done",
      message:
        `${plan.shots.length} shots, about ${(result.mix.evidenceShare * 100).toFixed(0)}% evidence visuals` +
        (result.mix.problems.length ? `; ${result.mix.problems.length} mix rule(s) still broken (shown at checkpoint C)` : ""),
    };
  },
};

/** Validates draft shots; invalid ones are dropped and reported. */
export function buildPlan(
  ctx: Pick<StageContext, "config">,
  drafts: DraftShot[],
  script: Script,
  dossier: Dossier,
  outline: Outline,
): { shots: Shot[]; errors: string[]; mix: ReturnType<typeof checkMix>; pacing: string[] } {
  const words = scriptWords(script.paragraphs);
  const claims = new Map(dossier.claims.map((c) => [c.id, c]));
  const series = new Set(dossier.dataSeries.map((s) => s.id));
  const enabled = new Set(ctx.config.visuals.enabledTypes);
  const errors: string[] = [];
  const shots: Shot[] = [];
  const usedStarts = new Set<number>();
  let n3d = 0;

  drafts.forEach((d, i) => {
    const label = `shot ${i + 1} (${d.type}, ${d.paragraph})`;
    const bad = (msg: string) => errors.push(`${label}: ${msg}`);
    if (!enabled.has(d.type)) return bad(`type ${d.type} is not enabled`);
    const start = findAnchor(words, d.paragraph, d.anchor);
    if (start < 0) return bad(`anchor "${d.anchor}" is not in paragraph ${d.paragraph}`);
    if (usedStarts.has(start)) return bad(`another shot already starts at "${d.anchor}"`);
    const unknownClaims = d.claims.filter((c) => !claims.has(c));
    if (unknownClaims.length) return bad(`unknown claims ${unknownClaims.join(", ")}`);
    const unknownSeries = d.series.filter((s) => !series.has(s));
    if (unknownSeries.length) return bad(`unknown data series ${unknownSeries.join(", ")}`);
    const valued = d.claims.filter((c) => claims.get(c)?.value !== null);

    switch (d.type) {
      case "chart":
      case "scene3d":
        if (d.series.length === 0 && valued.length < 2) return bad("needs a data series or at least two number claims");
        if (d.type === "scene3d" && ++n3d > MAX_3D) return bad(`more than ${MAX_3D} 3D scenes`);
        if (d.series.length === 0 && d.labels.length !== d.claims.length) return bad("needs one label per claim");
        break;
      case "document":
        if (d.claims.length !== 1) return bad("needs exactly one claim");
        break;
      case "quote":
        if (d.claims.length !== 1 || claims.get(d.claims[0]!)?.kind !== "quote") return bad('needs one claim of kind "quote"');
        break;
      case "number":
        if (valued.length !== 1 || d.claims.length !== 1) return bad("needs exactly one number claim");
        break;
      case "timeline": {
        const okItems = d.timelineItems.filter((x) => x >= 0 && x < dossier.timeline.length);
        if (okItems.length < 2) return bad("needs at least two valid timeline items");
        break;
      }
      case "photo":
      case "footage":
        if (!d.photoQuery?.trim()) return bad("needs a photoQuery");
        break;
      case "map": {
        if (!d.places.length || d.places.length > 6) return bad("needs 1 to 6 places");
        const lost = d.places.filter((p) => !locate(p.name, p.region, p.country));
        if (lost.length) return bad(`can't find ${lost.map((p) => [p.name, p.region, p.country].filter(Boolean).join(", ")).join("; ")} on the map (use a larger nearby city, a US state or a country)`);
        break;
      }
      case "flow": {
        if (d.nodes.length < 2 || d.nodes.length > 6) return bad("needs 2 to 6 nodes");
        if (!d.links.length) return bad("needs at least one link");
        if (d.links.some((l) => l.from === l.to || !d.nodes[l.from] || !d.nodes[l.to])) return bad("a link points at a node that isn't there");
        const wrong = d.nodes.filter((x) => x.claim && (claims.get(x.claim)?.value ?? null) === null);
        if (wrong.length) return bad(`node claims without a number: ${wrong.map((x) => x.claim).join(", ")}`);
        if (d.nodes.some((x) => x.label.split(/\s+/).length > 5)) return bad("node labels must be at most 4 words");
        break;
      }
      case "statement": {
        const said = (d.text ?? "").split(/\s+/).filter(Boolean);
        if (said.length < 3 || said.length > 15) return bad("text must be 3 to 14 words");
        const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}%$ ]/gu, "").replace(/\s+/g, " ").trim();
        const para = script.paragraphs.find((p) => p.id === d.paragraph)!.text;
        const from = words.find((w) => w.paragraph === d.paragraph)!.index;
        const rest = tokenize(para).slice(Math.max(0, start - from), start - from + said.length + 3).map((t) => t.text).join(" ");
        if (!plain(rest).includes(plain(d.text!))) return bad(`text "${d.text}" is not what is said, word for word, starting at the anchor`);
        break;
      }
      case "insight":
        if (outline.computedInsight.inputs.length < 2 || outline.computedInsight.inputs.length > 4) return bad("the computed insight doesn't have 2 to 4 inputs to show");
        if (shots.some((s) => s.type === "insight")) return bad("the computed insight is already worked out in another shot");
        break;
      case "share": {
        const c = d.claims.length ? claims.get(d.claims[0]!)! : null;
        if (d.claims.length > 1) return bad("needs one claim, or none for the computed insight");
        const pct = c ? shareOf(c.value, c.unit) : shareOf(outline.computedInsight.result, outline.computedInsight.resultUnit);
        if (pct === null) return bad("needs a value between 0 and 100 percent");
        if (!d.caption?.trim()) return bad("needs a caption saying what the share is of");
        break;
      }
    }
    const cited = [...d.claims, ...d.nodes.map((x) => x.claim).filter((c): c is string => c !== null)].map((c) => claims.get(c)!).filter(Boolean);
    const r = outline.computedInsight.result;
    const extra = [r, Math.round(r), ...(d.type === "share" ? [100] : [])];
    if (d.note && d.note.trim().split(/\s+/).length > 9) return bad(`note "${d.note}" is longer than 9 words`);
    if (d.caption && d.caption.trim().split(/\s+/).length > 14) return bad(`caption "${d.caption}" is longer than 14 words`);
    // A photo's caption may carry the picture's own date; it is checked against the photo later.
    const shown = [d.heading, d.note, d.type === "photo" || d.type === "footage" ? null : d.caption, ...d.labels, ...d.places.map((p) => p.label), ...d.nodes.map((x) => x.label), ...d.links.map((l) => l.label)];
    for (const text of shown.map((t) => t ?? "")) {
      const missing = untracedNumbers(text, cited, extra);
      if (missing.length) return bad(`on-screen text "${text}" has numbers not in its claims: ${missing.join(", ")}`);
    }
    usedStarts.add(start);
    shots.push({ ...d, id: "", startWord: start, assets: [] });
  });

  shots.sort((a, b) => a.startWord - b.startWord);
  shots.forEach((s, i) => (s.id = `v${i + 1}`));
  const est = estimateWordStarts(words, ctx.config.visuals.wordsPerMinute, ctx.config.voice.paragraphGapMs);
  const timed = timeShots(shots, est.starts, est.totalMs);
  const mix = checkMix(timed, ctx.config.visuals);
  if (shots.length === 0) errors.push("no valid shots");
  // Rhythm: a picture that outstays its sentence is the first thing that makes a video feel automatic.
  const maxShot = ctx.config.visuals.shotSeconds[1] + 2;
  const pacing = timed
    .filter((t) => (t.endMs - t.startMs) / 1000 > maxShot)
    .map((t) => `the ${t.shot.type} shot at "${t.shot.anchor}" (${t.shot.paragraph}) runs about ${((t.endMs - t.startMs) / 1000).toFixed(0)}s: add another shot at a later anchor so no shot lasts more than ${maxShot}s`);
  const opening = timed.filter((t) => t.startMs < 30_000).length;
  if (est.totalMs > 60_000 && opening < 6) pacing.push(`only ${opening} shots in the first 30 seconds: use at least 6, because that is where viewers decide to stay`);
  return { shots, errors, mix, pacing };
}

/** A percentage as 0..1, or null when the value isn't a share of something. */
export function shareOf(value: number | null, unit: string | null): number | null {
  if (value === null || !/percent|share|fraction|ratio|%|rate/i.test(unit ?? "")) return null;
  const v = Math.abs(value) <= 1.5 ? value : value / 100;
  return v >= 0 && v <= 1 ? v : null;
}
