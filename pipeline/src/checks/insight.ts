// The computed insight: checks that the proposed arithmetic means something, then does it in whole
// units. The model proposes a formula; it never gets to state the answer or slip in a number.
import type { Dossier, OutlineLlmT } from "../schemas";
import { evaluate } from "./expr";
import { parseUnit, toBase } from "./units";

type Insight = OutlineLlmT["computedInsight"];

/** Constants anyone would accept without a source: percent, an average, and the calendar. */
const PLAIN = new Set([1, 2, 4, 7, 12, 24, 52, 60, 100, 365]);

const unitOf = (i: Insight["inputs"][number], d: Dossier): string | null =>
  i.claim ? (d.claims.find((c) => c.id === i.claim)?.unit ?? null) : (d.dataSeries.find((s) => s.id === i.series?.split("@")[0])?.unit ?? null);

/** The result as something a paragraph may cite: as computed, and rounded the way people say it. */
export function insightClaims(ci: { result: number; resultUnit: string }): { text: string; quote: string; value: number; unit: string }[] {
  const { kind } = parseUnit(ci.resultUnit);
  const spoken = kind === "percent" || kind === "points" ? 100 : 1; // stored as said, compared as fractions
  const r = ci.result;
  return [...new Set([r, Math.round(r * 10) / 10, Math.round(r)])].filter((v) => v !== 0 || r === 0).map((v) => ({ text: "", quote: "", value: v / spoken, unit: ci.resultUnit }));
}

export function computeInsight(ci: Insight, d: Dossier): { result: number; problems: string[] } {
  const problems: string[] = [];
  const names = ci.inputs.map((i) => i.name);
  const used = new Set(ci.expression.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) problems.push(`input names used twice: ${twice.join(", ")}`);
  const idle = names.filter((n) => !used.has(n));
  if (idle.length) problems.push(`inputs that the expression never uses: ${idle.join(", ")}`);
  const odd = (ci.expression.replace(/[A-Za-z_][A-Za-z0-9_]*/g, " ").match(/\d*\.?\d+(?:e[+-]?\d+)?/gi) ?? []).filter((n) => !PLAIN.has(Number(n)));
  if (odd.length) problems.push(`numbers in the expression that come from no claim: ${odd.join(", ")} (amounts are converted to whole units by code, so leave out factors like 1000)`);

  const run = (moneyTimes: number) =>
    evaluate(ci.expression, Object.fromEntries(ci.inputs.map((i) => {
      const unit = unitOf(i, d);
      return [i.name, toBase(i.value, unit) * (parseUnit(unit).kind === "money" ? moneyTimes : 1)];
    })));
  let raw: number;
  try {
    raw = run(1);
    // If every price doubled, a share must stay put and an amount must double. Anything else has
    // added dollars to something that isn't dollars.
    const grew = raw === 0 ? null : run(2) / raw;
    const out = parseUnit(ci.resultUnit);
    const want = out.kind === "money" ? 2 : 1;
    if (grew !== null && Math.abs(grew - want) > 1e-6) problems.push(`the arithmetic doesn't give ${ci.resultUnit}: it mixes money with something else, or the result unit is wrong`);
    const currencies = new Set(ci.inputs.map((i) => parseUnit(unitOf(i, d)).symbol).filter(Boolean));
    if (currencies.size > 1) problems.push(`inputs in different currencies: ${[...currencies].join(" and ")}`);
    else if (out.kind === "money" && currencies.size && !currencies.has(out.symbol)) problems.push(`the inputs are in ${[...currencies][0]} but the result is in ${ci.resultUnit}: nothing here converts currencies`);
    if (out.kind === "percent" || out.kind === "points") raw = /\*\s*100(?![\d.])|(?<![\d.])100\s*\*/.test(ci.expression) ? raw : raw * 100;
    else raw /= out.scale;
  } catch (e) {
    return { result: NaN, problems: [...problems, `computed insight expression: ${(e as Error).message}`] };
  }
  return { result: raw, problems };
}
