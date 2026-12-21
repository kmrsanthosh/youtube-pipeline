// Stage 9: render. Builds the composition props from the shot list, dossier and word timings,
// refuses to render if any asset lacks a ledger entry, then renders with Remotion.
import { renderQuality } from "../core/render-quality";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { speechSpans } from "../../render/ducking";
import type { RenderProps, RenderShot, ShotData } from "../../render/types";
import { formatValue, locateQuote } from "../checks/format";
import { timeShots } from "../checks/visual";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { DossierSchema, LedgerSchema, TimingsSchema, type Dossier, type Shot } from "../schemas";
import { z } from "zod";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");
const ShotsFile = z.object({ shots: z.array(z.custom<Shot>()) });
const PUBLIC = "render-public";

function sourceTag(d: Dossier, claimIds: string[], seriesIds: string[]): string | null {
  const s = dossierSourceFor(d, claimIds);
  if (s) return s.title.length > 72 ? `${s.title.slice(0, 71)}…` : s.title;
  const ds = d.dataSeries.find((x) => seriesIds.includes(x.id));
  return ds ? ds.source.split(",")[0]!.slice(0, 90) : null;
}

function dossierSourceFor(d: Dossier, claimIds: string[]) {
  const c = d.claims.find((x) => claimIds.includes(x.id));
  return c ? d.sources.find((s) => s.id === c.source) : undefined;
}

/** Turns a planned shot into fully resolved render data. Throws if the data can't be resolved. */
export function shotData(ctx: Pick<StageContext, "store">, shot: Shot, d: Dossier, ledgerFiles: Map<string, string>): ShotData {
  const claim = (id: string) => {
    const c = d.claims.find((x) => x.id === id);
    if (!c) throw new Error(`${shot.id}: unknown claim ${id}`);
    return c;
  };
  switch (shot.type) {
    case "chart":
    case "scene3d": {
      if (shot.series.length) {
        const series = shot.series.map((sid) => d.dataSeries.find((x) => x.id === sid)!).filter(Boolean);
        const first = series[0]!;
        const fmt = (y: number) => formatValue(y, first.unit);
        if (shot.type === "chart" && (series.length > 1 || first.points.length > 8)) {
          return {
            type: "chart",
            kind: "line",
            unit: first.unit,
            series: series.map((s) => ({ name: s.title, points: s.points.map((p) => ({ x: p.x, y: p.y, display: fmt(p.y) })) })),
            highlightX: shot.highlight,
          };
        }
        const bars = first.points.slice(-8).map((p) => ({ label: p.x, value: p.y, display: fmt(p.y), highlight: p.x === shot.highlight }));
        return shot.type === "chart" ? { type: "chart", kind: "bar", unit: first.unit, bars } : { type: "scene3d", unit: first.unit, bars, clip: null };
      }
      const cs = shot.claims.map(claim).filter((c) => c.value !== null);
      const bars = cs.map((c, i) => ({
        label: shot.labels[i] ?? c.id,
        value: c.value!,
        display: formatValue(c.value!, c.unit),
        highlight: shot.highlight === c.id || shot.highlight === shot.labels[i],
      }));
      if (!bars.some((b) => b.highlight) && bars.length) bars[bars.length - 1]!.highlight = true;
      const unit = cs[0]?.unit ?? "";
      return shot.type === "chart" ? { type: "chart", kind: "bar", unit, bars } : { type: "scene3d", unit, bars, clip: null };
    }
    case "document": {
      const c = claim(shot.claims[0]!);
      const src = d.sources.find((s) => s.id === c.source)!;
      const text = ctx.store.readText(src.file).replace(/^URL:[^\n]*\nTitle:[^\n]*\nRetrieved:[^\n]*\n\n/, "");
      const at = locateQuote(text, c.quote);
      if (!at) throw new Error(`${shot.id}: quote for ${c.id} not found in ${src.file}`);
      const clean = (s: string) => s.replace(/\s+/g, " ");
      // Enough context to show it's a real page, short enough to stay on the sheet.
      const before = clean(text.slice(Math.max(0, at.start - 240), at.start));
      const after = clean(text.slice(at.end, at.end + 220));
      return {
        type: "document",
        title: src.title,
        publisher: src.publisher,
        before: (at.start > 240 ? "…" : "") + before.replace(/^\S*\s/, ""),
        quote: clean(text.slice(at.start, at.end)),
        after: after.replace(/\s\S*$/, "") + "…",
      };
    }
    case "quote": {
      const c = claim(shot.claims[0]!);
      const src = d.sources.find((s) => s.id === c.source)!;
      const m = /"([^"]+)"/.exec(c.text) ?? /"([^"]+)"/.exec(c.quote.replace(/[“”]/g, '"'));
      return { type: "quote", text: m?.[1] ?? c.quote, attribution: c.text.split(":")[0]!.replace(/^CEO\s+/, "") || src.publisher };
    }
    case "number": {
      const c = claim(shot.claims[0]!);
      return { type: "number", display: formatValue(c.value!, c.unit), label: shot.heading ?? c.text };
    }
    case "timeline": {
      const items = shot.timelineItems.map((i) => d.timeline[i]).filter((x) => x !== undefined).map((t) => ({ date: t.date, label: t.event }));
      const cur = Number(shot.highlight);
      return { type: "timeline", items, current: Number.isInteger(cur) ? Math.max(0, Math.min(items.length - 1, shot.timelineItems.indexOf(cur) >= 0 ? shot.timelineItems.indexOf(cur) : cur)) : items.length - 1 };
    }
    case "photo": {
      const assetId = shot.assets[0];
      const file = assetId ? ledgerFiles.get(assetId) : undefined;
      if (!file) throw new Error(`${shot.id}: photo has no licensed asset`);
      return { type: "photo", src: path.basename(file), credit: "" };
    }
  }
}

