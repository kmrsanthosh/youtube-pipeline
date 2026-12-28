// Puts right what the picture check finds, so that checkpoint C is a film to watch and not a list of
// faults to wave through. A shot with a problem gets another heading, another picture or another shot
// altogether, is drawn again as a still and looked at again; a repair is kept only when the checker
// likes it better than what was there. Whatever still fails after `qa.repairRounds` goes: the shot
// before it runs on, or the narrator's own words are set on the page.
import fs from "node:fs";
import { z } from "zod";
import type { RenderProps } from "../../render/types";
import { FrameReviewLlm, mmss, reviewPicture, type PictureProblem } from "../checks/picture";
import { untracedNumbers } from "../checks/numbers";
import { scriptWords } from "../checks/visual";
import { FIXES, filmShots, REPAIR_LEDGER, shotFixes, ShotsFile, type ShotFix } from "../core/film";
import { log } from "../core/log";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { cached } from "../core/util";
import { DossierSchema, EVIDENCE_TYPES, LedgerSchema, OutlineSchema, ScriptSchema, TimingsSchema, VisualPlanLlm, type Shot } from "../schemas";
import { honestCaption, pictureDesk, rememberUsed, usedBy, type Sources } from "./assets";
import { buildRenderProps, openComposition } from "./render";
import { buildPlan } from "./visualplan";

export interface Repair {
  shot: string;
  atMs: number;
  where: "storyboard" | "finished film";
  problem: string;
  fix: string;
}
export const REPAIRS = "storyboard/repairs.json";
/** What was put right in this film, and how often the finished film has been sent back. */
export const RepairLog = z.object({ qaRounds: z.number().default(0), fixed: z.array(z.custom<Repair>()).default([]) });
export type RepairLog = z.infer<typeof RepairLog>;
export const repairLog = (ctx: Pick<StageContext, "store">): RepairLog => RepairLog.parse(ctx.store.has(REPAIRS) ? ctx.store.readJson(REPAIRS) : {});

/** Draws the named shots (all of them for null) as they stand now and has them looked at. */
export type Look = (only: Set<string> | null, where: string) => Promise<{ problems: PictureProblem[]; looked: number; missed: string[] }>;

export const lookAtStills = (ctx: StageContext): Look => async (only, where) => {
  const { props, publicFiles } = buildRenderProps(ctx);
  // Chapter cards are one fixed design; there is nothing in them to go wrong.
  const shots = props.shots.filter((s) => s.data.type !== "chapter" && (!only || only.has(s.id)));
  if (!shots.length) return { problems: [], looked: 0, missed: [] };
  const comp = await openComposition(ctx, props, publicFiles);
  try {
    const still = (_s: unknown, atMs: number, file: string) => comp.still(Math.round((atMs / 1000) * props.fps), file);
    return await reviewPicture(ctx, still, shots as unknown as Parameters<typeof reviewPicture>[2], props.fps, ctx.store.read("voice/timings.json", TimingsSchema).words, where);
  } finally {
    fs.rmSync(comp.publicDir, { recursive: true, force: true });
  }
};

/** Turns reported problems into the small repairs the checker suggested. A shortened heading may not bring in a number of its own. */
export function planFixes(problems: PictureProblem[], headings: Map<string, string | null>, maxDrops: number): Record<string, ShotFix> {
  const fixes: Record<string, ShotFix> = {};
  let drops = 0;
  for (const p of problems) {
    const f = (fixes[p.shot] ??= {});
    if (p.fix === "drop_note") f.dropNote = true;
    else if (p.fix === "drop_caption") f.dropCaption = true;
    else if (p.fix === "drop_heading") f.dropHeading = true;
    else if (p.fix === "shorten_heading") {
      const old = headings.get(p.shot) ?? "";
      const h = p.heading?.trim();
      if (h && h.length < old.length && untracedNumbers(h, [{ text: old, quote: old, value: null }]).length === 0) f.heading = h;
      else f.dropHeading = true;
    } else if (p.fix === "drop_shot" && p.severity === "block" && drops < maxDrops) {
      f.drop = true;
      drops++;
    }
  }
  for (const [id, f] of Object.entries(fixes)) if (!Object.keys(f).length) delete fixes[id];
  return fixes;
}

