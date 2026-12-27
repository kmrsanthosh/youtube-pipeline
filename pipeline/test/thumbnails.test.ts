// Titles and thumbnails: which pairs are kept, what the judge may correct, and where things land in the frame.
import { describe, expect, it } from "vitest";
import { framePicture, headlineRows, tagCorner } from "../render/Thumbnail";
import { choosePairs, corrected, echoes, type ThumbSpec } from "../src/stages/thumbnails";
import { discoveryScore, testTrio } from "../src/stages/package";

const ranked = [{ title: "The Employee Who Hid $151 Million From Macy's", thumbnail: 2 }, { title: "Why Macy's Had to Recount Everything", thumbnail: 1 }, { title: "What Was the Macy's Employee Hiding?", thumbnail: 3 }, { title: "Macy's Had a Very Good Christmas", thumbnail: 1 }];
const thumbs = [{ words: "MISSING" }, { words: "NOBODY NOTICED" }, { words: "MACY'S EMPLOYEE" }, { words: "" }];
const look = (thumbnail: number, score: number, misleads: string | null = null) => ({ thumbnail, score, misleads, sees: "", question: "", readable: true, oneThing: true, fix: null });

describe("choosing title and thumbnail pairs", () => {
  it("keeps the judge's pairs, in its order", () => {
    const pairs = [{ title: 2, thumbnail: 4, why: "" }, { title: 1, thumbnail: 1, why: "" }, { title: 4, thumbnail: 2, why: "" }];
    expect(choosePairs(ranked, thumbs, { looks: [], pairs })).toEqual([{ title: ranked[1]!.title, thumb: 3 }, { title: ranked[0]!.title, thumb: 0 }, { title: ranked[3]!.title, thumb: 1 }]);
  });
  it("puts the best title with the picture made for it when nobody could look", () => {
    const p = choosePairs(ranked, thumbs, null);
    expect(p[0]).toEqual({ title: ranked[0]!.title, thumb: 1 });
    expect(p).toHaveLength(3);
    expect(new Set(p.map((x) => x.thumb)).size).toBe(3);
  });
  it("refuses a picture that misleads or repeats its title, and one used twice", () => {
    const p = choosePairs(ranked, thumbs, { looks: [look(1, 9, "accuses a person"), look(2, 4), look(3, 6), look(4, 8)], pairs: [{ title: 1, thumbnail: 1, why: "" }, { title: 3, thumbnail: 3, why: "" }, { title: 1, thumbnail: 4, why: "" }, { title: 2, thumbnail: 4, why: "" }] });
    expect(p[0]).toEqual({ title: ranked[0]!.title, thumb: 3 });
    expect(p.some((x) => x.thumb === 0)).toBe(false);
    expect(p.some((x) => x.title === ranked[2]!.title && x.thumb === 2)).toBe(false);
  });
  it("gives fewer pairs rather than a bad one", () => {
    expect(choosePairs(ranked, thumbs.slice(0, 1), { looks: [look(1, 9, "wrong shop")], pairs: [] })).toEqual([]);
    expect(choosePairs(ranked, thumbs.slice(0, 1), null)).toHaveLength(1);
  });
  it("ignores numbers the judge made up", () => {
    expect(choosePairs(ranked, thumbs, { looks: [], pairs: [{ title: 99, thumbnail: 1, why: "" }, { title: 1, thumbnail: 42, why: "" }] })).toHaveLength(3);
  });
  it("knows when words only repeat the title", () => {
    expect(echoes("Macy's employee", "What Was the Macy's Employee Hiding?")).toBe(true);
    expect(echoes("FRAUD?", "What Was the Macy's Employee Hiding?")).toBe(false);
    expect(echoes("", "Anything")).toBe(false);
  });
});

