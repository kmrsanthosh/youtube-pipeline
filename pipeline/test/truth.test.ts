// The guarantees behind "every number on screen is right": units, signs, years, quotes, coverage,
// the approved cut, and answers that come after their inputs. Each case here once went wrong.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { cuesOf, marked } from "../render/timing";
import { timelineX } from "../render/shots/TimelineShot";
import { alignSeries, chartProblem, labelledClaims } from "../src/checks/chart-data";
import { formatInsight, formatValue } from "../src/checks/format";
import { computeInsight, insightClaims } from "../src/checks/insight";
import { asFraction, findNumbers, namePercentage, signed, untracedNumbers, valueAppearsIn } from "../src/checks/numbers";
import { comparable, parseUnit, toBase } from "../src/checks/units";
import { alignWords } from "../src/core/align";
import { BudgetExceededError, ModelUnavailableError, stopsTheRun } from "../src/core/llm-call";
import { VideoStore, sha256File } from "../src/core/store";
import { chapterTones, heldTooLong, planCues, planSfx } from "../src/direct";
import { buildUpload } from "../src/ops";
import { looksGenerated } from "../src/stages/assets";
import { sceneFits, thumbnailProps, usableTitles } from "../src/stages/package";
import { FINAL_FILES } from "../src/stages/qa";
import { compactTitle, shortTitle, spokenWords, tagFor } from "../src/stages/render";
import { captionPhrases } from "../src/checks/short-look";
import { musicDrops } from "../src/stages/sound";
import { buildPlan } from "../src/stages/visualplan";
import { loadConfig } from "../src/core/config";
import type { Claim, DataSeries, Dossier } from "../src/schemas";
import type { RenderShot, ShotData } from "../render/types";

const claim = (id: string, value: number | null, unit: string | null): Claim => ({ id, text: "", kind: "number", value, unit, source: "S1", quote: "", url: "", retrieved: "" }) as unknown as Claim;
const dossier = (claims: Claim[], dataSeries: DataSeries[] = []) => ({ claims, dataSeries }) as unknown as Dossier;
const series = (id: string, unit: string, points: [string, number][]) => ({ id, title: id, unit, source: "x", points: points.map(([x, y]) => ({ x, y })) }) as unknown as DataSeries;
const insight = (expression: string, inputs: [string, number, string][], resultUnit: string) => ({ question: "", inputs: inputs.map(([name, value, claim]) => ({ name, value, claim, series: null })), expression, resultUnit, chartIdea: "", limits: "" });

const ins: ShotData = { type: "insight", inputs: [{ label: "Fees", display: "$3.3B" }, { label: "Income", display: "$4.9B" }], working: "", result: "67%", label: "" };

describe("units", () => {
  it("reads scale and kind, and compares only like with like", () => {
    expect(toBase(500, "USD millions")).toBe(5e8);
    expect(toBase(2, "USD billions")).toBe(2e9);
    expect(parseUnit("shares").kind).toBe("count"); // not "share"
    expect(parseUnit("share").kind).toBe("percent");
    expect(comparable("USD millions", "USD billions")).toBe(true);
    expect(comparable("USD", "percent")).toBe(false);
    expect(comparable("USD", "EUR")).toBe(false);
    expect(comparable("USD", "USD per share")).toBe(false);
  });
  it("never multiplies a percentage by a guess", () => {
    expect(formatInsight(1.2, "percent")).toBe("1.2%"); // was 120%
    expect(formatInsight(67.35, "percent")).toMatch(/^67\.[34]%$/);
    expect(formatValue(1.6, "percent")).toBe("160%");
    expect(formatValue(500e6, "shares")).toBe("500M");
    expect(asFraction(38, "percent", "fell 38% in the year")).toBe(0.38);
    expect(asFraction(0.38, "percent", "fell 38% in the year")).toBe(0.38);
    expect(asFraction(0.5, "percent", "rose 0.5% in the year")).toBeCloseTo(0.005);
  });
});

