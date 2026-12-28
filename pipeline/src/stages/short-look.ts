// The pictures of a Short, made for an upright phone. The model plans a shot list of its own; code checks it
// against the clock and the claims, finds or builds every picture, has the frames looked at, and puts them
// in time for each cut. Nothing of the long film's wide frame is reused but its people, rooms and photographs.
import fs from "node:fs";
import path from "node:path";
import type { ShortProps, ShortShotProps } from "../../render/Short";
import type { TallPicture } from "../../render/shots/TallShots";
import { TONES, type Tone } from "../../render/palette";
import { findBlender } from "../adapters/blender";
import type { Studio } from "../adapters/scene-studio";
import type { SfxEvent } from "../audio/mix";
import { WHOOSH_PEAK } from "../audio/sfx";
import { formatValue } from "../checks/format";
import { lookWords } from "../checks/look";
import type { insightClaims } from "../checks/insight";
import { captionPhrases, closingFrom, EARLY_MS, lookId, lookProblems, PACE, phraseIn, timeLook, type LookRules, type SpokenAt, type TimedShot } from "../checks/short-look";
import { findAnchor } from "../checks/visual";
import { filmShots, looksReal, pictureLedger } from "../core/film";
import { imageSize } from "../core/image-size";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { ffmpeg, probeVideo } from "../core/media";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { cached } from "../core/util";
import { locate, shapeOf, type Located } from "../data/gazetteer";
import { mercator } from "../adapters/aerial";
import { numberAt } from "../direct";
import type { ContentPart } from "../ports/llm";
import { DossierSchema, ShortJudgeLlm, ShortLookLlm, type Dossier, type LedgerEntry, type Shot, type ShortShot } from "../schemas";
import { pictureDesk, usedBy, type Sources } from "./assets";
import { screenCredit, tagFor } from "./render";
import { ownClip, tableau } from "./scenes3d";
import { forgetModels, modelCredits, sceneLabel, sceneMaker, type SceneItem, type TestedScene } from "./staged";

export type CutName = "youtube" | "long";
/** One cut's voice: every word with its time. */
export interface Spoken {
  name: CutName;
  words: SpokenAt[];
  totalMs: number;
}
type Listed = { id: string; shot: ShortShot };

/** What a shot shows, once it has been found or built. */
export interface Made {
  picture: TallPicture;
  /** The words of the small print. */
  credit: string;
  /** Files for the render: from the film's folder, under the name the picture asks for. */
  files: { from: string; to: string }[];
  entries: LedgerEntry[];
  /** Looks like something that happened, though it was made. */
  lifelike?: boolean;
}

/** After the last word the picture runs on this long, and starts again. */
export const TAIL_MS = 380;
const endOf = (c: Spoken) => c.totalMs + TAIL_MS;
/** One light for a whole Short, another for the next. */
const LIGHTS: Tone[] = ["ember", "steel", "verdigris"];
const TRIES = 3;
/** Pixels across the upright strip of a wide picture. Less than this shows as a blur on a phone. */
const LEAST_STRIP = 560;

interface FilmPicture {
  id: string;
  kind: "photo" | "footage";
  what: string;
  file: string;
  aspect: number;
  focus: { x: number; y: number };
  entry: LedgerEntry;
  frames: number;
}

/** Photographs and clips of the long film that are large enough for a strip of them to fill a phone. */
export async function filmPictures(ctx: StageContext): Promise<FilmPicture[]> {
  const { store } = ctx;
  if (!store.has("shots.json")) return []; // Shorts with no film
  const ledger = new Map(pictureLedger(store).map((e) => [e.id, e]));
  const out = new Map<string, FilmPicture>();
  for (const s of filmShots(store)) {
    if (s.type !== "photo" && s.type !== "footage") continue;
    const entry = s.assets.map((a) => ledger.get(a)).find((e) => e && (e.kind === "photo" || e.kind === "stock") && e.file && store.has(e.file));
    if (!entry || out.has(entry.id)) continue;
    const file = entry.file!;
    let size: { width: number; height: number; seconds?: number } | null;
    try {
      size = entry.kind === "photo" ? imageSize(fs.readFileSync(store.path(file))) : await probeVideo(store.path(file));
    } catch {
      continue;
    }
    if (!size?.width || Math.min(size.width, (size.height * 9) / 16) < LEAST_STRIP) continue;
    out.set(entry.id, { id: s.id, kind: entry.kind === "photo" ? "photo" : "footage", what: s.caption ?? s.photoQuery ?? s.heading ?? "", file, aspect: size.width / size.height, focus: s.focus ?? { x: 0.5, y: 0.5 }, entry, frames: Math.floor((size.seconds ?? 0) * ctx.config.render.fps) });
  }
  return [...out.values()];
}

