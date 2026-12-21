// Downloads a web page and extracts its readable text with cheerio.
import * as cheerio from "cheerio";
import type { FetchedDoc, Fetcher } from "../ports/fetcher";
import { pdfToText } from "./pdf";

const TIMEOUT_MS = 30_000;
const MAX_BYTES = 25 * 1024 * 1024;

export class HttpFetcher implements Fetcher {
  constructor(private readonly userAgent = "faceless-pipeline/0.1 (research snapshot)") {}

  async fetchText(url: string): Promise<FetchedDoc> {
    const res = await fetch(url, {
      headers: { "User-Agent": this.userAgent, Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const contentType = res.headers.get("content-type") ?? "";
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new Error(`${url} is too large (${len} bytes)`);

    if (contentType.includes("pdf") || /\.pdf($|\?)/i.test(new URL(res.url).pathname)) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > MAX_BYTES) throw new Error(`${url} is too large (${bytes.length} bytes)`);
      const pdf = await pdfToText(bytes);
      if (pdf.text.replace(/\[page \d+\]|\s/g, "").length < 200) throw new Error(`${url} has no extractable text (a scanned PDF needs OCR)`);
      return { url, finalUrl: res.url, title: pdf.title || decodeURIComponent(res.url.split("/").pop() ?? url), text: pdf.text, contentType: "application/pdf", raw: bytes };
    }
    const body = await res.text();
    if (contentType.includes("html") || /^\s*<(!doctype|html)/i.test(body)) {
      const { title, text } = htmlToText(body);
      return { url, finalUrl: res.url, title, text, contentType };
    }
    return { url, finalUrl: res.url, title: url, text: body, contentType };
  }
}

export function htmlToText(html: string): { title: string; text: string } {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim() || $("h1").first().text().trim();
  $("script, style, noscript, svg, iframe, nav, footer, header, form, aside, [aria-hidden=true]").remove();
  const root = $("article").length ? $("article").first() : $("main").length ? $("main").first() : $("body");

  const blocks: string[] = [];
  root.find("h1, h2, h3, h4, p, li, td, th, blockquote, pre, figcaption").each((_, el) => {
    // Skip elements nested in another collected element, to avoid duplicate text.
    if ($(el).parents("p, li, blockquote, td, th").length) return;
    const t = $(el).text().replace(/\s+/g, " ").trim();
    if (t) blocks.push(t);
  });
  let text = blocks.join("\n");
  if (text.length < 200) text = root.text().replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { title, text };
}
