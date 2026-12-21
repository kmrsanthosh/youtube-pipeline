// Formatting dossier numbers for the screen, and finding a quote's exact span in the original
// source text (for the document highlight).
import { checkQuote } from "./quotes";

/** "USD billions" 3.3 -> "$3.3B"; share 0.41 -> "41%"; USD 4.9e9 -> "$4.9B"; 612 -> "612". */
export function formatValue(value: number, unit: string | null): string {
  const u = (unit ?? "").toLowerCase();
  const trim = (n: number, d = 1) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(d).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
  const isPct = /percent|share|fraction|ratio|%|rate/.test(u);
  if (isPct) {
    const pct = Math.abs(value) <= 1.5 ? value * 100 : value;
    return `${pct < 0 ? "−" : ""}${trim(Math.abs(pct))}%`;
  }
  const money = /usd|\$|dollar/.test(u);
  const sym = money ? "$" : "";
  let scale = 1;
  if (/trillion/.test(u)) scale = 1e12;
  else if (/billion|\bbn\b/.test(u)) scale = 1e9;
  else if (/million|\bmn\b/.test(u)) scale = 1e6;
  else if (/thousand/.test(u)) scale = 1e3;
  const abs = Math.abs(value * scale);
  const sign = value < 0 ? "−" : "";
  let body: string;
  if (abs >= 1e12) body = `${trim(abs / 1e12)}T`;
  else if (abs >= 1e9) body = `${trim(abs / 1e9)}B`;
  else if (abs >= 1e6) body = `${trim(abs / 1e6)}M`;
  else if (abs >= 1e4) body = abs.toLocaleString("en-US", { maximumFractionDigits: 0 });
  else body = trim(abs, abs < 10 ? 2 : 1);
  return `${sign}${sym}${body}`;
}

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
  if (!r.ok || r.at === undefined) return null;
  const segments = quote.split(/\s*(?:\.\.\.|…)\s*/).filter((x) => x.trim());
  const lastSeg = normalizeWithMap(segments.at(-1)!.replace(/^["“]+|["”]+$/g, "")).text.trim();
  const lastAt = text.indexOf(lastSeg, r.at);
  const endNorm = (lastAt >= 0 ? lastAt + lastSeg.length : r.at + 1) - 1;
  return { start: map[r.at]!, end: (map[endNorm] ?? map[map.length - 1]!) + 1 };
}
