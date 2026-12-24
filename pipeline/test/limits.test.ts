// The limits that keep a film on track: enough sources, a script of the right length, pictures whose
// words don't collide, and amounts shown in the unit and the sum they really are.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FLOOR, crossings, em, fit, flowLayout, lines } from "../render/shots/layout";
import { loadPrompt } from "../src/core/prompts";
import { loadBible, loadConfig } from "../src/core/config";
import { editorStage, trimPlan } from "../src/stages/editor";
import { coinOf } from "../src/stages/render";
import { takeUntil } from "../src/stages/research";
import { flowProblem, sceneProblem } from "../src/stages/visualplan";

const root = path.resolve(__dirname, "..");
const link = (from: number, to: number, label: string | null = null) => ({ from, to, label });

describe("research", () => {
  it("replaces a page that won't open with the next in line, and stops when it has enough", async () => {
    const tried: number[] = [];
    const get = async (batch: number[]) => batch.map((x) => (tried.push(x), x % 2 ? null : x));
    expect(await takeUntil([1, 2, 3, 4, 5, 6, 7, 8], 3, get)).toEqual([2, 4, 6]);
    expect(tried).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await takeUntil([1, 3], 3, get)).toEqual([]);
  });
});

describe("script length", () => {
  it("says how much to cut, and shares it out by length", () => {
    const say = (n: number) => Array.from({ length: n }, () => "word").join(" ");
    const plan = trimPlan([{ id: "p1", text: say(100) }, { id: "p2", text: say(300) }], 330);
    expect(plan).toMatchObject({ words: 400, aim: 320, cut: 80 });
    expect(plan.shares).toContain("p2: 300 words now, about 240");
  });
  it("trims an edit that ran long, and turns down a trim that adds words or an untraced number", async () => {
    const say = (n: number, end = "") => `${Array.from({ length: n }, () => "word").join(" ")}${end}`;
    const p = (id: string, text: string) => ({ id, beat: 0, text, claims: [], visualOnly: false });
    const files: Record<string, unknown> = {
      "script.draft.json": { paragraphs: [p("p1", say(50)), p("p2", say(50)), p("p3", say(20))], cutMemo: "", wordCount: 120, revision: 0 },
      "dossier.json": { claims: [], dataSeries: [] },
      "outline.json": { angles: [], chosenAngle: 0, workingTitle: "T", computedInsight: { question: "", result: 1, resultUnit: "x", inputs: [], expression: "", limits: "" } },
    };
    const asked: string[] = [];
    const answers: Record<string, unknown> = {
      editor: { paragraphs: [p("p1", say(90)), p("p2", say(90))] },
      "editor.table-read": { notes: [] },
      "editor.trim r1": { paragraphs: [p("p1", say(60)), p("p2", say(10, " and 777 more")), p("p3", say(30))] },
      "editor.trim r2": { paragraphs: [p("p2", say(35))] },
    };
    const config = loadConfig(root);
    const ctx = {
      root,
      bible: loadBible(root, "documentary"),
      config: { ...config, script: { ...config.script, minWords: 50, maxWords: 120 } },
      store: { read: (f: string) => files[f], writeJson: (f: string, v: unknown) => void (files[f] = v) },
      llm: { json: async (r: { label: string }) => (asked.push(r.label), answers[r.label]) },
    };
    await editorStage.run(ctx as never);
    expect(asked).toEqual(["editor", "editor.table-read", "editor.trim r1", "editor.trim r2"]);
    const out = files["script.voiced.json"] as { wordCount: number; paragraphs: { text: string }[] };
    expect(out.paragraphs.map((x) => x.text.split(" ").length)).toEqual([60, 35, 20]);
    expect(out.wordCount).toBe(115);
  });
  it("has every value its prompts ask for", () => {
    expect(loadPrompt(root, "script-trim", { ...trimPlan([{ id: "p1", text: "a b c" }], 2), maxWords: 2 }).text).toContain("p1: 3 words");
    expect(loadPrompt(root, "script-repair", { problems: "", paragraphs: "", room: 77 }).text).toContain("77 words");
  });
});

