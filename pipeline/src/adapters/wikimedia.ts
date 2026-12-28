// Wikimedia Commons archival photos through the MediaWiki API (no key). Only public-domain,
// CC0, CC BY and CC BY-SA files are accepted; NC, ND and fair-use files never are.
import fs from "node:fs";
import path from "node:path";
import { Pace } from "../core/pace";
import type { FootageCandidate, FootageSearch, ImageCandidate, ImageSearch } from "../ports/assets";

const API = "https://commons.wikimedia.org/w/api.php";
const MIN_WIDTH = 1280;
const MAX_FILM_BYTES = 400e6;

interface ExtMeta {
  [k: string]: { value?: string } | undefined;
}

export function classifyLicense(shortName: string): { ok: boolean; tv: boolean } {
  const s = shortName.toLowerCase();
  if (/\bnc\b|non-?commercial|\bnd\b|no ?deriv|fair use|all rights reserved/.test(s)) return { ok: false, tv: false };
  if (/public domain|^pd\b|pd-|cc0|no restrictions/.test(s)) return { ok: true, tv: true };
  if (/cc[ -]by[ -]sa|by-sa/.test(s)) return { ok: true, tv: false }; // share-alike can complicate licensing deals
  if (/cc[ -]by\b|cc-by-\d/.test(s)) return { ok: true, tv: true };
  return { ok: false, tv: false };
}

const stripHtml = (s: string | undefined) => (s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() || null;

interface FileInfo {
  url: string;
  thumburl?: string;
  descriptionurl: string;
  width: number;
  height: number;
  mime: string;
  sha1: string;
  duration?: number;
  extmetadata?: ExtMeta;
  derivatives?: { src: string; type?: string; width: number; height: number }[];
}

/** Set after a search gave up, so that one bad hour at Commons doesn't stall every remaining shot. */
let struggling = false;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Wikimedia's limits (mediawiki.org/wiki/Wikimedia_APIs/Rate_limits, new in 2026): 200 API requests a
 * minute for a tool whose User-Agent gives a contact (a web address or an email), 10 for one that doesn't.
 * Stay a little under. The picture servers aren't counted.
 */
export const wikimediaPerMinute = (userAgent: string) => (/https?:\/\/\S+|[^\s@]+@[^\s@]+\.\w+/.test(userAgent) ? 120 : 9);
let agent = "";
const pace = new Pace("wikimedia", () => wikimediaPerMinute(agent));

function api(userAgent: string, params: Record<string, string>): Promise<Response> {
  agent = userAgent;
  return pace.run(async () => {
    const res = await fetch(`${API}?${new URLSearchParams({ action: "query", format: "json", ...params })}`, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(30_000) });
    if (res.status === 429 || res.status === 503) pace.rest(Math.min(120, Number(res.headers.get("retry-after")) || 5) * 1000);
    return res;
  });
}

/** One API query, returning its pages. Commons answers "too busy" with HTTP 200 and an error body, which is not "no results": wait and ask again. */
async function query(userAgent: string, params: Record<string, string>): Promise<{ title: string; index?: number; imageinfo?: FileInfo[]; videoinfo?: FileInfo[] }[]> {
  let last = "";
  // Busy spells last a minute or two, and the film is made unattended: patience beats a missing picture.
  for (let attempt = 0; attempt < (struggling ? 3 : 7); attempt++) {
    if (attempt) await wait(Math.min(45_000, 2500 * 2 ** (attempt - 1)));
    const res = await api(userAgent, params);
    if (res.status === 429 || res.status >= 500) {
      last = `HTTP ${res.status}`;
      continue;
    }
    if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
    const data = (await res.json()) as { error?: { code?: string; info?: string }; query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: FileInfo[]; videoinfo?: FileInfo[] }> } };
    if (data.error) {
      last = data.error.code ?? data.error.info ?? "unknown error";
      if (/busy|ratelimit|maxlag|timeout|internal/i.test(last)) continue;
      throw new Error(`Wikimedia: ${last}`);
    }
    struggling = false;
    return Object.values(data.query?.pages ?? {}).sort((x, y) => (x.index ?? 0) - (y.index ?? 0));
  }
  struggling = true;
  throw new Error(`Wikimedia search kept failing (${last})`);
}

