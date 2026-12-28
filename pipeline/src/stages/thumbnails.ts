// Thumbnails: the film's own photographs that could carry one, the drawing of each idea, and a look at
// the drawn pictures at the size people meet them, before three title-and-thumbnail pairs are chosen.
// Why it works this way: research_notes/"YouTube discovery"/title_thumbnail_study_2026-12.md.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { untracedNumbers } from "../checks/numbers";
import { filmShots, madeScenes, pictureLedger } from "../core/film";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { imageSize } from "../core/image-size";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import type { ContentPart } from "../ports/llm";
import { ThumbnailJudgeLlm, type LedgerEntry, type Staged, type ThumbnailJudge } from "../schemas";
import { findBlender } from "../adapters/blender";
import type { Studio } from "../adapters/scene-studio";
import { stagedProblem } from "../checks/staged";
import { sha256 } from "../core/store";
import { forgetModels, modelCredits, sceneMaker } from "./staged";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");

/** The most ideas drawn for one film. */
export const MAX_IDEAS = 10;
/** The width of a suggested video beside the player on a computer: the smallest place a thumbnail has to work. */
const SIDEBAR_PX = 246;
/** Photographs shown to the packager. */
const MAX_PHOTOS = 30;

export interface FilmPhoto {
  file: string;
  says: string;
  focus: { x: number; y: number };
  /** How much of the picture's height the subject takes, when somebody has judged it. */
  subject: number | null;
  width: number;
  height: number;
}

/** Photographs in the film that can carry a thumbnail: real and large. A tall one can still be cropped to its subject. */
export function thumbnailPhotos(ctx: StageContext): Map<string, FilmPhoto> {
  const { store } = ctx;
  const out = new Map<string, FilmPhoto>();
  if (!store.has("shots.json")) return out;
  const ledger = new Map(pictureLedger(store).map((e) => [e.id, e]));
  const files = new Set<string>();
  for (const s of filmShots(store)) {
    const e = ledger.get(s.assets[0] ?? "");
    if (e?.kind !== "photo" || !e.file || files.has(e.file) || !store.has(e.file)) continue;
    const size = imageSize(fs.readFileSync(store.path(e.file)));
    if (!size || size.width < 1000 || size.height < 640) continue;
    files.add(e.file);
    out.set(s.id, { file: e.file, says: `${s.caption ?? s.photoQuery ?? ""} (${e.attribution ?? e.license})`, focus: s.focus ?? { x: 0.5, y: 0.45 }, subject: s.subject ?? null, ...size });
  }
  return out;
}

/** The photographs as pictures the packager can look at, small enough to send together. */
export async function showPhotos(ctx: StageContext, photos: Map<string, FilmPhoto>): Promise<ContentPart[]> {
  const list = [...photos].slice(0, MAX_PHOTOS);
  const parts = await Promise.all(list.map(async ([id, p]): Promise<ContentPart[]> => {
    const base64 = await small(ctx.store.path(p.file), 480).catch(() => null);
    return base64 ? [{ type: "text", text: `Photograph ${id}: ${p.says}` }, { type: "image", mediaType: "image/jpeg", base64 }] : [];
  }));
  return parts.flat();
}

let n = 0;
export async function small(file: string, width: number): Promise<string> {
  const out = path.join(os.tmpdir(), `thumb-${process.pid}-${n++}.jpg`);
  try {
    await ffmpeg(["-i", file, "-vf", `scale=${width}:-2`, "-frames:v", "1", "-q:v", "3", out]);
    return fs.readFileSync(out).toString("base64");
  } finally {
    fs.rmSync(out, { force: true });
  }
}

export interface ThumbSpec {
  words: string;
  display: string | null;
  claim?: string | null;
  style: string;
  photos?: { file: string; width: number; height: number; focus: { x: number; y: number }; subject: number; wide?: number }[];
  label?: string | null;
  labels?: string[];
  spotlight?: boolean;
  /** Tutorials: the screenshot. */
  image?: string | null;
  tool?: string;
  thing?: string | null;
  mark?: string | null;
  /** Words on small cards, or right across the picture. */
  type?: "boxes" | "headline";
  accent?: string | null;
}

