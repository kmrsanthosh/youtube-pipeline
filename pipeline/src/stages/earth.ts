// Google Earth Studio shots. Its 3D pictures are far better than any free imagery, but it is a
// website with no API. Once you have signed in (earth-login), each zoom is made there by itself, with
// the camera arriving on the words that name the place. Without that, or when Google's site gets in
// the way, the pipeline says exactly what to make (place, length, settings), waits, checks what comes
// back, and lays the labels over it. Skipping it uses the free pictures the assets stage already fetched.
import fs from "node:fs";
import path from "node:path";
import { lead } from "../../render/timing";
import { type Dive, earthProject, groundAt } from "../adapters/earth-project";
import { type EarthRenderer, NotSignedIn } from "../adapters/earth-studio";
import { log } from "../core/log";
import { piece } from "../core/progress";
import { exec, ffmpeg, ffprobePath, probeVideo } from "../core/media";
import type { Stage, StageContext } from "../core/runner";
import { sha256, slugify } from "../core/store";
import { onTheCard } from "../core/turns";
import type { LedgerEntry, Shot } from "../schemas";
import { buildRenderProps } from "./render";

export interface EarthTask {
  shot: string;
  slug: string;
  place: string;
  label: string;
  seconds: number;
  lat: number | null;
  lon: number | null;
  file: string;
  ready: boolean;
  /** The camera move the narration asks for; null when the place's position isn't known. */
  move: Omit<Dive, "ground"> | null;
  /** Width of the hand-drawn ring round the site, in pixels of a 1920-wide frame. */
  ring: number;
}

