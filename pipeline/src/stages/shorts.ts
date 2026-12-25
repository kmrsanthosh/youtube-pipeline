// Stage 13: Shorts. One mini-story per video in two cuts from one composition: 30–60 seconds for
// YouTube (a longer Short with any Content ID claim is blocked worldwide, so it stays under 60 and
// carries no music), and 61–90 seconds for TikTok and Facebook (TikTok pays only from 61 seconds).
// The model writes; code checks the facts, voices it, measures the real durations, and asks for a
// revision until both cuts fit.
import { renderFilm } from "../core/render-film";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ShortProps } from "../../render/Short";
import type { RenderProps, RenderShot } from "../../render/types";
import { findPhrases } from "../checks/lint";
import { insightClaims } from "../checks/insight";
import { untracedNumbers } from "../checks/numbers";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { log } from "../core/log";
import { piece, progress } from "../core/progress";
import { durationMs } from "../core/media";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext } from "../core/runner";
import type { TtsClient } from "../ports/tts";
import { DossierSchema, OutlineSchema, PackageSchema, ShortLlm, type ShortLlmT, type WordTiming } from "../schemas";
import { cuesOf, lead } from "../../render/timing";
import { readWav, writeWav } from "../audio/dsp";
import { master, voiceChain } from "../audio/mix";
import { planCues } from "../direct";
import { buildRenderProps } from "./render";
import { joinPieces, spokenMs, voicePieces, type VoicePart } from "./voice";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");
const GAP_MS = 300;
const YT = { min: 30_000, max: 58_000 }; // a little under 60 to leave room for the tail
const LONG = { min: 61_000, max: 90_000 };

type Segment = ShortLlmT["segments"][number] & { id: string };

