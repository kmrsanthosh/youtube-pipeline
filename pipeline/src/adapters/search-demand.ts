// What people actually type into YouTube's search box: YouTube's own search suggestions
// (autocomplete), the same list a viewer sees while typing. The order is YouTube's popularity
// order; there are no volumes. Used by the package stage so titles, descriptions and tags use
// the words viewers search with, not only the words the script uses.
//
// The endpoint is public and needs no key. It is not an official API, so failures are expected
// and harmless: packaging carries on without suggestions.

import { log } from "../core/log";
import type { VideoStore } from "../core/store";
import type { PhraseField, SearchField } from "./search-gap";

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
/** Words that open a title-cased question without being part of a name. */
const LEAD = /^(how|why|what|who|when|where|is|are|does|do|did|can|was|were|will|really|actually|owns?|makes?|killed|happened|to|the|a|an|i|inside)(\s+|$)/i;
const FILLER = /\b(really|actually|exactly|ever|the|a|an)\b/gi;

/** The subject people would search for: proper names in the topic ("Northgate Wholesale"). */
export function subjects(topic: string): string[] {
  const names = topic.match(/\b(?:[A-Z][\w&'.-]*\s?)+/g) ?? [];
  // "How Costco" is a question about Costco; "Who Really Owns Ray-Ban" is one about Ray-Ban.
  const bare = (n: string) => {
    let s = n.trim().replace(/['’]s$/, "");
    for (let was = ""; was !== s; ) {
      was = s;
      s = s.replace(LEAD, "");
    }
    return s.trim();
  };
  return [...new Set(names.map(bare).filter((n) => n.length > 2))];
}

/** Search seeds: the names alone, the names with common follow-ups, and the topic as a phrase. */
export function seedsFor(topic: string): string[] {
  const core = topic.replace(/[?!.]+$/, "").replace(QUESTION, "").replace(FILLER, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const seeds: string[] = core ? [core] : [];
  for (const s of subjects(topic).slice(0, 2)) {
    const n = s.toLowerCase();
    seeds.push(`why is ${n}`, `why ${n}`, `how ${n}`, `how does ${n}`, `${n} business model`, `${n} explained`, `${n} documentary`, `what happened to ${n}`, n);
  }
  return [...new Set(seeds)].slice(0, 16);
}

export interface SearchDemand {
  seeds: string[];
  /** Suggestions in the order YouTube gave them, merged across seeds and de-duplicated. */
  phrases: string[];
  failed: number;
  /** Who ranks for the best phrases now (needs YOUTUBE_API_KEY). */
  field?: PhraseField[];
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
  return { seeds, phrases: phrases.slice(0, 60), failed: lists.length - ok.length };
}

export const DEMAND_FILE = "package/search-demand.json";

/** Looked up once per video, before the outline, and kept: the writer and the packager then aim at the same searches. */
export async function demandFor(store: VideoStore, suggest: SearchSuggest | null, topic: string, field: SearchField | null = null): Promise<SearchDemand | null> {
  const kept = store.has(DEMAND_FILE) ? store.readJson<SearchDemand>(DEMAND_FILE) : null;
  if (kept?.phrases.length || !suggest) return kept;
  try {
    const demand = await searchDemand(suggest, topic);
    if (field) {
      demand.field = [];
      for (const p of demand.phrases.filter((x) => x.split(" ").length >= 3).slice(0, 6)) {
        const f = await field.look(p);
        if (f) demand.field.push(f);
      }
    }
    store.writeJson(DEMAND_FILE, demand);
    log.info(`search demand: ${demand.phrases.length} YouTube suggestions${demand.failed ? ` (${demand.failed} lookups failed)` : ""}${demand.field?.length ? `, ${demand.field.length} first pages read` : ""}`);
    return demand;
  } catch (e) {
    log.warn(`search demand: none (${(e as Error).message})`);
    return null;
  }
}
