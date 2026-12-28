// Stage 6: visual plan. The model proposes shots that point at dossier data by id; code anchors
// them to the narration, checks every reference, and measures the mix rules.
import { dateKey } from "../../render/shots/dates";
import { chartProblem } from "../checks/chart-data";
import { lookWords } from "../checks/look";
import { insightClaims } from "../checks/insight";
import { findNumbers, untracedNumbers } from "../checks/numbers";
import { formatValue } from "../checks/format";
import { sceneBudget, spreadProblems, stagedProblem } from "../checks/staged";
import { doodleProblem, siteProblem, tableProblem, tagsProblem } from "../checks/shots";
import { comparable, parseUnit, toBase } from "../checks/units";
import { locate } from "../data/gazetteer";
import { checkMix, estimateWordStarts, findAnchor, scriptWords, timeShots, tokenize } from "../checks/visual";
import { paceProblems } from "../cuts";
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
  MODELS,
  THINGS,
} from "../schemas";
import type { FootageSearch, ImageSearch } from "../ports/assets";
import { describeHoldings, scoutArchives } from "./archive";
import { APPROVAL_FILES } from "./review";

const MAX_3D = 3;
const MAX_ZOOMS = 2;
const ROUNDS = 2;
/** Too little evidence would block the finished film, so the plan gets more chances to put that right. */
const EVIDENCE_ROUNDS = 4;
const STYLE: Record<string, string> = {
  paper_white:
    "Cut paper: the whole film is made of paper on one table, under one lamp at the upper left. Explanations lie on warm cream stock with creases: ink type, cut cards, torn strips for amounts, maps cut from craft paper with the named places lifted out in colour, pencil and red pen on top. Everything that isn't an explanation, chapter breaks, small photographs, drawn 3D scenes, lies on dark coloured craft paper, one colour a chapter. Brick red carries the decisive figure or route, teal the other side of a comparison, ochre the turning point, yellow marker only exact source text. Keep the same entity ids and positions as measures change. Full-frame photographs and built scenes keep their natural light: they are the windows between the sheets. Hold scene lighting across connected shots. Show visible action before adding type.",
  dark_room:
    "Dark room: the whole film happens in one dark space, lit by one lamp, whose colour follows the narrative. Hold it across connected shots and return to it with the location. Built scenes, graded photographs and film stand in it like things in a room; charts, maps, figures and type are drawn in light; only real pages are paper, on a table in a pool of light. A camera moves through all of it. One orange accent per frame, on the number, line or part that proves the point. Picture first: when a line can be seen happening, show that and keep type off it.",
  paper_desk:
    "Paper desk: every story happens on one worn desk in late sun, with sheets of paper, index cards, taped-down charts drawn in ink, printed maps, archival prints, and real filings with the quoted line highlighted. A camera moves over it. One signal-orange accent per frame, on the number or line that proves the point.",
  drafting_table:
    "Drafting table: every scene is a technical drawing, with chalk-white line art on a blueprint grid, dimension lines for the numbers, and filings pinned to the board. One amber accent per frame.",
};

type DraftShot = (typeof VisualPlanLlm)["_output"]["shots"][number];

