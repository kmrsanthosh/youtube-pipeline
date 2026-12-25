// DVIDS: the US government's own media library (free key). Only HD B-roll from civilian agencies is asked
// for: customs, ports, parcels, cargo, counterfeits. The rest of it is the armed forces, which would put
// soldiers in a film about shops.
import type { FootageCandidate, FootageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const API = "https://api.dvidshub.net";
const MAX_BYTES = 300e6;
/** Said once in the description of any film that uses it: their rules forbid suggesting an endorsement. */
export const DVIDS_NOTE = "The appearance of U.S. government footage (via DVIDS) does not imply or constitute endorsement.";

interface Found { id: string }
interface DvidsFile { src?: string; type?: string; width?: number; height?: number; size?: number }
interface Asset { id: string; title?: string; description?: string; credit?: string | { name?: string }[]; unit_name?: string; date?: string; duration?: number; url?: string; image?: string; thumbnail?: string | { url?: string }; files?: DvidsFile[] }

export class DvidsFootage implements FootageSearch {
  readonly name = "dvids";
  constructor(
    private readonly key: string,
    private readonly userAgent: string,
  ) {}

  private async ask<T>(path: string, params: Record<string, string>): Promise<T> {
    // The key has to travel in the address, so an error must never repeat the address.
    const res = await fetch(`${API}/${path}?${new URLSearchParams({ ...params, api_key: this.key })}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`DVIDS HTTP ${res.status}`);
    return ((await res.json()) as { results: T }).results;
  }

  async search(text: string): Promise<FootageCandidate[]> {
    const list = (q: string) => this.ask<Found[] | null>("search", { q, type: "video", category: "B-Roll", branch: "Civilian", hd: "1", sort: "score", max_results: "5" });
    // Every word has to match here, as on Coverr: "parcel conveyor" finds nothing where "conveyor" does.
    const words = text.split(/\s+/).filter(Boolean);
    let found = (await list(text)) ?? [];
    if (!found.length && words.length > 1) found = (await list(words.reduce((a, b) => (b.length > a.length ? b : a)))) ?? [];
    const assets = await Promise.all(found.map((f) => this.ask<Asset | Asset[]>("asset", { id: f.id })));
    return assets.flat().flatMap((a): FootageCandidate[] => {
      const by = typeof a.credit === "string" ? a.credit : (a.credit ?? []).map((c) => c.name).filter(Boolean).join(", ");
      // "Courtesy" is how they mark footage that came from someone else, whose rights are their own.
      if (/courtesy/i.test(`${by} ${a.description ?? ""}`)) return [];
      const film = (a.files ?? [])
        .filter((f) => f.src && /mp4/i.test(f.type ?? "") && (f.height ?? 0) >= 720 && (f.height ?? 0) <= 1080 && (f.width ?? 0) > (f.height ?? 0) && (f.size ?? Infinity) < MAX_BYTES)
        .sort((x, y) => y.height! - x.height! || x.size! - y.size!)[0];
      if (!film) return [];
      const agency = (a.unit_name ?? "U.S. government").replace(/,/g, "");
      return [{
        title: a.title ?? text,
        description: [a.date ? `Filmed ${a.date.slice(0, 4)}.` : "", (a.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 340)].filter(Boolean).join(" ") || null,
        pageUrl: a.url ?? `https://www.dvidshub.net/video/${a.id.replace(/\D/g, "")}`,
        downloadUrl: film.src!,
        previewUrl: a.image ?? (typeof a.thumbnail === "string" ? a.thumbnail : a.thumbnail?.url),
        via: `${agency} (DVIDS)`,
        width: film.width!,
        height: film.height!,
        mime: "video/mp4",
        author: by || null,
        license: "Public domain (U.S. government)",
        licenseUrl: "https://www.dvidshub.net/about/copyright",
        attributionRequired: true,
        allowsTvAndLicensing: true,
        fingerprint: `dvids:${a.id.replace(/^video:/, "")}`,
        durationSec: Number(a.duration) || 0,
      }];
    });
  }

  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent, MAX_BYTES);
  }
}
