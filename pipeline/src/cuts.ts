// The cut: why one picture becomes the next, where exactly it does, and what carries the eye across.
//
// What the edits we studied agree on (research_notes/editing-craft-study.md):
//  - Inside a thought, cut hard, a few frames before the word that names the new picture. A dissolve
//    says time has passed, so it is kept for breaths; where a thought ends, and between chapters, a new sheet
//    of paper is torn across the frame.
//  - Compare both sides. The subject of the new picture starts where the eye already is, and the camera
//    keeps drifting the same way at the same speed. The drift turns round only at a breath.
//  - A list has a steady beat, and its last picture holds.
//  - When nothing new will appear, the camera closes in on what is being talked about.
// Everything here is decided once, on the narration's own timing, so picture and sound read the same plan.
import { cuesOf, GROW, CUT, lead, noteFrame } from "../render/timing";
import { seen, zoomFor } from "../render/framing";
import { flowLayout } from "../render/shots/layout";
import { onPaper } from "../render/palette";
import { rand } from "../render/seed";
import type { Enter, Framing, JoinReason, RenderShot, View } from "../render/types";

/** A narration word, in frames from the start of the film. */
export interface CutWord {
  start: number;
  end: number;
  paragraph: string;
  beat: number;
}

/** What the planner asked for at a shot's start, by shot id. */
export interface CutWish {
  arrives?: "auto" | "match" | "flash";
  /** The earlier shot whose picture this one goes back to. */
  returnsTo?: string | null;
  /** How much of the picture's height its subject takes (0..1), if known. */
  subject?: number | null;
}

interface Point {
  x: number;
  y: number;
}
type Cut = Pick<RenderShot, "id" | "data" | "startFrame" | "durationInFrames"> & Partial<RenderShot>;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const PICTURES = ["photo", "footage", "staged"];
const isPicture = (s: Cut) => PICTURES.includes(s.data.type);
/** A photograph that fills the frame: the kind that can be reframed. */
const isFull = (s: Cut) => s.data.type === "photo" && (s.data.treatment ?? "full") === "full" && (s.data.aspect ?? 16 / 9) >= 1.25;
export const backdropOf = (s: Cut) => ("backdrop" in s.data ? (s.data.backdrop ?? null) : null);
const pictureOf = (s: Cut) => (s.data.type === "photo" ? s.data.src : (backdropOf(s)?.src ?? null));

/** Paper is the brightest surface, with archive pictures between it and the night stage. */
function glare(s: Cut): number {
  if (s.comparison || onPaper(s.data)) return 2;
  const t = s.data.type;
  return t === "photo" || t === "footage" || t === "zoom" || t === "pricetag" ? 1 : 0;
}

/** Runs of at least three quick pictures inside one paragraph: a list, said and shown one by one. Index of each shot's run, or -1. */
export function listRuns(shots: Cut[], fps: number, breathAt: (i: number) => boolean = () => false): number[] {
  const out = shots.map(() => -1);
  let from = 0;
  let run = 0;
  const close = (to: number) => {
    // The last one may hold as long as it likes: that is how a list ends.
    if (to - from >= 3) {
      for (let k = from; k < to; k++) out[k] = run;
      run++;
    }
  };
  for (let i = 1; i <= shots.length; i++) {
    const before = shots[i - 1]!;
    if (i < shots.length && isPicture(shots[i]!) && isPicture(before) && !breathAt(i) && before.durationInFrames <= 2.4 * fps) continue;
    close(i);
    from = i;
  }
  return out;
}

/** Whether a paragraph, or a whole beat, starts with this shot. */
function breathOf(shot: Cut, words: CutWord[]): "beat" | "breath" | null {
  const k = words.findIndex((w) => w.start >= shot.startFrame - 3);
  const [now, before] = [words[k], words[k - 1]];
  if (!now || !before || now.start > shot.startFrame + 12 || now.paragraph === before.paragraph) return null;
  return now.beat !== before.beat ? "beat" : "breath";
}

/** Leave unprinted stock between two pages of text during a long dissolve. */
const onDesk = (s: Cut): boolean => glare(s) === 2;

