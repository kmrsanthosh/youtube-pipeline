// Keeping people watching: the counted loads, cuts and rewrites that can't lose facts, and versions that
// have to win blind before they replace anything.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pace, paceIssues } from "../src/checks/pace";
import { loadConfig } from "../src/core/config";
import { bestOf, turns } from "../src/core/story-panel";
import type { Claim, Paragraph } from "../src/schemas";
import { applyFix, keepWatching, shortfalls } from "../src/stages/hold";

const root = path.resolve(__dirname, "..");
const p = (id: string, beat: number, text: string): Paragraph => ({ id, beat, text, claims: ["c1"], visualOnly: false, hold: false });
const good = { openGrip: 9, openClear: 9, openContradiction: 9, throughLine: 9, obstacle: 9, escalation: 9, tension: 9, causal: 9, handoffs: 9, concrete: 9, figures: 2, hedging: 2, repeats: 2 };

describe("what the ear has to carry", () => {
  it("counts figures, years, caveats and turns in every hundred words", () => {
    const x = pace(`In 2019 it cost $4.2 million, but the auditors reportedly knew. ${"word ".repeat(39)}`);
    expect(x.years).toBeCloseTo(2);
    expect(x.figures).toBeCloseTo(6);
    expect(x.turns).toBeCloseTo(2);
    expect(x.caveats).toBeCloseTo(2);
  });
  it("speaks up about a report read aloud, and leaves a told story alone", () => {
    const report = Array.from({ length: 30 }, (_, i) => p(`p${i + 1}`, 0, `In 2019 the company reported $4 million and 12 percent, according to the filing, and in 2020 it reported $5 million.`));
    const types = new Set(paceIssues(report).map((x) => x.type));
    for (const t of ["too_many_figures", "too_many_dates", "too_many_caveats", "few_turns", "tangled_figures", "figures_at_the_start"]) expect(types).toContain(t);
    const story = Array.from({ length: 30 }, (_, i) => p(`p${i + 1}`, 0, "The clerk wanted the books to close before the weekend, but one invoice would not go away, so she hid it in a drawer."));
    expect(paceIssues(story)).toEqual([]);
  });
});

describe("rewrites that keep people watching", () => {
  it("names what falls short of watched films, the worst first", () => {
    expect(shortfalls(good)).toEqual([]);
    const s = shortfalls({ ...good, obstacle: 2, hedging: 5 });
    expect(s).toHaveLength(2);
    expect(s[0]).toContain("stands in the way");
  });
  it("cuts and rewrites, but never empties a beat, moves a paragraph or takes an unsupported one", () => {
    const from = [p("p1", 0, "a"), p("p2", 1, "b"), p("p3", 1, "c"), p("p4", 2, "d")];
    const out = applyFix(from, { cut: ["p1", "p3", "nope"], paragraphs: [p("p2", 9, "better"), p("p4", 2, "bad 77")] }, (x) => !x.text.includes("77"));
    expect(out.map((x) => [x.id, x.beat, x.text])).toEqual([["p1", 0, "a"], ["p2", 1, "better"], ["p4", 2, "d"]]);
  });

  /** Judges by a marker in the text: the version with more "GOOD" goes first. */
  const run = async (rewrite: string, openings: { approach: string; paragraphs: Paragraph[] }[]) => {
    const config = loadConfig(root);
    const asked: string[] = [];
    const start = [p("p1", 0, "old start"), p("p2", 1, "middle one"), p("p3", 2, "the end here")];
    const llm = {
      json: async (r: { label: string; input: { text: string }[] }) => {
        asked.push(r.label);
        if (r.label.startsWith("editor.viewer")) return { scores: { ...good, tension: 1 }, drags: [] };
        if (r.label.startsWith("editor.hold")) return { cut: [], paragraphs: [p("p2", 1, rewrite)] };
        if (r.label === "editor.openings") return { openings };
        const versions = r.input.map((x) => x.text).filter((t) => t.startsWith("Version "));
        const score = (t: string) => t.split("GOOD").length;
        return { order: versions.map((t, i) => ({ n: i + 1, s: score(t) })).sort((a, b) => b.s - a.s).map((x) => x.n) };
      },
    };
    const ctx = { root, config: { ...config, script: { ...config.script, minWords: 5, maxWords: 60, holdRounds: 2 } }, llm };
    const claims = [{ id: "c1", text: "a fact" }] as unknown as Claim[];
    const out = await keepWatching(ctx as never, start, { title: "T", system: "", claims, sound: (x) => !/\d/.test(x.text) });
    return { ...out, asked };
  };

  it("keeps a rewrite that wins the blind comparison, and the opening that places first", async () => {
    const r = await run("GOOD\n\nmiddle", [
      { approach: "a moment", paragraphs: [{ ...p("x", 7, "GOOD GOOD start"), claims: ["c1", "made-up"] }, p("y", 7, "and more")] },
      { approach: "invented", paragraphs: [p("x", 0, "GOOD GOOD GOOD GOOD 1999")] },
    ]);
    expect(r.paragraphs.map((x) => x.text)).toEqual(["GOOD GOOD start", "and more", "GOOD middle", "the end here"]);
    expect(r.paragraphs[0]).toMatchObject({ beat: 0, claims: ["c1"] });
    expect(r.report.rounds[0]!.kept).toBe(true);
    expect(r.report.opening).toBe("a moment");
    expect(r.report.openings).toHaveLength(2); // the one with a number from nowhere never competed
  });
  it("leaves the script alone when the rewrite and the openings lose", async () => {
    const r = await run("dull", [{ approach: "b", paragraphs: [p("x", 0, "dull")] }]);
    // This judge names whatever is shown first when it sees no difference: that must not be enough.
    expect(r.report.rounds).toMatchObject([{ won: 0.5, kept: false }]);
    expect(r.paragraphs.map((x) => x.text)).toEqual(["old start", "middle one", "the end here"]);
    expect(r.report.opening).toBe("kept");
  });
  it("shows every version in every place equally often", () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const all = turns(n);
      expect(all.length).toBeGreaterThanOrEqual(6);
      for (let at = 0; at < n; at++) for (let v = 0; v < n; v++) expect(all.filter((o) => o[at] === v)).toHaveLength(all.length / n);
    }
  });
  it("falls back to the first version when nobody can say", () => {
    expect(bestOf([null, null])).toBe(0);
    expect(bestOf([0.2, null, 0.7])).toBe(2);
  });
});
