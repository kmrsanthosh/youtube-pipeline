// What came out of studying fern and watching the Costco film: earnings-aware topic scores, a faster
// opening, photograph thumbnails, honest quote credits, and highlights on the right line.
import { describe, expect, it } from "vitest";
import { planCues } from "../src/direct";
import { locateQuote } from "../src/checks/format";
import { checkQuote } from "../src/checks/quotes";
import { checkMix } from "../src/checks/visual";
import { sameSubject, usable } from "../src/stages/assets";
import { SponsorSchema } from "../src/schemas";
import { thumbnailProps } from "../src/stages/package";
import { screenCredit, sourceName, spokenWords } from "../src/stages/render";
import { expectedValue, type TopicScores } from "../src/stages/scout";
import type { ShotData } from "../render/types";

const topic = (o: Partial<TopicScores> = {}): TopicScores => ({ click: 7, fall: 6, storyPull: 7, audience: 6, tier1Appeal: 7, adSafety: 9, primarySources: 7, legalSafety: 8, productionEase: 6, ...o });

describe("topics are scored by the views they can get", () => {
  it("puts what people would click first, and a fall next", () => {
    expect(expectedValue(topic({ click: 9 }))).toBeGreaterThan(expectedValue(topic({ fall: 8 })));
    expect(expectedValue(topic({ fall: 9 }))).toBeGreaterThan(expectedValue(topic({ audience: 9 })));
    expect(expectedValue(topic({ click: 9, primarySources: 5 }))).toBeGreaterThan(expectedValue(topic({ click: 6, primarySources: 10, tier1Appeal: 10 })));
  });
  it("drops what YouTube or lawyers would stop", () => {
    expect(expectedValue(topic({ click: 10, fall: 10, adSafety: 1 }))).toBeLessThan(expectedValue(topic({ click: 4, fall: 4 })));
    expect(expectedValue(topic({ click: 10, fall: 10, legalSafety: 1 }))).toBeLessThan(expectedValue(topic({ click: 4, fall: 4 })));
  });
  it("leaves out what couldn't be measured, and neither rewards nor punishes it", () => {
    const flat = topic({ click: 6, fall: 6, storyPull: 6, audience: 6 });
    expect(expectedValue({ ...flat, click: null, audience: null })).toBe(expectedValue(flat));
  });
  it("runs from 0 to 10", () => {
    const all = (n: number) => Object.fromEntries(Object.keys(topic()).map((k) => [k, n])) as unknown as TopicScores;
    expect([expectedValue(all(0)), expectedValue(all(10)), expectedValue(all(14))]).toEqual([0, 10, 10]);
  });
});

describe("quotes land on the right line, with the right name", () => {
  const filler = "Many other things were said about the company and its stores. ".repeat(60);
  const report = `We depend on operating income in 2026 from California. ${filler}\nOperating income . . . . . . . . 11,685 10,383 9,285\nOther`;
  it("takes the place where a skipped quote's parts are closest", () => {
    const at = locateQuote(report, "Operating income ... 11,685 10,383 9,285")!;
    expect(report.slice(at.start, at.end)).toBe("Operating income . . . . . . . . 11,685 10,383 9,285");
  });
  it("refuses a quote stitched together from different pages", () => {
    expect(checkQuote("We depend on operating income ... 11,685 10,383 9,285", report)).toMatchObject({ ok: false });
  });
  const call = "Gary Millerchip: Thank you.\nRon Vachris: Good afternoon. Our membership continues to be the most important item we sell.\nOperator: Next question.";
  it("credits the speaker a transcript names above the words", () => {
    expect(spokenWords("CEO Ron Vachris called membership the most important item.", "Our membership continues to be the most important item we sell.", "The Motley Fool", { speaker: null, document: call }).attribution).toBe("Ron Vachris");
  });
  it("won't put words in the wrong mouth", () => {
    expect(spokenWords("CFO Gary Millerchip called membership the most important item.", "Our membership continues to be the most important item we sell.", "The Motley Fool", { speaker: "Gary Millerchip", document: call }).attribution).toBe("The Motley Fool");
    expect(spokenWords("Someone praised membership.", "Our prices are the lowest anywhere in town.", "NPR", { speaker: "Jane Nobody", document: "Our prices are the lowest anywhere in town." }).attribution).toBe("NPR");
  });
  it("shows only the words spoken, not the retelling around them", () => {
    const npr = "Craig Jelinek went to James Sinegal. “He said, ‘If you raise the effing hot dog, I will kill you. Figure it out,’” Jelinek recalled.";
    expect(spokenWords("Jelinek recalled Sinegal telling him: 'If you raise the effing hot dog, I will kill you.'", "He said, ‘If you raise the effing hot dog, I will kill you ... Jelinek recalled", "NPR", { speaker: "James Sinegal, as told by Craig Jelinek", document: npr })).toEqual({ text: "If you raise the effing hot dog, I will kill you.", attribution: "James Sinegal, as told by Craig Jelinek" });
  });
  it("finds a speaker named beside the quote", () => {
    const q = "Brendan Witcher, vice president at Forrester Research, told NPR that Costco is essentially “‘buying’ customers’ loyalty for whatever price”";
    expect(spokenWords("Forrester Research analyst Brendan Witcher said that Costco is buying loyalty.", q, "NPR", { speaker: null, document: q }).attribution).toBe("Brendan Witcher");
  });
});

