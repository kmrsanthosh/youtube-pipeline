// Turns claims and data series into something that can be drawn truthfully: one scale, one time axis,
// every label on its own number.
import type { Claim, DataSeries } from "../schemas";
import { dateKey } from "../../render/shots/dates";
import { comparable, toBase } from "./units";

/** Each valued claim with the label written for it. Claims without a number are left out with theirs. */
export const labelledClaims = (claims: Claim[], labels: string[]) => claims.map((c, i) => ({ claim: c, label: labels[i] ?? c.id })).filter((x) => x.claim.value !== null);

/** Why these can't share a chart, or null. */
export function chartProblem(claims: Claim[], series: DataSeries[]): string | null {
  const units = series.length ? series.map((s) => s.unit) : claims.filter((c) => c.value !== null).map((c) => c.unit);
  const odd = units.find((u) => !comparable(u, units[0]));
  if (odd !== undefined) return `can't compare ${units[0] ?? "plain numbers"} with ${odd ?? "plain numbers"} on one axis`;
  if (series.length > 1) {
    const xs = new Set(series.flatMap((s) => s.points.map((p) => p.x)));
    if ([...xs].some((x) => dateKey(x) === null) && series.some((s) => s.points.length !== xs.size)) return "the series don't cover the same points, and their labels aren't dates that could be lined up";
  }
  return null;
}

/** All series on one axis: points carry their place on it, so 2021 is drawn over 2021 for everyone. */
export function alignSeries(series: DataSeries[]): { xs: string[]; series: { name: string; points: { i: number; x: string; y: number }[] }[] } {
  const all = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))];
  const xs = all.every((x) => dateKey(x) !== null) ? all.sort((a, b) => dateKey(a)! - dateKey(b)!) : all;
  const at = new Map(xs.map((x, i) => [x, i]));
  return { xs, series: series.map((s) => ({ name: s.title, points: s.points.map((p) => ({ i: at.get(p.x)!, x: p.x, y: toBase(p.y, s.unit) })).sort((a, b) => a.i - b.i) })) };
}
