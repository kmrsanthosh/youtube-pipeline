// Film from Coverr, and a second chance for shots that found nothing while an archive was down.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EuropeanaSearch, licenseOf } from "../src/adapters/europeana";
import { CombinedFootage } from "../src/adapters/internet-archive";
import { CombinedSearch, OpenverseSearch } from "../src/adapters/openverse";
import { DvidsFootage } from "../src/adapters/dvids";
import { IsoRepublicSearch } from "../src/adapters/iso-republic";
import { SmithsonianSearch } from "../src/adapters/smithsonian";
import { CoverrFootage } from "../src/adapters/stock-video";
import { loadConfig } from "../src/core/config";
import { LiveRun } from "../src/core/progress";
import { VideoStore } from "../src/core/store";
import type { ImageCandidate, ImageSearch } from "../src/ports/assets";
import { makeAssetsStage, spread } from "../src/stages/assets";
import { remembering } from "../src/stages/archive";

afterEach(() => vi.unstubAllGlobals());

const clip = (o = {}) => ({ id: "abc", title: "Van on a road", description: "A white van", thumbnail: "https://s/t", duration: "11.6", max_width: 3840, max_height: 2160, urls: { mp4: "https://s/v", mp4_download: "https://s/v/download?filename=Van on a road" }, ...o });
const answers = (hits: unknown[], status = 200) => {
  const fetch = vi.fn(async (_url: string, _init: { headers: Record<string, string> }) => ({ ok: status === 200, status, json: async () => ({ hits }) }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

describe("Coverr", () => {
  it("asks for free, wide, filmed clips, with the key in a header and never in the address", async () => {
    const fetch = answers([clip()]);
    const [c] = await new CoverrFootage("sekret").search("delivery van");
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).not.toContain("sekret");
    expect(init.headers["x-api-key"]).toBe("sekret");
    expect(decodeURIComponent(url)).toContain("-is_ai_generated:true");
    expect(c).toMatchObject({ width: 1920, height: 1080, durationSec: 11.6, fingerprint: "coverr:abc", via: "Coverr", downloadUrl: "https://s/v/download?filename=Van%20on%20a%20road" });
  });
  it("leaves out premium, AI-made, upright and small clips whatever the service sends", async () => {
    answers([clip({ is_premium: true }), clip({ is_ai_generated: true }), clip({ is_vertical: true }), clip({ max_width: 640, max_height: 360 }), clip({ urls: {} })]);
    expect(await new CoverrFootage("k").search("van")).toEqual([]);
  });
  it("falls back to the most telling word when no clip matches them all", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { const q = new URL(url).searchParams.get("query")!; asked.push(q); return { ok: true, json: async () => ({ hits: q === "warehouse" ? [clip()] : [] }) }; }));
    expect(await new CoverrFootage("k").search("warehouse boxes")).toHaveLength(1);
    expect(await new CoverrFootage("k").search("accountant")).toEqual([]);
    expect(asked).toEqual(["warehouse boxes", "warehouse", "accountant"]);
  });
  // 403 "Exceeded query limit" is what it really sends; 429 is what its guide says.
  it.each([403, 429])("stops asking once its hourly limit is reached (%i), and never shows the key", async (status) => {
    const fetch = answers([], status);
    const c = new CoverrFootage("sekret");
    await expect(c.search("a")).rejects.toThrow(`Coverr HTTP ${status}`);
    await expect(c.search("b")).rejects.toThrow(/resting/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("is asked for its own clips by the combined search", async () => {
    const got: string[] = [];
    const part = (name: string) => ({ name, search: async () => [], download: async () => void got.push(name) });
    await new CombinedFootage([part("pixabay"), part("coverr"), part("wikimedia-video")]).download({ fingerprint: "coverr:abc" } as never, "x");
    expect(got).toEqual(["coverr"]);
  });
});

describe("Europeana", () => {
  const item = (o = {}) => ({ id: "/463/item_A", title: ["Kaufhaus"], dcCreator: ["http://uri", "Schumacher, Klaus"], dataProvider: ["Museum, Dresden"], year: ["1962"], rights: ["http://creativecommons.org/licenses/by-sa/4.0/"], edmIsShownBy: ["https://m/a.jpg"], guid: "https://www.europeana.eu/item/463/item_A?utm_campaign=sekret", ...o });
  const serve = (items: unknown[], file = { ok: true, type: "image/jpeg" }) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("api.europeana") ? { ok: true, json: async () => ({ items }) } : { ok: file.ok, headers: new Headers({ "content-type": file.type }), body: null })));
  it("credits the museum, and never publishes the key", async () => {
    serve([item()]);
    const found = await new EuropeanaSearch("sekret", "ua").search("department store");
    expect(found[0]).toMatchObject({ via: "Museum Dresden (Europeana)", author: "Schumacher, Klaus", license: "CC BY-SA 4.0", allowsTvAndLicensing: false, pageUrl: "https://www.europeana.eu/item/463/item_A" });
    expect(JSON.stringify(found)).not.toContain("sekret");
  });
  it("keeps only licenses that allow commercial use, and pictures the museum still hands out", async () => {
    const nope = ["by-nc/4.0", "by-nd/4.0", "by-nc-sa/3.0"].map((l) => item({ rights: [`http://creativecommons.org/licenses/${l}/`] }));
    serve([...nope, item({ rights: ["http://rightsstatements.org/vocab/InC/1.0/"] }), item({ rights: [] })]);
    expect(await new EuropeanaSearch("k", "ua").search("x")).toEqual([]);
    for (const file of [{ ok: false, type: "image/jpeg" }, { ok: true, type: "text/html" }]) {
      serve([item()], file);
      expect(await new EuropeanaSearch("k", "ua").search("x")).toEqual([]);
    }
    expect(licenseOf("http://creativecommons.org/publicdomain/mark/1.0/")).toMatchObject({ name: "Public domain", travels: true });
  });
});

