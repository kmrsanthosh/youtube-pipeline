// The cut: why one picture becomes the next, where, and what the eye and the ear carry across.
import { describe, expect, it } from "vitest";
import { framed, place, seen, zoomFor } from "../render/framing";
import { timelineText } from "../render/shots/TimelineShot";
import { lead } from "../render/timing";
import type { Framing, RenderShot, ShotData } from "../render/types";
import { SR } from "../src/audio/dsp";
import { hush, mixdown } from "../src/audio/mix";
import { makeSfx, WHOOSH_PEAK } from "../src/audio/sfx";
import { formatInsight, formatValue } from "../src/checks/format";
import { cutReport, eyeOf, listRuns, paceProblems, planJoins, planMoves, type CutWord } from "../src/cuts";
import { heldTooLong, HUSH, planSfx } from "../src/direct";
import { asSaid, reportedBy, spokenWords } from "../src/stages/render";
import { markdownToParagraphs, scriptToMarkdown } from "../src/stages/review";
import { musicDrops } from "../src/stages/sound";
import { pauses } from "../src/stages/voice";
import { settleJoins } from "../src/stages/visualplan";

const FPS = 30;
let taken = 0;
/** A different photograph each time, unless it is named. */
const photo = (x = 0.5, src = `p${taken++}.jpg`): ShotData => ({ type: "photo", src, credit: "", aspect: 16 / 9, focus: { x, y: 0.5 }, treatment: "full" });
const footage: ShotData = { type: "footage", src: "f.mp4", credit: "", caption: null };
const number: ShotData = { type: "number", display: "5", label: "" };
const doc: ShotData = { type: "document", title: "t", publisher: "p", before: "", quote: "one two three", after: "" };
const scene: ShotData = { type: "scene", kind: "aisle", items: [], rest: null };
const chapter: ShotData = { type: "chapter", index: 1, title: "x" };

/** Shots end to end, each `[data, frames]`. */
const film = (...list: [ShotData, number][]): RenderShot[] => {
  let at = 0;
  return list.map(([data, durationInFrames], i) => {
    const s: RenderShot = { id: `v${i + 1}`, data, startFrame: at, durationInFrames, heading: null, note: null, sourceTag: null, cues: undefined };
    at += durationInFrames;
    return s;
  });
};
/** A word every ten frames; a new paragraph (and beat, if given) at each of these frames, after a silence. */
const words = (end: number, paragraphs: number[] = [], beats: number[] = []): CutWord[] =>
  Array.from({ length: Math.ceil(end / 10) }, (_, i) => i * 10)
    .filter((f) => ![...paragraphs, ...beats].includes(f + 10))
    .map((start) => ({ start, end: start + 8, paragraph: `p${[...paragraphs, ...beats].filter((p) => p <= start).length}`, beat: beats.filter((p) => p <= start).length }));
const joined = (shots: RenderShot[], w: CutWord[], wishes = {}, opening = 0) => planJoins(shots, w, FPS, wishes, opening).map((enter, i) => ({ ...shots[i]!, enter }));