const shapeName = (aspect: number) => (aspect < 0.8 ? "upright" : aspect < 1.2 ? "square" : "wide");

/** What the voice says from here on, for whoever looks for a picture of it. */
const heard = (c: Spoken, from: number, to: number) => c.words.filter((w) => w.startMs + EARLY_MS >= from && w.startMs + EARLY_MS < to).map((w) => w.text).join(" ");

export interface LookInput {
  n: number;
  dir: string;
  segments: { id: string; text: string; cut: "both" | "long" }[];
  cuts: Spoken[];
  /** Claims the film worked out itself. */
  own: ReturnType<typeof insightClaims>;
  /** What the first pictures of the other Shorts show. */
  openings: string[];
}

const briefly = (s: ShortShot) => s.scene ? [s.scene.people.map((p) => p.who).join(" and "), s.scene.things.map((t) => t.id).join(", "), s.scene.room?.name ?? s.scene.place].filter(Boolean).join("; ") : (s.caption ?? s.photoQuery ?? s.film ?? s.kind);
export const openingOf = (shots: Listed[]) => (shots[0] ? briefly(shots[0].shot) : "");

/** Can 3D scenes be made here? */
const engine = (ctx: StageContext, studio: Studio | null) => {
  const b = ctx.config.blender;
  if (!b.enabled || b.maxScenes < 1 || b.shortScenes < 1) return null;
  return studio ? { command: "none", detached: false } : findBlender(b.command);
};

/** The shot list, asked for again until it keeps the rules. What still can't be shown after that is left out: the shot before it runs on. */
export async function planLook(ctx: StageContext, w: LookInput, film: FilmPicture[], studio: Studio | null): Promise<Listed[]> {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const scenes = engine(ctx, studio) ? config.blender.shortScenes : 0;
  const rules: LookRules = { claims: new Map(dossier.claims.map((c) => [c.id, c])), own: w.own.map((c) => c.value), film: new Set(film.map((f) => f.id)), scenes, segments: w.segments.map((s) => s.id) };
  const moments = [...new Map((store.has("shots.json") ? filmShots(store) : []).flatMap((s) => (s.type === "staged" && s.staged ? [[tableau(store.id, s.staged), s.staged] as const] : []))).values()];
  const long = w.cuts.find((c) => c.name === "long")!;
  const system = loadPrompt(ctx.root, "shorts-pictures", {
    ...lookWords(config.blender.look),
    longest: PACE.longest,
    average: PACE.average,
    words: Math.round((long.words.length / (long.totalMs / 1000)) * 2.6),
    scenes: scenes ? `plan ${Math.min(4, scenes)} to ${scenes} of them` : "none can be built for this one, so don't use this kind",
    staged: scenes ? loadPrompt(ctx.root, "staged-scenes", { maxScenes: scenes, aim: Math.min(5, scenes), ...lookWords(config.blender.look) }).text : "(no scenes this time)",
    moments: moments.length ? moments.map((m) => JSON.stringify(m)).join("\n") : "(none)",
    pictures: film.length ? film.map((f) => `${f.id} | ${f.kind} | ${f.what} | ${shapeName(f.aspect)}`).join("\n") : "(none)",
    claims: dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.value ?? ""}${c.unit ? ` ${c.unit}` : ""} | ${c.text} | "${c.quote.replace(/\s+/g, " ").slice(0, 400)}"`).join("\n"),
  }).text;
  const time = new Map(w.segments.map((s) => [s.id, long.words.filter((x) => x.paragraph === s.id)]));
  const brief = [
    "The Short, by segment:",
    ...w.segments.map((s) => `${s.id} (${s.cut === "both" ? "in both cuts" : "long cut only"}, ${(((time.get(s.id)!.at(-1)?.endMs ?? 0) - (time.get(s.id)![0]?.startMs ?? 0)) / 1000).toFixed(1)} s): ${s.text}`),
    `\nIn all ${(long.totalMs / 1000).toFixed(0)} seconds, so at least ${Math.ceil(long.totalMs / 1000 / PACE.average)} pictures; ${Math.ceil(long.totalMs / 1000 / 2.7)} would be about right.`,
    ...(w.openings.length ? [`Other Shorts of this film open on: ${w.openings.join("; ")}. Open on something else.`] : []),
  ].join("\n");
  const inOrder = (list: ShortShot[]): Listed[] => {
    const words = long.words.map((x, i) => ({ text: x.text, paragraph: x.paragraph, index: i }));
    const at = (s: ShortShot) => findAnchor(words, s.segment, s.anchor);
    return list.map((s, i) => ({ s, i, at: at(s) })).sort((a, b) => (a.at < 0 || b.at < 0 ? a.i - b.i : a.at - b.at)).map(({ s }, i) => ({ id: lookId(w.n, i), shot: s }));
  };
  return cached(store, `${w.dir}/plan.json`, [system, brief], async () => {
    let best: { shots: Listed[]; faults: number } | null = null;
    let feedback = "";
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const out = await ctx.llm.json({
        role: "visual_planner",
        label: `shorts.pictures ${w.n}${attempt > 1 ? ` (revision ${attempt - 1})` : ""}`,
        system,
        input: [{ type: "text", text: feedback ? `${brief}\n\nYour last list:\n${JSON.stringify(best!.shots.map((s) => ({ id: s.id, ...s.shot })))}\n\nPut this right, and give the whole list again:\n${feedback}` : brief }],
        output: { name: "short_look", schema: ShortLookLlm },
      });
      const shots = inOrder(out.shots);
      const problems = lookProblems(shots, timed(w.cuts, shots), long.words, rules);
      const list = [...[...problems.broken].map(([id, why]) => `${id} (${shots.find((s) => s.id === id)!.shot.anchor}): ${why}`), ...problems.rules];
      // A list that needs repairs is still better than the next one if that has more of them.
      if (!best || problems.broken.size * 3 + problems.rules.length <= best.faults) best = { shots, faults: problems.broken.size * 3 + problems.rules.length };
      if (!list.length) break;
      log.info(`shorts ${w.n}: pictures, draft ${attempt}: ${list.length} thing(s) to put right: ${list.slice(0, 4).join("; ").slice(0, 400)}`);
      feedback = lookProblems(best.shots, timed(w.cuts, best.shots), long.words, rules).rules.concat([...lookProblems(best.shots, [], long.words, rules).broken].map(([id, why]) => `${id}: ${why}`)).map((x) => `- ${x}`).join("\n");
    }
    const { broken } = lookProblems(best!.shots, [], long.words, rules);
    if (broken.size) log.warn(`shorts ${w.n}: ${broken.size} picture(s) can't be shown and are left out: ${[...broken.values()].join("; ").slice(0, 400)}`);
    const kept = best!.shots.filter((s) => !broken.has(s.id));
    // More scenes than allowed: the last ones become the real thing in a photograph.
    let built = 0;
    return kept.map((s) => (s.shot.kind === "scene" && ++built > scenes ? { ...s, shot: { ...s.shot, kind: "photo" as const, scene: null } } : s)).filter((s) => s.shot.kind !== "photo" || s.shot.photoQuery);
  });
}

