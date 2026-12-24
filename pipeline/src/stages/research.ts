import fs from "node:fs";
// Stage 2: research. Discover sources with web search, save a private text copy of each, extract
// claims with word-for-word quotes, verify every quote in code, and organize a dossier.
import { channelBrief, loadPrompt } from "../core/prompts";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { cached, extractUrls, mapLimit, normalizeUrl } from "../core/util";
import { checkQuote, normalizeForMatch } from "../checks/quotes";
import { asFraction, namePercentage, untracedNumbers, valueAppearsIn } from "../checks/numbers";
import {
  ClaimsLlm,
  DossierLlm,
  SourcePickLlm,
  type Claim,
  type DataSeries,
  type Dossier,
  type RejectedClaim,
  type Source,
} from "../schemas";

const BLOCKED_DOMAINS = ["wikipedia.org", "youtube.com", "tiktok.com", "facebook.com", "instagram.com", "x.com", "twitter.com", "reddit.com"];
const MAX_CLAIMS_PER_SOURCE = 25;
const SPARE_SOURCES = 6;

export interface ResearchOptions {
  name: string;
  discoverPrompt: string;
  out: string; // dossier file name
  /** Overrides for research config (the tutorial channel needs fewer, narrower sources). */
  rules?: Partial<{ minSources: number; minPrimarySources: number; maxShareFromOneSource: number }>;
  /** Extra prompt variables for the discover prompt (e.g. the docs domains). */
  extraVars?: (ctx: StageContext) => Record<string, string>;
  allowedDomains?: (ctx: StageContext) => string[];
}

export const researchStage: Stage = makeResearchStage({ name: "research", discoverPrompt: "research-discover", out: "dossier.json" });