const small = (f: ShotFix) => [f.dropNote && "took off the margin note", f.dropHeading && "took off the heading", f.heading && `shortened the heading to "${f.heading}"`, f.dropCaption && "took off the caption"].filter(Boolean).join(", ");

const RepairLlm = z.object({
  repairs: z.array(
    z.object({
      shot: z.string().describe("The shot's id, e.g. v12"),
      action: z.enum(["change", "drop", "leave"]),
      replacement: VisualPlanLlm.shape.shots.element.nullable().describe("For change: the whole new shot; otherwise null"),
      picture: z.enum(["keep", "new", "none"]),
      why: z.string(),
    }),
  ),
});
type Proposal = (typeof RepairLlm)["_output"]["repairs"][number];
type Severity = (typeof FrameReviewLlm)["_output"]["frames"][number]["problems"][number]["severity"];

const PER_CALL = 4;
/** After the repair rounds: two ways out that need no judgement. */
const LAST = 2;
const TAKES_TOO_LONG = new Set(["zoom", "scene3d", "staged"]);
/** These end when their clip does; they can't run on under the next words. */
const FIXED_LENGTH = new Set(["scene3d", "footage", "staged", "chapter"]);
const LONGEST_MERGED = 14;

const weigh = (ps: { severity: Severity }[] | undefined) => (ps ?? []).reduce((n, p) => n + (p.severity === "block" ? 10 : 1), 0);
const blocks = (ps: PictureProblem[] | undefined) => (ps ?? []).filter((p) => p.severity === "block");
/** What a viewer sees of a shot, to tell which ones a repair changed. */
const looks = (s: RenderProps["shots"][number]) => JSON.stringify([s.heading, s.note, s.sourceTag, s.durationInFrames, s.data, s.direction, s.comparison, s.transfer, s.tone]);

