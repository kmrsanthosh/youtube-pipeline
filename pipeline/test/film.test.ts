// The film craft: when things appear, what is heard, how it is mixed, and what gets repaired.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lead, statementLines } from "../render/timing";
import type { RenderShot, ShotData } from "../render/types";
import { SR, limit, lufs, readWav, rng, truePeak, writeWav } from "../src/audio/dsp";
import { master } from "../src/audio/mix";
import { arc, composeScore } from "../src/audio/score";
import { downloadTo } from "../src/adapters/wikimedia";
import { locate } from "../src/data/gazetteer";
import { chapterCards, planCues, planEnter, planSfx } from "../src/direct";
import { imageSize } from "../src/stages/assets";
import { planFixes } from "../src/stages/storyboard";

const say = (text: string, step = 12) => text.split(" ").map((t, i) => ({ text: t, frame: i * step }));
const bar = (label: string, value: number, display: string) => ({ label, value, display, highlight: false });

describe("direction", () => {
  it("puts each bar on the word that names it, whatever the bar order", () => {
    const d: ShotData = { type: "chart", kind: "bar", unit: "USD", bars: [bar("Operating income", 4.9e9, "$4.9B"), bar("Membership fees", 3.3e9, "$3.3B")] } as ShotData;
    const words = say("Fees brought in $3.3 billion last year while the whole company made $4.9 billion before tax and interest and so on");
    const [income, fees] = planCues(d, words, 300);
    expect(fees!).toBeLessThan(income!);
    expect(Math.abs(fees! - 3 * 12)).toBeLessThan(10);
    expect(Math.abs(income! - 12 * 12)).toBeLessThan(10);
  });
  it("doesn't take one year for another", () => {
    const item = (date: string, label: string) => ({ date, label, highlight: false });
    const d = { type: "timeline", items: [item("2021", "Fees reach $2.1 billion"), item("2024-09", "First fee increase since 2017")] } as unknown as ShotData;
    const words = say("In September 2024 the basic fee went from $60 to $65, the first increase since 2017.", 18);
    const [a, b] = planCues(d, words, 300);
    expect(a!).toBeLessThan(b!);
    expect(b!).toBeLessThan(50); // on "2024", not on "2017" at the end
  });
  it("never shows an answer before its inputs, and always inside the shot", () => {
    const d = { type: "insight", inputs: [{ label: "Fees", display: "$3.3B" }, { label: "Income", display: "$4.9B" }], result: "67%" } as unknown as ShotData;
    const c = planCues(d, say("that is 67% of it because fees were $3.3 billion against income of $4.9 billion"), 260);
    expect(c[2]!).toBeGreaterThan(Math.max(c[0]!, c[1]!));
    expect(Math.max(...c)).toBeLessThan(260);
  });
  it("breaks a statement where the voice breathes", () => {
    expect(statementLines("The club came first. The groceries were the bait.").map((r) => r.join(" "))).toContain("The club came first.");
    expect(statementLines("Not from selling anything. From letting people in.").some((r) => /\. \w/.test(r.join(" ")))).toBe(false);
    expect(statementLines("Not from selling anything. From letting people in.").map((r) => r.join(" "))).toEqual(["Not from selling anything.", "From letting people in."]);
    expect(statementLines("a very large waiting room.")).toHaveLength(2); // alone, it can be big
    const long = "one two three four five six seven eight nine ten eleven twelve";
    expect(statementLines(long).flat().join(" ")).toBe(long);
  });
  it("gives cards to chapters, but not to the opening or to two close together", () => {
    const para = (id: string, beat: number, n: number) => ({ id, beat, text: "word ".repeat(n).trim(), claims: [], visualOnly: [] }) as never;
    const cards = chapterCards([{ title: "Open", beatIndex: 0 }, { title: "Middle", beatIndex: 1 }, { title: "Too soon", beatIndex: 2 }], [para("p1", 0, 100), para("p2", 1, 20), para("p3", 2, 100)]);
    expect(cards.map((c) => c.title)).toEqual(["Middle"]);
  });
  it("is the same every time, starts on a cut, and gives every move room before the shot", () => {
    const shots = Array.from({ length: 12 }, (_, i) => ({ id: `v${i}`, durationInFrames: 150, data: { type: "number", display: "1", label: "x" } as ShotData }));
    const a = planEnter(shots, "s");
    expect(a).toEqual(planEnter(shots, "s"));
    expect(a[0]!.kind).toBe("cut");
    expect(a.some((e) => e.kind !== "cut")).toBe(true);
    expect(a.every((e) => (e.kind === "cut" ? lead(e) === 0 : lead(e) > 0))).toBe(true);
  });
  it("dissolves between shots, never for more than a quarter of the shorter one", () => {
    const data = { type: "number", display: "1", label: "x" } as ShotData;
    const e = planEnter([150, 150, 40, 12].map((durationInFrames, i) => ({ id: `v${i}`, durationInFrames, data })), "s");
    expect(e.map((x) => x.frames)).toEqual([0, 15, 10, 0]);
    expect(new Set(e.slice(1, 3).map((x) => x.kind))).toEqual(new Set(["fade"]));
  });
  it("sounds land in time order, on what is seen", () => {
    const shots = [{ id: "v1", startFrame: 30, durationInFrames: 120, heading: null, note: null, sourceTag: null, cues: [60], data: { type: "document", title: "t", publisher: "p", before: "", quote: "q", after: "" } }, { id: "v2", startFrame: 150, durationInFrames: 90, heading: null, note: null, sourceTag: "S", cues: [10], data: { type: "number", display: "612", label: "x" } }] as RenderShot[];
    expect(planSfx(shots, 30).map((e) => [e.kind, e.atMs])).toEqual([["marker", 3000]]); // a number needs no thump
  });
});

