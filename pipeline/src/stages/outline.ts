// Stage 3: angle and outline. The structure rotation rule and the computed insight's arithmetic
// are enforced in code; the model only proposes.
import { computeInsight } from "../checks/insight";
import { allowedStructures } from "../checks/lint";
import { demandFor, type SearchSuggest } from "../adapters/search-demand";
import { describeField, type SearchField } from "../adapters/search-gap";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext } from "../core/runner";
import { DossierSchema, OutlineLlm, type Dossier, type Outline, type OutlineLlmT } from "../schemas";

export const makeOutlineStage = (suggest: SearchSuggest | null = null, field: SearchField | null = null): Stage => ({
  name: "outline",
  inputs: () => ["dossier.json"],
  outputs: ["outline.json"],
  prompts: ["outline"],
  configKeys: ["script"],
  // Channel history is read but deliberately not hashed: the rotation is fixed when the outline is
  // written, so approving another video never re-opens this one.
  run: async (ctx) => {
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const state = ctx.store.state();
    const history = ctx.history().filter((h) => h.id !== state.id);
    const allIds = ctx.bible.structures.map((s) => s.id);
    const allowed = allowedStructures(allIds, history.map((h) => h.structure), ctx.bible.rotation);
    const notes = ctx.notesFor("outline");
    const demand = await demandFor(ctx.store, suggest, state.topic, field);

    const prompt = loadPrompt(ctx.root, "outline", {
      allowedStructures: allowed.join(", "),
      structureList: ctx.bible.structures
        .filter((s) => allowed.includes(s.id))
        .map((s) => `   - ${s.id}: ${s.description}`)
        .join("\n"),
      titleShapes: ctx.bible.title_shapes.join("; "),
      recentShapes: history.slice(-3).map((h) => h.titleShape).join("; ") || "(none yet)",
      minMinutes: Math.round(ctx.config.script.minWords / 155),
      maxMinutes: Math.round(ctx.config.script.maxWords / 155),
      topic: state.topic,
      searches: demand?.phrases.length ? demand.phrases.slice(0, 40).map((p) => `- ${p}`).join("\n") : "(not available)",
      firstPages: demand?.field?.length ? describeField(demand.field) : "(not available)",
      angle: state.angleHint ? `Angle to consider: ${state.angleHint}` : "",
      notes: notes.length ? `Editor's notes:\n${notes.map((n) => `- ${n}`).join("\n")}` : "",
    });

    const input = [
      { type: "text" as const, text: `Dossier:\n${dossierForPrompt(dossier)}` },
      { type: "text" as const, text: "Plan the documentary." },
    ];
    let draft = await ctx.llm.json({
      role: "writer",
      label: "outline",
      system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
      input,
      output: { name: "outline", schema: OutlineLlm },
    });

    let problems = validateOutline(draft, dossier, allowed);
    if (problems.length) {
      draft = await ctx.llm.json({
        role: "writer",
        label: "outline (fix)",
        system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
        input: [
          ...input,
          { type: "text", text: `Your outline:\n${JSON.stringify(draft)}\n\nFix these problems and return the whole outline:\n${problems.map((p) => `- ${p}`).join("\n")}` },
        ],
        output: { name: "outline", schema: OutlineLlm },
      });
      problems = validateOutline(draft, dossier, allowed);
      if (problems.length) throw new Error(`Outline still invalid after one fix: ${problems.join("; ")}`);
    }

    const { result } = computeInsight(draft.computedInsight, dossier);
    const outline: Outline = { ...draft, computedInsight: { ...draft.computedInsight, result } };
    ctx.store.writeJson("outline.json", outline);
    ctx.store.writeText("outline.md", outlineMarkdown(outline));
    return {
      status: "done",
      message: `structure ${outline.structure}; insight = ${formatNumber(result)} ${outline.computedInsight.resultUnit}`,
    };
  },
});

export const outlineStage = makeOutlineStage();

