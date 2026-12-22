// Number checks: a claim's value must appear in its quote, and every number spoken in the script
// must come from a claim the paragraph cites.

export interface FoundNumber {
  raw: string;
  /** Character offset in the text. */
  at: number;
  /** Every reading of the number that could match: 38% -> 38 and 0.38; $4.2 billion -> 4.2 and 4.2e9. */
  candidates: number[];
  isYear: boolean;
}

const SCALE: Record<string, number> = {
  thousand: 1e3,
  k: 1e3,
  million: 1e6,
  m: 1e6,
  mn: 1e6,
  billion: 1e9,
  bn: 1e9,
  b: 1e9,
  trillion: 1e12,
  tn: 1e12,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  half: 0.5, quarter: 0.25, third: 1 / 3,
};

const NUM_RE =
  /(?<![\w.])(-|−)?\$?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(%|percent|per cent|thousand|million|billion|trillion|bn|mn|tn|[kmb](?![a-z]))?/gi;

export function findNumbers(text: string): FoundNumber[] {
  const out: FoundNumber[] = [];
  for (const m of text.matchAll(NUM_RE)) {
    const intPart = (m[2] ?? "").replace(/,/g, "");
    const n = Number(intPart + (m[3] ?? ""));
    if (!Number.isFinite(n)) continue;
    const suffix = (m[4] ?? "").toLowerCase().trim();
    const isYear = !m[3] && !suffix && /^(1[6-9]|20)\d{2}$/.test(intPart);
    const candidates = new Set<number>([n]);
    if (suffix === "%" || suffix.startsWith("percent") || suffix.startsWith("per cent")) {
      candidates.add(n / 100);
    } else if (suffix && SCALE[suffix]) {
      candidates.add(n * SCALE[suffix]);
    }
    out.push({ raw: m[0].trim(), at: m.index ?? 0, candidates: [...candidates], isYear });
  }
  return out;
}

function close(a: number, b: number): boolean {
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= scale * 0.005 + 1e-9;
}

/** Does `value` appear (in some reading, sign ignored) among the numbers in `text`? */
export function valueAppearsIn(value: number, text: string): boolean {
  const v = Math.abs(value);
  for (const f of findNumbers(text)) {
    for (const c of f.candidates) {
      if (close(Math.abs(c), v)) return true;
      // "fell 38%" stored as -0.38, or 38 stored as 0.38
      if (close(Math.abs(c) / 100, v) || close(Math.abs(c), v * 100)) return true;
    }
  }
  const lower = text.toLowerCase();
  for (const [w, n] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${w}\\b`).test(lower) && (close(n, v) || close(n / 100, v))) return true;
  }
  return false;
}

/**
 * Numbers in a script paragraph that can't be traced to any cited claim (its text, quote or value).
 * Small counting words ("two companies") are ignored; digits are not.
 */
export function untracedNumbers(
  paragraph: string,
  cited: { text: string; quote: string; value: number | null }[],
  extraAllowed: number[] = [],
): string[] {
  const missing: string[] = [];
  for (const f of findNumbers(paragraph)) {
    const ok = f.candidates.some((c) =>
      cited.some(
        (cl) =>
          valueAppearsIn(c, cl.text) ||
          valueAppearsIn(c, cl.quote) ||
          (cl.value !== null && (close(Math.abs(cl.value), Math.abs(c)) || close(Math.abs(cl.value) * 100, Math.abs(c)))),
      ) || extraAllowed.some((a) => close(a, c)),
    );
    if (!ok) missing.push(f.raw);
  }
  return missing;
}
