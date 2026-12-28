// Modern stock film. Three free services with a key (Pexels, Pixabay, Coverr) and a folder of your own clips.
// Stock is generic: it shows a shopper, not this company's shopper, and the picker is told so.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { imageSize } from "../core/image-size";
import { ffmpeg, probeVideo } from "../core/media";
import type { FootageCandidate, FootageSearch, ImageCandidate, ImageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const UA = "faceless-pipeline/0.1 (stock film search)";
const MAX_BYTES = 300e6;

async function json<T>(name: string, url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(30_000) });
  // The address can hold the key, so it is never part of the message.
  if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** The smallest version that still fills a 1080p frame, else the largest there is. For an upright frame, an upright film or a strip of a large wide one. */
export function bestFile<T extends { width: number; height: number }>(files: T[], upright = false): T | undefined {
  if (upright) {
    const strip = (f: T) => Math.min(f.width, (f.height * 9) / 16);
    const up = [...files].sort((a, b) => strip(a) - strip(b));
    return up.find((f) => strip(f) >= 1070) ?? up.at(-1);
  }
  const wide = files.filter((f) => f.width > f.height).sort((a, b) => a.height - b.height);
  return wide.find((f) => f.height >= 1080) ?? wide.at(-1);
}

interface PexelsVideo { id: number; url: string; image: string; duration: number; user: { name: string }; video_files: { link: string; file_type: string; width: number | null; height: number | null }[] }
/** "https://www.pexels.com/video/a-woman-pushing-a-cart-1234/" says what the clip shows. */
const slugTitle = (url: string) => (url.split("/").filter(Boolean).at(-1) ?? "").replace(/-?\d+$/, "").replace(/-/g, " ").trim();

export class PexelsFootage implements FootageSearch {
  readonly name: string;
  constructor(private readonly key: string, private readonly upright = false) {
    this.name = upright ? "pexels-upright" : "pexels"; // a shelf of its own for remembered searches
  }
  async search(text: string): Promise<FootageCandidate[]> {
    const q = new URLSearchParams({ query: text, per_page: "8", orientation: this.upright ? "portrait" : "landscape" });
    const { videos } = await json<{ videos: PexelsVideo[] }>("Pexels", `https://api.pexels.com/v1/videos/search?${q}`, { Authorization: this.key });
    return videos.flatMap((v) => {
      const f = bestFile(v.video_files.filter((x): x is typeof x & { width: number; height: number } => x.file_type === "video/mp4" && Boolean(x.width && x.height)), this.upright);
      return f ? [{
        title: slugTitle(v.url) || text, pageUrl: v.url, downloadUrl: f.link, previewUrl: v.image, via: "Pexels", width: f.width, height: f.height, mime: "video/mp4", author: v.user.name,
        license: "Pexels License", licenseUrl: "https://www.pexels.com/license/", attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `pexels:${v.id}`, durationSec: v.duration,
      }] : [];
    });
  }
  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, UA, MAX_BYTES);
  }
}

interface PixabayVideo { id: number; pageURL: string; tags: string; duration: number; user: string; isAiGenerated?: boolean; videos: Record<string, { url: string; width: number; height: number; thumbnail?: string }> }
export class PixabayFootage implements FootageSearch {
  readonly name = "pixabay";
  constructor(private readonly key: string) {}
  async search(text: string): Promise<FootageCandidate[]> {
    const q = new URLSearchParams({ key: this.key, q: text.slice(0, 100), video_type: "film", safesearch: "true", per_page: "8" });
    const { hits } = await json<{ hits: PixabayVideo[] }>("Pixabay", `https://pixabay.com/api/videos/?${q}`);
    return hits.flatMap((v) => {
      const f = bestFile(Object.values(v.videos).filter((x) => x.url));
      // Film made by a model is not a picture of anything.
      return f && !v.isAiGenerated && !/\bai[- ]generated\b/i.test(v.tags) ? [{
        title: v.tags, pageUrl: v.pageURL, downloadUrl: f.url, previewUrl: f.thumbnail, via: "Pixabay", width: f.width, height: f.height, mime: "video/mp4", author: v.user,
        license: "Pixabay Content License", licenseUrl: "https://pixabay.com/service/license-summary/", attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `pixabay:${v.id}`, durationSec: v.duration,
      }] : [];
    });
  }
  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, UA, MAX_BYTES);
  }
}

