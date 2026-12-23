// What the comparison table, the price tags, the zoom and the drawn joke may show. Each returns why
// it can't be drawn truthfully, or null.
import type { Dossier, VisualPlanLlm } from "../schemas";
import { chartProblem } from "./chart-data";
import { toBase } from "./units";

type Draft = (typeof VisualPlanLlm)["_output"]["shots"][number];
type Table = NonNullable<Draft["table"]>;

const count = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;
const stems = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((w) => w.slice(0, 5));

/** The rows of a ranking in one column's order, highest first. */
export const placesIn = (values: number[]) => values.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);

export function tableProblem(t: Table, dossier: Dossier): string | null {
  const ranking = t.kind === "ranking";
  const [cols, rows] = [t.columns.length, t.rows.length];
  if (ranking ? cols !== 2 : cols < 1 || cols > 3) return ranking ? "a ranking needs exactly 2 columns: then and now" : "a table needs 1 to 3 columns";
  if (rows < (ranking ? 3 : 2) || rows > 6) return `a ${ranking ? "ranking needs 3" : "table needs 2"} to 6 rows`;
  if (t.columns.some((c) => !c.trim() || count(c) > 5)) return "column headings must be 1 to 4 words";
  if (t.rows.some((r) => !r.name.trim() || count(r.name) > 5)) return "row names must be 1 to 4 words";
  const short = t.rows.find((r) => r.claims.length !== cols);
  if (short) return `"${short.name}" needs one claim for each column: leave out a column or a row the claims can't fill`;
  const ids = t.rows.flatMap((r) => r.claims);
  if (new Set(ids).size !== ids.length) return "the same claim is in two cells";
  const cells = t.rows.map((r) => r.claims.map((id) => dossier.claims.find((c) => c.id === id)));
  if (cells.flat().some((c) => !c || c.value === null)) return "every cell needs a number claim";
  const at = (r: number, c: number) => cells[r]![c]!;
  for (let c = 0; c < cols; c++) {
    const why = chartProblem(t.rows.map((_, r) => at(r, c)), []);
    if (why) return `column "${t.columns[c]}": ${why}`;
  }
  // A figure beside the wrong company is the worst mistake a table can make: a claim that names another row and not its own is in the wrong place.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const said = new Set(stems(`${at(r, c).text} ${at(r, c).quote}`));
      const own = (i: number) => stems(t.rows[i]!.name).filter((s) => !t.rows.every((x) => stems(x.name).includes(s))).some((s) => said.has(s));
      const other = t.rows.findIndex((_, i) => i !== r && own(i));
      if (!own(r) && other >= 0) return `claim ${at(r, c).id} is about ${t.rows[other]!.name}, not ${t.rows[r]!.name}`;
    }
  }
  if (ranking) {
    const why = chartProblem(cells.flat() as Dossier["claims"], []);
    if (why) return why;
    const order = (c: number) => placesIn(t.rows.map((_, r) => toBase(at(r, c).value!, at(r, c).unit))).join();
    if (order(0) === order(1)) return "nothing changes places between the two dates: use kind compare";
  }
  return null;
}

export function tagsProblem(tags: Draft["tags"], dossier: Dossier): string | null {
  if (!tags.length || tags.length > 3) return "needs 1 to 3 tags";
  if (tags.some((t) => (dossier.claims.find((c) => c.id === t.claim)?.value ?? null) === null)) return "every tag needs a number claim";
  if (new Set(tags.map((t) => t.claim)).size !== tags.length) return "the same claim is on two tags";
  if (tags.some((t) => !t.label.trim() || count(t.label) > 6)) return "tag labels must be 1 to 5 words";
  return null;
}

export function siteProblem(s: NonNullable<Draft["site"]>): string | null {
  if (!s.name.trim() || !s.town.trim() || !s.country.trim()) return "site needs a name, a town and a country";
  if (!s.label.trim() || count(s.label) > 7) return "site label must be 1 to 6 words";
  return null;
}

export function doodleProblem(d: NonNullable<Draft["doodle"]>): string | null {
  if (!d.figures.length || d.figures.length > 3) return "a drawn joke needs 1 to 3 figures";
  if (!d.caption.trim() || count(d.caption) > 13) return "the line under the joke must be 1 to 12 words";
  if (d.figures.filter((f) => f.says?.trim()).length > 1) return "only one figure may speak";
  if (d.figures.some((f) => count(f.says) > 8)) return "a speech bubble holds at most 7 words";
  if (d.figures.some((f) => count(f.label) > 4)) return "labels in the drawing must be at most 3 words";
  // Invented words in a real person's mouth would be an invented quote.
  const named = d.figures.find((f) => f.who === "person" && (f.label ?? "").trim().split(/\s+/).slice(1).some((w) => /^\p{Lu}\p{Ll}/u.test(w)));
  if (named) return `"${named.label}" names someone: people in the joke are types ("a shopper")`;
  return null;
}
