// What people actually type into YouTube's search box: YouTube's own search suggestions
// (autocomplete), the same list a viewer sees while typing. The order is YouTube's popularity
// order; there are no volumes. Used by the package stage so titles, descriptions and tags use
// the words viewers search with, not only the words the script uses.
//
// The endpoint is public and needs no key. It is not an official API, so failures are expected
// and harmless: packaging carries on without suggestions.

export interface SearchSuggest {
  suggest(query: string): Promise<string[]>;
}

export class YouTubeSuggest implements SearchSuggest {
  constructor(private readonly opts: { language?: string; region?: string } = {}) {}

  async suggest(query: string): Promise<string[]> {
    const url = new URL("https://suggestqueries.google.com/complete/search");
    url.searchParams.set("client", "firefox");
    url.searchParams.set("ds", "yt");
    url.searchParams.set("hl", this.opts.language ?? "en");
    url.searchParams.set("gl", this.opts.region ?? "us");
    url.searchParams.set("q", query);
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; video-packager/1.0)" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as [string, string[]];
    return Array.isArray(body?.[1]) ? body[1].map((s) => String(s).trim()).filter(Boolean) : [];
  }
}

const QUESTION = /^(how|why|what|who|when|where|is|are|does|do|did|can|was|were)\s+/i;
const FILLER = /\b(really|actually|exactly|ever|the|a|an)\b/gi;

/** The subject people would search for: proper names in the topic ("Northgate Wholesale"). */
export function subjects(topic: string): string[] {
  const names = topic.match(/\b(?:[A-Z][\w&'.-]*\s?)+/g) ?? [];
  return [...new Set(names.map((n) => n.trim()).filter((n) => n.length > 2 && !QUESTION.test(`${n} `) && !/^(I|The|A)$/.test(n)))];
}

/** Search seeds: the names alone, the names with common follow-ups, and the topic as a phrase. */
export function seedsFor(topic: string): string[] {
  const core = topic.replace(/[?!.]+$/, "").replace(QUESTION, "").replace(FILLER, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const seeds: string[] = core ? [core] : [];
  for (const s of subjects(topic).slice(0, 2)) {
    const n = s.toLowerCase();
    seeds.push(n, `${n} `, `why ${n}`, `how ${n}`, `${n} business model`);
  }
  return [...new Set(seeds)].slice(0, 11);
}

export interface SearchDemand {
  seeds: string[];
  /** Suggestions in the order YouTube gave them, merged across seeds and de-duplicated. */
  phrases: string[];
  failed: number;
}

export async function searchDemand(suggest: SearchSuggest, topic: string): Promise<SearchDemand> {
  const seeds = seedsFor(topic);
  const lists = await Promise.allSettled(seeds.map((s) => suggest.suggest(s)));
  const seen = new Set<string>();
  const phrases: string[] = [];
  // Interleave: every seed's top suggestion first, then every seed's second, and so on.
  const ok = lists.flatMap((l) => (l.status === "fulfilled" ? [l.value] : []));
  for (let i = 0; i < 10; i++) {
    for (const l of ok) {
      const p = l[i]?.toLowerCase();
      if (p && !seen.has(p)) {
        seen.add(p);
        phrases.push(p);
      }
    }
  }
  return { seeds, phrases: phrases.slice(0, 40), failed: lists.length - ok.length };
}
