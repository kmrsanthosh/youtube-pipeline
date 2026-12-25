// Desk sounds, synthesized: paper sliding, a pencil, a highlighter, a rubber stamp, the soft low
// thump under a big number. Every hit is made fresh from its own seed, so no two are identical, the
// way real ones never are.
import { SR, design, filter, rng } from "./dsp";

export type SfxKind = "whoosh" | "paper" | "pencil" | "marker" | "stamp" | "tap" | "thump" | "ticks" | "page" | "riser";

const noise = (n: number, r: () => number) => {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
};
const len = (s: number) => Math.max(1, Math.floor(s * SR));
const bell = (t: number, peak: number) => (t < peak ? Math.sin((t / peak) * Math.PI * 0.5) ** 2 : Math.cos(((t - peak) / (1 - peak)) * Math.PI * 0.5) ** 2);

/** Noise through a band-pass whose centre moves: air, paper, felt. */
function sweep(seconds: number, from: number, mid: number, to: number, q: number, peak: number, r: () => number): Float32Array {
  const n = len(seconds);
  const x = noise(n, r);
  let lo = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = t < peak ? from + (mid - from) * (t / peak) : mid + (to - mid) * ((t - peak) / (1 - peak));
    const k = 2 * Math.sin((Math.PI * Math.min(f, 9000)) / SR);
    lo += k * band;
    const hi = x[i]! - lo - q * band;
    band += k * hi;
    x[i] = band * bell(t, peak);
  }
  return x;
}

function thud(freq: number, drop: number, decay: number, seconds: number): Float32Array {
  const x = new Float32Array(len(seconds));
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (freq + drop * Math.exp(-40 * t))) / SR;
    x[i] = Math.sin(ph) * Math.exp(-decay * t) * Math.min(1, i / 50);
  }
  return x;
}

function add(a: Float32Array, b: Float32Array, gain: number, at = 0): Float32Array {
  const from = Math.floor(at * SR);
  for (let i = 0; i < b.length && from + i < a.length; i++) a[from + i]! += b[i]! * gain;
  return a;
}

/** Graphite on paper: grainy noise in strokes, each with its own pressure. */
function scratch(seconds: number, strokes: number, lowHz: number, highHz: number, r: () => number): Float32Array {
  const n = len(seconds);
  const x = noise(n, r);
  // Paper tooth: slow random gating makes it grainy instead of hissy.
  let g = 0;
  for (let i = 0; i < n; i++) {
    if (i % 90 === 0) g = 0.35 + 0.65 * r();
    x[i]! *= g;
  }
  filter(x, design("highpass", lowHz), design("lowpass", highHz), design("peak", 2600, 1.2, 5));
  const edges = Array.from({ length: strokes }, () => 0.6 + 0.4 * r());
  for (let i = 0; i < n; i++) {
    const u = (i / n) * strokes;
    const k = Math.min(strokes - 1, Math.floor(u));
    x[i]! *= Math.pow(Math.sin((u - k) * Math.PI), 0.6) * edges[k]!;
  }
  return x;
}

/** Where in a whoosh the air moves fastest, as a share of its length: this is what lines up with the picture. */
export const WHOOSH_PEAK = 0.56;

/** The same sound a little higher or lower, as a hand never strikes twice alike. */
function repitch(x: Float32Array, semis: number): Float32Array {
  const k = 2 ** (semis / 12);
  const out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) {
    const p = i * k;
    const j = Math.min(x.length - 1, p | 0);
    out[i] = x[j]! + ((x[j + 1] ?? 0) - x[j]!) * (p - j);
  }
  return out;
}

/** One sound, peak-normalized to 1. `seconds` stretches the ones that follow a move or a drawn stroke. */
export function makeSfx(kind: SfxKind, seed: number, seconds = 0.6, semis = 0): Float32Array {
  const r = rng(seed);
  let x: Float32Array;
  switch (kind) {
    case "whoosh": // air going past a camera that is really moving: dark, and longer than you expect
      x = sweep(Math.max(0.5, seconds), 140, 720 + r() * 160, 190, 1.1, WHOOSH_PEAK, r);
      filter(x, design("lowpass", 1900), design("highpass", 70));
      break;
    case "paper": // a sheet slid onto the desk
      x = sweep(0.34 + r() * 0.12, 1100, 3000 + r() * 900, 1700, 0.9, 0.3, r);
      filter(x, design("lowpass", 6200));
      add(x, thud(120, 60, 34, 0.12), 0.35, 0.2);
      break;
    case "page": {
      x = new Float32Array(len(0.8));
      add(x, sweep(0.42, 900, 4600, 2600, 0.7, 0.6, r), 1);
      add(x, sweep(0.3, 2400, 5200, 1500, 0.8, 0.25, r), 0.7, 0.34);
      add(x, thud(95, 50, 26, 0.2), 0.8, 0.52);
      break;
    }
    case "pencil":
      x = scratch(Math.max(0.18, seconds), Math.max(1, Math.round(seconds * 4.5)), 1300, 7600, r);
      break;
    case "marker": // softer and lower than the pencil, one long stroke with a squeak of felt
      x = scratch(Math.max(0.3, seconds), Math.max(1, Math.round(seconds * 1.4)), 700, 3600, r);
      break;
    case "stamp":
      x = new Float32Array(len(0.35));
      add(x, thud(88, 90, 24, 0.3), 1);
      add(x, filter(noise(len(0.06), r).map((v, i) => v * Math.exp(-i / (0.009 * SR))), design("lowpass", 2600)), 0.9);
      break;
    case "tap": // a pin or a pen tip landing
      x = new Float32Array(len(0.12));
      add(x, thud(210 + r() * 60, 160, 60, 0.1), 0.8);
      add(x, filter(noise(len(0.03), r).map((v, i) => v * Math.exp(-i / (0.004 * SR))), design("highpass", 1500), design("lowpass", 6000)), 0.6);
      break;
    case "thump": // under a big number or a reveal: felt more than heard
      x = new Float32Array(len(1.5));
      add(x, thud(47, 58, 3.6, 1.5), 1);
      add(x, filter(noise(len(0.08), r).map((v, i) => v * Math.exp(-i / (0.012 * SR))), design("lowpass", 1200)), 0.35);
      break;
    case "ticks": { // a counter running up and slowing down
      x = new Float32Array(len(Math.max(0.3, seconds)));
      const count = 14;
      for (let k = 0; k < count; k++) {
        const u = k / count;
        const at = (1 - Math.cbrt(1 - u)) * seconds;
        add(x, filter(noise(len(0.012), r).map((v, i) => v * Math.exp(-i / (0.0016 * SR))), design("bandpass", 2300 + r() * 500, 2)), 0.5 + 0.5 * u, at);
      }
      break;
    }
    case "riser": // waiting: it only ever goes up, and stops without a tail so that the silence is heard
      x = sweep(Math.max(0.6, seconds), 150, 1100, 1300, 0.8, 0.96, r);
      for (let i = 0; i < x.length; i++) x[i]! *= (i / x.length) ** 1.4;
      filter(x, design("lowpass", 2400));
      break;
  }
  if (semis) x = repitch(x, semis);
  let pk = 1e-6;
  for (const v of x) pk = Math.max(pk, Math.abs(v));
  for (let i = 0; i < x.length; i++) x[i]! /= pk;
  // No clicks at the edges.
  const e = Math.min(96, x.length >> 1);
  for (let i = 0; i < e; i++) x[x.length - 1 - i]! *= i / e;
  return x;
}