describe("DVIDS", () => {
  const file = (o = {}) => ({ src: "https://cdn/1080.mp4", type: "video/mp4", width: 1920, height: 1080, size: 1e8, ...o });
  const asset = (id: string, o = {}) => ({ id: `video:${id}`, title: "Parcels", credit: [{ name: "Jane Roe" }], unit_name: "U.S. Customs, Border", duration: 53, url: `https://www.dvidshub.net/video/${id}/x`, image: "https://cdn/i.jpg", files: [file({ height: 288, width: 512 }), file({ size: 2e8 }), file(), file({ height: 2160, width: 3840 })], ...o });
  const serve = (assets: ReturnType<typeof asset>[]) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { asked.push(url); const id = new URL(url).searchParams.get("id"); return { ok: true, json: async () => ({ results: id ? assets.find((a) => a.id === id) : assets.map((a) => ({ id: a.id })) }) }; }));
    return asked;
  };
  it("asks for civilian HD b-roll only and takes a sensible file", async () => {
    const asked = serve([asset("1"), asset("2", { credit: "Courtesy Video" }), asset("3", { files: [file({ height: 576, width: 1024 })] })]);
    const found = await new DvidsFootage("sekret", "ua").search("parcels");
    expect(Object.fromEntries(new URL(asked[0]!).searchParams)).toMatchObject({ branch: "Civilian", category: "B-Roll", hd: "1" });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ fingerprint: "dvids:1", height: 1080, author: "Jane Roe", via: "U.S. Customs Border (DVIDS)", durationSec: 53 });
    expect(JSON.stringify(found)).not.toContain("sekret");
  });
  it("falls back to the most telling word", async () => {
    const asked = serve([]);
    expect(await new DvidsFootage("k", "ua").search("parcel conveyor")).toEqual([]);
    expect(asked.map((u) => new URL(u).searchParams.get("q"))).toEqual(["parcel conveyor", "conveyor"]);
  });
  it("never repeats the key when it is refused", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403 })));
    await expect(new DvidsFootage("sekret", "ua").search("x")).rejects.toThrow(/^DVIDS HTTP 403$/);
  });
});

describe("StockSnap through Openverse", () => {
  it("asks for that collection alone and says how large the file really is", async () => {
    const ask = vi.fn(async (_: string | URL | Request) => Response.json({ results: [{ id: "a", title: "Warehouse", url: "https://cdn.stocksnap.io/img-thumbs/960w/X.jpg", foreign_landing_url: "https://stocksnap.io/photo/X", license: "cc0", source: "stocksnap", width: 3888, height: 2592 }] }));
    vi.stubGlobal("fetch", ask);
    const [hit] = await new OpenverseSearch("ua", undefined, "stocksnap").search("warehouse");
    expect(hit).toMatchObject({ width: 960, height: 640, via: "Stocksnap", license: "CC0" });
    expect(String(ask.mock.calls[0]![0])).toContain("&source=stocksnap");
    await new OpenverseSearch("ua").search("warehouse");
    expect(String(ask.mock.calls[1]![0])).toContain("excluded_source=stocksnap");
  });
});

