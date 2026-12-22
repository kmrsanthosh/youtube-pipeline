// The music bed, composed in code: an original score per video, so there is no licence to clear and
// nothing for Content ID to claim. It follows the story the way a composer would work to picture:
// each chapter is a section with its own energy, and the tempo is nudged so every section starts on
// a downbeat. The palette is small on purpose (felt piano, warm strings, soft bass, a muted pulse),
// to sit under a voice.
import { SR, design, filter, mixInto, reverb, rng, stereo, type Stereo } from "./dsp";

export interface Section {
  startSec: number;
  endSec: number;
  /** 0 = a few piano notes; 1 = the full bed with pulse, bass and light percussion. */
  energy: number;
  mood: "open" | "build" | "tense" | "resolve";
}

/** The energy arc of a documentary: a purposeful open, a settle, a climb, then an honest landing. */
export function arc(bounds: number[], endSec: number): Section[] {
  const n = bounds.length;
  return bounds.map((startSec, i) => {
    const end = bounds[i + 1] ?? endSec;
    const t = n <= 1 ? 0 : i / (n - 1);
    if (i === 0) return { startSec, endSec: end, energy: 0.55, mood: "open" };
    if (i === n - 1) return { startSec, endSec: end, energy: 0.4, mood: "resolve" };
    if (t < 0.45) return { startSec, endSec: end, energy: 0.35 + t * 0.4, mood: "build" };
    return { startSec, endSec: end, energy: 0.55 + t * 0.35, mood: "tense" };
  });
}

const TARGET_BAR = 2.75; // seconds: about 87 bpm in 4/4
const MINOR = [0, 2, 3, 5, 7, 8, 10];
// Chords as scale degrees of the minor key.
const PROGRESSIONS: Record<Section["mood"], number[][]> = {
  open: [[0, 5, 2, 6], [0, 3, 5, 6], [0, 5, 3, 4]],
  build: [[0, 6, 5, 6], [5, 6, 0, 2], [0, 2, 5, 3]],
  tense: [[0, 0, 5, 4], [0, 3, 0, 4], [3, 0, 5, 4]],
  resolve: [[5, 2, 6, 0], [2, 6, 5, 2], [5, 6, 2, 2]],
};

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const degree = (root: number, d: number) => root + MINOR[((d % 7) + 7) % 7]! + 12 * Math.floor(d / 7);

/** One cycle of a soft, slightly nasal string tone. */
const TABLE = (() => {
  const t = new Float32Array(2049);
  for (let i = 0; i <= 2048; i++) for (let h = 1; h <= 9; h++) t[i]! += Math.sin((2 * Math.PI * h * i) / 2048) / Math.pow(h, 1.75);
  return t;
})();

function pad(out: Stereo, freq: number, at: number, len: number, gain: number, r: () => number): void {
  const attack = Math.min(1.4, len * 0.4) * SR;
  const release = 1.6 * SR;
  const total = Math.floor(len * SR + release);
  for (const [detune, pan] of [[-0.0021, -0.7], [0.0017, 0.7], [0.0004, 0]] as const) {
    const inc = (freq * (1 + detune) * 2048) / SR;
    let ph = r() * 2048;
    const lfo = 0.13 + r() * 0.09;
    const lp0 = r() * 6;
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    let y = 0;
    const s0 = Math.round(at * SR);
    for (let i = 0; i < total; i++) {
      const k = s0 + i;
      if (k >= out[0].length) break;
      const e = i < attack ? i / attack : i > total - release ? (total - i) / release : 1;
      const j = ph | 0;
      const v = TABLE[j]! + (TABLE[j + 1]! - TABLE[j]!) * (ph - j);
      ph += inc;
      if (ph >= 2048) ph -= 2048;
      const cut = 0.05 + 0.03 * Math.sin(lp0 + (i / SR) * 2 * Math.PI * lfo);
      y += cut * (v - y);
      const a = y * e * e * (3 - 2 * e);
      if (k >= 0) {
        out[0][k]! += a * gl;
        out[1][k]! += a * gr;
      }
    }
  }
}

