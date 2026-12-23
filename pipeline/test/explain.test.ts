// The four shots and the topic and title rules that came out of the explainer channel study.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { joints } from "../render/shots/DoodleShot";
import { productBox, tableLayout, tagLayout, viewWidth } from "../render/shots/ExplainShots";
import { FLOOR } from "../render/shots/layout";
import { elementCount } from "../render/timing";
import type { ShotData } from "../render/types";
import { chooseSite, footprint, kmApart, pictureUrl, widths, type Hit } from "../src/adapters/aerial";
import { evenCents } from "../src/checks/format";
import { doodleProblem, placesIn, siteProblem, tableProblem, tagsProblem } from "../src/checks/shots";
import { loadConfig } from "../src/core/config";
import { VideoStore } from "../src/core/store";
import { planCues } from "../src/direct";
import type { Dossier, Outline, Script } from "../src/schemas";
import { makeAssetsStage } from "../src/stages/assets";
import { shotData, sourcesTag } from "../src/stages/render";
import { expectedValue } from "../src/stages/scout";
import { buildPlan } from "../src/stages/visualplan";

const claim = (id: string, value: number | null, unit: string | null, text = id, source = "S1") => ({ id, value, unit, text, kind: "number", source, quote: text, speaker: null });
const dossier = {
  topic: "Pizza",
  claims: [
    claim("d19", 6.1, "thousand stores", "Domino's had 6,100 stores in 2019", "S1"), claim("d25", 7.09, "thousand stores", "Domino's had 7,090 stores in 2025", "S1"),
    claim("h19", 7.4, "thousand stores", "Pizza Hut had 7,400 stores in 2019", "S2"), claim("h25", 6.7, "thousand stores", "Pizza Hut had 6,700 stores in 2025", "S2"),
    claim("p19", 3.1, "thousand stores", "Papa John's had 3,100 stores in 2019", "S3"), claim("p25", 3.23, "thousand stores", "Papa John's had 3,230 stores in 2025", "S3"),
    claim("price", 3, "USD", "A can sells for $3.00"), claim("cost", 0.09, "USD", "A can costs $0.09 to make"), claim("words", null, null, "no number"),
  ],
  sources: [{ id: "S1", title: "10-K", publisher: "Domino's Pizza, Inc." }, { id: "S2", title: "10-K", publisher: "Yum! Brands (SEC filing)" }, { id: "S3", title: "10-K", publisher: "Papa John's" }],
  dataSeries: [], timeline: [],
} as unknown as Dossier;
const row = (name: string, ...claims: string[]) => ({ name, claims });
const ranking = { kind: "ranking" as const, columns: ["2019", "2025"], rows: [row("Domino's", "d19", "d25"), row("Pizza Hut", "h19", "h25"), row("Papa John's", "p19", "p25")] };

