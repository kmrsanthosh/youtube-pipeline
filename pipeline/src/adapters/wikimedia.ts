// Wikimedia Commons archival photos through the MediaWiki API (no key). Only public-domain,
// CC0, CC BY and CC BY-SA files are accepted; NC, ND and fair-use files never are.
import fs from "node:fs";
import path from "node:path";
import type { ImageCandidate, ImageSearch } from "../ports/assets";

const API = "https://commons.wikimedia.org/w/api.php";
const MIN_WIDTH = 1280;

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

export class WikimediaSearch implements ImageSearch {
  readonly name = "wikimedia";
  constructor(private readonly userAgent: string) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: `${query} filetype:bitmap`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata|sha1",
      iiurlwidth: "2400",
    });
    const res = await fetch(`${API}?${params}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: { url: string; thumburl?: string; descriptionurl: string; width: number; height: number; mime: string; sha1: string; extmetadata?: ExtMeta }[] }> };
    };
    const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const out: ImageCandidate[] = [];
    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      // TIFF scans are fine: Commons serves their previews (what we download) as JPEG.
      if (!ii || !/^image\/(jpeg|png|tiff)$/.test(ii.mime) || ii.width < MIN_WIDTH) continue;
      const meta = ii.extmetadata ?? {};
      const license = meta.LicenseShortName?.value ?? "";
      const cls = classifyLicense(license);
      if (!cls.ok) continue;
      out.push({
        title: p.title.replace(/^File:/, ""),
        pageUrl: ii.descriptionurl,
        downloadUrl: ii.thumburl ?? ii.url,
        width: ii.width,
        height: ii.height,
        mime: ii.mime,
        author: stripHtml(meta.Artist?.value),
        license,
        licenseUrl: meta.LicenseUrl?.value ?? null,
        attributionRequired: meta.AttributionRequired?.value === "true",
        allowsTvAndLicensing: cls.tv,
        fingerprint: `commons:${ii.sha1}`,
      });
    }
    return out;
  }

  async download(c: ImageCandidate, file: string): Promise<void> {
    const res = await fetch(c.downloadUrl, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Wikimedia download HTTP ${res.status} for ${c.title}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
}