/** Google's licence doesn't cover a film about these being shown there; the free pictures are used. */
const NOT_LICENSED = /^(china|people's republic of china|cuba|iran|north korea|syria|vietnam|viet nam)$/i;
/** Frames kept past the end of the shot, for the dissolve into the next one. */
const TAIL = 20;
/** A move is made again when the narration has shifted by more than this. */
const SLACK = 4;

const sourcesOf = (slug: string) => `earth/${slug}.txt`;
/** Earth Studio's own list of whose pictures it used, each named once. */
export function sourceList(text: string): string {
  const parts = text.replace(/\s+/g, " ").replace(/, (Inc|Ltd|LLC|Corp)\b/g, " $1").split(",").map((x) => x.trim().replace(/^Data /, "")).filter(Boolean);
  return [...new Set(parts)].join(", ");
}
const planOf = (slug: string) => `earth/${slug}.json`;
/** Clips you made yourself have no plan and are always used; one made here must still fit the narration. */
function fits(store: Store, slug: string, move: EarthTask["move"]): boolean {
  if (!store.has(planOf(slug)) || !move) return true;
  const was = store.readJson<Dive>(planOf(slug));
  return Math.abs(was.frames - move.frames) <= SLACK && was.frames >= move.frames - 2 && Math.abs(was.townAt - move.townAt) <= SLACK && Math.abs(was.siteAt - move.siteAt) <= SLACK && was.lat === move.lat && was.lon === move.lon && was.site === move.site;
}

/** From the country to the site in the time the narration gives it. */
export function moveFor(a: NonNullable<Shot["aerial"]>, r: { startFrame: number; durationInFrames: number; pre: number; cues?: number[] }, fps: number): { move: Omit<Dive, "ground">; ring: number } | null {
  if (a.lat == null || a.lon == null || (r.cues?.length ?? 0) < 3) return null;
  const near = a.layers.at(-1)!.width;
  const size = a.outline ? 2 * near * Math.max(...a.outline.flat().map(Math.abs)) : 60;
  const site = Math.round(Math.max(300, Math.min(3000, size * 2.8)));
  return {
    move: { lat: a.lat, lon: a.lon, fps, frames: r.pre + r.durationInFrames + TAIL, townAt: r.pre + r.cues![1]!, siteAt: r.pre + r.cues![2]!, wide: a.layers[0]!.width, town: Math.max(16_000, site * 4), site },
    ring: Math.round(Math.max(300, Math.min(900, (size / site) * 1920 * 1.3))),
  };
}
type Ctx = Pick<StageContext, "store" | "config">;
type Store = StageContext["store"];

/** Clips are kept by place, not shot number: a new shot plan never puts one town's clip on another. */
const slugOf = (s: NonNullable<Shot["site"]>) => slugify([s.name, s.town, s.country].join(" "));
const SKIP = "earth/skipped.json";
const skipped = (store: Store): string[] => (store.has(SKIP) ? store.readJson<string[]>(SKIP) : []);

export function earthTasks(ctx: StageContext): EarthTask[] {
  const zooms = new Map(ctx.store.readJson<{ shots: Shot[] }>("shots.json").shots.filter((s) => s.type === "zoom" && s.site).map((s) => [s.id, s]));
  if (!zooms.size) return [];
  const { props } = buildRenderProps(ctx, { planned: true });
  return props.shots.flatMap((r) => {
    const s = zooms.get(r.id);
    if (!s?.site) return [];
    const slug = slugOf(s.site);
    const file = `earth/${slug}.mp4`;
    const made = s.aerial ? moveFor(s.aerial, { ...r, pre: Math.min(lead(r.enter), r.startFrame) }, props.fps) : null;
    return [{ shot: r.id, slug, place: [s.site.name, s.site.town, s.site.region, s.site.country].filter(Boolean).join(", "), label: s.site.label, seconds: Math.ceil((r.durationInFrames / props.fps) * 2) / 2, lat: s.aerial?.lat ?? null, lon: s.aerial?.lon ?? null, file, ready: ctx.store.has(file) && fits(ctx.store, slug, made?.move ?? null), move: made?.move ?? null, ring: made?.ring ?? 420 }];
  });
}

/** The building's outline as a map overlay: Earth Studio drapes it over the ground, so it stays put as the camera moves. */
export function outlineKml(name: string, lat: number, lon: number, metres: [number, number][]): string {
  const at = metres.map(([x, y]) => [lon + x / (111_320 * Math.cos((lat * Math.PI) / 180)), lat - y / 110_950]);
  if (at.length && (at[0]![0] !== at.at(-1)![0] || at[0]![1] !== at.at(-1)![1])) at.push(at[0]!);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // KML colours run alpha, blue, green, red: this is the channel's signal orange, #C2410C.
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(name)}</name>
<Style id="site"><LineStyle><color>ff0c41c2</color><width>5</width></LineStyle><PolyStyle><color>400c41c2</color></PolyStyle></Style>
<Placemark><name>${esc(name)}</name><styleUrl>#site</styleUrl><Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>
${at.map(([x, y]) => `${x!.toFixed(7)},${y!.toFixed(7)},0`).join("\n")}
</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>
`;
}

function guide(id: string, tasks: EarthTask[], store: Store, fps: number): string {
  return [
    `# Google Earth Studio: ${tasks.length} shot${tasks.length > 1 ? "s" : ""} to make`,
    "",
    "Open https://earth.google.com/studio in Chrome, signed in with a Google account that has access (it's free; Google approves new accounts).",
    ...tasks.flatMap((t) => [
      "",
      `## ${t.shot}: ${t.place}${t.ready ? " (done)" : ""}`,
      "",
      `1. Choose Quick Start, then **Zoom-To**.`,
      `2. Destination: ${t.lat === null ? `search for "${t.place}"` : `**${t.lat.toFixed(6)}, ${t.lon!.toFixed(6)}**. To check the spot: https://www.google.com/maps/@${t.lat.toFixed(6)},${t.lon!.toFixed(6)},400m/data=!3m1!1e3`}`,
      `3. Start far out, with the whole country in view. End with the building about a third of the frame wide, tilted 40 to 60 degrees where the city is in 3D, or straight down where it is flat. If it looks fuzzy, move back.`,
      `4. Length **${t.seconds} seconds**, ${fps} frames a second, size **3840 x 2160**.`,
      ...(store.has(`earth/${t.slug}.kml`) ? [`5. To mark the building, import \`earth/${t.slug}.kml\` under Overlays.`] : []),
      `${store.has(`earth/${t.slug}.kml`) ? 6 : 5}. Render. Set the attribution to the **bottom right** and leave it on: Google requires it, and our labels sit bottom left. A local render (JPEG frames, texture quality High) is the sharpest; a cloud render (.mp4) is easier.`,
      `${store.has(`earth/${t.slug}.kml`) ? 7 : 6}. Hand it over: \`npm run pipe -- earth ${id} ${t.shot} "<the .mp4, or the folder of frames>"\``,
    ]),
    "",
    `To use the free pictures instead: \`npm run pipe -- earth ${id} --skip\``,
    "",
  ].join("\n");
}

/** The numbered frames in a folder (or one folder down), as an ffmpeg pattern. */
export function frameSequence(dir: string): { pattern: string; start: number; count: number } {
  const dirs = [dir, ...fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name))];
  for (const d of dirs) {
    const found = fs.readdirSync(d).flatMap((f) => {
      const m = /^(.*?)(\d+)\.(jpe?g|png)$/i.exec(f);
      return m ? [{ prefix: m[1]!, n: Number(m[2]), pad: m[2]!.length, ext: m[3]! }] : [];
    });
    if (found.length < 10) continue;
    found.sort((a, b) => a.n - b.n);
    const [a, z] = [found[0]!, found.at(-1)!];
    if (found.some((x) => x.prefix !== a.prefix || x.ext !== a.ext)) throw new Error(`${d} holds more than one set of frames`);
    if (z.n - a.n + 1 !== found.length) throw new Error(`${d} is missing ${z.n - a.n + 1 - found.length} frame(s): render it again`);
    const padded = found.every((x) => x.pad === a.pad);
    return { pattern: path.join(d, `${a.prefix}`).replace(/%/g, "%%") + `${padded ? `%0${a.pad}d` : "%d"}.${a.ext}`, start: a.n, count: found.length };
  }
  throw new Error(`no numbered frames (.jpg or .png) in ${dir}`);
}