export function makeResearchStage(opts: ResearchOptions): Stage {
  return {
  name: opts.name,
  inputs: () => [],
  // Only what research reads from state: the topic and angle (notes are hashed by the runner).
  extraHash: (ctx) => {
    const s = ctx.store.state();
    return JSON.stringify([s.topic, s.angleHint, "percentages as fractions"]); // older dossiers may hold 38 for 38%: rebuilt, from the cached extractions
  },
  outputs: [opts.out],
  prompts: [opts.discoverPrompt, "research-select", "research-extract", "research-dossier"],
  configKeys: ["research"],
  run: async (ctx) => {
    const { store } = ctx;
    const config = { ...ctx.config, research: { ...ctx.config.research, ...(opts.rules ?? {}) } };
    const state = store.state();
    const notes = ctx.notesFor("research");
    const angle = state.angleHint ? `Angle to explore: ${state.angleHint}` : "";
    const noteText = notes.length ? `Editor's notes:\n${notes.map((n) => `- ${n}`).join("\n")}` : "";

    // 1. Discover candidate sources with server-side web search.
    const discover = await cached(store, "research/discover.json", [state.topic, angle, notes, config.research.maxSearches], async () => {
      if (!ctx.llm.capabilities.serverWebSearch) {
        throw new Error("This model provider has no server-side web search; a search-port fallback is not built yet.");
      }
      const p = loadPrompt(ctx.root, opts.discoverPrompt, {
        ...(opts.extraVars?.(ctx) ?? {}),
        topic: state.topic,
        angle: [angle, noteText].filter(Boolean).join("\n"),
        maxSearches: config.research.maxSearches,
      });
      const r = await ctx.llm.text({
        role: "researcher",
        label: "research.discover",
        system: p.text,
        input: [{ type: "text", text: `Research: ${state.topic}` }],
        tools: [
          opts.allowedDomains?.(ctx).length
            ? { kind: "web_search", maxUses: config.research.maxSearches, allowedDomains: opts.allowedDomains(ctx) }
            : { kind: "web_search", maxUses: config.research.maxSearches, blockedDomains: BLOCKED_DOMAINS },
        ],
      });
      return { text: r.text, hits: r.searchHits };
    });

    const candidates = new Map<string, { url: string; title: string }>();
    for (const h of discover.hits) candidates.set(normalizeUrl(h.url), { url: h.url, title: h.title });
    for (const u of [...extractUrls(discover.text), ...notes.flatMap(extractUrls)]) {
      const k = normalizeUrl(u);
      if (!candidates.has(k)) candidates.set(k, { url: u, title: "(named in notes)" });
    }
    if (candidates.size === 0) throw new Error("Web search returned no candidate sources.");

    // 2. Choose which sources to save.
    const pick = await cached(store, "research/picked.json", [discover, notes, config.research], async () => {
      const p = loadPrompt(ctx.root, "research-select", {
        topic: state.topic,
        max: config.research.maxSourcesToSnapshot,
        spares: SPARE_SOURCES,
        minPrimary: config.research.minPrimarySources,
        candidates: [...candidates.values()].map((c) => `- ${c.url} | ${c.title}`).join("\n"),
        notes: discover.text.slice(0, 8000),
      });
      return ctx.llm.json({
        role: "researcher",
        effort: "medium",
        label: "research.select",
        system: p.text,
        input: [{ type: "text", text: "Choose the sources." }],
        output: { name: "source_pick", schema: SourcePickLlm },
      });
    });

    // 3. Snapshot each source: a private text copy for fact-checking and appeals.
    const today = new Date().toISOString().slice(0, 10);
    const previous = store.has("sources.json") ? store.readJson<Source[]>("sources.json") : [];
    const snapshot = async (s: (typeof pick.sources)[number]) => {
      try {
        const doc = await ctx.fetcher.fetchText(s.url);
        if (doc.text.length < 500) throw new Error(`only ${doc.text.length} characters of text`);
        if (doc.text.length > config.research.maxSourceChars) {
          throw new Error(`${doc.text.length} characters, over research.maxSourceChars; not cut, skipped`);
        }
        return { pick: s, doc };
      } catch (e) {
        log.warn(`skipped source ${s.url}: ${(e as Error).message}`);
        return null;
      }
    };
    const snapshots = await takeUntil(pick.sources, config.research.maxSourcesToSnapshot, (batch) => mapLimit(batch, 4, snapshot));
    const sources: Source[] = [];
    for (const snap of snapshots) {
      const id = `S${sources.length + 1}`;
      const file = `sources/${id}.txt`;
      // An unchanged page keeps its first retrieval date, so the date stays honest across re-runs.
      const textHash = sha256(snap.doc.text);
      const retrieved = previous.find((p) => p.url === snap.doc.finalUrl && p.sha256 === textHash)?.retrieved ?? today;
      const header = `URL: ${snap.doc.finalUrl}\nTitle: ${snap.doc.title || snap.pick.title}\nRetrieved: ${retrieved}\n\n`;
      store.writeText(file, header + snap.doc.text);
      if (snap.doc.raw) {
        fs.mkdirSync(store.path("sources"), { recursive: true });
        fs.writeFileSync(store.path(`sources/${id}.pdf`), snap.doc.raw);
      }
      sources.push({
        id,
        url: snap.doc.finalUrl,
        title: snap.doc.title || snap.pick.title,
        publisher: snap.pick.publisher,
        kind: snap.pick.kind,
        retrieved,
        file,
        sha256: textHash,
        chars: snap.doc.text.length,
      });
    }
    store.writeJson("sources.json", sources);
    if (sources.length === 0) throw new Error("No source could be downloaded.");

    // 4. Extract claims from each source, then verify every quote against the saved copy.
    const extractPrompt = loadPrompt(ctx.root, "research-extract", { topic: state.topic, maxClaims: MAX_CLAIMS_PER_SOURCE });
    const perSource = await mapLimit(sources, ctx.llm.concurrency, async (src) => {
      const text = store.readText(src.file);
      const extracted = await cached(store, `research/claims-${src.id}.json`, [src.sha256, extractPrompt.text], () =>
        ctx.llm.json({
          role: "researcher",
          label: `research.extract ${src.id}`,
          system: extractPrompt.text,
          input: [
            { type: "document", title: `${src.id}: ${src.title} (${src.publisher})`, text },
            { type: "text", text: `Extract claims from ${src.id}.` },
          ],
          output: { name: "claims", schema: ClaimsLlm },
        }),
      );
      return { src, text, claims: extracted.claims };
    });

    const claims: Claim[] = [];
    const rejected: RejectedClaim[] = [];
    for (const { src, text, claims: raw } of perSource) {
      const norm = normalizeForMatch(text);
      for (const found of raw) {
        const c = found.kind === "number" && found.value !== null ? { ...found, unit: namePercentage(found.value, found.unit, found.quote) } : found;
        const base = { text: c.text, kind: c.kind, value: c.value, unit: c.unit, source: src.id, quote: c.quote, ...(c.speaker ? { speaker: c.speaker } : {}), url: src.url, retrieved: src.retrieved };
        const q = checkQuote(c.quote, text, norm);
        let reason = q.ok ? null : `quote check: ${q.reason}`;
        if (!reason && c.kind === "number" && c.value !== null && !valueAppearsIn(c.value, c.quote, c.unit)) {
          reason = `number check: ${c.value} does not appear in the quote`;
        }
        if (reason) rejected.push({ id: `r${rejected.length + 1}`, ...base, reason });
        else claims.push({ id: `c${claims.length + 1}`, ...base, value: c.value === null ? null : asFraction(c.value, c.unit, c.quote) });
      }
    }
    log.info(`claims: ${claims.length} verified, ${rejected.length} dropped by the quote and number checks`);

    // 5. Data series from EDGAR for the companies at the centre of the story.
    const dataSeries: DataSeries[] = [];
    if (ctx.data && pick.tickers.length) {
      for (const t of pick.tickers.slice(0, 3)) {
        try {
          for (const s of await ctx.data.companySeries(t)) dataSeries.push({ ...s, id: `D${dataSeries.length + 1}` });
        } catch (e) {
          log.warn(`EDGAR data for ${t} failed: ${(e as Error).message}`);
        }
      }
    } else if (pick.tickers.length) {
      log.warn(`EDGAR skipped (set research.secUserAgent in config.yaml); tickers: ${pick.tickers.join(", ")}`);
    }
    store.writeJson("data-series.json", dataSeries);

    // 6. Minimum research standard.
    const standards = measureStandards(sources, claims, config.research);

    // 7. Organize the dossier; every item must cite verified claim ids.
    const ids = new Set(claims.map((c) => c.id));
    const dossierPrompt = loadPrompt(ctx.root, "research-dossier", {
      topic: state.topic,
      claims: claims.map((c) => `${c.id} | ${c.source} | ${c.kind} | ${c.text}`).join("\n"),
      series: dataSeries.length
        ? dataSeries.map((d) => `${d.id} | ${d.title} (${d.unit}) | ${d.points.map((p) => `${p.x}: ${p.y}`).join(", ")}`).join("\n")
        : "(none)",
    });
    const organized = await cached(store, "research/dossier-llm.json", [dossierPrompt.text, channelBrief(ctx.bible)], () =>
      ctx.llm.json({
        role: "researcher",
        effort: "medium",
        label: "research.dossier",
        system: channelBrief(ctx.bible) + "\n\n" + dossierPrompt.text,
        input: [{ type: "text", text: "Organize the dossier." }],
        output: { name: "dossier", schema: DossierLlm },
      }),
    );
    const clean = (arr: string[]) => arr.filter((id) => ids.has(id));
    const dossier: Dossier = {
      topic: state.topic,
      summary: organized.summary,
      // Timeline entries are drawn on screen, so each needs a verified claim that has its year and numbers.
      timeline: organized.timeline.map((t) => ({ ...t, claims: clean(t.claims) })).filter((t) => {
        const cited = claims.filter((c) => t.claims.includes(c.id));
        const loose = untracedNumbers(`${/\d{4}/.exec(t.date)?.[0] ?? ""} ${t.event}`, cited);
        if (cited.length && !loose.length) return true;
        log.warn(`timeline: left out "${t.date}: ${t.event}" (${cited.length ? `${loose.join(", ")} not in its claims` : "no verified claim"})`);
        return false;
      }),
      entities: organized.entities.map((t) => ({ ...t, claims: clean(t.claims) })),
      disputed: organized.disputed.map((t) => ({ ...t, claims: clean(t.claims) })),
      surprising: organized.surprising.map((t) => ({ ...t, claims: clean(t.claims) })),
      openQuestions: organized.openQuestions,
      sources,
      claims,
      rejected,
      dataSeries,
      standards,
    };
    store.writeJson(opts.out, dossier);
    store.writeText(opts.out.replace(/\.json$/, ".md"), dossierMarkdown(dossier));

    if (!standards.passed) {
      return {
        status: "blocked",
        message:
          `research standard not met: ${standards.problems.join("; ")}. ` +
          `Add sources with \`pipe rerun <id> --from research --note "use https://..."\`, or change research limits in config.yaml.`,
      };
    }
    return { status: "done", message: `${sources.length} sources, ${claims.length} verified claims` };
  },
  };
}

