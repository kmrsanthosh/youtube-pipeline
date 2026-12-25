import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { labelSlots } from "../render/shots/ModelScene";
import { pennies } from "../render/shots/SceneShots";
import { type Wanted, foundFor, keepFound, searchesFor, slugOf, wantedList } from "../src/core/wanted";
import { OwnFootage, OwnPhotos, bestFile } from "../src/adapters/stock-video";
import { presence } from "../src/audio/mix";
import { keyStatus, loadKeys, saveKey } from "../src/core/env";
import { ffmpeg } from "../src/core/media";
import { applySettings, demoWouldOverwrite } from "../src/core/settings";
import { planCues } from "../src/direct";
import { tenths } from "../src/stages/render";
import { musicSpans } from "../src/stages/sound";
import { sceneProblem, splitParts } from "../src/stages/visualplan";

const claim = (id: string, value: number | null, unit: string | null) => ({ id, value, unit, text: id, kind: "number", source: "S1", quote: "q" });
const dossier = { claims: [claim("gross", 0.1109, "fraction of net sales"), claim("costs", 0.0915, "fraction of net sales"), claim("income", 11685, "USD millions"), claim("fees", 5907, "USD millions"), claim("renew", 0.923, "share"), claim("none", null, null)] } as never;
const part = (c: string, reads: "takes" | "leaves" | null = null, label = "A label") => ({ claim: c, label, reads });

/** A plain grey PNG: the bundled ffmpeg has no test pattern to film. */
function png(w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8; // 8-bit greyscale
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.alloc((w + 1) * h, 90))), chunk("IEND", Buffer.alloc(0))]);
}

describe("animated scenes", () => {
  it("takes a dollar apart from published percentages, and the cents shown add up", () => {
    const s = splitParts([{ reads: "leaves", share: 0.1109 }, { reads: "takes", share: 0.0915 }])!;
    expect(s.taken[0]).toBeCloseTo(88.91);
    expect(s.rest).toBeCloseTo(1.94);
    const shown = tenths([...s.taken, s.rest]);
    expect(shown.reduce((n, x) => n + x, 0)).toBeCloseTo(100, 9);
    const coins = pennies([...s.taken, s.rest]);
    expect(coins.reduce((n, x) => n + x, 0)).toBe(100);
    expect(coins).toEqual([89, 9, 2]);
    expect(splitParts([{ reads: "takes", share: 0.7 }, { reads: "takes", share: 0.6 }])).toBeNull();
  });
  it("refuses a scene its claims can't carry", () => {
    const p = (kind: string, parts: unknown[], rest: string | null = null) => sceneProblem({ kind, parts, rest, of: "net sales" } as never, dossier);
    expect(p("split", [part("gross", "leaves"), part("costs", "takes")], "What it keeps")).toBeNull();
    expect(p("split", [part("gross", "leaves")])).toMatch(/rest/);
    expect(p("subtract", [part("income"), part("fees")], "Everything else")).toBeNull();
    expect(p("subtract", [part("fees"), part("income")], "Everything else")).toMatch(/larger/);
    expect(p("stacks", [part("income"), part("renew")])).toMatch(/compare/);
    expect(p("crowd", [part("income")])).toMatch(/percentage/);
    expect(p("gate", [part("none")])).toMatch(/number claim/);
    expect(p("aisle", [])).toBeNull();
  });
  it("lights only pieces the model has, each stated by a claim, in one currency", () => {
    const d = { claims: [claim("land", 8169, "USD millions"), claim("walls", 22202, "USD millions"), claim("kit", 1500000, "GBP"), { ...claim("own", null, null), kind: "fact" }] } as never;
    const p = (parts: [string, string | null, string?][], subject: string | null = "restaurant") =>
      sceneProblem({ kind: "model", subject, rest: null, of: null, parts: parts.map(([c, piece, label = "A label"]) => ({ claim: c, piece, label, reads: null })) } as never, d);
    expect(p([["land", "land"], ["walls", "building"], ["own", "equipment"]])).toBeNull(); // a fact needs no figure
    expect(p([["land", "land"]], null)).toMatch(/subject/);
    expect(p([])).toMatch(/1 to 4/);
    expect(p([["nowhere", "land"]])).toMatch(/claim/);
    expect(p([["land", null]])).toMatch(/piece/);
    expect(p([["land", "stock"]])).toMatch(/piece/); // a restaurant has no shelves
    expect(p([["land", "land"], ["walls", "land"]])).toMatch(/once/);
    expect(p([["land", "land"], ["kit", "equipment"]])).toMatch(/currency/);
  });
  it("keeps a model's labels apart and on the screen", () => {
    const h = [120, 160, 90, 120];
    for (const want of [[300, 310, 320, 330], [900, 905, 910, 1000], [0, 10, 500, 505]]) {
      const y = labelSlots(want, h, 215, 915);
      const order = [0, 1, 2, 3].sort((a, b) => y[a]! - y[b]!);
      expect(order).toEqual([0, 1, 2, 3]);
      expect(y[order[0]!]!).toBeGreaterThanOrEqual(215);
      expect(y[3]! + h[3]!).toBeLessThanOrEqual(915);
      for (let i = 1; i < 4; i++) expect(y[i]! - (y[i - 1]! + h[i - 1]!)).toBeGreaterThanOrEqual(33.9);
    }
  });
  it("lights a model's pieces in the order they are named", () => {
    const x = (label: string, display: string, piece: string) => ({ label, display, value: 1, highlight: false, piece });
    const words = "The franchisee buys the kitchen and the company keeps the land underneath it all".split(" ").map((text, i) => ({ text, frame: i * 10 }));
    const c = planCues({ type: "scene", kind: "model", subject: "restaurant", rest: null, items: [x("The kitchen", "", "equipment"), x("The land", "", "land")] } as never, words, 210);
    expect(c[0]).toBeGreaterThanOrEqual(30); // a breath before "kitchen", at 40
    expect(c[0]).toBeLessThanOrEqual(40);
    expect(c[1]).toBeGreaterThanOrEqual(90);
  });
  it("moves each pile as it is named, with time to travel", () => {
    const x = (label: string, display: string, value: number) => ({ label, display, value, highlight: false });
    const words = "After paying for the goods and the running costs it kept under two cents".split(" ").map((text, i) => ({ text, frame: i * 9 }));
    const c = planCues({ type: "scene", kind: "split", items: [x("Paying for the goods", "88.9¢", 88.9), x("Running costs", "9.2¢", 9.2)], rest: x("What it kept", "1.9¢", 1.9) }, words, 240);
    expect(c).toHaveLength(3);
    expect(c[1]! - c[0]!).toBeGreaterThanOrEqual(24);
    expect(c[2]! - c[1]!).toBeGreaterThanOrEqual(24);
    expect(c[2]).toBeLessThanOrEqual(198);
  });
});

