// Keeping to the free archives' limits, and not losing a picture when one of them says no.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CombinedSearch, OpenverseSearch } from "../src/adapters/openverse";
import { rememberSearches } from "../src/adapters/search-cache";
import { PixabayPhotos } from "../src/adapters/stock-photo";
import { downloadTo, sizes, wikimediaPerMinute } from "../src/adapters/wikimedia";
import { Pace } from "../src/core/pace";
import type { ImageCandidate, ImageSearch } from "../src/ports/assets";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "archives-"));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const thumb = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/A_b.jpg/960px-A_b.jpg?x=1";
const pic = (fingerprint: string) => ({ title: fingerprint, fingerprint, downloadUrl: "https://e.org/x.jpg" }) as ImageCandidate;

describe("pacing", () => {
  it("never sends more than the limit in a minute, one at a time and in order", async () => {
    vi.useFakeTimers();
    const pace = new Pace("three", () => 3);
    const start = Date.now();
    const at: number[] = [];
    const all = Promise.all([1, 2, 3, 4, 5, 6, 7].map(() => pace.run(async () => void at.push(Date.now() - start))));
    await vi.advanceTimersByTimeAsync(130_000);
    await all;
    expect(at).toEqual([0, 0, 0, 60_000, 60_000, 60_000, 120_000]);
  });
  it("rests when asked to, and goes on after a failure", async () => {
    vi.useFakeTimers();
    const pace = new Pace("hundred", () => 100);
    await expect(pace.run(async () => { throw new Error("no"); })).rejects.toThrow("no");
    pace.rest(5000);
    const fn = vi.fn(async () => 1);
    const done = pace.run(fn);
    await vi.advanceTimersByTimeAsync(4900);
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(await done).toBe(1);
  });
  it("knows which Wikimedia limit applies: a contact in the User-Agent lifts it", () => {
    expect(wikimediaPerMinute("faceless-pipeline/0.1 (archival photo search)")).toBeLessThan(10);
    expect(wikimediaPerMinute("tool/1.0 (https://example.org/tool)")).toBeGreaterThan(100);
    expect(wikimediaPerMinute("tool/1.0 (me@example.org)")).toBeGreaterThan(100);
  });
});

describe("picture sizes", () => {
  const widths = (r: ReturnType<typeof sizes>) => [r.downloadUrl, ...(r.smallerUrls ?? [])].map((u) => /(\d+)px-/.exec(u)?.[1] ?? "original");
  it("uses only the widths Commons serves, never one larger than the original", () => {
    expect(widths(sizes({ url: "https://o/A_b.jpg", thumburl: thumb, width: 6000, mime: "image/jpeg" }))).toEqual(["3840", "1920", "1280", "960"]);
    expect(widths(sizes({ url: "https://o/A_b.jpg", thumburl: thumb, width: 2592, mime: "image/jpeg" }))).toEqual(["original", "1920", "1280", "960"]);
    expect(sizes({ url: "https://o/A_b.jpg", thumburl: thumb, width: 2592, mime: "image/jpeg" }).previewUrl).toBe(thumb); // not the full original
  });
  it("never downloads a TIFF scan itself", () => {
    const t = "https://thumb.wikimedia.org/x/d/d2/S.tif/lossy-page1-960px-S.tif.jpg";
    const r = sizes({ url: "https://o/S.tif", thumburl: t, width: 3000, mime: "image/tiff" });
    expect(r.downloadUrl).toBe(t.replace("960px", "1920px"));
  });
  it("takes a smaller version when the large one is refused, without waiting", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => (asked.push(u), u.endsWith("big") ? new Response("", { status: 429, headers: { "retry-after": "90" } }) : new Response("small")));
    const file = path.join(dir, "p.jpg");
    await downloadTo(["https://e.org/big", "https://e.org/small"], file, "t");
    expect(fs.readFileSync(file, "utf8")).toBe("small");
    expect(asked).toEqual(["https://e.org/big", "https://e.org/small"]);
  });
});

describe("remembered searches", () => {
  it("asks once, even for another video, and again when the answer is old or was empty", async () => {
    vi.useFakeTimers();
    let answer = [pic("commons:1")];
    const search = vi.fn(async () => answer);
    const make = () => rememberSearches<ImageCandidate, ImageSearch>({ name: "a", search, download: async () => {} }, path.join(dir, "s"), 24);
    await make().search("Fast  Food");
    expect(await make().search("fast food")).toMatchObject([{ fingerprint: "commons:1" }]);
    expect(search).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 25 * 3_600_000);
    await make().search("fast food");
    expect(search).toHaveBeenCalledTimes(2);
    answer = [];
    await make().search("unicorn");
    await make().search("unicorn");
    expect(search).toHaveBeenCalledTimes(4);
  });
  it("doesn't remember a failure", async () => {
    const search = vi.fn(async () => { throw new Error("busy"); });
    const a = rememberSearches<ImageCandidate, ImageSearch>({ name: "b", search, download: async () => {} }, path.join(dir, "s"), 24);
    await expect(a.search("x")).rejects.toThrow("busy");
    await expect(a.search("x")).rejects.toThrow("busy");
    expect(search).toHaveBeenCalledTimes(2);
  });
});

describe("the other sources", () => {
  it("fetches a remembered picture from the archive it came from", async () => {
    const got: string[] = [];
    const part = (name: string, prefix: string): ImageSearch => ({ name, prefix, search: async () => [], download: async () => void got.push(name) });
    await new CombinedSearch([part("commons", "commons:"), part("pixabay", "pixabay-photo:")]).download(pic("pixabay-photo:7"), "x.jpg");
    expect(got).toEqual(["pixabay"]);
  });
  it("signs in to Openverse once when registered", async () => {
    const calls: [string, string | undefined][] = [];
    vi.stubGlobal("fetch", async (u: string, init: RequestInit) => {
      calls.push([u.split("?")[0]!, (init.headers as Record<string, string>).Authorization]);
      return Response.json(u.includes("token") ? { access_token: "tok", expires_in: 3600 } : { results: [] });
    });
    const o = new OpenverseSearch("t", { id: "i", secret: "s" });
    await o.search("a");
    await o.search("b");
    expect(calls.map((c) => c[1])).toEqual([undefined, "Bearer tok", "Bearer tok"]);
  });
  it("offers Pixabay photographs at the size they are really served, without generated ones, and renews an expired address", async () => {
    const hit = { id: 5, pageURL: "https://p/5", tags: "kitchen, chef", user: "u", imageWidth: 5000, imageHeight: 2500, webformatURL: "https://p/s.jpg", largeImageURL: "https://p/old.jpg" };
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      if (u.endsWith("old.jpg")) return new Response("", { status: 400 });
      if (u.endsWith("new.jpg")) return new Response("photo");
      return Response.json({ hits: u.includes("id=5") ? [{ ...hit, largeImageURL: "https://p/new.jpg" }] : [hit, { ...hit, id: 6, isAiGenerated: true }] });
    });
    const p = new PixabayPhotos("k");
    const found = await p.search("restaurant kitchen");
    expect(found).toMatchObject([{ width: 1280, height: 640, fingerprint: "pixabay-photo:5" }]);
    const file = path.join(dir, "k.jpg");
    await p.download(found[0]!, file);
    expect(fs.readFileSync(file, "utf8")).toBe("photo");
  });
});