export const makeVisualPlanStage = (images: () => ImageSearch | null = () => null, footage: () => FootageSearch | null = () => null): Stage => ({
  name: "visualplan",
  inputs: () => ["dossier.json", "outline.json", ...APPROVAL_FILES],
  outputs: ["visualplan.json"],
  prompts: ["visualplan", "staged-scenes", "archive-scout"],
  configKeys: ["visuals"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.B ?? null),
  run: async (ctx) => {
    if (!ctx.store.state().approvals.B) throw new Error("the visual plan needs an approved script (checkpoint B)");
    const script = ctx.store.read("script.json", ScriptSchema);
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const v = ctx.config.visuals;
    const notes = ctx.notesFor("visualplan");
    const found = describeHoldings(await scoutArchives(ctx, script, images(), footage()));
    const pages = new Set(dossier.sources.filter((s) => s.kind === "primary" && ctx.store.has(s.file.replace(/\.txt$/, ".pdf"))).map((s) => s.id));

    const stages3d = v.enabledTypes.includes("staged") && ctx.config.blender.enabled && ctx.config.blender.maxScenes > 0;
    const budget = sceneBudget(ctx.config.blender.maxScenes, estimate(ctx.config, scriptWords(script.paragraphs)).totalMs / 1000);
    const prompt = loadPrompt(ctx.root, "visualplan", {
      style: STYLE[ctx.bible.visual_style] ?? ctx.bible.visual_style,
      minShot: v.shotSeconds[0],
      openSeconds: v.opening.seconds,
      openShots: Math.round(v.opening.seconds / v.opening.average),
      maxShot: v.shotSeconds[1],
      types: v.enabledTypes.filter((t) => t !== "staged" || stages3d).join(", "),
      staged: stages3d ? loadPrompt(ctx.root, "staged-scenes", { maxScenes: budget.most, aim: budget.aim, ...lookWords(ctx.config.blender.look) }).text : "",
      thumbnail: outline.thumbnail || "(none planned)",
      max3d: MAX_3D,
      things: THINGS.join(", "),
      minReal: Math.round(v.minRealShare * 100),
      minAnimated: Math.round(v.minAnimatedShare * 100),
      maxStill: Math.round(v.maxStillShare * 100),
      maxCutouts: v.maxCutouts,
      maxZooms: MAX_ZOOMS,
      minEvidence: Math.round(v.minEvidenceShare * 100),
      maxSame: v.maxSameTypeSeconds,
      series: dossier.dataSeries.length
        ? dossier.dataSeries.map((s) => `${s.id} | ${s.title} (${s.unit}) | ${s.points.map((p) => `${p.x}: ${p.y}`).join(", ")}`).join("\n")
        : "(none)",
      timeline: dossier.timeline.map((t, i) => (dateKey(t.date) === null ? "" : `${i}: ${t.date} ${t.event}`)).filter(Boolean).join("\n") || "(none)",
      claims: dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.value ?? ""}${c.unit ? " " + c.unit : ""} | ${c.text}${pages.has(c.source) ? " [original page available]" : ""}`).join("\n"),
      notes: notes.length ? `Editor's notes:\n${notes.map((n) => `- ${n}`).join("\n")}` : "",
    });
    const cards = chapterCards(outline.chapters, script.paragraphs);
    const input = [
      {
        type: "text" as const,
        text:
          `Computed insight: ${outline.computedInsight.question} = ${outline.computedInsight.result} ${outline.computedInsight.resultUnit} ` +
          `(inputs: ${outline.computedInsight.inputs.map((i) => `${i.name} from ${i.claim ?? i.series}`).join(", ")}). Chart idea: ${outline.computedInsight.chartIdea}. What it does not show: ${outline.computedInsight.limits || "(not stated)"}`,
      },
      { type: "text" as const, text: `Script:\n${script.paragraphs.map((p) => `[${p.id}] (claims ${p.claims.join(", ") || "none"}) ${p.text}${p.picture ? " [visual idea, never an anchor: " + p.picture + "]" : ""}${p.hold ? " (silence after)" : ""}`).join("\n\n")}` },
      ...(cards.length ? [{ type: "text" as const, text: `A chapter card is added automatically just before: ${cards.map((c) => `[${c.paragraph}] "${c.title}"`).join(", ")}. Start a new shot at the first words of each of those paragraphs.` }] : []),
      ...(found ? [{ type: "text" as const, text: `What the archives hold (search: titles found). Build the film around these: copy the search exactly into photoQuery, and use each search at most twice. A search that isn't listed may find nothing.\n${found}` }] : []),
      { type: "text" as const, text: "Write the shot list." },
    ];

    let draft = await ctx.llm.json({ role: "visual_planner", label: "visualplan", system: prompt.text, input, output: { name: "visual_plan", schema: VisualPlanLlm } });
    let result = buildPlan(ctx, draft.shots, script, dossier, outline);
    const thin = (r: typeof result) => r.mix.evidenceShare < v.minEvidenceShare + 0.03;
    for (let round = 1; round <= (thin(result) ? EVIDENCE_ROUNDS : ROUNDS) && (result.errors.length || result.mix.problems.length || result.pacing.length); round++) {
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
      if (score(again) > score(result)) {
        if (thin(result)) continue;
        break;
      }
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
        `${plan.shots.length} shots, about ${(result.mix.evidenceShare * 100).toFixed(0)}% evidence visuals, ${(result.mix.realShare * 100).toFixed(0)}% real pictures` +
        (result.mix.problems.length ? `; ${result.mix.problems.length} mix rule(s) still broken (shown at checkpoint C)` : ""),
    };
  },
});

