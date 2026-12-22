// Stage 9: render. Builds the composition props from the shot list, dossier and word timings,
// refuses to render if any asset lacks a ledger entry, then renders with Remotion.
import { renderQuality } from "../core/render-quality";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lead, CUT } from "../../render/timing";
import type { RenderProps, RenderShot, ShotData } from "../../render/types";
import { formatValue, locateQuote } from "../checks/format";
import { locate } from "../data/gazetteer";
import { chapterCards, planCues, planEnter } from "../direct";
import { timeShots } from "../checks/visual";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { DossierSchema, LedgerSchema, OutlineSchema, ScriptSchema, TimingsSchema, type Dossier, type LedgerEntry, type Outline, type Shot } from "../schemas";
import { shareOf } from "./visualplan";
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
export function shotData(ctx: Pick<StageContext, "store">, shot: Shot, d: Dossier, ledgerFiles: Map<string, string>, insight?: Outline["computedInsight"]): ShotData {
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
            ticks: axisTicks(series.flatMap((s) => s.points.map((p) => p.y))).map((y) => ({ y, display: fmt(y) })),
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
      const before = clean(text.slice(Math.max(0, at.start - 420), at.start));
      const after = clean(text.slice(at.end, at.end + 900));
      return {
        type: "document",
        title: src.title,
        publisher: src.publisher,
        before: (at.start > 420 ? "…" : "") + before.replace(/^\S*\s/, ""),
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
      return { type: "photo", src: path.basename(file), credit: "", caption: shot.caption ?? null, aspect: shot.aspect, focus: shot.focus, treatment: shot.fillsFrame !== false && (shot.aspect ?? 1.78) >= 1.25 ? "full" : "print" };
    }
    case "footage": {
      const file = shot.assets[0] ? ledgerFiles.get(shot.assets[0]) : undefined;
      if (!file) throw new Error(`${shot.id}: footage has no licensed asset`);
      return { type: "footage", src: path.basename(file), credit: "", caption: shot.caption ?? null };
    }
    case "statement":
      return { type: "statement", text: shot.text!.trim(), emphasis: shot.emphasis ?? null };
    case "share": {
      const c = shot.claims[0] ? claim(shot.claims[0]) : null;
      if (!c && !insight) throw new Error(`${shot.id}: no computed insight to show`);
      const value = c ? c.value! : insight!.result;
      const unit = c ? c.unit : insight!.resultUnit;
      return { type: "share", value: shareOf(value, unit) ?? 0, display: roundShare(formatValue(value, /percent|%/.test(unit ?? "") ? unit : "percent"), c !== null), label: shot.caption ?? c?.text ?? "", rest: null };
    }
    case "insight": {
      if (!insight) throw new Error(`${shot.id}: no computed insight to show`);
      const shown = insight.inputs.map((inp, i) => {
        const [sid, x] = (inp.series ?? "").split("@");
        const unit = inp.claim ? claim(inp.claim).unit : (d.dataSeries.find((s) => s.id === sid)?.unit ?? null);
        const name = inp.name.replace(/_/g, " ");
        return { name: inp.name, label: shot.labels.length === insight.inputs.length ? shot.labels[i]! : name.charAt(0).toUpperCase() + name.slice(1) + (x ? `, ${x}` : ""), display: formatValue(inp.value, unit) };
      });
      const pct = /percent|%|share/i.test(insight.resultUnit);
      return { type: "insight", inputs: shown.map(({ label, display }) => ({ label, display })), working: working(insight.expression, shown, pct), result: `${roundShare(formatValue(insight.result, insight.resultUnit), false)}${/^x$|times|multiple/i.test(insight.resultUnit.trim()) ? "×" : ""}`, label: shot.caption ?? "" };
    }
    case "flow":
      return {
        type: "flow",
        nodes: shot.nodes.map((n, i) => ({ label: n.label, display: n.claim ? formatValue(claim(n.claim).value!, claim(n.claim).unit) : null, highlight: shot.highlight === String(i) || (shot.highlight !== null && (shot.highlight === n.label || shot.highlight === n.claim)) })),
        links: shot.links,
      };
    case "map": {
      const places = shot.places.flatMap((p) => {
        const at = locate(p.name, p.region, p.country);
        return at ? [{ name: p.name, label: p.label, lon: at.lon, lat: at.lat, region: at.region, highlight: shot.highlight === p.name, us: at.us }] : [];
      });
      if (!places.length) throw new Error(`${shot.id}: none of its places are on the map`);
      return { type: "map", us: places.every((p) => p.us), places: places.map(({ us: _us, ...p }) => p), route: shot.route };
    }
  }
}

/** A computed 67.3% is said, and so shown, as 67%. A source's own decimals stay as published. */
const roundShare = (display: string, published: boolean) => (published || !/^\d{2,}\.\d+%$/.test(display) ? display : `${Math.round(parseFloat(display))}%`);

