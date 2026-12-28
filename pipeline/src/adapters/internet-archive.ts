// Public-domain films from the Internet Archive's Prelinger collection: decades of industrial,
// educational and home films of shops, streets, factories and kitchens. The rest of the Archive is left out
// on purpose: people there mark TV shows and adverts "public domain", and FedFlix (US government films) is
// nearly all 240 lines tall. No key. Only films the
// archive itself marks as public domain or CC0/CC BY are used.
import type { FootageCandidate, FootageSearch } from "../ports/assets";
import { log } from "../core/log";
import { downloadTo } from "./wikimedia";

interface Doc {
  identifier: string;
  title?: string;
  year?: string;
  licenseurl?: string;
  description?: string | string[];
}
interface ArchiveFile {
  name: string;
  format?: string;
  size?: string;
  length?: string;
  width?: string;
  height?: string;
}

const LICENSE: [RegExp, string][] = [
  [/publicdomain\/zero/, "CC0"],
  [/publicdomain/, "Public domain"],
  [/licenses\/by\/\d/, "CC BY"],
];

/** "12:34" or "754.2" as seconds. */
export const filmSeconds = (s: string | undefined) => (s ?? "").split(":").reduce((n, p) => n * 60 + (Number(p) || 0), 0);

/** The opening line, and the part of a long description (often a shot list) that mentions what was searched for. */
export function passageAbout(text: string, words: string[]): string {
  if (text.length <= 340) return text;
  const at = Math.max(-1, ...words.map((w) => text.toLowerCase().indexOf(w.toLowerCase(), 140)));
  return at < 0 ? text.slice(0, 340) : `${text.slice(0, 140)} … ${text.slice(Math.max(140, at - 90), at + 130)}`;
}

export class PrelingerFootage implements FootageSearch {
  readonly name = "prelinger";
  constructor(private readonly userAgent: string) {}

  private async json<T>(url: string): Promise<T> {
    const res = await fetch(url, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  async search(text: string): Promise<FootageCandidate[]> {
    const words = text.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const params = new URLSearchParams({ q: `collection:prelinger AND mediatype:movies AND licenseurl:* AND (${words.join(" AND ")})`, rows: "5", output: "json" });
    for (const f of ["identifier", "title", "year", "licenseurl", "description"]) params.append("fl[]", f);
    const { response } = await this.json<{ response: { docs: Doc[] } }>(`https://archive.org/advancedsearch.php?${params}`);
    const out: FootageCandidate[] = [];
    for (const d of response.docs) {
      const license = LICENSE.find(([re]) => re.test(d.licenseurl ?? ""))?.[1];
      if (!license) continue;
      const { files = [] } = await this.json<{ files?: ArchiveFile[] }>(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`);
      const film = files
        .filter((f) => /\.mp4$/i.test(f.name) && Number(f.height ?? 0) >= 470 && Number(f.size ?? 0) < 380e6 && filmSeconds(f.length) > 20)
        .sort((a, b) => Number(b.height) - Number(a.height))[0];
      if (!film) continue;
      const about = [d.description].flat().join(" ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      out.push({
        title: d.title ?? d.identifier,
        description: `${d.year ? `Film from ${d.year}. ` : ""}${passageAbout(about, words)}` || null,
        pageUrl: `https://archive.org/details/${d.identifier}`,
        downloadUrl: `https://archive.org/download/${d.identifier}/${encodeURIComponent(film.name)}`,
        previewUrl: `https://archive.org/services/img/${d.identifier}`,
        via: "Prelinger Archives",
        width: Number(film.width),
        height: Number(film.height),
        mime: "video/mp4",
        author: null,
        license,
        licenseUrl: d.licenseurl ?? null,
        attributionRequired: license === "CC BY",
        allowsTvAndLicensing: true,
        fingerprint: `archive:${d.identifier}`,
        durationSec: filmSeconds(film.length),
      });
    }
    return out;
  }

  download(c: FootageCandidate, file: string): Promise<void> {
    return downloadTo(c.downloadUrl, file, this.userAgent, 400e6);
  }
}

/** Several film archives, asked in order. One being down doesn't lose the others. */
export class CombinedFootage implements FootageSearch {
  readonly name = "film archives";
  failures = 0;
  constructor(private readonly parts: FootageSearch[]) {}

  async search(query: string): Promise<FootageCandidate[]> {
    const found = await Promise.allSettled(this.parts.map((p) => p.search(query)));
    this.failures += found.filter((f) => f.status === "rejected").length;
    found.forEach((f, i) => f.status === "rejected" && log.warn(`film search: ${this.parts[i]!.name}: ${(f.reason as Error).message}`));
    if (found.every((f) => f.status === "rejected")) throw new Error("no film archive answered");
    return found.flatMap((f) => (f.status === "fulfilled" ? f.value.slice(0, 5) : []));
  }

  download(c: FootageCandidate, file: string): Promise<void> {
    const from: Record<string, string> = { archive: "prelinger", pexels: "pexels", pixabay: "pixabay", coverr: "coverr", dvids: "dvids", own: "library/footage" };
    const name = from[c.fingerprint.split(":")[0]!];
    const part = this.parts.find((p) => p.name.replace(/-upright$/, "") === name) ?? this.parts.find((p) => !Object.values(from).includes(p.name)) ?? this.parts[0]!;
    return part.download(c, file);
  }
}
