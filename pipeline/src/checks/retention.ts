// Retention traced to script lines (stage 15). YouTube gives the share of viewers still watching at
// each 1% of the video; the word timings turn each point into the sentence playing at that moment.
import { sentences } from "./style";

export interface TimedSentence {
  text: string;
  paragraph: string;
  startMs: number;
  endMs: number;
}

/** Sentences of the narration with their start and end times, from the word timings. */
export function timedSentences(words: { text: string; startMs: number; endMs: number; paragraph: string }[]): TimedSentence[] {
  const out: TimedSentence[] = [];
  let i = 0;
  const byPara = new Map<string, typeof words>();
  for (const w of words) byPara.set(w.paragraph, [...(byPara.get(w.paragraph) ?? []), w]);
  for (const [pid, ws] of byPara) {
    const text = ws.map((w) => w.text).join(" ");
    i = 0;
    for (const s of sentences(text)) {
      const n = s.split(/\s+/).filter(Boolean).length;
      const slice = ws.slice(i, i + n);
      if (slice.length) out.push({ text: s, paragraph: pid, startMs: slice[0]!.startMs, endMs: slice.at(-1)!.endMs });
      i += n;
    }
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

export function sentenceAt(ss: TimedSentence[], ms: number): TimedSentence | undefined {
  return ss.find((s) => ms >= s.startMs && ms <= s.endMs) ?? [...ss].reverse().find((s) => s.startMs <= ms);
}

export interface RetentionReport {
  at30s: number | null;
  atEnd: number | null;
  drops: { atMs: number; lost: number; sentence: string; paragraph: string }[];
  holds: { atMs: number; gained: number; sentence: string; paragraph: string }[];
}

/**
 * The steepest falls after the opening (where viewers left) and the rises (rewatches), each tied
 * to its sentence. The opening is reported separately as the share still watching at 30 seconds.
 */
export function traceRetention(curve: { ratio: number; watch: number }[], durationMs: number, ss: TimedSentence[], top = 5): RetentionReport {
  const pts = [...curve].sort((a, b) => a.ratio - b.ratio);
  if (pts.length < 3) return { at30s: null, atEnd: null, drops: [], holds: [] };
  const at = (ms: number) => {
    const r = ms / durationMs;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i]!.ratio >= r) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        return a.watch + ((b.watch - a.watch) * (r - a.ratio)) / (b.ratio - a.ratio || 1);
      }
    }
    return pts.at(-1)!.watch;
  };
  const deltas = pts.slice(1).map((p, i) => ({ atMs: p.ratio * durationMs, d: p.watch - pts[i]!.watch }));
  const after = deltas.filter((x) => x.atMs > Math.min(30_000, durationMs * 0.1) && x.atMs < durationMs * 0.97);
  const tie = (atMs: number) => {
    const s = sentenceAt(ss, atMs);
    return { sentence: s?.text ?? "", paragraph: s?.paragraph ?? "" };
  };
  return {
    at30s: durationMs > 30_000 ? at(30_000) : null,
    atEnd: pts.at(-1)!.watch,
    drops: after
      .filter((x) => x.d < 0)
      .sort((a, b) => a.d - b.d)
      .slice(0, top)
      .map((x) => ({ atMs: x.atMs, lost: -x.d, ...tie(x.atMs) })),
    holds: after
      .filter((x) => x.d > 0)
      .sort((a, b) => b.d - a.d)
      .slice(0, 3)
      .map((x) => ({ atMs: x.atMs, gained: x.d, ...tie(x.atMs) })),
  };
}