describe("what the finished film's check found", () => {
  it("names a filing instead of its file", () => {
    expect(sourceName("cost-20260830", "U.S. Securities and Exchange Commission (Costco filing)")).toBe("Costco filing, Aug 2026");
    expect(sourceName("COST-2026-Annual-Report-Final.pdf", "Costco Wholesale Corporation")).toBe("Costco Wholesale Corporation annual report, 2026");
    expect(sourceName("Costco hikes membership fee", "NBC News")).toBe("Costco hikes membership fee");
  });
  it("credits a photograph in a line that fits", () => {
    const e = { kind: "photo" as const, author: "Deans Charbal", license: "CC BY-SA 4.0", attribution: '"$1.5 hot-dog combo at Costco Wholesale Queens, October 21 2023" by Deans Charbal, CC BY-SA 4.0, via Wikimedia Commons' };
    expect(screenCredit(e)).toBe("Photo: Deans Charbal / CC BY-SA 4.0 / Wikimedia Commons");
    expect(screenCredit({ ...e, author: "The very long name of a department of a government somewhere" }).length).toBeLessThan(90);
  });
  it("marks a quotation that starts mid-sentence", () => {
    expect(spokenWords("Doe: something", '"buying loyalty at any price," said Jane Doe', "NPR").text).toBe("…buying loyalty at any price.");
  });
});

describe("the picture", () => {
  const shot = (id: string, startMs: number, endMs: number) => ({ shot: { id, type: "photo", photoQuery: "x" }, startMs, endMs }) as never;
  const rules = { minEvidenceShare: 0, maxAiShare: 1, maxSameTypeSeconds: 60, shotSeconds: [3, 8] as [number, number], opening: { seconds: 30, average: 3.5, shortest: 1.4 } };
  it("allows quick cuts at the start and not later", () => {
    expect(checkMix([shot("v1", 0, 1600), shot("v2", 1600, 6000)], rules).warnings).toEqual([]);
    expect(checkMix([shot("v1", 40_000, 41_600)], rules).warnings.join()).toMatch(/v1 lasts about 1.6s/);
  });
  it("never opens on an empty sheet", () => {
    const words = "It went on the menu long ago at one price and stayed there until 2024 when they said so".split(" ").map((text, i) => ({ text, frame: i * 12 }));
    const line = { type: "timeline", current: 1, items: [{ date: "Mid-1980s", label: "Combo appears" }, { date: "2024", label: "Confirmed" }] } as unknown as ShotData;
    const cues = planCues(line, words, 270);
    expect(cues[0]).toBeLessThanOrEqual(12);
    expect(cues[1]).toBeGreaterThan(120);
  });
});

describe("photographs", () => {
  const pic = (title: string) => ({ title, fingerprint: title, allowsTvAndLicensing: true, width: 3000, height: 2000 }) as never;
  it("shows a picture once, not its twin right after", () => {
    const used = new Set([sameSubject("Hot dog combo at Costco, Queens.jpg")]);
    expect(usable([pic("Hot dog combo at Costco, Queens 2.jpg"), pic("Food court at Costco, Queens 2.jpg")], used)).toHaveLength(1);
    expect(sameSubject("Costco, October 21 2023.jpg")).not.toBe(sameSubject("Costco, October 21 2024.jpg"));
  });
});

describe("packaging", () => {
  it("keeps a photograph and where its subject is", () => {
    const photo = { file: "assets/photos/v1.jpg", width: 3840, height: 2560, focus: { x: 0.3, y: 0.5 }, subject: 0.4 };
    expect(thumbnailProps({ words: "", display: null, style: "photo", photos: [photo], mark: "circle" }, null, "s", ["pic.jpg"])).toMatchObject({ style: "photo", pics: [{ src: "pic.jpg", focus: { x: 0.3, y: 0.5 }, subject: 0.4 }], mark: "circle" });
  });
  it("needs a real link for a sponsor", () => {
    expect(SponsorSchema.safeParse({ name: "Odoo", line: "Try it", url: "odoo" }).success).toBe(false);
    expect(SponsorSchema.safeParse({ name: "Odoo", line: "Try it", url: "https://example.com/x" }).success).toBe(true);
  });
});