describe("ISO Republic", () => {
  it("offers large landscape photographs with their maker, and nothing else", async () => {
    const post = (id: number, width: number, height: number, mime = "image/jpeg") => ({ title: { rendered: "Computer &#038; Calculator" }, link: `https://isorepublic.com/photo/${id}/`, _embedded: { "wp:featuredmedia": [{ id, source_url: `https://x/${id}.jpg`, mime_type: mime, media_details: { width, height, sizes: { a: { source_url: "https://x/s.jpg", width: 450, height: 300 }, b: { source_url: "https://x/m.jpg", width: 768, height: 512 } } } }], "wp:term": [[{ name: "Business", taxonomy: "media_categories" }], [{ name: "Ann Lee", taxonomy: "media_authors" }]] } });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([post(1, 4000, 2600), post(2, 900, 600), post(3, 2600, 4000), post(4, 4000, 2600, "video/mp4"), { title: { rendered: "x" }, link: "y" }])));
    const found = await new IsoRepublicSearch("ua").search("calculator");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ title: "Computer & Calculator", author: "Ann Lee", license: "CC0", previewUrl: "https://x/m.jpg", downloadUrl: "https://x/1.jpg", description: "Business", allowsTvAndLicensing: true, fingerprint: "isorepublic:1" });
  });
});

describe("Smithsonian", () => {
  const row = (id: string, media: object[], name = [{ label: "Photographer", content: "Jane Roe" }]) => ({ id, title: "Laundry vans", content: { descriptiveNonRepeating: { record_link: "https://si/1", data_source: "National Museum, Washington", online_media: { media } }, freetext: { name, date: [{ label: "Date", content: "1926" }] } } });
  const pic = (idsId: string, o = {}) => ({ idsId, type: "Images", usage: { access: "CC0" }, width: 6000, height: 4000, ...o });
  it("takes the free picture from a record, at a sensible size, with the key only in a header", async () => {
    const fetch = vi.fn(async (url: string, _init: { headers: Record<string, string> }) => ({ ok: true, json: async () => ({ response: { rows: url.includes("Photographs") ? [row("a", [pic("locked", { usage: { access: "Usage conditions apply" } }), pic("free")])] : [row("a", [pic("free")]), row("b", [pic("small", { width: 500 })])] } }) }));
    vi.stubGlobal("fetch", fetch);
    const found = await new SmithsonianSearch("sekret", "ua").search('delivery "truck" OR');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ fingerprint: "smithsonian:free", width: 3000, height: 2000, author: "Jane Roe", license: "CC0", via: "National Museum Washington" });
    expect(new URL(fetch.mock.calls[0]![0]).searchParams.get("q")).toMatch(/^delivery\s+truck\s+AND online_media_type/);
    expect(JSON.stringify([found, fetch.mock.calls.map((c) => c[0])])).not.toContain("sekret");
  });
});

describe("the shortlist of films", () => {
  it("takes one from each library in turn, so no library fills it", () => {
    const from = (k: string, n: number) => Array.from({ length: n }, (_, i) => ({ fingerprint: `${k}:${i}` }) as never);
    const got = spread([...from("pixabay", 5), ...from("coverr", 5), ...from("dvids", 5), ...from("commons", 1), ...from("archive", 5)]).map((c: { fingerprint: string }) => c.fingerprint);
    expect(got.slice(0, 6)).toEqual(["pixabay:0", "coverr:0", "dvids:0", "commons:0", "archive:0", "pixabay:1"]);
    expect(got).toHaveLength(21);
    expect(got.slice(0, 12).filter((f) => f.startsWith("pixabay"))).toHaveLength(3);
    expect(spread([])).toEqual([]);
  });
});