export async function repairPictures(
  ctx: StageContext,
  sources: Sources,
  o: { found: PictureProblem[]; where: Repair["where"]; dir: string; look: Look; warnings: boolean },
): Promise<{ fixed: Repair[]; open: PictureProblem[] }> {
  const { store, config } = ctx;
  const ids = new Set(store.read("shots.json", ShotsFile).shots.map((s) => s.id));
  /** "v12b" is the rest of v12 after a chapter card. */
  const base = (id: string) => (!ids.has(id) && ids.has(id.replace(/b$/, "")) ? id.replace(/b$/, "") : id);
  const group = (ps: PictureProblem[]) => {
    const m = new Map<string, PictureProblem[]>();
    for (const p of ps) m.set(base(p.shot), [...(m.get(base(p.shot)) ?? []), p]);
    return m;
  };
  const now = group(o.found);
  const first = new Map(now);
  const how = new Map<string, string>();
  const tried = new Map<string, string[]>();
  const kit = repairKit(ctx, sources);

  for (let round = 1; round <= config.qa.repairRounds + LAST; round++) {
    const left = round - config.qa.repairRounds;
    const todo = [...now].filter(([, ps]) => blocks(ps).length || (o.warnings && round === 1 && ps.length)).map(([id]) => id);
    if (!todo.length) break;
    const before = shotFixes(store);
    const view = buildRenderProps(ctx).props;
    log.info(`repair ${round}: ${todo.length} shot(s) to put right`);
    const plans = left > 0 ? kit.lastResort(todo, view, left) : await kit.propose(todo, now, tried, view, round);
    if (!plans.size) continue;
    store.writeJson(FIXES, { ...before, ...Object.fromEntries([...plans].map(([id, p]) => [id, p.fix])) });
    const after = buildRenderProps(ctx).props;
    const was = new Map(view.shots.map((s) => [s.id, looks(s)]));
    const changed = new Set(after.shots.filter((s) => s.data.type !== "chapter" && was.get(s.id) !== looks(s)).map((s) => s.id));
    // A changed beat may alter the apparent meaning of the adjacent views. Review both joins.
    for (const [i,s] of after.shots.entries()) {
      if (!s.direction || !plans.has(base(s.id))) continue;
      for (const neighbor of [after.shots[i-1], after.shots[i+1]]) {
        if (neighbor?.direction?.sequence === s.direction.sequence) changed.add(neighbor.id);
      }
    }
    let seen: Awaited<ReturnType<Look>>;
    try {
      seen = await o.look(changed, `${o.dir}/round-${round}`);
    } catch (e) {
      store.writeJson(FIXES, before); // nothing unseen stays in the film
      throw e;
    }
    const found = group(seen.problems);
    // A picture nobody looked at is not a repair.
    const unseen = new Set(seen.missed.map(base));
    const touched = new Set([...changed].map(base));
    const kept = { ...before };
    for (const [id, plan] of plans) {
      const start = view.shots.find((s) => base(s.id) === id)?.startFrame ?? 0;
      const goes = plan.fix.drop === true;
      const original = view.shots.find(s => s.id === id);
      const replacement = after.shots.find(s => s.id === id);
      const affected = after.shots.filter((s, i, all) => original?.direction && s.direction?.sequence === original.direction.sequence &&
        (all[i-1]?.id === id || all[i+1]?.id === id));
      const breaksNeighbor = affected.some(s => !plans.has(s.id) && (unseen.has(s.id) ||
        blocks(found.get(s.id)).length > blocks(now.get(s.id)).length));
      if (breaksNeighbor || (original?.comparison && !replacement?.comparison) ||
          (original?.transfer && !replacement?.transfer) ||
          (original?.direction?.intent === "prove" && original.data.type === "document" && replacement?.data.type !== "document")) {
        tried.set(id, [...(tried.get(id) ?? []), "This would discard the evidence or break a connected comparison"]);
        continue;
      }
      let gain = weigh(now.get(id)) - (goes ? 0 : weigh(found.get(id)));
      if (!goes && (!touched.has(id) || unseen.has(id))) gain = 0;
      // The shot that runs on in its place has to suit the words too.
      const carrier = goes ? base(after.shots.findLast((s) => s.startFrame <= start)?.id ?? "") : "";
      const carries = carrier && !plans.has(carrier) && touched.has(carrier);
      if (carries) gain -= unseen.has(carrier) ? 1000 : Math.max(0, weigh(found.get(carrier)) - weigh(now.get(carrier)));
      if (gain <= 0) {
        tried.set(id, [...(tried.get(id) ?? []), `${plan.how}${found.get(id)?.length ? `, and then: ${found.get(id)!.map((p) => p.problem).join(" ")}` : ", which was no better"}`]);
        continue;
      }
      kept[id] = plan.fix;
      how.set(id, plan.how);
      if (goes || !found.has(id)) now.delete(id);
      else now.set(id, found.get(id)!);
      if (carries) {
        if (found.has(carrier)) now.set(carrier, found.get(carrier)!);
        else now.delete(carrier);
      }
    }
    store.writeJson(FIXES, kept);
  }

  kit.done();
  const open = [...now.values()].flatMap(blocks);
  const fixed = [...first].flatMap(([id, ps]): Repair[] => {
    const worst = blocks(ps)[0] ?? ps[0]!;
    return how.has(id) && weigh(now.get(id)) < weigh(ps) && !blocks(now.get(id)).length ? [{ shot: id, atMs: worst.atMs, where: o.where, problem: worst.problem, fix: how.get(id)! }] : [];
  });
  return { fixed, open };
}

interface Plan {
  fix: ShotFix;
  how: string;
}

