// Google Earth Studio shots: what is asked for, what is accepted back, and that nothing hides Google's credit.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { clipRate } from "../render/shots/ExplainShots";
import { cameraAt, distanceFor, earthProject } from "../src/adapters/earth-project";
import { loadConfig } from "../src/core/config";
import { probeVideo } from "../src/core/media";
import { VideoStore } from "../src/core/store";
import { STAGE_NAMES } from "../src/pipeline";
import { addEarthClip, clipProblem, makeEarthStage, moveFor, frameSequence, outlineKml, skipEarth, sourceList, type EarthTask } from "../src/stages/earth";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "earth-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const config = loadConfig(process.cwd());
const task: EarthTask = { shot: "v4", slug: "costco-seattle", place: "Costco, Seattle", label: "The first warehouse", seconds: 2, lat: 47.5, lon: -122.3, file: "earth/costco-seattle.mp4", ready: false, move: null, ring: 420 };

/** A one-colour picture, so the test needs no image library. */
function plain(w: number, h: number, grey: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(8);
    out.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0, 0);
    return Buffer.concat([out.subarray(0, 4), body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.alloc((w + 1) * h, grey);
  for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}

describe("a zoom made in Google Earth Studio", () => {
  it("is asked for once the narration's timing is known", () => {
    expect(STAGE_NAMES.indexOf("earth")).toBe(STAGE_NAMES.indexOf("voice") + 1);
  });
  it("keeps the site in the middle of the picture all the way down", () => {
    const d = { lat: 47.5, lon: -122.3, ground: 120, frames: 260, fps: 30, townAt: 70, siteAt: 130, wide: 3_600_000, town: 16_000, site: 300 };
    let before = Infinity;
    for (let f = 0; f <= d.frames; f += 5) {
      const c = cameraAt(d, f);
      // Where the middle of the picture meets the ground, in metres from the site.
      const rad = Math.PI / 180;
      const reach = (c.alt - d.ground) * Math.tan(c.tilt * rad);
      const north = (c.lat - d.lat) * rad * 6_371_000 + reach * Math.cos(c.pan * rad);
      const east = (c.lon - d.lon) * rad * 6_371_000 * Math.cos(d.lat * rad) + reach * Math.sin(c.pan * rad);
      expect(Math.hypot(north, east)).toBeLessThan(1);
      const far = (c.alt - d.ground) / Math.cos(c.tilt * rad);
      expect(far).toBeLessThanOrEqual(before + 1e-6); // only ever closer
      before = far;
    }
    expect(before).toBeCloseTo(distanceFor(300) * 0.95, 0);
  });
  it("writes a project Earth Studio opens at the right place", () => {
    const d = { lat: -33.9, lon: 151.2, ground: 20, frames: 241, fps: 30, townAt: 70, siteAt: 130, wide: 1_800_000, town: 16_000, site: 300 };
    const p = earthProject(d, "sydney", { width: 3840, height: 2160 }) as any;
    expect(p.settings).toMatchObject({ name: "sydney", frameRate: 30, duration: 241, dimensions: { width: 3840, height: 2160 } });
    const [lon, lat, alt] = p.scenes[0].attributes[0].attributes[0].attributes;
    const back = (t: any, top: number) => t.keyframes.map((k: any) => t.value.minValueRange + k.value * (top - t.value.minValueRange));
    expect(back(lon, 180)[0]).toBeCloseTo(151.2, 6);
    expect(back(lat, 90)[0]).toBeCloseTo(-33.9, 6);
    expect(alt.keyframes.at(-1).value * 65_117_481).toBeCloseTo(cameraAt(d, 241).alt, 0);
    for (const t of [lon, lat, alt]) {
      expect(t.keyframes[0].time).toBe(0);
      expect(t.keyframes.at(-1).time).toBe(1);
      expect(t.keyframes.length).toBeLessThan(400); // thousands crash the page
    }
  });
  it("lands on the words that name the place, and fits the ring to the building", () => {
    const aerial = { layers: [{ file: "0.jpg", width: 3_600_000 }, { file: "1.jpg", width: 700 }], lat: 47.5, lon: -122.3, outline: [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1]] } as never;
    const m = moveFor(aerial, { startFrame: 500, durationInFrames: 240, pre: 6, cues: [4, 70, 130] }, 30)!;
    expect(m.move).toMatchObject({ townAt: 76, siteAt: 136, frames: 266, site: 392 }); // a 140 m building
    expect(m.ring).toBe(891);
    expect(moveFor({ ...(aerial as object), lat: null } as never, { startFrame: 0, durationInFrames: 240, pre: 0, cues: [4, 70, 130] }, 30)).toBeNull();
    // Rendered to length, it plays frame for frame.
    expect(clipRate((m.move.frames + 1) / 30, 6 + 240 + 16, 30)).toBe(1);
  });
  it("names each imagery provider once", () => {
    expect(sourceList("Landsat / Copernicus, Data SIO, NOAA, NSF, NOAA, Vexcel Imaging US, Inc.\n")).toBe("Landsat / Copernicus, SIO, NOAA, NSF, Vexcel Imaging US Inc.");
  });
  it("draws the outline where the building is, closed", () => {
    const kml = outlineKml("A & B", 47.5, -122.3, [[-50, -50], [50, -50], [50, 50], [-50, 50]]);
    const pts = /<coordinates>\s*([\s\S]*?)\s*<\/coordinates>/.exec(kml)![1]!.split("\n").map((l) => l.split(",").map(Number));
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual(pts[4]);
    expect(pts[0]![1]).toBeGreaterThan(47.5); // up on the screen is north
    expect((pts[0]![1]! - pts[2]![1]!) * 111).toBeCloseTo(0.1, 2); // 100 m
    expect(kml).toContain("A &amp; B");
  });
  it("only takes a clip that fits without cropping Google's credit", () => {
    expect(clipProblem({ width: 3840, height: 2160, seconds: 8 }, 8)).toBeNull();
    expect(clipProblem({ width: 1280, height: 720, seconds: 8 }, 8)).toMatch(/3840 x 2160/);
    expect(clipProblem({ width: 4096, height: 2160, seconds: 8 }, 8)).toMatch(/credit/);
    expect(clipProblem({ width: 3840, height: 2160, seconds: 30 }, 8)).toMatch(/30\.0 seconds/);
  });
  it("runs the clip for the whole shot and no longer", () => {
    for (const [s, frames] of [[8, 240], [7, 240], [10, 240]] as const) expect((frames / 30) * clipRate(s, frames, 30)).toBeLessThanOrEqual(s);
  });
  it("turns a folder of frames into film, and notices a missing one", async () => {
    const dir = path.join(root, "render 100%", "footage");
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < 60; i++) fs.writeFileSync(path.join(dir, `zoom_${String(i).padStart(3, "0")}.png`), plain(1920, 1080, i * 4));
    expect(frameSequence(path.dirname(dir))).toMatchObject({ start: 0, count: 60 });
    const store = VideoStore.create(root, "t", null);
    skipEarth(store, [task]);
    const v = await addEarthClip({ store, config }, task, path.dirname(dir));
    expect(v).toMatchObject({ width: 1920, height: 1080 });
    expect(v.seconds).toBeCloseTo(2, 1);
    expect(store.readJson("earth/skipped.json")).toEqual([]); // a clip undoes an earlier skip
    // Google's own .mp4 is kept as it is.
    const again = { ...task, file: "earth/copy.mp4", slug: "copy" };
    await addEarthClip({ store, config }, again, store.path(task.file));
    expect((await probeVideo(store.path(again.file))).seconds).toBeCloseTo(2, 1);
    // A refused clip leaves the good one alone.
    await expect(addEarthClip({ store, config }, { ...task, seconds: 9 }, store.path(again.file))).rejects.toThrow(/seconds/);
    expect(store.has(task.file)).toBe(true);
    fs.rmSync(path.join(dir, "zoom_030.png"));
    expect(() => frameSequence(dir)).toThrow(/missing 1 frame/);
  }, 60_000);
  it("never holds up a film without zooms", async () => {
    const store = VideoStore.create(root, "none", null);
    store.writeJson("shots.json", { shots: [{ id: "v1", type: "photo" }] });
    expect(await makeEarthStage(() => null).run({ store, config } as never)).toMatchObject({ status: "done" });
    expect(store.readJson("earth/index.json")).toEqual({});
  });
});
