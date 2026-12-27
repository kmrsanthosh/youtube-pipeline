// Tutorial render: maps each section of the recording (intro, steps, outro) onto its narration
// window. The recording was paced to the narration, so the rate is close to 1; a slow page load is
// absorbed by playing a little faster (up to 1.6×) or holding the last frame.
import { renderFilm } from "../core/render-film";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TutorialProps, TutorialSegment } from "../../render/Tutorial";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { log } from "../core/log";
import { progress } from "../core/progress";
import type { Stage, StageContext } from "../core/runner";
import { replaceFile } from "../core/store";
import { DossierSchema, TimingsSchema } from "../schemas";
import { DemoSpecLlm, RecordingSchema, TutorialRequestSchema } from "./schemas";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");

export function buildTutorialProps(ctx: StageContext): TutorialProps {
  const { store, config } = ctx;
  const fps = config.render.fps;
  const rec = store.read("record/recording.json", RecordingSchema);
  const timings = store.read("voice/timings.json", TimingsSchema);
  const req = store.read("request.json", TutorialRequestSchema);
  const spec = store.read("spec.json", DemoSpecLlm);
  const dossier = store.read("dossier.json", DossierSchema);
  const f = (ms: number) => Math.round((ms / 1000) * fps);
  const tail = 1200;
  const total = timings.durationMs + tail;
  const paras = timings.paragraphs;

  // Narration windows: section k runs from paragraph k's start to paragraph k+1's start.
  const win = paras.map((p, k) => ({ start: k === 0 ? 0 : p.startMs, end: k + 1 < paras.length ? paras[k + 1]!.startMs : total }));
  const recEnd = rec.durationMs;
  const segments: TutorialSegment[] = [];
  const toComp: { recStart: number; recEnd: number; compStart: number; rate: number }[] = [];
  for (let k = 0; k < win.length; k++) {
    const rs = rec.sectionStartMs[k] ?? rec.offsetMs + win[k]!.start;
    const re = Math.min(rec.sectionStartMs[k + 1] ?? recEnd, recEnd);
    const narr = win[k]!.end - win[k]!.start;
    const raw = Math.max(1, re - rs) / Math.max(1, narr);
    const rate = Math.min(1.6, Math.max(0.75, raw));
    const playMs = Math.min(narr, (re - rs) / rate);
    segments.push({ from: f(win[k]!.start), duration: Math.max(1, f(win[k]!.end) - f(win[k]!.start)), trimBefore: f(rs), rate, playFrames: Math.max(1, f(playMs)) });
    toComp.push({ recStart: rs, recEnd: re, compStart: win[k]!.start, rate });
    if (Math.abs(raw - 1) > 0.25) log.info(`tutorial render: section ${k} retimed ×${raw.toFixed(2)}${raw !== rate ? " (clamped; held or trimmed)" : ""}`);
  }
  const clicks = rec.clicks.flatMap((c) => {
    const s = toComp.find((x) => c.atMs >= x.recStart && c.atMs < x.recEnd);
    return s ? [{ frame: f(s.compStart + (c.atMs - s.recStart) / s.rate), x: c.x, y: c.y }] : [];
  });
  const steps = rec.steps.map((s, i) => ({ title: s.title, from: f(win[i + 1]?.start ?? 0), duration: Math.max(1, f(win[i + 1]?.end ?? 0) - f(win[i + 1]?.start ?? 0)) }));
  const runClaims = dossier.claims.filter((c) => c.source === "RUN");
  const lines = [
    ...runClaims.filter((c) => /took \d+ actions/.test(c.text)).map((c) => c.text.replace(/^The working path took/, "Took")),
    ...runClaims.filter((c) => /^Failed action/.test(c.text)).slice(0, 2).map((c) => c.text.replace(/^Failed action: \w+ \w+ "([^"]*)".*$/, 'The docs\' "$1" wasn\'t there')),
    spec.expectedResult,
  ].slice(0, 4);
  return {
    fps,
    width: config.render.width,
    height: config.render.height,
    durationInFrames: f(total),
    narration: "narration.wav",
    recording: "recording.webm",
    title: `${req.task} in ${req.tool}`,
    tool: req.tool,
    version: spec.toolVersion,
    testedOn: rec.recordedAt.slice(0, 10),
    channel: ctx.bible.name.startsWith("TODO") ? "THIS CHANNEL" : ctx.bible.name,
    segments,
    steps,
    clicks,
    outro: { from: f((win.at(-1)?.start ?? 0) + 800), lines },
  };
}

export const tutorialRenderStage: Stage = {
  name: "render",
  inputs: () => ["record/recording.json", "record/recording.webm", "voice/timings.json", "voice/narration.wav", "dossier.json", "spec.json"],
  outputs: ["final.mp4", "render/props.json"],
  prompts: [],
  configKeys: ["render"],
  extraHash: () => fs.readFileSync(path.join(path.dirname(ENTRY), "Tutorial.tsx"), "utf8"),
  run: async (ctx) => {
    const { store } = ctx;
    const props = buildTutorialProps(ctx);
    store.writeJson("render/props.json", props);
    const pub = store.path("render-public");
    fs.rmSync(pub, { recursive: true, force: true });
    fs.mkdirSync(pub, { recursive: true });
    fs.copyFileSync(store.path("record/recording.webm"), path.join(pub, "recording.webm"));
    fs.copyFileSync(store.path("voice/narration.wav"), path.join(pub, "narration.wav"));
    const { bundle } = await import("@remotion/bundler");
    const { selectComposition } = await import("@remotion/renderer");
    await prepareRenderBrowser(ctx.config);
    const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
    const composition = await selectComposition({ serveUrl, id: "Tutorial", inputProps: props, chromiumOptions: CHROMIUM_OPTIONS });
    const out = store.path("final.partial.mp4");
    let last = -10;
    await renderFilm(ctx.config, {
      serveUrl,
      composition,
      inputProps: { ...props },
      audio: props.narration ? path.join(pub, props.narration) : null,
      output: out,
      onProgress: (done) => {
        progress(done);
        const pct = Math.floor(done * 100);
        if (pct >= last + 10) {
          last = pct;
          log.info(`render: ${pct}%`);
        }
      },
    });
    replaceFile(out, store.path("final.mp4"));
    fs.rmSync(pub, { recursive: true, force: true });
    return { status: "done", message: `final.mp4 (${(props.durationInFrames / props.fps / 60).toFixed(1)} min), ${props.clicks.length} zooms` };
  },
};


