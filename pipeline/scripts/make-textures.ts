// Draws the paper textures the render uses (run once; the PNGs are committed). Baking them replaces
// an SVG noise filter that ran on every frame, which was both slow at 4K and flat to look at.
// Usage: npx tsx scripts/make-textures.ts
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { rng } from "../src/audio/dsp";

function png(w: number, h: number, px: Uint8Array, channels: 1 | 2 | 3): Buffer {
  const crcT = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.concat([Buffer.from(type), data]);
    let c = 0xffffffff;
    for (const b of t) c = crcT[(c ^ b) & 255]! ^ (c >>> 8);
    const out = Buffer.alloc(8 + t.length);
    out.writeUInt32BE(data.length, 0);
    t.copy(out, 4);
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 4 + t.length);
    return out;
  };
  const row = w * channels;
  const raw = Buffer.alloc((row + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (row + 1)] = 1; // "sub" filter
    for (let x = 0; x < row; x++) raw[y * (row + 1) + 1 + x] = (px[y * row + x]! - (x >= channels ? px[y * row + x - channels]! : 0)) & 255;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 1 ? 0 : channels === 2 ? 4 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Tileable value noise with `cx` by `cy` cells. */
function tileNoise(w: number, h: number, cx: number, cy: number, seed: number): Float32Array {
  const r = rng(seed);
  const g = Float32Array.from({ length: cx * cy }, () => r());
  const out = new Float32Array(w * h);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) {
    const v = (y / h) * cy;
    const y0 = Math.floor(v);
    const fy = s(v - y0);
    for (let x = 0; x < w; x++) {
      const u = (x / w) * cx;
      const x0 = Math.floor(u);
      const fx = s(u - x0);
      const at = (i: number, j: number) => g[(j % cy) * cx + (i % cx)]!;
      out[y * w + x] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }
  }
  return out;
}

const dir = path.resolve("render", "textures");
fs.mkdirSync(dir, { recursive: true });
const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

// Paper: fine tooth, soft mottling and a few pressed fibres. Neutral grey around 128-ish white,
// laid over any colour with multiply. Tiles seamlessly.
{
  const n = 640;
  const r = rng(7);
  const v = new Float32Array(n * n).fill(246);
  for (const [c, a, sd] of [[5, 7, 1], [14, 5, 2], [60, 5, 3], [210, 8, 4], [420, 7, 5]] as const) {
    const t = tileNoise(n, n, c, c, sd);
    for (let i = 0; i < v.length; i++) v[i]! += (t[i]! - 0.5) * a;
  }
  for (let k = 0; k < 420; k++) {
    let x = r() * n;
    let y = r() * n;
    let a = r() * Math.PI * 2;
    const dark = (r() < 0.7 ? -1 : 1) * (2 + r() * 5);
    const steps = 14 + r() * 46;
    for (let s = 0; s < steps; s++) {
      const i = (((y | 0) + n) % n) * n + (((x | 0) + n) % n);
      v[i]! += dark * Math.sin((s / steps) * Math.PI);
      x += Math.cos(a);
      y += Math.sin(a);
      a += (r() - 0.5) * 0.35;
    }
  }
  fs.writeFileSync(path.join(dir, "paper.png"), png(n, n, Uint8Array.from(v, clamp), 1));
}

// The desk: the same width as the frame, so it tiles without a seam when the camera swings across it.
{
  const w = 1920;
  const h = 1080;
  const v = new Float32Array(w * h).fill(243);
  for (const [cx, cy, a, sd] of [[4, 3, 16, 11], [9, 5, 9, 12], [30, 17, 5, 13], [240, 135, 5, 14], [960, 540, 9, 15]] as const) {
    const t = tileNoise(w, h, cx, cy, sd);
    for (let i = 0; i < v.length; i++) v[i]! += (t[i]! - 0.5) * a;
  }
  // The faint long weave of a worn blotter.
  const weave = tileNoise(w, h, 1920 / 4, 9, 16);
  const weft = tileNoise(w, h, 14, 1080 / 4, 17);
  for (let i = 0; i < v.length; i++) v[i]! += (weave[i]! - 0.5) * 6 + (weft[i]! - 0.5) * 6;
  fs.writeFileSync(path.join(dir, "desk.png"), png(w, h, Uint8Array.from(v, clamp), 1));
}

// Film grain: eight-bit noise with alpha, moved to a new offset every other frame.
{
  const n = 512;
  const r = rng(99);
  const px = new Uint8Array(n * n * 2);
  const soft = tileNoise(n, n, 256, 256, 21);
  for (let i = 0; i < n * n; i++) {
    const g = (r() + r() + r()) / 3 - 0.5 + (soft[i]! - 0.5) * 0.35;
    px[i * 2] = g > 0 ? 255 : 0;
    px[i * 2 + 1] = clamp(Math.abs(g) * 150);
  }
  fs.writeFileSync(path.join(dir, "grain.png"), png(n, n, px, 2));
}
for (const f of fs.readdirSync(dir)) console.log(f, Math.round(fs.statSync(path.join(dir, f)).size / 1024) + " KB");