describe("diagrams", () => {
  const apart = (n: number, links: { from: number; to: number }[]) => {
    const b = flowLayout(n, links, true);
    expect(crossings(b, links)).toBe(0);
    for (const x of b) {
      expect(x.x).toBeGreaterThanOrEqual(100);
      expect(x.x + x.w).toBeLessThanOrEqual(1820);
      expect(x.y + x.h).toBeLessThanOrEqual(FLOOR);
    }
    b.forEach((p, i) => b.slice(i + 1).forEach((q) => expect(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true)));
    return b;
  };
  it("never draws an arrow across a card, whatever points at what", () => {
    apart(4, [link(0, 3), link(1, 3), link(2, 3)]); // three amounts into one: the arrangement that failed
    apart(3, [link(0, 2), link(1, 2)]);
    apart(4, [link(0, 1), link(0, 2), link(0, 3)]);
    apart(5, [link(0, 4), link(1, 4), link(2, 4), link(3, 4)]);
    apart(4, [link(0, 1), link(1, 2), link(2, 3), link(3, 0)]);
    apart(6, [0, 1, 2, 3, 4].map((i) => link(i, i + 1)));
  });
  it("keeps a simple chain in a row", () => {
    expect(new Set(apart(3, [link(0, 1), link(1, 2)]).map((b) => b.x)).size).toBe(3);
  });
  it("sizes a figure by its real width: an M is not a 1", () => {
    expect(em("$88M")).toBeGreaterThan(em("$881"));
    expect(fit("$88M", 116, 260) * em("$88M")).toBeLessThanOrEqual(260);
    expect(lines("Becomes McDonald's revenue", 38, 480)).toBe(2);
    expect(lines("Royalty", 38, 480)).toBe(1);
  });
});

describe("amounts that mean what they show", () => {
  const claim = (id: string, value: number, unit: string) => ({ id, value, unit, text: id, kind: "number", source: "S1", quote: "q" });
  const dossier = { claims: [claim("rent", 10442, "USD millions"), claim("royalty", 6018, "USD millions"), claim("fees", 88, "USD millions"), claim("margin", 13930, "USD millions"), claim("costs", 2618, "USD millions"), claim("five", 0.05, "share of net sales")] } as never;
  const node = (claim: string | null) => ({ label: claim ?? "x", claim });
  it("refuses amounts that flow into a total they don't make, unless what is taken away is shown", () => {
    const nodes = [node("rent"), node("royalty"), node("fees"), node("margin")];
    const links = [link(0, 3), link(1, 3), link(2, 3)];
    expect(flowProblem({ nodes, links }, dossier)).toMatch(/don't make its \$13\.9B/);
    expect(flowProblem({ nodes: [...nodes, node("costs")], links: [...links, link(4, 3, "less")] }, dossier)).toBeNull();
    expect(flowProblem({ nodes: [...nodes.slice(0, 3), node(null)], links }, dossier)).toBeNull();
    expect(flowProblem({ nodes: [node("rent"), node("margin")], links: [link(0, 1)] }, dossier)).toBeNull();
  });
  it("shows cents only when the narration speaks of cents", () => {
    expect(coinOf("A royalty: 5% of net sales", "Keep 84 cents. A royalty: 5% of net sales").unit).toBe("%");
    expect(coinOf("eleven of them are left", "Out of every dollar, 89 cents go on the goods and eleven of them are left").unit).toBe("¢");
    expect(coinOf("", "From every pound, five pence")).toEqual({ unit: "p", whole: "Out of every pound of" });
    expect(coinOf("a slice goes on rent", "In Britain a slice goes on rent").unit).toBe("%");
  });
  it("makes a split say what it is a share of", () => {
    const split = (of: string | null) => sceneProblem({ kind: "split", parts: [{ claim: "five", label: "Royalty", reads: "takes", piece: null }], rest: "Everything else", of, subject: null }, dossier);
    expect(split("net sales")).toBeNull();
    expect(split(null)).toMatch(/share of/);
  });
});