describe("the judge's corrections", () => {
  const spec: ThumbSpec = { words: "MISSING", display: "$151M", style: "photo", label: "HERE", mark: "none", spotlight: false, photos: [{ file: "a.jpg", width: 2000, height: 1500, focus: { x: 0.5, y: 0.5 }, subject: 0.5 }] };
  const none = { words: null, dropFigure: false, dropLabel: false, mark: null, type: null, spotlight: null, subject: null };
  it("takes what is allowed and leaves new facts out", () => {
    expect(corrected(spec, { ...none, words: "GONE", dropLabel: true, mark: "arrow" as const }, [])).toMatchObject({ words: "GONE", label: null, mark: "arrow", display: "$151M" });
    expect(corrected(spec, { ...none, words: "900 STORES GONE" }, [])).toBeNull(); // a figure from nowhere
    expect(corrected(spec, { ...none, words: "far too many words for this" }, [])).toBeNull();
    expect(corrected(spec, null, [])).toBeNull();
    expect(corrected(spec, none, [])).toBeNull();
  });
  it("moves the crop, inside the picture", () => {
    expect(corrected(spec, { ...none, subject: { x: 1.4, y: 0.2, height: 0.3, width: 0.5 } }, [])!.photos![0]).toMatchObject({ focus: { x: 0.95, y: 0.2 }, subject: 0.3 });
  });
});

describe("the headline", () => {
  it("fits the frame, and takes a second line only when the type gets clearly larger", () => {
    expect(headlineRows("FRAUD?").rows).toEqual(["FRAUD?"]);
    expect(headlineRows("They priced us out").rows.length).toBeLessThanOrEqual(2);
    expect(headlineRows("Customers had finally had enough").rows).toHaveLength(2);
    expect(headlineRows("").rows).toEqual([]);
    for (const w of ["GONE", "NOBODY NOTICED", "SHE TOOK $53 MILLION HOME"]) expect(headlineRows(w).size).toBeGreaterThan(110);
  });
});

describe("the frame", () => {
  it("makes a small subject large, never shows past the picture's edge, and spares small files", () => {
    const f = framePicture({ width: 3840, height: 2560, focus: { x: 0.25, y: 0.5 }, subject: 0.25 }, 1280, 720, 0.68, 0.64, 0.44);
    expect(f.tall / 720).toBeGreaterThan(0.6);
    for (const p of [f, framePicture({ width: 3840, height: 2560, focus: { x: 0.02, y: 0.98 }, subject: 0.1 }, 1280, 720, 0.68, 0.64, 0.44)]) {
      expect(p.left).toBeLessThanOrEqual(0);
      expect(p.top).toBeLessThanOrEqual(0);
      expect(p.left + p.width).toBeGreaterThanOrEqual(1279.9);
      expect(p.top + p.height).toBeGreaterThanOrEqual(719.9);
    }
    expect(framePicture({ width: 1024, height: 768, focus: { x: 0.5, y: 0.5 }, subject: 0.05 }, 1280, 720, 0.68, 0.5, 0.5).width / 1024).toBeLessThanOrEqual(1.5);
  });
  it("fits a wide subject across the frame instead of cutting its name", () => {
    const sign = { width: 3840, height: 2560, focus: { x: 0.5, y: 0.3 }, subject: 0.12, wide: 0.6 };
    const f = framePicture(sign, 1280, 720, 0.68, 0.5, 0.44);
    expect(f.wide).toBeLessThanOrEqual(0.85 * 1280);
    expect(f.cx - f.wide / 2).toBeGreaterThanOrEqual(0);
    expect(f.cx + f.wide / 2).toBeLessThanOrEqual(1280);
  });
  it("keeps the words off the subject and out of the corner YouTube writes on", () => {
    expect(tagCorner(800, 300)).toBe("bottom-left");
    expect(tagCorner(300, 560)).not.toBe("bottom-left");
    expect(tagCorner(640, 240, 1000, 330)).toBe("bottom-left"); // a wide name across the top half
    for (let x = 0; x <= 1280; x += 160) for (let y = 0; y <= 720; y += 90) expect(tagCorner(x, y)).not.toBe("bottom-right");
  });
});

describe("ranking titles", () => {
  it("no longer marks down a title for its figure or its length alone", () => {
    expect(discoveryScore("The Employee Who Hid $151 Million From Macy's", ["Macy's"], "macy's employee hid 151 million")).toBe(5);
    expect(discoveryScore("Macy's Lost Money", ["Macy's"], "why macy's failed")).toBe(2);
  });
  it("can put more than three different titles before the judge", () => {
    expect(testTrio(ranked.map((r) => ({ title: r.title, shape: "x" })), 8)).toHaveLength(4);
  });
});