describe("music that knows when to stop", () => {
  it("plays under the opening, the turns, the reveal and the end, and rests in between", () => {
    const s = musicSpans(18, [120], [200], 400);
    expect(s).toEqual([[0, 21], [117, 131], [191, 214], [376, 405]]);
    const p = presence(s, 40_100, 0.01);
    expect(p[500]).toBe(1);
    expect(p[6000]).toBe(0);
    expect(p[12_300]).toBeGreaterThan(0.9);
    expect(musicSpans(18, [30], [], 400)[0]).toEqual([0, 41]); // two moments close together are one
  });
});

describe("stock film", () => {
  it("reads keys from .env, and lets the terminal win", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "env-"));
    const file = path.join(dir, ".env");
    fs.writeFileSync(file, "HP_TEST_A=file\nHP_TEST_B=file\n");
    process.env.HP_TEST_B = "terminal";
    loadKeys(file);
    expect([process.env.HP_TEST_A, process.env.HP_TEST_B]).toEqual(["file", "terminal"]);
    delete process.env.HP_TEST_A;
    delete process.env.HP_TEST_B;
    expect(() => loadKeys(path.join(dir, "missing"))).not.toThrow();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it("fetches the smallest version that fills the frame", () => {
    const v = (width: number, height: number) => ({ width, height });
    expect(bestFile([v(3840, 2160), v(1280, 720), v(1920, 1080), v(1080, 1920)])).toEqual(v(1920, 1080));
    expect(bestFile([v(1280, 720), v(960, 540)])).toEqual(v(1280, 720));
  });
  it("saves one key, keeps the rest of the file, and refuses anything that isn't a key", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "env-"));
    const file = path.join(dir, ".env");
    fs.writeFileSync(file, "# mine\r\nPEXELS_API_KEY=old-old-old\r\nOTHER=kept\r\n");
    saveKey("PEXELS_API_KEY", " new-new-new ", file);
    expect(fs.readFileSync(file, "utf8")).toBe("# mine\nPEXELS_API_KEY=new-new-new\nOTHER=kept\n");
    expect(keyStatus(file).PEXELS_API_KEY).toBe(true);
    expect(() => saveKey("PEXELS_API_KEY", "bad\nPATH=evil", file)).toThrow(/look like a key/);
    expect(() => saveKey("PATH", "something-long", file)).toThrow(/unknown/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it("finds your own clips by what their names say", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "own-"));
    const still = path.join(dir, "frame.png");
    fs.writeFileSync(still, png(640, 360));
    await ffmpeg(["-loop", "1", "-framerate", "10", "-t", "1", "-i", still, "-pix_fmt", "yuv420p", path.join(dir, "shoppers-pushing-carts.mp4")]);
    const own = new OwnFootage(dir);
    const [hit] = await own.search("shopper pushing cart");
    expect(hit).toMatchObject({ title: "shoppers pushing carts", width: 640, previewUrl: expect.stringMatching(/^data:image\/png/), fingerprint: "own:shoppers-pushing-carts.mp4" });
    expect(await own.search("oil tanker")).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it("finds your own photographs the same way, with the credit you noted", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "own-"));
    fs.writeFileSync(path.join(dir, "macys-store-front.png"), png(640, 360));
    fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify([{ file: "macys-store-front.png", title: "Macy's store front", author: "Ann Lee", license: "Burst license" }]));
    const own = new OwnPhotos(dir);
    const [hit] = await own.search("macy's store");
    expect(hit).toMatchObject({ author: "Ann Lee", license: "Burst license", width: 640, height: 360, fingerprint: "own-photo:macys-store-front.png", previewUrl: expect.stringMatching(/^data:image\/png/) });
    await own.download(hit!, path.join(dir, "out", "a.png"));
    expect(fs.existsSync(path.join(dir, "out", "a.png"))).toBe(true);
    expect(await own.search("oil tanker")).toEqual([]);
    expect(await new OwnPhotos(path.join(dir, "none")).search("macy's store")).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const ups: Wanted = { shot: "v3", atMs: 65_000, query: "UPS truck, parked", narration: "The parcels went out.", caption: "A delivery truck", film: true, slug: slugOf("UPS truck, parked") };
  it("keeps a picture found by hand under a name the next search matches, with its licence", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "found-"));
    const dirs = { photos: path.join(dir, "photos"), footage: path.join(dir, "footage") };
    const temp = path.join(dir, "download.png");
    fs.writeFileSync(temp, png(1920, 1080));
    expect(foundFor(ups, dirs.photos, dirs.footage)).toBeNull();
    expect(keepFound(temp, "png", ups, "burst", dirs)).toBe("ups-truck-parked.png");
    expect(foundFor(ups, dirs.photos, dirs.footage)).toBe("ups-truck-parked.png");
    const [hit] = await new OwnPhotos(dirs.photos).search(ups.query);
    expect(hit).toMatchObject({ license: "Burst license", width: 1920, pageUrl: expect.stringContaining("burst.shopify.com") });
    keepFound(temp, "png", ups, "own", dirs);
    expect(JSON.parse(fs.readFileSync(path.join(dirs.photos, "index.json"), "utf8"))).toHaveLength(1);
    for (const [ext, w, site] of [["gif", ups, "burst"], ["mp4", ups, "mixkit"], ["png", ups, "constructor"], ["mp4", { ...ups, film: false }, "mixkit"]] as const) expect(() => keepFound(temp, ext, w, site, dirs)).toThrow();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it("offers film sites only where the plan wanted film, and those first", () => {
    expect(searchesFor(ups).map((s) => s.id)).toEqual(["adobe", "mixkit", "burst", "stocksnap", "picjumbo"]);
    expect(searchesFor({ ...ups, film: false }).map((s) => s.id)).not.toContain("mixkit");
  });
  it("lists the pictures no library had, with searches to open and the name to save them under", () => {
    const md = wantedList([ups], "film-1");
    for (const part of ["About 1:05", "library/photos/ups-truck-parked.jpg", "library/footage/ups-truck-parked.mp4", "q=UPS%20truck%2C%20parked", "rerun film-1 --from assets"]) expect(md).toContain(part);
    expect(wantedList([], "film-1")).toContain("None");
  });
});

describe("control panel settings", () => {
  const config = "budgets:\n  perVideoUsd: 20        # stops here\nsound:\n  music: auto\n  musicWhere: moments\n  musicUnderLu: -25   # quiet\n  sfx: true\n";
  it("changes only the value asked for, and only to something sensible", () => {
    expect(applySettings(config, { musicUnderLu: -30, sfx: true })).toBe(config.replace("-25 ", "-30 "));
    expect(applySettings(config, { perVideoUsd: 30 })).toBe(config.replace("20 ", "30 "));
    for (const bad of [{ perVideoUsd: 9999 }, { music: "loud" }, { constructor: 1 }, { sfx: "yes" }]) expect(() => applySettings(config, bad)).toThrow(/isn't allowed/);
  });
  it("never lets demo mode write over work done by a real model", () => {
    expect(demoWouldOverwrite("run", true, [{ usd: 0 }, { usd: 0.4 }])).toBe(true);
    expect(demoWouldOverwrite("run", true, [{ usd: 0 }])).toBe(false);
    expect(demoWouldOverwrite("run", false, [{ usd: 0.4 }])).toBe(false);
    expect(demoWouldOverwrite("status", true, [{ usd: 0.4 }])).toBe(false);
  });
});