/** An "object" thumbnail shows its cut-out, or the video's 3D scene; with neither, the number. */
export const thumbnailProps = (s: ThumbSpec, image: string | null, seed: string, srcs: string[] = []) => ({
  words: s.words,
  display: s.display,
  tool: s.tool ?? "",
  style: s.style === "object" && !image && !s.thing ? "number" : s.style,
  thing: s.thing ?? null,
  mark: s.mark ?? "none",
  type: s.type ?? "boxes",
  accent: s.accent ?? null,
  label: s.label ?? null,
  labels: s.labels ?? [],
  spotlight: s.spotlight ?? false,
  pics: (s.photos ?? []).map((p, i) => ({ src: srcs[i] ?? p.file, width: p.width, height: p.height, focus: p.focus, subject: p.subject, wide: p.wide })),
  image,
  seed,
});

/** A big number may only stand beside a 3D scene that draws that very number: this year's total over 2021's stacks is a false picture. */
export const sceneFits = (claim: string | null | undefined, drawn: string[]) => !claim || drawn.includes(claim);

/** Builds the ideas that ask for a scene of their own, and returns each as a picture the layouts can crop. `n`: the idea's number. */
export async function buildThumbScenes(ctx: StageContext, ideas: { n: number; idea: string; staged: Staged }[], studio: Studio | null = null): Promise<{ pictures: Map<number, NonNullable<ThumbSpec["photos"]>[number]>; credits: LedgerEntry[] }> {
  const { store, config } = ctx;
  const pictures = new Map<number, NonNullable<ThumbSpec["photos"]>[number]>();
  const credits: LedgerEntry[] = [];
  const bin = studio ? { command: "none", detached: false } : config.blender.enabled ? findBlender(config.blender.command) : null;
  const usable = ideas.filter((x) => {
    const why = stagedProblem(x.staged);
    if (why) log.warn(`thumbnail ${x.n}: the scene can't be built: ${why}`);
    return !why;
  }).slice(0, config.blender.maxThumbnails);
  if (!bin || !usable.length) return { pictures, credits };
  try {
    const maker = sceneMaker(ctx, bin, studio ?? undefined);
    const known = await maker.cast(usable.map((x) => x.staged));
    await maker.people(usable.map((x) => x.staged));
    for (const x of usable) {
      // One moment, framed wide enough for the layout to crop, and lit like the film's own scenes.
      const opts = { frames: 1, fps: 30, width: 1920, height: 1080, seed: parseInt(sha256(store.id + x.n).slice(0, 6), 16) };
      const tested = await maker.test({ id: `thumbnail-${x.n}`, staged: { ...x.staged, camera: { ...x.staged.camera, move: "static" } }, about: `A YouTube thumbnail, seen small. The idea: ${x.idea}. Words are laid over it later: judge only the picture. It needs one large subject that is understood in half a second.`, opts }, known);
      const file = `package/scenes/${x.n}.png`;
      const report = tested && (await maker.picture(tested, store.path(file)));
      if (!report) continue;
      const s = report.subject ?? { x: 0.5, y: 0.5, width: 0.6, height: 0.7 };
      pictures.set(x.n, { file, width: 1920, height: 1080, focus: { x: unit(s.x), y: unit(s.y) }, subject: unit(s.height), wide: unit(s.width) });
      credits.push(...modelCredits(report.used, new Date().toISOString().slice(0, 10), config.blender.look));
    }
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    // The other ideas still make thumbnails.
    log.warn(`thumbnails: no scenes from Blender: ${(e as Error).message.slice(0, 200)}`);
  } finally {
    forgetModels(ctx.store);
  }
  return { pictures, credits };
}

export interface DrawnThumb {
  file: string;
  words: string;
  display: string | null;
  style: string;
}

