// Music ducking: the bed sits low under speech and rises in the pauses, like a hand on a fader.
// Shared by the render (as Remotion's volume callback) and the tests.

export interface Ducking {
  /** Speech spans in frames, already merged across short gaps. */
  speech: [number, number][];
  fps: number;
  totalFrames: number;
  under: number; // volume while the narrator speaks
  open: number; // volume in pauses and before the first word
  rampSeconds: number;
  fadeOutSeconds: number;
}

/** Merges word timings into speech spans; gaps shorter than `minGapMs` don't count as pauses. */
export function speechSpans(words: { startMs: number; endMs: number }[], fps: number, minGapMs = 700): [number, number][] {
  const spans: [number, number][] = [];
  for (const w of words) {
    const last = spans.at(-1);
    if (last && w.startMs - last[1] < minGapMs) last[1] = Math.max(last[1], w.endMs);
    else spans.push([w.startMs, w.endMs]);
  }
  return spans.map(([a, b]) => [Math.round((a / 1000) * fps), Math.round((b / 1000) * fps)]);
}

export function musicVolumeAt(frame: number, d: Ducking): number {
  const ramp = Math.max(1, d.rampSeconds * d.fps);
  // Distance (in frames) to the nearest speech span; 0 inside one.
  let dist = Infinity;
  for (const [a, b] of d.speech) {
    if (frame >= a && frame <= b) {
      dist = 0;
      break;
    }
    dist = Math.min(dist, frame < a ? a - frame : frame - b);
  }
  const t = Math.min(1, dist / ramp);
  const eased = t * t * (3 - 2 * t);
  let v = d.under + (d.open - d.under) * eased;
  const fade = d.fadeOutSeconds * d.fps;
  if (frame > d.totalFrames - fade) v *= Math.max(0, (d.totalFrames - frame) / fade);
  return v;
}