export function buildRenderProps(ctx: StageContext): { props: RenderProps; publicFiles: { from: string; to: string }[] } {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const { shots } = store.read("shots.json", ShotsFile);
  const timings = store.read("voice/timings.json", TimingsSchema);
  const ledger = [
    ...store.read("assets/ledger.json", LedgerSchema).entries,
    ...store.read("voice/ledger.json", LedgerSchema).entries,
    ...(store.has("scenes3d/ledger.json") ? store.read("scenes3d/ledger.json", LedgerSchema).entries : []),
  ];
  const clips = store.has("scenes3d/index.json") ? store.readJson<Record<string, string>>("scenes3d/index.json") : {};
  const ledgerById = new Map(ledger.map((e) => [e.id, e]));

  // License gate: every asset a shot uses, the narration and the music must have a ledger record.
  const missing = shots.flatMap((s) => (s.assets.length ? s.assets : ["(none)"]).filter((a) => !ledgerById.has(a)).map((a) => `${s.id}:${a}`));
  if (!ledgerById.has("voice")) missing.push("narration");
  if (missing.length) throw new Error(`Render blocked: no license record for ${missing.join(", ")}`);

  const fps = config.render.fps;
  const toFrame = (ms: number) => Math.round((ms / 1000) * fps);
  const tailMs = 1500;
  const totalMs = timings.durationMs + tailMs;
  const starts = timings.words.map((w) => w.startMs);
  const timed = timeShots(shots, starts, totalMs);
  const ledgerFiles = new Map(ledger.filter((e) => e.file).map((e) => [e.id, e.file!]));
  const publicFiles: { from: string; to: string }[] = [{ from: store.path(timings.audioFile), to: "narration.wav" }];

  const renderShots: RenderShot[] = timed.map((t) => {
    const data = shotData(ctx, t.shot, dossier, ledgerFiles);
    if (data.type === "scene3d" && clips[t.shot.id] && ledgerById.has(`blender-${t.shot.id}`)) {
      data.clip = `${t.shot.id}.mp4`;
      publicFiles.push({ from: store.path(clips[t.shot.id]!), to: data.clip });
    }
    if (data.type === "photo") {
      const e = ledgerById.get(t.shot.assets[0]!)!;
      publicFiles.push({ from: store.path(e.file!), to: data.src });
      data.credit = e.attribution ?? e.license;
    }
    return {
      id: t.shot.id,
      startFrame: toFrame(t.startMs),
      durationInFrames: Math.max(1, toFrame(t.endMs) - toFrame(t.startMs)),
      heading: t.shot.type === "number" ? null : t.shot.heading,
      note: t.shot.note ?? null,
      sourceTag: t.shot.type === "photo" ? null : sourceTag(dossier, t.shot.claims, t.shot.series),
      data,
    };
  });

  const music = ledger.find((e) => e.kind === "music" && e.file);
  if (music) publicFiles.push({ from: store.path(music.file!), to: path.basename(music.file!) });

  // Chapter titles appear at the first word of each chapter's first beat.
  const outline = store.readJson<{ chapters: { title: string; beatIndex: number }[] }>("outline.json");
  const script = store.readJson<{ paragraphs: { id: string; beat: number }[] }>("script.json");
  const chapters = outline.chapters.flatMap((c) => {
    const p = script.paragraphs.find((x) => x.beat === c.beatIndex);
    const para = p && timings.paragraphs.find((x) => x.id === p.id);
    return para ? [{ title: c.title, startFrame: toFrame(para.startMs) }] : [];
  });

  const captions = config.render.burnSubtitles
    ? chunkCaptions(timings.words).map((c) => ({ startFrame: toFrame(c.startMs), endFrame: toFrame(c.endMs), text: c.text }))
    : null;

  return {
    props: {
      fps,
      width: config.render.width,
      height: config.render.height,
      durationInFrames: toFrame(totalMs),
      style: ctx.bible.visual_style,
      narration: "narration.wav",
      music: music ? path.basename(music.file!) : null,
      musicVolume: 0.12,
      musicDuck: speechSpans(timings.words, fps),
      shots: renderShots,
      chapters,
      captions,
    },
    publicFiles,
  };
}

