// The rules of a Short's pictures: when each comes, how long it stays, what it may show. Measured from the
// Shorts people watch most (research_notes/shorts-study.md): the whole phone is the picture, it changes
// about every two to three seconds on the word that names it, and the last one leads back into the first.
import type { ShortShot } from "../schemas";
import { locate } from "../data/gazetteer";
import { untracedNumbers } from "./numbers";
import { stagedProblem } from "./staged";
import { parseUnit } from "./units";
import { findAnchor, type ScriptWord } from "./visual";

/** Seconds: the longest and shortest a picture may stay, and how long they stay on average at most. */
export const PACE = { longest: 5, shortest: 0.9, average: 3.3 };
/** How much of the end belongs to the opening picture, which comes back so that the Short can start again. */
const CLOSING = { least: 1.8, aim: 2.8, most: 4.2 };
/** The picture changes this long before the word it belongs to. */
export const EARLY_MS = 90;
const MOST = { figure: 4, label: 6, compare: 1, paper: 2, map: 3, rush: 3 };

export interface SpokenAt {
  text: string;
  paragraph: string;
  startMs: number;
  endMs: number;
}

/** A shot with its place in time, in ms from the start of the cut. */
export interface TimedShot {
  id: string;
  shot: ShortShot;
  startMs: number;
  endMs: number;
}

export const lookId = (short: number, i: number) => `S${short}-${String(i + 1).padStart(2, "0")}`;