export const visualPlanStage = makeVisualPlanStage();

/** When each word is spoken, before the voice exists. */
const estimate = (config: StageContext["config"], words: ReturnType<typeof scriptWords>) => estimateWordStarts(words, config.visuals.wordsPerMinute, config.voice.paragraphGapMs);

/** Validates draft shots; invalid ones are dropped and reported. */
export function buildPlan(
  ctx: Pick<StageContext, "config">,
  drafts: DraftShot[],
  script: Script,
  dossier: Dossier,
  outline: Outline,
): { shots: Shot[]; errors: string[]; mix: ReturnType<typeof checkMix>; pacing: string[] } {
  const words = scriptWords(script.paragraphs);
  const est = estimate(ctx.config, words);
  const stagedOn = ctx.config.visuals.enabledTypes.includes("staged") && ctx.config.blender.enabled;
  const budget = sceneBudget(ctx.config.blender.maxScenes, est.totalMs / 1000);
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
    if (d.type === "scene" && d.scene) d = { ...d, claims: d.scene.parts.map((p) => p.claim) };
    if (d.type === "table" && d.table) d = { ...d, claims: d.table.rows.flatMap((r) => r.claims) };
    if (d.type === "pricetag") d = { ...d, claims: d.tags.map((t) => t.claim) };
    const unknownClaims = d.claims.filter((c) => !claims.has(c));
    if (unknownClaims.length) return bad(`unknown claims ${unknownClaims.join(", ")}`);
    const unknownSeries = d.series.filter((s) => !series.has(s));
    if (unknownSeries.length) return bad(`unknown data series ${unknownSeries.join(", ")}`);
    const valued = d.claims.filter((c) => claims.get(c)?.value !== null);

    switch (d.type) {
      case "chart":
      case "scene3d":
        if (d.series.length === 0 && valued.length < 2) return bad("needs a data series or at least two number claims");
        {
          const cs = d.claims.map((c) => claims.get(c)!);
          const ss = dossier.dataSeries.filter((s) => d.series.includes(s.id));
          const why = chartProblem(cs, ss);
          if (why) return bad(why);
          // Stacks can't show a loss, several lines or a long history. The flat chart can.
          const values = ss.length ? ss.flatMap((s) => s.points.map((p) => p.y)) : cs.map((c) => c.value ?? 0);
          if (d.type === "scene3d" && (ss.length > 1 || values.length > 6 || values.some((v) => v < 0))) d = { ...d, type: "chart" };
        }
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
        const undated = okItems.filter((x) => dateKey(dossier.timeline[x]!.date) === null);
        if (undated.length) return bad(`timeline items without a year can't be placed on a line: ${undated.join(", ")}`);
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
        const sum = flowProblem(d, dossier);
        if (sum) return bad(sum);
        break;
      }
      case "statement": {
        const said = (d.text ?? "").split(/\s+/).filter(Boolean);
        if (said.length < 3 || said.length > 15) return bad("text must be 3 to 14 words");
        // Whole words, one by one: "$1.50" is not "$150", and "$1" is not the start of it.
        const plain = (s: string) => s.toLowerCase().split(/\s+/).map((w) => w.replace(/[−–]/g, "-").replace(/(?<!\d)[.,]|[.,](?!\d)/g, "").replace(/[^\p{L}\p{N}%$€£.,-]/gu, "").replace(/^-+(?!\d|\$)|-+$/g, "")).filter(Boolean);
        const para = script.paragraphs.find((p) => p.id === d.paragraph)!.text;
        const from = words.find((w) => w.paragraph === d.paragraph)!.index;
        const rest = tokenize(para).slice(Math.max(0, start - from), start - from + said.length + 6).map((t) => t.text).join(" ");
        const [heard, shownWords] = [plain(rest), plain(d.text!)];
        if (![0, 1, 2, 3].some((k) => shownWords.every((w, i) => heard[k + i] === w))) return bad(`text "${d.text}" is not what is said, word for word, starting at the anchor`);
        break;
      }
      case "insight":
        if (outline.computedInsight.inputs.length < 2 || outline.computedInsight.inputs.length > 4) return bad("the computed insight doesn't have 2 to 4 inputs to show");
        if (shots.some((s) => s.type === "insight")) return bad("the computed insight is already worked out in another shot");
        break;
      case "share": {
        const c = d.claims.length ? claims.get(d.claims[0]!)! : null;
        if (d.claims.length > 1) return bad("needs one claim, or none for the computed insight");
        const pct = c ? shareOf(c.value, c.unit) : shareOf(outline.computedInsight.result / 100, outline.computedInsight.resultUnit);
        if (pct === null) return bad("needs a value between 0 and 100 percent");
        if (!d.caption?.trim()) return bad("needs a caption saying what the share is of");
        break;
      }
      case "change": {
        const c = d.change;
        if (!c || d.claims.length !== 1) return bad("needs change (from, to, when) and exactly one claim");
        if (!findNumbers(c.from).length || !findNumbers(c.to).length) return bad("change.from and change.to must be numbers");
        if (!/\d{4}/.test(c.when)) return bad("change.when needs its year");
        if (c.since && Number(/\d{4}/.exec(c.since)?.[0]) >= Number(/\d{4}/.exec(c.when)![0])) return bad("change.since must be a year before change.when");
        break;
      }
      case "scene": {
        const sc = d.scene;
        if (!sc) return bad("needs scene (kind, parts, rest)");
        const why = sceneProblem(sc, dossier);
        if (why) return bad(why);
        const before = shots.flatMap((s) => (s.type === "scene" && s.scene?.kind === sc.kind ? [s.scene] : []));
        if (sc.kind === "model" && before.some((s) => s.subject !== sc.subject)) return bad(`the film's model is a ${before[0]!.subject}: keep to it`);
        if (before.length >= (sc.kind === "model" ? 3 : sc.kind === "stacks" ? 2 : 1)) return bad(`the ${sc.kind} scene is already used: show this another way`);
        break;
      }
      case "table": {
        const why = d.table ? tableProblem(d.table, dossier) : "needs table (kind, columns, rows)";
        if (why) return bad(why);
        break;
      }
      case "pricetag": {
        const why = !d.photoQuery?.trim() ? "needs a photoQuery naming the product" : tagsProblem(d.tags, dossier);
        if (why) return bad(why);
        break;
      }
      case "zoom": {
        const why = d.site ? siteProblem(d.site) : "needs site (name, town, region, country, label)";
        if (why) return bad(why);
        if (shots.filter((s) => s.type === "zoom").length >= MAX_ZOOMS) return bad(`more than ${MAX_ZOOMS} zooms: use a map`);
        break;
      }
      case "staged": {
        const why = d.staged ? stagedProblem(d.staged) : "needs staged (place, things, camera)";
        if (why) return bad(why);
        if (!d.photoQuery?.trim()) return bad("needs a photoQuery: the real thing, shown if the scene can't be built");
        if (shots.filter((s) => s.type === "staged").length >= budget.most) return bad(`more than ${budget.most} staged scenes`);
        break;
      }
      case "doodle": {
        const why = d.doodle ? doodleProblem(d.doodle) : "needs doodle (figures, caption)";
        if (why) return bad(why);
        if (shots.some((s) => s.type === "doodle")) return bad("the film already has its one drawn joke");
        break;
      }
      case "cutout": {
        if (!d.things.length || d.things.length > 3) return bad("needs 1 to 3 things");
        const none = d.things.filter((x) => x.claim && (claims.get(x.claim)?.value ?? null) === null);
        if (none.length) return bad(`claims without a number: ${none.map((x) => x.claim).join(", ")}`);
        if (d.things.some((x) => (x.label ?? "").split(/\s+/).length > 5)) return bad("thing labels must be at most 4 words");
        break;
      }
    }
    // A special layout must never drop a third value, signed value or a relationship.
    // Preserve the full original visual when the brief doesn't fit the selected layout.
    if (d.direction?.intent === "compare" && !(d.type === "chart" && !d.series.length && valued.length === 2 && d.claims.length === 2 && valued.every(id => claims.get(id)!.value! >= 0) ||
        d.type === "scene" && d.scene?.kind === "stacks" && d.scene.parts.length === 2))
      d = { ...d, direction: { ...d.direction, intent:"inspect", entities:[] } };
    if (d.direction?.intent === "transfer" && !(d.type === "flow" && d.nodes.length === 2 && d.links.length === 1 && d.links[0]?.from === 0 && d.links[0].to === 1))
      d = { ...d, direction: { ...d.direction, intent:"inspect" } };
    const cited = [...d.claims, ...[...d.nodes, ...d.things].map((x) => x.claim).filter((c): c is string => c !== null)].map((c) => claims.get(c)!).filter(Boolean);
    const own = insightClaims(outline.computedInsight);
    if (d.note && d.note.trim().split(/\s+/).length > 9) return bad(`note "${d.note}" is longer than 9 words`);
    if (d.caption && d.caption.trim().split(/\s+/).length > 14) return bad(`caption "${d.caption}" is longer than 14 words`);
    // A photo's caption may carry the picture's own date; it is checked against the photo later.
    const shown = [d.heading, d.note, d.type === "photo" || d.type === "footage" ? null : d.caption, ...d.labels, ...d.places.map((p) => p.label), ...d.nodes.map((x) => x.label), ...d.links.map((l) => l.label), ...d.things.map((x) => x.label), ...(d.scene ? [...d.scene.parts.map((p) => p.label), d.scene.rest, d.scene.of] : []), ...(d.change ? [d.change.from, d.change.to, d.change.when, d.change.since] : []), ...(d.table ? [...d.table.columns, ...d.table.rows.map((r) => r.name)] : []), ...d.tags.map((t) => t.label), d.site?.label, ...(d.doodle ? [d.doodle.caption, ...d.doodle.figures.flatMap((x) => [x.label, x.says])] : [])];
    for (const text of shown.map((t) => t ?? "")) {
      const missing = untracedNumbers(text, [...cited, ...own], d.type === "share" ? [100] : []);
      if (missing.length) return bad(`on-screen text "${text}" has numbers not in its claims: ${missing.join(", ")}`);
    }
    usedStarts.add(start);
    shots.push({ ...d, id: "", startWord: start, assets: [] });
  });

  shots.sort((a, b) => a.startWord - b.startWord);
  shots.forEach((s, i) => (s.id = `v${i + 1}`));
  const joins = settleJoins(shots, words);
  const timed = timeShots(shots, est.starts, est.totalMs);
  const mix = checkMix(timed, ctx.config.visuals);
  if (shots.length === 0) errors.push("no valid shots");
  // Rhythm: a picture that outstays its sentence is the first thing that makes a video feel automatic.
  const maxShot = ctx.config.visuals.shotSeconds[1] + 2;
  const pacing = timed
    .filter((t) => (t.endMs - t.startMs) / 1000 > maxShot)
    .map((t) => `the ${t.shot.type} shot at "${t.shot.anchor}" (${t.shot.paragraph}) runs about ${((t.endMs - t.startMs) / 1000).toFixed(0)}s: add another shot at a later anchor so no shot lasts more than ${maxShot}s`);
  pacing.push(...joins);
  const { seconds, average } = ctx.config.visuals.opening;
  pacing.push(...paceProblems(timed.map((t) => ({ id: `"${t.shot.anchor}"`, seconds: (t.endMs - t.startMs) / 1000, atSec: t.startMs / 1000, picture: ["photo", "footage", "staged"].includes(t.shot.type) })), seconds));
  const opening = timed.filter((t) => t.startMs < seconds * 1000).length;
  const wanted = Math.round(seconds / average);
  if (est.totalMs > 60_000 && opening < wanted) pacing.push(`only ${opening} shots in the first ${seconds} seconds, where viewers decide to stay: plan at least ${wanted}, by cutting photographs and film on the phrases that name something`);
  // A joke needs a story around it: the opening makes a promise, and the last picture is the one people keep.
  const joke = timed.find((t) => t.shot.type === "doodle");
  if (joke && joke.startMs < seconds * 1000) pacing.push(`the drawn joke comes in the first ${seconds} seconds: move it later, or leave it out`);
  if (joke && joke === timed.at(-1)) pacing.push("the film ends on the drawn joke: end on the opening place or thing instead");
  // Setting the narration in type is the easy way out: past a point the film is a slideshow of its own script.
  const typed = timed.filter((t) => t.shot.type === "statement");
  const allowed = Math.max(2, Math.round(est.totalMs / 45_000));
  if (typed.length > allowed) pacing.push(`${typed.length} statement shots: keep at most ${allowed}, for the lines that turn the story, and show the others with an object, a picture or evidence`);
  const comparisons = new Map<string,string>();
  const seenSets = new Map<string, string>();
  for (const s of shots) {
    const d = s.direction;
    if (!d) continue;
    if (!d.sequence.trim() || !d.reveal.trim()) pacing.push(`${s.anchor}: give the sequence a name and describe its visible change`);
    if (d.intent === "compare" && (s.type === "chart" || s.scene?.kind === "stacks") &&
        (d.entities.length !== 2 || new Set(d.entities.map(x => x.trim())).size !== 2))
      pacing.push(`${s.anchor}: compare requires two distinct entity ids in data order`);
    if (d.intent === "compare") {
      const key = JSON.stringify(d.entities.map(x => x.trim().toLowerCase()).sort());
      if (comparisons.has(d.sequence) && comparisons.get(d.sequence) !== key) pacing.push(`Use the same two entity ids in every comparison in ${d.sequence}`);
      comparisons.set(d.sequence,key);
    }
    if (!d.set || !s.staged) continue;
    const identity = [s.staged.place, s.staged.room?.name, s.staged.product].join("/");
    if (seenSets.has(d.set) && seenSets.get(d.set) !== identity) pacing.push(`Keep the same location and product on return to ${d.set}`);
    seenSets.set(d.set, identity);
  }
  if (stagedOn) pacing.push(...spreadProblems(timed.flatMap((t) => (t.shot.type === "staged" && t.shot.staged ? [{ atSec: t.startMs / 1000, staged: t.shot.staged }] : [])), budget.aim, est.totalMs / 1000));
  return { shots, errors, mix, pacing };
}