/** A felt-damped piano note: decaying, slightly inharmonic partials and the thump of the hammer. */
function piano(midi: number, soft: number, r: () => number): Float32Array {
  const f = hz(midi);
  const len = Math.min(4.5, 1.6 + 220 / f) * SR;
  const x = new Float32Array(Math.floor(len));
  const partials = Math.max(2, Math.min(9, Math.floor(5000 / f)));
  for (let h = 1; h <= partials; h++) {
    const fh = f * h * Math.sqrt(1 + 0.00035 * h * h);
    const a = Math.pow(h, -1.35 - soft * 0.9) * (h === 1 ? 1 : 0.9);
    const decay = (0.9 + h * 0.85) * (0.55 + f / 700);
    const w = (2 * Math.PI * fh) / SR;
    const ph = r() * Math.PI * 2;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i]! += a * Math.sin(w * i + ph) * (0.75 * Math.exp(-decay * t) + 0.25 * Math.exp(-decay * 0.35 * t));
    }
  }
  const hammer = new Float32Array(Math.floor(0.05 * SR));
  for (let i = 0; i < hammer.length; i++) hammer[i] = (r() * 2 - 1) * Math.exp(-i / (0.008 * SR));
  filter(hammer, design("lowpass", 900), design("highpass", 120));
  for (let i = 0; i < hammer.length; i++) x[i]! += hammer[i]! * 0.5;
  const atk = Math.floor(0.006 * SR);
  for (let i = 0; i < atk; i++) x[i]! *= i / atk;
  const rel = Math.floor(0.25 * SR);
  for (let i = 0; i < rel; i++) x[x.length - 1 - i]! *= i / rel;
  return x;
}

/** A short muted pluck for the pulse. */
function pluck(midi: number): Float32Array {
  const f = hz(midi);
  const x = new Float32Array(Math.floor(0.42 * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = Math.min(1, i / 90) * Math.exp(-11 * t) * (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-14 * t) + 0.12 * Math.sin(8 * Math.PI * f * t) * Math.exp(-30 * t));
  }
  return x;
}

function bass(midi: number, len: number): Float32Array {
  const f = hz(midi);
  const x = new Float32Array(Math.floor((len + 0.25) * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const e = Math.min(1, t / 0.05) * Math.min(1, (len + 0.25 - t) / 0.25) * (0.55 + 0.45 * Math.exp(-1.6 * t));
    const s = Math.sin(2 * Math.PI * f * t) + 0.32 * Math.sin(4 * Math.PI * f * t) + 0.1 * Math.sin(6 * Math.PI * f * t);
    x[i] = e * Math.tanh(s * 0.9);
  }
  return x;
}

function kick(): Float32Array {
  const x = new Float32Array(Math.floor(0.35 * SR));
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (46 + 62 * Math.exp(-32 * t))) / SR;
    x[i] = Math.sin(ph) * Math.exp(-11 * t) * Math.min(1, i / 60);
  }
  return x;
}

function shaker(r: () => number): Float32Array {
  const x = new Float32Array(Math.floor(0.09 * SR));
  for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * Math.min(1, i / 700) * Math.exp(-i / (0.02 * SR));
  return filter(x, design("highpass", 5200), design("lowpass", 9500));
}

/** Bars per section, stretched a little so each section starts exactly on a downbeat. */
export function barGrid(sections: Section[]): { bars: number; barSec: number }[] {
  return sections.map((s) => {
    const len = Math.max(0.5, s.endSec - s.startSec);
    const bars = Math.max(1, Math.round(len / TARGET_BAR));
    return { bars, barSec: len / bars };
  });
}