/** How every shot arrives, and why. */
export function planJoins(shots: Cut[], words: CutWord[], fps: number, wishes: Record<string, CutWish> = {}, openingSec = 30): Enter[] {
  const breaths = shots.map((s) => breathOf(s, words));
  const runs = listRuns(shots, fps, (i) => breaths[i] !== null);
  let flashed = false;
  let beats = 0;
  return shots.map((s, i): Enter => {
    const prev = shots[i - 1];
    if (!prev) return { ...CUT, why: "open" };
    const room = Math.floor(Math.min(s.durationInFrames, prev.durationInFrames) / 4);
    const fade = (want: number, why: JoinReason): Enter => (Math.min(want, room) < 4 ? { ...CUT, why } : { kind: "fade", dir: [0, 0], frames: Math.min(want, room), why, ...(want > 6 && onDesk(s) && onDesk(prev) ? { bare: true } : {}) });
    // The picture leads the word: a touch inside a sentence, more when there is a silence to do it in.
    const k = words.findIndex((w) => w.start >= s.startFrame - 1);
    const quiet = k > 0 ? words[k]!.start - words[k - 1]!.end : 0;
    const early = Math.min(quiet >= 6 ? clamp(quiet - 2, 3, 6) : 2, room);
    const cut = (why: JoinReason): Enter => ({ kind: "cut", dir: [0, 0], frames: Math.max(0, early), why });
    const wish = wishes[s.id];

    if (s.data.type === "chapter" || prev.data.type === "chapter") {
      // The next chapter's coloured sheet is drawn over the last picture, and its first picture over that sheet.
      const n = Math.min(20, room);
      return n < 6 ? { ...CUT, why: "chapter" } : { kind: "tear", dir: s.data.type === "chapter" ? [1, 0] : [0, 1], frames: n, why: "chapter" };
    }
    if (pictureOf(s) && pictureOf(s) === pictureOf(prev)) return fade(10, "same"); // the lights go down behind the type
    if (wish?.arrives === "flash" && s.data.type === "photo" && !flashed && s.durationInFrames >= 1.5 * fps) {
      flashed = true;
      return { kind: "flash", dir: [0, 0], frames: 7, why: "flash" };
    }
    if (wish?.arrives === "match" && isFull(s) && (isFull(prev) || backdropOf(prev) || prev.data.type === "staged")) return cut("match");
    if (wish?.returnsTo) return fade(16, "return");
    if (runs[i]! >= 0 && runs[i] === runs[i - 1]) return cut("list");
    if (breaths[i] === "beat") {
      const n = Math.min(18, room);
      return n < 8 ? fade(18, "beat") : { kind: "tear", dir: [beats++ % 2 ? -1 : 1, 0], frames: n, why: "beat" };
    }
    // The opening is quick and sure of itself: it breathes only between beats.
    if (breaths[i] === "breath" && s.startFrame >= openingSec * fps) return fade(isPicture(s) && isPicture(prev) ? 10 : 13, "breath");
    // Straight from a dark picture to a sheet of cream paper, or back, is a blow to the eye.
    if (Math.abs(glare(s) - glare(prev)) >= 2) return fade(6, "soft");
    return cut("word");
  });
}

const MIDDLE: Point = { x: 0.5, y: 0.48 };

/** Where the eye rests in a shot as it starts or ends, as a share of the frame. */
export function eyeOf(s: Cut, when: "in" | "out"): Point {
  const d = s.data;
  const b = backdropOf(s);
  if (d.type === "chapter") return { x: 0.36, y: 0.5 };
  if ((d.type === "number" || d.type === "statement") && b) return { x: b.focus.x >= 0.5 ? 0.31 : 0.69, y: d.type === "number" ? 0.62 : 0.5 }; // on the type
  if (d.type === "photo") {
    if (!isFull(s)) return MIDDLE;
    const f = d.focus ?? { x: 0.5, y: 0.45 };
    const v = s.framing ? (when === "in" ? s.framing.from : s.framing.to) : { x: f.x, y: f.y, z: 1.05 };
    return seen(d.aspect ?? 16 / 9, f, v);
  }
  if (d.type === "quote") return { x: d.portrait ? 0.62 : 0.5, y: 0.5 };
  if (d.type === "chart" && d.kind === "bar") {
    const i = when === "in" ? 0 : Math.max(0, d.bars.findIndex((x) => x.highlight));
    return { x: (190 + 110 + ((i + 0.5) * 1320) / Math.max(1, d.bars.length)) / 1920, y: 0.55 };
  }
  if (d.type === "flow") {
    const boxes = flowLayout(d.nodes.length, d.links, Boolean(s.heading));
    const cues = cuesOf(s as RenderShot);
    const last = d.nodes.findIndex((n) => n.highlight);
    const i = when === "in" ? cues.indexOf(Math.min(...cues)) : last >= 0 ? last : cues.indexOf(Math.max(...cues));
    const at = boxes[i] ?? boxes[0]!;
    return { x: (at.x + at.w / 2) / 1920, y: (at.y + at.h / 2) / 1080 };
  }
  if (d.type === "share") return { x: when === "in" ? 0.32 : 0.66, y: 0.5 };
  if (d.type === "insight") return when === "in" ? { x: 0.42, y: 0.32 } : { x: d.parts ? 0.3 : 0.62, y: 0.68 };
  return MIDDLE;
}

