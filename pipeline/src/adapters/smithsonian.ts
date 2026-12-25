// Smithsonian Open Access: photographs and objects from the US national museums, all CC0 (free key from
// api.data.gov). Strong on American history and on things (a cash register, a delivery wagon); little that is recent.
import type { ImageCandidate, ImageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const API = "https://api.si.edu/openaccess/api/v1.0/search";
const IMAGES = "https://ids.si.edu/ids/deliveryService";

interface Media { idsId?: string; type?: string; usage?: { access?: string }; width?: number; height?: number }
interface Row {
  id: string;
  title?: string;
  content?: {
    descriptiveNonRepeating?: { record_link?: string; guid?: string; data_source?: string; online_media?: { media?: Media[] } };
    freetext?: Record<string, { label: string; content: string }[] | undefined>;
  };
}

export class SmithsonianSearch implements ImageSearch {
  readonly name = "smithsonian";
  readonly prefix = "smithsonian:";
  constructor(
    private readonly key: string,
    private readonly userAgent: string,
  ) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const words = query.replace(/["():]/g, " ").replace(/\b(AND|OR|NOT)\b/g, " ").trim();
    const free = `${words} AND online_media_type:"Images" AND media_usage:"CC0"`;
    // Photographs first; then anything, because the object itself is often the picture.
    const [photographs, all] = await Promise.all([this.ask(`${free} AND object_type:"Photographs"`), this.ask(free)]);
    const seen = new Set<string>();
    return [...photographs, ...all].flatMap((r) => this.candidate(r)).filter((c) => !seen.has(c.fingerprint) && seen.add(c.fingerprint)).slice(0, 8);
  }

  private async ask(q: string): Promise<Row[]> {
    const res = await fetch(`${API}?${new URLSearchParams({ q, rows: "10" })}`, { headers: { "User-Agent": this.userAgent, "X-Api-Key": this.key }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Smithsonian HTTP ${res.status}`);
    return ((await res.json()) as { response?: { rows?: Row[] } }).response?.rows ?? [];
  }

  private candidate(r: Row): ImageCandidate[] {
    const about = r.content?.descriptiveNonRepeating;
    // Each picture has its own terms: a record can hold free and restricted ones together.
    const m = about?.online_media?.media?.find((x) => x.type === "Images" && x.idsId && x.usage?.access === "CC0" && (x.width ?? 0) >= 1000 && (x.height ?? 0) >= 600);
    if (!m) return [];
    const said = (kind: string) => r.content?.freetext?.[kind]?.map((x) => x.content) ?? [];
    const scale = Math.min(1, 3000 / Math.max(m.width!, m.height!));
    const at = (max: number) => `${IMAGES}?${new URLSearchParams({ id: m.idsId!, max: String(max) })}`;
    const maker = r.content?.freetext?.name?.find((x) => /photograph|artist|creator/i.test(x.label))?.content;
    return [{
      title: r.title?.trim() || "Untitled",
      pageUrl: about?.record_link ?? about?.guid ?? "https://www.si.edu/openaccess",
      downloadUrl: at(3000),
      previewUrl: at(640),
      via: (about?.data_source ?? "Smithsonian Institution").replace(/,/g, ""),
      description: [said("date")[0], said("objectType")[0], said("notes")[0]?.slice(0, 300)].filter(Boolean).join(". ") || null,
      width: Math.round(m.width! * scale),
      height: Math.round(m.height! * scale),
      mime: "image/jpeg",
      author: maker ?? null,
      license: "CC0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      allowsTvAndLicensing: true,
      fingerprint: `${this.prefix}${m.idsId}`,
    }];
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent);
  }
}
