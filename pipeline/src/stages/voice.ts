// Stage 8: voice and timing. Each paragraph is synthesized on its own (cached by its text, so an
// edit re-voices only that paragraph), joined with short pauses, normalized to the target
// loudness, and every script word gets its start and end time.
import fs from "node:fs";
import { stripDirections } from "../adapters/fish";
import { channelBrief, loadPrompt } from "../core/prompts";
import { cached } from "../core/util";
import { alignWords, transcribeWords } from "../core/align";
import { z } from "zod";
import path from "node:path";
import { tokenize } from "../checks/visual";
import { log } from "../core/log";
import { progress } from "../core/progress";
import { SR, db, lufs, readWav, writeWav } from "../audio/dsp";
import { durationMs, ffmpeg, normalizeLoudness } from "../core/media";
import { chapterCards } from "../direct";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import type { SpokenSpan, TtsClient } from "../ports/tts";
import { OutlineSchema, ScriptSchema, type LedgerEntry, type Script, type Timings, type WordTiming } from "../schemas";

/** Maps the provider's spoken spans onto whitespace tokens; gaps are interpolated. */
export function spansToWordTimes(text: string, spans: SpokenSpan[], totalMs: number): { startMs: number; endMs: number }[] {
  const tokens = tokenize(text);
  const starts: (number | null)[] = tokens.map((t) => {
    const s = spans.find((sp) => sp.charStart < t.end && sp.charEnd > t.start);
    return s ? s.startMs : null;
  });
  const ends: (number | null)[] = tokens.map((t) => {
    const hits = spans.filter((sp) => sp.charStart < t.end && sp.charEnd > t.start && sp.endMs !== null);
    return hits.length ? Math.max(...hits.map((h) => h.endMs!)) : null;
  });
  // Interpolate missing starts between known neighbours.
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] !== null) continue;
    let j = i;
    while (j < starts.length && starts[j] === null) j++;
    const before = i > 0 ? starts[i - 1]! : 0;
    const after = j < starts.length ? starts[j]! : totalMs;
    for (let k = i; k < j; k++) starts[k] = Math.round(before + ((after - before) * (k - i + 1)) / (j - i + 1));
  }
  // Keep starts monotonic, then fill ends with the next start.
  for (let i = 1; i < starts.length; i++) if (starts[i]! < starts[i - 1]!) starts[i] = starts[i - 1]!;
  return tokens.map((_, i) => {
    const startMs = starts[i]!;
    const next = i + 1 < starts.length ? starts[i + 1]! : totalMs;
    const endMs = Math.min(Math.max(ends[i] ?? next, startMs + 50), i + 1 < starts.length ? next : totalMs);
    return { startMs, endMs: Math.max(endMs, startMs) };
  });
}

