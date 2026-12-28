// Direction: decides when each thing on screen happens (on the word that names it), how one shot
// becomes the next, and what is heard at that moment. Picture and sound read the same decisions,
// so a pencil is heard exactly while its line is drawn.
import { displayDate } from "../render/shots/dates";
import { LAND, SWEEP, cuesOf, elementCount, lead } from "../render/timing";
import type { Tone } from "../render/room";
import type { RenderShot, ShotData } from "../render/types";
import type { SfxEvent } from "./audio/mix";
import { WHOOSH_PEAK } from "./audio/sfx";
import { findNumbers } from "./checks/numbers";
import { settledAt } from "./cuts";
import type { Paragraph } from "./schemas";

export interface SpokenWord {
  text: string;
  /** Frames from the start of the shot. */
  frame: number;
}

const norm = (w: string) => w.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}%$]/gu, "");
const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "its", "their", "was", "were", "are", "has", "had", "per", "year", "fiscal", "total", "into", "than"]);

/** Where a number is spoken: the word it starts on, or -1. */
export function numberAt(display: string, words: SpokenWord[], used: Set<number>): number {
  const want = findNumbers(display.replace("−", "-"))[0];
  if (!want) return -1;
  const starts: number[] = [];
  let text = "";
  for (const w of words) {
    starts.push(text.length);
    text += w.text + " ";
  }
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 0.006;
  const best = Math.max(...want.candidates.map(Math.abs));
  for (const f of findNumbers(text)) {
    let i = starts.findIndex((s, k) => f.at >= s && f.at < (starts[k + 1] ?? Infinity));
    if (i < 0) i = 0;
    if (used.has(i)) continue;
    // Rounding is forgiven for amounts, never for years: 2021 is not nearly 2024.
    if (want.isYear || f.isYear) {
      if (want.isYear && f.isYear && f.candidates[0] === want.candidates[0]) return i;
    } else if (near(Math.max(...f.candidates.map(Math.abs)), best)) return i;
  }
  return -1;
}

/** Where a label is spoken: its most telling word, by a shared stem. */
function labelAt(label: string, words: SpokenWord[], used: Set<number>): number {
  const tokens = label.split(/[\s\u2010-\u2015/-]+/).map(norm).filter((t) => t.length >= 3 && !STOP.has(t)).sort((a, b) => b.length - a.length);
  for (const t of tokens) {
    const stem = t.length > 5 ? t.slice(0, t.length - 2) : t;
    const i = words.findIndex((w, k) => !used.has(k) && (norm(w.text) === t || (stem.length >= 4 && norm(w.text).startsWith(stem))));
    if (i >= 0) return i;
  }
  return -1;
}

/** Follows a text through the narration word by word; -1 where it isn't spoken. */
function follow(text: string, words: SpokenWord[]): number[] {
  const toks = text.split(/\s+/).filter(Boolean).map(norm);
  const hay = words.map((w) => norm(w.text));
  let from = 0;
  let best = 0;
  // Start where the most of its first words line up.
  for (let s = 0; s < hay.length; s++) {
    let n = 0;
    for (let k = 0; k < Math.min(6, toks.length); k++) if (hay[s + k] === toks[k]) n++;
    if (n > best) {
      best = n;
      from = s;
    }
  }
  if (best < Math.min(2, toks.length)) return toks.map(() => -1);
  let at = from;
  return toks.map((t) => {
    for (let j = at; j < Math.min(hay.length, at + 4); j++) {
      if (hay[j] === t) {
        at = j + 1;
        return j;
      }
    }
    return -1;
  });
}