/** The first `want` that work, in order: each one that fails is replaced by the next in line. */
export async function takeUntil<T, R>(list: T[], want: number, attempt: (batch: T[]) => Promise<(R | null)[]>): Promise<R[]> {
  const got: R[] = [];
  for (let at = 0; at < list.length && got.length < want; ) {
    const batch = list.slice(at, at + want - got.length);
    at += batch.length;
    for (const r of await attempt(batch)) if (r !== null) got.push(r);
  }
  return got;
}

export function measureStandards(
  sources: Source[],
  claims: Claim[],
  rules: { minSources: number; minPrimarySources: number; maxShareFromOneSource: number },
): Dossier["standards"] {
  const used = new Map<string, number>();
  for (const c of claims) used.set(c.source, (used.get(c.source) ?? 0) + 1);
  const contributing = sources.filter((s) => (used.get(s.id) ?? 0) > 0);
  const primary = contributing.filter((s) => s.kind === "primary").length;
  let maxShare = 0;
  let maxShareSource: string | null = null;
  for (const [sid, n] of used) {
    const share = claims.length ? n / claims.length : 0;
    if (share > maxShare) {
      maxShare = share;
      maxShareSource = sid;
    }
  }
  const problems: string[] = [];
  if (contributing.length < rules.minSources) problems.push(`${contributing.length} sources with verified claims (minimum ${rules.minSources})`);
  if (primary < rules.minPrimarySources) problems.push(`${primary} primary sources (minimum ${rules.minPrimarySources})`);
  if (maxShare > rules.maxShareFromOneSource) {
    problems.push(`${maxShareSource} supplies ${(maxShare * 100).toFixed(0)}% of claims (maximum ${(rules.maxShareFromOneSource * 100).toFixed(0)}%)`);
  }
  return { sources: contributing.length, primarySources: primary, maxShare, maxShareSource, passed: problems.length === 0, problems };
}

