// Search-engine tags for the written guide pages: canonical address, a search description, link
// previews (Open Graph), and structured data (JSON-LD). Once the video is published, the page
// describes it as a VideoObject with its chapters as clips, which is what lets Google show
// "key moments" for it in search.
import fs from "node:fs";
import path from "node:path";

export interface PageSeo {
  title: string;
  /** What search results show under the title: the description's first line. */
  description: string;
  site: string; // e.g. https://example.com, or "" when no site is set
  id: string;
  image: string | null; // file name inside the page folder
  channel: string;
  createdAt: string;
  video: { videoId: string; publishAt: string; title: string; description: string; durationSec: number; chapters: { at: string; title: string }[] } | null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "1:05" or "1:02:03" -> seconds. */
export function stampSeconds(at: string): number {
  return at.split(":").map(Number).reduce((n, x) => n * 60 + x, 0);
}

export function seoHead(p: PageSeo): string {
  const url = p.site ? `${p.site.replace(/\/$/, "")}/${p.id}/` : "";
  const image = p.image ? (url ? url + p.image : p.image) : p.video ? `https://i.ytimg.com/vi/${p.video.videoId}/maxresdefault.jpg` : "";
  const desc = p.description.slice(0, 160);
  const data: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: p.title.slice(0, 110),
      description: desc,
      datePublished: p.createdAt,
      ...(image ? { image: [image] } : {}),
      ...(url ? { mainEntityOfPage: url } : {}),
      author: { "@type": "Organization", name: p.channel },
    },
  ];
  if (p.video) {
    const v = p.video;
    const watch = `https://www.youtube.com/watch?v=${v.videoId}`;
    const starts = v.chapters.map((c) => stampSeconds(c.at));
    data.push({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: v.title,
      description: v.description.slice(0, 1000),
      thumbnailUrl: [`https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`],
      uploadDate: v.publishAt,
      duration: `PT${Math.round(v.durationSec)}S`,
      embedUrl: `https://www.youtube.com/embed/${v.videoId}`,
      url: watch,
      ...(v.chapters.length
        ? {
            hasPart: v.chapters.map((c, i) => ({
              "@type": "Clip",
              name: c.title,
              startOffset: starts[i],
              endOffset: starts[i + 1] ?? Math.round(v.durationSec),
              url: `${watch}&t=${starts[i]}s`,
            })),
          }
        : {}),
    });
  }
  return [
    url ? `<link rel="canonical" href="${esc(url)}">` : "",
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="${p.video ? "video.other" : "article"}">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    url ? `<meta property="og:url" content="${esc(url)}">` : "",
    image ? `<meta property="og:image" content="${esc(image)}">` : "",
    `<meta name="twitter:card" content="summary_large_image">`,
    ...data.map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** site/sitemap.xml and site/robots.txt, listing every guide page, so search engines find them all. */
export function writeSitemap(siteDir: string, site: string) {
  if (!site || !fs.existsSync(siteDir)) return;
  const base = site.replace(/\/$/, "");
  const pages = fs
    .readdirSync(siteDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(siteDir, d.name, "index.html")))
    .map((d) => ({ loc: `${base}/${d.name}/`, lastmod: fs.statSync(path.join(siteDir, d.name, "index.html")).mtime.toISOString().slice(0, 10) }));
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map((p) => `  <url><loc>${esc(p.loc)}</loc><lastmod>${p.lastmod}</lastmod></url>`),
    "</urlset>",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(siteDir, "sitemap.xml"), xml);
  fs.writeFileSync(path.join(siteDir, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
}
