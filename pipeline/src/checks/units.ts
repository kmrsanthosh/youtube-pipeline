// What a number means. Claims arrive as "3.3, USD billions" or "0.41, share"; anything that compares,
// adds or draws them works in whole units (dollars, fractions, people), so $500 million can never be
// drawn taller than $2 billion.

export type Kind = "money" | "percent" | "points" | "multiple" | "count";

export interface Unit {
  kind: Kind;
  scale: number;
  /** Currency symbol for money, else "". */
  symbol: string;
  /** "share" in "USD per share": such amounts only compare with their own kind. */
  per: string | null;
}

const CURRENCY: [RegExp, string][] = [
  [/usd|us\$|\$|dollar/, "$"],
  [/gbp|£|pounds? sterling/, "£"],
  [/eur\b|euro|€/, "€"],
  [/jpy|¥|\byen\b/, "¥"],
  [/\binr\b|₹|rupee/, "₹"],
];

export function parseUnit(unit: string | null | undefined): Unit {
  const u = (unit ?? "").toLowerCase();
  const scale = /trillion/.test(u) ? 1e12 : /billion|\bbn\b/.test(u) ? 1e9 : /million|\bmn\b/.test(u) ? 1e6 : /thousand/.test(u) ? 1e3 : 1;
  const per = /\bper\s+([a-z]+)/.exec(u)?.[1] ?? null;
  const symbol = CURRENCY.find(([re]) => re.test(u))?.[1] ?? "";
  if (/basis points?|\bbps\b/.test(u)) return { kind: "points", scale: 1e-4, symbol: "", per: null }; // 190 basis points is 1.9 points
  if (/percentage points?|\bpp\b|\bpts?\b/.test(u)) return { kind: "points", scale: 1, symbol: "", per: null };
  if (/percent|per cent|%/.test(u)) return { kind: "percent", scale: 1, symbol: "", per: null };
  if (symbol) return { kind: "money", scale, symbol, per };
  if (!per && /\b(share|fraction|rate)\b/.test(u)) return { kind: "percent", scale: 1, symbol: "", per: null };
  if (/^\s*(x|×|times|multiple|ratio)\s*$/.test(u) || /\b(times|multiple|ratio)\b/.test(u)) return { kind: "multiple", scale: 1, symbol: "", per: null };
  return { kind: "count", scale, symbol: "", per };
}

/** The value in whole units: 3.3 "USD billions" is 3,300,000,000; 0.41 "share" stays 0.41. */
export const toBase = (value: number, unit: string | null | undefined) => value * parseUnit(unit).scale;

/** Whether two amounts can share an axis. */
export function comparable(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = parseUnit(a);
  const y = parseUnit(b);
  return x.kind === y.kind && x.symbol === y.symbol && x.per === y.per;
}
