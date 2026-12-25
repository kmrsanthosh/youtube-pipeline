// ISO Republic: a few thousand CC0 photographs, searched through the site's own public WordPress interface
// (no key; its robots.txt allows it). Good for offices, desks, streets and shops; nothing on warehouses or
// trucks. Its films can't be found this way: their pages carry no file address.
import type { ImageCandidate, ImageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const API = "https://isorepublic.com/wp-json/wp/v2/photo_post";

interface Size { source_url: string; width: number; height: number }
interface Post {
  title: { rendered: string };
  link: string;
  _embedded?: { "wp:featuredmedia"?: { id?: number; source_url?: string; mime_type?: string; alt_text?: string; media_details?: { width?: number; height?: number; sizes?: Record<string, Size> } }[]; "wp:term"?: { name: string; taxonomy: string }[][] };
}

const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim();

export class IsoRepublicSearch implements ImageSearch {
  readonly name = "iso republic";
  readonly prefix = "isorepublic:";
  constructor(private readonly userAgent: string) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const res = await fetch(`${API}?${new URLSearchParams({ search: query, per_page: "8", orderby: "relevance", _embed: "wp:featuredmedia,wp:term" })}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`ISO Republic HTTP ${res.status}`);
    const posts = (await res.json()) as Post[];
    return posts.flatMap((p) => {
      const m = p._embedded?.["wp:featuredmedia"]?.[0];
      const { width = 0, height = 0, sizes = {} } = m?.media_details ?? {};
      if (!m?.id || !m.source_url || !/jpeg|png/.test(m.mime_type ?? "") || width < 1600 || width < height) return [];
      const terms = (p._embedded?.["wp:term"] ?? []).flat();
      const small = Object.values(sizes).filter((s) => s.width >= 600).sort((a, b) => a.width - b.width)[0];
      return [{
        title: plain(p.title.rendered) || "Untitled",
        pageUrl: p.link,
        downloadUrl: m.source_url,
        previewUrl: small?.source_url ?? m.source_url,
        via: "ISO Republic",
        description: terms.filter((t) => t.taxonomy !== "media_authors").map((t) => plain(t.name)).join(", ") || null,
        width,
        height,
        mime: m.mime_type!,
        author: terms.find((t) => t.taxonomy === "media_authors")?.name ?? null,
        license: "CC0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
        attributionRequired: false,
        allowsTvAndLicensing: true,
        fingerprint: `${this.prefix}${m.id}`,
      }];
    });
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent);
  }
}