/**
 * What the planner asked for at the joins, checked: a return points at an earlier photograph (by id from
 * here on), a match follows a photograph, and there is one flash at most. What can't be done is dropped,
 * and said.
 */
export function settleJoins(shots: Shot[], words: { text: string }[]): string[] {
  const out: string[] = [];
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  let flashed = false;
  for (const [i, s] of shots.entries()) {
    if (s.returnsTo) {
      const to = s.type === "photo" ? shots.slice(0, i).find((x) => x.type === "photo" && !x.returnsTo && plain(x.anchor) === plain(s.returnsTo!)) : undefined;
      // A picture comes back when the viewer knows more, and has had time to miss it.
      const soon = to !== undefined && s.startWord - to.startWord < Math.min(90, words.length * 0.2);
      if (!to || soon) out.push(`the ${s.type} shot at "${s.anchor}" can't return to "${s.returnsTo}": ${to ? "that picture was on screen a moment ago" : "that is not the anchor of an earlier photo shot"}`);
      s.returnsTo = to && !soon ? to.id : null;
    }
    if (s.arrives === "match" && !(s.type === "photo" && ["photo", "staged"].includes(shots[i - 1]?.type ?? ""))) {
      out.push(`the ${s.type} shot at "${s.anchor}" can't be a match: that needs a photo following a photo or staged view`);
      s.arrives = "auto";
    }
    if (s.arrives === "flash" && (s.type !== "photo" || flashed)) {
      out.push(`the ${s.type} shot at "${s.anchor}" can't arrive with a flash: ${flashed ? "the film has had its one" : "only a photograph does"}`);
      s.arrives = "auto";
    }
    if (s.arrives === "flash") flashed = true;
  }
  return out;
}

