// The music, composed in code: an original bed per video, so there is no licence to clear and nothing
// for Content ID to claim. It has no tune, no plucks and no beat, because anything that repeats under a
// narrator soon grates. A low, slowly moving chord and a little air: noticed mostly when it stops.
// Where it plays at all is decided in musicSpans(): the good documentary channels leave most of a film
// to the voice.
import { SR, design, filter, mixInto, reverb, rng, stereo, type Stereo } from "./dsp";

export interface Section {
  startSec: number;
  endSec: number;
  mood: "open" | "build" | "tense" | "resolve";
}

export function arc(bounds: number[], endSec: number): Section[] {
  const n = bounds.length;
  return bounds.map((startSec, i) => ({ startSec, endSec: bounds[i + 1] ?? endSec, mood: i === 0 ? "open" : i === n - 1 ? "resolve" : i / (n - 1) < 0.45 ? "build" : "tense" }));
}

/** Seconds a chord is held. */
const HOLD = 11;
const MINOR = [0, 2, 3, 5, 7, 8, 10];
// Chords as scale degrees of the minor key.
const CHORDS: Record<Section["mood"], number[]> = { open: [0, 5, 3, 0], build: [0, 3, 5, 6], tense: [0, 5, 0, 1], resolve: [5, 3, 2, 0] };

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const degree = (root: number, d: number) => root + MINOR[((d % 7) + 7) % 7]! + 12 * Math.floor(d / 7);

/** One held voice: three slightly detuned, rounded waves that swell and fade over seconds. */
function voice(out: Stereo, freq: number, at: number, len: number, gain: number, r: () => number): void {
  const fade = Math.min(4.5, len * 0.45);
  const total = Math.floor((len + fade) * SR);
  const s0 = Math.round(at * SR);
  for (const [detune, pan] of [[-0.0014, -0.6], [0.0011, 0.6], [0, 0]] as const) {
    const w = (2 * Math.PI * freq * (1 + detune)) / SR;
    const ph = r() * 6.28;
    const wander = 0.05 + r() * 0.05;
    const wp = r() * 6.28;
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < total; i++) {
      const k = s0 + i;
      if (k < 0) continue;
      if (k >= out[0].length) break;
      const t = i / SR;
      const e = Math.min(1, t / fade, (len + fade - t) / fade);
      const shape = Math.sin((Math.PI / 2) * Math.max(0, e)) ** 2;
      const bright = 0.5 + 0.5 * Math.sin(2 * Math.PI * wander * t + wp);
      const v = Math.sin(w * i + ph) + (0.16 + 0.12 * bright) * Math.sin(2 * w * i + ph) + 0.06 * bright * Math.sin(3 * w * i);
      out[0][k]! += v * shape * gl;
      out[1][k]! += v * shape * gr;
    }
  }
}

export function composeScore(sections: Section[], totalSec: number, seed: number): Stereo {
  const r = rng(seed);
  const n = Math.ceil(totalSec * SR);
  const dry = stereo(n);
  const root = 38 + Math.floor(r() * 6); // D to G, below the narrator
  for (const sec of sections) {
    const len = sec.endSec - sec.startSec;
    const holds = Math.max(1, Math.round(len / HOLD));
    const hold = len / holds;
    const chords = CHORDS[sec.mood];
    for (let i = 0; i < holds; i++) {
      const d = i === holds - 1 && sec.mood === "resolve" ? 0 : chords[i % chords.length]!;
      const at = sec.startSec + i * hold;
      voice(dry, hz(degree(root, d)), at, hold, 0.2, r);
      voice(dry, hz(degree(root, d + 4)), at, hold, 0.11, r);
      voice(dry, hz(degree(root + 12, d + 2)), at + 0.6, hold, 0.07, r);
      if (sec.mood !== "tense") voice(dry, hz(degree(root + 12, d + 8)), at + 1.4, hold, 0.035, r);
    }
  }
  // A little air, moving slowly, so the chord never sounds like a machine humming.
  const air = [new Float32Array(n), new Float32Array(n)] as const;
  for (const [c, a] of air.entries()) {
    const p = r() * 6.28;
    for (let i = 0; i < n; i++) a[i] = (r() * 2 - 1) * (0.5 + 0.5 * Math.sin((2 * Math.PI * i) / SR / 17 + p + c));
    filter(a, design("lowpass", 700), design("highpass", 180));
    for (let i = 0; i < n; i++) dry[c]![i]! += a[i]! * 0.05;
  }
  mixInto(dry, reverb(dry, { seconds: 3.4, damp: 0.65, preDelayMs: 30, size: 1.4 }), 0, 0.5);
  for (const c of dry) filter(c, design("highpass", 42), design("lowpass", 1100, 0.6));
  return dry;
}