function chunkCaptions(words: { text: string; startMs: number; endMs: number }[]) {
  const out: { startMs: number; endMs: number; text: string }[] = [];
  let cur: typeof words = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 7 || /[.!?]$/.test(w.text)) {
      out.push({ startMs: cur[0]!.startMs, endMs: w.endMs, text: cur.map((x) => x.text).join(" ") });
      cur = [];
    }
  }
  if (cur.length) out.push({ startMs: cur[0]!.startMs, endMs: cur.at(-1)!.endMs, text: cur.map((x) => x.text).join(" ") });
  return out;
}

export const renderStage: Stage = {
  name: "render",
  inputs: () => ["shots.json", "assets/ledger.json", "voice/timings.json", "voice/ledger.json", "voice/narration.wav", "dossier.json", "outline.json", "scenes3d/index.json"],
  outputs: ["final.mp4", "render/props.json"],
  prompts: [],
  configKeys: ["render"],
  extraHash: () => renderCodeHash(),
  run: async (ctx) => {
    const { props, publicFiles } = buildRenderProps(ctx);
    ctx.store.writeJson("render/props.json", props);
    const pub = ctx.store.path(PUBLIC);
    fs.rmSync(pub, { recursive: true, force: true });
    fs.mkdirSync(pub, { recursive: true });
    for (const f of publicFiles) fs.copyFileSync(f.from, path.join(pub, f.to));

    const { bundle } = await import("@remotion/bundler");
    const { renderMedia, selectComposition, ensureBrowser } = await import("@remotion/renderer");
    log.info("render: preparing the browser (downloads once, about 100 MB)");
    await ensureBrowser();
    log.info("render: bundling compositions");
    const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
    const composition = await selectComposition({ serveUrl, id: "Documentary", inputProps: props });
    const out = ctx.store.path("final.partial.mp4");
    let lastPct = -10;
    const started = Date.now();
    await renderMedia({
      serveUrl,
      composition,
      inputProps: props,
      ...renderQuality(ctx.config),
      outputLocation: out,
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 100);
        if (pct >= lastPct + 10) {
          lastPct = pct;
          log.info(`render: ${pct}%`);
        }
      },
    });
    fs.renameSync(out, ctx.store.path("final.mp4"));
    fs.rmSync(pub, { recursive: true, force: true });
    const mins = ((Date.now() - started) / 60000).toFixed(1);
    return { status: "done", message: `final.mp4 (${(props.durationInFrames / props.fps / 60).toFixed(1)} min) rendered in ${mins} min` };
  },
};

/** A change to the Remotion components re-renders videos on the next run. */
function renderCodeHash(): string {
  const dir = path.dirname(ENTRY);
  // Thumbnail, tutorial and sample code don't affect the documentary, so changing them never re-renders one.
  const files = fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(tsx?|css)$/.test(f) && !/Thumbnail\.tsx$|Tutorial\.tsx$|Short\.tsx$|sample\.ts$/.test(f))
    .sort();
  return sha256(files.map((f) => `${f}:${sha256(fs.readFileSync(path.join(dir, f)))}`).join("|"));
}
