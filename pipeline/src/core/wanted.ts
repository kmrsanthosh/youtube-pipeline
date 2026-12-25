// Pictures no library had. Some free sites forbid programs from searching or downloading, so a person does
// that part: the film's list opens the right search on each site, and the file found is kept in the library
// under a name the next search will match, with its licence beside it.
import fs from "node:fs";
import path from "node:path";
import { imageSize } from "./image-size";

export interface Wanted {
  shot: string;
  atMs: number;
  query: string;
  narration: string;
  caption: string | null;
  film: boolean;
  slug: string;
}

/** The sites a person can fetch from, and what each one's files are licensed as. */
export const HAND_SITES: Record<string, { name: string; license: string; licenseUrl: string | null; films: boolean; photos: boolean; search: (w: Wanted) => string }> = {
  burst: { name: "Burst", license: "Burst license", licenseUrl: "https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved", films: false, photos: true, search: (w) => `https://burst.shopify.com/photos/search?q=${encodeURIComponent(w.query)}` },
  adobe: { name: "Adobe Stock (free collection)", license: "Adobe Stock standard license", licenseUrl: "https://stock.adobe.com/license-terms", films: true, photos: true, search: (w) => `https://stock.adobe.com/search/free?k=${encodeURIComponent(w.query)}` },
  mixkit: { name: "Mixkit", license: "Mixkit Stock Video Free License", licenseUrl: "https://mixkit.co/license/", films: true, photos: false, search: (w) => `https://mixkit.co/free-stock-video/discover/${w.slug}/` },
  stocksnap: { name: "StockSnap", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", films: false, photos: true, search: (w) => `https://stocksnap.io/search/${encodeURIComponent(w.query)}` },
  picjumbo: { name: "picjumbo", license: "picjumbo license", licenseUrl: "https://picjumbo.com/faq-and-terms/", films: false, photos: true, search: (w) => `https://picjumbo.com/?s=${encodeURIComponent(w.query)}` },
};
/** Your own work has no search to open. */
export const OWN_WORK = "own";

export const slugOf = (query: string) => query.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);

/** The searches worth opening for one picture: films first when the plan wanted film. */
export const searchesFor = (w: Wanted) =>
  Object.entries(HAND_SITES).filter(([, s]) => s.photos || w.film).sort(([, a], [, b]) => (w.film ? Number(b.films) - Number(a.films) : 0)).map(([id, s]) => ({ id, name: s.name, url: s.search(w) }));

const PHOTO = ["jpg", "jpeg", "png"], CLIP = ["mp4", "mov", "webm"];
export const kindOf = (ext: string): "photo" | "clip" | null => (PHOTO.includes(ext) ? "photo" : CLIP.includes(ext) ? "clip" : null);

/** The library file that already answers this one, if you added it. */
export function foundFor(w: Wanted, photosDir: string, footageDir: string): string | null {
  for (const [dir, exts] of [[photosDir, PHOTO], [footageDir, CLIP]] as const) for (const e of exts) if (fs.existsSync(path.join(dir, `${w.slug}.${e}`))) return `${w.slug}.${e}`;
  return null;
}

/** Files a finished download in the library, named for the picture it answers, with its licence in index.json. */
export function keepFound(temp: string, ext: string, w: Wanted, site: string, dirs: { photos: string; footage: string }): string {
  const kind = kindOf(ext);
  if (!kind) throw new Error("use a jpg or png picture, or an mp4, mov or webm clip");
  if (kind === "clip" && !w.film) throw new Error("the film wants a photograph here: use a jpg or png");
  if (site !== OWN_WORK && !Object.hasOwn(HAND_SITES, site)) throw new Error("say where the file came from");
  const head = Buffer.alloc(12);
  const fd = fs.openSync(temp, "r");
  fs.readSync(fd, head, 0, 12, 0);
  fs.closeSync(fd);
  if (kind === "photo" ? !imageSize(fs.readFileSync(temp)) : head.toString("latin1", 4, 8) !== "ftyp" && head.readUInt32BE(0) !== 0x1a45dfa3) throw new Error(`that file isn't a ${ext} the pipeline can read`);
  const dir = kind === "photo" ? dirs.photos : dirs.footage;
  const file = `${w.slug}.${ext}`;
  fs.mkdirSync(dir, { recursive: true });
  const index = path.join(dir, "index.json");
  const notes = fs.existsSync(index) ? (JSON.parse(fs.readFileSync(index, "utf8")) as { file: string }[]) : [];
  fs.copyFileSync(temp, path.join(dir, file));
  const from = HAND_SITES[site];
  const note = { file, title: w.query, ...(from ? { license: from.license, licenseUrl: from.licenseUrl, url: from.search(w) } : { license: "Supplied by the channel" }) };
  fs.writeFileSync(index, `${JSON.stringify([...notes.filter((n) => n.file !== file), note], null, 2)}\n`);
  return file;
}

export function wantedList(wanted: Wanted[], video: string): string {
  if (!wanted.length) return "# Pictures to find by hand\n\nNone: every planned picture was found.\n";
  return [
    `# Pictures to find by hand (${wanted.length})`,
    "",
    "The libraries the pipeline can search had nothing that fits these. The film works without them (the source document or the shot before stands in), so this is optional.",
    "",
    "The control panel shows this list with a place to add each file. Without it: open a link, download what fits, save it under the name given, then run:",
    "",
    `    npm run pipe -- rerun ${video} --from assets`,
    "",
    ...wanted.flatMap((w) => [
      `## About ${Math.floor(w.atMs / 60000)}:${String(Math.floor((w.atMs % 60000) / 1000)).padStart(2, "0")}: ${w.query}`,
      "",
      `- Heard: "${w.narration}"`,
      ...(w.caption ? [`- Hoped for: ${w.caption}`] : []),
      `- Save a photo as \`library/photos/${w.slug}.jpg\`${w.film ? `, or a clip as \`library/footage/${w.slug}.mp4\`` : ""}`,
      `- Look on: ${searchesFor(w).map((s) => `[${s.name}](${s.url})`).join(", ")}`,
      "",
    ]),
  ].join("\n");
}
