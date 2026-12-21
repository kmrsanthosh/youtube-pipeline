import { describe, expect, it } from "vitest";
import { evaluate } from "../src/checks/expr";
import { allowedStructures, findPhrases, overlap } from "../src/checks/lint";
import { findNumbers, untracedNumbers, valueAppearsIn } from "../src/checks/numbers";
import { checkQuote } from "../src/checks/quotes";

const SOURCE = `Item 7. Management\u2019s Discussion
Total revenue for fiscal 2013 was $2.4 billion, which decreased 38% compared with fiscal 2011.
The company\u2019s chief executive said, \u201cWe moved too slowly.\u201d`;

describe("quote check", () => {
  it("finds an exact quote despite curly quotes, case and spacing", () => {
    expect(checkQuote("total revenue for fiscal 2013 was $2.4   billion", SOURCE).ok).toBe(true);
    expect(checkQuote('The company\'s chief executive said, "We moved too slowly."', SOURCE).ok).toBe(true);
  });
  it("accepts ellipses when the segments appear in order", () => {
    expect(checkQuote("Total revenue for fiscal 2013 ... decreased 38% compared with fiscal 2011", SOURCE).ok).toBe(true);
  });
  it("rejects segments out of order", () => {
    const r = checkQuote("decreased 38% compared with fiscal 2011 ... Total revenue for fiscal 2013", SOURCE);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/out of order/);
  });
  it("rejects a changed number", () => {
    expect(checkQuote("Total revenue for fiscal 2013 was $2.5 billion", SOURCE).ok).toBe(false);
  });
  it("rejects quotes too short to mean anything", () => {
    expect(checkQuote("revenue", SOURCE).ok).toBe(false);
    expect(checkQuote("Total revenue ... 38% ... fiscal", SOURCE).ok).toBe(false);
  });
});

describe("numbers", () => {
  it("reads percentages, scales and years", () => {
    const f = findNumbers("Revenue fell 38% to $2.4 billion in 2013, from 1,200 stores");
    expect(f.map((x) => x.raw)).toEqual(["38%", "$2.4 billion", "2013", "1,200"]);
    expect(f[0]!.candidates).toContain(0.38);
    expect(f[1]!.candidates).toContain(2.4e9);
    expect(f[2]!.isYear).toBe(true);
  });
  it("matches a claim value to its quote in any reasonable reading", () => {
    expect(valueAppearsIn(-0.38, "decreased 38%")).toBe(true);
    expect(valueAppearsIn(2.4, "was $2.4 billion")).toBe(true);
    expect(valueAppearsIn(2.4e9, "was $2.4 billion")).toBe(true);
    expect(valueAppearsIn(0.14, "at or below 14 percent")).toBe(true);
    expect(valueAppearsIn(0.95, "a renewal rate of 92.4%")).toBe(false);
  });
  it("flags script numbers that no cited claim supports", () => {
    const cited = [{ text: "Revenue fell 38% between 2011 and 2013.", quote: "decreased 38%", value: -0.38 }];
    expect(untracedNumbers("Revenue fell 38% in two years.", cited)).toEqual([]);
    expect(untracedNumbers("Revenue fell 45% in two years.", cited)).toEqual(["45%"]);
    expect(untracedNumbers("That is 67 percent.", cited, [67.35, 67])).toEqual([]);
  });
});

describe("computed insight arithmetic", () => {
  it("evaluates with precedence and parentheses", () => {
    expect(evaluate("fees / operating_income * 100", { fees: 3.3, operating_income: 4.9 })).toBeCloseTo(67.35, 2);
    expect(evaluate("(a - b) / b", { a: 3, b: 2 })).toBeCloseTo(0.5);
    expect(evaluate("-a + 2 * 3", { a: 1 })).toBe(5);
  });
  it("refuses anything that isn't plain arithmetic", () => {
    expect(() => evaluate("process.exit(1)", {})).toThrow();
    expect(() => evaluate("a / b", { a: 1, b: 0 })).toThrow(/zero/);
    expect(() => evaluate("a +", { a: 1 })).toThrow();
    expect(() => evaluate("unknown * 2", {})).toThrow(/Unknown input/);
  });
});

describe("lint", () => {
  it("finds banned phrases on word boundaries", () => {
    expect(findPhrases("Let's dive in to the numbers.", ["let's dive in"]).length).toBe(1);
    expect(findPhrases("The delvers were miners.", ["delve"]).length).toBe(0);
  });
  it("never repeats a structure and caps its share of the last ten", () => {
    const all = ["a", "b", "c", "d"];
    const rules = { noRepeatInARow: true, maxShareOfLast10: 0.3 };
    expect(allowedStructures(all, ["a"], rules)).not.toContain("a");
    expect(allowedStructures(all, ["a", "b", "a", "c", "a", "d", "b"], rules)).not.toContain("a");
    expect(allowedStructures(all, [], rules)).toEqual(all);
  });
  it("measures wording overlap", () => {
    const a = "the quick brown fox jumps over the lazy dog every single morning";
    expect(overlap(a, a)).toBe(1);
    expect(overlap(a, "an entirely different sentence about something else altogether today")).toBe(0);
  });
});