export function composeScore(sections: Section[], totalSec: number, seed: number): Stereo {
  const r = rng(seed);
  const n = Math.ceil(totalSec * SR);
  const dry = stereo(n);
  const wetSend = stereo(n);
  const root = 45 + [0, 2, 3, 5, 7, -2][Math.floor(r() * 6)]!; // the minor keys from G to E
  const cache = new Map<string, Float32Array>();
  const memo = (k: string, make: () => Float32Array) => {
    let v = cache.get(k);
    if (!v) cache.set(k, (v = make()));
    return v;
  };
  const both = (src: Float32Array, at: number, gain: number, pan: number, send: number) => {
    const s = Math.round(at * SR);
    mixInto(dry, src, s, gain, pan);
    if (send > 0) mixInto(wetSend, src, s, gain * send, pan * 0.6);
  };
  const padBus = stereo(n);
  const grid = barGrid(sections);
  // A two-bar piano motif, reused and varied: a tune a viewer half-remembers by the end.
  const motif = Array.from({ length: 5 }, () => [0, 2, 4, 7, 9][Math.floor(r() * 5)]!);
  const spots = [0, 1.5, 3, 4, 6.5];

  sections.forEach((sec, si) => {
    const { bars, barSec } = grid[si]!;
    const beat = barSec / 4;
    const progs = PROGRESSIONS[sec.mood];
    const prog = progs[Math.floor(r() * progs.length)]!;
    const e = sec.energy;
    const holdBars = bars >= 8 && e < 0.6 ? 2 : 1;
    for (let b = 0; b < bars; b++) {
      const t0 = sec.startSec + b * barSec;
      const d = prog[Math.floor(b / holdBars) % prog.length]!;
      // Sections build: later bars carry more, and the last bar thins out before the turn.
      const last = b === bars - 1 && si < sections.length - 1;
      const grow = Math.min(1, 0.55 + 0.45 * (b / Math.max(1, Math.min(8, bars - 1))));
      const level = e * grow;

      if (b % holdBars === 0) {
        const len = barSec * Math.min(holdBars, bars - b);
        // An open voicing with the ninth: warm, unresolved, never sugary.
        for (const [k, g] of [[d, 1], [d + 4, 0.8], [d + 7, 0.6], [d + 9, 0.45 + 0.2 * r()], [d + 8, 0.2]] as const) {
          pad(padBus, hz(degree(root + 12, k)), t0, len, g * (0.09 + 0.05 * level), r);
        }
      }

      // Piano: the motif over two bars; sparser when the section is quiet, silent on some repeats.
      const phrase = Math.floor(b / 2);
      if (!(phrase % 4 === 3 && sec.mood !== "resolve")) {
        spots.forEach((spot, k) => {
          const bar = spot >= 4 ? 1 : 0;
          if (bar !== b % 2 || (k % 2 === 1 && r() > 0.35 + e)) return;
          const m = degree(root + 24, d + motif[(k + (phrase % 2 ? 1 : 0)) % motif.length]!);
          const soft = r() < 0.5 ? 1 : 0.7;
          both(memo(`p${m}|${soft}`, () => piano(m, soft, r)), t0 + (spot % 4) * beat + (r() - 0.5) * 0.018, 0.13 * (0.75 + r() * 0.4), (m - root - 30) / 40, 0.55);
        });
      }

      if (level > 0.28) {
        const m = degree(root, d) - (degree(root, d) > 45 ? 12 : 0);
        both(memo(`b${m}|${barSec.toFixed(3)}`, () => bass(m, barSec * 0.92)), t0, 0.15 * (0.6 + level * 0.5), 0, 0);
      }

      // The pulse: muted eighths that keep a story moving without asking for attention.
      if (level > 0.36 && !last) {
        const tones = [0, 4, 7, 4, 9, 4, 7, 4];
        for (let k = 0; k < 8; k++) {
          if (k % 2 === 1 && level < 0.5) continue;
          const m = degree(root + 12, d + tones[k]!);
          const accent = k % 4 === 0 ? 1 : 0.62;
          both(memo(`k${m}`, () => pluck(m)), t0 + (k * beat) / 2 + (r() - 0.5) * 0.008, 0.055 * accent * (0.5 + level), k % 2 ? 0.35 : -0.3, 0.35);
        }
      }
      if (level > 0.56 && !last) {
        for (const k of [0, 2]) both(memo("kick", kick), t0 + k * beat, 0.16 * level, 0, 0.05);
        for (let k = 1; k < 8; k += 2) both(memo(`sh${k}`, () => shaker(r)), t0 + (k * beat) / 2, 0.05 * level * (k % 4 === 3 ? 1 : 0.6), 0.25, 0.2);
      }
    }
  });

  mixInto(wetSend, padBus, 0, 0.5);
  mixInto(dry, padBus, 0, 1);
  const wet = reverb(wetSend, { seconds: 2.6, damp: 0.5, preDelayMs: 26, size: 1.25 });
  mixInto(dry, wet, 0, 0.9);
  for (const c of dry) filter(c, design("highpass", 38), design("peak", 260, 0.9, -2), design("lowpass", 9500, 0.6));
  // In from nothing over the first moment, out over the last seconds.
  const fin = Math.min(n, Math.floor(0.4 * SR));
  const fout = Math.min(n, Math.floor(3.2 * SR));
  for (const c of dry) {
    for (let i = 0; i < fin; i++) c[i]! *= i / fin;
    for (let i = 0; i < fout; i++) c[n - 1 - i]! *= Math.pow(i / fout, 1.4);
  }
  return dry;
}