/** The frame each element of a shot appears, so that it lands as it is said. */
export function planCues(d: ShotData, words: SpokenWord[], duration: number): number[] {
  const n = elementCount(d);
  const used = new Set<number>();
  const claim = (i: number) => {
    if (i >= 0) used.add(i);
    return i;
  };
  const first = (...tries: (() => number)[]) => {
    for (const t of tries) {
      const i = t();
      if (i >= 0) return claim(i);
    }
    return -1;
  };
  let at: number[];
  switch (d.type) {
    case "chart":
      if (d.kind === "line") return [Math.min(12, Math.round(duration * 0.15))];
      at = d.bars.map((b) => first(() => numberAt(b.display, words, used), () => numberAt(b.label, words, used), () => labelAt(b.label, words, used)));
      break;
    case "scene3d":
      at = d.bars.map((b) => first(() => numberAt(b.display, words, used), () => labelAt(b.label, words, used)));
      break;
    case "scene":
      at = [...d.items, ...(d.rest ? [d.rest] : [])].map((x) => first(() => (x.display ? numberAt(x.display, words, used) : -1), () => labelAt(x.label, words, used)));
      if (!at.length) return [8];
      break;
    case "number":
    case "share":
      at = [numberAt(d.display, words, used)];
      break;
    case "insight":
      at = [...d.inputs.map((x) => first(() => numberAt(x.display, words, used), () => labelAt(x.label, words, used))), numberAt(d.result, words, used)];
      break;
    case "timeline":
      at = d.items.map((x) => first(() => numberAt(/\d{4}/.exec(x.date)?.[0] ?? "", words, used), () => numberAt(displayDate(x.date), words, used), () => labelAt(x.label, words, used)));
      break;
    case "map":
      at = d.places.map((p) => first(() => labelAt(p.name, words, used)));
      break;
    case "flow":
      at = d.nodes.map((x) => first(() => (x.display ? numberAt(x.display, words, used) : -1), () => labelAt(x.label, words, used)));
      break;
    case "table":
      at = d.rows.map((r) => first(() => labelAt(r.name, words, used), ...r.cells.slice().reverse().map((c) => () => numberAt(c.display, words, used))));
      break;
    case "pricetag":
      at = d.tags.map((t) => first(() => numberAt(t.display, words, used), () => labelAt(t.label, words, used)));
      break;
    case "zoom": {
      // Arrive at the town, then at the site, as each is named, but never in a rush: a fall from space in under
      // four seconds is a jolt. Leave time to look at both.
      const [town, site] = [labelAt(d.places[1]!, words, used), labelAt(d.places[2]!, words, used)];
      const there = clamp(site > town && site >= 0 ? words[site]!.frame : duration * 0.62, Math.min(120, duration * 0.52), duration - Math.min(66, duration * 0.35));
      return [4, clamp(town >= 0 ? words[town]!.frame : there * 0.5, Math.min(54, there * 0.42), there - Math.min(40, there * 0.4)), there];
    }
    case "doodle": {
      const drawn = d.figures.map((_, i) => 4 + i * 14);
      return [...drawn, clamp(duration * 0.45, drawn.at(-1)! + 20, Math.max(drawn.at(-1)! + 20, duration - 50))];
    }
    case "cutout":
      at = d.items.map((x) => first(() => (x.display ? numberAt(x.display, words, used) : -1), () => (x.label ? labelAt(x.label, words, used) : -1)));
      break;
    case "change": {
      const [a, b] = [first(() => numberAt(d.from, words, used)), first(() => numberAt(d.to, words, used))];
      const was = a >= 0 ? words[a]!.frame - 4 : 6;
      const now = clamp(Math.max(b >= 0 ? words[b]!.frame - 2 : was + 24, was + 14), 18, duration - 40);
      const out = [clamp(was, 2, now - 12), now];
      if (d.since !== null) {
        const s = numberAt(String(d.since), words, used);
        const back = clamp(Math.max(s >= 0 ? words[s]!.frame - 10 : 0, now + 22), now + 12, Math.max(now + 12, duration - 60));
        const count = words.findIndex((w) => w.frame >= back && /^(years?|decades?)\b/i.test(w.text));
        out.push(back, clamp(count >= 0 ? words[count]!.frame - 14 : back + 26, back + 26, Math.max(back + 26, duration - 40)));
      }
      return out;
    }
    case "document": {
      const num = findNumbers(d.quote)[0];
      at = [first(() => (num ? numberAt(num.raw, words, used) : -1), () => labelAt(d.quote, words, used))];
      // Give the page a moment to be recognised before the pen comes out.
      return [clamp(at[0]! >= 0 ? words[at[0]!]!.frame - 8 : duration * 0.3, 24, duration * 0.5)];
    }
    case "quote":
    case "statement": {
      const f = follow(d.text, words).map((i) => (i >= 0 ? words[i]!.frame : -1));
      const known = f.filter((x) => x >= 0).length;
      // Once the quote has been read, the pen goes under the words that matter.
      const underlined = (c: number[]) => (d.type === "quote" && d.emphasis ? [...c, clamp(c.at(-1)! + 24, 0, duration - 14)] : c);
      // A quote the narrator only refers to is read by the viewer, at reading speed.
      if (known < f.length * 0.5) return underlined(Array.from({ length: f.length }, (_, i) => Math.round(6 + Math.min(4.5, (duration * 0.45) / f.length) * i)));
      for (let i = 0; i < f.length; i++) if (f[i]! < 0) f[i] = i ? f[i - 1]! + 5 : Math.max(0, (f.find((x) => x >= 0) ?? 8) - 5);
      return underlined(f.map((x, i) => Math.max(0, Math.min(duration - 12, Math.max(x, i ? f[i - 1]! : 0)))));
    }
    default:
      return [8];
  }
  // Things never mentioned are simply there early; what is named waits for its name.
  const lift = d.type === "number" || d.type === "share" ? -6 : 5;
  const latest = Math.max(12, duration - 42);
  const out = at.map((i, k) => (i >= 0 ? words[i]!.frame - lift : d.type === "insight" && k === n - 1 ? Infinity : 6 + k * 8));
  if (d.type === "insight") {
    // The answer comes last, whatever order it is spoken in and however short the shot is.
    const inputs = Math.max(...out.slice(0, -1));
    const answer = clamp(Math.min(Math.max(out[n - 1]!, inputs + 34), inputs + 140), 4, latest);
    return [...out.slice(0, -1).map((x) => clamp(x, 4, Math.max(4, answer - 30))), answer];
  }
  // Coins need time to travel before the next pile moves.
  if (d.type === "scene" && ["split", "subtract", "model"].includes(d.kind)) {
    const gap = Math.min(d.kind === "split" ? 24 : 34, Math.floor((latest - 6) / n));
    for (let i = 0; i < n; i++) out[i] = clamp(Math.max(out[i]!, i ? out[i - 1]! + gap : 6), 4, latest - (n - 1 - i) * gap);
    return out;
  }
  // A walk along a line goes in order.
  if (d.type === "timeline" || (d.type === "map" && d.route)) for (let i = 1; i < n; i++) out[i] = Math.max(out[i]!, out[i - 1]! + 10);
  if (d.type === "number" || d.type === "share") return [clamp(out[0]!, Math.min(d.type === "share" ? 26 : LAND, duration * 0.4), latest)];
  // Never an empty sheet of paper: if nothing is named for a while, the first thing is already there.
  const soonest = out.indexOf(Math.min(...out));
  if (out[soonest]! > 45) out[soonest] = 12;
  const over = Math.max(...out) - latest;
  return out.map((x) => Math.round(clamp(over > 0 && x > latest - 20 ? x - over : x, 4, latest)));
}