interface CoverrVideo { id: string; title: string; description?: string | null; tags?: string[]; thumbnail?: string; poster?: string; is_vertical?: boolean; is_premium?: boolean; is_ai_generated?: boolean; duration: number | string; max_width?: number | null; max_height?: number | null; urls?: { mp4?: string; mp4_download?: string } }
/** Said once in the description of any film that uses Coverr: the free API asks for it. */
export const COVERR_CREDIT = "Videos by Coverr (coverr.co)";
export class CoverrFootage implements FootageSearch {
  readonly name: string;
  private restUntil = 0;
  constructor(private readonly key: string, private readonly upright = false) {
    this.name = upright ? "coverr-upright" : "coverr";
  }
  async search(text: string): Promise<FootageCandidate[]> {
    const found = await this.ask(text);
    // Coverr wants every word to match: "delivery van" finds nothing where "delivery" does. The longest word says the most.
    const words = text.split(/\s+/).filter(Boolean);
    return found.length || words.length < 2 ? found : this.ask(words.reduce((a, b) => (b.length > a.length ? b : a)));
  }
  private async ask(text: string): Promise<FootageCandidate[]> {
    // A free key gets 50 searches an hour. After a refusal, don't keep knocking.
    if (Date.now() < this.restUntil) throw new Error("Coverr is resting: its hourly limit was reached");
    const q = new URLSearchParams({ query: text, page_size: "12", urls: "true", filter: `is_vertical:${this.upright},is_premium:false,-is_ai_generated:true` });
    const { hits } = await json<{ hits: CoverrVideo[] }>("Coverr", `https://api.coverr.co/videos?${q}`, { "x-api-key": this.key }).catch((e: Error) => {
      // Over the limit is a 403 here ("Exceeded query limit"), though their guide says 429.
      if (/HTTP (403|429)/.test(e.message)) this.restUntil = Date.now() + 15 * 60_000;
      throw e;
    });
    return hits.flatMap((v) => {
      const url = v.urls?.mp4_download || v.urls?.mp4;
      const [w, h] = [v.max_width || (this.upright ? 1080 : 1920), v.max_height || (this.upright ? 1920 : 1080)];
      // Asked for already, but its own filter lets some through: premium files are watermarked, and film made by a model is not a picture of anything.
      if (!url || v.is_premium || v.is_ai_generated || Boolean(v.is_vertical) !== this.upright || h > w !== this.upright || Math.min(w, h) < 720) return [];
      const scale = Math.min(1, 1080 / Math.min(w, h)); // what a free key is given
      return [{
        title: v.title, description: v.description || v.tags?.join(", ") || null, pageUrl: `https://coverr.co/videos/${v.id}`, downloadUrl: new URL(url).href, previewUrl: v.thumbnail ?? v.poster, via: "Coverr", width: Math.round(w * scale), height: Math.round(h * scale), mime: "video/mp4", author: null,
        license: "Coverr License", licenseUrl: "https://coverr.co/license", attributionRequired: true, allowsTvAndLicensing: false, fingerprint: `coverr:${v.id}`, durationSec: Number(v.duration) || 0,
      }];
    });
  }
  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, UA, MAX_BYTES);
  }
}

interface OwnClip { file: string; title?: string; author?: string; license?: string; licenseUrl?: string; url?: string }
/**
 * library/footage/: clips you filmed or downloaded yourself. The file name says what it shows
 * ("shoppers-pushing-carts.mp4"); index.json can add the title, author, license and url of each file.
 */
