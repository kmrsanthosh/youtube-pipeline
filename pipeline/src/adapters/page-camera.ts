// Photographs a source page with the quoted passage in the middle, and measures where its lines
// are, so the film can show the real filing instead of a retyped one. One visit per page, as any
// reader would make; a site that refuses is left alone and the retyped sheet is shown.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { Browser } from "playwright";
import { GPU_ARGS } from "../core/gpu";
import type { PageCamera, PageShot } from "../ports/assets";

const WIDTH = 1040;
const HEIGHT = 1000;
const UA = "faceless-pipeline/0.1 (source page snapshot)";
const SCALE = 4; // still sharp when the camera is close, in 4K

/** Runs in the page: finds the quote across text nodes, hides what floats over it, returns its lines. */
function locate(quote: string): { x: number; y: number; w: number; h: number }[] {
  const fold = (s: string) => s.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐-―−]/g, "-").toLowerCase();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let text = "";
  const at: [Text, number][] = [];
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const tag = n.parentElement?.tagName ?? "";
    if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(tag)) continue;
    const s = n.data;
    for (let i = 0; i < s.length; i++) {
      if (/\s/.test(s[i]!)) {
        if (!text.endsWith(" ")) {
          text += " ";
          at.push([n, i]);
        }
      } else {
        const c = fold(s[i]!);
        text += c;
        for (let k = 0; k < c.length; k++) at.push([n, i]);
      }
    }
    if (!text.endsWith(" ") && /^(P|DIV|TD|TH|LI|H\d|BR)$/.test(tag)) {
      text += " ";
      at.push([n, Math.max(0, s.length - 1)]);
    }
  }
  // "Operating income ... 11,685" skips the dots between the two: take the place where they are closest.
  const parts = fold(quote).split(/\s*(?:\.\.\.|…)\s*/).map((p) => p.replace(/\s+/g, " ").replace(/^["\s]+|["\s]+$/g, "")).filter(Boolean);
  let want = parts[0] ?? "";
  if (parts.length > 1) {
    let best: [number, number] | null = null;
    for (let a = text.indexOf(parts[0]!); a >= 0; a = text.indexOf(parts[0]!, a + 1)) {
      let end = a + parts[0]!.length;
      for (const p of parts.slice(1)) {
        const i = text.indexOf(p, end);
        if (i < 0) return [];
        end = i + p.length;
      }
      if (!best || end - a < best[1] - best[0]) best = [a, end];
    }
    if (!best || best[1] - best[0] > parts.join("").length + 400) return [];
    want = text.slice(best[0], best[1]);
  }
  if (!want) return [];
  let from = text.indexOf(want);
  // The same words may be in a menu or a hidden summary first: take the first place that is visible.
  while (from >= 0) {
    const r = document.createRange();
    const [a, b] = [at[from]!, at[from + want.length - 1]!];
    r.setStart(a[0], a[1]);
    r.setEnd(b[0], Math.min(b[0].data.length, b[1] + 1));
    if (r.getBoundingClientRect().height > 4) {
      const mid = r.getBoundingClientRect().top + r.getBoundingClientRect().height / 2 + scrollY;
      scrollTo(0, Math.max(0, mid - innerHeight / 2));
      for (const el of document.querySelectorAll<HTMLElement>("body *")) if (/fixed|sticky/.test(getComputedStyle(el).position) && !el.contains(a[0])) el.style.setProperty("display", "none", "important");
      const lines: { x: number; y: number; w: number; h: number }[] = [];
      for (const q of r.getClientRects()) {
        if (q.width < 2 || q.height < 4) continue;
        const l = lines.find((k) => Math.abs(k.y + k.h / 2 - (q.top + q.height / 2)) < q.height * 0.5);
        if (l) {
          const right = Math.max(l.x + l.w, q.right);
          l.x = Math.min(l.x, q.left);
          l.w = right - l.x;
        } else lines.push({ x: q.left, y: q.top, w: q.width, h: q.height });
      }
      return lines;
    }
    from = text.indexOf(want, from + 1);
  }
  return [];
}

