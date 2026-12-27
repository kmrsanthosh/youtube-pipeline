// Titles and thumbnails compete: every idea is drawn, looked at for what is wrong or untrue, and then each
// title-and-thumbnail pair is ranked blind among real videos. The packager sees what beat it, tries again
// once, and the best three pairs that are different bets go to the upload and YouTube's own test.
// Why it works this way: research_notes/"YouTube discovery"/click_study_2026-12.md.
import { z } from "zod";
import type { Rival, Rivals } from "../adapters/rivals";
import { beatsShare, blindRank } from "../core/blind-rank";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import type { ContentPart } from "../ports/llm";
import type { ThumbnailJudge } from "../schemas";
import { choosePairs, corrected, judgeThumbnails, renderThumbnails, small, type DrawnThumb, type ThumbSpec } from "./thumbnails";

const ROUNDS = 4;
/** The last ranking decides what is uploaded, and one ranking of four rounds still moved a pair by 40 places in a hundred. */
const FINAL_ROUNDS = 8;
const GROUP = 14;
/** Pairs ranked at once: enough to give every picture two titles, few enough to keep company with real videos. */
const MOST_PAIRS = 26;
const PANEL_PX = 336;

export interface Idea {
  /** Names the idea, so that a corrected drawing isn't taken for a different bet. */
  key: string;
  spec: ThumbSpec;
}
export interface RankedTitle {
  title: string;
  /** The idea it was written for. */
  key: string;
}
export interface PairResult {
  title: string;
  /** Index into the drawings. */
  thumb: number;
  /** 0 (last) to 1 (first), blind among real videos. */
  place: number;
  /** Real videos it was put above, in per cent. */
  beats: number | null;
}
export interface Contest {
  thumbs: DrawnThumb[];
  pairs: { title: string; thumb: number; beats: number | null }[];
  results: PairResult[];
  looks: (ThumbnailJudge["looks"][number] & { file: string })[];
  /** Titles left out because they mislead, and why. */
  untrue: { title: string; why: string }[];
}

const OrderLlm = z.object({ order: z.array(z.number().int()).describe("Every number once, the most viewed first") });

/** Ranks our pairs among real videos without saying which are ours. Null when nobody could look. */
export async function packagePanel(ctx: StageContext, ours: { title: string; file: string }[], rivals: Rival[], label: string, seed = 7, rounds = ROUNDS): Promise<{ ours: { place: number; beats: number | null }[]; rivals: (number | null)[] } | null> {
  const all = [...ours.map((o) => ({ title: o.title, file: ctx.store.path(o.file) })), ...rivals];
  if (ours.length < 2) return null;
  const files = [...new Set(all.map((a) => a.file))];
  const read = new Map(await Promise.all(files.map(async (f) => [f, await small(f, PANEL_PX).catch(() => null)] as const)));
  const system = loadPrompt(ctx.root, "package-panel").text;
  const places = await blindRank(all.length, async (group, call) => {
    const input = group.flatMap((x, i): ContentPart[] => {
      const base64 = read.get(all[x]!.file);
      return [{ type: "text", text: `${i + 1}. ${all[x]!.title}` }, ...(base64 ? [{ type: "image" as const, mediaType: "image/jpeg" as const, base64 }] : [])];
    });
    return (await ctx.llm.json({ role: "packager", effort: "medium", label: `package.panel${label} ${call}`, system, input, output: { name: "package_order", schema: OrderLlm } })).order;
  }, { rounds, group: GROUP, seed, what: "package" });
  const mine = places.slice(0, ours.length);
  if (mine.some((p) => p === null)) return null;
  const real = places.slice(ours.length);
  return { ours: mine.map((p) => ({ place: p!, beats: beatsShare(p, real) })), rivals: real };
}

const words = (s: string) => new Set(s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}$%]+/gu, " ").trim().split(" ").filter((w) => w.length > 3));
/** Nearly the same words: YouTube's test between two such titles ends without a winner. */
export function alike(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)) >= 0.7;
}

/** The three best pairs that are different bets: no idea twice and no title twice, and no near-copies while there is a choice. */
export function bestPairs(results: PairResult[], keyOf: (thumb: number) => string, spare: PairResult[] = []): PairResult[] {
  const down = (x: PairResult[]) => [...x].sort((a, b) => b.place - a.place);
  const out: PairResult[] = [];
  // `spare`: pairs that didn't reach the last ranking, for a place nothing else can fill.
  for (const sorted of [down(results), down(spare)]) for (const strict of [true, false]) for (const r of sorted) {
    if (out.length >= 3) break;
    if (out.some((o) => o.title === r.title || keyOf(o.thumb) === keyOf(r.thumb))) continue;
    if (strict && out.some((o) => alike(o.title, r.title))) continue;
    out.push(r);
  }
  // The first pair is the one that is uploaded: the best of the last ranking, never a spare one.
  return [...down(out.filter((r) => results.includes(r))), ...down(out.filter((r) => !results.includes(r)))];
}

