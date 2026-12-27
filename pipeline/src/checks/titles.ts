// Title checks (stage 11). 68% of channels in the 2026 demonetization tally used a repeated title
// template, so a candidate that echoes a recent title's skeleton is rejected in code.
import { findPhrases } from "./lint";
import { untracedNumbers } from "./numbers";

/** "Why Northgate's $3.3B Fee Machine Works" -> "why x's # x x works": the reusable template. */
export function titleSkeleton(title: string): string[] {
  const words = title.replace(/[“”"']/g, "'").split(/\s+/).filter(Boolean);
  return words.map((w, i) => {
    const bare = w.replace(/[^\p{L}\p{N}$%#'-]/gu, "");
    if (/\d/.test(bare)) return "#";
    if (i > 0 && /^\p{Lu}/u.test(bare) && !/^(I|A)$/.test(bare)) return "x";
    return bare.toLowerCase();
  });
}

function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

export function titleProblems(
  title: string,
  opts: {
    recentTitles: string[];
    alarmWords: string[];
    claims: { text: string; quote: string; value: number | null }[];
    extraNumbers: number[];
  },
): string[] {
  const problems: string[] = [];
  // Length made no difference in 13,000 videos up to about here; phones cut what comes after.
  if (title.length > 70) problems.push(`${title.length} characters; keep it to 70 so it isn't cut off`);
  if (title.length < 12) problems.push("too short to promise anything");
  for (const h of findPhrases(title, opts.alarmWords)) problems.push(`alarm word "${h.phrase}"`);
  const caps = title.split(/\s+/).filter((w) => w.length > 2 && /^[A-Z0-9$%]+$/.test(w.replace(/[^\w$%]/g, "")) && !/^\d/.test(w));
  if (caps.length > 1) problems.push(`shouting capitals (${caps.join(", ")})`);
  if ((title.match(/!/g) ?? []).length > 0) problems.push("exclamation mark");
  // One "..." at the end leaves something open, and went with more views; anywhere else it is only bait.
  if (/\?{2,}|!\?|(\.\.\.|…)(?=.)/.test(title)) problems.push("bait punctuation");
  const missing = untracedNumbers(title, opts.claims, opts.extraNumbers);
  if (missing.length) problems.push(`numbers not in the research: ${missing.join(", ")}`);

  const sk = titleSkeleton(title);
  for (const prev of opts.recentTitles) {
    const psk = titleSkeleton(prev);
    if (jaccard(sk, psk) >= 0.6) {
      problems.push(`repeats the template of a recent title ("${prev}")`);
      break;
    }
    if (sk.slice(0, 3).join(" ") === psk.slice(0, 3).join(" ") && sk.length >= 3) {
      problems.push(`opens the same way as "${prev}"`);
      break;
    }
  }
  return problems;
}

/** YouTube chapter timestamps: "0:00", "1:05", "1:02:03". */
export function chapterStamp(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** YouTube's chapter rules: first at 0:00, at least three, each at least 10 seconds long. */
export function validChapters(chapters: { startMs: number; title: string }[]): { at: string; title: string }[] {
  const sorted = [...chapters].sort((a, b) => a.startMs - b.startMs);
  if (!sorted.length) return [];
  sorted[0] = { ...sorted[0]!, startMs: 0 };
  const kept: typeof sorted = [];
  for (const c of sorted) if (!kept.length || c.startMs - kept.at(-1)!.startMs >= 10_000) kept.push(c);
  return kept.length >= 3 ? kept.map((c) => ({ at: chapterStamp(c.startMs), title: c.title })) : [];
}
