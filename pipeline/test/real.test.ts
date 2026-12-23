// Real pictures: planning around what the archives hold, showing original pages, and the limits
// that keep a film from turning into clip art.
import { describe, expect, it, vi } from "vitest";
import { filmSeconds, passageAbout } from "../src/adapters/internet-archive";
import { breaths } from "../src/adapters/kokoro";
import { checkMix, isReal } from "../src/checks/visual";
import { CombinedSearch, OpenverseSearch } from "../src/adapters/openverse";
import { closest } from "../src/stages/assets";
import { describeHoldings, remembering } from "../src/stages/archive";
import type { ImageCandidate } from "../src/ports/assets";
import type { Shot } from "../src/schemas";

const RULES = { minEvidenceShare: 0, maxAiShare: 1, maxSameTypeSeconds: 20, shotSeconds: [3, 8] as [number, number], minRealShare: 0.45, maxCutouts: 2 };
const film = (...types: [string, (string | null)?][]) => types.map(([type, photoQuery = null], i) => ({ shot: { id: `s${i}`, type, photoQuery } as unknown as Shot, startMs: i * 5000, endMs: (i + 1) * 5000 }));

describe("the mix", () => {
  it("asks for more real pictures when a film is mostly drawn", () => {
    const mix = checkMix(film(["chart"], ["statement"], ["number"], ["photo"]), RULES);
    expect(mix.realShare).toBeCloseTo(0.25);
    expect(mix.problems.join()).toMatch(/real pictures fill 25%/);
  });
  it("counts type set over a photograph as real, and type on paper as not", () => {
    expect(isReal({ type: "number", photoQuery: "warehouse aisle" } as Shot)).toBe(true);
    expect(isReal({ type: "number", photoQuery: null } as Shot)).toBe(false);
  });
  it("limits drawn objects", () => {
    expect(checkMix(film(["cutout"], ["photo"], ["cutout"], ["photo"], ["cutout"]), RULES).problems.join()).toMatch(/3 cutout shots/);
    expect(checkMix(film(["cutout"], ["photo"], ["photo"], ["cutout"]), RULES).problems).toEqual([]);
  });
  it("lets photographs follow one another, as a sequence", () => {
    expect(checkMix(film(["photo"], ["photo"], ["photo"], ["photo"], ["photo"]), RULES).problems).toEqual([]);
    expect(checkMix(film(["photo"], ["chart"], ["chart"], ["photo"], ["photo"]), RULES).problems.join()).toMatch(/in a row/);
  });
});

describe("the archives", () => {
  const c = (title: string, width = 4000, height = 3000) => ({ title, width, height, fingerprint: title }) as ImageCandidate;
  it("answers from the scouting trip, and asks only new questions", async () => {
    const asked: string[] = [];
    const archive = { search: async (q: string) => (asked.push(q), [c("new")]) };
    const a = remembering(archive, { "costco interior": [c("known")] })!;
    expect((await a.search("Costco  Interior")) as ImageCandidate[]).toMatchObject([{ title: "known" }]);
    expect((await a.search("gas station")) as ImageCandidate[]).toMatchObject([{ title: "new" }]);
    expect(asked).toEqual(["gas station"]);
  });
  it("looks first at the pictures that match what the editor hoped to see", () => {
    const list = [c("Costco parking lot"), c("Upright menu", 2000, 3000), c("Hot dog and soda at the food court"), c("Costco sign", 1400, 1000)];
    expect(closest(list, "A hot dog and a soda").map((x) => x.title)[0]).toBe("Hot dog and soda at the food court");
    expect(closest(list, "").map((x) => x.title).slice(0, 2)).toEqual(["Costco parking lot", "Hot dog and soda at the food court"]); // wide and large before the rest
  });
  it("opens a collection in the archive that has it, and downloads from there", async () => {
    const got: string[] = [];
    const part = (name: string, has: boolean) => ({ name, search: async () => [], collections: async () => (has ? [{ name: "Costco food courts", files: 28 }] : []), collection: async () => (has ? [c("tray")] : []), download: async () => void got.push(name) });
    const all = new CombinedSearch([part("a", false), part("b", true)]);
    expect(await all.collections("Costco")).toHaveLength(1);
    await all.download((await all.collection("Costco food courts"))[0]!, "x.jpg");
    expect(got).toEqual(["b"]);
  });
  it("leaves an archive alone once it asks to slow down", async () => {
    const get = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 429 }));
    const o = new OpenverseSearch("test");
    await expect(o.search("costco")).rejects.toThrow(/429/);
    expect(await o.search("costco again")).toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
    get.mockRestore();
  });
  it("lists what was found, and leaves out what wasn't", () => {
    const text = describeHoldings({ photos: { "costco interior": [c("Aisle.jpg"), c("Tower.jpg", 2000, 3000)], unicorn: [] }, films: {} });
    expect(text).toBe('photo "costco interior": Aisle; Tower (upright)');
  });
  it("reads film lengths and finds the part of a shot list that matters", () => {
    expect(filmSeconds("13:40")).toBe(820);
    expect(filmSeconds("754.2")).toBeCloseTo(754.2);
    const long = `${"An industrial film about farming. ".repeat(20)}Interior of supermarket with shoppers.${" More fields.".repeat(20)}`;
    expect(passageAbout(long, ["supermarket"])).toContain("Interior of supermarket with shoppers");
    expect(passageAbout(long, ["zebra"]).length).toBeLessThanOrEqual(340);
  });
});

describe("the local voice", () => {
  it("splits long text at sentences without losing a word", () => {
    const text = 'It costs $1.50. "It has not moved." In 1985 it cost the same, 1.5 dollars. '.repeat(8).trim();
    const parts = breaths(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(" ")).toBe(text);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThan(270);
  });
});