/** Whether a clip can go in the film as it is. Cropping it would cut Google's credit off, so its shape has to be right. */
export function clipProblem(v: { width: number; height: number; seconds: number }, needed: number): string | null {
  if (v.width < 1920) return `it is ${v.width} x ${v.height}: render at 3840 x 2160 (1920 x 1080 at the least)`;
  if (Math.abs(v.width / v.height - 16 / 9) > 0.01) return `it is ${v.width} x ${v.height}: render at 3840 x 2160, so nothing (Google's credit included) is cropped`;
  if (v.seconds < needed * 0.6 || v.seconds > needed * 1.7) return `it lasts ${v.seconds.toFixed(1)} seconds and the shot needs about ${needed}: change the project's length and render again`;
  return null;
}

export async function addEarthClip(ctx: Ctx, task: EarthTask, source: string): Promise<{ width: number; height: number; seconds: number }> {
  if (!fs.existsSync(source)) throw new Error(`${source} doesn't exist`);
  const { store, config } = ctx;
  fs.mkdirSync(store.path("earth"), { recursive: true });
  const tmp = store.path(`earth/${task.slug}.part.mp4`);
  const encode = ["-an", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", tmp];
  try {
    if (fs.statSync(source).isDirectory()) {
      const s = frameSequence(source);
      await ffmpeg(["-framerate", String(config.render.fps), "-start_number", String(s.start), "-i", s.pattern, ...encode]);
    } else {
      const { stdout } = await exec(ffprobePath(), ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,pix_fmt", "-of", "csv=p=0", source]);
      // Google's own .mp4 goes in untouched; anything else is converted once, at near-lossless quality.
      await ffmpeg(["-i", source, ...(/^h264,yuv420p\s*$/.test(stdout) ? ["-an", "-c:v", "copy", "-movflags", "+faststart", tmp] : encode)]);
    }
    const v = await probeVideo(tmp);
    const why = clipProblem(v, task.seconds);
    if (why) throw new Error(why);
    fs.renameSync(tmp, store.path(task.file));
    fs.rmSync(store.path(planOf(task.slug)), { force: true });
    fs.rmSync(store.path(sourcesOf(task.slug)), { force: true });
    const list = [source, path.dirname(source)].map((d) => path.join(d, "ImagerySources.txt")).find((f) => fs.existsSync(f));
    if (list) fs.writeFileSync(store.path(sourcesOf(task.slug)), sourceList(fs.readFileSync(list, "utf8")));
    store.writeJson(SKIP, skipped(store).filter((x) => x !== task.slug));
    return v;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** Makes one zoom in Earth Studio, start to finish. */
async function makeClip(ctx: StageContext, renderer: EarthRenderer, t: EarthTask): Promise<void> {
  if (!t.move) throw new Error("its position isn't known");
  const dive: Dive = { ...t.move, ground: await groundAt(t.move.lat, t.move.lon) };
  const frames = ctx.store.path(`earth/frames-${t.slug}`);
  log.info(`Google Earth Studio: making ${t.shot}, ${t.place} (${dive.frames} frames, in its own Chrome window; you can cover it but not close or minimise it)`);
  await renderer.render(earthProject(dive, t.slug, { width: 3840, height: 2160 }), dive.frames, frames);
  await addEarthClip(ctx, t, frames);
  ctx.store.writeJson(planOf(t.slug), dive);
  fs.rmSync(frames, { recursive: true, force: true });
}

export const skipEarth = (store: Store, tasks: EarthTask[]) => store.writeJson(SKIP, [...new Set([...skipped(store), ...tasks.filter((t) => !t.ready).map((t) => t.slug)])]);

export const makeEarthStage = (rendererFor: () => EarthRenderer | null): Stage => ({
  name: "earth",
  inputs: () => ["shots.json", "voice/timings.json"],
  outputs: ["earth/index.json"],
  prompts: [],
  configKeys: ["assets"],
  extraHash: ({ store }) => {
    const dir = store.path("earth");
    const clips = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".mp4") && !f.endsWith(".part.mp4")).map((f) => `${f}:${fs.statSync(path.join(dir, f)).size}:${fs.statSync(path.join(dir, f)).mtimeMs}`) : [];
    return sha256([...clips, ...skipped(store)].join("|"));
  },
  run: async (ctx) => {
    const { store, config } = ctx;
    let tasks = earthTasks(ctx);
    const countries = new Map(store.readJson<{ shots: Shot[] }>("shots.json").shots.map((s) => [s.id, s.site?.country ?? ""]));
    const barred = tasks.filter((t) => !t.ready && NOT_LICENSED.test((countries.get(t.shot) ?? "").trim()));
    if (barred.length && config.assets.earthStudio) log.info(`Google Earth isn't licensed for showing in ${[...new Set(barred.map((t) => countries.get(t.shot)))].join(", ")}: free pictures used`);
    const toMake = () => (config.assets.earthStudio ? tasks.filter((t) => !t.ready && !barred.some((b) => b.slug === t.slug) && !skipped(store).includes(t.slug)) : []);
    const renderer = toMake().length ? rendererFor() : null;
    let trouble = "";
    if (renderer?.signedIn()) {
      const done = new Set<string>();
      const clips = new Set(toMake().map((t) => t.slug)).size;
      for (const t of toMake()) {
        if (done.has(t.slug)) continue;
        piece(done.size, clips);
        done.add(t.slug);
        try {
          // One at a time for its Chrome profile too: a second window on it closes the first.
          await onTheCard(() => makeClip(ctx, renderer, t));
        } catch (e) {
          trouble = (e as Error).message;
          log.warn(`Google Earth Studio, ${t.shot}: ${trouble}`);
          if (e instanceof NotSignedIn) break;
        }
      }
      tasks = earthTasks(ctx);
    } else if (renderer) trouble = "sign in once with npm run pipe -- earth-login and these are made for you";
    const waiting = toMake();
    if (waiting.length) {
      fs.mkdirSync(store.path("earth"), { recursive: true });
      const shots = new Map(store.readJson<{ shots: Shot[] }>("shots.json").shots.map((s) => [s.id, s]));
      for (const t of waiting) {
        const a = shots.get(t.shot)?.aerial;
        const near = a?.layers.at(-1)?.width;
        if (a?.outline && near && t.lat !== null) fs.writeFileSync(store.path(`earth/${t.slug}.kml`), outlineKml(t.label, t.lat, t.lon!, a.outline.map(([x, y]) => [x * near, y * near])));
      }
      fs.writeFileSync(store.path("earth/TO-DO.md"), guide(store.id, tasks, store, config.render.fps));
      return { status: "waiting", message: `${waiting.length} Google Earth shot${waiting.length > 1 ? "s" : ""} to make: ${waiting.map((t) => `${t.shot} ${t.place} (${t.seconds} s)`).join("; ")}. ${trouble ? `Not made automatically: ${trouble}. ` : ""}Run it again to retry, or make them by hand. Steps: ${store.path("earth/TO-DO.md")}. Or use the free pictures: npm run pipe -- earth ${store.id} --skip` };
    }
    const used = tasks.filter((t) => t.ready);
    const index: Record<string, { file: string; seconds: number; ring: number | null; credit: string }> = {};
    const entries: LedgerEntry[] = [];
    const today = new Date().toISOString().slice(0, 10);
    for (const t of used) {
      const providers = store.has(sourcesOf(t.slug)) ? store.readText(sourcesOf(t.slug)).trim() : "";
      const credit = `Imagery: Google Earth${providers ? ` / ${providers}` : ""}`;
      index[t.shot] = { file: t.file, seconds: (await probeVideo(store.path(t.file))).seconds, ring: store.has(planOf(t.slug)) ? t.ring : null, credit };
      entries.push({ id: `earth-${t.shot}`, kind: "aerial", file: t.file, source: "Google Earth Studio", sourceUrl: "https://earth.google.com/studio/", author: "Google and its imagery providers, named on screen", license: "Google Earth permissions: online video, with on-screen attribution; not for adverts or promotion", licenseUrl: "https://about.google/brand-resource-center/products-and-services/geo-guidelines/", attribution: `Aerial view of ${t.place}: Google Earth${providers ? ` (${providers})` : ""}`, allowsTvAndLicensing: false, aiGenerated: false, retrieved: today, sha256: sha256(fs.readFileSync(store.path(t.file))) });
    }
    store.writeJson("earth/index.json", index);
    store.writeJson("earth/ledger.json", { entries });
    return { status: "done", message: !tasks.length ? "no zooms in this video" : `${used.length} of ${tasks.length} zoom(s) from Google Earth Studio${used.length < tasks.length ? "; the rest use free pictures" : ""}` };
  },
});