/** Downloads a file. Given several addresses (large to small), it takes the first that answers and is patient only with the last. */
export async function downloadTo(url: string | string[], file: string, userAgent: string, maxBytes = 60e6, retries = 3): Promise<void> {
  if (Array.isArray(url)) {
    for (const u of url.slice(0, -1)) {
      try {
        return await downloadTo(u, file, userAgent, maxBytes, 0);
      } catch {
        // the next size down
      }
    }
    return downloadTo(url.at(-1)!, file, userAgent, maxBytes, retries);
  }
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(10 * 60_000) });
    if (res.status !== 429 && res.status !== 503) break;
    if (attempt >= retries) break;
    // Asked to slow down: wait as long as the server says.
    await res.body?.cancel();
    const asked = Number(res.headers.get("retry-after"));
    await wait(Math.min(90, Number.isFinite(asked) && asked > 0 ? asked : 10 * 2 ** attempt) * 1000);
  }
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > maxBytes) throw new Error(`file is larger than ${Math.round(maxBytes / 1e6)} MB`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/**
 * Commons serves pictures only in standard widths (960, 1280, 1920, 3840; any other is refused) and never
 * larger than the original. Asked for the 960 one, the others differ only in the number.
 */
export function sizes(ii: Pick<FileInfo, "url" | "thumburl" | "width" | "mime">): Pick<ImageCandidate, "downloadUrl" | "smallerUrls" | "previewUrl"> {
  const at = (w: number) => ii.thumburl?.replace(/(\/(?:[a-z0-9]+-)*)960px-/, `$1${w}px-`);
  if (!ii.thumburl || at(1) === ii.thumburl) return { downloadUrl: ii.thumburl ?? ii.url, previewUrl: ii.thumburl };
  const scaled = [3840, 1920, 1280, 960].filter((w) => w < ii.width).map((w) => at(w)!);
  // An original up to 3840 wide is used as it is, unless it's a scan no browser shows.
  const [first, ...rest] = ii.width <= 3840 && /^image\/(jpeg|png)$/.test(ii.mime) ? [ii.url, ...scaled] : scaled;
  return { downloadUrl: first ?? ii.url, smallerUrls: rest, previewUrl: ii.thumburl };
}

function candidate(title: string, ii: FileInfo): ImageCandidate | null {
  const meta = ii.extmetadata ?? {};
  const license = meta.LicenseShortName?.value ?? "";
  const cls = classifyLicense(license);
  if (!cls.ok) return null;
  return {
    title: title.replace(/^File:/, ""),
    pageUrl: ii.descriptionurl,
    ...sizes(ii),
    via: "Wikimedia Commons",
    description: stripHtml(meta.ImageDescription?.value)?.slice(0, 300) ?? null,
    width: ii.width,
    height: ii.height,
    mime: ii.mime,
    author: stripHtml(meta.Artist?.value),
    license,
    licenseUrl: meta.LicenseUrl?.value ?? null,
    attributionRequired: meta.AttributionRequired?.value === "true",
    allowsTvAndLicensing: cls.tv,
    fingerprint: `commons:${ii.sha1}`,
  };
}

export class WikimediaSearch implements ImageSearch {
  readonly name = "wikimedia";
  readonly prefix = "commons:";
  constructor(private readonly userAgent: string) {}

  async search(text: string): Promise<ImageCandidate[]> {
    const pages = await query(this.userAgent, {
      generator: "search",
      gsrsearch: `${text} filetype:bitmap`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata|sha1",
      iiurlwidth: "960",
    });
    return this.photos(pages);
  }

  private photos(pages: { title: string; imageinfo?: FileInfo[] }[]): ImageCandidate[] {
    return pages.flatMap((p) => {
      const ii = p.imageinfo?.[0];
      // TIFF scans are fine: Commons serves their previews (what we download) as JPEG.
      if (!ii || !/^image\/(jpeg|png|tiff)$/.test(ii.mime) || ii.width < MIN_WIDTH) return [];
      const c = candidate(p.title, ii);
      return c ? [c] : [];
    });
  }

  /** Categories don't go through the search engine, so they answer even when it is swamped. */
  async collections(subject: string): Promise<{ name: string; files: number }[]> {
    const name = subject.trim();
    if (!name) return [];
    const res = await api(this.userAgent, { list: "allcategories", acprefix: name.charAt(0).toUpperCase() + name.slice(1), aclimit: "150", acprop: "size", acmin: "2" });
    if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
    const data = (await res.json()) as { query?: { allcategories?: { "*": string; files: number }[] } };
    return (data.query?.allcategories ?? []).filter((c) => c.files >= 2 && !/\b(logos?|maps?|receipts?|icons?|svg|signs? of)\b/i.test(c["*"])).map((c) => ({ name: c["*"], files: c.files }));
  }

  async collection(name: string): Promise<ImageCandidate[]> {
    const pages = await query(this.userAgent, {
      generator: "categorymembers",
      gcmtitle: `Category:${name}`,
      gcmtype: "file",
      gcmlimit: "50",
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata|sha1",
      iiurlwidth: "960",
    });
    return this.photos(pages);
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo([c.downloadUrl, ...(c.smallerUrls ?? [])], file, this.userAgent);
  }
}

/** Archival footage from Commons, in its web-sized version (720p or 1080p). */
export class WikimediaFootage implements FootageSearch {
  readonly name = "wikimedia-video";
  constructor(private readonly userAgent: string) {}

  async search(text: string): Promise<FootageCandidate[]> {
    const pages = await query(this.userAgent, {
      generator: "search",
      gsrsearch: `${text} filetype:video`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "videoinfo",
      viprop: "url|size|mime|extmetadata|sha1|derivatives",
      viurlwidth: "960",
    });
    return pages.flatMap((p) => {
      const v = p.videoinfo?.[0];
      if (!v || !v.duration || v.height < 700 || v.width / v.height < 1.2 || v.duration > 600) return [];
      const c = candidate(p.title, v);
      // The largest version up to 1080p; the original only when it is already web-sized.
      const web = (v.derivatives ?? []).filter((d) => d.height >= 700 && d.height <= 1090 && /webm|mp4/.test(d.type ?? "")).sort((x, y) => y.height - x.height)[0];
      const src = web?.src ?? (v.height <= 1090 ? v.url : undefined);
      return c && src ? [{ ...c, downloadUrl: src, previewUrl: v.thumburl, durationSec: v.duration }] : [];
    });
  }

  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent, MAX_FILM_BYTES);
  }
}