describe("a shot that found nothing while an archive was down", () => {
  const png = (() => { const b = Buffer.alloc(40); b.write("\x89PNG", 0, "latin1"); b.writeUInt32BE(1920, 16); b.writeUInt32BE(1080, 20); return b; })();
  const found = (id: string): ImageCandidate => ({ title: id, pageUrl: "", downloadUrl: `https://s/${id}.png`, width: 1920, height: 1080, mime: "image/png", author: null, license: "CC0", licenseUrl: null, attributionRequired: false, allowsTvAndLicensing: true, fingerprint: `w:${id}` });
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  /** Three photographs; the archive fails the first `down` times "fridge" is searched for. */
  const run = async (down: number, everFound = true, beside?: (root: string) => (c: ImageCandidate) => void) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "archives-"));
    dirs.push(root);
    const taken = beside?.(root);
    let asked = 0;
    const flaky: ImageSearch = {
      name: "wikimedia",
      search: async (q) => {
        if (q !== "fridge") return taken ? [found(q), found(`other ${q}`)] : [found(q)];
        if (asked++ < down) throw new Error("too busy");
        return everFound ? [found(q)] : [];
      },
      download: async (c, file) => { taken?.(c); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, png); },
    };
    const quiet: ImageSearch = { name: "other", search: async () => [], download: flaky.download };
    const store = VideoStore.create(root, "t", null);
    const shot = (id: string, photoQuery: string, startWord: number) => ({ id, type: "photo", paragraph: "p1", anchor: id, startWord, photoQuery, heading: null, claims: [], labels: [], series: [], timelineItems: [], highlight: null, caption: null, text: null, emphasis: null, places: [], route: false, nodes: [], links: [], change: null, things: [], scene: null, table: null, tags: [], site: null, doodle: null, note: null, assets: [], arrives: "auto", returnsTo: null });
    const files: Record<string, unknown> = {
      "visualplan.json": { shots: [shot("v1", "shop", 0), shot("v2", "fridge", 3), shot("v3", "truck", 6)] },
      "dossier.json": { claims: [], sources: [], timeline: [], dataSeries: [] },
      "script.json": { paragraphs: [{ id: "p1", beat: 0, text: "one two three four five six seven eight nine", claims: [], visualOnly: false }] },
    };
    const real = store.read.bind(store);
    store.read = ((f: string, s: never) => files[f] ?? real(f, s)) as never;
    const config = loadConfig(process.cwd());
    await makeAssetsStage(() => new CombinedSearch([flaky, quiet])).run({ root: process.cwd(), dataRoot: root, config: { ...config, assets: { ...config.assets, pickByEye: false } }, store, notesFor: () => [], history: () => [] } as never);
    return { shots: (store.readJson("shots.json") as { shots: { id: string }[] }).shots.map((s) => s.id), asked, ...(beside ? { pictures: store.readJsonl<string>("assets/picked-now.jsonl") } : {}) };
  };
  it("takes another picture when a film made at the same time took this one while it was choosing", async () => {
    let end = () => {};
    const r = await run(0, true, (root) => {
      const other = VideoStore.create(root, "other", null);
      const live = new LiveRun(other);
      end = () => live.close();
      return (c) => void (c.fingerprint === "w:shop" && other.appendJsonl("assets/picked-now.jsonl", c.fingerprint));
    });
    end();
    expect(r.pictures).toEqual(["w:other shop", "w:fridge", "w:truck"]);
  });
  it("is tried once more at the end, and goes back where it belongs", async () => {
    expect(await run(1)).toEqual({ shots: ["v1", "v2", "v3"], asked: 2 });
  });
  it("is dropped when the archive is still down, and not asked for again when it did answer", async () => {
    expect(await run(9)).toEqual({ shots: ["v1", "v3"], asked: 2 });
    expect(await run(0, false)).toEqual({ shots: ["v1", "v3"], asked: 1 });
  });
  it("searches the film libraries a second time before settling for a photograph", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "films-"));
    dirs.push(root);
    const store = VideoStore.create(root, "t", null);
    const files: Record<string, unknown> = {
      "visualplan.json": { shots: [{ id: "v1", type: "footage", paragraph: "p1", anchor: "one", startWord: 0, photoQuery: "opening mail office", heading: null, claims: [], caption: null, assets: [], arrives: "auto", returnsTo: null }] },
      "dossier.json": { claims: [], sources: [], timeline: [], dataSeries: [] },
      "script.json": { paragraphs: [{ id: "p1", beat: 0, text: "one two three", claims: [], visualOnly: false }] },
    };
    const real = store.read.bind(store);
    store.read = ((f: string, s: never) => files[f] ?? real(f, s)) as never;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => png })));
    const asked: string[] = [];
    const clip = (id: string) => ({ ...found(id), durationSec: 60 });
    const films = { name: "films", search: async (q: string) => { asked.push(`film: ${q}`); return [clip("a"), clip(q)]; }, download: async () => {} };
    const photos: ImageSearch = { name: "photos", search: async (q) => { asked.push(`photo: ${q}`); return []; }, download: async () => {} };
    const shown: number[] = [];
    const llm = { json: async (r: { input: { type: string }[] }) => { shown.push(r.input.filter((x) => x.type === "image").length); return { choice: 0, reason: "", searchInstead: "envelope", focus: { x: 0.5, y: 0.5 }, subject: 0.5, caption: null }; } };
    const config = loadConfig(process.cwd());
    await makeAssetsStage(() => photos, () => films as never).run({ root: process.cwd(), dataRoot: root, llm, config: { ...config, assets: { ...config.assets, pickByEye: true } }, store, notesFor: () => [], history: () => [] } as never);
    expect(asked.slice(0, 3)).toEqual(["film: opening mail office", "film: envelope", "photo: opening mail office"]);
    expect(shown).toEqual([2, 1]); // the second time without the one it has already turned down
  });
  it("counts silences through the remembered searches too", async () => {
    const bad: ImageSearch = { name: "x", search: async () => { throw new Error("no"); }, download: async () => {} };
    const s = remembering(new CombinedSearch([bad, { ...bad, search: async () => [] }]), {})!;
    await s.search("q");
    expect(s.failures).toBe(1);
  });
});