export function toSrt(words: WordTiming[], maxChars = 42): string {
  const cues: { start: number; end: number; text: string }[] = [];
  let cur: WordTiming[] = [];
  const flush = () => {
    if (!cur.length) return;
    cues.push({ start: cur[0]!.startMs, end: cur.at(-1)!.endMs, text: cur.map((w) => w.text).join(" ") });
    cur = [];
  };
  for (const w of words) {
    const len = [...cur, w].map((x) => x.text).join(" ").length;
    if (cur.length && (len > maxChars * 2 || cur.at(-1)!.paragraph !== w.paragraph)) flush();
    cur.push(w);
    if (/[.!?]["”']?$/.test(w.text) && cur.map((x) => x.text).join(" ").length > maxChars / 2) flush();
  }
  flush();
  const ts = (ms: number) => {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(Math.round(ms % 1000)).padStart(3, "0")}`;
  };
  return cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${wrap(c.text, maxChars)}\n`).join("\n");
}

function wrap(text: string, max: number): string {
  if (text.length <= max) return text;
  const words = text.split(" ");
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ").length;
    const diff = Math.abs(a - (text.length - a));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return `${words.slice(0, best).join(" ")}\n${words.slice(best).join(" ")}`;
}

const RECORDING = /^recording\.(wav|mp3|m4a|flac|ogg|aac)$/i;

export function recordingFile(ctx: Pick<StageContext, "store">): string | null {
  const dir = ctx.store.path("voice");
  if (!fs.existsSync(dir)) return null;
  const f = fs.readdirSync(dir).find((n) => RECORDING.test(n));
  return f ? `voice/${f}` : null;
}

/** Scratch voices (Windows, silent test audio) aren't worth transcribing back. */
const SCRATCH = new Set(["sapi", "fake"]);

export function makeVoiceStage(tts: () => TtsClient): Stage {
  return {
    name: "voice",
    inputs: (ctx) => ["script.json", ...(ctx.store.has("voice/retakes.json") ? ["voice/retakes.json"] : []), ...(recordingFile(ctx) ? [recordingFile(ctx)!] : [])],
    outputs: ["voice/narration.wav", "voice/timings.json", "voice/captions.srt", "voice/ledger.json"],
    prompts: ["voice-direction"],
    configKeys: ["voice"],
    extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.B ?? null),
    run: async (ctx) => {
      if (!ctx.store.state().approvals.B) throw new Error("the voice needs an approved script (checkpoint B)");
      const script = ctx.store.read("script.json", ScriptSchema);
      const vc = ctx.config.voice;
      fs.mkdirSync(path.join(ctx.store.path("voice"), "paragraphs"), { recursive: true });
      if (vc.provider === "recorded") return recordedVoice(ctx, script);

      const client = tts();
      const dir = ctx.store.path("voice");
      const wantDirections = (vc.provider === "fish" && vc.fish.directions) || (vc.provider === "elevenlabs" && vc.elevenlabs.directions);
      const directed = client.directions && wantDirections ? await directions(ctx, script, vc.provider) : new Map<string, string>();

      // 1–3. Synthesize each paragraph (cached), join with pauses, normalize, and time every word.
      //      4. Transcribe-back check: did the voice say every line, and say it clearly? A paragraph that
      //      can't be heard back gets a fresh reading (voice.autoRetakes), the way a session would re-do it.
      const gaps = pauses(ctx, script);
      let parts: VoicePart[];
      let words: WordTiming[];
      let paragraphs: Timings["paragraphs"];
      let total: number;
      let check: VoiceCheck | null;
      for (;;) {
        parts = await voicePieces(ctx, client, script.paragraphs.map((p) => ({ id: p.id, text: p.text, spoken: directed.get(p.id) })), dir);
        ({ words, paragraphs } = await joinPieces(ctx, parts, gaps, ctx.store.path("voice/narration.wav")));
        total = await durationMs(ctx.store.path("voice/narration.wav"));
        check = null;
        if (parts.every((p) => p.coverage !== null)) {
          check = { coverage: avg(parts.map((p) => p.coverage!)), gaps: parts.flatMap((p) => p.gaps.map((g) => ({ paragraph: p.id, text: g }))), suspects: parts.flatMap((p) => (p.suspects ?? []).map((s) => ({ paragraph: p.id, ...s }))), method: "aligned per paragraph" };
        } else if (vc.checkTranscript && !SCRATCH.has(client.name)) {
          check = await transcribeBack(ctx, script, "voice/narration.wav", total);
        }
        if (SCRATCH.has(client.name)) break;
        const auto = readTakes(path.join(dir, AUTO_TAKES));
        // A long gap, or a single word that changes the facts ("not", "3.3").
        // A long gap would block the finished film, so it gets two more readings than a doubtful word.
        const lost = new Set((check?.gaps ?? []).filter((g) => g.text.split(/\s+/).length >= 6).map((g) => g.paragraph));
        const unclear = [...new Set([...lost, ...(check?.suspects ?? []).map((g) => g.paragraph)])].filter((id) => (auto[id] ?? 0) < vc.autoRetakes + (lost.has(id) && vc.autoRetakes > 0 ? 2 : 0));
        if (!unclear.length) break;
        log.warn(`voice: ${unclear.join(", ")} can't be heard back clearly; reading ${unclear.length === 1 ? "it" : "them"} again`);
        for (const id of unclear) auto[id] = (auto[id] ?? 0) + 1;
        fs.writeFileSync(path.join(dir, AUTO_TAKES), JSON.stringify(auto));
      }
      const timings: Timings = { provider: client.name, voice: parts[0]?.voice ?? "", durationMs: total, audioFile: "voice/narration.wav", words, paragraphs };
      ctx.store.writeJson("voice/timings.json", timings);
      ctx.store.writeText("voice/captions.srt", toSrt(words));

      if (check) ctx.store.writeJson("voice/check.json", check);

      writeLedger(ctx, timings.voice, client.license.text, client.license.allowsPublishing, true);
      return {
        status: "done",
        message:
          `${(total / 60000).toFixed(1)} min of narration (${timings.voice})` +
          (directed.size ? `, ${directed.size} paragraphs directed` : "") +
          (check ? `; heard ${(check.coverage * 100).toFixed(0)}% of the script${check.gaps.length ? `, ${check.gaps.length} unclear stretch(es)` : ""}` : ""),
      };
    },
  };
}

