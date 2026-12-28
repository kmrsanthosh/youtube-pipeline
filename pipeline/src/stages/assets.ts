// Stage 7: assets and the license ledger. Code-rendered visuals are logged as your own work;
// photos and film come from open archives with their license captured; music from your own library.
// A photo or track already used in an earlier video is never used again.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { progress, readLive } from "../core/progress";
import type { Stage, StageContext } from "../core/runner";
import { sha256, VideoStore } from "../core/store";
import { estimateWordStarts, scriptWords, timeShots } from "../checks/visual";
import { ffmpeg } from "../core/media";
import { loadPrompt } from "../core/prompts";
import { holdings, remembering } from "./archive";
import { imageSize } from "../core/image-size";
import { cached } from "../core/util";
import { type Wanted, slugOf, wantedList } from "../core/wanted";
import type { AerialCamera } from "../adapters/aerial";
import { locate } from "../data/gazetteer";
import type { FootageSearch, ImageCandidate, ImageSearch, PageCamera } from "../ports/assets";
import { DossierSchema, ScriptSchema, VisualPlanSchema, type LedgerEntry, type Shot } from "../schemas";

const MusicIndex = z.array(
  z.object({
    file: z.string(),
    title: z.string(),
    mood: z.string(),
    source: z.string(),
    license: z.string(),
    attribution: z.string().nullable().default(null),
    allowsTvAndLicensing: z.boolean().default(false),
  }),
);

const USED_FILE = ["data", "assets-used.jsonl"];
/** What a film has picked so far, for others that are being made at the same time. Counts only while its run goes on. */
const PICKED = "assets/picked-now.jsonl";

function usedFingerprints(dataRoot: string, exceptVideo: string): Set<string> {
  const file = path.join(dataRoot, ...USED_FILE);
  if (!fs.existsSync(file)) return new Set();
  const rows = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { video: string; fingerprint: string });
  return new Set(rows.filter((r) => r.video !== exceptVideo).map((r) => r.fingerprint));
}

/** Pictures that films being made at this moment have taken since they started looking. */
export function takenNow(dataRoot: string, exceptVideo: string): string[] {
  return VideoStore.list(dataRoot).flatMap((id) => {
    const store = new VideoStore(dataRoot, id);
    return id !== exceptVideo && store.has(PICKED) && readLive(store.dir) ? store.readJsonl<string>(PICKED) : [];
  });
}

const own = (id: string, type: string, today: string): LedgerEntry => ({
  id, kind: "own_work", file: null, source: `Rendered by the pipeline from the dossier (${type})`, sourceUrl: null, author: null, license: "Own work", licenseUrl: null, attribution: null, allowsTvAndLicensing: true, aiGenerated: false, retrieved: today, sha256: null,
});

/** What a picture shot needs to know: the words heard over it and roughly how long it lasts. */
export interface Moment {
  narration: string;
  seconds: number;
  /** For a Short: of a wide picture only an upright strip is shown. */
  upright?: boolean;
}

/** How many pixels across the strip is that fills a phone from top to bottom: 1080 is as sharp as it gets. */
const strip = (c: { width: number; height: number }) => Math.min(c.width, (c.height * 9) / 16);
const SHARP_STRIP = 600;

/** Where pictures come from; each is null when it isn't set up. */
export interface Sources {
  images: () => ImageSearch | null;
  footage: () => FootageSearch | null;
  pages: () => PageCamera | null;
  aerial: () => AerialCamera | null;
}

/**
 * Finds the pictures for one shot at a time, with their licence records. The assets stage goes through
 * the whole plan with it; a repair asks for one shot (repair.ts), under the same rules.
 * `alreadyUsed`: fingerprints of pictures not to use again, besides those of earlier videos.
 */
