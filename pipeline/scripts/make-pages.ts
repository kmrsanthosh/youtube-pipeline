// Draws the four typed pages that lie on the tables of the 3D scenes (run once; the PNGs are committed).
// They look like real letters and contracts from any distance a camera takes, and say nothing: the words are
// made of syllables, so no viewer can read a claim into them. They replace a pattern of grey bars, which up
// close looked like a redacted file.
// Usage: npx tsx scripts/make-pages.ts
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { rng } from "../src/audio/dsp";

const [W, H, X, RIGHT] = [1240, 1754, 150, 1090];
const PARTS = "ra le ti mo ven sar dor el pri con tas nem ul per qua sil tor em ad vis lan cor ine dus ple gra ment ora".split(" ");
const dir = path.resolve("scenes3d", "library", "pages");
fs.mkdirSync(dir, { recursive: true });

for (let page = 1; page <= 4; page++) {
  const r = rng(page * 977);
  const word = () => Array.from({ length: 1 + Math.floor(r() * 3) }, () => PARTS[Math.floor(r() * PARTS.length)]).join("");
  const big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const out: string[] = [];
  const text = (x: number, y: number, s: string, size: number, more = "") => out.push(`<text x="${x}" y="${y}" font-size="${size}" ${more}>${s}</text>`);
  const line = (width: number, size: number) => {
    let s = "";
    while ((s.length + 8) * size * 0.46 < width) s += `${s ? " " : ""}${word()}${r() < 0.1 ? "," : ""}`;
    return s;
  };
  text(page % 2 ? X : W / 2, 170, `${big(word())} ${big(word())}`, page === 1 ? 46 : 38, `font-weight="700" ${page % 2 ? "" : 'text-anchor="middle"'}`);
  text(page % 2 ? X : W / 2, 212, line(420, 20), 20, page % 2 ? "" : 'text-anchor="middle"');
  out.push(`<path d="M${X} 246H${RIGHT}" stroke="#222" stroke-width="${page === 3 ? 5 : 2}"/>`);
  let y = 320;
  for (let part = 1; y < 1330; part++) {
    if (page !== 1) {
      text(X, y, `${part}.  ${big(word())} ${word()}`, 25, 'font-weight="700"');
      y += 42;
    }
    if (page === 4 && part === 2) {
      for (let k = 0; k < 7; k++, y += 40) {
        text(X + 20, y, line(380, 22), 22);
        text(RIGHT - 20, y, "––––––", 22, 'text-anchor="end"');
        out.push(`<path d="M${X} ${y + 12}H${RIGHT}" stroke="#777" stroke-width="1"/>`);
      }
      y += 30;
      continue;
    }
    const rows = 4 + Math.floor(r() * 4);
    for (let k = 0; k < rows && y < 1370; k++, y += 36) {
      const last = k === rows - 1;
      text(X, y, last ? `${line((RIGHT - X) * (0.3 + r() * 0.5), 25)}.` : line(RIGHT - X, 25), 25);
    }
    y += 30;
  }
  // Where it is signed: two rules, and a hand that ran over one of them.
  for (const x of [X, 680]) out.push(`<path d="M${x} 1540h360" stroke="#222" stroke-width="2"/>`), text(x, 1574, big(word()), 20);
  if (page !== 1) {
    let d = `M${X + 20} 1528`;
    for (let k = 0; k < 9; k++) d += `q${14 + r() * 14} ${-60 - r() * 40} ${20 + r() * 12} ${-6 + r() * 14}t${10 + r() * 10} ${r() * 12 - 6}`;
    out.push(`<path d="${d}" fill="none" stroke="#1B2C5E" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  text(W / 2, 1668, `– ${page} –`, 20, 'text-anchor="middle"');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/><g font-family="Times New Roman, Georgia, serif" fill="#1E1C1A">${out.join("")}</g></svg>`;
  await sharp(Buffer.from(svg)).png({ palette: true, colours: 32 }).toFile(path.join(dir, `page-${page}.png`));
}
console.log(`4 pages in ${dir}`);
