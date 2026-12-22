// Direction: decides when each thing on screen happens (on the word that names it), how one shot
// becomes the next, and what is heard at that moment. Picture and sound read the same decisions,
// so a pencil is heard exactly while its line is drawn.
import { seedOf } from "../render/seed";
import { displayDate } from "../render/shots/dates";
import { COUNT, CUT, GROW, SWEEP, cuesOf, elementCount, lead, noteFrame, statementLines } from "../render/timing";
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
      // A quote the narrator only refers to is read by the viewer, at reading speed.
      if (known < n * 0.5) return Array.from({ length: n }, (_, i) => Math.round(6 + Math.min(4.5, (duration * 0.45) / n) * i));
      for (let i = 0; i < n; i++) if (f[i]! < 0) f[i] = i ? f[i - 1]! + 5 : Math.max(0, (f.find((x) => x >= 0) ?? 8) - 5);
      return f.map((x, i) => Math.max(0, Math.min(duration - 12, Math.max(x, i ? f[i - 1]! : 0))));
    }
    default:
      return [8];
  }
  // Things never mentioned are simply there early; what is named waits for its name.
  const lift = d.type === "number" || d.type === "share" ? -6 : 5;
  const latest = Math.max(12, duration - 42);
  const out = at.map((i, k) => (i >= 0 ? words[i]!.frame - lift : d.type === "insight" && k === n - 1 ? Infinity : 6 + k * 8));
  if (d.type === "insight") {
    const inputs = Math.max(...out.slice(0, -1).map((x) => Math.min(x, latest - 50)));
    out[n - 1] = Math.max(inputs + 34, Math.min(out[n - 1]!, inputs + 140));
  }
  // A walk along a line goes in order.
  if (d.type === "timeline" || (d.type === "map" && d.route)) for (let i = 1; i < n; i++) out[i] = Math.max(out[i]!, out[i - 1]! + 10);
  if (d.type === "number" || d.type === "share") return [clamp(out[0]!, Math.min(COUNT, duration * 0.4), latest)];
  const over = Math.max(...out) - latest;
  return out.map((x) => Math.round(clamp(over > 0 && x > latest - 20 ? x - over : x, 4, latest)));
}

const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), v)));