describe("percentages named only by what they measure", () => {
  const named = (v: number, unit: string | null, quote: string) => {
    const u = namePercentage(v, unit, quote);
    return { ok: valueAppearsIn(v, quote, u), shown: formatValue(asFraction(v, u, quote), u) };
  };
  it("keeps them and shows them as percentages", () => {
    expect(named(0.07, "year-over-year change", "sales for the full year increased 7% (5% in constant currencies)")).toEqual({ ok: true, shown: "7%" });
    expect(named(0.404, "operating margin", "Operating margin 40.4 % 44.6 %")).toEqual({ ok: true, shown: "40.4%" });
    expect(named(-0.15, "change year over year", "restaurants U.S. $ 226 $ 266 (15) %")).toEqual({ ok: true, shown: "−15%" });
    expect(named(0.03, "growth per year", "grew 3% a year")).toEqual({ ok: true, shown: "3%" });
    expect(named(0.2, null, "a return of 20%")).toEqual({ ok: true, shown: "20%" });
  });
  it("still turns away a figure the quote doesn't give, and leaves other units alone", () => {
    expect(named(0.08, "year-over-year change", "sales increased 7%").ok).toBe(false);
    expect(named(0.7, "year-over-year change", "sales increased 7%").ok).toBe(false);
    expect(namePercentage(0.07, "USD", "a 7% fee")).toBe("USD");
    expect(namePercentage(7, "restaurants", "7 restaurants, up 700%")).toBe("restaurants");
    expect(namePercentage(0.5, "miles", "0.5 miles, or 50% of the way")).toBe("miles");
    expect(namePercentage(0.07, "percent", "up 7%")).toBe("percent");
  });
});