/** How long after its last change a shot has nothing new to show, as a frame of the shot; null for pictures, which are looked at. */
export function settledAt(s: Pick<RenderShot, "data" | "cues" | "durationInFrames" | "note">): number | null {
  const d = s.data;
  if (["photo", "footage", "staged", "chapter", "map", "scene", "zoom", "doodle"].includes(d.type)) return null;
  const cues = cuesOf(s);
  const busy = d.type === "chart" && d.kind === "line" ? 110 : d.type === "insight" || d.type === "change" ? 50 : d.type === "cutout" ? 34 : GROW;
  return Math.max(Math.max(...cues) + busy, s.note ? noteFrame(cues, s.durationInFrames) + 26 : 0);
}

/** Shots drawn on the desk whose camera may close in at the end without pushing anything out of the frame. */
const CLOSES_IN = ["chart", "flow", "insight", "share", "table", "timeline", "number", "quote", "cutout", "change", "document"];

/** How far it may close in on shots that already fill the frame to its edges. */
const ROOM: Partial<Record<RenderShot["data"]["type"], number>> = { flow: 0.04, insight: 0.04, timeline: 0.02, table: 0.05, document: 0.06 };

const ZOOM_PER_SEC = 0.02; // the speed of every picture's slow push: the same whatever its length
const PAN_PER_SEC = 0.009; // of the frame's width

/**
 * How each shot moves, given how it arrives: which way the camera drifts, where a photograph sits, and
 * the late push on a shot that would otherwise stand still. Run after the last change to the shot list.
 */
export function planMoves(shots: RenderShot[], fps: number, wishes: Record<string, CutWish> = {}, seed = ""): RenderShot[] {
  let drift: 1 | -1 = rand(`${seed}drift`) > 0.5 ? 1 : -1;
  let since = 0;
  const out: RenderShot[] = [];
  for (const [i, s] of shots.entries()) {
    const why = s.enter?.why;
    const prev = out[i - 1];
    // Turn round only where the story breathes, and not at every breath: a picture needs company to feel like a direction.
    if (why === "chapter" || why === "beat" || (why === "breath" && since >= 3)) {
      if (since > 0) drift = drift === 1 ? -1 : 1;
      since = 0;
    }
    since++;
    const now: RenderShot = { ...s, drift };
    const framing = frameOf(now, prev, out, fps, wishes);
    if (framing) now.framing = framing;
    const settled = settledAt(now);
    if (settled !== null && CLOSES_IN.includes(now.data.type) && !backdropOf(now)) {
      const left = now.durationInFrames - settled;
      // The shot that worked itself out gets a moment to be read before the camera leans in.
      const at = settled + 18;
      if (left >= 3 * fps) {
        const eye = now.data.type === "document" ? MIDDLE : eyeOf(now, "out");
        const secs = (now.durationInFrames - at) / fps;
        now.hold = { at, over: Math.round(clamp(secs * fps + 12, 60, 14 * fps)), x: eye.x * 1920, y: eye.y * 1080, by: Number(clamp(secs * 0.011, 0.02, ROOM[now.data.type] ?? 0.09).toFixed(4)) };
      }
    }
    out.push(now);
  }
  return out;
}

function frameOf(s: RenderShot, prev: RenderShot | undefined, before: RenderShot[], fps: number, wishes: Record<string, CutWish>): Framing | null {
  const b = backdropOf(s);
  const full = isFull(s);
  if (!full && !b) return null;
  const d = s.data;
  const aspect = (d.type === "photo" ? d.aspect : b?.aspect) ?? 16 / 9;
  const focus = (d.type === "photo" ? d.focus : b?.focus) ?? { x: 0.5, y: 0.45 };
  const secs = (s.durationInFrames + lead(s.enter)) / fps;
  const grow = 1 + Math.min(0.2, ZOOM_PER_SEC * secs);
  const pan = -(s.drift ?? 1) * Math.min(0.06, PAN_PER_SEC * secs);
  const settle = (from: View, z: number): Framing => ({ from, to: { x: from.x + pan, y: from.y, z } });

  // The same photograph, now behind type: it carries on from exactly where it was.
  if (prev?.framing && pictureOf(prev) === pictureOf(s)) return settle(prev.framing.to, prev.framing.to.z * grow);
  // Back to a picture seen before: it opens as close as we left it and pulls out, to show what we now know is around it.
  const old = wishes[s.id]?.returnsTo ? before.find((x) => x.id === wishes[s.id]!.returnsTo)?.framing : undefined;
  if (old && full) {
    const from = { ...old.to, z: Math.max(old.to.z, 1.22) };
    return { from, to: { x: focus.x, y: focus.y, z: Math.max(1.02, from.z / (grow + 0.06)) } };
  }
  // Type goes beside the subject, so the subject keeps to its own side.
  if (b) {
    const at = { x: focus.x >= 0.5 ? 0.7 : 0.3, y: clamp(focus.y, 0.35, 0.65) };
    const z = clamp(zoomFor(aspect, focus, at), 1.04, 1.14);
    return settle({ ...at, z }, z * grow);
  }
  // Where the eye already is, when this is a cut; where the subject sits best, when it isn't.
  const joined = prev && s.enter && ["cut", "flash"].includes(s.enter.kind);
  const eye = joined ? eyeOf(prev, "out") : focus;
  const at = { x: clamp(eye.x, 0.34, 0.66), y: clamp(eye.y, 0.38, 0.6) };
  let z = clamp(zoomFor(aspect, focus, at), 1.04, 1.18);
  if (s.enter?.why === "match" && prev) {
    // Same place, same size: only the thing itself changes.
    const [a, c] = [prev.data.type === "staged" ? null : wishes[prev.id]?.subject, wishes[s.id]?.subject];
    const was = prev.framing?.to.z ?? 1.05;
    if (a && c) z = clamp((a * was) / c, Math.max(1.02, z), 1.5);
  }
  const rush = prev?.data.type === "zoom";
  return { ...settle({ ...at, z }, z * grow * (rush ? 1.05 : 1)), ...(rush ? { rush } : {}) };
}