const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), v)));

/** Chapters that get a card: not the cold open, and never two close together. */
export function chapterCards(chapters: { title: string; beatIndex: number }[], paragraphs: Paragraph[], minWords = 90): { paragraph: string; title: string; index: number }[] {
  const out: { paragraph: string; title: string; index: number }[] = [];
  let since = 0;
  const starts = new Map<string, { title: string; index: number }>();
  chapters.forEach((c, i) => {
    const p = paragraphs.find((x) => x.beat === c.beatIndex);
    if (p) starts.set(p.id, { title: c.title, index: i + 1 });
  });
  paragraphs.forEach((p, i) => {
    const c = starts.get(p.id);
    if (c && i > 0 && since >= minWords) {
      out.push({ paragraph: p.id, ...c });
      since = 0;
    }
    since += p.text.split(/\s+/).filter(Boolean).length;
  });
  return out;
}

/** The lights between the first and the last chapter, in the order they are used. The coldest and the hardest come late, where the story does. */
const MIDDLE_TONES: Tone[] = ["steel", "brass", "verdigris", "oxblood"];

/**
 * The film's colour script: one light for each chapter. It opens and closes in the channel's own ember, so
 * the end feels like coming back; every chapter between has a colour of its own, and never its neighbour's.
 */
export function chapterTones(n: number): Tone[] {
  const mid = Math.max(0, n - 2);
  // With few chapters, spread over the whole range rather than always stopping at the second colour.
  return Array.from({ length: n }, (_, i): Tone => (i === 0 || i === n - 1 ? "ember" : MIDDLE_TONES[mid < MIDDLE_TONES.length ? Math.round(((i - 1) * (MIDDLE_TONES.length - 1)) / Math.max(1, mid - 1)) : (i - 1) % MIDDLE_TONES.length]!));
}

/**
 * Shots where nothing new has happened for a while, counted from their last change. A camera that is
 * closing in buys time, but not forever.
 */