/** Amounts whose arrows meet at another amount are read as a sum. Why these don't make one, or null. */
export function flowProblem(d: Pick<Shot, "nodes" | "links">, dossier: Dossier): string | null {
  const amount = (i: number) => {
    const c = dossier.claims.find((x) => x.id === d.nodes[i]?.claim);
    return c && c.value !== null && ["money", "count"].includes(parseUnit(c.unit).kind) ? { value: toBase(c.value, c.unit), unit: c.unit, shown: formatValue(c.value, c.unit) } : null;
  };
  for (const [i, node] of d.nodes.entries()) {
    const total = amount(i);
    const into = d.links.filter((l) => l.to === i).map((l) => ({ less: /^(less|minus)\b/i.test(l.label?.trim() ?? ""), a: amount(l.from) }));
    const known = into.filter((x) => x.a && total && comparable(x.a.unit, total.unit));
    if (!total || into.length < 2 || known.length < 2) continue;
    const sum = known.reduce((n, x) => n + (x.less ? -1 : 1) * x.a!.value, 0);
    if (known.length === into.length ? Math.abs(sum - total.value) <= Math.abs(total.value) * 0.02 : sum <= total.value * 1.02) continue;
    return `the amounts flowing into "${node.label}" (${known.map((x) => `${x.less ? "less " : ""}${x.a!.shown}`).join(", ")}) don't make its ${total.shown}: add a card for what is missing, with "less" as the arrow's label if it is taken away, or show the amounts without numbers`;
  }
  return null;
}