describe("the film's own calculation", () => {
  const d = dossier([claim("c1", 500, "USD millions"), claim("c2", 2, "USD billions"), claim("c3", 612, "warehouses")]);
  it("works in whole units", () => {
    const r = computeInsight(insight("a / b * 100", [["a", 500, "c1"], ["b", 2, "c2"]], "percent"), d);
    expect(r.problems).toEqual([]);
    expect(r.result).toBeCloseTo(25); // was 25,000%
    expect(computeInsight(insight("a / b", [["a", 500, "c1"], ["b", 2, "c2"]], "percent"), d).result).toBeCloseTo(25);
    expect(computeInsight(insight("b / n", [["b", 2, "c2"], ["n", 612, "c3"]], "USD millions"), d).result).toBeCloseTo(3.268, 2);
  });
  it("refuses numbers from nowhere, idle inputs and sums that mean nothing", () => {
    const p = (e: string, unit: string, i: [string, number, string][] = [["a", 500, "c1"], ["b", 2, "c2"]]) => computeInsight(insight(e, i, unit), d).problems.join(" ");
    expect(p("a / b * 137", "percent")).toMatch(/137/);
    expect(p("a / 100", "USD")).toMatch(/never uses: b/);
    expect(p("a + n", "USD", [["a", 500, "c1"], ["n", 612, "c3"]])).toMatch(/mixes money/);
    expect(p("a / b", "USD")).toMatch(/doesn't give USD/);
  });
});

describe("charts", () => {
  it("keeps each label on its own number", () => {
    expect(labelledClaims([claim("c1", null, null), claim("c2", 5, "USD")], ["first", "second"]).map((x) => x.label)).toEqual(["second"]);
  });
  it("refuses two units on one axis", () => {
    expect(chartProblem([claim("c1", 5, "USD"), claim("c2", 0.4, "share")], [])).toMatch(/can't compare/);
    expect(chartProblem([claim("c1", 500, "USD millions"), claim("c2", 2, "USD billions")], [])).toBeNull();
  });
  it("draws 2021 over 2021 for every series, on one scale", () => {
    const a = alignSeries([series("A", "USD billions", [["2019", 1], ["2020", 2], ["2021", 3]]), series("B", "USD millions", [["2021", 900], ["2022", 950]])]);
    expect(a.xs).toEqual(["2019", "2020", "2021", "2022"]);
    expect(a.series[1]!.points).toEqual([{ i: 2, x: "2021", y: 9e8 }, { i: 3, x: "2022", y: 9.5e8 }]);
  });
  it("spaces a timeline by time, with room for every label", () => {
    const [a, b, c] = timelineX(["2017", "2024-09", "2025"], 0, 1080, 270);
    expect(b! - a!).toBeGreaterThan((c! - b!) * 2);
    expect(c! - b!).toBeGreaterThanOrEqual(270);
    expect(c).toBeCloseTo(1080);
    expect(timelineX(["then", "2020", "now"], 0, 1000, 270)).toEqual([0, 500, 1000]);
  });
});

describe("numbers in the words", () => {
  const cited = [{ text: "Sales were $3.3 million in 2019.", quote: "sales of $3.3 million in 2019", value: 3.3, unit: "USD millions" }];
  it("tells years, scales and percentages apart", () => {
    expect(untracedNumbers("In 2019 it sold $3.3 million.", cited)).toEqual([]);
    expect(untracedNumbers("In 2024 it sold $3.3 million.", cited)).toEqual(["2024"]);
    expect(untracedNumbers("It sold $3.3 billion.", cited)).toEqual(["$3.3 billion"]);
    expect(untracedNumbers("Up 3.3%.", cited)).toEqual(["3.3%"]);
  });
});

describe("quote cards", () => {
  it("shows the source's words, never the researcher's", () => {
    expect(spokenWords('CEO Jane Doe: "We were nearly bankrupt."', "We were running out of available cash", "Doe Corp")).toEqual({ text: "We were running out of available cash.", attribution: "Doe Corp" });
    expect(spokenWords('CEO Jane Doe: "We moved too slowly."', "“We moved too slowly,” said Jane Doe.", "Doe Corp")).toEqual({ text: "We moved too slowly.", attribution: "Jane Doe" });
  });
});

describe("the second round of holes", () => {
  it("never cuts a quote down to its opposite", () => {
    expect(spokenWords('CEO Jane Doe: "profitable."', '"We were unprofitable," said Jane Doe.', "Doe Corp").text).toBe("We were unprofitable.");
    expect(spokenWords('CEO Jane Doe: "profitable."', '"We were not profitable," said Jane Doe.', "Doe Corp").text).toBe("We were not profitable.");
    expect(spokenWords('Jane Doe: "Prices fell."', '"Demand was weak. Prices fell. We held on," said Jane Doe.', "Doe Corp").text).toBe("Prices fell.");
    expect(spokenWords('Jane Doe: "We moved"', '"We moved," said Jane Doe, "too slowly."', "Doe Corp").text).toBe("We moved … too slowly.");
  });
  it("gives the film's own result no licence beyond its unit", () => {
    const own = insightClaims({ result: 67.35, resultUnit: "percent" });
    for (const ok of ["about 67 percent", "67%", "67.4%", "67.35%"]) expect(untracedNumbers(ok, own), ok).toEqual([]);
    for (const bad of ["Losses reached $67 billion", "It cost $67", "0.67%", "67 million people"]) expect(untracedNumbers(bad, own), bad).toHaveLength(1);
    expect(untracedNumbers("$5.4 million a store", insightClaims({ result: 5.392, resultUnit: "USD millions" }))).toEqual([]);
    expect(untracedNumbers("$5.4 billion a store", insightClaims({ result: 5.392, resultUnit: "USD millions" }))).toHaveLength(1);
  });
  it("won't turn dollars into euros, and says points as points", () => {
    const d = dossier([claim("c1", 100, "USD"), claim("c2", 50, "USD"), claim("c3", 0.2, "percent"), claim("c4", 0.15, "percent")]);
    expect(computeInsight(insight("a + b", [["a", 100, "c1"], ["b", 50, "c2"]], "EUR"), d).problems.join()).toMatch(/converts currencies/);
    expect(computeInsight(insight("a + b", [["a", 100, "c1"], ["b", 50, "c2"]], "USD"), d).problems).toEqual([]);
    const pts = computeInsight(insight("a - b", [["a", 0.2, "c3"], ["b", 0.15, "c4"]], "percentage points"), d);
    expect(pts.result).toBeCloseTo(5);
    expect(formatInsight(pts.result, "percentage points")).toBe("5 pts");
  });
  it("knows a fall below zero from a rise", () => {
    const n = (s: string) => signed(findNumbers(s)[0]!);
    expect(n("-2%")).toBeLessThan(n("-1%"));
    expect(n("−$2 billion")).toBeLessThan(n("$3 million"));
    expect(n("$65")).toBeGreaterThan(n("$60"));
  });
  it("underlines only words that are in the quote, and only once it is read", () => {
    const words = "We are a membership business that happens to sell groceries.".split(" ");
    expect(marked(words, "Membership business")).toEqual([3, 5]);
    expect(marked(words, "sell groceries")).toEqual([8, 10]);
    expect(marked(words, "bank")).toBeNull();
    const c = planCues({ type: "quote", text: words.join(" "), attribution: "", emphasis: "membership business" }, words.map((text, i) => ({ text, frame: 10 + i * 8 })), 300);
    expect(c).toHaveLength(words.length + 1);
    expect(c.at(-1)!).toBeGreaterThan(c.at(-2)!);
  });
  it("draws every shot on the cues that were planned for it, never on defaults", () => {
    const words = "in 2017 the fee of $60 went to $65 and we are a membership business".split(" ").map((text, i) => ({ text, frame: 10 + i * 9 }));
    const item = { thing: "card" as const, label: "fee", display: "$65", many: false, mark: "none" as const };
    const all: ShotData[] = [
      { type: "quote", text: "We are a membership business", attribution: "x", emphasis: "membership business" },
      { type: "quote", text: "We are a membership business", attribution: "x", emphasis: null },
      { type: "statement", text: "we are a membership business", emphasis: null },
      { type: "change", from: "$60", to: "$65", when: "2024", since: 2017, until: 2024, up: true },
      { type: "change", from: "$60", to: "$65", when: "2024", since: null, until: 2024, up: true },
      { type: "cutout", items: [item, item] },
      { type: "number", display: "$65", label: "fee" },
      ins,
    ];
    for (const d of all) {
      const cues = planCues(d, words, 300);
      expect(cuesOf({ data: d, durationInFrames: 300, cues }), d.type).toBe(cues);
    }
  });
  it("sets a line in type only as it was said, to the last digit", () => {
    const config = loadConfig(path.resolve(import.meta.dirname, ".."));
    const script = { paragraphs: [{ id: "p1", beat: 0, text: "Revenue reached $150 million. Nobody at the company saw it coming.", claims: [], visualOnly: false }] };
    const plan = (text: string) => buildPlan({ config }, [{ type: "statement", paragraph: "p1", anchor: "Revenue reached", claims: [], series: [], labels: [], things: [], nodes: [], links: [], places: [], timelineItems: [], tags: [], text }] as never, script as never, dossier([]), { computedInsight: { result: 67, resultUnit: "percent", inputs: [] } } as never);
    expect(plan("Revenue reached $150 million.").shots).toHaveLength(1);
    expect(plan("Revenue reached $1").shots).toHaveLength(0);
    expect(plan("Revenue reached $15 million").shots).toHaveLength(0);
  });
  it("doesn't stop a finished film over a title's shape, but does over a false one", () => {
    const t = (title: string, score: number, ...problems: string[]) => ({ title, score, problems });
    const shape = "same title shape as the last video";
    expect(usableTitles([t("a", 9, shape), t("b", 3), t("c", 8, "alarm word")]).map((x) => x.title)).toEqual(["b"]);
    expect(usableTitles([t("a", 2, shape), t("b", 5, shape), t("c", 8, shape, "numbers not in the research: 80%")]).map((x) => x.title)).toEqual(["b", "a"]);
    expect(usableTitles([t("c", 8, "alarm word")])).toEqual([]);
  });
  it("never splits a figure from its scale in a caption", () => {
    const pages = (s: string) => captionPhrases(s.split(" ").map((text) => ({ text }))).map((p) => p.map((w) => w.text).join(" "));
    const a = pages("Northgate Wholesale made $3.3 billion last year before anyone put a single thing in a cart.");
    expect(a.some((p) => p.includes("$3.3 billion"))).toBe(true);
    expect(a.join(" ")).toBe("Northgate Wholesale made $3.3 billion last year before anyone put a single thing in a cart.");
    expect(pages("The fees come to about 67 percent of all the profit.").some((p) => p.includes("67 percent"))).toBe(true);
  });
  it("puts a number beside a 3D scene only when the scene draws it", () => {
    expect(sceneFits("c1", ["c4", "c5"])).toBe(false);
    expect(sceneFits("c4", ["c4", "c5"])).toBe(true);
    expect(sceneFits(null, ["c4"])).toBe(true);
  });
  it("keeps the object on an object thumbnail", () => {
    expect(thumbnailProps({ words: "Not the business", display: null, style: "object", thing: "cart", mark: "cross" }, null, "x")).toMatchObject({ style: "object", thing: "cart", mark: "cross" });
    expect(thumbnailProps({ words: "Fees", display: "$3.3B", style: "object", thing: null }, null, "x").style).toBe("number");
  });
  it("names a filing in a few words, whole", () => {
    expect(compactTitle("Northgate Wholesale Inc. Annual Report (Form 10-K), fiscal 2025")).toBe("Northgate Wholesale 10-K, fiscal 2025");
    expect(tagFor("Northgate raises membership fee for the first time since 2017", "The Retail Ledger")).toBe("The Retail Ledger");
    expect(tagFor("Northgate Wholesale Investor Day 2025, prepared remarks and answers", "Northgate")).toBe("Northgate Wholesale Investor Day 2025");
    expect(compactTitle("Incoming orders report 2025")).toBe("Incoming orders report 2025");
  });
});

describe("what the microphone heard", () => {
  const heard = (s: string) => s.split(" ").map((text, i) => ({ text, startMs: i * 300, endMs: i * 300 + 250 }));
  const suspects = (script: string, said: string) => alignWords(script.split(" "), heard(said), 10_000).suspects.map((s) => s.text);
  it("notices one missing 'not' and a lost decimal point", () => {
    const line = "The company did not disclose the payments to anyone";
    expect(suspects(line, line)).toEqual([]);
    expect(suspects(line, "The company did disclose the payments to anyone")).toHaveLength(1);
    // The other way round: words that were never written.
    expect(suspects("The company did disclose the payments to anyone", line)).toHaveLength(1);
    expect(suspects("They didn't disclose the payments to anyone", "They did not disclose the payments to anyone")).toEqual([]);
    expect(suspects("Fees were 3.3 billion last year", "Fees were 33 billion last year")).toHaveLength(1);
    expect(suspects("Fees were 3.3 billion last year", "Fees were three point three billion last year")).toEqual([]);
  });
});

describe("direction", () => {
  it("answers after the inputs, however short the shot", () => {
    for (const dur of [70, 120, 300]) {
      const c = planCues(ins, [{ text: "67%", frame: 0 }, { text: "$3.3", frame: 20 }, { text: "$4.9", frame: Math.min(90, dur - 10) }], dur);
      expect(Math.max(c[0]!, c[1]!)).toBeLessThanOrEqual(c[2]! - 20);
      expect(c[2]).toBeLessThan(dur);
    }
  });
  const shot = (id: string, data: ShotData, startFrame: number, durationInFrames: number, cues: number[]): RenderShot => ({ id, data, startFrame, durationInFrames, cues, heading: null, note: null, sourceTag: null });
  it("flags shots where nothing happens for long", () => {
    const n = (dur: number) => heldTooLong([shot("a", { type: "number", display: "5", label: "" }, 0, dur, [10])], 30).length;
    expect(n(120)).toBe(0);
    expect(n(300)).toBe(1);
  });
  it("gives every chapter its own light, and comes home at the end", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 9]) {
      const t = chapterTones(n);
      expect([t.length, t[0], t.at(-1)]).toEqual([n, "ember", "ember"]);
      if (n > 2) expect(t.every((x, i) => i === 0 || x !== t[i - 1])).toBe(true);
    }
    expect(chapterTones(4)).toEqual(["ember", "steel", "oxblood", "ember"]);
  });
  it("leaves space between desk sounds, and silence before reveals", () => {
    const cut: ShotData = { type: "cutout", items: [{ thing: "card", label: null, display: null, many: false, mark: "none" }, { thing: "cart", label: null, display: null, many: false, mark: "none" }] };
    const sfx = planSfx([shot("a", cut, 0, 90, [5, 15]), shot("b", cut, 90, 90, [5, 15])], 30).filter((e) => ["paper", "tap", "page", "pencil"].includes(e.kind));
    expect(sfx.every((e, i) => i === 0 || e.atMs - sfx[i - 1]!.atMs >= 1300)).toBe(true);
    const drops = musicDrops([shot("a", ins, 0, 300, [10, 60, 150]), shot("b", { type: "statement", text: "One two", emphasis: null }, 330, 60, [0, 5])], 30);
    expect(drops).toEqual([{ at: 5, stay: 1.8 }]); // the statement six seconds later doesn't get one too
  });
});

