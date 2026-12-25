// Formatting dossier numbers for the screen, and finding a quote's exact span in the original
// source text (for the document highlight).
import { checkQuote } from "./quotes";
import { parseUnit } from "./units";

/** "USD billions" 3.3 -> "$3.3B"; share 0.41 -> "41%" (percentages are always stored as fractions); 612 -> "612". */
export function formatValue(value: number, unit: string | null): string {
  const u = parseUnit(unit);
  const trim = (n: number, d = 1) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(d).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
  const sign = value < 0 ? "−" : "";
  // Under one percent, a tenth is too coarse: 0.95% is not 0.9%.
  const share = (n: number) => trim(Number(n.toPrecision(12)), n < 1 ? 2 : 1);
  if (u.kind === "percent") return `${sign}${share(Math.abs(value) * 100)}%`;
  // Shown in the unit it is spoken in: a viewer who hears "190 basis points" looks for a 190.
  if (u.kind === "points" && u.scale !== 1) return `${sign}${trim(Math.abs(value))} bps`;
  if (u.kind === "points") return `${sign}${share(Math.abs(value) * 100)} pts`;
  if (u.kind === "multiple") return `${sign}${trim(Math.abs(value), Math.abs(value) < 10 ? 2 : 1)}×`;
  const abs = Math.abs(value * u.scale);
  let body: string;
  if (abs >= 1e12) body = `${trim(abs / 1e12)}T`;
  else if (abs >= 1e9) body = `${trim(abs / 1e9)}B`;
  else if (abs >= 1e6) body = `${trim(abs / 1e6)}M`;
  else if (abs >= 1e4) body = abs.toLocaleString("en-US", { maximumFractionDigits: 0 });
  else if (u.kind === "money" && abs % 1 !== 0) body = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // 2,039 restaurants, but the year 2039.
  else if (abs >= 1e3 && !(u.kind === "count" && (!unit?.trim() || /^\s*(calendar |fiscal )?year\s*$/i.test(unit)))) body = abs.toLocaleString("en-US", { maximumFractionDigits: 0 });
  else body = trim(abs, abs < 10 ? 2 : 1);
  return `${sign}${u.symbol}${body}`;
}

/** Figures shown together agree on cents: $3.00 beside $0.09, not $3. */
export function evenCents(displays: string[]): string[] {
  const cents = displays.some((d) => /^−?\D{0,3}\d[\d,]*\.\d\d$/.test(d) && /^−?[^\d\s]/.test(d));
  return cents ? displays.map((d) => (/^−?[^\d\s−]\D{0,2}\d{1,3}(,\d{3})*$/.test(d) ? `${d}.00` : d)) : displays;
}

/** The computed insight's result: percentages and points are kept the way they are said (67.3), everything else in its unit. */
export const formatInsight = (result: number, unit: string) => formatValue(["percent", "points"].includes(parseUnit(unit).kind) ? result / 100 : result, unit);

/** Normalizes like normalizeForMatch but keeps a map from each normalized char to its original index. */
function normalizeWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let lastSpace = true;
  for (let i = 0; i < s.length; i++) {
    let c = s[i]!;
    if (c === "\u00ad") continue;
    if (/[\u2018\u2019\u201a\u201b\u2032]/.test(c)) c = "'";
    else if (/[\u201c\u201d\u201e\u201f\u2033]/.test(c)) c = '"';
    else if (/[\u2010-\u2015\u2212]/.test(c)) c = "-";
    else if (c === "\u2026") c = "...";
    if (/\s/.test(c)) {
      if (lastSpace) continue;
      c = " ";
      lastSpace = true;
    } else lastSpace = false;
    for (const ch of c.toLowerCase()) {
      text += ch;
      map.push(i);
    }
  }
  return { text, map };
}

/** The quote's span in the original text, from its first to its last segment. */
export function locateQuote(source: string, quote: string): { start: number; end: number } | null {
  const { text, map } = normalizeWithMap(source);
  const r = checkQuote(quote, source, text);
  if (!r.ok || r.at === undefined || r.end === undefined) return null;
  return { start: map[r.at]!, end: (map[r.end - 1] ?? map[map.length - 1]!) + 1 };
}
