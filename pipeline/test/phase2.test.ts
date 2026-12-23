import { describe, expect, it } from "vitest";
import { classifyLicense } from "../src/adapters/wikimedia";
import { formatValue, locateQuote } from "../src/checks/format";
import { checkMix, findAnchor, scriptWords, timeShots } from "../src/checks/visual";
import type { Shot } from "../src/schemas";
import { spansToWordTimes, toSrt } from "../src/stages/voice";

describe("screen formatting", () => {
  it("formats dossier values for the screen", () => {
    expect(formatValue(3.3, "USD billions")).toBe("$3.3B");
    expect(formatValue(4.9e9, "USD")).toBe("$4.9B");
    expect(formatValue(0.41, "share")).toBe("41%");
    expect(formatValue(-0.38, "percent")).toBe("−38%");
    expect(formatValue(612, "warehouses")).toBe("612");
    expect(formatValue(65, "USD")).toBe("$65");
    expect(formatValue(2.4, "visits per month")).toBe("2.4");
    expect(formatValue(125000, "units")).toBe("125,000");
    expect(formatValue(2039, "restaurants")).toBe("2,039"); // not the year 2039
    expect(formatValue(2039, null)).toBe("2039");
    expect(formatValue(2039, "year")).toBe("2039");
    expect(formatValue(1234.5, "USD")).toBe("$1,234.50");
  });
  it("finds a quote's exact span in the original text", () => {
    const src = "Intro text. Membership fee income was $3.3\u00a0billion in fiscal 2025, compared with $3.0 billion.";
    const at = locateQuote(src, "membership fee income was $3.3 billion in fiscal 2025")!;
    expect(src.slice(at.start, at.end)).toBe("Membership fee income was $3.3\u00a0billion in fiscal 2025");
    const gap = locateQuote(src, "Membership fee income was ... compared with $3.0 billion")!;
    expect(src.slice(gap.start, gap.end)).toBe("Membership fee income was $3.3\u00a0billion in fiscal 2025, compared with $3.0 billion");
  });
});

describe("shot timing and mix", () => {
  const paragraphs = [
    { id: "p1", beat: 0, text: "Last year, Northgate earned $3.3 billion. That is a lot.", claims: [], visualOnly: false },
    { id: "p2", beat: 1, text: "The fee rose to $65 in 2024.", claims: [], visualOnly: false },
  ];
  const words = scriptWords(paragraphs);
  it("anchors shots to words, ignoring punctuation and case", () => {
    expect(findAnchor(words, "p1", "last year northgate earned")).toBe(0);
    expect(findAnchor(words, "p1", "That is a lot")).toBe(6);
    expect(findAnchor(words, "p2", "The fee rose")).toBe(10);
    expect(findAnchor(words, "p2", "That is a lot")).toBe(-1);
  });
  it("measures evidence share and flags repeated types", () => {
    const mk = (id: string, type: Shot["type"], startWord: number) => ({ id, type, startWord } as Shot);
    const starts = words.map((_, i) => i * 1000);
    const timed = timeShots([mk("v1", "number", 0), mk("v2", "chart", 6), mk("v3", "chart", 10)], starts, 16000);
    const mix = checkMix(timed, { minEvidenceShare: 0.4, maxAiShare: 0.25, maxSameTypeSeconds: 20, shotSeconds: [3, 8] });
    expect(mix.evidenceShare).toBeCloseTo(10 / 16);
    expect(mix.problems.some((p) => p.includes("in a row"))).toBe(true);
  });
});

describe("voice timing", () => {
  it("maps provider spans to words and interpolates gaps", () => {
    const text = "Fees were $3.3 billion — a record.";
    // "$3.3 billion" reported as one span; the dash has none.
    const spans = [
      { charStart: 0, charEnd: 4, startMs: 0, endMs: null },
      { charStart: 5, charEnd: 9, startMs: 400, endMs: null },
      { charStart: 10, charEnd: 22, startMs: 800, endMs: null },
      { charStart: 25, charEnd: 26, startMs: 2000, endMs: null },
      { charStart: 27, charEnd: 34, startMs: 2200, endMs: null },
    ];
    const t = spansToWordTimes(text, spans, 3000);
    expect(t.map((x) => x.startMs)).toEqual([0, 400, 800, 800, 1400, 2000, 2200]);
    expect(t.at(-1)!.endMs).toBe(3000);
  });
  it("writes SRT cues", () => {
    const srt = toSrt([
      { text: "Hello", startMs: 0, endMs: 400, paragraph: "p1" },
      { text: "world.", startMs: 400, endMs: 900, paragraph: "p1" },
      { text: "Next", startMs: 1500, endMs: 1900, paragraph: "p2" },
    ]);
    expect(srt).toBe("1\n00:00:00,000 --> 00:00:00,900\nHello world.\n\n2\n00:00:01,500 --> 00:00:01,900\nNext\n");
  });
});

describe("photo licenses", () => {
  it("accepts open licenses and rejects NC, ND and fair use", () => {
    expect(classifyLicense("Public domain")).toEqual({ ok: true, tv: true });
    expect(classifyLicense("CC0")).toEqual({ ok: true, tv: true });
    expect(classifyLicense("CC BY 4.0")).toEqual({ ok: true, tv: true });
    expect(classifyLicense("CC BY-SA 4.0")).toEqual({ ok: true, tv: false });
    expect(classifyLicense("CC BY-NC 2.0")).toEqual({ ok: false, tv: false });
    expect(classifyLicense("CC BY-ND 3.0")).toEqual({ ok: false, tv: false });
    expect(classifyLicense("Fair use")).toEqual({ ok: false, tv: false });
  });
});

import { styleIssues } from "../src/checks/style";

describe("machine-writing linter", () => {
  const tells = ["here's the thing", "let that sink in"];
  it("catches stock phrases and the not-X-but-Y pattern", () => {
    const issues = styleIssues(
      [
        { id: "p1", text: "Here's the thing. It's not just a store, it's a club." },
        { id: "p2", text: "This wasn't luck. It was timing, and it was planned." },
      ],
      tells,
    );
    expect(issues.map((i) => i.type)).toEqual(expect.arrayContaining(["ai_tell", "not_x_but_y"]));
    expect(issues.filter((i) => i.type === "not_x_but_y").map((i) => i.paragraph)).toEqual(expect.arrayContaining(["p1", "p2"]));
  });
  it("flags even rhythm and stiff grammar, and passes varied, contracted prose", () => {
    const even = Array.from({ length: 14 }, (_, i) => `The company did not change the fee in year ${i} and it is still the same today for members.`).join(" ");
    const flat = styleIssues([{ id: "p1", text: even }], tells).map((i) => i.type);
    expect(flat).toEqual(expect.arrayContaining(["even_rhythm", "stiff_grammar"]));
    const human =
      "Northgate didn't raise the fee for seven years. Seven. In that time it opened warehouses across three countries, redesigned its carts twice and argued with a regulator about automatic renewals, which is the sort of thing you only learn on page 47. " +
      "Then, in 2024, it finally moved. Five dollars. Members grumbled for about a week, and then they kept shopping, which tells you almost everything about this business that the annual report spends forty pages trying to explain. " +
      "So here's where we are. The fee is small. The habit it buys is not small at all, and it compounds, quietly, every time someone drives past a rival store to use a card they've already paid for. Which is clever. Slightly annoying, but clever.";
    const ok = styleIssues([{ id: "p1", text: human }], tells).map((i) => i.type);
    expect(ok).not.toContain("even_rhythm");
    expect(ok).not.toContain("stiff_grammar");
  });
});