const AUTO_TAKES = "auto-retakes.json";
const readTakes = (file: string): Record<string, number> => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});

/** Silence only works while it is rare. */
export const MAX_HOLDS = 4;

/** The pause before each paragraph after the first: short inside a beat, longer between beats, longer still after a line that has to land, and room for a chapter card. */
export function pauses(ctx: Pick<StageContext, "config" | "store" | "bible">, script: Script): number[] {
  const vc = ctx.config.voice;
  const cards =
    ctx.bible.kind === "documentary" && ctx.store.has("outline.json")
      ? new Set(chapterCards(ctx.store.read("outline.json", OutlineSchema).chapters, script.paragraphs).map((c) => c.paragraph))
      : new Set<string>();
  const landing = new Set(script.paragraphs.filter((p) => p.hold).slice(0, MAX_HOLDS).map((p) => p.id));
  return script.paragraphs.slice(1).map((p, i) => {
    const before = script.paragraphs[i]!;
    const gap = cards.has(p.id) ? vc.chapterGapMs : p.beat !== before.beat ? vc.beatGapMs : vc.paragraphGapMs;
    return landing.has(before.id) ? Math.max(gap, vc.holdGapMs) : gap;
  });
}

export interface VoicePart {
  id: string;
  text: string;
  file48k: string;
  durationMs: number;
  words: { startMs: number; endMs: number }[];
  voice: string;
  coverage: number | null;
  gaps: string[];
  suspects?: { text: string; heard: string }[];
}