const timed = (cuts: Spoken[], shots: Listed[]): { name: CutName; shots: TimedShot[] }[] =>
  cuts.map((c) => ({ name: c.name, shots: timeLook(shots.filter((s) => c.words.some((w) => w.paragraph === s.shot.segment)), c.words, endOf(c)) }));

/** The longest a shot is on screen in any cut, with what is heard over it there. */
function moment(cuts: Spoken[], shots: Listed[], id: string): { seconds: number; narration: string } {
  const all = timed(cuts, shots).flatMap((c, i) => c.shots.filter((s) => s.id === id).map((s) => ({ seconds: (s.endMs - s.startMs) / 1000, narration: heard(cuts[i]!, s.startMs, s.endMs) })));
  return all.sort((a, b) => b.seconds - a.seconds)[0] ?? { seconds: 0, narration: "" };
}
/** The opening comes back at the end: how long, at most. */
const closing = (cuts: Spoken[]) => Math.max(...cuts.map((c) => (endOf(c) - closingFrom(c.words, endOf(c)) + EARLY_MS) / 1000));

export interface Look {
  shots: Listed[];
  made: Map<string, Made>;
  /** Pictures found for this Short, not to be used again in another film. */
  fingerprints: string[];
}

/** Finds and builds every picture of a Short. `still` draws frames of it, for the look at the whole before the scenes are filmed. */
export async function makeLook(ctx: StageContext, w: LookInput, sources: Sources, studio: Studio | null, taken: LedgerEntry[], still: (made: { shots: Listed[]; made: Map<string, Made> }, ids: string[]) => Promise<Map<string, string>>, onProgress: (share: number) => void): Promise<Look> {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const today = new Date().toISOString().slice(0, 10);
  const film = await filmPictures(ctx);
  let shots = await planLook(ctx, w, film, studio);
  const byFilm = new Map(film.map((f) => [f.id, f]));
  const made = new Map<string, Made>();
  const desk = pictureDesk(ctx, sources, (s) => {
    const id = s.id.replace(/r\d*$/, "");
    const m = moment(w.cuts, shots, id);
    // The opening clip also runs up to its own first frame at the end.
    return { ...m, seconds: m.seconds + (id === shots[0]?.id ? closing(w.cuts) : 0), upright: true };
  }, [...(store.has("shots.json") ? pictureLedger(store) : []), ...taken].flatMap(usedBy));
  let done = 0;
  const step = () => onProgress(Math.min(1, ++done / (shots.length + scenes.length * 9 + 1)));
  const scenes = shots.filter((s) => s.shot.kind === "scene");

  /** A photograph or clip from the archives, for a shot of any kind that has a search. */
  const found = async (id: string, s: ShortShot, kind: "photo" | "footage"): Promise<Made | null> => {
    if (!s.photoQuery) return null;
    const got = await desk.picture({ id, type: kind, photoQuery: s.photoQuery, caption: s.caption, heading: null, claims: [], assets: [], returnsTo: null } as unknown as Shot, []);
    const entry = got && desk.entries.find((e) => e.id === got.assets[0]);
    return entry ? shown(ctx, entry, got.focus ?? { x: 0.5, y: 0.5 }) : null;
  };
  const make = async ({ id, shot }: Listed): Promise<Made | null> => {
    switch (shot.kind) {
      case "scene":
        return null;
      case "film": {
        const f = byFilm.get(shot.film!)!;
        return shown(ctx, f.entry, shot.focus ?? f.focus);
      }
      case "photo":
      case "footage":
        return found(id, shot, shot.kind);
      case "map":
        return mapOf(ctx, id, shot, sources, today);
      case "paper":
        return paperOf(shot, dossier);
      case "compare":
        return { picture: { kind: "compare", bars: shot.compare.map((b) => { const c = dossier.claims.find((x) => x.id === b.claim)!; return { display: formatValue(c.value!, c.unit), label: b.label, value: inBase(c.value!, c.unit) }; }) }, credit: "", files: [], entries: [] };
    }
  };
  /** Nothing was found: a figure or a name stands in the dark room by itself; anything else makes way for the shot before it. */
  const without = ({ id, shot }: Listed) => {
    if (shot.figure) made.set(id, { picture: { kind: "room" }, credit: "", files: [], entries: [] });
    else log.info(`shorts ${w.n}: ${id} has no picture (${briefly(shot).slice(0, 80)}); the one before it runs on`);
  };
  for (const s of shots) {
    if (s.shot.kind !== "scene") {
      const m = await make(s);
      if (m) made.set(s.id, m);
      else without(s);
    }
    step();
  }

  // The scenes, tested in quick pictures; filmed further down, once it is certain what is shown and for how long.
  const tested = new Map<string, TestedScene>();
  const bin = scenes.length ? engine(ctx, studio) : null;
  try {
    const maker = bin ? sceneMaker(ctx, bin, studio ?? undefined) : null;
    if (maker) {
      const fps = config.render.fps;
      // The size of the phone itself; the planner's cost is in the frames, and these are few.
      const optsFor = (s: Listed) => {
        const sec = Math.max(moment(w.cuts, shots, s.id).seconds, s.id === shots[0]?.id ? closing(w.cuts) : 0);
        return { frames: Math.ceil(sec * fps) + 4, fps, width: 1080, height: 1920, seed: tableau(store.id, s.shot.scene!), look: config.blender.look };
      };
      const file = `${w.dir}/scenes.json`;
      const saved = store.has(file) ? store.readJson<Record<string, { key: string; tested: TestedScene }>>(file) : {};
      let known = await maker.cast(scenes.map((s) => s.shot.scene!));
      await maker.people(scenes.map((s) => s.shot.scene!));
      for (const s of scenes) {
        const opts = optsFor(s);
        const about = `It is one of the pictures of a Short: the frame is a phone held upright (9:16), filled to its edges, so a single subject is large in it and nothing is wide. The lowest quarter lies under a caption. Heard over it: "${moment(w.cuts, shots, s.id).narration}"`;
        const item: SceneItem = { id: s.id, staged: s.shot.scene!, about, opts };
        const key = sha256(JSON.stringify([item.staged, about, opts]));
        const old = saved[s.id];
        const t = old?.key === key && fs.existsSync(old.tested.still) ? old.tested : await maker.test(item, known);
        if (t) {
          tested.set(s.id, t);
          store.writeJson(file, Object.assign(saved, { [s.id]: { key, tested: t } }));
          const still = path.relative(store.dir, t.still);
          made.set(s.id, { picture: { kind: "photo", src: `${s.id}-still.png`, aspect: 9 / 16, focus: { x: 0.5, y: 0.5 } }, credit: "", files: [{ from: store.path(still), to: `${s.id}-still.png` }], entries: [] });
        } else {
          const photo = await found(s.id, s.shot, "photo");
          if (photo) made.set(s.id, photo);
          else without(s);
        }
        known = await maker.cast([]);
        for (let i = 0; i < 4; i++) step();
      }
    }

    shots = shots.filter((s) => made.has(s.id));
    if (!shots.length) throw new Error(`no picture could be found or built for Short ${w.n}`);
    shots = await review(ctx, w, { shots, made, film, tested, still, found });

    if (maker) {
      for (const s of [...shots]) {
        const t = tested.get(s.id);
        if (!t || !shots.includes(s)) continue;
        // It may have to last longer now, if the one after it was taken out.
        const opts = { ...t.item.opts, frames: Math.max(t.item.opts.frames, Math.ceil(moment(w.cuts, shots, s.id).seconds * config.render.fps) + 4) };
        const clip = await maker.film({ ...t, item: { ...t.item, opts }, spec: { ...t.spec, frames: opts.frames } });
        for (let i = 0; i < 5; i++) step();
        if (!clip) {
          made.delete(s.id);
          shots = shots.filter((x) => x !== s);
          continue;
        }
        const rel = `${w.dir}/scenes/${s.id}.mp4`;
        fs.mkdirSync(path.dirname(store.path(rel)), { recursive: true });
        fs.copyFileSync(clip.clip, store.path(rel));
        const print = sceneLabel(t.staged, clip.report.used);
        made.set(s.id, {
          picture: { kind: "scene", src: `${s.id}.mp4`, frames: opts.frames },
          credit: [print.label, print.credit].filter(Boolean).join(" / "),
          files: [{ from: store.path(rel), to: `${s.id}.mp4` }],
          entries: [ownClip(`blender-${s.id}`, rel, "Built in Blender from a description, as a reconstruction", clip.clip, today), ...modelCredits(clip.report.used, today)],
          lifelike: looksReal({ frames: opts.frames, ...print, score: t.score, place: t.staged.place }),
        });
        log.info(`shorts ${w.n}: ${s.id} ${clip.cached ? "from cache" : "filmed"} (${(opts.frames / config.render.fps).toFixed(1)} s${t.score === null ? "" : `, scored ${t.score.toFixed(1)} of 10`})`);
      }
    }
  } finally {
    if (bin) forgetModels(store);
  }
  if (!shots.length) throw new Error(`no picture could be found or built for Short ${w.n}`);
  const used = new Set([...made.values()].flatMap((m) => m.entries.map((e) => e.source)));
  return { shots, made: new Map(shots.map((s) => [s.id, made.get(s.id)!])), fingerprints: desk.fingerprints.filter((f) => used.has(f)) };
}