export function shortProblems(draft: ShortLlmT, claims: Map<string, { text: string; quote: string; value: number | null; unit?: string | null }>, shotIds: Set<string>, banned: string[], own: ReturnType<typeof insightClaims>): string[] {
  const p: string[] = [];
  const segs = draft.segments;
  if (segs.length < 4) p.push("too few segments: hook, body, extra and pointer are all needed");
  if (segs[0]?.cut !== "both") p.push("the first segment (the hook) must be in both cuts");
  if (segs.at(-1)?.cut !== "both") p.push("the last segment (the pointer) must be in both cuts");
  if (!segs.some((s) => s.cut === "long")) p.push("no extra segments for the 61–90 second cut");
  if (/\d/.test(segs.at(-1)?.text ?? "")) p.push("the pointer must not contain numbers or facts");
  segs.forEach((s, i) => {
    const unknown = s.claims.filter((c) => !claims.has(c));
    if (unknown.length) p.push(`segment ${i + 1} cites unknown claims ${unknown.join(", ")}`);
    const cited = s.claims.map((c) => claims.get(c)).filter((c) => c !== undefined);
    const missing = untracedNumbers(s.text, [...cited, ...own]);
    if (missing.length) p.push(`segment ${i + 1}: ${missing.join(", ")} not in its cited claims`);
    for (const h of findPhrases(s.text, banned)) p.push(`segment ${i + 1}: banned phrase "${h.phrase}"`);
    if (s.shot && !shotIds.has(s.shot)) p.push(`segment ${i + 1}: unknown shot ${s.shot}`);
  });
  const loose = untracedNumbers(`${draft.onScreenHook} \n ${draft.title} \n ${draft.caption}`, [...claims.values(), ...own]);
  if (loose.length) p.push(`the hook, title or caption has numbers from no claim: ${loose.join(", ")}`);
  if (draft.title.length > 60) p.push(`title is ${draft.title.length} characters (max 60)`);
  if (draft.onScreenHook.split(/\s+/).length > 6) p.push("on-screen hook is longer than 6 words");
  if ((draft.caption.match(/#\w+/g) ?? []).length > 5) p.push("caption has more than five hashtags");
  return p;
}

/** Spoken length of a cut: its segments plus the pauses between them. */
export const cutMs = (parts: { durationMs: number }[]) => parts.reduce((n, p) => n + p.durationMs, 0) + GAP_MS * Math.max(0, parts.length - 1);

export function makeShortsStage(tts: () => TtsClient): Stage {
  return {
    name: "shorts",
    inputs: () => ["script.json", "dossier.json", "shots.json", "package/package.json", "render/props.json"],
    outputs: ["shorts/shorts.json"],
    prompts: ["shorts"],
    configKeys: ["voice"],
    run: async (ctx) => {
      const { store, config } = ctx;
      if (config.voice.provider === "recorded") {
        return { status: "done", message: "skipped: Shorts in your own recorded voice aren't supported yet (they'd need a second recording session)" };
      }
      const dossier = store.read("dossier.json", DossierSchema);
      const outline = store.read("outline.json", OutlineSchema);
      const pkg = store.read("package/package.json", PackageSchema);
      const longProps = store.readJson<RenderProps>("render/props.json");
      // Chapter cards belong to the long film, and a line set in type would repeat the captions.
      const usable = longProps.shots.filter((s) => s.data.type !== "chapter" && s.data.type !== "statement");
      const shotIds = new Set(usable.map((s) => s.id));
      const claims = new Map(dossier.claims.map((c) => [c.id, c]));
      const own = insightClaims(outline.computedInsight);
      const wps = 155 / 60;
      const prompt = loadPrompt(ctx.root, "shorts", {
        coreWords: Math.round(45 * wps),
        coreSeconds: 45,
        extraWords: Math.round(24 * wps),
        shots: usable.map((s) => `${s.id} | ${s.data.type} | ${s.heading ?? shotSummary(s)}`).join("\n"),
        claims: dossier.claims.map((c) => `${c.id} | ${c.text}`).join("\n"),
        title: pkg.chosen[0] ?? outline.workingTitle,
      });
      const client = tts();
      const dir = store.path("shorts");
      fs.mkdirSync(dir, { recursive: true });

      let feedback = "";
      let segments: Segment[] = [];
      let draft: ShortLlmT | null = null;
      let parts: VoicePart[] = [];
      for (let attempt = 1; attempt <= 3; attempt++) {
        draft = await ctx.llm.json({
          role: "repurposer",
          label: `shorts${attempt > 1 ? ` (revision ${attempt - 1})` : ""}`,
          system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
          input: [{ type: "text", text: feedback ? `Your previous draft:\n${JSON.stringify(draft)}\n\nFix this:\n${feedback}` : "Write the Short." }],
          output: { name: "short", schema: ShortLlm },
        });
        const problems = shortProblems(draft, claims, shotIds, ctx.bible.banned_phrases, own);
        if (problems.length) {
          feedback = problems.map((x) => `- ${x}`).join("\n");
          log.warn(`shorts: draft ${attempt} has ${problems.length} problem(s)`);
          continue;
        }
        segments = draft.segments.map((s, i) => ({ ...s, id: `s${i + 1}` }));
        parts = await voicePieces(ctx, client, segments.map((s) => ({ id: s.id, text: s.text })), dir);
        const lengths = parts.map((p) => ({ durationMs: spokenMs(p.file48k) }));
        const yt = cutMs(lengths.filter((_, i) => segments[i]!.cut === "both"));
        const long = cutMs(lengths);
        const fits = yt >= YT.min && yt <= YT.max && long >= LONG.min && long <= LONG.max;
        log.info(`shorts: YouTube cut ${(yt / 1000).toFixed(1)}s, long cut ${(long / 1000).toFixed(1)}s${fits ? "" : " (outside the limits)"}`);
        if (fits) {
          feedback = "";
          break;
        }
        feedback =
          `Measured after voicing: the YouTube cut (segments marked both) is ${(yt / 1000).toFixed(1)}s and must be ${YT.min / 1000}–${YT.max / 1000}s; ` +
          `the long cut (all segments) is ${(long / 1000).toFixed(1)}s and must be ${LONG.min / 1000}–${LONG.max / 1000}s. ` +
          `Segment lengths: ${segments.map((s, i) => `${s.id} ${(lengths[i]!.durationMs / 1000).toFixed(1)}s (${s.cut})`).join(", ")}. Add or cut words accordingly.`;
      }
      if (feedback || !draft) return { status: "blocked", message: `couldn't get both Shorts cuts to fit after three drafts: ${feedback.slice(0, 300)}` };

      // Render both cuts from the one composition.
      const { publicFiles } = buildRenderProps(ctx);
      const pub = store.path("render-public");
      fs.rmSync(pub, { recursive: true, force: true });
      fs.mkdirSync(pub, { recursive: true });
      for (const f of publicFiles) if (f.to !== "narration.wav") fs.copyFileSync(f.from, path.join(pub, f.to));
      const cuts = [
        { name: "youtube", parts: parts.filter((_, i) => segments[i]!.cut === "both"), segs: segments.filter((s) => s.cut === "both") },
        { name: "long", parts, segs: segments },
      ];
      const built: { name: string; props: ShortProps }[] = [];
      for (const c of cuts) {
        const audio = path.join(pub, `short-${c.name}.wav`);
        const { words, paragraphs, totalMs } = await joinPieces(ctx, c.parts, GAP_MS, audio);
        const wav = readWav(audio);
        const voice = voiceChain(wav.channels[0]!);
        master([voice], config.voice.targetLufs, -1.5);
        writeWav(audio, [voice], wav.rate);
        built.push({ name: c.name, props: shortProps(ctx, c.segs, words, paragraphs, totalMs, longProps, draft.onScreenHook, pkg.chosen[0] ?? outline.workingTitle, `short-${c.name}.wav`) });
      }
      const { bundle } = await import("@remotion/bundler");
      const { selectComposition } = await import("@remotion/renderer");
      await prepareRenderBrowser(config);
      const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
      const out: Record<string, { file: string; seconds: number }> = {};
      for (const [i, b] of built.entries()) {
        piece(i, built.length);
        const composition = await selectComposition({ serveUrl, id: "Short", inputProps: b.props, chromiumOptions: CHROMIUM_OPTIONS });
        const file = `shorts/short-${b.name}.mp4`;
        await renderFilm(config, { serveUrl, composition, inputProps: { ...b.props }, audio: b.props.narration ? path.join(pub, b.props.narration) : null, output: store.path(file), maxScale: 1, onProgress: progress });
        out[b.name] = { file, seconds: (await durationMs(store.path(file))) / 1000 };
        store.writeJson(`shorts/props-${b.name}.json`, b.props);
      }
      fs.rmSync(pub, { recursive: true, force: true });
      if (out.youtube!.seconds > 60) return { status: "blocked", message: `the YouTube cut is ${out.youtube!.seconds.toFixed(1)}s; it must stay at 60s or less` };
      if (out.long!.seconds < 61 || out.long!.seconds > 92) return { status: "blocked", message: `the long cut is ${out.long!.seconds.toFixed(1)}s; TikTok and Facebook need 61–90s` };
      store.writeJson("shorts/shorts.json", { title: draft.title, caption: draft.caption, hook: draft.onScreenHook, segments, cuts: out });
      store.writeText("shorts/posting.md", postingNotes(draft, out));
      return { status: "done", message: `YouTube cut ${out.youtube!.seconds.toFixed(0)}s, TikTok/Facebook cut ${out.long!.seconds.toFixed(0)}s: "${draft.title}"` };
    },
  };
}

function shotSummary(s: RenderShot): string {
  const d = s.data;
  if (d.type === "number") return `${d.display} ${d.label}`;
  if (d.type === "quote") return `"${d.text.slice(0, 60)}"`;
  if (d.type === "document") return d.title;
  return d.type;
}

/**
 * Phrases of three to six words that end where the voice breathes, without stranding the last word.
 * A figure stays with its scale: "$3.3" alone, then "billion", is briefly a different number.
 */
export function captionPhrases<T extends { text: string }>(words: T[]): T[][] {
  const out: T[][] = [];
  let page: T[] = [];
  const flush = () => {
    if (page.length) out.push(page);
    page = [];
  };
  const len = () => page.reduce((n, w) => n + w.text.length + 1, 0);
  words.forEach((w, i) => {
    page.push(w);
    const next = words[i + 1];
    const stop = /[.!?]["”']?$/.test(w.text);
    if (stop || (page.length >= 3 && /[,;:]$/.test(w.text))) return flush();
    if (!next || (/[.!?]["”']?$/.test(next.text) && page.length < 7)) return;
    if (page.length < 6 && len() + next.text.length <= 34) return;
    if (/\d$/.test(w.text) && /^(thousand|million|billion|trillion|percent|per|points?|years?)\b/i.test(next.text) && page.length > 1) {
      page.pop();
      flush();
      page.push(w);
    } else flush();
  });
  flush();
  return out;
}

/** Re-times the long video's shots onto the Short's segments, and builds the word-by-word caption pages. */
export function shortProps(
  ctx: Pick<StageContext, "config">,
  segs: { shot: string | null }[],
  words: WordTiming[],
  paragraphs: { id: string; startMs: number; endMs: number }[],
  totalMs: number,
  longProps: RenderProps,
  hook: string,
  longTitle: string,
  narration: string,
): ShortProps {
  const fps = ctx.config.render.fps;
  const f = (ms: number) => Math.round((ms / 1000) * fps);
  const end = f(totalMs + 600);
  const byId = new Map(longProps.shots.map((s) => [s.id, s]));
  const shots: RenderShot[] = [];
  let current = segs.find((s) => s.shot)?.shot ?? longProps.shots[0]?.id ?? null;
  segs.forEach((s, i) => {
    if (s.shot) current = s.shot;
    const src = current ? byId.get(current) : undefined;
    if (!src) return;
    const from = i === 0 ? 0 : f(paragraphs[i]!.startMs);
    const last = shots.at(-1);
    if (last && last.id.startsWith(`${src.id}-`)) return; // the same shot carries on
    if (last) last.durationInFrames = from - last.startFrame;
    shots.push({ ...src, id: `${src.id}-${i}`, startFrame: from, durationInFrames: end - from, heading: null, note: null });
  });
  // Things appear on the Short's own words. A Blender clip keeps its timing: that is in the picture.
  for (const s of shots) {
    const src = byId.get(s.id.replace(/-\d+$/, ""))!;
    if (s.data.type === "scene3d" && s.data.clip) s.cues = cuesOf(src).map((c) => c + (src.enter ? lead(src.enter) : 0));
    else s.cues = planCues(s.data, words.map((w) => ({ text: w.text, frame: f(w.startMs) - s.startFrame })).filter((w) => w.frame >= 0 && w.frame < s.durationInFrames), s.durationInFrames);
    delete s.enter;
  }
  const pages: ShortProps["pages"] = captionPhrases(words).map((page) => ({ from: f(page[0]!.startMs), to: f(page.at(-1)!.endMs) + 4, words: page.map((w) => ({ text: w.text, from: f(w.startMs), to: f(w.endMs) + 2 })) }));
  for (let i = 0; i < pages.length - 1; i++) pages[i]!.to = Math.min(pages[i]!.to, pages[i + 1]!.from);
  return { fps, width: 1080, height: 1920, durationInFrames: end, narration, hook, longTitle, shots, pages, pointerFrom: f(paragraphs.at(-1)!.startMs) };
}

function postingNotes(d: ShortLlmT, out: Record<string, { file: string; seconds: number }>): string {
  return [
    `# Shorts: ${d.title}`,
    "",
    `- **YouTube** (${out.youtube!.seconds.toFixed(0)}s): ${out.youtube!.file}. It uploads after the long video, by itself or with \`npm run pipe -- publish <id> --short --at next\`; then in Studio set its **Related video** to the long video.`,
    `- **TikTok and Facebook** (${out.long!.seconds.toFixed(0)}s): ${out.long!.file}. Caption: ${d.caption}`,
    "",
    "No music in either cut: licensed tracks can be registered in Content ID, and a claim on a Short over 60 seconds blocks it worldwide.",
    "",
  ].join("\n");
}