/** Who goes to the last ranking: the best pairs, with enough different ideas among them to fill three places. */
export function finalistsOf(results: PairResult[], keyOf: (thumb: number) => string, most = 9): PairResult[] {
  const sorted = [...results].sort((a, b) => b.place - a.place);
  const out: PairResult[] = [];
  // Two pairs at most from one idea and three with one title, or the best of either would fill the list.
  for (const r of sorted) if (out.length < most && out.filter((o) => keyOf(o.thumb) === keyOf(r.thumb)).length < 2 && out.filter((o) => o.title === r.title).length < 3) out.push(r);
  return out;
}

export async function runContest(
  ctx: StageContext,
  opts: {
    ideas: Idea[];
    /** Best first. */
    titles: RankedTitle[];
    rivals: Rivals | null;
    dir: string;
    /** What the film really shows, for judging what misleads. */
    about: (specs: ThumbSpec[]) => string;
    claims: Parameters<typeof corrected>[2];
    /** The packager's second round, given how the first went. */
    again: (report: ContentPart[]) => Promise<{ ideas: Idea[]; titles: RankedTitle[] } | null>;
  },
): Promise<Contest> {
  const drawn: { key: string; spec: ThumbSpec; thumb: DrawnThumb; look: ThumbnailJudge["looks"][number] | null }[] = [];
  const untrue = new Map<string, string>();
  const real = opts.rivals?.ordinary ?? [];
  let judged: ThumbnailJudge | null = null;

  /** Draws ideas, has them looked at, and draws the corrections beside them: a correction isn't always better. */
  const enter = async (ideas: Idea[], titles: RankedTitle[], label: string) => {
    let batch = ideas;
    const suggested: { title: string; thumb: number }[] = [];
    for (const pass of ["", " (after fixes)"]) {
      if (!batch.length) break;
      const from = drawn.length;
      const thumbs = await renderThumbnails(ctx, batch.map((i) => i.spec), opts.dir, from);
      const judge = await judgeThumbnails(ctx, titles.map((t) => t.title), thumbs, opts.about(batch.map((i) => i.spec)), label + pass);
      if (from === 0) judged = judge;
      thumbs.forEach((thumb, i) => drawn.push({ ...batch[i]!, thumb, look: judge?.looks.find((l) => l.thumbnail === i + 1) ?? null }));
      for (const t of judge?.titles ?? []) if (t.misleads && titles[t.title - 1]) untrue.set(titles[t.title - 1]!.title, t.misleads);
      for (const p of judge?.pairs ?? []) if (titles[p.title - 1] && thumbs[p.thumbnail - 1]) suggested.push({ title: titles[p.title - 1]!.title, thumb: from + p.thumbnail - 1 });
      batch = (judge?.looks ?? []).flatMap((l) => {
        const idea = batch[l.thumbnail - 1];
        const next = idea && corrected(idea.spec, l.fix, opts.claims);
        return next ? [{ key: idea.key, spec: next }] : [];
      });
    }
    return suggested;
  };
  const honest = (p: { title: string; thumb: number }) => !untrue.has(p.title) && !drawn[p.thumb]!.look?.misleads;
  /** Every honest picture with the title written for it, the judge's pairs, and then the best title with each picture. */
  const pairUp = (from: number, titles: RankedTitle[], suggested: { title: string; thumb: number }[], most: number) => {
    const out: { title: string; thumb: number }[] = [];
    const add = (title: string | undefined, thumb: number) => {
      if (title && out.length < most && honest({ title, thumb }) && !out.some((p) => p.title === title && p.thumb === thumb)) out.push({ title, thumb });
    };
    const mine = drawn.map((d, i) => ({ d, i })).slice(from);
    const usable = titles.filter((t) => !untrue.has(t.title));
    for (const { d, i } of mine) add((usable.find((t) => t.key === d.key) ?? usable[0])?.title, i);
    for (const s of suggested) add(s.title, s.thumb);
    for (const n of [0, 1]) for (const { i } of mine) add(usable[n]?.title, i);
    return out;
  };
  const rank = async (pairs: { title: string; thumb: number }[], label: string, seed?: number, rounds?: number): Promise<{ results: PairResult[]; rivals: (number | null)[] } | null> => {
    const p = await packagePanel(ctx, pairs.map((x) => ({ title: x.title, file: drawn[x.thumb]!.thumb.file })), real, label, seed, rounds);
    return p && { results: pairs.map((x, i) => ({ ...x, ...p.ours[i]! })).sort((a, b) => b.place - a.place), rivals: p.rivals };
  };

  const first = await enter(opts.ideas, opts.titles, "");
  let ranked = await rank(pairUp(0, opts.titles, first, MOST_PAIRS), "");
  if (ranked) {
    try {
      const next = await opts.again(await report(ctx, ranked, real, (i) => drawn[i]!.thumb));
      if (next?.ideas.length && next.titles.length) {
        const from = drawn.length;
        const suggested = await enter(next.ideas, next.titles, " 2");
        // The old best have to win again, against the new ones and in new company.
        const keep = ranked.results.slice(0, 8);
        const final = await rank([...keep.map(({ title, thumb }) => ({ title, thumb })).filter(honest), ...pairUp(from, [...next.titles, { title: keep[0]!.title, key: "" }], suggested, MOST_PAIRS - keep.length)], " 2");
        if (final) ranked = final;
      }
    } catch (e) {
      if (stopsTheRun(e)) throw e;
      log.warn(`package: no second round (${(e as Error).message.slice(0, 160)})`);
    }
  }
  // The best of many is partly the luckiest: the finalists are ranked once more in new company. Both rankings
  // choose, and only the new one says how a pair compares with real videos.
  const finalists = ranked && finalistsOf(ranked.results.filter(honest), (i) => drawn[i]!.key);
  if (ranked && finalists && finalists.length > 1) {
    const again = await rank(finalists.map(({ title, thumb }) => ({ title, thumb })), " final", 1009, FINAL_ROUNDS).catch((e: unknown) => {
      if (stopsTheRun(e)) throw e;
      return null;
    });
    if (again) {
      const fresh = again.results.map((r) => ({ ...r, place: (r.place + finalists.find((f) => f.title === r.title && f.thumb === r.thumb)!.place) / 2 }));
      ranked = { ...ranked, results: [...fresh, ...ranked.results.filter((r) => !fresh.some((f) => f.title === r.title && f.thumb === r.thumb))] };
      finalists.splice(0, finalists.length, ...fresh);
    }
  }
  const thumbs = drawn.map((d) => d.thumb);
  const looks = drawn.flatMap((d) => (d.look ? [{ ...d.look, file: d.thumb.file }] : []));
  const results = ranked?.results ?? [];
  const best = bestPairs(finalists ?? [], (i) => drawn[i]!.key, results.filter((r) => honest(r) && !finalists?.includes(r)));
  // With nobody to rank them, the judge's own order counts.
  const pairs = best.length
    ? best.map(({ title, thumb, beats }) => ({ title, thumb, beats }))
    : choosePairs(opts.titles.filter((t) => !untrue.has(t.title)).map((t) => ({ title: t.title, thumbnail: drawn.findIndex((d) => d.key === t.key) + 1 })), thumbs, judged && { looks: drawn.flatMap((d, i) => (d.look ? [{ ...d.look, thumbnail: i + 1 }] : [])), pairs: [] }).map((p) => ({ ...p, beats: null }));
  return { thumbs, pairs, results, looks, untrue: [...untrue].map(([title, why]) => ({ title, why })) };
}