describe("joins", () => {
  it("cuts hard inside a thought, just before the word, dissolves where the story breathes and tears the paper where a thought ends", () => {
    const s = joined(film([photo(), 150], [footage, 150], [photo(), 150], [photo(), 150], [chapter, 90], [photo(), 150]), words(900, [300], [450]));
    expect(s.map((x) => x.enter.why)).toEqual(["open", "word", "breath", "beat", "chapter", "chapter"]);
    expect(s.map((x) => x.enter.kind)).toEqual(["cut", "cut", "fade", "tear", "tear", "tear"]);
    expect(lead(s[1]!.enter)).toBe(2);
    expect(s.map((x) => x.enter)).toEqual(planJoins(s, words(900, [300], [450]), FPS, {}, 0));
  });
  it("uses the silence before a sentence: the picture comes first, then the voice", () => {
    const w = words(300).filter((x) => x.start !== 140);
    expect(lead(joined(film([photo(), 150], [footage, 150]), w)[1]!.enter)).toBeGreaterThan(3);
  });
  it("doesn't breathe in the opening, and softens a jump from a black stage to white paper", () => {
    expect(joined(film([photo(), 150], [photo(), 150]), words(300, [150]), {}, 30)[1]!.enter.why).toBe("word");
    const soft = joined(film([scene, 150], [doc, 150]), words(300))[1]!.enter;
    expect([soft.why, soft.kind, soft.frames]).toEqual(["soft", "fade", 6]);
  });
  it("softens a night-to-graphic cut and keeps the paper level through a document", () => {
    const shots = joined(film([scene, 150], [number, 150], [doc, 150]), words(450));
    expect(shots.map(s => s.enter.why)).toEqual(["open", "soft", "word"]);
  });
  it("lets one paper leave before the next arrives, so words never lie over words", () => {
    const s = joined(film([number, 150], [doc, 150], [photo(), 150]), words(450, [150, 300]));
    expect(s.map((x) => x.enter.bare ?? false)).toEqual([false, true, false]);
  });
  it("never spends more than a quarter of the shorter shot on a move", () => {
    const s = joined(film([photo(), 150], [photo(), 36], [photo(), 10]), words(200, [150, 180]));
    expect(s[1]!.enter.frames).toBe(9);
    expect(s[2]!.enter.kind).toBe("cut");
    expect(lead(s[2]!.enter)).toBeLessThanOrEqual(2);
  });
  it("finds a list, keeps its cuts hard, and lets one flash through", () => {
    const list = film([number, 150], [photo(), 40], [photo(), 40], [footage, 40], [photo(), 90], [number, 100]);
    expect(listRuns(list, FPS)).toEqual([-1, 0, 0, 0, 0, -1]);
    expect(joined(list, words(500)).map((x) => x.enter.why)).toEqual(["open", "word", "list", "list", "list", "word"]);
    const flash = joined(film([photo(), 150], [photo(), 90], [photo(), 90]), words(400), { v2: { arrives: "flash" }, v3: { arrives: "flash" } });
    expect(flash.map((x) => x.enter.kind)).toEqual(["cut", "flash", "cut"]);
  });
  it("dims the same photograph behind type instead of cutting to it", () => {
    const over: ShotData = { ...number, backdrop: { src: "a.jpg", credit: "", focus: { x: 0.5, y: 0.5 } } } as ShotData;
    const s = planMoves(joined(film([photo(0.5, "a.jpg"), 150], [over, 150]), words(300)), FPS);
    expect(s[1]!.enter!.why).toBe("same");
    expect(s[1]!.framing!.from).toEqual(s[0]!.framing!.to);
  });
});

