// Discovery: search demand, titles, tags, hashtags, translations on upload, guide-page tags.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { searchDemand, seedsFor, subjects } from "../src/adapters/search-demand";
import { insertParams } from "../src/adapters/youtube";
import { describeField, YouTubeSearchField } from "../src/adapters/search-gap";
import { titleProblems } from "../src/checks/titles";
import { searchTermsMarkdown } from "../src/ops";
import { seoHead, stampSeconds, writeSitemap } from "../src/checks/seo-page";
import { cleanHashtags, discoveryScore, fitTags, keepsPromise, testTrio } from "../src/stages/package";

describe("search demand", () => {
  it("searches the topic and its names", () => {
    expect(subjects("Why did Blockbuster lose to Netflix?")).toEqual(["Blockbuster", "Netflix"]);
    const seeds = seedsFor("Why did Blockbuster lose to Netflix?");
    expect(seeds[0]).toBe("did blockbuster lose to netflix");
    expect(seeds).toContain("why blockbuster");
    expect(seeds).toContain("blockbuster business model");
  });
  it("merges suggestions in popularity order and survives failed lookups", async () => {
    const lists: Record<string, string[]> = { "why blockbuster": ["why blockbuster failed", "why blockbuster rejected netflix"], blockbuster: ["blockbuster", "Why Blockbuster Failed"] };
    const d = await searchDemand({ suggest: async (q) => { if (q.startsWith("how")) throw new Error("429"); return lists[q] ?? []; } }, "Why did Blockbuster lose to Netflix?");
    expect(d.phrases.slice(0, 3)).toEqual(["why blockbuster failed", "blockbuster", "why blockbuster rejected netflix"]);
    expect(d.failed).toBe(4); // "how X" and "how does X", for both names
  });
});

describe("titles, tags and hashtags", () => {
  it("ranks titles that name the subject and the search phrase higher", () => {
    expect(discoveryScore("Why Blockbuster Failed: The Late Fee That Ate It", ["Blockbuster"], "why blockbuster failed")).toBe(5);
    expect(discoveryScore("The Fee That Ate a Video Store", ["Blockbuster"], "why blockbuster failed")).toBe(1);
  });
  it("keeps tags inside YouTube's 500-character limit", () => {
    const tags = fitTags(["why blockbuster failed", "Why Blockbuster Failed", "a<b", ...Array.from({ length: 40 }, (_, i) => `long search phrase number ${i}`)]);
    expect(tags[0]).toBe("why blockbuster failed");
    expect(tags.filter((t) => t.toLowerCase() === "why blockbuster failed")).toHaveLength(1);
    expect(tags).toContain("ab");
    const cost = tags.reduce((n, t, i) => n + t.length + (t.includes(" ") ? 2 : 0) + (i ? 1 : 0), 0);
    expect(cost).toBeLessThanOrEqual(500);
  });
  it("makes clean hashtags, three at most", () => {
    expect(cleanHashtags(["Blockbuster", "#Business History", "#blockbuster", "#Netflix", "#Extra"])).toEqual(["#Blockbuster", "#BusinessHistory", "#Netflix"]);
  });
});

describe("upload", () => {
  it("sends translated titles and descriptions", () => {
    const base = { file: "f.mp4", title: "T", description: "D", tags: [], categoryId: "27", language: "en", publishAt: "2027-01-08T15:00:00Z", notifySubscribers: true, containsSyntheticMedia: false, hasPaidProductPlacement: false };
    expect(insertParams(base).part).not.toContain("localizations");
    const p = insertParams({ ...base, localizations: { es: { title: "Por qué quebró Blockbuster", description: "D es" } } });
    expect(p.part).toContain("localizations");
    expect(p.requestBody?.localizations?.es?.title).toBe("Por qué quebró Blockbuster");
    expect(p.requestBody?.snippet?.defaultLanguage).toBe("en");
  });
});

