// Renders still frames of the sample composition, for checking the look without a full render.
// Usage: npx tsx scripts/render-stills.ts <outDir> [frame...]
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { sampleProps } from "../render/sample";
import { loadConfig } from "../src/core/config";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../src/core/gpu";

const out = process.argv[2] ?? "stills";
const frames = process.argv.slice(3).map(Number);
await prepareRenderBrowser(loadConfig(path.resolve(".")));
const serveUrl = await bundle({ entryPoint: path.resolve("render/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Documentary", inputProps: sampleProps, chromiumOptions: CHROMIUM_OPTIONS });
for (const frame of frames.length ? frames : sampleProps.shots.map((s) => s.startFrame + 140)) {
  const file = path.resolve(out, `frame-${String(frame).padStart(5, "0")}.png`);
  await renderStill({ serveUrl, composition, frame, output: file, inputProps: sampleProps, chromiumOptions: CHROMIUM_OPTIONS });
  console.log(file);
}
