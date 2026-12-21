// PDF text extraction (pdf.js), so filings, court documents and reports that only exist as PDFs
// can be researched and quote-checked like any web page. Page markers keep citations findable.

export async function pdfToText(data: Uint8Array): Promise<{ title: string; text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdf.js takes ownership of the buffer it gets, so give it a copy and keep the original intact.
  const task = pdfjs.getDocument({ data: data.slice(), useSystemFonts: false });
  const doc = await task.promise;
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const title = (meta?.info as { Title?: string } | undefined)?.Title?.trim() ?? "";
    const parts: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = "";
      const lines: string[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = "";
        } else if (!/\s$/.test(item.str)) {
          line += " ";
        }
      }
      if (line.trim()) lines.push(line);
      // Rejoin words hyphenated across lines ("rev-\nenue" -> "revenue").
      const pageText = lines.map((l) => l.replace(/\s+/g, " ").trim()).join("\n").replace(/(\w)-\n(\w)/g, "$1$2");
      parts.push(`[page ${i}]\n${pageText}`);
      page.cleanup();
    }
    return { title, text: parts.join("\n\n"), pages: doc.numPages };
  } finally {
    await task.destroy();
  }
}