describe("framing", () => {
  it("always covers the frame, from the first frame of the move to the last", () => {
    for (const aspect of [1.26, 1.5, 16 / 9, 2.4])
      for (const x of [0.05, 0.4, 0.95]) {
        const move: Framing = { from: { x: 0.66, y: 0.4, z: 1.04 }, to: { x: 0.3, y: 0.6, z: 1.2 }, rush: x > 0.5 };
        for (const u of [-0.1, 0, 0.3, 1, 1.4]) {
          const p = framed(aspect, { x, y: 1 - x }, move, u, 150);
          expect(p.left).toBeLessThanOrEqual(1e-6);
          expect(p.top).toBeLessThanOrEqual(1e-6);
          expect(p.left + p.w * p.z).toBeGreaterThanOrEqual(1920 - 1e-6);
          expect(p.top + p.h * p.z).toBeGreaterThanOrEqual(1080 - 1e-6);
        }
      }
  });
  it("knows how close a picture must be for its subject to reach a point", () => {
    const [focus, at] = [{ x: 0.3, y: 0.5 }, { x: 0.45, y: 0.5 }];
    const z = zoomFor(16 / 9, focus, at);
    expect(seen(16 / 9, focus, { ...at, z }).x).toBeCloseTo(0.45, 3);
    expect(place(16 / 9, focus, { ...at, z: z - 0.1 }).left).toBeCloseTo(0, 6);
  });
  it("starts the next picture's subject nearer to where the eye already is", () => {
    const s = joined(film([photo(0.35), 150], [photo(0.6, "b.jpg"), 150]), words(300));
    const [a, b] = planMoves(s, FPS);
    const jump = Math.abs(eyeOf(a!, "out").x - eyeOf(b!, "in").x);
    expect(jump).toBeLessThan(0.6 - 0.35);
    expect(cutReport([a!, b!], FPS).jumps).toEqual([]);
  });
  it("pushes in at one speed whatever a shot's length, and drifts one way until a breath", () => {
    const s = planMoves(joined(film([photo(), 90], [photo(), 240], [photo(), 120], [photo(), 120]), words(600, [], [450])), FPS, {}, "seed");
    const speed = (x: RenderShot) => (x.framing!.to.z / x.framing!.from.z - 1) / ((x.durationInFrames + lead(x.enter)) / FPS);
    expect(speed(s[0]!)).toBeCloseTo(speed(s[1]!), 5);
    expect(s[0]!.drift).toBe(s[2]!.drift);
    expect(s[3]!.drift).toBe(-s[2]!.drift!);
  });
  it("goes back to an earlier picture as close as it was left, and pulls out", () => {
    const s = planMoves(joined(film([photo(0.6), 150], [number, 150], [photo(0.6), 150]), words(500), { v3: { returnsTo: "v1" } }), FPS, { v3: { returnsTo: "v1" } });
    expect(s[2]!.enter!.why).toBe("return");
    expect(s[2]!.framing!.to.z).toBeLessThan(s[2]!.framing!.from.z);
  });
  it("lines up a match in place and size", () => {
    const wish = { v1: { subject: 0.6 }, v2: { arrives: "match" as const, subject: 0.5 } };
    const [a, b] = planMoves(joined(film([photo(), 150], [photo(0.5, "b.jpg"), 150]), words(300), wish), FPS, wish);
    expect(b!.enter!.why).toBe("match");
    expect(0.5 * b!.framing!.from.z).toBeCloseTo(0.6 * a!.framing!.to.z, 3);
  });
  it("leans in on a shot that has said everything, and stops calling it still", () => {
    const [s] = planMoves(film([{ ...number }, 300]).map((x) => ({ ...x, cues: [20] })), FPS);
    expect(s!.hold!.at).toBeGreaterThan(20);
    expect(s!.hold!.by).toBeLessThanOrEqual(0.09);
    const long = { ...s!, durationInFrames: 200 };
    expect(heldTooLong([long], FPS)).toEqual([]);
    expect(heldTooLong([{ ...long, hold: undefined }], FPS)).toHaveLength(1);
    expect(heldTooLong([s!], FPS)).toHaveLength(1); // nine seconds is still too long
  });
});

describe("pace", () => {
  const at = (secs: number[], picture = false) => secs.map((seconds, i) => ({ id: `v${i}`, seconds, atSec: 30 + secs.slice(0, i).reduce((a, b) => a + b, 0), picture }));
  it("notices a stretch cut at one pace, and lets a varied one be", () => {
    expect(paceProblems(at([6, 6, 6.5, 6, 7, 6, 6]))).toHaveLength(1);
    expect(paceProblems(at([6, 3, 9, 2, 7, 4, 10]))).toEqual([]);
  });
  it("wants the last picture of a list to hold", () => {
    expect(paceProblems(at([1.5, 1.5, 1.5, 1.5], true))).toHaveLength(1);
    expect(paceProblems([...at([1.5, 1.5, 1.5, 4], true)])).toEqual([]);
  });
});