describe("guide pages", () => {
  const page = { title: "Why Blockbuster Failed", description: "How Blockbuster went from 9,000 stores to bankruptcy.", site: "https://example.com", id: "2027-01-01-blockbuster", image: "chart.png", channel: "Paper Desk", createdAt: "2027-01-01T00:00:00Z" };
  it("has search tags before the video is out", () => {
    const h = seoHead({ ...page, video: null });
    expect(h).toContain('<link rel="canonical" href="https://example.com/2027-01-01-blockbuster/">');
    expect(h).toContain('og:image" content="https://example.com/2027-01-01-blockbuster/chart.png"');
    expect(h).toContain('"@type":"Article"');
    expect(h).not.toContain("VideoObject");
  });
  it("describes the published video with its chapters as key moments", () => {
    const h = seoHead({ ...page, video: { videoId: "abc123", publishAt: "2027-01-08T15:00:00Z", title: "Why Blockbuster Failed", description: "D", durationSec: 900, chapters: [{ at: "0:00", title: "Intro" }, { at: "1:05", title: "Late fees" }] } });
    const ld = [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    const video = ld.find((d) => d["@type"] === "VideoObject");
    expect(video.duration).toBe("PT900S");
    expect(video.hasPart).toEqual([
      { "@type": "Clip", name: "Intro", startOffset: 0, endOffset: 65, url: "https://www.youtube.com/watch?v=abc123&t=0s" },
      { "@type": "Clip", name: "Late fees", startOffset: 65, endOffset: 900, url: "https://www.youtube.com/watch?v=abc123&t=65s" },
    ]);
    expect(stampSeconds("1:02:03")).toBe(3723);
  });
  it("lists every guide page in the sitemap", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
    for (const id of ["a", "b"]) {
      fs.mkdirSync(path.join(dir, id));
      fs.writeFileSync(path.join(dir, id, "index.html"), "<html></html>");
    }
    writeSitemap(dir, "https://example.com/");
    const xml = fs.readFileSync(path.join(dir, "sitemap.xml"), "utf8");
    expect(xml).toContain("<loc>https://example.com/a/</loc>");
    expect(xml).toContain("<loc>https://example.com/b/</loc>");
    expect(fs.readFileSync(path.join(dir, "robots.txt"), "utf8")).toContain("Sitemap: https://example.com/sitemap.xml");
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("search demand", () => {
  it("finds the subject of a title-cased question", () => {
    expect(subjects("How Costco really makes its money")).toEqual(["Costco"]);
    expect(subjects("Who Really Owns Ray-Ban")).toEqual(["Ray-Ban"]);
    expect(subjects("What Happened to Sears?")).toEqual(["Sears"]);
    expect(subjects("The Home Depot story")).toEqual(["Home Depot"]);
    expect(seedsFor("How Costco really makes its money")).toEqual(expect.arrayContaining(["why is costco", "costco business model", "costco"]));
  });
});

describe("titles for the test", () => {
  const t = (title: string) => ({ title, shape: "x" });
  it("picks three that differ, and still fills up when they don't", () => {
    const list = [t("Why Costco Is So Cheap"), t("Why Costco Is Really So Cheap"), t("Costco's $5.9 Billion Card"), t("The Store That Won't Raise Prices")];
    expect(testTrio(list).map((x) => x.title)).toEqual(["Why Costco Is So Cheap", "Costco's $5.9 Billion Card", "The Store That Won't Raise Prices"]);
    expect(testTrio(list.slice(0, 2))).toHaveLength(2);
  });
  it("believes a promise only when the opening's own words keep it", () => {
    const opening = "Last fiscal year, Costco sold just over $297 billion of stuff. About half of its profit never sat on a shelf.";
    expect(keepsPromise("half of its profit never sat on a shelf", opening)).toBe(true);
    expect(keepsPromise("Costco loses money on chicken", opening)).toBe(false);
    expect(keepsPromise("Costco", opening)).toBe(false);
  });
  it("keeps titles short enough to be read whole", () => {
    const o = { recentTitles: [], alarmWords: [], claims: [], extraNumbers: [] };
    expect(titleProblems("Why Fast Food Got So Expensive", o)).toEqual([]);
    expect(titleProblems("Why Fast Food Got So Expensive and What It Says About Nearly All of Us Today", o).join()).toMatch(/keep it to 70/);
  });
});

describe("who ranks now", () => {
  const reply: Record<string, unknown> = {
    search: { items: [{ id: { videoId: "a" } }, { id: { videoId: "b" } }] },
    videos: { items: [
      { snippet: { title: "Costco explained", channelTitle: "Big", channelId: "C1", publishedAt: "2020-01-01T00:00:00Z" }, statistics: { viewCount: "1000000" } },
      { snippet: { title: "Why Costco", channelTitle: "Small", channelId: "C2", publishedAt: "2020-01-01T00:00:00Z" }, statistics: { viewCount: "3000" } },
    ] },
    channels: { items: [{ id: "C1", statistics: { subscriberCount: "5000000" } }, { id: "C2", statistics: { subscriberCount: "900" } }] },
  };
  it("reads a first page without putting the key in the address", async () => {
    const urls: string[] = [];
    const get = (async (u: string) => (urls.push(u), new Response(JSON.stringify(reply[new URL(u).pathname.split("/").at(-1)!])))) as unknown as typeof fetch;
    const f = (await new YouTubeSearchField("SECRET", {}, get).look("why is costco so cheap"))!;
    expect(f).toMatchObject({ smallChannels: 1, results: 2, medianViews: 501500 });
    expect(urls.join()).not.toContain("SECRET");
    expect(describeField([f])).toMatch(/1 of 2 results come from channels under 100,000/);
  });
});

it("shows which search words the description never uses", () => {
  const md = searchTermsMarkdown([{ term: "costco membership explained", views: 40 }, { term: "costco profit", views: 9 }], "How Costco makes its profit");
  expect(md).toContain('"costco membership explained": 40 views (not in the title or description: membership, explained)');
  expect(md).toMatch(/"costco profit": 9 views$/m);
});