/** How each shot arrives: mostly plain cuts, with moves where the story turns. */
export function planEnter(shots: Pick<RenderShot, "id" | "data" | "durationInFrames">[], seed: string): Enter[] {
  let dir = 1;
  let sinceMove = 0;
  return shots.map((s, i) => {
    const prev = shots[i - 1];
    if (!prev) return CUT;
    const type = s.data.type;
    const r = (seedOf(`${seed}${s.id}enter`) % 1000) / 1000;
    const short = s.durationInFrames < 60 || prev.durationInFrames < 50;
    const pan = (d: [number, number]): Enter => ({ kind: "pan", dir: d, frames: 18 });
    let e: Enter = CUT;
    if (type === "chapter" || prev.data.type === "chapter") e = pan([1, 0]);
    else if (short || type === "statement") e = CUT; // its strips slide in by themselves
    else if (type === "document" && r < 0.5) e = { kind: "push", dir: [0, 0], frames: 14 };
    else if (type === "scene3d" && r < 0.6) e = { kind: "push", dir: [0, 0], frames: 14 };
    else if (sinceMove >= 2 || r < 0.42) {
      if (r < 0.22) e = { kind: "slide", dir: r < 0.11 ? [0, 1] : [dir, 0], frames: 16 };
      else {
        e = pan(r > 0.7 ? [0, 1] : [dir, 0]);
        if (r > 0.55) dir = -dir;
      }
    }
    sinceMove = e.kind === "cut" ? sinceMove + 1 : 0;
    return e;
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

/** Everything heard besides the voice and the music. */
export function planSfx(shots: RenderShot[], fps: number): SfxEvent[] {
  const out: SfxEvent[] = [];
  for (const s of shots) {
    const enter = s.enter ?? CUT;
    const cues = cuesOf(s);
    const d = s.data;
    const add = (frame: number, kind: SfxEvent["kind"], o: Partial<SfxEvent> = {}) => out.push({ atMs: Math.max(0, ((s.startFrame + frame) / fps) * 1000), kind, ...o });
    const pre = lead(enter);
    if (d.type === "chapter") {
      add(-pre - 14, "riser", { seconds: 0.8 });
      add(-pre, "whoosh", { pan: 0.2 });
      add(1, "page");
      add(12, "marker", { seconds: 0.5 });
      continue;
    }
    if (enter.kind === "pan") add(-pre - 1, "whoosh", { pan: enter.dir[0] * 0.35 });
    else if (enter.kind === "slide") add(-pre, "page", { pan: enter.dir[0] * 0.3, gainDb: -4 });
    else if (enter.kind === "push") add(-pre, "whoosh", { gainDb: -5 });
    else if (s.startFrame > 0 && !["photo", "footage", "statement", "scene3d", "map"].includes(d.type)) add(0, "paper", { gainDb: -2 });
    if (s.sourceTag && s.sourceNew !== false) add(14, "stamp", { pan: -0.4 });
    if (s.note && !["photo", "statement", "insight", "footage"].includes(d.type)) add(noteFrame(cues, s.durationInFrames), "pencil", { seconds: Math.min(1.1, s.note.length * 0.035), pan: 0.25 });
    switch (d.type) {
      case "number":
        add(Math.max(0, cues[0]! - COUNT), "ticks", { seconds: COUNT / fps });
        add(cues[0]!, "thump");
        break;
      case "share":
        add(Math.max(0, cues[0]! - 22), "ticks", { seconds: 1.2 });
        add(cues[0]! + 14, "thump", { gainDb: -4 });
        break;
      case "chart":
        if (d.kind === "line") add(cues[0]!, "pencil", { seconds: Math.max(40, Math.min(110, (s.durationInFrames - cues[0]!) * 0.6)) / fps });
        else {
          cues.forEach((c, i) => add(c, "pencil", { seconds: GROW / fps, pan: -0.3 + (0.6 * i) / Math.max(1, cues.length - 1) }));
          if (d.bars.some((b) => b.highlight)) add(Math.max(...cues) + GROW - 4, "marker", { seconds: 0.45 });
        }
        break;
      case "scene3d":
        d.bars.forEach((b, i) => add(cues[i]! + (b.highlight ? 6 : 2), b.highlight ? "thump" : "tap", { gainDb: b.highlight ? -5 : 0 }));
        break;
      case "document":
        add(cues[0]!, "marker", { seconds: SWEEP / fps + 0.2, gainDb: 2 });
        break;
      case "timeline":
      case "map":
        cues.forEach((c, i) => add(c + 5, "tap", { pan: -0.3 + (0.6 * i) / Math.max(1, cues.length - 1) }));
        break;
      case "flow":
        cues.forEach((c, i) => add(c - 5, "paper", { pan: -0.3 + (0.6 * i) / Math.max(1, cues.length - 1), gainDb: -1 }));
        for (const l of d.links) add(Math.max(cues[l.from] ?? 8, cues[l.to] ?? 8) + 7, "pencil", { seconds: 0.5 });
        break;
      case "insight":
        cues.slice(0, -1).forEach((c) => add(c - 2, "pencil", { seconds: 0.4 }));
        add(cues.at(-1)!, "thump", { gainDb: 2 });
        add(cues.at(-1)! + 8, "marker", { seconds: 0.6 });
        break;
      case "statement": {
        let k = 0;
        statementLines(d.text).forEach((row, r) => {
          add(cues[k]! - 7, "paper", { pan: r % 2 ? 0.3 : -0.3 });
          k += row.length;
        });
        break;
      }
      default:
        break;
    }
  }
  // Two sounds of one kind in the same instant are one sound.
  out.sort((a, b) => a.atMs - b.atMs);
  return out.filter((e, i) => !out.slice(Math.max(0, i - 4), i).some((p) => p.kind === e.kind && e.atMs - p.atMs < 90));
}