/** Checks the model's outline against the dossier and the rotation rule. Returns problems. */
export function validateOutline(o: OutlineLlmT, d: Dossier, allowedStructureIds: string[]): string[] {
  const problems: string[] = [];
  const claimIds = new Set(d.claims.map((c) => c.id));
  if (!allowedStructureIds.includes(o.structure)) {
    problems.push(`structure "${o.structure}" is not allowed this time; choose one of ${allowedStructureIds.join(", ")}`);
  }
  if (o.chosenAngle < 0 || o.chosenAngle >= o.angles.length) problems.push(`chosenAngle ${o.chosenAngle} is out of range`);
  if (o.beats.length < 3) problems.push("an outline needs at least three beats");
  for (const [i, b] of o.beats.entries()) {
    const bad = b.claims.filter((c) => !claimIds.has(c));
    if (bad.length) problems.push(`beat ${i} cites unknown claims ${bad.join(", ")}`);
  }

  const ci = o.computedInsight;
  if (ci.inputs.length === 0) problems.push("the computed insight has no inputs");
  for (const inp of ci.inputs) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(inp.name)) problems.push(`input name "${inp.name}" must be letters, digits and underscores`);
    if (inp.claim) {
      const c = d.claims.find((x) => x.id === inp.claim);
      if (!c) problems.push(`input ${inp.name} cites unknown claim ${inp.claim}`);
      else if (c.value === null || !sameNumber(c.value, inp.value)) {
        problems.push(`input ${inp.name} = ${inp.value} doesn't match claim ${c.id} (value ${c.value ?? "none"})`);
      }
    } else if (inp.series) {
      const [sid, x] = inp.series.split("@");
      const s = d.dataSeries.find((ds) => ds.id === sid);
      const pt = s?.points.find((p) => p.x === x);
      if (!pt) problems.push(`input ${inp.name} cites unknown data point ${inp.series}`);
      else if (!sameNumber(pt.y, inp.value)) problems.push(`input ${inp.name} = ${inp.value} doesn't match ${inp.series} (${pt.y})`);
    } else {
      problems.push(`input ${inp.name} must cite a claim or a data-series point`);
    }
  }
  if (!problems.some((p) => p.includes("input"))) problems.push(...computeInsight(ci, d).problems);
  return problems;
}

function sameNumber(a: number, b: number): boolean {
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= scale * 0.001;
}

export function formatNumber(n: number): string {
  return Math.abs(n) >= 100 ? n.toFixed(0) : Math.abs(n) >= 1 ? n.toFixed(2) : n.toPrecision(3);
}

export function dossierForPrompt(d: Dossier): string {
  return [
    d.summary,
    "",
    "Timeline:",
    ...d.timeline.map((t) => `- ${t.date}: ${t.event} [${t.claims.join(", ")}]`),
    "",
    "Surprising:",
    ...d.surprising.map((s) => `- ${s.fact} [${s.claims.join(", ")}]`),
    "",
    "Disputed:",
    ...d.disputed.map((s) => `- ${s.point} [${s.claims.join(", ")}]`),
    "",
    "Open questions (don't answer these in the script):",
    ...d.openQuestions.map((q) => `- ${q}`),
    "",
    "Verified claims (id | source | kind | value | text):",
    ...d.claims.map((c) => `${c.id} | ${c.source} | ${c.kind} | ${c.value ?? ""}${c.unit ? " " + c.unit : ""} | ${c.text}`),
    "",
    "Data series:",
    ...(d.dataSeries.length ? d.dataSeries.map((s) => `${s.id} | ${s.title} (${s.unit}) | ${s.points.map((p) => `${p.x}: ${p.y}`).join(", ")}`) : ["(none)"]),
  ].join("\n");
}

function outlineMarkdown(o: Outline): string {
  const angle = o.angles[o.chosenAngle];
  return [
    `# Outline: ${o.workingTitle}`,
    ``,
    `**Structure:** ${o.structure} · **Title shape:** ${o.titleShape}`,
    ``,
    ...(o.thumbnail ? [`**Thumbnail:** ${o.thumbnail}`, ``] : []),
    `**Thesis:** ${angle?.thesis ?? ""}`,
    `**Hook:** ${angle?.hook ?? ""}`,
    `**Strongest evidence against it:** ${angle?.against || "(none given)"}`,
    ``,
    `## Computed insight`,
    o.computedInsight.question,
    ``,
    ...o.computedInsight.inputs.map((i) => `- ${i.name} = ${i.value} (${i.claim ?? i.series})`),
    ``,
    `\`${o.computedInsight.expression}\` = **${formatNumber(o.computedInsight.result)} ${o.computedInsight.resultUnit}** (computed in code)`,
    ``,
    `What it doesn't show: ${o.computedInsight.limits}`,
    `Chart: ${o.computedInsight.chartIdea}`,
    ``,
    `## Beats`,
    ...o.beats.map((b, i) => `${i}. **${b.title}** (~${b.approxSeconds}s): ${b.purpose} [${b.claims.join(", ")}]`),
    ``,
    `## Other angles considered`,
    ...o.angles.filter((_, i) => i !== o.chosenAngle).map((a) => `- ${a.thesis}`),
  ].join("\n") + "\n";
}
