// Wikimedia Commons archival photos through the MediaWiki API (no key). Only public-domain,
// CC0, CC BY and CC BY-SA files are accepted; NC, ND and fair-use files never are.
import fs from "node:fs";
import path from "node:path";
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

/** One API query. Commons answers "too busy" with HTTP 200 and an error body, which is not "no results": wait and ask again. */
async function query(userAgent: string, params: Record<string, string>): Promise<{ title: string; index?: number; imageinfo?: FileInfo[]; videoinfo?: FileInfo[] }[]> {
  let last = "";
  // Busy spells last a minute or two, and the film is made unattended: patience beats a missing picture.
  for (let attempt = 0; attempt < (struggling ? 3 : 7); attempt++) {
    if (attempt) await wait(Math.min(45_000, 2500 * 2 ** (attempt - 1)));
    const res = await fetch(`${API}?${new URLSearchParams({ action: "query", format: "json", ...params })}`, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(30_000) });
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

export async function downloadTo(url: string, file: string, userAgent: string, maxBytes = 60e6): Promise<void> {
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(10 * 60_000) });
    if (res.status !== 429 && res.status !== 503) break;
    if (attempt >= 3) break;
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

function candidate(title: string, ii: FileInfo): ImageCandidate | null {
  const meta = ii.extmetadata ?? {};
  const license = meta.LicenseShortName?.value ?? "";
  const cls = classifyLicense(license);
  if (!cls.ok) return null;
  return {
    title: title.replace(/^File:/, ""),
    pageUrl: ii.descriptionurl,
    downloadUrl: ii.thumburl ?? ii.url,
    previewUrl: ii.thumburl?.replace(/\/\d+px-/, "/960px-"),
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
  constructor(private readonly userAgent: string) {}

  async search(text: string): Promise<ImageCandidate[]> {
    const pages = await query(this.userAgent, {
      generator: "search",
      gsrsearch: `${text} filetype:bitmap`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata|sha1",
      iiurlwidth: "2560",
    });
    return pages.flatMap((p) => {
      const ii = p.imageinfo?.[0];
      // TIFF scans are fine: Commons serves their previews (what we download) as JPEG.
      if (!ii || !/^image\/(jpeg|png|tiff)$/.test(ii.mime) || ii.width < MIN_WIDTH) return [];
      const c = candidate(p.title, ii);
      return c ? [c] : [];
    });
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent);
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
