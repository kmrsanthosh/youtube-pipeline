// Number checks: a claim's value must appear in its quote, and every number spoken in the script
// must come from a claim the paragraph cites.

import { parseUnit } from "./units";

export interface FoundNumber {
  raw: string;
  /** Character offset in the text. */
  at: number;
  /** Every reading of the number that could match: 38% -> 38 and 0.38; $4.2 billion -> 4.2 and 4.2e9. */
  candidates: number[];
  isYear: boolean;
  /** The number as written: 4.2 for "$4.2 billion". */
  value: number;
  /** With its scale word applied (4.2e9), or null when none was written. */
  scaled: number | null;
  percent: boolean;
  negative: boolean;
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
    const isYear = !m[3] && !suffix && /^(1[6-9]|20)\d{2}$/.test(m[2] ?? "") && !/\$/.test(m[0]);
    const candidates = new Set<number>([n]);
    // Accounts write a fall in brackets: "(15) %".
    const bracketed = !suffix && /\($/.test(text.slice(0, m.index)) && /^\s*\)\s*%/.test(text.slice((m.index ?? 0) + m[0].length));
    const percent = bracketed || suffix === "%" || suffix.startsWith("percent") || suffix.startsWith("per cent");
    if (percent) {
      candidates.add(n / 100);
    } else if (suffix && SCALE[suffix]) {
      candidates.add(n * SCALE[suffix]);
    }
    out.push({ raw: m[0].trim(), at: m.index ?? 0, candidates: [...candidates], isYear, value: n, scaled: SCALE[suffix] ? n * SCALE[suffix] : null, percent, negative: bracketed || Boolean(m[1]) });
  }
  return out;
}

function close(a: number, b: number): boolean {
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= scale * 0.005 + 1e-9;
}

/** Do two written numbers say the same thing? A year is exact, and "3.3 million" is not "3.3 billion". */
function agree(f: FoundNumber, g: FoundNumber): boolean {
  if (f.isYear || g.isYear) return f.value === (g.scaled ?? g.value);
  if (f.percent && (g.scaled !== null || /\$/.test(g.raw))) return false;
  if (f.scaled !== null) return close(f.scaled, g.scaled ?? g.value);
  return close(f.value, g.value) || (g.scaled !== null && close(f.value, g.scaled));
}

/**
 * Does a written number state this claim value? Without a unit, any reasonable reading counts.
 * `raw`: straight from the researcher, who may write 38 for 38%; stored claims hold 0.38.
 */
function states(f: FoundNumber, value: number, unit?: string | null, raw = false): boolean {
  const v = Math.abs(value);
  if (f.isYear && Number.isInteger(value) && value >= 1600 && value < 2100) return f.value === value;
  if (unit === undefined || unit === null) return f.candidates.some((c) => close(c, v) || close(c / 100, v) || close(c, v * 100));
  const u = parseUnit(unit);
  if (u.kind === "percent" || u.kind === "points") return f.scaled === null && !/\$/.test(f.raw) && (close(f.value / 100, v) || (!f.percent && close(f.value, v)) || (raw && f.percent && close(f.value, v)));
  if (f.percent) return false;
  return f.scaled !== null ? close(f.scaled, v * u.scale) : close(f.value, v) || close(f.value, v * u.scale);
}

/** Does `value` appear (in some reading, sign ignored) among the numbers in `text`? */
export function valueAppearsIn(value: number, text: string, unit?: string | null): boolean {
  if (findNumbers(text).some((f) => states(f, value, unit, true))) return true;
  const v = Math.abs(value);
  const lower = text.toLowerCase();
  for (const [w, n] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${w}\\b`).test(lower) && (close(n, v) || close(n / 100, v))) return true;
  }
  return false;
}

/** Percentages are stored as fractions. A claim that says 38 where its source says "38%" is put right here. */
export function asFraction(value: number, unit: string | null, quote: string): number {
  const kind = parseUnit(unit).kind;
  if (kind !== "percent" && kind !== "points") return value;
  const v = Math.abs(value);
  const said = findNumbers(quote).filter((f) => f.percent);
  if (said.some((f) => close(f.value / 100, v))) return value;
  if (said.some((f) => close(f.value, v))) return value / 100;
  return v > 1.5 ? value / 100 : value;
}

/**
 * The researcher sometimes names a percentage only by what it measures: 0.07, "year-over-year change",
 * where the source says "7%". Without the word, the claim fails its own number check, or reaches the
 * screen as "0.07". The unit is put right only when the quote writes that very percentage and the
 * value isn't also there as a plain number.
 */
export function namePercentage(value: number, unit: string | null, quote: string): string | null {
  const u = parseUnit(unit);
  if ((u.kind !== "count" && u.kind !== "multiple") || u.scale !== 1) return unit;
  const v = Math.abs(value);
  const said = findNumbers(quote);
  if (said.some((f) => !f.percent && (close(f.value, v) || (f.scaled !== null && close(f.scaled, v))))) return unit;
  if (!said.some((f) => f.percent && close(f.value / 100, v))) return unit;
  // "per" would read as a rate of its own ("growth per year"), not a percentage.
  return unit?.trim() ? `fraction, ${unit.trim().replace(/\bper\b/gi, "a")}` : "fraction";
}

/** A signed amount with its scale applied, for telling a rise from a fall. */
export const signed = (f: FoundNumber) => (f.negative ? -1 : 1) * (f.scaled ?? f.value);

/**
 * Numbers in a script paragraph that can't be traced to any cited claim (its text, quote or value).
 * Small counting words ("two companies") are ignored; digits are not. The film's own result is passed
 * among the cited (see `insightClaims`), with its unit: 67% is no licence to say "$67 billion".
 */
export function untracedNumbers(
  paragraph: string,
  cited: { text: string; quote: string; value: number | null; unit?: string | null }[],
  extraAllowed: number[] = [],
): string[] {
  const known = cited.flatMap((c) => findNumbers(`${c.text} \n ${c.quote}`));
  const missing: string[] = [];
  for (const f of findNumbers(paragraph)) {
    const ok =
      known.some((g) => agree(f, g)) ||
      cited.some((c) => (c.value !== null && states(f, c.value, c.unit)) || (!f.isYear && f.scaled === null && !f.percent && valueAppearsIn(f.value, `${c.text} ${c.quote}`.replace(/[\d.,$%]+/g, " ")))) ||
      extraAllowed.some((a) => f.value === a && f.scaled === null && !/\$/.test(f.raw));
    if (!ok) missing.push(f.raw);
  }
  return missing;
}
