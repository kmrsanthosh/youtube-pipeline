// Europeana: photographs held by European museums, libraries and archives (free key). Good for history,
// thin on anything after about 1990. Only licenses that allow commercial use are kept.
import type { ImageCandidate, ImageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const API = "https://api.europeana.eu/record/v2/search.json";

interface Item {
  id: string;
  title?: string[];
  dcCreator?: string[];
  dcDescription?: string[];
  dataProvider?: string[];
  year?: string[];
  rights?: string[];
  edmIsShownBy?: string[];
  edmPreview?: string[];
}

/** "http://creativecommons.org/licenses/by-sa/4.0/" as a credit line has it, or null when the license isn't one of ours. */
export function licenseOf(url: string): { name: string; attribution: boolean; travels: boolean } | null {
  if (/publicdomain\/mark/.test(url)) return { name: "Public domain", attribution: false, travels: true };
  if (/publicdomain\/zero/.test(url)) return { name: "CC0", attribution: false, travels: true };
  const m = /creativecommons\.org\/licenses\/(by|by-sa)\/(\d\.\d)/.exec(url);
  return m ? { name: `CC ${m[1]!.toUpperCase()} ${m[2]}`, attribution: true, travels: m[1] === "by" } : null;
}

export class EuropeanaSearch implements ImageSearch {
  readonly name = "europeana";
  readonly prefix = "europeana:";
  constructor(
    private readonly key: string,
    private readonly userAgent: string,
  ) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const q = new URLSearchParams({ query, rows: "12", profile: "rich", media: "true", reusability: "open" });
    for (const only of ["TYPE:IMAGE", "IMAGE_SIZE:extra_large", "IMAGE_ASPECTRATIO:landscape"]) q.append("qf", only);
    const res = await fetch(`${API}?${q}`, { headers: { "User-Agent": this.userAgent, "X-Api-Key": this.key }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Europeana HTTP ${res.status}`);
    const { items = [] } = (await res.json()) as { items?: Item[] };
    const found = items.flatMap((i): ImageCandidate[] => {
      const license = licenseOf(i.rights?.[0] ?? "");
      const url = i.edmIsShownBy?.[0];
      if (!license || !url) return [];
      const holder = (i.dataProvider?.[0] ?? "").replace(/,/g, "").trim();
      const said = [i.dcDescription?.[0]?.slice(0, 300), i.year?.[0]].filter(Boolean).join(". ");
      return [{
        title: i.title?.[0]?.trim() || "Untitled",
        // Built from the id: the link the service sends has the key's own name in it, and this one is published.
        pageUrl: `https://www.europeana.eu/item${i.id}`,
        downloadUrl: url,
        previewUrl: i.edmPreview?.[0],
        via: holder ? `${holder} (Europeana)` : "Europeana",
        description: said || null,
        // Over four megapixels and wider than tall is all that is promised; the file itself is measured once it is here.
        width: 2300,
        height: 1750,
        mime: "image/jpeg",
        author: i.dcCreator?.find((c) => !/^https?:/.test(c)) ?? null,
        license: license.name,
        licenseUrl: i.rights![0]!,
        attributionRequired: license.attribution,
        allowsTvAndLicensing: license.travels,
        fingerprint: `${this.prefix}${i.id}`,
      }];
    });
    // The pictures live on each museum's own server, and some no longer hand them out.
    const there = await Promise.all(found.map((c) => this.answers(c.downloadUrl)));
    return found.filter((_, i) => there[i]).slice(0, 8);
  }

  private async answers(url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(10_000) });
      await res.body?.cancel();
      return res.ok && /^image\/(jpeg|png)/.test(res.headers.get("content-type") ?? "");
    } catch {
      return false;
    }
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent);
  }
}