/** "(fees / operating_income) * 100" as someone would write it by hand: "$3.3B ÷ $4.9B". */
function working(expression: string, inputs: { name: string; display: string }[], percent: boolean): string {
  let s = expression;
  if (percent) s = s.replace(/\s*\*\s*100(\.0+)?\s*$/, "").replace(/^\s*100\s*\*\s*/, "");
  s = s.trim();
  if (/^\([^()]*\)$/.test(s)) s = s.slice(1, -1);
  for (const i of [...inputs].sort((a, b) => b.name.length - a.name.length)) s = s.replace(new RegExp(`\\b${i.name}\\b`, "g"), i.display);
  s = s.replace(/\s*\*\s*/g, " × ").replace(/\s*\/\s*/g, " ÷ ").replace(/\s+-\s+/g, " − ").replace(/\s+/g, " ");
  return s.length <= 34 ? s : "Work it out";
}

/** Three to five round values for a chart's axis, starting at zero. */
export function axisTicks(ys: number[]): number[] {
  const hi = Math.max(...ys, 0);
  const lo = Math.min(...ys, 0);
  const raw = (hi - lo) / 4 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Repairs from the storyboard check, applied over the plan (see storyboard.ts). */
export interface ShotFix {
  dropNote?: boolean;
  dropHeading?: boolean;
  dropCaption?: boolean;
  heading?: string;
  drop?: boolean;
}

const shotFixes = (ctx: StageContext) => (ctx.store.has("storyboard/fixes.json") ? ctx.store.readJson<Record<string, ShotFix>>("storyboard/fixes.json") : {});

function fixedShots(ctx: StageContext): Shot[] {
  const { shots } = ctx.store.read("shots.json", ShotsFile);
  const fixes = shotFixes(ctx);
  return shots.map((s) => {
    const f = fixes[s.id];
    if (!f) return s;
    return { ...s, note: f.dropNote ? null : s.note, heading: f.dropHeading ? null : (f.heading ?? s.heading), caption: f.dropCaption ? null : s.caption };
  });
}

export function buildRenderProps(ctx: StageContext): { props: RenderProps; publicFiles: { from: string; to: string }[] } {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const shots = fixedShots(ctx);
  const outline = store.read("outline.json", OutlineSchema);
  const script = store.read("script.json", ScriptSchema);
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
  // The finished mix when the sound stage has made one; the bare narration before that.
  const mixed = store.has("sound/mix.wav");
  const publicFiles: { from: string; to: string }[] = [{ from: store.path(mixed ? "sound/mix.wav" : timings.audioFile), to: "narration.wav" }];
  const seenSources = new Set<string>();
  const credit = (e: LedgerEntry) => e.attribution ?? e.license;

  let renderShots: RenderShot[] = timed.map((t) => {
    const data = shotData(ctx, t.shot, dossier, ledgerFiles, outline.computedInsight);
    if (data.type === "scene3d" && clips[t.shot.id] && ledgerById.has(`blender-${t.shot.id}`)) {
      data.clip = `${t.shot.id}.mp4`;
      publicFiles.push({ from: store.path(clips[t.shot.id]!), to: data.clip });
      const track = `scenes3d/${t.shot.id}.track.json`;
      data.track = store.has(track) ? store.readJson<[number, number][][]>(track) : null;
    }
    const portrait = data.type === "quote" ? t.shot.assets.map((a) => ledgerById.get(a)).find((e) => e?.kind === "photo" && e.file) : undefined;
    if (data.type === "quote" && portrait) {
      data.portrait = { src: path.basename(portrait.file!), credit: credit(portrait), focus: t.shot.focus ?? { x: 0.5, y: 0.35 } };
      publicFiles.push({ from: store.path(portrait.file!), to: data.portrait.src });
    }
    if (data.type === "photo" || data.type === "footage") {
      const e = ledgerById.get(t.shot.assets[0]!)!;
      publicFiles.push({ from: store.path(e.file!), to: data.src });
      data.credit = credit(e);
    }
    return {
      id: t.shot.id,
      startFrame: toFrame(t.startMs),
      durationInFrames: Math.max(1, toFrame(t.endMs) - toFrame(t.startMs)),
      heading: ["number", "photo", "footage", "statement", "quote", "document"].includes(t.shot.type) ? null : t.shot.heading,
      note: t.shot.note ?? null,
      sourceTag: ["photo", "footage", "statement"].includes(t.shot.type) ? null : sourceTag(dossier, t.shot.type === "insight" || (t.shot.type === "share" && !t.shot.claims.length) ? outline.computedInsight.inputs.flatMap((i) => (i.claim ? [i.claim] : [])) : [...t.shot.claims, ...(t.shot.nodes ?? []).flatMap((n) => (n.claim ? [n.claim] : []))], t.shot.series),
      data,
    };
  });

  // Chapter cards sit in the pause the voice stage left for them.
  for (const card of chapterCards(outline.chapters, script.paragraphs)) {
    const at = timings.paragraphs.findIndex((p) => p.id === card.paragraph);
    const prevEnd = timings.words.filter((w) => w.paragraph === timings.paragraphs[at - 1]?.id).at(-1)?.endMs ?? timings.paragraphs[at - 1]?.endMs ?? 0;
    const begin = timings.words.find((w) => w.paragraph === card.paragraph)?.startMs ?? 0;
    if (at < 1 || begin - prevEnd < 1700) continue; // no room (your own recording, say)
    const from = toFrame(prevEnd + 350);
    let to = toFrame(begin - 60);
    const under = renderShots.find((s) => s.startFrame <= from && s.startFrame + s.durationInFrames > from);
    if (!under || from - under.startFrame < 30) continue;
    const end = under.startFrame + under.durationInFrames;
    if (end - to <= 10) to = end; // the next shot is due: no sliver of the old one in between
    const chapter: RenderShot = { id: `ch${card.index}`, startFrame: from, durationInFrames: Math.min(to, end) - from, heading: null, note: null, sourceTag: null, data: { type: "chapter", index: card.index, title: card.title } };
    const parts: RenderShot[] = [{ ...under, durationInFrames: from - under.startFrame }, chapter];
    // The shot that was on screen comes back only if it had more to say.
    if (end > to + 1) parts.push({ ...under, id: `${under.id}b`, startFrame: to, durationInFrames: end - to });
    renderShots = renderShots.flatMap((s) => (s === under ? parts : [s]));
  }

  // Direction: when each element appears, how each shot arrives, which source is new.
  const enters = planEnter(renderShots, store.id);
  renderShots = renderShots.map((s, i) => {
    const enter = s.startFrame >= lead(enters[i]) ? enters[i]! : CUT;
    const spoken = timings.words.filter((w) => toFrame(w.startMs) >= s.startFrame - 6 && toFrame(w.startMs) < s.startFrame + s.durationInFrames).map((w) => ({ text: w.text, frame: Math.max(0, toFrame(w.startMs) - s.startFrame) }));
    const sourceNew = s.sourceTag !== null && !seenSources.has(s.sourceTag);
    if (s.sourceTag) seenSources.add(s.sourceTag);
    return { ...s, enter, sourceNew, cues: planCues(s.data, spoken, s.durationInFrames) };
  });

  // Chapter titles appear at the first word of each chapter's first beat.
  const chapters = outline.chapters.flatMap((c) => {
    const p = script.paragraphs.find((x) => x.beat === c.beatIndex);
    const para = p && timings.paragraphs.find((x) => x.id === p.id);
    return para ? [{ title: c.title, startFrame: toFrame(para.startMs) }] : [];
  });

  // Shots the storyboard threw out: the one before runs on. Done last, so nobody else's timing moves.
  const fixes = shotFixes(ctx);
  for (let i = renderShots.length - 1; i > 0; i--) {
    if (!fixes[renderShots[i]!.id]?.drop) continue;
    renderShots[i - 1]!.durationInFrames += renderShots[i]!.durationInFrames;
    renderShots.splice(i, 1);
  }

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
      audio: "narration.wav",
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

/** Copies the media, bundles the components and opens the film's composition. The caller deletes `publicDir`. */
export async function openComposition(ctx: StageContext, props: RenderProps, publicFiles: { from: string; to: string }[]) {
  const publicDir = ctx.store.path(PUBLIC);
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });
  for (const f of publicFiles) fs.copyFileSync(f.from, path.join(publicDir, f.to));
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition, ensureBrowser } = await import("@remotion/renderer");
  log.info("preparing the browser (downloads once, about 100 MB)");
  await ensureBrowser();
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir });
  const composition = await selectComposition({ serveUrl, id: "Documentary", inputProps: props });
  const still = async (frame: number, output: string) => {
    await renderStill({ serveUrl, composition, inputProps: props, frame: Math.max(0, Math.min(composition.durationInFrames - 1, frame)), output, imageFormat: "png", scale: 1600 / props.width, chromiumOptions: { gl: "angle" } });
  };
  return { serveUrl, composition, publicDir, still };
}