describe("sound that follows the cut", () => {
  const insight: ShotData = { type: "insight", inputs: [{ label: "a", display: "1" }, { label: "b", display: "2" }], working: "", result: "50%", label: "" };
  it("rises, stops, and lands on the answer", () => {
    const s = film([insight, 300]).map((x) => ({ ...x, cues: [10, 60, 200] }));
    const [rise, land] = planSfx(s, FPS);
    expect([rise!.kind, land!.kind]).toEqual(["riser", "thump"]);
    expect(land!.atMs).toBeCloseTo((200 / FPS) * 1000, 3);
    expect(rise!.atMs + rise!.seconds! * 1000).toBeCloseTo(land!.atMs - HUSH * 1000, 3);
  });
  it("keeps a list's taps even when a cut is a frame off, and never the same twice running", () => {
    const list = film([number, 150], [photo(), 40], [photo(), 41], [photo(), 39], [photo(), 90], [number, 100]);
    const taps = planSfx(joined(list, words(500)), FPS).filter((e) => e.kind === "tap");
    const gaps = taps.slice(1).map((e, i) => Math.round(e.atMs - taps[i]!.atMs));
    expect(new Set(gaps).size).toBe(1);
    expect(taps.every((e, i) => !i || e.semis !== taps[i - 1]!.semis)).toBe(true);
  });
  it("puts the loudest part of the air where the fall is fastest", () => {
    const zoom = { type: "zoom", layers: [], town: 1, site: 1, outline: null, close: true, places: ["", "", ""], credit: "", clip: null } as ShotData;
    const [e] = planSfx(film([zoom, 240]).map((x) => ({ ...x, cues: [4, 90, 180] })), FPS);
    expect(e!.atMs + e!.seconds! * 1000 * WHOOSH_PEAK).toBeCloseTo((135 / FPS) * 1000, 3);
    const x = makeSfx("whoosh", 3, 2);
    const loud = (a: number, b: number) => x.slice(Math.floor(a * x.length), Math.floor(b * x.length)).reduce((n, v) => n + v * v, 0);
    expect(loud(0.46, 0.66)).toBeGreaterThan(3 * loud(0, 0.2));
  });
  it("leaves an ordinary cut in silence", () => {
    expect(planSfx(joined(film([photo(), 150], [number, 150], [footage, 150]), words(450)), FPS)).toEqual([]);
  });
  it("takes the music right out before the answer and keeps it out while it is read", () => {
    const c = hush(new Float32Array(2000).fill(1), [{ at: 10, stay: 1.8 }], 0.01);
    expect(c[900]).toBe(1);
    expect(Math.max(...c.slice(960, 1170))).toBeLessThan(0.01);
    expect(c[1500]).toBe(1);
    expect(c.every((v, i) => !i || Math.abs(v - c[i - 1]!) < 0.06)).toBe(true); // no click
  });
  it("gives the silence after a landing line to nobody", () => {
    expect(musicDrops([], FPS, [{ at: 20, seconds: 1.5 }])).toEqual([{ at: 20.5, stay: 1.2 }]);
  });
  it("hands back what it mixed in, alone", () => {
    const tone = Float32Array.from({ length: SR * 4 }, (_, i) => 0.2 * Math.sin(i / 20));
    const r = mixdown({ voice: tone, music: [tone.slice(), tone.slice()], speech: [[0, 4]], sfx: [{ atMs: 2000, kind: "thump" }], totalSec: 4, targetLufs: -14, musicUnderLu: -25, musicOpenLu: -19, sfxGainDb: 0, seed: 1, spans: [[0, 1]] });
    expect(r.effects[0].slice(0, SR).every((v) => v === 0)).toBe(true);
    expect(r.effects[0].reduce((a, b) => Math.max(a, b), 0)).toBeGreaterThan(0.05);
    expect(r.score![0].slice(SR * 2).every((v) => v === 0)).toBe(true);
  }, 30_000);
});

describe("silence in the voice", () => {
  const p = (id: string, beat: number, hold?: boolean) => ({ id, beat, text: "word", claims: [], visualOnly: false, ...(hold ? { hold } : {}) });
  it("waits after a line that has to land, four times at most", () => {
    const ctx = { config: { voice: { paragraphGapMs: 450, beatGapMs: 750, chapterGapMs: 2700, holdGapMs: 1500 } }, bible: { kind: "tutorial" }, store: { has: () => false } } as never;
    const gaps = pauses(ctx, { paragraphs: [p("p1", 0, true), p("p2", 0), p("p3", 1), p("p4", 1, true), p("p5", 1, true), p("p6", 1, true), p("p7", 1, true), p("p8", 1)] } as never);
    expect(gaps).toEqual([1500, 450, 750, 1500, 1500, 1500, 450].map((x, i) => (i === 1 ? 750 : i === 2 ? 450 : x)));
  });
  it("survives a round trip through script.md", () => {
    const s = { paragraphs: [p("p1", 0, true), { ...p("p2", 0), visualOnly: true }], cutMemo: [], wordCount: 2, revision: 0 };
    expect(markdownToParagraphs(scriptToMarkdown(s, "T"))).toEqual(s.paragraphs);
  });
});