function dossierMarkdown(d: Dossier): string {
  const cite = (ids: string[]) => (ids.length ? ` [${ids.join(", ")}]` : "");
  const lines = [
    `# Dossier: ${d.topic}`,
    ``,
    d.summary,
    ``,
    `**Research standard:** ${d.standards.passed ? "met" : "NOT met: " + d.standards.problems.join("; ")} ` +
      `(${d.standards.sources} sources, ${d.standards.primarySources} primary)`,
    ``,
    `## Timeline`,
    ...d.timeline.map((t) => `- **${t.date}:** ${t.event}${cite(t.claims)}`),
    ``,
    `## People and companies`,
    ...d.entities.map((e) => `- **${e.name}:** ${e.role}${cite(e.claims)}`),
    ``,
    `## Disputed`,
    ...d.disputed.map((e) => `- ${e.point}${cite(e.claims)}`),
    ``,
    `## Surprising`,
    ...d.surprising.map((e) => `- ${e.fact}${cite(e.claims)}`),
    ``,
    `## Open questions`,
    ...d.openQuestions.map((q) => `- ${q}`),
    ``,
    `## Claims`,
    ...d.claims.map((c) => `- **${c.id}** (${c.source}, ${c.kind}) ${c.text}\n  > ${c.quote}`),
    ``,
    `## Dropped by the quote check`,
    ...(d.rejected.length ? d.rejected.map((c) => `- ${c.text} (${c.source}): ${c.reason}`) : ["- none"]),
    ``,
    `## Sources`,
    ...d.sources.map((s) => `- **${s.id}** [${s.kind}] ${s.title}, ${s.publisher}. ${s.url} (retrieved ${s.retrieved})`),
    ``,
    `## Data series`,
    ...(d.dataSeries.length ? d.dataSeries.map((s) => `- **${s.id}** ${s.title}: ${s.points.map((p) => `${p.x} ${p.y}`).join(", ")}`) : ["- none"]),
  ];
  return lines.join("\n") + "\n";
}