export function pictureDesk(ctx: StageContext, from: Sources, momentOf: (shot: Shot) => Moment, alreadyUsed: Iterable<string> = []) {
  const dossier = ctx.store.read("dossier.json", DossierSchema);
  const today = new Date().toISOString().slice(0, 10);
  const used = usedFingerprints(ctx.dataRoot, ctx.store.id);
  for (const f of alreadyUsed) used.add(f);
  const entries: LedgerEntry[] = [];
  const fingerprints: string[] = [];
  const held = holdings(ctx.store);
  const search = remembering(from.images(), held.photos);
  const films = remembering(from.footage(), held.films);
  const camera = from.pages();
  /** The real page behind a document shot, when it is a primary source and can be photographed. */
  const pageOf = async (shot: Shot): Promise<Pick<Shot, "page"> & { entry?: LedgerEntry }> => {
    const claim = dossier.claims.find((c) => c.id === shot.claims[0]);
    const src = claim && dossier.sources.find((s) => s.id === claim.source);
    if (!camera || !claim || !src || src.kind !== "primary") return {};
    const rel = `assets/pages/${shot.id}.png`;
    try {
      fs.mkdirSync(ctx.store.path("assets/pages"), { recursive: true });
      const page = await cached(ctx.store, `assets/pages/${shot.id}.json`, [src.url, claim.quote], () => camera.capture(src.url, claim.quote, ctx.store.path(rel), ctx.store.has(src.file.replace(/\.txt$/, ".pdf")) ? ctx.store.path(src.file.replace(/\.txt$/, ".pdf")) : undefined));
      if (!page || !ctx.store.has(rel)) return {};
      return { page, entry: { id: `page-${shot.id}`, kind: "page", file: rel, source: `page:${src.url}#${claim.id}`, sourceUrl: src.url, author: src.publisher, license: "Short extract of a published source, shown for comment", licenseUrl: null, attribution: null, allowsTvAndLicensing: false, aiGenerated: false, retrieved: today, sha256: sha256(fs.readFileSync(ctx.store.path(rel))) } };
    } catch (e) {
      log.warn(`${shot.id}: couldn't photograph ${src.url} (${(e as Error).message.split("\n")[0]!.slice(0, 160)}); typesetting it instead`);
      return {};
    }
  };

  const keep = (e: LedgerEntry) => {
    entries.push(e);
    fingerprints.push(e.source);
    for (const f of usedBy(e)) used.add(f);
    ctx.store.appendJsonl(PICKED, e.source);
  };
  /** Looks again when a film that is made at the same time took the very same picture while this one was choosing. */
  const unshared = async <T extends { entry: LedgerEntry }>(find: () => Promise<T | null>): Promise<T | null> => {
    for (;;) {
      for (const f of takenNow(ctx.dataRoot, ctx.store.id)) used.add(f);
      const got = await find();
      if (!got || !takenNow(ctx.dataRoot, ctx.store.id).includes(got.entry.source)) return got;
    }
  };
  const photo = (shot: Shot) => unshared(() => findPhoto(ctx, search!, shot, used, today, momentOf(shot)));
  const clipOf = (shot: Shot) => unshared(() => findFootage(ctx, films!, shot, used, today, momentOf(shot)));
  /** Records a picture the pipeline draws itself, and returns its id. */
  const ownWork = (id: string, type: string): string => {
    entries.push(own(`render-${id}`, type, today));
    return `render-${id}`;
  };

  /** A film clip or photograph for a shot, or null when the archives have nothing that fits. */
  const picture = async (shot: Shot, shots: Shot[]): Promise<Shot | null> => {
    if (shot.type === "footage") {
      const clip = films ? await clipOf(shot) : null;
      if (clip) {
        keep(clip.entry);
        return { ...shot, caption: clip.caption, clipSeconds: clip.seconds, ...(clip.focus ? { focus: clip.focus } : {}), assets: [clip.entry.id] };
      }
      // No film of it: a photograph of the same thing is the next best.
    }
    // Back to a picture the film has already shown: the very same one, or there is nothing to recognise.
    const again = shot.returnsTo ? shots.find((s) => s.id === shot.returnsTo && s.type === "photo" && s.assets.length) : undefined;
    if (again) return { ...shot, type: "photo", caption: null, focus: again.focus, aspect: again.aspect, fillsFrame: again.fillsFrame, subject: again.subject ?? null, assets: again.assets };
    const found = search ? await photo(shot) : null;
    if (!found) return null;
    keep(found.entry);
    return { ...shot, type: "photo", caption: found.caption, focus: found.focus, aspect: found.aspect, fillsFrame: found.fillsFrame, subject: found.subject, returnsTo: null, assets: [found.entry.id] };
  };
  const unanswered = () => (search?.failures ?? 0) + (films?.failures ?? 0);
  /** Shots that found nothing while an archive wasn't answering. */
  const missed: Shot[] = [];

  /** The shot with its pictures, or null when it has none and the one before should run on. `shots`: those before it. */
  const dress = async (shot: Shot, shots: Shot[]): Promise<Shot | null> => {
    if (shot.type === "quote" && shot.photoQuery && search) {
      // A portrait beside the quote, when an archive has one that is titled with the speaker's name.
      const p = await photo(shot);
      if (p) keep(p.entry);
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, assets: [`render-${shot.id}`, ...(p ? [p.entry.id] : [])], ...(p ? { focus: p.focus } : {}) };
    }
    if ((shot.type === "number" || shot.type === "statement") && shot.photoQuery && search) {
      // Type over a real photograph, when there is one large enough to fill the frame.
      const p = await photo(shot);
      const wide = p && p.fillsFrame && p.aspect >= 1.25 ? p : null;
      if (wide) keep(wide.entry);
      // Nothing new that is large enough: the photograph of the same thing seen a moment ago stays, dimmed.
      const same = wide ? undefined : shots.slice(-4).reverse().find((s) => s.type === "photo" && s.photoQuery === shot.photoQuery && s.fillsFrame && (s.aspect ?? 0) >= 1.25);
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, assets: [`render-${shot.id}`, ...(wide ? [wide.entry.id] : same ? same.assets : [])], ...(wide || same ? { focus: (wide ?? same)!.focus, aspect: (wide ?? same)!.aspect } : {}) };
    }
    if (shot.type === "pricetag") {
      // The product itself, or a photograph of it seen a moment ago. Without one, the tags lie on the desk.
      const p = search ? await photo(shot) : null;
      if (p) keep(p.entry);
      const same = p ? undefined : shots.slice(-4).reverse().find((s) => s.type === "photo" && s.photoQuery === shot.photoQuery);
      const seen = p ? { focus: p.focus, aspect: p.aspect, fillsFrame: p.fillsFrame } : same ? { focus: same.focus, aspect: same.aspect, fillsFrame: same.fillsFrame } : {};
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, ...seen, assets: [`render-${shot.id}`, ...(p ? [p.entry.id] : (same?.assets ?? []))] };
    }
    if (shot.type === "zoom" && shot.site) {
      const site = shot.site;
      const camera = from.aerial();
      const rel = `assets/aerial/${shot.id}`;
      const got = camera
        ? await cached(ctx.store, `${rel}/index.json`, [site.name, site.town, site.region, site.country], () => camera.capture(site, ctx.store.path(rel))).catch((e: Error) => {
            log.warn(`${shot.id}: no view from the air: ${e.message.split("\n")[0]!.slice(0, 200)}`);
            return null;
          })
        : null;
      if (got && got.layers.every((l) => ctx.store.has(`${rel}/${l.file}`))) {
        const closest = `${rel}/${got.layers.at(-1)!.file}`;
        entries.push({ ...own(`aerial-${shot.id}`, shot.type, today), kind: "aerial", file: closest, source: got.sourceUrl, sourceUrl: got.sourceUrl, license: got.license, attribution: got.attribution, sha256: sha256(fs.readFileSync(ctx.store.path(closest))) });
        return { ...shot, aerial: { ...got, layers: got.layers.map((l) => ({ ...l, file: `${rel}/${l.file}` })) }, assets: [`aerial-${shot.id}`] };
      } else if (locate(site.town, site.region, site.country)) {
        log.warn(`${shot.id}: showing ${site.town} on the printed map instead`);
        entries.push(own(`render-${shot.id}`, "map", today));
        return { ...shot, type: "map", places: [{ name: site.town, region: site.region, country: site.country, label: mapLabel(site.label) }], route: false, highlight: site.town, assets: [`render-${shot.id}`] };
      } else log.warn(`${shot.id}: ${site.town} isn't on the printed map either; dropping the shot`);
      return null;
    }
    if (shot.type === "staged") {
      // A photograph of the real thing, in case the scene can't be built.
      const p = search && shot.photoQuery ? await photo(shot) : null;
      if (p) keep(p.entry);
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, assets: [`render-${shot.id}`, ...(p ? [p.entry.id] : [])], ...(p ? { caption: p.caption, focus: p.focus, aspect: p.aspect, fillsFrame: p.fillsFrame, subject: p.subject } : {}) };
    }
    if (shot.type === "document") {
      const { page, entry } = await pageOf(shot);
      if (entry) entries.push(entry);
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, page, assets: [`render-${shot.id}`, ...(entry ? [entry.id] : [])] };
    }
    if (shot.type !== "photo" && shot.type !== "footage") {
      entries.push(own(`render-${shot.id}`, shot.type, today));
      return { ...shot, assets: [`render-${shot.id}`] };
    }

    const before = unanswered();
    const got = await picture(shot, shots);
    if (got) return got;
    if (unanswered() > before) missed.push(shot);
    // No licensable photo: show the claim's document instead, or let the previous shot run on.
    const claim = shot.claims.find((c) => dossier.claims.some((x) => x.id === c));
    if (!claim || shots.at(-1)?.type === "document") {
      log.warn(`${shot.id}: no usable picture for "${shot.photoQuery}"; dropping the shot`);
      return null;
    }
    log.warn(`${shot.id}: no usable picture for "${shot.photoQuery}"; showing the source document instead`);
    const doc: Shot = { ...shot, type: "document", claims: [claim] };
    const { page, entry } = await pageOf(doc);
    if (entry) entries.push(entry);
    entries.push(own(`render-${shot.id}`, "document", today));
    return { ...doc, page, assets: [`render-${shot.id}`, ...(entry ? [entry.id] : [])] };
  };
  return { dress, picture, ownWork, missed, entries, fingerprints, used };
}