/** Draws each idea to `<dir>/<n>.png`. Bundling takes far longer than drawing, so it's done once for them all. */
export async function renderThumbnails(ctx: StageContext, specs: ThumbSpec[], dir: string, from = 0): Promise<DrawnThumb[]> {
  const { store } = ctx;
  const pub = store.path("render-public");
  fs.rmSync(pub, { recursive: true, force: true });
  fs.mkdirSync(pub, { recursive: true });
  // A still of the Blender scene, if the video has one, for the "object" thumbnail.
  let image: string | null = null;
  const made = madeScenes(store); // those are places and things, not the chart this picture is taken from
  const [scene, clip] = Object.entries(store.has("scenes3d/index.json") ? store.readJson<Record<string, string>>("scenes3d/index.json") : {}).find(([id]) => !made[id]) ?? [];
  const drawn = scene && store.has("shots.json") ? (filmShots(store).find((s) => s.id === scene)?.claims ?? []) : [];
  if (clip && specs.some((s) => s.style === "object" && !s.thing)) {
    await ffmpeg(["-sseof", "-0.5", "-i", store.path(clip), "-frames:v", "1", "-c:v", "png", path.join(pub, "scene.png")]);
    image = "scene.png";
  }
  // Every image goes into the public folder before bundling: the bundle serves only what's there then.
  const put = (file: string) => {
    const name = `pic-${file.replace(/[^\w.]+/g, "-")}`;
    fs.copyFileSync(store.path(file), path.join(pub, name));
    return name;
  };
  const images = specs.map((s) => (s.image && store.has(s.image) ? put(s.image) : sceneFits(s.claim, drawn) ? image : null));
  const srcs = specs.map((s) => (s.photos ?? []).map((p) => put(p.file)));
  const { bundle } = await import("@remotion/bundler");
  const { openBrowser, renderStill, selectComposition } = await import("@remotion/renderer");
  await prepareRenderBrowser(ctx.config);
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
  fs.mkdirSync(store.path(dir), { recursive: true });
  // One browser for all of them, three pictures at a time: opening one for each picture took 13 seconds a piece.
  const browser = await openBrowser("chrome", { chromiumOptions: CHROMIUM_OPTIONS });
  const out: DrawnThumb[] = [];
  try {
    const composition = await selectComposition({ serveUrl, id: "Thumbnail", chromiumOptions: CHROMIUM_OPTIONS, puppeteerInstance: browser });
    const draw = async (i: number) => {
      const s = specs[i]!;
      const props = thumbnailProps(s, images[i] ?? null, `${store.id}-${i}`, srcs[i]);
      const file = `${dir}/${from + i + 1}.png`;
      await renderStill({ serveUrl, composition: { ...composition, props }, inputProps: props, output: store.path(file), imageFormat: "png", chromiumOptions: CHROMIUM_OPTIONS, puppeteerInstance: browser });
      out[i] = { file, words: s.words, display: s.display, style: props.style };
    };
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, specs.length) }, async () => {
      while (next < specs.length) await draw(next++);
    }));
  } finally {
    await browser.close({ silent: true });
  }
  fs.rmSync(pub, { recursive: true, force: true });
  return out;
}

const content = (s: string) => new Set(s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}$%.]+/gu, " ").trim().split(" ").filter((w) => w.length > 2));

/** The words on the picture say again what the title beside it already says: the space is wasted. */
export function echoes(words: string, title: string): boolean {
  const w = [...content(words)];
  const t = content(title);
  return w.length > 0 && w.every((x) => t.has(x));
}

export interface Pair {
  title: string;
  /** Index into the drawn thumbnails. */
  thumb: number;
}

/**
 * Three pairs for the upload and YouTube's test, best first. The judge's order counts; code refuses pairs
 * whose picture misleads or repeats the title, and never uses a title or a picture twice. What is still
 * missing is filled from the ranked titles, each with the picture it was written for where that is free.
 */
