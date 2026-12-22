// Openverse: one search over Flickr, museums and other open collections (no key needed). Only CC0,
// public-domain and CC BY pictures are requested, so nothing carries share-alike or NC terms.
import type { ImageCandidate, ImageSearch } from "../ports/assets";
import { log } from "../core/log";
import { downloadTo } from "./wikimedia";

const API = "https://api.openverse.org/v1/images/";
const NAME: Record<string, string> = { by: "CC BY", cc0: "CC0", pdm: "Public domain" };

interface Result {
  id: string;
  title?: string | null;
  url: string;
  thumbnail?: string | null;
  foreign_landing_url: string;
  creator?: string | null;
  license: string;
  license_version?: string | null;
  license_url?: string | null;
  source?: string | null;
  width?: number | null;
  height?: number | null;
}

export class OpenverseSearch implements ImageSearch {
  readonly name = "openverse";
  constructor(private readonly userAgent: string) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const params = new URLSearchParams({ q: query, license: "cc0,by,pdm", page_size: "12", mature: "false" });
    const res = await fetch(`${API}?${params}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
    const data = (await res.json()) as { results?: Result[] };
    return (data.results ?? []).flatMap((r) => {
      const name = NAME[r.license];
      // Wikimedia is searched directly, with better metadata.
      if (!name || r.source === "wikimedia" || (r.width ?? 0) < 1000) return [];
      return [{
        title: r.title?.trim() || "Untitled",
        pageUrl: r.foreign_landing_url,
        downloadUrl: r.url,
        previewUrl: r.thumbnail ?? r.url,
        via: r.source ? r.source.charAt(0).toUpperCase() + r.source.slice(1) : "Openverse",
        width: r.width ?? 0,
        height: r.height ?? 0,
        mime: /\.png($|\?)/i.test(r.url) ? "image/png" : "image/jpeg",
        author: r.creator ?? null,
        license: r.license === "by" && r.license_version ? `${name} ${r.license_version}` : name,
        licenseUrl: r.license_url ?? null,
        attributionRequired: r.license === "by",
        allowsTvAndLicensing: true,
        fingerprint: `openverse:${r.id}`,
      }];
    });
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent);
  }
}

/** Asks several archives at once and interleaves their answers. One archive failing doesn't lose the others. */
export class CombinedSearch implements ImageSearch {
  readonly name = "archives";
  private readonly from = new Map<string, ImageSearch>();
  constructor(private readonly parts: ImageSearch[]) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const found = await Promise.allSettled(this.parts.map((p) => p.search(query)));
    const errors = found.flatMap((f, i) => (f.status === "rejected" ? [`${this.parts[i]!.name}: ${(f.reason as Error).message}`] : []));
    if (errors.length === this.parts.length) throw new Error(errors.join("; "));
    for (const e of errors) log.warn(`photo search: ${e}`);
    const lists = found.map((f) => (f.status === "fulfilled" ? f.value : []));
    const out: ImageCandidate[] = [];
    for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) {
      lists.forEach((l, k) => {
        const c = l[i];
        if (!c) return;
        this.from.set(c.fingerprint, this.parts[k]!);
        out.push(c);
      });
    }
    return out;
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    const owner = this.from.get(c.fingerprint) ?? this.parts[0]!;
    return owner.download(c, file);
  }
}