describe("what the planner may ask for", () => {
  const s = (anchor: string, type: string, startWord: number, o = {}) => ({ id: `v${startWord}`, anchor, type, startWord, arrives: "auto", returnsTo: null, ...o }) as never;
  const w = Array.from({ length: 1000 }, () => ({ text: "w" }));
  it("turns a return into the earlier shot's id, and refuses one that can't be drawn", () => {
    const list = [s("The old shop", "photo", 0), s("a price", "number", 40), s("back at the shop", "photo", 400, { returnsTo: "the old shop" }), s("too soon", "photo", 430, { returnsTo: "a price" })];
    expect(settleJoins(list, w)).toHaveLength(1);
    expect(list.map((x: { returnsTo: string | null }) => x.returnsTo)).toEqual([null, null, "v0", null]);
  });
  it("keeps a match to two photographs, and a flash to one in the film", () => {
    const list = [s("a", "photo", 0, { arrives: "flash" }), s("b", "photo", 9, { arrives: "flash" }), s("c", "photo", 20, { arrives: "match" }), s("d", "number", 30, { arrives: "match" })];
    expect(settleJoins(list, w)).toHaveLength(2);
    expect(list.map((x: { arrives: string }) => x.arrives)).toEqual(["flash", "auto", "match", "auto"]);
  });
});

describe("what is written on the pictures", () => {
  it("gives basis points a unit and keeps a small percentage's second decimal", () => {
    expect(formatValue(190, "basis points")).toBe("190 bps");
    expect(formatValue(0.0095, "percent")).toBe("0.95%");
    expect(formatInsight(0.95, "percent")).toBe("0.95%");
    expect(formatValue(0.41, "share")).toBe("41%");
    expect(formatValue(0.021, "percentage points")).toBe("2.1 pts");
  });
  it("names whoever reported the story, but not twice, and not a company on its own filing", () => {
    expect(reportedBy("Macy's (M) earnings Q3 2024", { publisher: "CNBC", kind: "secondary" })).toBe("CNBC: Macy's (M) earnings Q3 2024");
    expect(reportedBy("CNBC on Macy's", { publisher: "CNBC", kind: "secondary" })).toBe("CNBC on Macy's");
    expect(reportedBy("Macy's 10-K, fiscal 2024", { publisher: "Macy's", kind: "primary" })).toBe("Macy's 10-K, fiscal 2024");
  });
  it("credits the speaker in a transcript, not the site that printed it", () => {
    const call = "Prepared Remarks:\nJane Doe -- Chief Executive Officer\nWe moved too slowly on delivery.\nJohn Roe -- Analyst\nThanks.";
    expect(spokenWords("CEO Jane Doe said they moved too slowly.", "We moved too slowly on delivery.", "The Motley Fool", { speaker: "Jane Doe, Chairman and Chief Executive", document: call }).attribution).toBe("Jane Doe, Chairman and Chief Executive");
    expect(spokenWords("John Roe said they moved too slowly.", "We moved too slowly on delivery.", "The Motley Fool", { speaker: "John Roe", document: call }).attribution).toBe("The Motley Fool");
  });
  it("shows a question as a question", () => {
    expect(asSaid("So why did it last", "So why did it last? Nobody asked.")).toBe("So why did it last?");
    expect(asSaid("It lasted", "It lasted. Nobody asked.")).toBe("It lasted");
  });
  it("sizes a timeline entry to its side of the paper", () => {
    const long = "Macy's reports delivery expense down 80 basis points as a percent of sales. Mitchell credits better allocation and simpler fulfillment across the network.";
    expect(timelineText("February 27, 2024", long, 440, 316).label).toBeLessThan(timelineText("2021", "Fees reach $2.1 billion", 440, 316).label);
    expect(timelineText("February 27, 2024", "x", 440, 316).date * 17 * 0.5).toBeLessThanOrEqual(440.01);
  });
});
