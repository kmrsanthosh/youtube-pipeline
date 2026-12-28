// The pictures of a Short: when they change, what they may show, and how the end runs into the beginning.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pictureUrl } from "../src/adapters/aerial";
import { bestFile } from "../src/adapters/stock-video";
import { lookWords } from "../src/checks/look";
import { captionPhrases, closingFrom, lookId, lookProblems, PACE, phraseIn, shotFaults, timeLook, type LookRules } from "../src/checks/short-look";
import { loadConfig } from "../src/core/config";
import { loadPrompt } from "../src/core/prompts";
import { locate, shapeOf } from "../src/data/gazetteer";
import type { ShortShot } from "../src/schemas";
import { mapView, shortProps, shortSfx, type Made, type Spoken } from "../src/stages/short-look";

const ROOT = path.resolve(import.meta.dirname, "..");
const NONE: ShortShot = { segment: "s1", anchor: "", kind: "photo", scene: null, film: null, focus: null, photoQuery: "a cart", caption: null, places: [], close: null, paper: null, compare: [], figure: null, label: null, move: "in", enter: "cut" };
const shot = (segment: string, anchor: string, more: Partial<ShortShot> = {}): ShortShot => ({ ...NONE, segment, anchor, ...more });
const listed = (...s: ShortShot[]) => s.map((x, i) => ({ id: lookId(1, i), shot: x }));
/** Half a second a word. */
const say = (parts: [string, string][]) => parts.flatMap(([paragraph, text]) => text.split(" ").map((w) => ({ paragraph, text: w }))).map((w, i) => ({ ...w, startMs: i * 500, endMs: i * 500 + 450 }));

const LONG = say([["s1", "A robot vacuum drove into the wall again and again."], ["s2", "Its maker owed $3.3 billion, and nobody knew it yet."], ["s3", "So who was going to end up with the robot?"]]);
const claims = new Map([
  ["c1", { text: "It owed $3.3 billion.", quote: "liabilities of $3.3 billion", value: 3.3, unit: "USD billions" }],
  ["c2", { text: "It once sold for $4.9 billion.", quote: "$4.9 billion", value: 4.9, unit: "USD billions" }],
  ["c3", { text: "It is a business.", quote: "We are a membership business that happens to sell groceries.", value: null }],
  ["c4", { text: "A fifth left.", quote: "20%", value: 0.2, unit: "percent" }],
]);
const rules = (more: Partial<LookRules> = {}): LookRules => ({ claims, own: [], film: new Set(["v4"]), scenes: 0, segments: ["s1", "s2", "s3"], ...more });

