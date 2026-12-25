// Timing shared by the picture (Remotion) and the sound (the mix), so a pencil is heard exactly
// while a line is drawn. All values are frames at 30 fps.
import type { Enter, RenderShot, ShotData } from "./types";

export const CUT: Enter = { kind: "cut", dir: [0, 0], frames: 0 };
export const GROW = 22; // a bar rising, a value landing
export const SWEEP = 30; // the highlighter crossing the quote
export const LAND = 6; // a figure set down on the word that names it

/** How many things in a shot appear one by one. */
export function elementCount(d: ShotData): number {
  switch (d.type) {
    case "chart":
      return d.kind === "bar" ? d.bars.length : 1;
    case "scene3d":
      return d.bars.length;
    case "scene":
      return Math.max(1, d.items.length + (d.rest ? 1 : 0));
    case "timeline":
      return d.items.length;
    case "map":
      return d.places.length;
    case "flow":
      return d.nodes.length;
    case "insight":
      return d.inputs.length + 1; // the last one is the result
    case "cutout":
      return d.items.length;
    case "change":
      return d.since === null ? 2 : 4; // before, after, the years it stood still, and their number
    case "table":
      return d.rows.length;
    case "pricetag":
      return d.tags.length;
    case "zoom":
      return 3; // the country, the town, the site
    case "doodle":
      return d.figures.length + 1; // the last one is the line under it
    case "statement":
      return d.text.split(/\s+/).filter(Boolean).length;
    case "quote":
      return d.text.split(/\s+/).filter(Boolean).length + (d.emphasis ? 1 : 0); // its words, then the pen under the key ones
    default:
      return 1;
  }
}

/** Cues for a shot with no narration timing (previews, Shorts): one after another, early on. */
export function defaultCues(d: ShotData, duration: number): number[] {
  const n = elementCount(d);
  const step = d.type === "statement" || d.type === "quote" ? 4 : 9;
  const span = Math.max(1, Math.min(duration * 0.5, n * step));
  return Array.from({ length: n }, (_, i) => Math.round(8 + (i * span) / Math.max(1, n)));
}

export const cuesOf = (s: Pick<RenderShot, "cues" | "data" | "durationInFrames">): number[] => {
  const want = elementCount(s.data);
  return s.cues && s.cues.length === want ? s.cues : defaultCues(s.data, s.durationInFrames);
};

/** The margin note is written once the shot has made its point. */
export function noteFrame(cues: number[], duration: number): number {
  return Math.max(10, Math.min((cues.length ? Math.max(...cues) : 8) + 24, duration - 40));
}

/** The incoming half of a transition runs before the shot's own start, so the change is over by the word. A cut has no second half. */
export const lead = (e: Enter | undefined) => (e?.kind === "cut" ? e.frames : e?.kind === "flash" ? Math.min(2, e.frames) : Math.ceil((e?.frames ?? 0) * 0.6));

/**
 * How a spoken line is split over strips of paper. Breaks fall where the voice breathes: after a
 * sentence or a comma first, then wherever keeps the strips even. No strip is a single short word.
 */
export function statementLines(text: string): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const max = text.length > 70 ? 32 : 24;
  const whole = (from: number, end: number) => end - from < n && (from === 0 || /[.!?]["”']?$/.test(words[from - 1]!)) && /[.!?]["”']?$/.test(words[end - 1]!);
  const n = words.length;
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= n; end++) {
    let pick = { cost: Infinity, from: 0 };
    for (let from = end - 1; from >= 0; from--) {
      const line = words.slice(from, end);
      const len = line.join(" ").length;
      // A whole short sentence may run a little wide rather than leave one word behind.
      if (len > max * 1.25 && line.length > 1) break;
      if (len > max && line.length > 1 && !whole(from, end)) continue;
      let cost = 0.35 + ((max * 0.72 - len) / max) ** 2;
      if (line.slice(0, -1).some((x) => /[.!?]["”']?$/.test(x))) cost += 1.2; // a full stop buried inside a strip
      if (end < n && /[,;:]$/.test(words[end - 1]!)) cost -= 0.12;
      if (end < n && /^(a|an|the|of|to|in|on|and|or|its|their|is)$/i.test(words[end - 1]!)) cost += 0.25; // left hanging
      if (line.length === 1 && n > 2 && !whole(from, end)) cost += 0.8;
      if (best[from]!.cost + cost < pick.cost) pick = { cost: best[from]!.cost + cost, from };
    }
    best[end] = pick;
  }
  const out: string[][] = [];
  for (let end = n; end > 0; end = best[end]!.from) out.unshift(words.slice(best[end]!.from, end));
  return out;
}

/** Where the words to underline sit in the quote, or null. */
export function marked(words: string[], emphasis: string | null | undefined): [number, number] | null {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}$%.']/gu, "").replace(/\.$/, "");
  const e = (emphasis ?? "").split(/\s+/).map(plain).filter(Boolean);
  if (!e.length) return null;
  const at = words.findIndex((_, i) => e.every((w, k) => plain(words[i + k] ?? "") === w));
  return at < 0 ? null : [at, at + e.length];
}
