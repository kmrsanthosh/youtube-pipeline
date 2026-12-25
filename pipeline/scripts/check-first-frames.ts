// Films are drawn in parts by several browser tabs, so any frame may be the first a tab draws. It
// must look the same as when the tab has already drawn others. This draws a frame of every kind of
// shot both ways and compares them. Run it after adding or changing a shot that measures or loads:
//   npx tsx scripts/check-first-frames.ts [part of n, e.g. 1/2]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderFrames, selectComposition } from "@remotion/renderer";
import { sampleProps } from "../render/sample";
import { CHROMIUM_OPTIONS } from "../src/core/gpu";
import { ffmpeg, parseAviFrames } from "../src/core/media";

const [part, of] = (process.argv[2] ?? "1/1").split("/").map(Number) as [number, number];
const W = 480;
const H = 270;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "first-frames-"));
const gray = async (file: string) => {
  await ffmpeg(["-i", file, "-vf", `scale=${W}:${H},format=gray`, "-c:v", "rawvideo", "-f", "avi", `${file}.avi`]);
  return parseAviFrames(fs.readFileSync(`${file}.avi`), W * H)[0]!;
};
const serveUrl = await bundle({ entryPoint: path.resolve("render/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Documentary", inputProps: sampleProps, chromiumOptions: CHROMIUM_OPTIONS });
let bad = 0;
try {
  for (const [i, shot] of sampleProps.shots.entries()) {
    if (i % of !== part - 1) continue;
    const frame = shot.startFrame + Math.round(shot.durationInFrames * 0.7);
    // A new browser every time: a used one has the fonts at hand, which hides the difference.
    const draw = async (from: number) => {
      const out = path.join(dir, `${shot.id}-${from}`);
      await renderFrames({ serveUrl, composition, inputProps: sampleProps, imageFormat: "jpeg", jpegQuality: 100, scale: 0.5, concurrency: 1, muted: true, logLevel: "error", chromiumOptions: CHROMIUM_OPTIONS, frameRange: [from, frame], outputDir: out, onStart: () => undefined, onFrameUpdate: () => undefined });
      const last = fs.readdirSync(out).sort().at(-1)!;
      return gray(path.join(out, last));
    };
    const cold = await draw(frame);
    const warm = await draw(frame - 2);
    const diff = cold.reduce((n, v, k) => n + Math.abs(v - warm[k]!), 0) / cold.length;
    if (diff > 0.5) bad++;
    console.log(`${diff > 0.5 ? "DIFFERENT" : "same     "} ${shot.data.type} (frame ${frame}, mean difference ${diff.toFixed(2)})`);
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