/** From when the opening picture is back: the start of a phrase, about three seconds before the end. */
export function closingFrom(words: SpokenAt[], endMs: number): number {
  const left = (w: SpokenAt) => (endMs - w.startMs) / 1000;
  const fits = words.map((w, i) => ({ w, turn: i === 0 || /[.!?,;:–—]["”']?$/.test(words[i - 1]!.text) })).filter(({ w }) => left(w) >= CLOSING.least && left(w) <= CLOSING.most);
  const near = (x: { w: SpokenAt; turn: boolean }) => Math.abs(left(x.w) - CLOSING.aim) - (x.turn ? 1 : 0);
  return fits.sort((a, b) => near(a) - near(b))[0]?.w.startMs ?? Math.max(0, endMs - CLOSING.aim * 1000);
}

/** The shots of one cut in time. Those of segments that this cut leaves out are not in it. A shot runs until the next one. */
export function timeLook(shots: { id: string; shot: ShortShot }[], words: SpokenAt[], endMs: number): TimedShot[] {
  const index: ScriptWord[] = words.map((w, i) => ({ text: w.text, paragraph: w.paragraph, index: i }));
  const closing = closingFrom(words, endMs);
  const at = shots
    .flatMap(({ id, shot }) => {
      const i = findAnchor(index, shot.segment, shot.anchor);
      if (i < 0) return [];
      // The first picture of a segment is there from its first word: what stood before it may not be in this cut.
      const first = words.findIndex((w) => w.paragraph === shot.segment);
      return [{ id, shot, i, startMs: words[i - first <= 2 ? first : i]!.startMs }];
    })
    .sort((a, b) => a.i - b.i)
    .filter((s, k, all) => k === 0 || s.startMs > all[k - 1]!.startMs)
    .map((s, k) => ({ ...s, startMs: k === 0 ? 0 : Math.max(0, s.startMs - EARLY_MS) }));
  const shown = at.filter((s, k) => k === 0 || s.startMs < closing - PACE.shortest * 600);
  return shown.map((s, k) => ({ id: s.id, shot: s.shot, startMs: s.startMs, endMs: shown[k + 1]?.startMs ?? Math.max(s.startMs + 400, closing - EARLY_MS) }));
}

interface Claim {
  text: string;
  quote: string;
  value: number | null;
  unit?: string | null;
}

export interface LookRules {
  claims: Map<string, Claim>;
  own: number[];
  /** Pictures of the long film that can be shown again. */
  film: Set<string>;
  /** 3D scenes a Short may have; 0 when none can be built. */
  scenes: number;
  segments: string[];
}

/** What is wrong with the shots themselves: these can't be shown as they are. By their place in the list. */
export function shotFaults(s: ShortShot, r: LookRules): string | null {
  const known = (id: string) => r.claims.get(id);
  const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
  if (s.label !== null && (words(s.label) > 4 || s.label.length > 30)) return `label "${s.label}" is longer than 4 words`;
  const loose = untracedNumbers([s.label, ...s.places.map((p) => p.label)].filter(Boolean).join(" \n "), [...r.claims.values()], r.own);
  if (loose.length) return `the label has numbers from no claim: ${loose.join(", ")}`;
  if (s.figure) {
    if (s.kind === "compare") return "compare has its own figures";
    if ((known(s.figure.claim)?.value ?? null) === null) return `figure needs a claim with a number, not ${s.figure.claim}`;
    if (words(s.figure.label) > 7) return `figure label "${s.figure.label}" is longer than 6 words`;
    const odd = untracedNumbers(s.figure.label, [known(s.figure.claim)!], r.own);
    if (odd.length) return `figure label has ${odd.join(", ")}, which its claim doesn't`;
  }
  switch (s.kind) {
    case "scene":
      if (r.scenes < 1) return "no 3D scenes can be built: show something else";
      return s.scene ? stagedProblem(s.scene) : "needs scene";
    case "film":
      return s.film && r.film.has(s.film) ? null : `"${s.film}" is not one of the film's pictures`;
    case "photo":
    case "footage":
      return s.photoQuery?.trim() ? null : "needs a photoQuery";
    case "map": {
      if (!s.places.length || s.places.length > 3) return "needs 1 to 3 places";
      const lost = s.places.filter((p) => !locate(p.name, p.region, p.country ?? ""));
      if (!lost.length) {
        const lons = s.places.map((p) => locate(p.name, p.region, p.country ?? "")!.lon);
        if (Math.max(...lons) - Math.min(...lons) > 48) return "those places are too far apart for one upright map: give each a map of its own";
      }
      return lost.length ? `can't find ${lost.map((p) => p.name).join(", ")} on the map: use a larger nearby city, a US state or a country` : null;
    }
    case "paper": {
      if (!s.paper) return "needs paper (claim, words)";
      const c = known(s.paper.claim);
      if (!c) return `unknown claim ${s.paper.claim}`;
      if (!phraseIn(c.quote, s.paper.words)) return `"${s.paper.words}" is not in the quote of ${s.paper.claim}: "${c.quote.slice(0, 240)}"`;
      return words(s.paper.words) > 14 ? "mark at most 12 words" : null;
    }
    case "compare": {
      if (s.compare.length < 2 || s.compare.length > 3) return "needs 2 or 3 amounts";
      const cs = s.compare.map((x) => known(x.claim));
      if (cs.some((c) => (c?.value ?? null) === null || c!.value! < 0)) return "every amount needs a claim with a number of its own, none below zero";
      if (new Set(cs.map((c) => parseUnit(c!.unit ?? null).kind)).size > 1) return "the amounts must be of the same kind";
      return s.compare.some((x) => words(x.label) > 5) ? "labels of at most 4 words" : null;
    }
  }
}

const plain = (t: string) => t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
/** Where a phrase stands in a text, whatever its quotation marks and spaces look like. */
export function phraseIn(text: string, phrase: string): { before: string; phrase: string; after: string } | null {
  const [t, p] = [plain(text), plain(phrase).replace(/^[\s"'.,;:]+|[\s"',;:]+$/g, "")];
  const at = p ? t.toLowerCase().indexOf(p.toLowerCase()) : -1;
  return at < 0 ? null : { before: t.slice(0, at), phrase: t.slice(at, at + p.length), after: t.slice(at + p.length) };
}

/** Everything the planner is asked to put right: shots that can't be shown, and rules the whole breaks. `cuts`: the shots of each cut in time. */
export function lookProblems(shots: { id: string; shot: ShortShot }[], cuts: { name: string; shots: TimedShot[] }[], words: SpokenAt[], r: LookRules): { broken: Map<string, string>; rules: string[] } {
  const index: ScriptWord[] = words.map((w, i) => ({ text: w.text, paragraph: w.paragraph, index: i }));
  const broken = new Map<string, string>();
  for (const { id, shot } of shots) {
    const why = !r.segments.includes(shot.segment) ? `there is no segment ${shot.segment}` : findAnchor(index, shot.segment, shot.anchor) < 0 ? `the words "${shot.anchor}" are not in segment ${shot.segment}` : shotFaults(shot, r);
    if (why) broken.set(id, why);
  }
  const rules: string[] = [];
  const say = (id: string) => `${id} (${shots.find((s) => s.id === id)?.shot.anchor})`;
  for (const g of r.segments) if (!shots.some((s) => s.shot.segment === g)) rules.push(`segment ${g} has no picture: every segment starts one of its own`);
  const slow = new Set<string>();
  for (const c of cuts) {
    if (!c.shots.length) continue;
    const secs = c.shots.map((s) => (s.endMs - s.startMs) / 1000);
    const mean = secs.reduce((a, b) => a + b, 0) / secs.length;
    if (mean > PACE.average) rules.push(`${c.name}: pictures stay ${mean.toFixed(1)} s on average, and may stay ${PACE.average}: add ${Math.ceil((mean * secs.length) / PACE.average) - secs.length} more`);
    c.shots.forEach((s, i) => {
      if (secs[i]! > PACE.longest && !slow.has(s.id)) rules.push(`${say(s.id)} stays for ${secs[i]!.toFixed(1)} s, and ${PACE.longest} is the most: change the picture on a later word`);
      if (secs[i]! > PACE.longest) slow.add(s.id);
      if (secs[i]! < PACE.shortest && !slow.has(s.id)) rules.push(`${say(s.id)} is gone after ${secs[i]!.toFixed(1)} s: give it more words or leave it out`);
    });
  }
  const of = (f: (s: ShortShot) => boolean) => shots.filter((s) => f(s.shot)).length;
  const scenes = of((s) => s.kind === "scene");
  if (r.scenes > 0) {
    if (scenes > r.scenes) rules.push(`${scenes} scenes, and ${r.scenes} is the most`);
    if (scenes < Math.min(4, r.scenes)) rules.push(`only ${scenes} 3D scenes: plan ${Math.min(4, r.scenes)} to ${r.scenes}, for the opening and the moments that matter`);
    if (shots[0] && shots[0].shot.kind !== "scene" && shots[0].shot.kind !== "footage" && shots[0].shot.kind !== "film" && shots[0].shot.kind !== "photo") rules.push("open on a scene or a real picture");
  }
  if (shots[0]?.shot.figure) rules.push("the opening picture stands alone, without a figure over it");
  for (const [what, n, most] of [["figures", of((s) => s.figure !== null), MOST.figure], ["labels", of((s) => s.label !== null), MOST.label], ["compare shots", of((s) => s.kind === "compare"), MOST.compare], ["papers", of((s) => s.kind === "paper"), MOST.paper], ["maps", of((s) => s.kind === "map"), MOST.map], ["rushes", of((s) => s.enter === "rush"), MOST.rush]] as const)
    if (n > most) rules.push(`${n} ${what}, and ${most} is the most`);
  const twice = new Set<string>();
  for (const { shot } of shots) if (shot.film) (twice.has(shot.film) ? rules.push(`the film's picture ${shot.film} is used twice`) : twice.add(shot.film));
  shots.forEach(({ id, shot }, i) => {
    const before = shots[i - 1]?.shot;
    if (before && before.kind === shot.kind && ["map", "paper", "compare"].includes(shot.kind)) rules.push(`${say(id)}: two ${shot.kind} shots in a row`);
  });
  return { broken, rules };
}

const SMALL = /^(a|an|the|of|to|in|on|at|by|for|from|with|and|or|but|as|its|his|her|their|is|was|were|are|be|had|has|that|than)$/i;
/**
 * Caption lines: one short line at a time, two to four words, broken where the voice breathes and never
 * between a figure and its scale ("$3.3" alone, then "billion", is briefly a different number).
 */
export function captionPhrases<T extends { text: string }>(words: T[], longest = 21): T[][] {
  const clauses: T[][] = [[]];
  for (const w of words) {
    clauses.at(-1)!.push(w);
    if (/[.!?,;:–—]["”’']?$/.test(w.text)) clauses.push([]);
  }
  const width = (ws: T[]) => ws.reduce((n, w) => n + w.text.length + 1, -1);
  const scale = (w: T, next: T | undefined) => next !== undefined && /\d$/.test(w.text) && /^(thousand|million|billion|trillion|percent|per|points?|years?|days?)\b/i.test(next.text);
  return clauses.filter((c) => c.length).flatMap((c) => {
    // The best way to break the rest of the clause from each word on.
    const best: { cost: number; to: number }[] = Array.from({ length: c.length + 1 }, () => ({ cost: Infinity, to: 0 }));
    best[c.length] = { cost: 0, to: c.length };
    for (let i = c.length - 1; i >= 0; i--) {
      for (let j = i + 1; j <= Math.min(c.length, i + 5); j++) {
        const line = c.slice(i, j);
        if (j > i + 1 && width(line) > longest) break;
        const n = line.length;
        const cost = [0, 9, 1, 0, 1, 7][n]! + (j < c.length && SMALL.test(line.at(-1)!.text) ? 4 : 0) + (scale(line.at(-1)!, c[j]) ? 100 : 0) + ((width(line) - 14) / 8) ** 2;
        if (cost + best[j]!.cost < best[i]!.cost) best[i] = { cost: cost + best[j]!.cost, to: j };
      }
    }
    const out: T[][] = [];
    for (let i = 0; i < c.length; i = best[i]!.to) out.push(c.slice(i, best[i]!.to));
    return out;
  });
}
