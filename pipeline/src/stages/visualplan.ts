// Stage 6: visual plan. The model proposes shots that point at dossier data by id; code anchors
// them to the narration, checks every reference, and measures the mix rules.
import { untracedNumbers } from "../checks/numbers";
import { checkMix, estimateWordStarts, findAnchor, scriptWords, timeShots } from "../checks/visual";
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
const STYLE: Record<string, string> = {
  paper_desk:
    "Paper desk: every story happens on one warm off-white tabletop, with matte low-poly paper models, ink-drawn charts and real filings lying on the desk with the quoted line highlighted. One signal-orange accent per frame, on the number or line that proves the point.",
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
    const input = [
      {
        type: "text" as const,
        text:
          `Computed insight: ${outline.computedInsight.question} = ${outline.computedInsight.result} ${outline.computedInsight.resultUnit} ` +
          `(inputs: ${outline.computedInsight.inputs.map((i) => `${i.name} from ${i.claim ?? i.series}`).join(", ")}). Chart idea: ${outline.computedInsight.chartIdea}`,
      },
      { type: "text" as const, text: `Script:\n${script.paragraphs.map((p) => `[${p.id}] (claims ${p.claims.join(", ") || "none"}) ${p.text}`).join("\n\n")}` },
      { type: "text" as const, text: "Write the shot list." },
    ];

    let draft = await ctx.llm.json({ role: "visual_planner", label: "visualplan", system: prompt.text, input, output: { name: "visual_plan", schema: VisualPlanLlm } });
    let result = buildPlan(ctx, draft.shots, script, dossier, outline);
    if (result.errors.length || result.mix.problems.length) {
      log.info(`visualplan: ${result.errors.length + result.mix.problems.length} problems, asking for one revision`);
      draft = await ctx.llm.json({
        role: "visual_planner",
        label: "visualplan (fix)",
        system: prompt.text,
        input: [
          ...input,
          {
            type: "text",
            text: `Your shot list:\n${JSON.stringify(draft)}\n\nFix these problems and return the whole shot list:\n${[...result.errors, ...result.mix.problems].map((p) => `- ${p}`).join("\n")}`,
          },
        ],
        output: { name: "visual_plan", schema: VisualPlanLlm },
      });
      result = buildPlan(ctx, draft.shots, script, dossier, outline);
    }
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
): { shots: Shot[]; errors: string[]; mix: ReturnType<typeof checkMix> } {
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
        if (!d.photoQuery?.trim()) return bad("needs a photoQuery");
        break;
    }
    const cited = d.claims.map((c) => claims.get(c)!);
    const extra = [outline.computedInsight.result, Math.round(outline.computedInsight.result)];
    if (d.note && d.note.trim().split(/\s+/).length > 9) return bad(`note "${d.note}" is longer than 9 words`);
    for (const text of [d.heading ?? "", d.note ?? "", ...d.labels]) {
      const missing = untracedNumbers(text, cited, extra);
      if (missing.length) return bad(`on-screen text "${text}" has numbers not in its claims: ${missing.join(", ")}`);
    }
    usedStarts.add(start);
    shots.push({ ...d, id: "", startWord: start, assets: [] });
  });

  shots.sort((a, b) => a.startWord - b.startWord);
  shots.forEach((s, i) => (s.id = `v${i + 1}`));
  const est = estimateWordStarts(words, ctx.config.visuals.wordsPerMinute, ctx.config.voice.paragraphGapMs);
  const mix = checkMix(timeShots(shots, est.starts, est.totalMs), ctx.config.visuals);
  if (shots.length === 0) errors.push("no valid shots");
  return { shots, errors, mix };
}
