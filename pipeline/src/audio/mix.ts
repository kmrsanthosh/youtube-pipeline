// The mix: voice first, music under it, desk sounds between the words. Levels are set from measured
// loudness rather than guessed, and the result is mastered to the target with a true-peak limiter.
import { SR, compress, db, deEss, design, filter, limit, lufs, mixInto, reverb, rng, stereo, truePeak, type Stereo } from "./dsp";
import { makeSfx, type SfxKind } from "./sfx";

export interface SfxEvent {
  atMs: number;
  kind: SfxKind;
  /** Relative to the kind's normal level, in dB. */
  gainDb?: number;
  seconds?: number;
  pan?: number;
  /** Semitones up or down, so repeats don't sound copied. */
  semis?: number;
}

/** How much room each sound gets: things that land ring out, small strokes stay dry and close. */
const TAIL: Record<SfxKind, number> = { whoosh: 0.12, paper: 0.08, page: 0.2, pencil: 0.04, marker: 0.05, stamp: 0.2, tap: 0.1, thump: 0.34, ticks: 0.04, riser: 0 };

/** How loud each sound's peak sits. Anything under the narrator should be noticed only if removed. */
const SFX_DB: Record<SfxKind, number> = { whoosh: -25, paper: -25, page: -20, pencil: -33, marker: -30, stamp: -23, tap: -26, thump: -15, ticks: -32, riser: -29 };

/** The narrator's channel strip: rumble out, mud down, presence up, "s" tamed, levels evened. */
export function voiceChain(mono: Float32Array): Float32Array {
  const x = mono.slice();
  filter(x, design("highpass", 72), design("highpass", 72), design("peak", 280, 1, -2), design("peak", 3600, 0.8, 1.8), design("highshelf", 9500, 0.7, 1.5));
  // Work at a known level, so thresholds mean the same for every voice.
  const g = db(-20 - lufs([x]));
  for (let i = 0; i < x.length; i++) x[i]! *= g;
  deEss(x, -33);
  compress([x], { thresholdDb: -20, ratio: 2.6, attackMs: 8, releaseMs: 120, kneeDb: 8 });
  return x;
}

/** Scales to a loudness target and holds the true peak. Two passes, because limiting costs loudness. */
export function master(ch: Float32Array[], targetLufs: number, ceilingDb = -1.5): { lufs: number; truePeak: number } {
  for (let pass = 0; pass < 3; pass++) {
    const off = targetLufs - lufs(ch);
    if (pass > 0 && Math.abs(off) < 0.15) break;
    const g = db(off);
    for (const c of ch) for (let i = 0; i < c.length; i++) c[i]! *= g;
    limit(ch, ceilingDb - 0.3);
  }
  // The limiter sees samples; a sharp click can still rise between them. The ceiling is a promise.
  let tp = truePeak(ch);
  if (tp > ceilingDb) {
    const g = db(ceilingDb - tp - 0.02);
    for (const c of ch) for (let i = 0; i < c.length; i++) c[i]! *= g;
    tp = truePeak(ch);
  }
  return { lufs: lufs(ch), truePeak: tp };
}

/**
 * How far the music is turned down at each moment (0 = open, 1 = fully under the voice). It moves
 * ahead of the words, as a hand on a fader does, and only opens in pauses long enough to notice.
 */
export function duckCurve(speech: [number, number][], totalSec: number, stepSec = 0.01): Float32Array {
  const n = Math.ceil(totalSec / stepSec) + 1;
  const want = new Float32Array(n);
  for (const [a, b] of speech) for (let i = Math.max(0, Math.floor(a / stepSec - 25)); i <= Math.min(n - 1, b / stepSec + 12); i++) want[i] = 1;
  const out = new Float32Array(n);
  let v = speech.length && speech[0]![0] < 0.5 ? 1 : 0;
  for (let i = 0; i < n; i++) {
    v += (want[i]! - v) * (want[i]! > v ? 0.085 : 0.028); // down in about 0.3 s, back up in about a second
    out[i] = v;
  }
  return out;
}

/** 1 where the music plays, 0 where it rests: it comes in over two seconds and leaves over four. */
export function presence(spans: [number, number][], length: number, stepSec: number, inSec = 2, outSec = 4): Float32Array {
  const out = new Float32Array(length);
  const s = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  for (const [a, b] of spans) for (let i = Math.max(0, Math.floor(a / stepSec)); i < Math.min(length, b / stepSec); i++) out[i] = Math.max(out[i]!, Math.min(a <= 0 ? 1 : s((i * stepSec - a) / inSec), s((b - i * stepSec) / outSec)));
  return out;
}

export interface MixInput {
  voice: Float32Array; // mono, 48 kHz
  music: Stereo | null;
  /** Speech spans in seconds; short gaps already merged. */
  speech: [number, number][];
  sfx: SfxEvent[];
  totalSec: number;
  targetLufs: number;
  /** Music loudness under the voice and in the open, relative to the voice, in LU. */
  musicUnderLu: number;
  musicOpenLu: number;
  sfxGainDb: number;
  seed: number;
  /** Where the music plays, in seconds; everywhere when missing. */
  spans?: [number, number][];
  /** Moments (seconds) where the music drops out just before a reveal, and how long it stays away after it. */
  drops?: { at: number; stay: number }[];
}