export interface CutReport {
  joins: Partial<Record<JoinReason, number>>;
  /** Share of the joins that are hard cuts. */
  hard: number;
  /** Hard cuts where the eye has to cross more than a third of the frame. */
  jumps: { id: string; atMs: number; far: number }[];
  problems: string[];
}

/** Reads the finished cut back the way an editor would, and says what is wrong with it. */
export function cutReport(shots: RenderShot[], fps: number, openingSec = 30): CutReport {
  const joins: CutReport["joins"] = {};
  const jumps: CutReport["jumps"] = [];
  for (const [i, s] of shots.entries()) {
    const why = s.enter?.why;
    if (!i || !why) continue;
    joins[why] = (joins[why] ?? 0) + 1;
    if (s.enter!.kind !== "cut") continue;
    const [a, b] = [eyeOf(shots[i - 1]!, "out"), eyeOf(s, "in")];
    const far = Math.hypot(a.x - b.x, ((a.y - b.y) * 9) / 16);
    if (far > 0.34) jumps.push({ id: s.id, atMs: (s.startFrame / fps) * 1000, far });
  }
  const n = Math.max(1, shots.length - 1);
  const hard = shots.slice(1).filter((s) => s.enter?.kind === "cut").length / n;
  return { joins, hard, jumps, problems: paceProblems(shots.map((s) => ({ id: s.id, seconds: s.durationInFrames / fps, atSec: s.startFrame / fps, picture: isPicture(s) })), openingSec) };
}

export interface Paced {
  id: string;
  seconds: number;
  atSec: number;
  /** A photograph or film, which is what lists are made of. */
  picture: boolean;
}

/** Staying at one pace too long is the commonest fault in a cut; the next is a list that ends on the same beat as it began. */
export function paceProblems(shots: Paced[], openingSec = 30): string[] {
  const out: string[] = [];
  const later = shots.filter((s) => s.atSec >= openingSec);
  let from = 0;
  for (let i = 1; i <= later.length; i++) {
    const run = later.slice(from, i + 1);
    const secs = run.map((s) => s.seconds);
    const even = i < later.length && Math.max(...secs) <= Math.min(...secs) * 1.45;
    if (even) continue;
    const held = later.slice(from, i);
    if (held.length >= 7) out.push(`${held.length} shots in a row, ${held[0]!.id} to ${held.at(-1)!.id}, last about the same ${(held.reduce((n, s) => n + s.seconds, 0) / held.length).toFixed(0)}s: break the pace with two or three quick pictures on named things, or let one strong shot hold`);
    // The next stretch may begin inside this one.
    from = i < later.length ? Math.max(from + 1, i) : i;
  }
  for (let i = 0; i < shots.length; ) {
    let k = i;
    while (k < shots.length && shots[k]!.picture && shots[k]!.seconds <= 2.4) k++;
    // The picture after the quick ones belongs to the list if it is a picture too.
    const last = shots[k]?.picture ? undefined : shots[k - 1];
    if (k - i >= 3 && last && last.seconds < 1.3 * (shots.slice(i, k - 1).reduce((n, s) => n + s.seconds, 0) / (k - i - 1))) out.push(`the quick pictures ${shots[i]!.id} to ${last.id} end on the same beat as they began: let the last one hold about twice as long`);
    i = Math.max(k, i + 1);
  }
  return out;
}