describe("a Short's pictures in time", () => {
  const shots = listed(shot("s1", "A robot vacuum"), shot("s1", "drove into"), shot("s1", "again and again."), shot("s2", "Its maker owed"), shot("s2", "and nobody knew"), shot("s3", "So who was"));
  it("changes on the word, a moment early, and leaves the end to the opening", () => {
    const end = LONG.at(-1)!.endMs + 380;
    const t = timeLook(shots, LONG, end);
    expect(t.map((s) => s.startMs)).toEqual([0, 1410, 3410, 4910, 7410, 9910]);
    for (const [i, s] of t.entries()) if (i) expect(t[i - 1]!.endMs).toBe(s.startMs);
    expect(t.at(-1)!.endMs).toBe(closingFrom(LONG, end) - 90);
    expect(end - closingFrom(LONG, end)).toBeGreaterThan(1800);
  });
  it("lets a picture run on when the next one is missing", () => {
    const t = timeLook(shots.filter((s) => s.id !== "S1-02"), LONG, 15_000);
    expect(t[0]).toMatchObject({ id: "S1-01", startMs: 0, endMs: 3410 });
  });
  it("asks for more pictures, and for one at every segment", () => {
    const few = listed(shot("s1", "A robot vacuum"), shot("s3", "So who was"));
    const p = lookProblems(few, [{ name: "long", shots: timeLook(few, LONG, 15_000) }], LONG, rules()).rules.join(" | ");
    expect(p).toMatch(/segment s2 has no picture/);
    expect(p).toMatch(new RegExp(`may stay ${PACE.average}: add`));
    expect(p).toMatch(/and 5 is the most/);
    expect(lookProblems(shots, [{ name: "long", shots: timeLook(shots, LONG, 15_000) }], LONG, rules())).toEqual({ broken: new Map(), rules: [] });
    expect(lookProblems(shots, [], LONG, rules({ scenes: 6 })).rules.join()).toMatch(/only 0 3D scenes/);
  });
  it("refuses what isn't true or can't be shown", () => {
    const why = (m: Partial<ShortShot>) => shotFaults(shot("s2", "Its maker owed", m), rules());
    expect(why({})).toBeNull();
    expect(why({ figure: { claim: "c1", label: "owed" } })).toBeNull();
    expect(why({ figure: { claim: "c3", label: "owed" } })).toMatch(/claim with a number/);
    expect(why({ figure: { claim: "c1", label: "owed to 47 banks" } })).toMatch(/47/);
    expect(why({ label: "Since 1987" })).toMatch(/1987/);
    expect(why({ kind: "film", film: "v9" })).toMatch(/not one of the film's/);
    expect(why({ kind: "film", film: "v4" })).toBeNull();
    expect(why({ kind: "paper", paper: { claim: "c3", words: "a membership business" } })).toBeNull();
    expect(why({ kind: "paper", paper: { claim: "c3", words: "a grocery business" } })).toMatch(/not in the quote/);
    expect(why({ kind: "compare", compare: [{ claim: "c1", label: "Debt" }, { claim: "c2", label: "Price" }] })).toBeNull();
    expect(why({ kind: "compare", compare: [{ claim: "c1", label: "Debt" }, { claim: "c4", label: "Left" }] })).toMatch(/same kind/);
    expect(why({ kind: "map", places: [{ name: "Shenzhen", region: null, country: "China", label: null }] })).toBeNull();
    expect(why({ kind: "map", places: [{ name: "Xyzzyville", region: null, country: "China", label: null }] })).toMatch(/can't find Xyzzyville/);
    expect(why({ kind: "scene" })).toMatch(/no 3D scenes/);
    expect(lookProblems(listed(shot("s2", "words nobody says")), [], LONG, rules()).broken.get("S1-01")).toMatch(/not in segment/);
  });
  it("finds marked words whatever their quotation marks look like", () => {
    expect(phraseIn("He said “we won\u2019t  sell” twice.", "we won't sell")).toMatchObject({ phrase: "we won't sell", after: "\" twice." });
  });
});

describe("a Short, frame by frame", () => {
  const ctx = { config: loadConfig(ROOT), store: { id: "x" } } as never;
  const dossier = { claims: [...claims].map(([id, c]) => ({ id, ...c })) } as never;
  const cut: Spoken = { name: "youtube", words: LONG, totalMs: LONG.at(-1)!.endMs };
  const photo: Made = { picture: { kind: "photo", src: "a.jpg", aspect: 1.5, focus: { x: 0.5, y: 0.5 } }, credit: "Photo: Ann / CC BY", files: [], entries: [] };
  const shots = listed(shot("s1", "A robot vacuum", { move: "left" }), shot("s1", "again and again."), shot("s2", "Its maker owed", { figure: { claim: "c1", label: "owed" }, enter: "rush" }), shot("s3", "So who was"));
  const build = (first: Made) => shortProps(ctx, 1, cut, { shots, made: new Map(shots.map((s, i) => [s.id, i ? photo : first])) }, dossier, "a.wav");
  it("fills every frame, lands figures on the word, and ends where it began", () => {
    const p = build({ ...photo, picture: { kind: "scene", src: "s.mp4", frames: 110 } });
    expect(p.shots.map((s) => s.startFrame)).toEqual([0, ...p.shots.slice(0, -1).map((s) => s.startFrame + s.durationInFrames)]);
    const last = p.shots.at(-1)!;
    expect(last.startFrame + last.durationInFrames).toBe(p.durationInFrames);
    expect(last).toMatchObject({ back: true, picture: { kind: "scene", src: "s.mp4" }, figure: null, label: null });
    expect(p.shots[0]!.move).toBe("in"); // a pan would not come back to the same picture
    const f = p.shots[2]!;
    expect(f.figure).toMatchObject({ display: "$3.3B", label: "owed" });
    const word = LONG.find((w) => w.text === "$3.3")!;
    expect(Math.abs(f.startFrame + f.figure!.at - Math.round(word.startMs * 0.03))).toBeLessThanOrEqual(1);
    expect(p.pointer).toMatch(/link below/);
    expect(shortProps(ctx, 1, { ...cut, name: "long" }, { shots, made: new Map(shots.map((s) => [s.id, photo])) }, dossier, "a.wav").pointer).toBeNull();
    expect(shortSfx(p).map((e) => e.kind)).toEqual(["whoosh", "thump"]);
  });
  it("doesn't play a film clip backwards: the end leads up to the opening", () => {
    const p = build({ ...photo, picture: { kind: "footage", src: "f.mp4", aspect: 1.78, focus: { x: 0.5, y: 0.5 }, frames: 400 } });
    const [first, last] = [p.shots[0]!.picture, p.shots.at(-1)!.picture];
    if (first.kind !== "footage" || last.kind !== "footage") throw new Error("not footage");
    expect(last.start).toBe(0);
    expect(first.start).toBe(last.frames);
  });
  it("keeps captions to one short line", () => {
    const lines = captionPhrases(LONG).map((l) => l.map((w) => w.text).join(" "));
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(24);
    expect(lines.some((l) => l.includes("$3.3 billion"))).toBe(true);
    expect(lines.join(" ")).toBe(LONG.map((w) => w.text).join(" "));
  });
});

describe("upright pictures", () => {
  it("falls from space onto the place, its outline whole", () => {
    const at = locate("Bedford", "Massachusetts", "United States") ?? locate("Boston", "Massachusetts", "United States")!;
    const v = mapView([at], [{ name: "Boston", region: "Massachusetts", country: "United States", label: null }], "region");
    expect(v.shape).toEqual({ atlas: "us", name: "Massachusetts" });
    expect(v.from).toBeGreaterThan(v.to * 3);
    expect(v.widths[0]).toBeGreaterThan(v.from);
    expect(v.widths.at(-1)).toBeGreaterThan(v.to);
    const us = shapeOf("United States of America", false)!;
    expect(us.west).toBeGreaterThan(-14.2e6); // the mainland: no Alaska, no Hawaii
    const two = mapView([locate("Boston", "Massachusetts", "United States")!, locate("Shenzhen", null, "China")!], [{ name: "Boston", region: null, country: "United States", label: null }, { name: "Shenzhen", region: null, country: "China", label: null }], null);
    expect(two.shape).toBeNull();
  });
  it("asks for satellite pictures in the shape of a phone", () => {
    const q = new URL(pictureUrl(-71, 42, 500_000, false, [1440, 2560])).searchParams;
    const [w, s, e, n] = q.get("BBOX")!.split(",").map(Number) as [number, number, number, number];
    expect((n - s) / (e - w)).toBeCloseTo(16 / 9, 2);
  });
  it("takes an upright film, or a wide one that is large enough", () => {
    expect(bestFile([{ width: 1080, height: 1920 }, { width: 1440, height: 2560 }, { width: 540, height: 960 }], true)).toMatchObject({ width: 1080 });
    expect(bestFile([{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }], true)).toMatchObject({ width: 3840 });
  });
  it("fills in every blank of the planner's prompt", () => {
    const names = ["longest", "average", "words", "scenes", "staged", "moments", "pictures", "claims"];
    expect(loadPrompt(ROOT, "shorts-pictures", { ...Object.fromEntries(names.map((n) => [n, "x"])), ...lookWords("paper") }).text).not.toMatch(/\{\{/);
  });
});