describe("the comparison table", () => {
  it("takes a full table and works out who overtook whom", () => {
    expect(tableProblem(ranking, dossier)).toBeNull();
    expect(placesIn([6.1, 7.4, 3.1])).toEqual([1, 0, 2]);
    expect(placesIn([7.09, 6.7, 3.23])).toEqual([0, 1, 2]);
  });
  it("won't put a figure beside the wrong company", () => {
    const rows = [row("Domino's", "h25"), row("Pizza Hut", "d25"), row("Papa John's", "p25")];
    expect(tableProblem({ kind: "compare", columns: ["Stores, 2025"], rows }, dossier)).toMatch(/h25 is about Pizza Hut, not Domino's/);
  });
  it("refuses gaps, mixed units and a ranking where nothing moves", () => {
    expect(tableProblem({ ...ranking, rows: [row("Domino's", "d19"), ...ranking.rows.slice(1)] }, dossier)).toMatch(/one claim for each column/);
    expect(tableProblem({ kind: "compare", columns: ["Stores"], rows: [row("Domino's", "d25"), row("A can", "price")] }, dossier)).toMatch(/can't compare/);
    expect(tableProblem({ kind: "compare", columns: ["Stores"], rows: [row("Domino's", "d25"), row("Other", "words")] }, dossier)).toMatch(/number claim/);
    const still = { ...ranking, rows: ranking.rows.map((r) => ({ ...r })), columns: ["2019", "2025"] };
    const flat = { ...dossier, claims: dossier.claims.map((c) => (c.id === "d25" ? { ...c, value: 6.2 } : c)) } as Dossier;
    expect(tableProblem(still, flat)).toMatch(/nothing changes places/);
  });
  it("fits any number of rows above the source line", () => {
    for (const n of [2, 3, 4, 5, 6]) for (const h of [true, false]) {
      const L = tableLayout(n, h);
      expect(L.y + L.h).toBeLessThanOrEqual(FLOOR + 5);
      expect(L.rh).toBeGreaterThan(80);
    }
  });
  it("names every company the figures come from", () => {
    expect(sourcesTag(dossier, ["d25", "h25", "p25"])).toBe("Domino's Pizza / Yum! Brands / Papa John's");
    expect(sourcesTag(dossier, ["d25", "h25", "p25"], 20)).toBe("3 sources, listed in the description");
  });
});

describe("price tags", () => {
  it("needs a number on every tag", () => {
    expect(tagsProblem([{ claim: "price", label: "what you pay" }, { claim: "cost", label: "what it costs" }], dossier)).toBeNull();
    expect(tagsProblem([{ claim: "words", label: "x" }], dossier)).toMatch(/number claim/);
    expect(tagsProblem([], dossier)).toMatch(/1 to 3/);
  });
  it("keeps the product clear of its tags wherever it is in the photograph", () => {
    for (const aspect of [1.25, 1.5, 16 / 9, 2.2]) for (const x of [0.1, 0.35, 0.5, 0.65, 0.9]) for (const n of [1, 2, 3]) {
      const side = x >= 0.5 ? "left" : "right";
      const b = productBox(aspect, { x, y: 0.5 }, side);
      expect([b.left <= 0, b.top <= 0, b.left + b.w >= 1919.9, b.top + b.h >= 1079.9]).toEqual([true, true, true, true]); // no bare edge
      for (const t of tagLayout(n, side)) {
        expect(side === "left" ? b.x - (t.x + t.w) : t.x - b.x).toBeGreaterThan(20);
        expect(t.y + t.h).toBeLessThan(FLOOR);
      }
    }
  });
});

it("figures shown together agree on cents", () => {
  expect(evenCents(["$3", "$0.09"])).toEqual(["$3.00", "$0.09"]);
  expect(evenCents(["$1.50", "245M", "£2", "12", "$4.9B"])).toEqual(["$1.50", "245M", "£2.00", "12", "$4.9B"]);
  expect(evenCents(["$3", "$65"])).toEqual(["$3", "$65"]);
  expect(evenCents(["2.25", "$3"])).toEqual(["2.25", "$3"]); // 2.25 visits aren't cents
});

describe("the zoom", () => {
  const hit = (name: string, lat: number, lon: number, o: Partial<Hit> = {}): Hit => ({ name, lat: String(lat), lon: String(lon), display_name: `${name}, Seattle, Washington, United States`, category: "shop", type: "wholesale", address: { country_code: "us" }, ...o });
  const at = { name: "Costco", town: "Seattle", region: "Washington", country: "United States" };
  it("finds the building, not its petrol station", () => {
    const got = chooseSite(at, [hit("Costco", 47.5624, -122.3299, { category: "amenity", type: "fuel" }), hit("Costco", 47.5655, -122.3303)]);
    expect("hit" in got && got.hit.type).toBe("wholesale");
  });
  it("won't guess between two branches, look in another town, or show a home", () => {
    expect(chooseSite(at, [hit("Costco", 47.5655, -122.3303), hit("Costco", 47.7, -122.34)])).toMatchObject({ why: expect.stringMatching(/more than one/) });
    expect(chooseSite(at, [hit("Costco", 45.5, -122.6)])).toMatchObject({ why: expect.stringMatching(/in or near Seattle/) });
    expect(chooseSite({ ...at, name: "12 Elm Street" }, [hit("", 47.56, -122.33, { category: "building", type: "house" })])).toMatchObject({ why: expect.stringMatching(/home/) });
    expect(chooseSite(at, [])).toHaveProperty("why");
  });
  it("measures a building on the ground", () => {
    const d = 0.001;
    const f = footprint(hit("x", 47.5, -122, { geojson: { type: "Polygon", coordinates: [[[-122, 47.5], [-122 + d, 47.5], [-122 + d, 47.5 + d], [-122, 47.5 + d], [-122, 47.5]]] } }));
    const across = Math.max(...f.outline!.map((p) => p[0])) - Math.min(...f.outline!.map((p) => p[0]));
    expect(across).toBeCloseTo(kmApart({ lat: 47.5, lon: -122 }, { lat: 47.5, lon: -122 + d }) * 1000, -0.5);
  });
  it("uses only public-domain pictures", () => {
    for (const w of [3e6, 3e5, 3e4, 600]) for (const us of [true, false]) expect(new URL(pictureUrl(13, 47, w, us)).hostname).toMatch(/\.nationalmap\.gov$|\.nasa\.gov$/);
  });
  it("only ever moves in, and always has a picture that fills the frame", () => {
    for (const [wide, town, site] of [[3_600_000, 16_000, 730], [1_800_000, 90_000, 24_000]] as const) {
      const layers = widths(wide, site).map((width) => ({ src: "", width }));
      let last = Infinity;
      for (let f = 0; f <= 240; f++) {
        const w = viewWidth({ layers, town, site }, f, 80, 150, 240);
        expect(w).toBeLessThanOrEqual(last * 1.0001);
        last = w;
        // The sharpest picture that covers the frame is never blown up more than about three times.
        expect(Math.min(...layers.map((l) => l.width / w).filter((k) => k >= 1))).toBeLessThan(3.4);
      }
      expect(last).toBeLessThan(site);
    }
  });
  it("arrives at each place as it is named, in order", () => {
    const d = { type: "zoom", layers: [], town: 1, site: 1, outline: null, close: true, places: ["Washington, United States", "Seattle", "The first warehouse"], credit: "", clip: null } as ShotData;
    const say = (t: string, step: number) => t.split(" ").map((text, i) => ({ text, frame: i * step }));
    const c = planCues(d, say("It starts south of downtown Seattle in a warehouse that nobody would ever look at twice today", 14), 240);
    expect(c[1]).toBe(70);
    expect(c[2]! - c[1]!).toBeGreaterThanOrEqual(39);
    for (const dur of [90, 150, 240]) {
      const x = planCues(d, [], dur);
      expect(x).toHaveLength(elementCount(d));
      expect([x[0]! < x[1]!, x[1]! < x[2]!, x[2]! < dur]).toEqual([true, true, true]);
    }
  });
  it("needs a town and a short label", () => {
    expect(siteProblem({ ...at, label: "The first warehouse" })).toBeNull();
    expect(siteProblem({ ...at, town: " ", label: "x" })).toMatch(/town/);
  });
});

describe("the drawn joke", () => {
  const fig = (o = {}) => ({ who: "person" as const, pose: "shrug" as const, holds: null, label: "a shopper", says: null, ...o });
  it("never names anyone or lets two speak", () => {
    expect(doodleProblem({ figures: [fig()], caption: "It buys you nothing." })).toBeNull();
    expect(doodleProblem({ figures: [fig({ label: "Jim Sinegal" })], caption: "x" })).toMatch(/names someone/);
    expect(doodleProblem({ figures: [fig({ says: "Hello" }), fig({ says: "Hi" })], caption: "x" })).toMatch(/one figure/);
    expect(doodleProblem({ figures: [], caption: "x" })).toMatch(/1 to 3/);
  });
  it("keeps something held up out of the speech bubble's way", () => {
    expect(joints("cheer", true).right.at(-1)![1]).toBeGreaterThan(joints("cheer", true).head[1]);
  });
});

describe("in the shot list", () => {
  const { config } = { config: loadConfig(process.cwd()) };
  const text = Array.from({ length: 60 }, (_, i) => `word${i} and then some more words follow here`).join(". ");
  const script = { paragraphs: [{ id: "p1", beat: 0, text, claims: ["price", "cost"], visualOnly: false }] } as unknown as Script;
  const outline = { computedInsight: { inputs: [], result: 1, resultUnit: "USD", expression: "", question: "" } } as unknown as Outline;
  const draft = (anchor: string, type: string, o = {}) => ({ paragraph: "p1", anchor, type, heading: null, claims: [], labels: [], series: [], timelineItems: [], highlight: null, photoQuery: null, caption: null, text: null, emphasis: null, places: [], route: false, nodes: [], links: [], change: null, things: [], scene: null, table: null, tags: [], site: null, doodle: null, note: null, ...o }) as never;
  const joke = { figures: [{ who: "person", pose: "shrug", holds: null, label: null, says: null }], caption: "It buys you nothing." };
  const plan = (...d: never[]) => buildPlan({ config }, d, script, dossier, outline);
  it("accepts all four and carries their claims", () => {
    const r = plan(
      draft("word0 and then", "pricetag", { photoQuery: "Red Bull can", tags: [{ claim: "price", label: "what you pay" }, { claim: "cost", label: "what it costs" }] }),
      draft("word20 and then", "table", { table: ranking }),
      draft("word30 and then", "doodle", { doodle: joke }),
      draft("word40 and then", "zoom", { site: { name: "Costco", town: "Seattle", region: "Washington", country: "United States", label: "The first warehouse" } }),
    );
    expect(r.errors).toEqual([]);
    expect(r.shots[0]!.claims).toEqual(["price", "cost"]);
    expect(r.shots[1]!.claims).toHaveLength(6);
    expect(r.pacing.join()).not.toMatch(/joke/);
    const store = {} as never;
    expect(shotData({ store }, r.shots[0]!, dossier, new Map())).toMatchObject({ type: "pricetag", tags: [{ display: "$3.00" }, { display: "$0.09" }] });
    expect(shotData({ store }, { ...r.shots[1]!, highlight: "Pizza Hut" }, dossier, new Map())).toMatchObject({ type: "table", rows: [{ highlight: false }, { highlight: true }, { highlight: false }] });
  });
  it("allows one joke, not at the start, not at the end, with no invented figures", () => {
    expect(plan(draft("word30 and then", "doodle", { doodle: joke }), draft("word40 and then", "doodle", { doodle: joke })).errors.join()).toMatch(/one drawn joke/);
    expect(plan(draft("word0 and then", "doodle", { doodle: joke }), draft("word40 and then", "photo", { photoQuery: "x" })).pacing.join()).toMatch(/first 30 seconds/);
    expect(plan(draft("word0 and then", "photo", { photoQuery: "x" }), draft("word40 and then", "doodle", { doodle: joke })).pacing.join()).toMatch(/ends on the drawn joke/);
    expect(plan(draft("word30 and then", "doodle", { doodle: { ...joke, caption: "Total: $312.40" } })).errors.join()).toMatch(/312/);
  });
});

describe("when a picture can't be had", () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const base = { paragraph: "p1", anchor: "word0", startWord: 0, heading: null, claims: [], labels: [], series: [], timelineItems: [], highlight: null, photoQuery: null, caption: null, text: null, emphasis: null, places: [], route: false, nodes: [], links: [], change: null, things: [], scene: null, table: null, tags: [], site: null, doodle: null, note: null, assets: [] };
  const site = { name: "Costco", town: "Seattle", region: "Washington", country: "United States", label: "The first warehouse" };
  const run = async (shot: object, camera: unknown) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "explain-"));
    dirs.push(root);
    const store = VideoStore.create(root, "t", null);
    const files: Record<string, unknown> = { "visualplan.json": { shots: [{ id: "v1", ...base, ...shot }] }, "dossier.json": dossier, "script.json": { paragraphs: [{ id: "p1", beat: 0, text: "word0 and then some more words follow here", claims: [], visualOnly: false }] } };
    const real = store.read.bind(store);
    store.read = ((f: string, s: never) => files[f] ?? real(f, s)) as never;
    await makeAssetsStage(() => null, undefined, undefined, () => camera as never).run({ root: process.cwd(), dataRoot: root, config: loadConfig(process.cwd()), store, notesFor: () => [], history: () => [] } as never);
    store.read = real as never;
    return { shots: (store.readJson("shots.json") as any).shots, ledger: store.readJson("assets/ledger.json") as unknown };
  };
  it("shows the town on the printed map when the site can't be placed, or the service is down", async () => {
    for (const camera of [null, { capture: async () => { throw new Error("503"); } }]) {
      const { shots } = await run({ type: "zoom", site }, camera);
      expect(shots[0]).toMatchObject({ type: "map", places: [{ name: "Seattle", label: "The first warehouse" }] });
    }
  });
  it("keeps the pictures and credits them when it can", async () => {
    const camera = { capture: async (_: unknown, dir: string) => {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "a0.jpg"), "x");
      return { layers: [{ file: "a0.jpg", width: 3e6 }], town: 16000, site: 700, outline: null, close: true, credit: "Imagery: USGS", sourceUrl: "https://www.openstreetmap.org/way/1", attribution: "Imagery: USGS. Place: OpenStreetMap contributors (ODbL)", license: "Public domain" };
    } };
    const { shots, ledger } = await run({ type: "zoom", site }, camera);
    expect(shots[0]).toMatchObject({ type: "zoom", aerial: { layers: [{ file: "assets/aerial/v1/a0.jpg" }] } });
    expect(JSON.stringify(ledger)).toMatch(/OpenStreetMap contributors/);
  });
  it("lays the price tags on the desk when there is no photograph", async () => {
    const { shots } = await run({ type: "pricetag", photoQuery: "Red Bull can", tags: [{ claim: "price", label: "x" }] }, null);
    expect(shots[0]).toMatchObject({ type: "pricetag", assets: ["render-v1"] });
  });
});

describe("topics", () => {
  const topic = (o = {}) => ({ demand: 6, storyPull: 6, everyday: 5, trouble: 5, competition: 6, tier1Appeal: 7, advertiserValue: 7, adSafety: 9, sponsorFit: 6, durability: 7, primarySources: 7, legalSafety: 8, productionEase: 6, ...o });
  it("prefers everyday things, and more so when they are in trouble", () => {
    const plain = expectedValue(topic({ everyday: 2, trouble: 2 }));
    const known = expectedValue(topic({ everyday: 9, trouble: 2 }));
    expect(known).toBeGreaterThan(plain);
    expect(expectedValue(topic({ everyday: 9, trouble: 8 }))).toBeGreaterThan(known);
  });
  it("doesn't let that rescue a subject nobody watches", () => {
    expect(expectedValue(topic({ everyday: 10, trouble: 10, demand: 1, storyPull: 2 }))).toBeLessThan(expectedValue(topic({ demand: 8, storyPull: 8 })));
  });
});
