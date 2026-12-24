// Direction: decides when each thing on screen happens (on the word that names it), how one shot
// becomes the next, and what is heard at that moment. Picture and sound read the same decisions,
// so a pencil is heard exactly while its line is drawn.
import { seedOf } from "../render/seed";
import { displayDate } from "../render/shots/dates";
import { CUT, GROW, LAND, SWEEP, cuesOf, elementCount, lead, noteFrame } from "../render/timing";
import type { Enter, RenderShot, ShotData } from "../render/types";
import type { SfxEvent } from "./audio/mix";
import { findNumbers } from "./checks/numbers";
import type { Paragraph } from "./schemas";

export interface SpokenWord {
  text: string;
  /** Frames from the start of the shot. */
  frame: number;
}

const norm = (w: string) => w.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}%$]/gu, "");
const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "its", "their", "was", "were", "are", "has", "had", "per", "year", "fiscal", "total", "into", "than"]);

/** Where a number is spoken: the word it starts on, or -1. */
function numberAt(display: string, words: SpokenWord[], used: Set<number>): number {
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

/**
 * How each shot arrives: one picture melts into the next while both keep moving. Quick in the fast
 * opening, slower at a chapter. No whips, zooms or sliding paper: a move the viewer notices is a move
 * away from the story.
 */
export function planEnter(shots: Pick<RenderShot, "id" | "data" | "durationInFrames">[], _seed = ""): Enter[] {
  return shots.map((s, i) => {
    const prev = shots[i - 1];
    if (!prev) return CUT;
    const want = s.data.type === "chapter" || prev.data.type === "chapter" ? 22 : ["photo", "footage"].includes(s.data.type) && ["photo", "footage"].includes(prev.data.type) ? 10 : 15;
    // Never more than a quarter of the shorter shot, or it would be all transition.
    const frames = Math.min(want, Math.floor(Math.min(s.durationInFrames, prev.durationInFrames) / 4));
    return frames < 4 ? CUT : { kind: "fade", dir: [0, 0], frames };
  });
}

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

/** Stretches told by lamplight, in frames: the later middle chapters, never the first or the last. */
export function eveningSpans(chapterStarts: number[], end: number): [number, number][] {
  const n = chapterStarts.length;
  return chapterStarts.flatMap((from, i): [number, number][] => (n >= 3 && i > 0 && i < n - 1 && i / (n - 1) >= 0.45 ? [[from, chapterStarts[i + 1] ?? end]] : []));
}

/** Shots where nothing new has happened for a while, counted from their last change. */
export function heldTooLong(shots: RenderShot[], fps: number, limit = 4): { id: string; atMs: number; seconds: number }[] {
  return shots.flatMap((s) => {
    const d = s.data;
    if (["photo", "footage", "chapter", "map", "scene", "zoom", "doodle"].includes(d.type)) return []; // pictures are looked at, not read
    const cues = cuesOf(s);
    const busy = d.type === "chart" && d.kind === "line" ? 110 : d.type === "insight" || d.type === "change" ? 50 : d.type === "cutout" ? 34 : GROW;
    // Nothing on it yet: an empty chart waiting for its first bar is dead air too.
    if (["chart", "scene3d", "insight", "flow", "timeline"].includes(d.type) && Math.min(...cues) / fps > limit) return [{ id: s.id, atMs: (s.startFrame / fps) * 1000, seconds: Math.min(...cues) / fps }];
    const done = Math.max(Math.max(...cues) + busy, s.note ? noteFrame(cues, s.durationInFrames) + 26 : 0);
    const reading = d.type === "document" ? d.quote.split(/\s+/).length / 3 : 0;
    const seconds = (s.durationInFrames - done) / fps;
    return seconds > Math.max(limit, reading) ? [{ id: s.id, atMs: ((s.startFrame + done) / fps) * 1000, seconds }] : [];
  });
}

/** Everything heard besides the voice and the music: a page for a new chapter, a pen on a real document. */
export function planSfx(shots: RenderShot[], fps: number): SfxEvent[] {
  const out: SfxEvent[] = [];
  for (const s of shots) {
    const at = (frame: number) => Math.max(0, ((s.startFrame + frame) / fps) * 1000);
    if (s.data.type === "chapter") out.push({ atMs: at(-lead(s.enter)), kind: "page", gainDb: -6 });
    if (s.data.type === "document") out.push({ atMs: at(cuesOf(s)[0]!), kind: "marker", seconds: SWEEP / fps + 0.2, gainDb: -2 });
  }
  return out;
}