/** Runs in a blank page with PDF.js: finds the quote's page, draws it, and returns its lines. */
async function drawPdf({ data, quote, scale }: { data: string; quote: string; scale: number }): Promise<{ width: number; height: number; lines: { x: number; y: number; w: number; h: number }[] } | null> {
  const lib = (globalThis as unknown as { pdfjsLib: any }).pdfjsLib;
  const doc = await lib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const fold = (s: string) => s.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐-―−]/g, "-").replace(/\s+/g, "").toLowerCase();
  const parts = quote.split(/\.\.\.|…/).map(fold).filter(Boolean);
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const items = (await page.getTextContent()).items.filter((i: any) => typeof i.str === "string");
    let text = "";
    const of: [number, number][] = []; // for each folded character: its item, and how far along it
    items.forEach((it: any, k: number) => {
      const raw = it.str as string;
      for (let i = 0; i < raw.length; i++) for (const c of fold(raw[i]!)) {
        text += c;
        of.push([k, i / raw.length]);
      }
    });
    // The place on the page where the quote's parts stand closest together (a table row, say).
    let from = -1;
    let end = -1;
    for (let a = text.indexOf(parts[0]!); a >= 0; a = text.indexOf(parts[0]!, a + 1)) {
      let e = a + parts[0]!.length;
      for (const p of parts.slice(1)) {
        const i = text.indexOf(p, e);
        e = i < 0 ? Infinity : i + p.length;
      }
      if (e - a < (from < 0 ? parts.join("").length + 400 : end - from)) [from, end] = [a, e];
    }
    if (from < 0) continue;
    const view = page.getViewport({ scale: 1 });
    const spans = new Map<number, [number, number]>();
    for (const [k, at] of of.slice(from, end)) {
      const s = spans.get(k) ?? [at, at];
      spans.set(k, [Math.min(s[0], at), Math.max(s[1], at + 1 / items[k].str.length)]);
    }
    const lines: { x: number; y: number; w: number; h: number }[] = [];
    for (const [k, [a, b]] of spans) {
      const it = items[k];
      const h = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5]);
      const box = { x: x + it.width * a, y: y - h * 0.86, w: it.width * (b - a), h: h * 1.14 };
      const l = lines.find((m) => Math.abs(m.y - box.y) < h * 0.5);
      if (l) {
        const right = Math.max(l.x + l.w, box.x + box.w);
        l.x = Math.min(l.x, box.x);
        l.w = right - l.x;
      } else lines.push(box);
    }
    const big = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.id = "page";
    canvas.width = big.width;
    canvas.height = big.height;
    document.body.replaceChildren(canvas);
    await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: big }).promise;
    return { width: view.width, height: view.height, lines };
  }
  return null;
}

async function pdfPage(browser: Browser, pdf: string, quote: string, file: string): Promise<PageShot | null> {
  const build = path.join(path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "legacy", "build");
  const page = await browser.newPage();
  // A made-up address, answered from this computer: modules don't load from about:blank.
  await page.route("http://pdf.local/**", (r) => {
    const name = path.basename(new URL(r.request().url()).pathname);
    if (!name) return r.fulfill({ contentType: "text/html", body: '<!doctype html><body style="margin:0"></body>' });
    if (!/^pdf(\.worker)?\.min\.mjs$/.test(name)) return r.fulfill({ status: 404, body: "" });
    return r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(build, name)) });
  });
  await page.goto("http://pdf.local/");
  await page.addScriptTag({ type: "module", content: 'import * as p from "/pdf.min.mjs"; p.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"; globalThis.pdfjsLib = p; globalThis.ready = true;' });
  await page.waitForFunction("globalThis.ready === true", undefined, { timeout: 30_000 });
  await page.evaluate("globalThis.__name = (f) => f");
  const shot = await page.evaluate(drawPdf, { data: fs.readFileSync(pdf).toString("base64"), quote, scale: 6 });
  if (!shot?.lines.length || shot.lines.length > 14) return null;
  const png = (await page.evaluate("document.getElementById('page').toDataURL('image/png').split(',')[1]")) as string;
  fs.writeFileSync(file, Buffer.from(png, "base64"));
  return shot;
}

export class BrowserPageCamera implements PageCamera {
  async capture(url: string, quote: string, file: string, pdf?: string): Promise<PageShot | null> {
    if (!pdf && /\.pdf($|\?)/i.test(url)) return null;
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true, args: GPU_ARGS });
    try {
      if (pdf) return await pdfPage(browser, pdf, quote, file);
      const page = await browser.newPage({ userAgent: UA, viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE, colorScheme: "light" });
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      if (!res?.ok() || !/html/.test(res.headers()["content-type"] ?? "html")) return null;
      await page.waitForTimeout(2500);
      // tsx names inner functions through a helper that the page doesn't have.
      await page.evaluate("globalThis.__name = (f) => f");
      if (!(await page.evaluate(locate, quote)).length) return null;
      await page.waitForTimeout(600); // pictures scrolled into view
      const lines = await page.evaluate(locate, quote);
      if (!lines.length || lines.length > 14 || lines.some((l) => l.y < 0 || l.y + l.h > HEIGHT || l.x < 0 || l.x + l.w > WIDTH + 2)) return null;
      await page.screenshot({ path: file, type: "png" });
      return { width: WIDTH, height: HEIGHT, lines };
    } finally {
      await browser.close();
    }
  }
}