describe("keeping the promises", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "truth-"));
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
  it("won't publish a film that changed after it was approved", () => {
    const store = VideoStore.create(root, "approved film", null);
    store.writeText("final.mp4", "first cut");
    store.writeText("qa.json", "{}");
    store.updateState((s) => {
      s.approvals.C = { at: new Date().toISOString(), mode: "manual", hash: store.hashFiles(FINAL_FILES), override: null };
      s.stages.package = { status: "done", inputHash: "x", finishedAt: new Date().toISOString() };
    });
    store.writeText("final.mp4", "second cut");
    expect(() => buildUpload(store, {} as never, "2030-01-01T00:00:00Z", 1)).toThrow(/changed since you approved/);
  });
  it("hashes files piece by piece, with the same result as before", () => {
    const f = path.join(root, "x.bin");
    fs.writeFileSync(f, Buffer.alloc(20 << 20, 7));
    expect(sha256File(f)).toBe(crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"));
  });
  it("stops, rather than thinning the film, when the model can't be reached", () => {
    expect(stopsTheRun(new BudgetExceededError("x"))).toBe(true);
    expect(stopsTheRun(new ModelUnavailableError("x"))).toBe(true);
    expect(stopsTheRun(new Error("bad picture"))).toBe(false);
  });
  it("leaves out generated pictures, and only those", () => {
    for (const title of ["Store front, AI-generated", "Created with Midjourney", "Old shop (AI colorized)"]) expect(looksGenerated({ title }), title).toBe(true);
    for (const title of ["Main Street, 1954", "Hotel in Maine", "Painting made by hand", "Air France Boeing 707"]) expect(looksGenerated({ title }), title).toBe(false);
  });
  it("shortens source names at a word", () => {
    expect(shortTitle("Annual report 2025")).toBe("Annual report 2025");
    expect(shortTitle("Northgate raises membership fee for the first time since 2017")).toMatch(/^Northgate raises.*[a-z]…$/);
  });
});