const inBase = (value: number, unit: string | null) => value * parseScale(unit);
const parseScale = (unit: string | null) => (/trillion/i.test(unit ?? "") ? 1e12 : /billion|\bbn\b/i.test(unit ?? "") ? 1e9 : /million|\bmn\b/i.test(unit ?? "") ? 1e6 : /thousand/i.test(unit ?? "") ? 1e3 : 1);

/** A photograph or clip that is on disk, ready to be shown. */
async function shown(ctx: StageContext, entry: LedgerEntry, focus: { x: number; y: number }): Promise<Made | null> {
  const from = ctx.store.path(entry.file!);
  const to = `${entry.id}${path.extname(entry.file!)}`;
  const print = { credit: screenCredit(entry), files: [{ from, to }], entries: [entry] };
  if (entry.kind === "photo") {
    const size = imageSize(fs.readFileSync(from));
    return size && { picture: { kind: "photo", src: to, aspect: size.width / size.height, focus }, ...print };
  }
  const v = await probeVideo(from);
  return v.width ? { picture: { kind: "footage", src: to, aspect: v.width / v.height, focus, frames: Math.max(2, Math.floor(v.seconds * ctx.config.render.fps) - 1) }, ...print } : null;
}

/** Widths on the map, in metres. */
const TOWN = 95_000;
const WIDEST = 9_500_000;