/** The repairs themselves: what the model proposes, checked and given its pictures, and the two ways out that need no model. */
function repairKit(ctx: StageContext, sources: Sources) {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const outline = store.read("outline.json", OutlineSchema);
  const script = store.read("script.json", ScriptSchema);
  const spoken = store.read("voice/timings.json", TimingsSchema).words;
  const words = scriptWords(script.paragraphs);
  const earlier = store.has(REPAIR_LEDGER) ? store.read(REPAIR_LEDGER, LedgerSchema).entries : [];
  let view: RenderProps | null = null;
  const plain = (id: string) => id.replace(/r\d+$/, "");
  const during = (id: string) => {
    const s = view!.shots.find((x) => x.id === id);
    const [from, to] = s ? [(s.startFrame / view!.fps) * 1000, ((s.startFrame + s.durationInFrames) / view!.fps) * 1000] : [0, 5000];
    return { narration: spoken.filter((w) => w.startMs >= from && w.startMs < to).map((w) => w.text).join(" "), seconds: (to - from) / 1000, atMs: from };
  };
  const desk = pictureDesk(ctx, sources, (s) => during(plain(s.id)), [...store.read("assets/ledger.json", LedgerSchema).entries, ...earlier].flatMap(usedBy));
  const record = () => store.writeJson(REPAIR_LEDGER, { entries: [...earlier, ...desk.entries] });
  /** A name of its own for each new picture, so the one it replaces stays on disk. */
  const nextId = (id: string) => {
    const taken = [...earlier, ...desk.entries].map((e) => e.id);
    for (let n = 1; ; n++) if (!taken.some((t) => t.endsWith(`-${id}r${n}`))) return `${id}r${n}`;
  };
  const builds = (id: string, fix: ShotFix): string | null => {
    const now = shotFixes(store);
    try {
      store.writeJson(FIXES, { ...now, [id]: fix });
      buildRenderProps(ctx);
      return null;
    } catch (e) {
      return (e as Error).message;
    } finally {
      store.writeJson(FIXES, now);
    }
  };
  const mayDrop = (id: string, longest = LONGEST_MERGED): string | null => {
    const i = view!.shots.findIndex((s) => s.id === id);
    const prev = view!.shots[i - 1];
    if (!prev) return "nothing comes before it";
    if (FIXED_LENGTH.has(prev.data.type)) return `the ${prev.data.type} before it can't run on`;
    const seconds = (prev.durationInFrames + view!.shots[i]!.durationInFrames) / view!.fps;
    return seconds > longest ? `the shot before it would stay for ${seconds.toFixed(0)} seconds` : null;
  };
  /** The film has to stay mostly evidence. */
  const tooLittleEvidence = (id: string, type: string) => {
    const evidence = new Set<string>(EVIDENCE_TYPES);
    if (evidence.has(type)) return false;
    const seconds = (of: (s: RenderProps["shots"][number]) => boolean) => view!.shots.filter(of).reduce((n, s) => n + s.durationInFrames, 0);
    const own = view!.shots.find((s) => s.id === id);
    return own !== undefined && evidence.has(own.data.type) && seconds((s) => evidence.has(s.data.type) && s.id !== id) / seconds(() => true) < config.visuals.minEvidenceShare + 0.02;
  };

  /** A proposal, checked like any planned shot and given its pictures. A string says why it can't be used. */
  const settle = async (r: Proposal, shots: Shot[]): Promise<Plan | string | null> => {
    const at = shots.findIndex((s) => s.id === r.shot);
    const cur = shots[at]!;
    if (r.action === "leave") return null;
    if (r.action === "drop") {
      const why = mayDrop(r.shot);
      return why ? `it can't be dropped: ${why}` : { fix: { ...shotFixes(store)[r.shot], drop: true }, how: r.why };
    }
    if (!r.replacement) return "change needs a replacement";
    if (TAKES_TOO_LONG.has(r.replacement.type)) return `a ${r.replacement.type} takes too long to make now`;
    if (tooLittleEvidence(r.shot, r.replacement.type)) return `the film would have too little evidence: keep to ${EVIDENCE_TYPES.filter((t) => !TAKES_TOO_LONG.has(t)).join(", ")}`;
    const bare = r.picture === "none" && ["number", "statement", "quote"].includes(r.replacement.type);
    const draft = { ...r.replacement, paragraph: cur.paragraph, anchor: cur.anchor, arrives: "auto" as const, returnsTo: null, ...(bare ? { photoQuery: null } : {}) };
    const plan = buildPlan(ctx, shots.map((s, i) => (i === at ? draft : s)), script, dossier, outline);
    const made = plan.shots.find((s) => s.startWord === cur.startWord);
    if (!made) return plan.errors.find((e) => e.startsWith(`shot ${at + 1} (`))?.replace(/^[^:]*: /, "") ?? "it isn't a valid shot";

    const media = cur.assets.filter((a) => !a.startsWith("render-"));
    const same = made.type === cur.type;
    const onto = cur.type === "photo" && (made.type === "number" || made.type === "statement");
    let shot: Shot | null;
    if (same && made.type === "document" && made.claims[0] === cur.claims[0]) shot = { ...made, page: cur.page, assets: cur.assets };
    else if (r.picture === "keep" && media.length && (same || onto) && made.type !== "document") {
      const { focus, aspect, fillsFrame, subject, clipSeconds } = cur;
      const known = desk.entries.concat(earlier, store.read("assets/ledger.json", LedgerSchema).entries).find((e) => e.id === media[0]);
      const caption = made.type === "photo" || made.type === "footage" ? honestCaption(made.caption, { title: `${known?.attribution ?? ""} ${cur.caption ?? ""}` }) : made.caption;
      shot = { ...made, caption, focus, aspect, fillsFrame, subject, clipSeconds, assets: cur.assets };
      // Type set over what was a photograph: big enough to fill the frame, or left out.
      if (onto && !(fillsFrame && (aspect ?? 0) >= 1.25)) shot.assets = [];
    } else {
      const id = nextId(r.shot);
      shot = await desk.dress({ ...made, id }, shots.slice(0, at));
      if (!shot) return `no usable picture was found for "${made.photoQuery}"`;
    }
    if (shot.type === "document" && !shot.page && runTogether(dossier.claims.find((c) => c.id === shot!.claims[0])?.quote ?? "")) return "that claim's quote is a table run together into lines of figures, which nobody can read: draw the figures instead (table, chart, or cards with a claim each)";
    if (!shot.assets.length) shot = (await desk.dress({ ...made, id: nextId(r.shot), photoQuery: null }, shots.slice(0, at)))!;
    const fix: ShotFix = { shot: { ...shot, id: r.shot, startWord: cur.startWord } };
    record();
    const broken = builds(r.shot, fix);
    return broken ? broken : { fix, how: r.why };
  };

  const propose = async (todo: string[], now: Map<string, PictureProblem[]>, tried: Map<string, string[]>, props: RenderProps, round: number): Promise<Map<string, Plan>> => {
    view = props;
    const out = new Map<string, Plan>();
    const shots = filmShots(store);
    const shotOf = new Map(shots.map((s) => [s.id, s]));
    const ask: string[] = [];
    for (const id of todo) {
      const ps = now.get(id)!;
      if (!shotOf.has(id)) continue; // a chapter card: only the last resort can help it
      // A built scene took half an hour, was judged when it was made, and can't be made again here. "Could be better"
      // is no reason to put a line of type in its place: only a small repair, such as another caption, is tried.
      const costly = TAKES_TOO_LONG.has(shotOf.get(id)!.type) && !blocks(ps).length;
      // What the checker itself would do, when that is all it takes.
      const cheap = !tried.has(id) && ps.every((p) => p.fix !== "none" && p.fix !== "drop_shot") ? planFixes(ps.map((p) => ({ ...p, shot: id })), new Map([[id, shotOf.get(id)!.heading]]), 0)[id] : undefined;
      if (cheap && !builds(id, { ...shotFixes(store)[id], ...cheap })) out.set(id, { fix: { ...shotFixes(store)[id], ...cheap }, how: small(cheap) });
      else if (!costly) ask.push(id);
    }
    if (!ask.length) return out;

    const prompt = loadPrompt(ctx.root, "shot-repair", {
      types: config.visuals.enabledTypes.filter((t) => !TAKES_TOO_LONG.has(t)).join(", "),
      claims: dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.value ?? ""}${c.unit ? " " + c.unit : ""} | ${c.text}`).join("\n"),
      series: dossier.dataSeries.length ? dossier.dataSeries.map((s) => `${s.id} | ${s.title} (${s.unit}) | ${s.points.map((p) => `${p.x}: ${p.y}`).join(", ")}`).join("\n") : "(none)",
      timeline: dossier.timeline.map((t, i) => `${i}: ${t.date} ${t.event}`).join("\n") || "(none)",
    });
    const brief = (id: string) => {
      const s = shotOf.get(id)!;
      const i = shots.indexOf(s);
      const at = during(id);
      const beside = (x: Shot | undefined) => (x ? `${x.type}${x.heading ?? x.photoQuery ?? x.text ? ` (${x.heading ?? x.photoQuery ?? x.text})` : ""}` : "nothing");
      return [
        `Shot ${id} at ${mmss(at.atMs)}, on screen for ${at.seconds.toFixed(1)}s, in paragraph ${s.paragraph}.`,
        `The paragraph: "${script.paragraphs.find((p) => p.id === s.paragraph)?.text ?? ""}"`,
        `Heard over this shot: "${at.narration}"`,
        ...(s.direction ? [`Preserve this sequence, visible change, and the order of its subjects: ${JSON.stringify(s.direction)}`] : []),
        `Before it: ${beside(shots[i - 1])}. After it: ${beside(shots[i + 1])}.`,
        `The shot now: ${JSON.stringify(slim(s))}`,
        `What the checker says:\n${now.get(id)!.map((p) => `- [${p.severity}] ${p.problem}`).join("\n")}`,
        ...(tried.has(id) ? [`Tried already, without success:\n${tried.get(id)!.map((t) => `- ${t}`).join("\n")}\nTry something plainly different.`] : []),
      ].join("\n");
    };
    for (let k = 0; k < ask.length; k += PER_CALL) {
      let batch = ask.slice(k, k + PER_CALL);
      const refused = new Map<string, string>();
      for (const attempt of [1, 2]) {
        const asked = batch;
        const parts = asked.flatMap((id) => {
          const frame = now.get(id)!.map((p) => p.frame).find((f) => f && store.has(f));
          const no = refused.get(id);
          return [{ type: "text" as const, text: `${brief(id)}${no ? `\nYour last answer can't be used: ${no}` : ""}` }, ...(frame ? [{ type: "image" as const, mediaType: "image/png" as const, base64: fs.readFileSync(store.path(frame)).toString("base64") }] : [])];
        });
        const key = parts.map((p) => (p.type === "text" ? p.text : sha256(p.base64)));
        const answer = await cached(store, `storyboard/asks/${sha256(JSON.stringify(key)).slice(0, 20)}.json`, [prompt.text, key], () =>
          ctx.llm.json({
            role: "visual_planner",
            label: `repair.${round} ${asked.join(",")}${attempt > 1 ? " (again)" : ""}`,
            system: prompt.text,
            input: [...parts, { type: "text", text: `Put these shots right: ${asked.join(", ")}. One entry for each.` }],
            output: { name: "shot_repairs", schema: RepairLlm },
          }),
        );
        refused.clear();
        for (const r of answer.repairs) {
          if (!asked.includes(r.shot) || out.has(r.shot) || refused.has(r.shot)) continue;
          const made = await settle(r, shots);
          if (typeof made === "string") refused.set(r.shot, made);
          else if (made) out.set(r.shot, made);
        }
        batch = [...refused.keys()];
        if (!batch.length) break;
      }
      for (const [id, why] of refused) {
        log.info(`${id}: no usable repair this time: ${why}`);
        tried.set(id, [...(tried.get(id) ?? []), `an answer that couldn't be used (${why})`]);
      }
    }
    return out;
  };

  /** The narrator's own words on the page: nothing on it can contradict what is heard. */
  const inWords = (id: string): Plan | null => {
    const shots = filmShots(store);
    const i = shots.findIndex((s) => s.id === id);
    const s = shots[i]!;
    if (s.type === "statement" && !s.photoQuery) return null;
    const mine = words.filter((w) => w.paragraph === s.paragraph && w.index >= s.startWord && w.index < Math.max(shots[i + 1]?.startWord ?? Infinity, s.startWord + 3)).slice(0, 12).map((w) => w.text);
    const stop = mine.findLastIndex((w, k) => k >= 2 && /[.,;:!?…]["”')]*$/.test(w));
    const text = (stop > 0 ? mine.slice(0, stop + 1) : mine).join(" ").replace(/[,;:]$/, "");
    const blank = { heading: null, claims: [], labels: [], series: [], staged: null, timelineItems: [], highlight: null, photoQuery: null, caption: null, text, emphasis: null, places: [], route: false, nodes: [], links: [], change: null, things: [], scene: null, table: null, tags: [], site: null, doodle: null, note: null, arrives: "auto" as const, returnsTo: null };
    const draft = { paragraph: s.paragraph, anchor: s.anchor, type: "statement" as const, ...blank };
    const made = buildPlan(ctx, [draft], script, dossier, outline).shots[0];
    if (!made) return null;
    const entry = desk.ownWork(nextId(id), "statement");
    record();
    const fix: ShotFix = { shot: { ...made, id, startWord: s.startWord, assets: [entry] } };
    return builds(id, fix) ? null : { fix, how: "set the narrator's own words on the page instead" };
  };

  const lastResort = (todo: string[], props: RenderProps, turn: number): Map<string, Plan> => {
    view = props;
    const out = new Map<string, Plan>();
    for (const id of todo) {
      const chapter = !filmShots(store).some((s) => s.id === id);
      const beside = [props.shots[props.shots.findIndex((s) => s.id === id) - 1]?.id ?? ""].some((x) => out.get(x)?.fix.drop);
      const go: Plan | null = !beside && (chapter || !mayDrop(id, turn === 1 ? LONGEST_MERGED : 60)) ? { fix: { ...shotFixes(store)[id], drop: true }, how: "took the shot out; the one before it runs on" } : null;
      const say = chapter ? null : inWords(id);
      const plan = turn === 1 ? (go ?? say) : (say ?? go);
      if (plan) out.set(id, plan);
    }
    return out;
  };

  return {
    propose,
    lastResort,
    /** Pictures that ended up in the film are not used again in another one. */
    done: () => {
      const shown = new Set(filmShots(store).flatMap((s) => s.assets));
      rememberUsed(ctx, desk.entries.filter((e) => shown.has(e.id) && desk.fingerprints.includes(e.source)).map((e) => e.source));
    },
  };
}

/** A table copied out of a filing keeps one cell to a line and loses its columns: typeset, it is a paragraph of figures. */
export function runTogether(quote: string): boolean {
  const words = quote.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const cells = quote.split("\n").filter((l) => l.trim()).length;
  return words.length >= 12 && cells > words.length * 0.25 && words.filter((w) => /\d/.test(w)).length / words.length > 0.2;
}

/** A shot as the planner writes it, without empty fields or what the pipeline added. */
function slim(s: Shot): Record<string, unknown> {
  const keys = Object.keys(VisualPlanLlm.shape.shots.element.shape) as (keyof Shot)[];
  return Object.fromEntries(keys.flatMap((k) => (s[k] === null || s[k] === undefined || s[k] === false || (Array.isArray(s[k]) && !(s[k] as unknown[]).length) ? [] : [[k, s[k]]])));
}