/** What the packager sees before its second round: its best and worst, and the real videos that beat its best. */
async function report(ctx: StageContext, ranked: { results: PairResult[]; rivals: (number | null)[] }, real: Rival[], thumb: (i: number) => DrawnThumb): Promise<ContentPart[]> {
  const picture = async (file: string): Promise<ContentPart[]> => {
    const base64 = await small(file, PANEL_PX).catch(() => null);
    return base64 ? [{ type: "image", mediaType: "image/jpeg", base64 }] : [];
  };
  const mine = async (r: PairResult): Promise<ContentPart[]> => [{ type: "text", text: `"${r.title}"${r.beats === null ? "" : `: put above ${r.beats}% of the real ones`}` }, ...(await picture(ctx.store.path(thumb(r.thumb).file)))];
  const best = ranked.results[0]!;
  const above = real.map((r, i) => ({ r, p: ranked.rivals[i] ?? 0 })).filter((x) => x.p > best.place).sort((a, b) => b.p - a.p).slice(0, 5);
  const top = ranked.results.slice(0, 4);
  const low = ranked.results.slice(4).slice(-3);
  return [
    { type: "text", text: "Your best pairs, best first:" }, ...(await Promise.all(top.map(mine))).flat(),
    ...(low.length ? [{ type: "text" as const, text: "Your worst:" }, ...(await Promise.all(low.map(mine))).flat()] : []),
    ...(above.length ? [{ type: "text" as const, text: "Real videos put above your best:" }, ...(await Promise.all(above.map(async ({ r }): Promise<ContentPart[]> => [{ type: "text", text: `"${r.title}"` }, ...(await picture(r.file))]))).flat()] : []),
  ];
}