/** Where a fall from space starts, where it ends, and whose outline glows. */
export function mapView(places: Located[], names: ShortShot["places"], close: ShortShot["close"]) {
  const pts = places.map((p) => mercator(p.lon, p.lat));
  const first = places[0]!;
  const country = shapeOf(locate(names[0]!.country ?? "", null, names[0]!.country ?? "")?.region ?? (first.us ? "United States of America" : ""), false);
  const own = first.region ? shapeOf(first.region, first.us) : null;
  const state = own?.atlas === "us" ? own : first.us && names[0]!.region ? shapeOf(locate(names[0]!.region, null, "")?.region ?? "", true) : null;
  const shape = places.length > 1 ? null : (own ?? (close === "country" ? country : (state ?? country)));
  const holds = (s: NonNullable<typeof shape>) => Math.max(s.east - s.west, ((s.north - s.south) * 9) / 16 / 0.62) * 1.18;
  let [x, y] = pts[0]!;
  let to: number;
  if (places.length > 1) {
    const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    [x, y] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    to = Math.max(TOWN, (Math.max(...xs) - Math.min(...xs)) * 1.6, ((Math.max(...ys) - Math.min(...ys)) * 9) / 16 / 0.42);
  } else if (own || close !== "town") {
    to = shape ? holds(shape) : close === "country" ? 2_600_000 : 700_000;
    // The outline stands in the middle, unless the town in it would then lie at the edge.
    if (shape) [x, y] = own || close === "country" ? [(shape.west + shape.east) / 2, (shape.south + shape.north) / 2] : [x, y];
  } else to = TOWN;
  to = Math.min(to, 8_000_000);
  const from = Math.min(WIDEST, Math.max(to * 1.35, Math.min(to * 20, WIDEST)));
  const R = 6378137;
  const centre = { lon: ((x / R) * 180) / Math.PI, lat: (Math.atan(Math.sinh(y / R)) * 180) / Math.PI };
  // Each picture about three times as close as the one before: sharp all the way down.
  const steps = Math.max(1, Math.ceil(Math.log(from / to) / Math.log(3)));
  const widths = Array.from({ length: steps + 1 }, (_, i) => from * (to / from) ** (i / steps) * 1.45);
  return { centre, from, to, widths, shape: shape && { atlas: shape.atlas, name: shape.name } };
}

