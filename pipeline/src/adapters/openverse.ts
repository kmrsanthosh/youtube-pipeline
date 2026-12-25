// Openverse: one search over Flickr, museums and other open collections (no key needed). Only CC0,
// public-domain and CC BY pictures are requested, so nothing carries share-alike or NC terms.
// Without registering it answers about 10 searches a day; a free registration (`openverse-register`)
// raises that to thousands.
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
  readonly name: string;
  readonly prefix = "openverse:";
  private restUntil = 0;
  private token: { value: string; until: number } | null = null;
  constructor(
    private readonly userAgent: string,
    private readonly app?: { id: string; secret: string },
    /** Only one of its collections, asked for on its own: among 800 million pictures a small one is rarely in the first dozen. */
    private readonly source?: string,
  ) {
    this.name = source ? `openverse (${source})` : "openverse";
  }

  private async auth(): Promise<Record<string, string>> {
    if (!this.app) return {};
    if (!this.token || Date.now() > this.token.until) {
      const res = await fetch("https://api.openverse.org/v1/auth_tokens/token/", {
        method: "POST",
        headers: { "User-Agent": this.userAgent },
        body: new URLSearchParams({ grant_type: "client_credentials", client_id: this.app.id, client_secret: this.app.secret }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`Openverse sign-in HTTP ${res.status}`);
      const t = (await res.json()) as { access_token: string; expires_in: number };
      this.token = { value: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
    }
    return { Authorization: `Bearer ${this.token.value}` };
  }

  async search(query: string): Promise<ImageCandidate[]> {
    if (Date.now() < this.restUntil) return [];
    const params = new URLSearchParams({ q: query, license: "cc0,by,pdm", page_size: this.source ? "6" : "12", mature: "false", ...(this.source ? { source: this.source } : { excluded_source: "stocksnap" }) });
    const res = await fetch(`${API}?${params}`, { headers: { "User-Agent": this.userAgent, ...(await this.auth()) }, signal: AbortSignal.timeout(30_000) });
    if (res.status === 429) this.restUntil = Date.now() + Math.max(600, Number(res.headers.get("retry-after")) || 0) * 1000; // asked to slow down
    if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
    const data = (await res.json()) as { results?: Result[] };
    return (data.results ?? []).flatMap((r) => {
      const name = NAME[r.license];
      // Wikimedia is searched directly, with better metadata.
      if (!name || r.source === "wikimedia" || (r.width ?? 0) < 1000) return [];
      // StockSnap's own size is listed, but the file linked is 960 pixels wide: enough for a print on the desk.
      const scale = /\/960w\//.test(r.url) ? 960 / r.width! : 1;
      return [{
        title: r.title?.trim() || "Untitled",
        pageUrl: r.foreign_landing_url,
        downloadUrl: r.url,
        previewUrl: r.thumbnail ?? r.url,
        via: r.source ? r.source.charAt(0).toUpperCase() + r.source.slice(1) : "Openverse",
        width: Math.round((r.width ?? 0) * scale),
        height: Math.round((r.height ?? 0) * scale),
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

/** Registers this tool with Openverse. They email a link that must be clicked before the keys count. */
export async function registerOpenverse(name: string, email: string): Promise<{ id: string; secret: string }> {
  const res = await fetch("https://api.openverse.org/v1/auth_tokens/register/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, description: "Finds openly licensed photographs for documentary videos, a few dozen searches per video, crediting each one." }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { client_id: string; client_secret: string };
  return { id: j.client_id, secret: j.client_secret };
}

/** Asks several archives at once and interleaves their answers. One archive failing doesn't lose the others. */
export class CombinedSearch implements ImageSearch {
  readonly name = "archives";
  failures = 0;
  private readonly from = new Map<string, ImageSearch>();
  constructor(private readonly parts: ImageSearch[]) {}

  async search(query: string): Promise<ImageCandidate[]> {
    const found = await Promise.allSettled(this.parts.map((p) => p.search(query)));
    const errors = found.flatMap((f, i) => (f.status === "rejected" ? [`${this.parts[i]!.name}: ${(f.reason as Error).message}`] : []));
    this.failures += errors.length;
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

  async collections(subject: string) {
    return (await Promise.all(this.parts.map((p) => p.collections?.(subject) ?? []))).flat();
  }

  async collection(name: string): Promise<ImageCandidate[]> {
    for (const p of this.parts) {
      const found = (await p.collection?.(name)) ?? [];
      for (const c of found) this.from.set(c.fingerprint, p);
      if (found.length) return found;
    }
    return [];
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    // Pictures remembered from the scouting trip weren't found by this object: their fingerprint says whose they are.
    const owner = this.from.get(c.fingerprint) ?? this.parts.find((p) => p.prefix && c.fingerprint.startsWith(p.prefix)) ?? this.parts[0]!;
    return owner.download(c, file);
  }
}