export function choosePairs(ranked: { title: string; thumbnail: number }[], thumbs: { words: string }[], judge: Pick<ThumbnailJudge, "looks" | "pairs"> | null): Pair[] {
  const banned = new Set((judge?.looks ?? []).filter((l) => l.misleads).map((l) => l.thumbnail - 1));
  const usable = thumbs.map((_, i) => i).filter((i) => !banned.has(i));
  const out: Pair[] = [];
  const free = (i: number) => usable.includes(i) && !out.some((p) => p.thumb === i);
  const add = (title: string, thumb: number) => {
    if (out.length < 3 && free(thumb) && !out.some((p) => p.title === title)) out.push({ title, thumb });
  };
  for (const p of judge?.pairs ?? []) {
    const t = ranked[p.title - 1];
    if (t && thumbs[p.thumbnail - 1] && !echoes(thumbs[p.thumbnail - 1]!.words, t.title)) add(t.title, p.thumbnail - 1);
  }
  const score = new Map((judge?.looks ?? []).map((l) => [l.thumbnail - 1, l.score]));
  const best = [...usable].sort((a, b) => (score.get(b) ?? 5) - (score.get(a) ?? 5));
  for (const t of ranked) {
    const own = t.thumbnail - 1;
    if (out.some((p) => p.title === t.title)) continue;
    const pick = free(own) && !echoes(thumbs[own]!.words, t.title) ? own : (best.find((i) => free(i) && !echoes(thumbs[i]!.words, t.title)) ?? best.find(free));
    if (pick !== undefined) add(t.title, pick);
  }
  return out;
}

/** The judge's corrections to one idea, if they are allowed: no new facts, no more words than fit. */
export function corrected(spec: ThumbSpec, fix: ThumbnailJudge["looks"][number]["fix"], claims: Parameters<typeof untracedNumbers>[1]): ThumbSpec | null {
  if (!fix) return null;
  const next: ThumbSpec = { ...spec };
  if (fix.words !== null && fix.words.split(/\s+/).filter(Boolean).length <= 5 && !untracedNumbers(fix.words, claims).length) next.words = fix.words.trim();
  if (fix.dropFigure) next.display = null;
  if (fix.dropLabel) next.label = null;
  if (fix.mark) next.mark = fix.mark;
  if (fix.type) next.type = fix.type;
  if (fix.spotlight !== null) next.spotlight = fix.spotlight;
  const main = spec.photos?.[0];
  if (main && fix.subject) next.photos = [{ ...main, focus: { x: unit(fix.subject.x), y: unit(fix.subject.y) }, subject: unit(fix.subject.height), wide: unit(fix.subject.width) }, ...spec.photos!.slice(1)];
  return JSON.stringify(next) === JSON.stringify(spec) ? null : next;
}

export const unit = (v: number) => Math.max(0.05, Math.min(0.95, v));

/** Looks at the drawn thumbnails beside the titles, as a stranger would meet them. Null when the look couldn't be had. */
export async function judgeThumbnails(ctx: StageContext, titles: string[], thumbs: DrawnThumb[], about: string, round: string): Promise<ThumbnailJudge | null> {
  try {
    const pictures = await Promise.all(thumbs.map((t) => Promise.all([small(ctx.store.path(t.file), SIDEBAR_PX), small(ctx.store.path(t.file), 640)])));
    const image = (base64: string): ContentPart => ({ type: "image", mediaType: "image/jpeg", base64 });
    return await ctx.llm.json({
      role: "packager",
      label: `package.judge${round}`,
      system: loadPrompt(ctx.root, "thumbnail-judge").text,
      input: [
        { type: "text", text: "First, each thumbnail at the size it has beside another video:" },
        ...pictures.flatMap(([tiny], i): ContentPart[] => [{ type: "text", text: `Thumbnail ${i + 1}, small` }, image(tiny)]),
        { type: "text", text: "The same thumbnails, larger, to find what is wrong with them:" },
        ...pictures.flatMap(([, large], i): ContentPart[] => [{ type: "text", text: `Thumbnail ${i + 1}, large` }, image(large)]),
        { type: "text", text: `The titles:\n${titles.map((t, i) => `${i + 1}. ${t}`).join("\n")}` },
        { type: "text", text: `Only now, what the film really shows, for judging whether a picture or title misleads:\n${about}` },
      ],
      output: { name: "thumbnail_judge", schema: ThumbnailJudgeLlm },
    });
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    log.warn(`package: nobody looked at the thumbnails (${(e as Error).message.slice(0, 200)}); using the packager's own order`);
    return null;
  }
}
