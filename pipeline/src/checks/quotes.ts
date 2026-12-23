// The quote check: every claim's quote must really exist in the saved copy of its source.
// This is our own code in every case, whichever model wrote the claim.

/** Normalize text so typography differences (curly quotes, dashes, spacing, case) don't matter. */
export function normalizeForMatch(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/\u00ad/g, "") // soft hyphen
    .replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const MIN_SEGMENT_CHARS = 12;
const MIN_TOTAL_CHARS = 20;
/** How much a "..." may skip in all: a table's dots or a few sentences, never the way to another page. */
const MAX_SKIPPED_CHARS = 1500;

export interface QuoteCheck {
  ok: boolean;
  reason?: string;
  /** Offset of the first segment in the normalized source. */
  at?: number;
  /** Offset just after its last segment. */
  end?: number;
}

/**
 * Checks that `quote` appears in `source`. "..." in the quote skips words; the segments must
 * appear in order. Each segment must be long enough to be meaningful, so a model can't "quote"
 * three common words.
 */
export function checkQuote(quote: string, source: string, normalizedSource?: string): QuoteCheck {
  const src = normalizedSource ?? normalizeForMatch(source);
  const segments = normalizeForMatch(quote)
    .replace(/^"+|"+$/g, "")
    .split(/\s*(?:\.\.\.|\[\.\.\.\])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (segments.length === 0) return { ok: false, reason: "empty quote" };
  const total = segments.reduce((n, s) => n + s.length, 0);
  if (total < MIN_TOTAL_CHARS) return { ok: false, reason: `quote too short (${total} chars)` };

  let from = 0;
  for (const seg of segments) {
    if (seg.length < MIN_SEGMENT_CHARS && segments.length > 1) {
      return { ok: false, reason: `segment "${seg}" is too short to verify` };
    }
    const idx = src.indexOf(seg, from);
    if (idx < 0) {
      const anywhere = src.indexOf(seg);
      return {
        ok: false,
        reason: anywhere >= 0 ? `segment "${clip(seg)}" is out of order` : `segment "${clip(seg)}" not found in source`,
      };
    }
    from = idx + seg.length;
  }
  // "Operating income ... 11,685": the first "operating income" in a report is rarely the one in the
  // table. The passage meant is the one where the parts stand closest together.
  let best: { at: number; end: number } | null = null;
  for (let at = src.indexOf(segments[0]!); at >= 0; at = src.indexOf(segments[0]!, at + 1)) {
    let end = at + segments[0]!.length;
    for (const seg of segments.slice(1)) {
      const i = src.indexOf(seg, end);
      end = i < 0 ? Infinity : i + seg.length;
      if (end === Infinity) break;
    }
    if (end === Infinity) break;
    if (!best || end - at < best.end - best.at) best = { at, end };
    if (segments.length === 1) break;
  }
  if (best!.end - best!.at > total + MAX_SKIPPED_CHARS) return { ok: false, reason: "its parts come from different places in the source" };
  return { ok: true, at: best!.at, end: best!.end };
}

/** A window of the source around a verified quote, for the fact checker to read in context. */
export function contextAround(source: string, quote: string, radius = 1200): string | null {
  const src = normalizeForMatch(source);
  const r = checkQuote(quote, source, src);
  if (!r.ok || r.at === undefined) return null;
  const start = Math.max(0, r.at - radius);
  return (start > 0 ? "…" : "") + src.slice(start, r.at + quote.length + radius) + "…";
}

function clip(s: string, n = 60): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
