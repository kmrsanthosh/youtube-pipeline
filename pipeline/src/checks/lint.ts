// Code-only checks that need no model: banned phrasing, structure rotation, similarity.

export interface PhraseHit {
  phrase: string;
  excerpt: string;
}

export function findPhrases(text: string, phrases: string[]): PhraseHit[] {
  const hits: PhraseHit[] = [];
  const lower = text.toLowerCase();
  for (const p of phrases) {
    const re = new RegExp(`\\b${escapeRe(p.toLowerCase())}\\b`, "g");
    for (const m of lower.matchAll(re)) {
      const i = m.index ?? 0;
      hits.push({ phrase: p, excerpt: text.slice(Math.max(0, i - 30), i + p.length + 30).replace(/\s+/g, " ") });
    }
  }
  return hits;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
}

/**
 * Structures allowed next, given the structures of past videos (oldest first): never the same one
 * twice in a row, and none used in more than `maxShare` of the last ten.
 */
export function allowedStructures(
  all: string[],
  history: string[],
  rules: { noRepeatInARow: boolean; maxShareOfLast10: number },
): string[] {
  const last10 = history.slice(-10);
  const last = history.at(-1);
  const allowed = all.filter((s) => {
    if (rules.noRepeatInARow && s === last) return false;
    if (last10.length > 0) {
      // Would choosing s push its share of the window (including this video) over the cap?
      const window = [...last10.slice(-9), s];
      const share = window.filter((x) => x === s).length / window.length;
      if (window.length >= 4 && share > rules.maxShareOfLast10) return false;
    }
    return true;
  });
  // Never return nothing: fall back to anything but the last one.
  return allowed.length > 0 ? allowed : all.filter((s) => s !== last);
}

function shingles(text: string, n = 5): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "));
  return out;
}

/** Share of the new text's 5-word sequences that also appear in `other`. */
export function overlap(newText: string, other: string): number {
  const a = shingles(newText);
  if (a.size === 0) return 0;
  const b = shingles(other);
  let shared = 0;
  for (const s of a) if (b.has(s)) shared++;
  return shared / a.size;
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