describe("sound", () => {
  const sine = (gain: number, sec = 3) => Float32Array.from({ length: SR * sec }, (_, i) => gain * Math.sin((2 * Math.PI * 997 * i) / SR));
  it("measures loudness as the standard does", () => {
    // BS.1770: a 997 Hz sine at 0 dBFS in one channel reads -3.01 LUFS.
    expect(lufs([sine(1)])).toBeCloseTo(-3.01, 1);
    expect(lufs([sine(0.1)])).toBeCloseTo(-23.01, 1);
  });
  it("limits peaks and still reaches the target", () => {
    const r = rng(1);
    const x = Float32Array.from({ length: SR * 4 }, (_, i) => (r() - 0.5) * 0.2 + (i % 24000 < 20 ? 0.9 : 0));
    limit([x], -3);
    expect(20 * Math.log10(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))).toBeLessThan(-2.99);
    expect(master([x], -14).truePeak).toBeLessThanOrEqual(-1.49); // clicks between samples are caught too
    const y = sine(0.05);
    const m = master([y], -14);
    expect(m.lufs).toBeCloseTo(-14, 0);
    expect(m.truePeak).toBeLessThan(-1.4);
  });
  it("round-trips a WAV file", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wav-")), "a.wav");
    const x = sine(0.5, 0.1);
    writeWav(file, [x, x]);
    const back = readWav(file);
    expect([back.rate, back.channels.length, back.channels[0]!.length]).toEqual([SR, 2, x.length]);
    expect(Math.abs(back.channels[0]![1234]! - x[1234]!)).toBeLessThan(0.001);
  });
  it("composes the same score from the same seed, and another from another", () => {
    const s = arc([0], 8);
    const a = composeScore(s, 8, 5);
    const b = composeScore(s, 8, 5);
    const c = composeScore(s, 8, 6);
    const diff = (p: Float32Array, q: Float32Array) => p.reduce((n, v, i) => n + Math.abs(v - (q[i] ?? 0)), 0);
    expect(diff(a[0], b[0])).toBe(0);
    expect(diff(a[0], c[0])).toBeGreaterThan(1);
    expect(a[0].every(Number.isFinite)).toBe(true);
  }, 30_000);
});

describe("places", () => {
  it("finds cities, states and countries, and prefers the named region", () => {
    const pdx = locate("Portland", "Maine", "United States")!;
    expect([Math.round(pdx.lat), Math.round(pdx.lon)]).toEqual([44, -70]);
    expect(locate("Texas", null, "United States")!.region).toBe("Texas");
    expect(locate("Japan", null, "Japan")!.region).toBe("Japan");
    expect(Math.round(locate("Osaka", null, "Japan")!.lat)).toBe(35);
    expect(locate("Nowhereville", null, "United States")).toBeNull();
  });
});

describe("storyboard repairs", () => {
  const p = (shot: string, fix: string, severity = "warn", heading: string | null = null) => ({ shot, fix, severity, heading, problem: "x" }) as never;
  it("applies safe repairs and refuses a heading with a new number", () => {
    const heads = new Map<string, string | null>([["v1", "Fees passed profit in 2019, at last"], ["v2", "Fees passed profit in 2019, at last"]]);
    const f = planFixes([p("v1", "shorten_heading", "warn", "Fees passed profit in 2019"), p("v2", "shorten_heading", "warn", "Up 80% in 2019"), p("v3", "drop_note")], heads, 1);
    expect(f.v1).toEqual({ heading: "Fees passed profit in 2019" });
    expect(f.v2).toEqual({ dropHeading: true });
    expect(f.v3).toEqual({ dropNote: true });
  });
  it("drops only blocked shots, and only so many", () => {
    const f = planFixes([p("a", "drop_shot"), p("b", "drop_shot", "block"), p("c", "drop_shot", "block")], new Map(), 1);
    expect(f).toEqual({ b: { drop: true } });
  });
});

describe("archive files", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reads PNG dimensions from the header", () => {
    const png = fs.readFileSync(path.resolve(__dirname, "../render/textures/grain.png"));
    expect(imageSize(png)).toEqual({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });
    expect(imageSize(Buffer.from("not an image at all, just text"))).toBeNull();
  });
  it("waits when asked to slow down, then downloads", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429, headers: { "retry-after": "2" } }))
      .mockResolvedValueOnce(new Response("film", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dl-")), "f");
    const done = downloadTo("https://example.org/f", file, "test/0.1", 1000);
    await vi.advanceTimersByTimeAsync(2500);
    vi.useRealTimers();
    await done;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fs.readFileSync(file, "utf8")).toBe("film");
  });
});