/** Synthesizes each item (cached by the exact text sent and the voice settings), aligning words when the provider gives no timings. */
export async function voicePieces(ctx: StageContext, client: TtsClient, items: { id: string; text: string; spoken?: string }[], dir: string): Promise<VoicePart[]> {
  const vc = ctx.config.voice;
  fs.mkdirSync(path.join(dir, "paragraphs"), { recursive: true });
  // `retake <id> p3` bumps a paragraph's take number, which gives it a fresh reading.
  const retakesFile = path.join(dir, "retakes.json");
  const takes = readTakes(retakesFile);
  for (const [id, n] of Object.entries(readTakes(path.join(dir, AUTO_TAKES)))) takes[id] = (takes[id] ?? 0) + n;
  const parts: VoicePart[] = [];
  for (const [i, p] of items.entries()) {
    const spoken = p.spoken ?? p.text;
    const take = takes[p.id] ? `|take ${takes[p.id]}` : "";
    const el = `${vc.elevenlabs.voiceId}|${vc.elevenlabs.modelId}${vc.elevenlabs.stability !== null ? `|s${vc.elevenlabs.stability}` : ""}${client.name === "elevenlabs" ? `|${vc.elevenlabs.outputFormat}` : ""}`;
    const key = sha256(`${client.name}|${vc.sapiVoice}|${el}|${vc.fish.voiceId}|${vc.fish.model}|${vc.alignModel}|${spoken}${take}`).slice(0, 16);
    const base = path.join(dir, "paragraphs", key);
    const metaFile = `${base}.json`;
    let meta: { durationMs: number; spans: SpokenSpan[]; voice: string; outFile: string; coverage?: number; gaps?: string[]; suspects?: { text: string; heard: string }[] };
    if (fs.existsSync(metaFile) && fs.existsSync(`${base}.48k.wav`)) {
      meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
    } else {
      progress(i / items.length);
      log.info(`voice ${p.id} (${i + 1}/${items.length})`);
      meta = await client.synthesize(spoken, `${base}.audio`, { previousText: items[i - 1]?.text, nextText: items[i + 1]?.text });
      await ffmpeg(["-i", meta.outFile, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", `${base}.48k.wav`]);
      if (meta.spans.length === 0) {
        // No timestamps from the provider: align what was said to the words.
        const heard = await transcribeWords(`${base}.48k.wav`, ctx.dataRoot, vc.alignModel);
        const toks = tokenize(p.text);
        const a = alignWords(toks.map((t) => t.text), heard, meta.durationMs);
        meta.spans = toks.map((t, k) => ({ charStart: t.start, charEnd: t.end, startMs: a.times[k]!.startMs, endMs: a.times[k]!.endMs }));
        meta.coverage = a.coverage;
        meta.gaps = a.gaps.map((g) => g.text);
        meta.suspects = a.suspects.map((s) => ({ text: s.text, heard: s.heard }));
      }
      fs.writeFileSync(metaFile, JSON.stringify(meta));
    }
    // The pace changes a copy, so trying another one never pays for a new reading.
    let file48k = `${base}.48k.wav`;
    const dur = await durationMs(file48k);
    let words = spansToWordTimes(p.text, meta.spans, dur);
    let length = dur;
    if (vc.pace !== 1) {
      const quick = `${base}.x${vc.pace}.48k.wav`;
      if (!fs.existsSync(quick)) await ffmpeg(["-i", file48k, "-filter:a", `atempo=${vc.pace}`, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", quick]);
      file48k = quick;
      length = await durationMs(quick);
      words = words.map((w) => ({ startMs: (w.startMs * length) / dur, endMs: (w.endMs * length) / dur }));
    }
    parts.push({ id: p.id, text: p.text, file48k, durationMs: length, words, voice: meta.voice, coverage: meta.coverage ?? null, gaps: meta.gaps ?? [], suspects: meta.suspects ?? [] });
  }
  return parts;
}

/** Where the voice starts and stops in a piece, in samples: synthetic pieces carry uneven silence at both ends. */
function speechBounds(x: Float32Array): [number, number] {
  const win = Math.round(SR * 0.01);
  const loud: number[] = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let s = 0;
    for (let k = i; k < i + win; k++) s += x[k]! * x[k]!;
    if (Math.sqrt(s / win) > 0.004) loud.push(i);
  }
  if (!loud.length) return [0, x.length];
  return [Math.max(0, loud[0]! - Math.round(SR * 0.05)), Math.min(x.length, loud.at(-1)! + win + Math.round(SR * 0.14))];
}

/** How long a piece lasts once joined: its speech, without the silence around it. */
export function spokenMs(file48k: string): number {
  const [from, to] = speechBounds(readWav(file48k).channels[0]!);
  return ((to - from) / SR) * 1000;
}

/**
 * Joins pieces into one normalized file and returns every word's time in it. The silence each piece
 * came with is trimmed, so the pauses are the ones asked for, and pieces are matched in level, so
 * the narrator doesn't jump forward and back between paragraphs.
 */
export async function joinPieces(ctx: StageContext, parts: VoicePart[], gapMs: number | number[], out: string) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const audio = parts.map((p) => readWav(p.file48k).channels[0]!);
  const levels = audio.map((x) => lufs([x, x]));
  const spoken = levels.filter((l) => l > -60).sort((a, b) => a - b);
  const middle = spoken[Math.floor(spoken.length / 2)] ?? 0;
  const words: WordTiming[] = [];
  const paragraphs: Timings["paragraphs"] = [];
  const placed: { x: Float32Array; at: number; from: number; to: number; gain: number }[] = [];
  let pos = 0;
  parts.forEach((p, i) => {
    if (i > 0) pos += Math.round(((typeof gapMs === "number" ? gapMs : (gapMs[i - 1] ?? 450)) / 1000) * SR);
    const [from, to] = speechBounds(audio[i]!);
    const gain = levels[i]! > -60 ? db(Math.max(-3, Math.min(3, middle - levels[i]!))) : 1;
    placed.push({ x: audio[i]!, at: pos, from, to, gain });
    const base = ((pos - from) / SR) * 1000;
    const lo = (pos / SR) * 1000;
    const hi = ((pos + to - from) / SR) * 1000;
    const fit = (ms: number) => Math.max(lo, Math.min(hi, base + ms));
    tokenize(p.text).forEach((t, k) => words.push({ text: t.text, startMs: fit(p.words[k]!.startMs), endMs: fit(p.words[k]!.endMs), paragraph: p.id }));
    paragraphs.push({ id: p.id, startMs: lo, endMs: hi });
    pos += to - from;
  });
  const mix = new Float32Array(pos);
  const fade = Math.round(SR * 0.006);
  for (const c of placed) {
    const n = c.to - c.from;
    for (let i = 0; i < n; i++) mix[c.at + i] = c.x[c.from + i]! * c.gain * Math.min(1, i / fade, (n - i) / fade);
  }
  const raw = `${out}.raw.wav`;
  writeWav(raw, [mix]);
  const norm = await normalizeLoudness(raw, out, ctx.config.voice.targetLufs);
  log.info(`voice: loudness ${norm.lufs.toFixed(1)} LUFS (target ${ctx.config.voice.targetLufs})`);
  fs.rmSync(raw, { force: true });
  return { words, paragraphs, totalMs: await durationMs(out) };
}

export interface VoiceCheck {
  coverage: number;
  gaps: { paragraph: string; text: string }[];
  /** Numbers and negations that came back different or not at all. */
  suspects?: { paragraph: string; text: string; heard: string }[];
  method: string;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

async function transcribeBack(ctx: StageContext, script: Script, file: string, totalMs: number): Promise<VoiceCheck> {
  const heard = await transcribeWords(ctx.store.path(file), ctx.dataRoot, ctx.config.voice.alignModel);
  const toks = script.paragraphs.flatMap((p) => tokenize(p.text).map((t) => ({ text: t.text, paragraph: p.id })));
  const a = alignWords(toks.map((t) => t.text), heard, totalMs);
  return { coverage: a.coverage, gaps: a.gaps.map((g) => ({ paragraph: toks[g.from]!.paragraph, text: g.text })), suspects: a.suspects.map((s) => ({ paragraph: toks[s.at]!.paragraph, text: s.text, heard: s.heard })), method: "whole narration" };
}

/**
 * Your own voice: one take of the whole script (read from outputs/teleprompter.html), saved with
 * `pipe voice-file`. It is normalized, then aligned word by word to the script.
 */
async function recordedVoice(ctx: StageContext, script: Script) {
  const rec = recordingFile(ctx);
  if (!rec) {
    return {
      status: "blocked" as const,
      message: `record the narration from outputs/teleprompter.html in one take, then run: npm run pipe -- voice-file ${ctx.store.id} <your audio file>`,
    };
  }
  const narration = ctx.store.path("voice/narration.wav");
  const norm = await normalizeLoudness(ctx.store.path(rec), narration, ctx.config.voice.targetLufs);
  const total = await durationMs(narration);
  const heard = await transcribeWords(narration, ctx.dataRoot, ctx.config.voice.alignModel);
  const toks = script.paragraphs.flatMap((p) => tokenize(p.text).map((t) => ({ text: t.text, paragraph: p.id })));
  const a = alignWords(toks.map((t) => t.text), heard, total);
  const check: VoiceCheck = { coverage: a.coverage, gaps: a.gaps.map((g) => ({ paragraph: toks[g.from]!.paragraph, text: g.text })), suspects: a.suspects.map((s) => ({ paragraph: toks[s.at]!.paragraph, text: s.text, heard: s.heard })), method: "your recording" };
  ctx.store.writeJson("voice/check.json", check);
  if (a.coverage < 0.9) {
    return {
      status: "blocked" as const,
      message: `the recording matches only ${(a.coverage * 100).toFixed(0)}% of the script. Missing or changed: ${check.gaps.slice(0, 4).map((g) => `[${g.paragraph}] "${g.text}"`).join("; ")}. Re-record those lines, or edit the script to match and re-approve.`,
    };
  }
  const words: WordTiming[] = toks.map((t, i) => ({ text: t.text, startMs: a.times[i]!.startMs, endMs: a.times[i]!.endMs, paragraph: t.paragraph }));
  const paragraphs: Timings["paragraphs"] = script.paragraphs.map((p) => {
    const ws = words.filter((w) => w.paragraph === p.id);
    return { id: p.id, startMs: Math.max(0, (ws[0]?.startMs ?? 0) - 150), endMs: (ws.at(-1)?.endMs ?? 0) + 150 };
  });
  const timings: Timings = { provider: "recorded", voice: "the narrator's own voice", durationMs: total, audioFile: "voice/narration.wav", words, paragraphs };
  ctx.store.writeJson("voice/timings.json", timings);
  ctx.store.writeText("voice/captions.srt", toSrt(words));
  writeLedger(ctx, timings.voice, "The narrator's own recorded voice", true, false);
  return { status: "done" as const, message: `your recording: ${(total / 60000).toFixed(1)} min, ${norm.lufs.toFixed(1)} LUFS, ${(a.coverage * 100).toFixed(0)}% of the script matched` };
}

function writeLedger(ctx: StageContext, voice: string, license: string, publishable: boolean, ai: boolean) {
  const entry: LedgerEntry = {
    id: "voice",
    kind: "voice",
    file: "voice/narration.wav",
    source: voice,
    sourceUrl: null,
    author: null,
    license,
    licenseUrl: null,
    attribution: null,
    allowsTvAndLicensing: publishable,
    aiGenerated: ai,
    retrieved: new Date().toISOString().slice(0, 10),
    sha256: sha256(fs.readFileSync(ctx.store.path("voice/narration.wav"))),
  };
  ctx.store.writeJson("voice/ledger.json", { entries: [entry] });
}

/**
 * Delivery directions for Drama 3, added by a model and checked by code: removing them must give
 * back the approved text exactly, or that paragraph is read plain.
 */
const SYNTAX: Record<string, string> = {
  fish:
    "- A short direction in square brackets before the words it affects: [dry], [deadpan], [amused], [warm], [matter-of-fact], [quietly], [slower], [beat] for a small pause.\n" +
    "- Paired tags around a few words: <emphasis>…</emphasis>, <soft>…</soft>, <slow>…</slow>.",
  elevenlabs:
    "- Square-bracket audio tags before the words they affect, describing how the voice sounds: [dry], [sarcastic], [curious], [amused], [warm], [quietly], [sighs], [Quiet, measured narration].\n" +
    "- Tags must describe something you can hear in the voice; never actions or sounds ([standing], [music]).\n" +
    "- No paired or angle-bracket tags, and no pause tags: use the existing punctuation for pauses.",
};

async function directions(ctx: StageContext, script: Script, provider: string): Promise<Map<string, string>> {
  const prompt = loadPrompt(ctx.root, "voice-direction", { syntax: SYNTAX[provider] ?? SYNTAX.fish! });
  const out = await cached(ctx.store, `voice/directions-${provider}.json`, [script.paragraphs.map((p) => p.text), prompt.text], () =>
    ctx.llm.json({
      role: "editor",
      effort: "medium",
      label: "voice.directions",
      system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
      input: [{ type: "text", text: script.paragraphs.map((p) => `[${p.id}] ${p.text}`).join("\n\n") }],
      output: { name: "directed", schema: z.object({ paragraphs: z.array(z.object({ id: z.string(), text: z.string() })) }) },
    }),
  );
  const plain = new Map(script.paragraphs.map((p) => [p.id, p.text.replace(/\s+/g, " ").trim()]));
  const result = new Map<string, string>();
  for (const p of out.paragraphs) {
    const original = plain.get(p.id);
    if (!original || /[[\]<>]/.test(original)) continue;
    if (stripDirections(p.text) === original) result.set(p.id, p.text);
    else log.warn(`voice: directions for ${p.id} changed the words; reading it plain`);
  }
  return result;
}