async function mapOf(ctx: StageContext, id: string, shot: ShortShot, sources: Sources, today: string): Promise<Made | null> {
  const places = shot.places.map((p) => locate(p.name, p.region, p.country ?? ""));
  if (places.some((p) => !p)) return null;
  const at = places as Located[];
  const v = mapView(at, shot.places, shot.close);
  const camera = sources.aerial();
  const rel = `assets/aerial/${id}`;
  const sky = camera?.above
    ? await cached(ctx.store, `${rel}/index.json`, [v.centre, v.widths], () => camera.above!(v.centre, v.widths, ctx.store.path(rel))).catch((e: Error) => {
        log.warn(`${id}: no view from space: ${e.message.split("\n")[0]!.slice(0, 200)}; a drawn map takes its place`);
        return null;
      })
    : null;
  const files = sky && sky.layers.every((l) => ctx.store.has(`${rel}/${l.file}`)) ? sky.layers : [];
  const picture: TallPicture = {
    kind: "map", layers: files.map((l) => ({ src: `${id}-${l.file}`, width: l.width })), centre: v.centre, from: v.from, to: v.to, shape: v.shape,
    places: shot.places.map((p, i) => ({ name: p.name, label: p.label, lon: at[i]!.lon, lat: at[i]!.lat, highlight: i === shot.places.length - 1, area: at[i]!.region !== null })),
  };
  const last = files.at(-1);
  return {
    picture,
    credit: files.length ? sky!.credit : "",
    files: files.map((l) => ({ from: ctx.store.path(`${rel}/${l.file}`), to: `${id}-${l.file}` })),
    entries: last ? [{ id: `aerial-${id}`, kind: "aerial", file: `${rel}/${last.file}`, source: sky!.sourceUrl, sourceUrl: sky!.sourceUrl, author: null, license: sky!.license, licenseUrl: null, attribution: sky!.attribution, allowsTvAndLicensing: true, aiGenerated: false, retrieved: today, sha256: sha256(fs.readFileSync(ctx.store.path(`${rel}/${last.file}`))) }] : [],
  };
}

function paperOf(shot: ShortShot, dossier: Dossier): Made | null {
  const claim = dossier.claims.find((c) => c.id === shot.paper!.claim)!;
  const at = phraseIn(claim.quote, shot.paper!.words);
  if (!at) return null;
  const source = dossier.sources.find((s) => s.id === claim.source);
  const [before, after] = [at.before.trim().split(" ").filter(Boolean), at.after.trim().split(" ").filter(Boolean)];
  return { picture: { kind: "paper", title: source ? tagFor(source.title, source.publisher) : "", before: before.slice(-5).join(" "), words: at.phrase, after: after.slice(0, 6).join(" ") }, credit: source ? `Source: ${source.publisher}` : "", files: [], entries: [] };
}

