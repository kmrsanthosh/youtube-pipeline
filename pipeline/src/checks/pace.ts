// What a viewer has to carry by ear, counted: figures, dates, caveats and turns per hundred words, against
// 126 films of 21 documentary channels (research_notes/"YouTube discovery"/script_study_2026-12.md). Between a
// channel's hits and flops these counts hardly differ, so they are limits to stay inside, not dials to turn up.
import { wordCount } from "./lint";
import { sentences, type StyleIssue } from "./style";

const COUNTS = {
  figures: /[$£€]?\d[\d,.]*|\b(?:million|billion|trillion|percent)\b/gi,
  years: /\b(?:1[89]|20)\d\d\b/g,
  caveats: /\b(?:according to|reportedly|allegedly|may|might|perhaps|possibly|probably|suggests?|appears?|seems?|likely|estimated?|as far as|roughly|approximately)\b|\b(?:says|said) (?:the|its|it|that)\b/gi,
  turns: /\b(?:but|however|yet|instead|except|unfortunately|although|though)\b/gi,
} as const;
export type Pace = Record<keyof typeof COUNTS, number>;

export function pace(text: string): Pace {
  const n = Math.max(1, wordCount(text));
  return Object.fromEntries(Object.entries(COUNTS).map(([k, re]) => [k, (100 * (text.match(re) ?? []).length) / n])) as Pace;
}

/** Above these a script asks more of the ear than nine films in ten. */
const MOST = { figures: 2.9, years: 0.85, caveats: 0.8 };
const FEWEST_TURNS = 0.56;
/** About the first 45 seconds. */
const OPENING_WORDS = 120;

export function paceIssues(paragraphs: { id: string; text: string }[]): StyleIssue[] {
  const all = paragraphs.map((p) => p.text).join(" ");
  if (wordCount(all) < 400) return []; // too short to mean anything
  const p = pace(all);
  const issues: StyleIssue[] = [];
  const add = (type: string, detail: string, paragraph: string | null = null) => issues.push({ paragraph, type, detail });
  const per = (x: number) => x.toFixed(1);
  if (p.figures > MOST.figures) add("too_many_figures", `${per(p.figures)} figures in every 100 words; films people stay with have about 1.6 and rarely more than ${MOST.figures}. Keep the few that carry the story, say them simply, and leave the rest to the picture`);
  if (p.years > MOST.years) add("too_many_dates", `${per(p.years)} years in every 100 words, against 0.3 usually: "two years later" or "that winter" is easier to follow`);
  if (p.caveats > MOST.caveats) add("too_many_caveats", `${per(p.caveats)} caveats or attributions in every 100 words, against about 0.4 usually: say once whose account it is, then tell it`);
  if (p.turns < FEWEST_TURNS) add("few_turns", `only ${per(p.turns)} turns (but, yet, instead) in every 100 words, against 0.9 usually: things follow one another without anything getting in the way`);
  let seen = 0;
  for (const q of paragraphs) {
    const heavy = sentences(q.text).filter((s) => (s.match(/[$£€]?\d[\d,.]*/g) ?? []).length > 2);
    if (heavy.length) add("tangled_figures", `more than two figures in one sentence: "${heavy[0]!.slice(0, 90)}"`, q.id);
    if (seen < OPENING_WORDS && pace(q.text).figures > 5) add("figures_at_the_start", "the opening leans on figures; one is enough to start with", q.id);
    seen += wordCount(q.text);
  }
  return issues;
}