/**
 * The music around a reveal (1 = untouched): gone in a quarter of a second just before it, away while the
 * answer is read, then back slowly, as something new. Silence is what makes people listen to what comes next.
 */
export function hush(curve: Float32Array, drops: { at: number; stay: number }[], stepSec: number): Float32Array {
  const [before, out, back] = [0.8, 0.25, 2.2];
  for (const d of drops) {
    const from = d.at - before;
    const until = d.at + d.stay;
    for (let i = Math.max(0, Math.floor(from / stepSec)); i < Math.min(curve.length, (until + back) / stepSec); i++) {
      const t = i * stepSec;
      const g = t < until ? Math.max(0, 1 - (t - from) / out) : ((t - until) / back) ** 1.5;
      curve[i] = Math.min(curve[i]!, Math.max(0, g));
    }
  }
  return curve;
}

/** `effects` and `score` are what went into the mix, alone: the quickest way to hear whether they work is without the voice. */
export function mixdown(m: MixInput): { audio: Stereo; effects: Stereo; score: Stereo | null; report: { lufs: number; truePeak: number; voiceLufs: number; sfx: number } } {
  const n = Math.ceil(m.totalSec * SR);
  const out = stereo(n);

  // Voice, centred, at -16 LUFS for the working mix, with a trace of room so it shares the desk.
  const v = voiceChain(m.voice);
  const vg = db(-16 - lufs([v, v]));
  for (let i = 0; i < v.length; i++) v[i]! *= vg;
  mixInto(out, v, 0, 1);
  const room = reverb([v, v], { seconds: 0.35, damp: 0.6, preDelayMs: 7, size: 0.32 });
  mixInto(out, room, 0, 0.055);

  const score = m.music ? stereo(n) : null;
  if (m.music && score) {
    const mus = m.music;
    // Leave the voice's range free.
    for (const c of mus) filter(c, design("peak", 2500, 0.6, -3));
    const base = lufs(mus);
    const under = db(-16 + m.musicUnderLu - base);
    const open = db(-16 + m.musicOpenLu - base);
    const step = 0.01;
    const duck = duckCurve(m.speech, m.totalSec, step);
    const drop = m.spans ? presence(m.spans, duck.length, step) : new Float32Array(duck.length).fill(1);
    hush(drop, m.drops ?? [], step);
    for (let i = 0; i < Math.min(n, mus[0].length); i++) {
      const p = i / SR / step;
      const j = Math.min(duck.length - 2, p | 0);
      const f = p - j;
      const d = duck[j]! + (duck[j + 1]! - duck[j]!) * f;
      const g = Math.exp(Math.log(open) + (Math.log(under) - Math.log(open)) * d) * (drop[j]! + (drop[j + 1]! - drop[j]!) * f);
      score[0][i] = mus[0][i]! * g;
      score[1][i] = mus[1][i]! * g;
    }
  }

  if (score) mixInto(out, score, 0, 1);

  const fx = stereo(n);
  const send = stereo(n);
  m.sfx.forEach((e, i) => {
    const x = makeSfx(e.kind, m.seed + i * 7919, e.seconds, e.semis);
    const at = Math.round((e.atMs / 1000) * SR);
    const g = db(SFX_DB[e.kind] + (e.gainDb ?? 0) + m.sfxGainDb);
    mixInto(fx, x, at, g, e.pan ?? 0);
    if (TAIL[e.kind]) mixInto(send, x, at, g * TAIL[e.kind], e.pan ?? 0);
  });
  if (m.sfx.length) mixInto(fx, reverb(send, { seconds: 0.7, damp: 0.6, preDelayMs: 8, size: 0.5 }), 0, 1);
  mixInto(out, fx, 0, 1);

  // Room tone, so pauses are quiet rather than digitally dead.
  const r = rng(m.seed ^ 0x5bd1);
  let lp0 = 0;
  let lp1 = 0;
  for (let i = 0; i < n; i++) {
    lp0 += 0.03 * (r() * 2 - 1 - lp0);
    lp1 += 0.03 * (r() * 2 - 1 - lp1);
    out[0][i]! += lp0 * 0.0045;
    out[1][i]! += lp1 * 0.0045;
  }

  // Gentle glue, then the master.
  compress(out, { thresholdDb: -14, ratio: 1.6, attackMs: 25, releaseMs: 220, kneeDb: 8 });
  const edge = Math.floor(0.02 * SR);
  for (const c of out) for (let i = 0; i < edge; i++) { c[i]! *= i / edge; c[n - 1 - i]! *= i / edge; }
  const done = master(out, m.targetLufs);
  return { audio: out, effects: fx, score, report: { ...done, voiceLufs: -16, sfx: m.sfx.length } };
}