/** Why a 3D scene can't be drawn honestly from its claims, or null. */
export function sceneProblem(sc: NonNullable<Shot["scene"]>, dossier: Dossier): string | null {
  const cs = sc.parts.map((p) => dossier.claims.find((c) => c.id === p.claim));
  if (sc.kind === "model") return modelProblem(sc, cs);
  if (cs.some((c) => !c || c.value === null)) return "every part needs a number claim";
  const claims = cs as Dossier["claims"];
  if (sc.parts.some((p) => !p.label.trim() || p.label.split(/\s+/).length > 7) || (sc.rest ?? "").split(/\s+/).length > 7) return "labels must be 1 to 6 words";
  const count = (lo: number, hi: number) => (sc.parts.length < lo || sc.parts.length > hi ? `${sc.kind} needs ${lo === hi ? lo : `${lo} to ${hi}`} part(s)` : null);
  switch (sc.kind) {
    case "split": {
      if (count(1, 3)) return count(1, 3);
      if (!sc.rest?.trim()) return "split needs rest: what is left of the dollar";
      if (!sc.of?.trim() || sc.of.trim().split(/\s+/).length > 5) return "split needs of: what the percentages are a share of, in 1 to 5 words";
      if (sc.parts.some((p) => !p.reads)) return 'every part of a split needs reads: "takes" or "leaves"';
      const s = splitParts(sc.parts.map((p, i) => ({ reads: p.reads!, share: shareOf(claims[i]!.value, claims[i]!.unit) })));
      return s ? null : "these percentages can't be taken out of one dollar, one after another";
    }
    case "subtract":
      if (count(2, 2)) return count(2, 2);
      if (!sc.rest?.trim()) return "subtract needs rest: what is left";
      return chartProblem(claims, []) ?? (toBase(claims[0]!.value!, claims[0]!.unit) > toBase(claims[1]!.value!, claims[1]!.unit) && claims[1]!.value! > 0 ? null : "the first amount must be the larger one");
    case "stacks":
      return count(2, 4) ?? chartProblem(claims, []) ?? (claims.every((c) => c.value! > 0) ? null : "stacks can't show a loss");
    case "crowd":
      return count(1, 1) ?? (shareOf(claims[0]!.value, claims[0]!.unit) === null ? "crowd needs a percentage of people" : null);
    default:
      return count(0, 1);
  }
}