/** The whole Short in one frame per shot, looked at once by somebody who hears what is said over each. */
async function review(ctx: StageContext, w: LookInput, o: { shots: Listed[]; made: Map<string, Made>; film: FilmPicture[]; tested: Map<string, TestedScene>; still: Parameters<typeof makeLook>[5]; found: (id: string, s: ShortShot, kind: "photo" | "footage") => Promise<Made | null> }): Promise<Listed[]> {
  const { made, tested } = o;
  let shots = o.shots;
  if (!ctx.config.assets.pickByEye) return shots;
  const pictures = await o.still({ shots, made }, shots.map((s) => s.id));
  const seen = shots.filter((s) => pictures.has(s.id));
  let said;
  try {
    const parts: ContentPart[] = [];
    for (const s of seen) {
      const m = moment(w.cuts, shots, s.id);
      const jpg = `${pictures.get(s.id)!}.jpg`;
      await ffmpeg(["-i", pictures.get(s.id)!, "-vf", "scale=432:-2", "-frames:v", "1", "-q:v", "3", jpg]);
      parts.push({ type: "text", text: `${s.id}, ${tested.has(s.id) ? "scene" : s.shot.kind}, ${m.seconds.toFixed(1)} s. Heard: "${m.narration}"` }, { type: "image", mediaType: "image/jpeg", base64: fs.readFileSync(jpg).toString("base64") });
    }
    said = await ctx.llm.json({
      role: "visual_planner",
      label: `shorts.look ${w.n}`,
      system: loadPrompt(ctx.root, "shorts-judge").text,
      input: [...parts, { type: "text", text: `The film's own pictures (id | kind | what it shows | shape):\n${o.film.map((f) => `${f.id} | ${f.kind} | ${f.what} | ${shapeName(f.aspect)}`).join("\n") || "(none)"}\n\nJudge ${seen.map((s) => s.id).join(", ")}, one entry for each.` }],
      output: { name: "short_judge", schema: ShortJudgeLlm },
    });
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    log.warn(`shorts ${w.n}: nobody could look at the pictures (${(e as Error).message.slice(0, 160)})`);
    return shots;
  }
  ctx.store.writeJson(`${w.dir}/look.json`, said);
  const numbers = new Set(shots.map((s) => s.shot.film).filter(Boolean));
  for (const j of said.shots) {
    const at = shots.findIndex((s) => s.id === j.id);
    if (at < 0 || (!j.problem && !j.drop)) continue;
    const s = shots[at]!;
    const now = made.get(s.id)!;
    log.info(`shorts ${w.n}: ${s.id}: ${j.problem ?? "better without it"}`);
    if (j.dropLabel) shots = shots.map((x) => (x === s ? { ...s, shot: { ...s.shot, label: null } } : x));
    if (!tested.has(s.id) && !j.drop) {
      const p = now.picture;
      const other = j.film && !numbers.has(j.film) ? o.film.find((f) => f.id === j.film) : undefined;
      if (j.search || other) {
        const better = other ? await shown(ctx, other.entry, j.focus ?? other.focus) : await o.found(`${s.id}r`, { ...s.shot, photoQuery: j.search }, "photo");
        if (better) {
          made.set(s.id, better);
          if (other) numbers.add(other.id);
          continue;
        }
      } else if (j.focus && (p.kind === "photo" || p.kind === "footage")) {
        const c = (v: number) => Math.max(0, Math.min(1, v));
        made.set(s.id, { ...now, picture: { ...p, focus: { x: c(j.focus.x), y: c(j.focus.y) } } });
        continue;
      }
    }
    if (j.drop && at > 0) {
      const rest = shots.filter((x) => x.id !== s.id);
      // Only when the one before it doesn't outstay its welcome.
      if (moment(w.cuts, rest, shots[at - 1]!.id).seconds <= PACE.longest + 0.6) shots = rest;
      else log.info(`shorts ${w.n}: ${s.id} stays: without it the picture before would be up for too long`);
    }
  }
  return shots;
}