export class OwnFootage implements FootageSearch {
  readonly name = "library/footage";
  constructor(private readonly dir: string) {}
  async search(text: string): Promise<FootageCandidate[]> {
    const out: FootageCandidate[] = [];
    for (const { file, title, note: n } of ownFiles(this.dir, /\.(mp4|mov|webm|mkv)$/i, text)) {
      const full = path.join(this.dir, file);
      const v = await probeVideo(full);
      const previewUrl = await lookAtFile(full, v.seconds / 2, 480);
      out.push({
        title, pageUrl: n?.url ?? "", previewUrl, downloadUrl: full, via: "", width: v.width, height: v.height, mime: "video/mp4", author: n?.author ?? null, license: n?.license ?? "Supplied by the channel", licenseUrl: n?.licenseUrl ?? null,
        attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `own:${file}`, durationSec: v.seconds,
      });
    }
    return out;
  }
  async download(c: FootageCandidate, file: string): Promise<void> {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(c.downloadUrl, file);
  }
}

/**
 * library/photos/: pictures you took or downloaded yourself, for the sites that don't let a program search
 * them. Named for what they show, like the clips; index.json can add title, author, license and url.
 */
export class OwnPhotos implements ImageSearch {
  readonly name = "library/photos";
  readonly prefix = "own-photo:";
  constructor(private readonly dir: string) {}
  async search(text: string): Promise<ImageCandidate[]> {
    const out: ImageCandidate[] = [];
    for (const { file, title, note: n } of ownFiles(this.dir, /\.(jpe?g|png)$/i, text)) {
      const full = path.join(this.dir, file);
      const size = imageSize(fs.readFileSync(full));
      if (!size) continue;
      out.push({
        title, pageUrl: n?.url ?? "", previewUrl: await lookAtFile(full, 0, 640), downloadUrl: full, via: "", width: size.width, height: size.height, mime: /\.png$/i.test(file) ? "image/png" : "image/jpeg",
        author: n?.author ?? null, license: n?.license ?? "Supplied by the channel", licenseUrl: n?.licenseUrl ?? null, attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `${this.prefix}${file}`,
      });
    }
    return out;
  }
  async download(c: ImageCandidate, file: string): Promise<void> {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(c.downloadUrl, file);
  }
}

/** The files whose name (or title in index.json) shares at least two words with the search, or its only one. */
function ownFiles(dir: string, kind: RegExp, text: string): { file: string; title: string; note?: OwnClip }[] {
  if (!fs.existsSync(dir)) return [];
  const stem = (w: string) => w.toLowerCase().replace(/(ies|es|s|ing)$/, "");
  const words = (s: string) => new Set(s.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).map(stem));
  const index = path.join(dir, "index.json");
  const notes: OwnClip[] = fs.existsSync(index) ? (JSON.parse(fs.readFileSync(index, "utf8")) as OwnClip[]) : [];
  const want = [...words(text)];
  return fs.readdirSync(dir).filter((f) => kind.test(f)).sort().flatMap((file) => {
    const note = notes.find((x) => x.file === file);
    const title = note?.title ?? path.parse(file).name.replace(/[-_]+/g, " ");
    const has = words(title);
    return want.length && want.filter((w) => has.has(w)).length >= Math.min(2, want.length) ? [{ file, title, ...(note ? { note } : {}) }] : [];
  });
}

/** A look at a file for the picker, small enough to travel in the request. */
let looks = 0;
async function lookAtFile(full: string, atSeconds: number, width: number): Promise<string> {
  const still = path.join(os.tmpdir(), `own-${process.pid}-${looks++}.png`);
  await ffmpeg([...(atSeconds ? ["-ss", atSeconds.toFixed(2)] : []), "-i", full, "-frames:v", "1", "-vf", `scale=${width}:-2`, still]);
  const url = `data:image/png;base64,${fs.readFileSync(still).toString("base64")}`;
  fs.rmSync(still, { force: true });
  return url;
}
