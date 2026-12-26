// Shot timing and the visual mix rules (stage 6), all in code. The script is tokenized on
// whitespace everywhere (planner anchors, voice timings, captions), so word indexes line up.
import type { Paragraph, Shot, ShotType } from "../schemas";
import { AI_TYPES, ANIMATED_TYPES, EVIDENCE_TYPES } from "../schemas";

export interface Token {
  text: string;
  start: number; // character offsets in the paragraph text
  end: number;
}

export function tokenize(text: string): Token[] {
  return [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
}

export interface ScriptWord {
  text: string;
  paragraph: string;
  /** Index across the whole script. */
  index: number;
}

export function scriptWords(paragraphs: Paragraph[]): ScriptWord[] {
  const out: ScriptWord[] = [];
  for (const p of paragraphs) for (const t of tokenize(p.text)) out.push({ text: t.text, paragraph: p.id, index: out.length });
  return out;
}

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}%$]/gu, "");

/** Global index of the first word of `anchor` inside paragraph `pid`, or -1. */
export function findAnchor(words: ScriptWord[], pid: string, anchor: string): number {
  const para = words.filter((w) => w.paragraph === pid);
  const target = anchor.split(/\s+/).map(norm).filter(Boolean);
  if (!para.length || !target.length) return -1;
  const hay = para.map((w) => norm(w.text));
  // Exact sequence first, then the first three words (models sometimes trim punctuation or words).
  for (const len of [target.length, Math.min(3, target.length)]) {
    const t = target.slice(0, len);
    for (let i = 0; i + t.length <= hay.length; i++) {
      if (t.every((x, j) => hay[i + j] === x)) return para[i]!.index;
    }
  }
  return -1;
}

/** Estimated start time of each word, before the voice exists. */
export function estimateWordStarts(words: ScriptWord[], wpm: number, paragraphGapMs: number): { starts: number[]; totalMs: number } {
  const per = 60000 / wpm;
  const starts: number[] = [];
  let t = 0;
  let prev: string | null = null;
  for (const w of words) {
    if (prev !== null && w.paragraph !== prev) t += paragraphGapMs;
    starts.push(t);
    t += per;
    prev = w.paragraph;
  }
  return { starts, totalMs: t };
}

export interface TimedShot {
  shot: Shot;
  startMs: number;
  endMs: number;
}

export function timeShots(shots: Shot[], wordStarts: number[], totalMs: number): TimedShot[] {
  const sorted = [...shots].sort((a, b) => a.startWord - b.startWord);
  return sorted.map((shot, i) => {
    // The first shot always starts at zero, so the picture never begins black.
    const startMs = i === 0 ? 0 : (wordStarts[shot.startWord] ?? totalMs);
    const next = sorted[i + 1];
    const endMs = next ? (wordStarts[next.startWord] ?? totalMs) : totalMs;
    return { shot, startMs, endMs };
  });
}

export interface MixRules {
  minEvidenceShare: number;
  /** See config: how much of the film must show something real, and how many drawn objects it may have. */
  minRealShare?: number;
  maxCutouts?: number;
  minAnimatedShare?: number;
  maxStillShare?: number;
  maxAiShare: number;
  maxSameTypeSeconds: number;
  shotSeconds: [number, number];
  opening?: { seconds: number; average: number; shortest: number };
}

export interface MixReport {
  evidenceShare: number;
  realShare: number;
  aiShare: number;
  problems: string[];
  warnings: string[];
}

/** Shots that show the world itself: a photograph, film, a source's own page, or type set over a photograph. */
export const isReal = (s: Pick<Shot, "type" | "photoQuery">) => ["photo", "footage", "document", "zoom"].includes(s.type) || (["number", "statement", "quote", "pricetag"].includes(s.type) && Boolean(s.photoQuery));

export function checkMix(timed: TimedShot[], rules: MixRules): MixReport {
  const total = timed.reduce((n, t) => n + (t.endMs - t.startMs), 0) || 1;
  const share = (types: ShotType[]) => timed.filter((t) => types.includes(t.shot.type)).reduce((n, t) => n + (t.endMs - t.startMs), 0) / total;
  const evidenceShare = share(EVIDENCE_TYPES);
  const realShare = timed.filter((t) => isReal(t.shot)).reduce((n, t) => n + (t.endMs - t.startMs), 0) / total;
  const aiShare = share(AI_TYPES);
  const problems: string[] = [];
  const warnings: string[] = [];
  if (evidenceShare < rules.minEvidenceShare) {
    problems.push(`evidence visuals fill ${(evidenceShare * 100).toFixed(0)}% of the video (minimum ${(rules.minEvidenceShare * 100).toFixed(0)}%)`);
  }
  if (realShare < (rules.minRealShare ?? 0)) {
    problems.push(`real pictures fill ${(realShare * 100).toFixed(0)}% of the video (minimum ${(rules.minRealShare! * 100).toFixed(0)}%): use photo, footage, document, or a number or statement set over a photograph (photoQuery)`);
  }
  const animated = share(ANIMATED_TYPES);
  if (animated < (rules.minAnimatedShare ?? 0)) problems.push(`animated visuals fill ${(animated * 100).toFixed(0)}% of the video (minimum ${(rules.minAnimatedShare! * 100).toFixed(0)}%): show how the money, the people or the numbers move with scene, chart, map, flow or timeline shots`);
  const still = share(["photo"]);
  if (still > (rules.maxStillShare ?? 1)) problems.push(`still photographs fill ${(still * 100).toFixed(0)}% of the video (maximum ${(rules.maxStillShare! * 100).toFixed(0)}%): use an animated scene or footage instead`);
  const drawn = timed.filter((t) => t.shot.type === "cutout").length;
  if (drawn > (rules.maxCutouts ?? Infinity)) problems.push(`${drawn} cutout shots (maximum ${rules.maxCutouts}): show the real thing in a photograph instead`);
  if (aiShare > rules.maxAiShare) problems.push(`AI-generated visuals fill ${(aiShare * 100).toFixed(0)}% (maximum ${(rules.maxAiShare * 100).toFixed(0)}%)`);

  let runStart = 0;
  for (let i = 0; i < timed.length; i++) {
    const t = timed[i]!;
    const prev = timed[i - 1];
    if (prev && prev.shot.type === t.shot.type && ["cutout", "photo", "footage", "scene", "staged"].includes(t.shot.type)) {
      // Two photographs or sets of objects in a row are two different pictures.
      if (t.shot.type !== "cutout") runStart = t.startMs;
    } else if (prev && prev.shot.type === t.shot.type) {
      problems.push(`${prev.shot.id} and ${t.shot.id} are both ${t.shot.type} shots in a row`);
    } else {
      runStart = t.startMs;
    }
    if (t.endMs - runStart > rules.maxSameTypeSeconds * 1000) {
      problems.push(`${t.shot.type} stays on screen for more than ${rules.maxSameTypeSeconds}s around ${t.shot.id}`);
    }
    const secs = (t.endMs - t.startMs) / 1000;
    const least = rules.opening && t.startMs < rules.opening.seconds * 1000 ? rules.opening.shortest : rules.shotSeconds[0] - 0.5;
    if (secs < least || secs > rules.shotSeconds[1] + 4) {
      warnings.push(`${t.shot.id} lasts about ${secs.toFixed(1)}s (target ${rules.shotSeconds[0]}–${rules.shotSeconds[1]}s)`);
    }
  }
  return { evidenceShare, realShare, aiShare, problems: [...new Set(problems)], warnings };
}