/** A model names one to four pieces its subject really has, each once and each stated by a claim. */
function modelProblem(sc: NonNullable<Shot["scene"]>, cs: (Dossier["claims"][number] | undefined)[]): string | null {
  if (!sc.subject) return `model needs subject: ${Object.keys(MODELS).join(", ")}`;
  if (sc.parts.length < 1 || sc.parts.length > 4) return "model needs 1 to 4 parts";
  if (cs.some((c) => !c)) return "every part needs a claim that states it";
  if (sc.parts.some((p) => !p.label.trim() || p.label.trim().split(/\s+/).length > 6)) return "labels must be 1 to 6 words";
  const has: readonly string[] = MODELS[sc.subject];
  if (sc.parts.some((p) => !p.piece || !has.includes(p.piece))) return `every part of a ${sc.subject} needs a piece: ${has.join(", ")}`;
  if (new Set(sc.parts.map((p) => p.piece)).size !== sc.parts.length) return "name each piece once";
  // Pounds for one restaurant beside dollars for the whole chain would read as parts of one bill.
  const money = cs.flatMap((c) => (c!.kind === "number" && c!.value !== null && parseUnit(c!.unit).kind === "money" ? [c!.unit] : []));
  return money.every((u) => comparable(u, money[0])) ? null : "the amounts on one model must be in the same currency and measure the same thing";
}

/** What each step takes out of a dollar, in percent, and what is left: null if it doesn't work out. */
export function splitParts(parts: { reads: "takes" | "leaves"; share: number | null }[]): { taken: number[]; rest: number } | null {
  let left = 100;
  const taken: number[] = [];
  for (const p of parts) {
    if (p.share === null) return null;
    const t = p.reads === "takes" ? p.share * 100 : left - p.share * 100;
    if (t <= 0 || t >= left) return null;
    taken.push(t);
    left -= t;
  }
  return { taken, rest: left };
}

/** A percentage (stored as a fraction) as 0..1, or null when the value isn't a share of something. */
export function shareOf(value: number | null, unit: string | null): number | null {
  return value !== null && parseUnit(unit).kind === "percent" && value >= 0 && value <= 1 ? value : null;
}