/** One cut of the Short, frame by frame. */
export function shortProps(ctx: Pick<StageContext, "config" | "store">, n: number, cut: Spoken, look: Pick<Look, "shots" | "made">, dossier: Dossier, narration: string, film = true): ShortProps {
  const fps = ctx.config.render.fps;
  const f = (ms: number) => Math.round((ms / 1000) * fps);
  const end = f(endOf(cut));
  const tone = LIGHTS[(n - 1) % LIGHTS.length]!;
  if (!TONES[tone]) throw new Error(`no such light: ${tone}`);
  const index = cut.words.map((w, i) => ({ text: w.text, paragraph: w.paragraph, index: i }));
  const at = timed([cut], look.shots)[0]!.shots;
  const shots: ShortShotProps[] = at.map(({ id, shot, startMs, endMs }, i) => {
    const start = i === 0 ? 0 : f(startMs);
    const dur = f(endMs) - start;
    const spoken = cut.words.map((w, k) => ({ ...w, k, frame: f(w.startMs) - start })).filter((w) => w.frame >= 0 && w.frame < dur);
    const when = (phrase: string) => {
      const k = findAnchor(index, shot.segment, phrase);
      return spoken.find((w) => w.k === k)?.frame ?? -1;
    };
    const amount = (display: string) => {
      const k = numberAt(display, spoken, new Set());
      return k < 0 ? -1 : (spoken[k]?.frame ?? -1);
    };
    const claim = (c: string) => dossier.claims.find((x) => x.id === c)!;
    const display = (c: string) => formatValue(claim(c).value!, claim(c).unit);
    const m = look.made.get(id)!;
    const p = m.picture;
    const parts = p.kind === "map" ? p.places.map((x) => when(x.name)) : p.kind === "compare" ? p.bars.map((b) => amount(b.display)) : p.kind === "paper" ? [when(p.words.split(" ").slice(0, 3).join(" "))] : [];
    // Never later than leaves time to be read, and in the order they stand.
    const last = Math.max(4, dur - 24);
    const cues: number[] = [];
    parts.forEach((c, k) => cues.push(Math.min(last, Math.max(k ? cues[k - 1]! + 5 : 5, c >= 0 ? c : 6 + k * 11))));
    const spokenAt = shot.figure ? amount(display(shot.figure.claim)) : -1;
    return {
      id, startFrame: start, durationInFrames: dur, picture: p,
      // The opening has to look the same when it comes back, so it only moves in or out.
      move: i === 0 && !["in", "out"].includes(shot.move) ? "in" : shot.move,
      tone, enter: i === 0 ? "cut" : shot.enter, cues,
      figure: shot.figure ? { display: display(shot.figure.claim), label: shot.figure.label, at: Math.min(Math.max(4, dur - 30), spokenAt >= 0 ? spokenAt : 5) } : null,
      label: shot.label, credit: m.credit,
    };
  });
  const first = shots[0]!;
  const back: ShortShotProps = { ...first, id: `${first.id}-back`, startFrame: f(at.at(-1)!.endMs), durationInFrames: end - f(at.at(-1)!.endMs), enter: "cut", figure: null, label: null, back: true };
  if (first.picture.kind === "footage") {
    // What moves in a film clip can't run backwards: the end shows the moments that lead up to the opening.
    const spare = first.picture.frames - first.durationInFrames;
    const lead = Math.min(back.durationInFrames, Math.max(0, spare));
    if (lead >= back.durationInFrames * 0.6) {
      back.picture = { ...first.picture, start: 0, frames: lead };
      first.picture = { ...first.picture, start: lead, frames: first.picture.frames - lead };
    }
  }
  shots.push(back);
  const pages: ShortProps["pages"] = captionPhrases(cut.words).map((page) => ({ from: f(page[0]!.startMs), to: f(page.at(-1)!.endMs) + 5, words: page.map((x) => ({ text: x.text, from: f(x.startMs), to: f(x.endMs) + 2 })) }));
  for (let i = 0; i < pages.length - 1; i++) pages[i]!.to = Math.min(pages[i + 1]!.from, pages[i + 1]!.from - pages[i]!.to < 9 ? pages[i + 1]!.from : pages[i]!.to);
  return { fps, width: 1080, height: 1920, durationInFrames: end, narration, shots, pages, pointer: film && cut.name === "youtube" ? "Full film: link below" : null };
}

/** The sounds of the pictures: a rush of air into a new place, a weight under a figure, the marker on the page. */
export function shortSfx(p: ShortProps): SfxEvent[] {
  const ms = (frame: number) => Math.max(0, (frame / p.fps) * 1000);
  return p.shots.flatMap((s, i): SfxEvent[] => {
    const out: SfxEvent[] = [];
    const at = (frame: number) => ms(s.startFrame + frame);
    if (s.back) return out;
    if (s.enter === "rush") out.push({ atMs: Math.max(0, at(0) - 700 * WHOOSH_PEAK), kind: "whoosh", seconds: 0.7, gainDb: 5, pan: i % 2 ? 0.2 : -0.2 });
    if (s.picture.kind === "map" && s.enter !== "rush") out.push({ atMs: Math.max(0, at(16) - 1400 * WHOOSH_PEAK), kind: "whoosh", seconds: 1.4, gainDb: 2 });
    if (s.picture.kind === "map") s.cues.forEach((c, k) => out.push({ atMs: at(c), kind: "tap", semis: k, gainDb: 1 }));
    if (s.picture.kind === "paper") out.push({ atMs: at(s.cues[0] ?? 8), kind: "marker", seconds: 0.9, gainDb: 2 });
    if (s.picture.kind === "compare") s.cues.forEach((c, k) => out.push({ atMs: at(c), kind: "thump", gainDb: -5, semis: k * 2 }));
    if (s.figure) out.push({ atMs: at(s.figure.at), kind: "thump", gainDb: -2 });
    if (s.label) out.push({ atMs: at(4), kind: "tap", gainDb: 0 });
    return out;
  });
}
