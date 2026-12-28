// Stage 3: angle and outline. The structure rotation rule and the computed insight's arithmetic
// are enforced in code; the model only proposes.
import { computeInsight } from "../checks/insight";
import { allowedStructures } from "../checks/lint";
import { demandFor, type SearchSuggest } from "../adapters/search-demand";
import { describeField, type SearchField } from "../adapters/search-gap";
import { stopsTheRun } from "../core/llm-call";
import { channelBrief, loadPrompt } from "../core/prompts";
import { bestOf, storyPanel } from "../core/story-panel";
import { inTheWorks } from "../core/history";
import type { Stage, StageContext } from "../core/runner";
import { inTurn } from "../core/turns";
import { DossierSchema, OutlineLlm, type Dossier, type Outline, type OutlineLlmT } from "../schemas";

export const makeOutlineStage = (suggest: SearchSuggest | null = null, field: SearchField | null = null): Stage => ({
  name: "outline",
  inputs: () => ["dossier.json"],
  outputs: ["outline.json"],
  prompts: ["outline", "story-panel"],
  configKeys: ["script"],
  // Channel history is read but deliberately not hashed: the rotation is fixed when the outline is
  // written, so approving another video never re-opens this one.
  // One film plans at a time, so that the next one sees what this one chose.
  run: (ctx) => inTurn("outline", "the story plan", async () => {
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const state = ctx.store.state();
    const history = [...ctx.history().filter((h) => h.id !== state.id), ...inTheWorks(ctx.dataRoot, state.id)];
    const allIds = ctx.bible.structures.map((s) => s.id);
    const allowed = allowedStructures(allIds, history.map((h) => h.structure), ctx.bible.rotation);
    const notes = ctx.notesFor("outline");
    const plans = ctx.bible.kind === "documentary" ? ctx.config.script.plans : 1;
    const demand = await demandFor(ctx.store, suggest, state.topic, field);

    const prompt = loadPrompt(ctx.root, "outline", {
      allowedStructures: allowed.join(", "),
      structureList: ctx.bible.structures
        .filter((s) => allowed.includes(s.id))
        .map((s) => `   - ${s.id}: ${s.description}`)
        .join("\n"),
      titleShapes: ctx.bible.title_shapes.join("; "),
      recentShapes: history.slice(-3).map((h) => h.titleShape).join("; ") || "(none yet)",
      minMinutes: Math.round(ctx.config.script.minWords / ctx.config.visuals.wordsPerMinute),
      maxMinutes: Math.round(ctx.config.script.maxWords / ctx.config.visuals.wordsPerMinute),
      topic: state.topic,
      searches: demand?.phrases.length ? demand.phrases.slice(0, 40).map((p) => `- ${p}`).join("\n") : "(not available)",
      firstPages: demand?.field?.length ? describeField(demand.field) : "(not available)",
      angle: state.angleHint ? `Angle to consider: ${state.angleHint}` : "",
      notes: notes.length ? `Editor's notes:\n${notes.map((n) => `- ${n}`).join("\n")}` : "",
    });

    // Whole plans from different ways in, side by side; which film people would stay with is judged blind.
    const plan = async (way: number): Promise<OutlineLlmT> => {
      const input = [
        { type: "text" as const, text: `Dossier:\n${dossierForPrompt(dossier)}` },
        { type: "text" as const, text: `Plan the documentary.${plans > 1 ? ` ${WAYS[way]}` : ""}` },
      ];
      let draft = await ctx.llm.json({
        role: "writer",
        label: way ? `outline (plan ${way + 1})` : "outline",
        system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
        input,
        output: { name: "outline", schema: OutlineLlm },
      });

      let problems = validateOutline(draft, dossier, allowed);
      if (problems.length) {
        draft = await ctx.llm.json({
          role: "writer",
          label: way ? `outline (plan ${way + 1}, fix)` : "outline (fix)",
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
      return draft;
    };
    const made = await Promise.allSettled(Array.from({ length: plans }, (_, i) => plan(i)));
    const usage = made.find((m) => m.status === "rejected" && stopsTheRun(m.reason));
    const good = made.flatMap((m) => (m.status === "fulfilled" ? [m.value] : []));
    if (usage || !good.length) throw ((usage ?? made[0]) as PromiseRejectedResult).reason;
    const places = good.length > 1 ? await storyPanel(ctx.llm, ctx.root, "plans", good.map(planSheet)) : [1];
    const draft = good[bestOf(places)]!;
    if (good.length > 1) ctx.store.writeJson("outline-plans.json", good.map((g, i) => ({ place: places[i], ...g })));

    const { result } = computeInsight(draft.computedInsight, dossier);
    const outline: Outline = { ...draft, computedInsight: { ...draft.computedInsight, result } };
    ctx.store.writeJson("outline.json", outline);
    ctx.store.writeText("outline.md", outlineMarkdown(outline));
    return {
      status: "done",
      message: `structure ${outline.structure}; insight = ${formatNumber(result)} ${outline.computedInsight.resultUnit}${good.length > 1 ? `; best of ${good.length} plans` : ""}`,
    };
  }),
});

export const outlineStage = makeOutlineStage();

/** Ways into the same facts, one for each plan. */
const WAYS = [
  "Choose whatever way in makes the strongest film.",
  "Look at it as a hunt: what was noticed first, what it seemed to be, what was wrong with that, and what it was. Order the beats by what the viewer finds out, not by date. If the facts don't carry that, take the nearest thing they do carry.",
  "Look at it from whoever paid for it or was fooled by it, customers and workers included, and climb from them to whoever decided. If the facts don't carry that, take the nearest thing they do carry.",
];

/** A plan as a viewer would live through it, without ids, sources or arithmetic. */
export function planSheet(o: OutlineLlmT): string {
  const angle = o.angles[o.chosenAngle];
  return [
    `Title: ${o.workingTitle}`,
    `Opens with: ${angle?.hook ?? ""}`,
    `The question: ${o.spine.question}`,
    `Who wants what, and what is in the way: ${o.spine.wants} ${o.spine.obstacle}`,
    `At stake: ${o.spine.stake}`,
    ...o.beats.map((b, i) => `${i + 1}. ${b.title} (${Math.round(b.approxSeconds)} s): ${b.purpose}${b.turn ? ` Turn: ${b.turn}` : ""}${b.opensNext ? ` Leaves open: ${b.opensNext}` : ""}`),
    `What it comes to: ${angle?.thesis ?? ""}`,
  ].join("\n");
}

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
    ...(o.spine.question ? [`**The question:** ${o.spine.question}`, `**Wants:** ${o.spine.wants}`, `**In the way:** ${o.spine.obstacle}`, `**At stake:** ${o.spine.stake}`] : []),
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