export const renderStage: Stage = {
  name: "render",
  inputs: () => ["shots.json", "assets/ledger.json", "voice/timings.json", "voice/ledger.json", "dossier.json", "outline.json", "scenes3d/index.json", "storyboard/fixes.json", "sound/mix.wav"],
  outputs: ["final.mp4", "render/props.json"],
  prompts: [],
  configKeys: ["render"],
  extraHash: () => renderCodeHash() + directionHash(),
  run: async (ctx) => {
    const { props, publicFiles } = buildRenderProps(ctx);
    ctx.store.writeJson("render/props.json", props);
    const { renderMedia } = await import("@remotion/renderer");
    const { serveUrl, composition, publicDir: pub } = await openComposition(ctx, props, publicFiles);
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
export function renderCodeHash(): string {
  const dir = path.dirname(ENTRY);
  // Thumbnail, tutorial and sample code don't affect the documentary, so changing them never re-renders one.
  const files = fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(tsx?|css|png)$/.test(f) && !/Thumbnail\.tsx$|Tutorial\.tsx$|Short\.tsx$|sample\.ts$/.test(f))
    .sort();
  return sha256(files.map((f) => `${f}:${sha256(fs.readFileSync(path.join(dir, f)))}`).join("|"));
}

/** The code that times and directs shots, which lives outside render/. */
export const directionHash = () => sha256(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "direct.ts")));
