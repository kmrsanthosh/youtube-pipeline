// Code checks for writing that reads as machine-made. Phrase lists catch the obvious tells; the
// measurements catch the subtler ones (even rhythm, stiff grammar, the same tricks repeated).
import { findPhrases, wordCount } from "./lint";

export interface StyleIssue {
  paragraph: string | null;
  type: string;
  detail: string;
}

export function sentences(text: string): string[] {
  return text
    .replace(/([.!?])["”’]?\s+(?=[A-Z"“‘$0-9])/g, "$1\n")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

const NOT_X_BUT_Y = [
  // "It's not just a store. It's a club." / "It wasn't luck, it was timing."
  /\b(it'?s|it is|it was|this is|this was|that'?s|that was)\s+not\s+(just\s+|only\s+|merely\s+|about\s+)?[^.!?]{1,70}[.,;:—–-]\s*(it'?s|it is|it was|this is|that'?s)\b/i,
  /\b(isn'?t|wasn'?t|aren'?t|weren'?t)\s+(just\s+|only\s+|merely\s+|about\s+)?[^.!?]{1,70}[.,;:—–-]\s*(it'?s|it is|it was|they'?re|they were|this is)\b/i,
  /\bnot\s+(because|just|only)\s+[^.!?]{1,60},\s*but\s+/i,
];

const STIFF = /\b(do not|does not|did not|is not|are not|was not|were not|cannot|will not|would not|could not|should not|it is|that is|there is|they are|we are|i am|you are)\b/gi;
const CONTRACTED = /\b\w+'(t|s|re|ve|ll|d|m)\b/gi;

export function styleIssues(paragraphs: { id: string; text: string }[], tellPhrases: string[], checkNotXbutY = true): StyleIssue[] {
  const issues: StyleIssue[] = [];
  for (const p of paragraphs) {
    for (const h of findPhrases(p.text, tellPhrases)) {
      issues.push({ paragraph: p.id, type: "ai_tell", detail: `"${h.phrase}" in "…${h.excerpt}…"` });
    }
    if (checkNotXbutY) {
      for (const re of NOT_X_BUT_Y) {
        const m = re.exec(p.text);
        if (m) issues.push({ paragraph: p.id, type: "not_x_but_y", detail: `"${m[0].slice(0, 90)}" (the "it's not X, it's Y" pattern)` });
      }
    }
  }

  const all = paragraphs.map((p) => p.text).join(" ");
  const words = wordCount(all);
  if (words < 120) return issues; // too short to measure rhythm fairly

  // Rhythm: human narration swings between long and short sentences.
  const lens = paragraphs.flatMap((p) => sentences(p.text)).map(wordCount);
  const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
  const cv = sd / mean;
  if (cv < 0.42) issues.push({ paragraph: null, type: "even_rhythm", detail: `sentence lengths barely vary (variation ${cv.toFixed(2)}; aim above 0.45): mix long sentences with short ones and the odd fragment` });
  const short = lens.filter((n) => n <= 5).length;
  if (lens.length >= 12 && short / lens.length < 0.06) issues.push({ paragraph: null, type: "no_short_sentences", detail: "almost no short sentences; a few three- or four-word lines give the narration air" });

  const dashes = (all.match(/—| – /g) ?? []).length;
  if ((dashes / words) * 100 > 1.0) issues.push({ paragraph: null, type: "dash_heavy", detail: `${dashes} dashes in ${words} words; use full stops and commas instead of most of them` });

  const questions = lens.length ? paragraphs.flatMap((p) => sentences(p.text)).filter((s) => s.endsWith("?")).length / lens.length : 0;
  if (questions > 0.12) issues.push({ paragraph: null, type: "question_heavy", detail: `${Math.round(questions * 100)}% of sentences are questions; answer more, ask less` });

  const triples = (all.match(/\b[\w'-]+(?: [\w'-]+){0,3}, [\w'-]+(?: [\w'-]+){0,3},? and [\w'-]+/g) ?? []).length;
  if (triples > Math.max(2, words / 250)) issues.push({ paragraph: null, type: "rule_of_three", detail: `${triples} three-item lists; vary them (two items, four, or none)` });

  const stiff = (all.match(STIFF) ?? []).length;
  const contracted = (all.match(CONTRACTED) ?? []).length;
  if (stiff >= 6 && stiff > contracted * 1.5) issues.push({ paragraph: null, type: "stiff_grammar", detail: `${stiff} uncontracted forms ("did not", "it is") against ${contracted} contractions; people talk in contractions` });

  // The same opening word three paragraphs running.
  const openers = paragraphs.map((p) => p.text.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z']/g, "") ?? "");
  for (let i = 2; i < openers.length; i++) {
    if (openers[i] && openers[i] === openers[i - 1] && openers[i] === openers[i - 2]) {
      issues.push({ paragraph: paragraphs[i]!.id, type: "repeated_opener", detail: `three paragraphs in a row start with "${openers[i]}"` });
    }
  }
  return issues;
}

/** A short, readable report for prompts and the review page. */
export function styleReport(issues: StyleIssue[]): string {
  if (!issues.length) return "No machine-writing patterns found.";
  return issues.map((i) => `- ${i.paragraph ? `[${i.paragraph}] ` : ""}${i.type.replace(/_/g, " ")}: ${i.detail}`).join("\n");
}