export function heldTooLong(shots: RenderShot[], fps: number, limit = 4): { id: string; atMs: number; seconds: number }[] {
  return shots.flatMap((s) => {
    const d = s.data;
    const done = settledAt(s);
    if (done === null) return []; // pictures are looked at, not read
    const cues = cuesOf(s);
    // Nothing on it yet: an empty chart waiting for its first bar is dead air too.
    if (["chart", "scene3d", "insight", "flow", "timeline"].includes(d.type) && Math.min(...cues) / fps > limit) return [{ id: s.id, atMs: (s.startFrame / fps) * 1000, seconds: Math.min(...cues) / fps }];
    const reading = d.type === "document" ? d.quote.split(/\s+/).length / 3 : 0;
    const seconds = (s.durationInFrames - done) / fps;
    const moving = s.hold || s.framing; // a camera closing in, or a photograph behind the type
    return seconds > Math.max(moving ? limit * 1.75 : limit, reading) ? [{ id: s.id, atMs: ((s.startFrame + done) / fps) * 1000, seconds }] : [];
  });
}

/** How far before the film's own answer everything falls silent, in seconds. */
export const HUSH = 0.55;

/**
 * Everything heard besides the voice and the music. Each sound has one job, and most cuts have none:
 * a page for a new chapter, a pen on a real document, air when the camera really falls through it, a soft
 * tap for each thing in a list, and, for the film's one answer, a rise that stops dead before it lands.
 */
export function planSfx(shots: RenderShot[], fps: number): SfxEvent[] {
  const out: (SfxEvent & { rank: number })[] = [];
  let beat: { at: number; step: number; n: number } | null = null;
  for (const [i, s] of shots.entries()) {
    const at = (frame: number) => Math.max(0, ((s.startFrame + frame) / fps) * 1000);
    const cues = cuesOf(s);
    const cut = at(-lead(s.enter));
    if (s.data.type === "chapter") out.push({ atMs: cut, kind: "page", gainDb: -6, rank: 3 });
    if (s.data.type === "document") out.push({ atMs: at(cues[0]!), kind: "marker", seconds: SWEEP / fps + 0.2, gainDb: -2, rank: 1 });
    if (s.data.type === "insight") {
      const answer = at(cues.at(-1)!);
      // Waiting, silence, landing. It starts no earlier than the last input, so it never talks over one.
      const rise = Math.min(2.4, (cues.at(-1)! - Math.max(...cues.slice(0, -1))) / fps - HUSH);
      if (rise >= 0.8) out.push({ atMs: answer - (HUSH + rise) * 1000, kind: "riser", seconds: rise, gainDb: -3, rank: 4 });
      out.push({ atMs: answer, kind: "thump", gainDb: -5, rank: 4 });
    }
    if (s.data.type === "zoom") {
      // Loudest where the fall is fastest: halfway from the town to the site.
      const peak = at((cues[1]! + cues[2]!) / 2);
      const seconds = Math.min(3.2, Math.max(1.6, (cues[2]! - cues[1]!) / fps));
      out.push({ atMs: peak - seconds * 1000 * WHOOSH_PEAK, kind: "whoosh", seconds, gainDb: -2, rank: 3 });
    }
    // A list keeps time. Its taps stay even when a cut is a frame or two off, because the ear counts.
    const next = shots[i + 1];
    const first = s.enter?.why !== "list" && next?.enter?.why === "list";
    if (first || s.enter?.why === "list") {
      const step: number = beat?.step ?? (next ? (next.startFrame - lead(next.enter)) / fps * 1000 - cut : 0);
      const even: number = beat && Math.abs(beat.at + step - cut) <= 80 ? beat.at + step : cut;
      const n: number = beat ? beat.n + 1 : 0;
      out.push({ atMs: even, kind: "tap", gainDb: -4, semis: [0, 1, -1][n % 3]!, pan: n % 2 ? 0.25 : -0.25, rank: 2 });
      beat = { at: even, step, n };
    } else beat = null;
  }
  // One thing at a time: a lesser sound gives way to whatever matters more beside it.
  const clash = (a: (typeof out)[number], b: (typeof out)[number]) => a !== b && b.rank > a.rank && Math.abs(a.atMs - b.atMs) < 1500;
  return out.filter((e) => !out.some((o) => clash(e, o))).sort((a, b) => a.atMs - b.atMs).map(({ rank: _rank, ...e }) => e);
}