/** What using a picture rules out: the picture itself, and another frame of the same thing. */
export function usedBy(e: LedgerEntry): string[] {
  const title = /^"(.+)"(?: by |, )/.exec(e.attribution ?? "")?.[1];
  return [e.source, ...(title ? [sameSubject(title)] : [])];
}

/** Pictures used here are not used again in another video. */
export function rememberUsed(ctx: StageContext, fingerprints: string[]): void {
  const file = path.join(ctx.dataRoot, ...USED_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (const f of fingerprints) fs.appendFileSync(file, JSON.stringify({ video: ctx.store.id, fingerprint: f }) + "\n");
}

export function makeAssetsStage(images: Sources["images"], footage: Sources["footage"] = () => null, pages: Sources["pages"] = () => null, aerial: Sources["aerial"] = () => null): Stage {
  return {
    name: "assets",
    inputs: () => ["visualplan.json", "dossier.json", "script.json"],
    outputs: ["shots.json", "assets/ledger.json"],
    prompts: ["photo-pick"],
    configKeys: ["assets"],
    run: async (ctx) => {
      fs.rmSync(ctx.store.path(PICKED), { force: true });
      const plan = ctx.store.read("visualplan.json", VisualPlanSchema);
      const script = ctx.store.read("script.json", ScriptSchema);
      const shots: Shot[] = [];
      const words = scriptWords(script.paragraphs);
      const est = estimateWordStarts(words, ctx.config.visuals.wordsPerMinute, ctx.config.voice.paragraphGapMs);
      const timed = new Map(timeShots(plan.shots, est.starts, est.totalMs).map((t) => [t.shot.id, t]));
      const momentOf = (shot: Shot): Moment => {
        const next = plan.shots[plan.shots.indexOf(shot) + 1];
        const t = timed.get(shot.id)!;
        return { narration: words.slice(shot.startWord, next?.startWord).map((w) => w.text).join(" "), seconds: (t.endMs - t.startMs) / 1000 };
      };
      const { dress, picture, missed, entries, fingerprints, used } = pictureDesk(ctx, { images, footage, pages, aerial }, momentOf);

      for (const [i, shot] of plan.shots.entries()) {
        progress(i / plan.shots.length);
        const dressed = await dress(shot, shots);
        if (dressed) shots.push(dressed);
      }

      // Nothing found while an archive wasn't answering is not an answer. By now it may be back.
      if (missed.length) log.info(`trying ${missed.length} shot(s) again that found nothing while an archive was down: ${missed.map((s) => s.id).join(", ")}`);
      const place = (id: string) => plan.shots.findIndex((s) => s.id === id);
      for (const shot of missed) {
        const got = await picture(shot, shots);
        if (!got) continue;
        const at = shots.findIndex((s) => s.id === shot.id);
        if (at >= 0) {
          // The source page that stood in for it goes.
          for (const id of shots[at]!.assets) {
            const k = entries.findIndex((e) => e.id === id);
            if (k >= 0) entries.splice(k, 1);
          }
          shots[at] = got;
        } else {
          const next = shots.findIndex((s) => place(s.id) > place(shot.id));
          shots.splice(next < 0 ? shots.length : next, 0, got);
        }
        log.info(`${shot.id}: found one after all`);
      }

      // Music: the least recently used track from your library, if you have one. Otherwise the sound stage writes a score.
      const music = ctx.config.sound.music === "auto" || ctx.config.sound.music === "library" ? pickMusic(ctx, used) : null;
      if (music) {
        entries.push(music);
        fingerprints.push(music.source);
      }

      ctx.store.writeJson("shots.json", { shots });
      ctx.store.writeJson("assets/ledger.json", { entries });
      ctx.store.writeText("assets/credits.md", creditsMarkdown(entries));
      const wanted = plan.shots.filter((p) => (p.type === "photo" || p.type === "footage") && !["photo", "footage"].includes(shots.find((x) => x.id === p.id)?.type ?? ""));
      const list: Wanted[] = wanted.filter((x) => slugOf(x.photoQuery ?? "")).map((x) => ({ shot: x.id, atMs: timed.get(x.id)!.startMs, query: x.photoQuery!.trim(), narration: momentOf(x).narration, caption: x.caption ?? null, film: x.type === "footage", slug: slugOf(x.photoQuery!) }));
      ctx.store.writeJson("assets/wanted.json", list);
      ctx.store.writeText("assets/wanted.md", wantedList(list, ctx.store.id));
      rememberUsed(ctx, fingerprints);

      const photos = entries.filter((e) => e.kind === "photo").length;
      const clips = entries.filter((e) => e.kind === "stock").length;
      return { status: "done", message: `${shots.length} shots; ${photos} archival photo(s)${clips ? `, ${clips} film clip(s)` : ""}; ${music ? "music: " + music.source : "music: composed later"}` };
    },
  };
}

/** A map label holds about five words. */
const mapLabel = (label: string) => (label.split(/\s+/).length <= 5 ? label : null);

const PickLlm = z.object({
  choice: z.number().int().describe("The number of the chosen picture, or 0 for none"),
  focus: z.object({ x: z.number(), y: z.number() }).describe("Where the subject is, 0 to 1 from the top-left"),
  subject: z.number().describe("How much of the picture's height the subject takes, 0 to 1"),
  caption: z.string().nullable(),
  reason: z.string(),
  searchInstead: z.string().nullable().describe("Only when choice is 0: 2 to 4 words more likely to find a fitting picture in the same archives, or null"),
});

interface Choice<T> {
  candidate: T;
  focus: { x: number; y: number };
  subject: number | null;
  caption: string | null;
}

/** A caption may only carry digits that the picture's own title or description has. */
export function honestCaption(caption: string | null, c: { title: string; description?: string | null }): string | null {
  const known = new Set(`${c.title} ${c.description ?? ""}`.match(/\d+/g) ?? []);
  if (!caption?.trim() || caption.split(/\s+/).length > 14) return null;
  return (caption.match(/\d+/g) ?? []).every((n) => known.has(n)) ? caption.trim() : null;
}

/** How many pictures are shown to the model: more when there is more to choose from. */
const lookAt = (list: unknown[], kind = "") => (kind === FILMS ? 12 : list.length > 12 ? 10 : 6);
const FILMS = "moving pictures";
/** A stock model alone at a desk becomes the thief the narrator is talking about; stock licenses forbid that, and so does fairness. */
const NO_FACES = "No one whose face can be made out may be the subject: viewers take a person alone on screen for whoever the narration is about. Hands, backs, crowds and distant figures are fine.";

/** Shows the candidates to the model and takes its choice. Without it, the first licensable one is used, uncaptioned. */
async function pickByEye<T extends ImageCandidate>(ctx: StageContext, list: T[], shot: Shot, moment: Moment, kind: string, query = shot.photoQuery ?? ""): Promise<Choice<T> | { searchInstead: string | null } | null> {
  if (!list.length) return null;
  const plain: Choice<T> = { candidate: list[0]!, focus: { x: 0.5, y: 0.45 }, subject: null, caption: null };
  if (!ctx.config.assets.pickByEye) return plain;
  const seen: { c: T; image: { type: "image"; mediaType: "image/jpeg" | "image/png"; base64: string } }[] = [];
  for (const c of list) {
    if (seen.length >= lookAt(list, kind)) break;
    try {
      const res = await fetch(c.previewUrl ?? c.downloadUrl, { headers: { "User-Agent": ctx.config.assets.wikimediaUserAgent }, signal: AbortSignal.timeout(30_000) });
      const buf = Buffer.from(await res.arrayBuffer());
      const png = buf.subarray(0, 4).toString("latin1") === "\x89PNG";
      const jpg = buf[0] === 0xff && buf[1] === 0xd8;
      if (!res.ok || (!png && !jpg) || buf.length > 3.5e6) continue;
      seen.push({ c, image: { type: "image", mediaType: png ? "image/png" : "image/jpeg", base64: buf.toString("base64") } });
    } catch {
      // a preview that won't load is simply not offered
    }
  }
  if (!seen.length) return null;
  const prompt = loadPrompt(ctx.root, "photo-pick");
  const ask = `Narration at this moment: "${moment.narration}"\nThe editor wants (${kind}): ${shot.photoQuery}${kind === FILMS ? `\nEach picture is one still from a whole film; go by the title and description too. If you choose one, you will then see moments from it and pick the clip. If you suggest another search, make it one or two plain words for something people film: these libraries need every word to match. ${NO_FACES}` : ""}${query === shot.photoQuery ? "" : `\nThat found nothing usable; these came from searching "${query}"`}${shot.caption ? `\nHoped-for caption: ${shot.caption}` : ""}${moment.upright ? "\nThe frame is a phone held upright (9:16), filled to its edges: of a wide picture only a narrow upright strip is seen, about a third of its width. Choose one whose subject is large and still reads in that strip, and give as focus the middle of the strip." : ""}`;
  const out = await cached(ctx.store, `assets/picks/${shot.id}-${kind.split(",")[0]}${query === shot.photoQuery ? "" : "-again"}.json`, [prompt.text, ask, seen.map((s) => s.c.fingerprint)], () =>
    ctx.llm.json({
      role: "visual_planner",
      effort: "low",
      label: `assets.pick ${shot.id}`,
      system: prompt.text,
      input: [
        { type: "text", text: ask },
        ...seen.flatMap((s, i) => [{ type: "text" as const, text: `Picture ${i + 1}: "${s.c.title}"${s.c.description ? `. ${s.c.description}` : ""} (${s.c.width}×${s.c.height}, ${s.c.via ?? "archive"})` }, s.image]),
        { type: "text", text: "Choose one, or 0 for none." },
      ],
      output: { name: "photo_pick", schema: PickLlm },
    }),
  );
  const chosen = seen[out.choice - 1]?.c;
  if (!chosen) {
    log.info(`${shot.id}: none of ${seen.length} pictures fit "${query}": ${out.reason}`);
    return { searchInstead: out.searchInstead?.trim() || null };
  }
  const unit = (v: number) => Math.max(0.05, Math.min(0.95, v));
  return { candidate: chosen, focus: { x: unit(out.focus.x), y: unit(out.focus.y) }, subject: unit(out.subject), caption: honestCaption(out.caption, chosen) };
}

const credit = (c: ImageCandidate) => `"${c.title.replace(/\.(jpe?g|png|tiff?|webm|ogv)$/i, "")}"${c.author ? ` by ${c.author}` : ""}, ${c.license}, via ${c.via ?? "Wikimedia Commons"}`;

export { imageSize } from "../core/image-size";

/** Archives now hold generated pictures too. This channel shows real ones, or its own drawings. */
export const looksGenerated = (c: Pick<ImageCandidate, "title"> & Partial<ImageCandidate>) =>
  /\bA\.?I\.?[- ]?(generated|art|image|illustration|reconstruction|rendering|upscaled|colou?ri[sz]ed)|(generated|created|made|produced|upscaled|colou?ri[sz]ed) (by|with|using) (an? )?(\bAI\b|artificial intelligence)|artificial intelligence (image|art)|midjourney|stable ?diffusion|dall[-· ]?e\b|adobe firefly|craiyon|flux\.1|text[- ]to[- ]image/i.test(`${c.title} ${c.description ?? ""} ${c.author ?? ""}`);

/** "Hot dog, Queens" and "Hot dog, Queens 2.jpg" are two frames of one picture: a film shows it once. */
export const sameSubject = (title: string) => `title:${title.toLowerCase().replace(/\.(jpe?g|png|tiff?|webm|ogv)$/, "").replace(/[\s,_-]+\(?\d{1,2}\)?$/, "").trim()}`;

export function usable<T extends ImageCandidate>(candidates: T[], used: Set<string>): T[] {
  const fresh = candidates.filter((c) => !used.has(c.fingerprint) && !used.has(sameSubject(c.title)) && !looksGenerated(c));
  // Prefer licenses that travel (public domain, CC0, CC BY), then anything acceptable.
  return [...fresh.filter((c) => c.allowsTvAndLicensing), ...fresh.filter((c) => !c.allowsTvAndLicensing)];
}

/** A collection can hold fifty pictures and only some are looked at: those whose words match what the editor hoped to see come first. */
export function closest<T extends ImageCandidate>(list: T[], hoped: string): T[] {
  const want = new Set(hoped.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const score = (c: T) => (`${c.title} ${c.description ?? ""}`.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((w) => want.has(w)).length + (c.width >= 1800 && c.width / c.height >= 1.25 ? 0.5 : 0);
  return list.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
}

/**
 * One from each library in turn. Film libraries answer with five clips each, and only the first dozen are
 * looked at: one after the other, the old public-domain films would leave no room for today's.
 */
export function spread<T extends ImageCandidate>(list: T[]): T[] {
  const from = new Map<string, T[]>();
  for (const c of list) {
    const k = c.fingerprint.split(":")[0]!;
    from.set(k, [...(from.get(k) ?? []), c]);
  }
  const rows = [...from.values()];
  return Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => r.slice(i, i + 1))).flat();
}

async function findPhoto(ctx: StageContext, search: ImageSearch, shot: Shot, used: Set<string>, today: string, moment: Moment) {
  try {
    const portrait = shot.type === "quote";
    const what = shot.type === "pricetag" ? "a photograph of the product, clear and alone, for its price tags to hang from" : "a photograph";
    const sharp = (list: ImageCandidate[]) => (moment.upright ? list.filter((c) => strip(c) >= SHARP_STRIP) : list);
    const found = closest(sharp(usable(await search.search(shot.photoQuery ?? ""), used)), `${shot.caption ?? ""} ${shot.heading ?? ""}`);
    // Whoever put a picture in library/photos by hand meant it to be looked at.
    const mine = (c: ImageCandidate) => c.fingerprint.startsWith("own-photo:");
    let list = [...found.filter(mine), ...found.filter((c) => !mine(c))];
    if (portrait) {
      // Someone's face goes beside their words only when the archive itself names them.
      const surname = (shot.photoQuery ?? "").trim().split(/\s+/).at(-1)!.toLowerCase();
      list = list.filter((c) => `${c.title} ${c.description ?? ""}`.toLowerCase().includes(surname));
      if (!ctx.config.assets.pickByEye) return null;
    }
    let pick = await pickByEye(ctx, list, shot, moment, portrait ? "a portrait" : what);
    if (!portrait && (!pick || "searchInstead" in pick)) {
      // One more try: the search suggested by whoever just saw what the archive has, or a broader one.
      const words = (shot.photoQuery ?? "").trim().split(/\s+/);
      const next = pick?.searchInstead ?? (!list.length && words.length > 2 ? words.slice(0, -1).join(" ") : null);
      if (!next) return null;
      log.info(`${shot.id}: searching again for "${next}"`);
      const looked = new Set(list.slice(0, lookAt(list)).map((c) => c.fingerprint));
      const again = sharp(usable(await search.search(next), used)).filter((c) => !looked.has(c.fingerprint));
      pick = await pickByEye(ctx, again, shot, moment, what, next);
    }
    if (!pick || "searchInstead" in pick) return null;
    const c = pick.candidate;
    const rel = `assets/photos/${shot.id}.${/\.png($|\?)/i.test(c.downloadUrl) ? "png" : "jpg"}`;
    await search.download(c, ctx.store.path(rel));
    const file = fs.readFileSync(ctx.store.path(rel));
    const size = imageSize(file) ?? { width: c.width, height: c.height };
    const entry: LedgerEntry = {
      id: `photo-${shot.id}`, kind: "photo", file: rel, source: c.fingerprint, sourceUrl: c.pageUrl, author: c.author, license: c.license, licenseUrl: c.licenseUrl,
      attribution: credit(c), allowsTvAndLicensing: c.allowsTvAndLicensing, aiGenerated: false, retrieved: today, sha256: sha256(file),
    };
    return { entry, focus: pick.focus, caption: pick.caption, aspect: size.width / Math.max(1, size.height), fillsFrame: size.width >= 1800, subject: pick.subject };
  } catch (e) {
    if (stopsTheRun(e)) throw e; // out of budget is not "no picture found"
    log.warn(`${shot.id}: photo search failed: ${(e as Error).message}`);
    return null;
  }
}

// The frame is filled by the renderer: Remotion's ffmpeg has no crop or fps filter.
export const cutClip = (from: string, at: number, seconds: number, fps: number, to: string, height = 1080) =>
  ffmpeg(["-ss", at.toFixed(2), "-i", from, "-t", String(seconds), "-an", "-r", String(fps), "-vf", `scale=-2:${height}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "14", to]);
export const cutFrame = (from: string, at: number, to: string) => ffmpeg(["-ss", at.toFixed(2), "-i", from, "-frames:v", "1", "-vf", "scale=720:-2", to]);

const MomentLlm = z.object({ choice: z.number().int().describe("The frame where the clip should start, or 0 if none is usable"), reason: z.string() });

/** A film clip: chosen by its poster frame, then cut from the best moment in it. */
async function findFootage(ctx: StageContext, search: FootageSearch, shot: Shot, used: Set<string>, today: string, moment: Moment) {
  const raw = ctx.store.path(`assets/footage/${shot.id}.source`);
  try {
    // Longer than the estimate, because the real narration may run slower.
    const need = Math.ceil(moment.seconds * 1.35 + 2.5);
    // In the libraries' own order (yours, today's stock, then the archives), not by license as photographs are.
    const films = async (q: string) => {
      const all = await search.search(q);
      const ok = new Set(usable(all, used).filter((c) => c.durationSec >= need + 1));
      return spread(all.filter((c) => ok.has(c)));
    };
    const list = await films(shot.photoQuery ?? "");
    let pick = await pickByEye(ctx, list, shot, moment, FILMS);
    if (!pick || "searchInstead" in pick) {
      // The same second chance a photograph gets, before giving up on movement.
      const words = (shot.photoQuery ?? "").trim().split(/\s+/);
      const next = pick?.searchInstead ?? (!list.length && words.length > 2 ? words.slice(0, -1).join(" ") : null);
      if (!next) return null;
      log.info(`${shot.id}: searching the film libraries again for "${next}"`);
      const looked = new Set(list.slice(0, lookAt(list, FILMS)).map((c) => c.fingerprint));
      pick = await pickByEye(ctx, (await films(next)).filter((c) => !looked.has(c.fingerprint)), shot, moment, FILMS, next);
    }
    if (!pick || "searchInstead" in pick) return null;
    const c = pick.candidate;
    fs.mkdirSync(path.dirname(raw), { recursive: true });
    await search.download(c, raw);
    // Moments spread through the film, past its titles: more of them when it is long.
    const span = c.durationSec - need;
    const looks = c.durationSec > 240 ? 14 : 6;
    const starts = Array.from({ length: looks }, (_, i) => span * (0.06 + (0.86 * i) / (looks - 1)));
    let at = starts[1]!;
    if (ctx.config.assets.pickByEye) {
      const frames: { at: number; base64: string }[] = [];
      for (const [i, s] of starts.entries()) {
        const jpg = ctx.store.path(`assets/footage/${shot.id}-${i}.png`);
        await cutFrame(raw, s + 0.8, jpg);
        frames.push({ at: s, base64: fs.readFileSync(jpg).toString("base64") });
        fs.rmSync(jpg);
      }
      const out = await cached(ctx.store, `assets/picks/${shot.id}-moment.json`, [c.fingerprint, starts, moment.narration, NO_FACES], () =>
        ctx.llm.json({
          role: "visual_planner",
          effort: "low",
          label: `assets.moment ${shot.id}`,
          system: loadPrompt(ctx.root, "photo-pick").text,
          input: [
            { type: "text", text: `These are ${frames.length} moments from one archive film, "${c.title}". Narration: "${moment.narration}". Choose the frame where a ${need}-second clip should start: a clear, steady picture of the subject, with no titles, no one talking to the camera, and no black frame. ${NO_FACES} 0 if none will do.` },
            ...frames.flatMap((f, i) => [{ type: "text" as const, text: `Frame ${i + 1}, at ${f.at.toFixed(0)}s` }, { type: "image" as const, mediaType: "image/png" as const, base64: f.base64 }]),
          ],
          output: { name: "clip_moment", schema: MomentLlm },
        }),
      );
      const chosen = starts[out.choice - 1];
      if (chosen === undefined) return null;
      at = chosen;
    }
    const rel = `assets/footage/${shot.id}.mp4`;
    await cutClip(raw, at, need, ctx.config.render.fps, ctx.store.path(rel), moment.upright ? 1920 : 1080);
    const entry: LedgerEntry = {
      id: `footage-${shot.id}`, kind: "stock", file: rel, source: c.fingerprint, sourceUrl: c.pageUrl, author: c.author, license: c.license, licenseUrl: c.licenseUrl,
      attribution: credit(c), allowsTvAndLicensing: c.allowsTvAndLicensing, aiGenerated: false, retrieved: today, sha256: sha256(fs.readFileSync(ctx.store.path(rel))),
    };
    return { entry, caption: pick.caption, seconds: need, focus: moment.upright ? pick.focus : null };
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    log.warn(`${shot.id}: footage search failed: ${(e as Error).message}`);
    return null;
  } finally {
    fs.rmSync(raw, { force: true });
  }
}

function pickMusic(ctx: StageContext, used: Set<string>): LedgerEntry | null {
  const dir = path.join(ctx.root, ctx.config.assets.musicDir);
  const indexFile = path.join(dir, "index.json");
  if (!fs.existsSync(indexFile)) return null;
  const tracks = MusicIndex.parse(JSON.parse(fs.readFileSync(indexFile, "utf8"))).filter((t) => fs.existsSync(path.join(dir, t.file)));
  if (!tracks.length) return null;
  const t = tracks.find((x) => !used.has(`music:${x.file}`)) ?? tracks[0]!;
  const rel = `assets/music/${path.basename(t.file)}`;
  fs.mkdirSync(ctx.store.path("assets/music"), { recursive: true });
  fs.copyFileSync(path.join(dir, t.file), ctx.store.path(rel));
  return {
    id: "music",
    kind: "music",
    file: rel,
    source: `music:${t.file}`,
    sourceUrl: null,
    author: null,
    license: t.license,
    licenseUrl: null,
    attribution: t.attribution,
    allowsTvAndLicensing: t.allowsTvAndLicensing,
    aiGenerated: false,
    retrieved: new Date().toISOString().slice(0, 10),
    sha256: sha256(fs.readFileSync(ctx.store.path(rel))),
  };
}

function creditsMarkdown(entries: LedgerEntry[]): string {
  const credits = entries.filter((e) => e.attribution);
  return ["## Credits", ...(credits.length ? credits.map((e) => `- ${e.attribution}${e.sourceUrl ? ` (${e.sourceUrl})` : ""}`) : ["- All visuals are original work."]), ""].join("\n");
}
