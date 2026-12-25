// Stage 9b: sound. An original score follows the chapters, desk sounds land with the pictures, and
// everything is mixed under the narrator and mastered to the target loudness. The render then
// uses this one finished track. Podcast and written outputs keep the clean narration.
import fs from "node:fs";
import path from "node:path";
import { SR, readWav, stereo, writeWav, type Stereo } from "../audio/dsp";
import { mixdown } from "../audio/mix";
import { arc, composeScore } from "../audio/score";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import { planSfx } from "../direct";
import { LedgerSchema, ScriptSchema, TimingsSchema, type LedgerEntry } from "../schemas";
import { seedOf } from "../../render/seed";
import type { RenderShot } from "../../render/types";
import { buildRenderProps, directionHash } from "./render";

const AUDIO = ["dsp.ts", "mix.ts", "score.ts", "sfx.ts"];

/** Stretches of speech in seconds; pauses under 0.7 s don't count as pauses. */
export function speechSpans(words: { startMs: number; endMs: number }[], minGapMs = 700): [number, number][] {
  const out: [number, number][] = [];
  for (const w of words) {
    const last = out.at(-1);
    if (last && w.startMs / 1000 - last[1] < minGapMs / 1000) last[1] = Math.max(last[1], w.endMs / 1000);
    else out.push([w.startMs / 1000, w.endMs / 1000]);
  }
  return out;
}

/**
 * Where the music falls away and leaves the voice alone: just before the film's own answer, before a
 * long-held value finally moves, before the last line set in type, and in the silence after a line that
 * was meant to land. Never two close together. After the film's answer it stays away while the figure is
 * read, so that what comes back is felt as the next part of the story.
 */
export function musicDrops(shots: RenderShot[], fps: number, silences: { at: number; seconds: number }[] = []): { at: number; stay: number }[] {
  const at = (s: RenderShot, k: number) => (s.startFrame + (s.cues?.at(k) ?? 0)) / fps;
  const last = shots.filter((s) => s.data.type === "statement").at(-1);
  const wanted = shots.flatMap((s) => (s.data.type === "insight" ? [{ at: at(s, -1), stay: 1.8, main: true }] : s.data.type === "change" ? [{ at: at(s, 1), stay: 0.5, main: false }] : s === last ? [{ at: at(s, 0), stay: 0.5, main: false }] : []));
  const out = [...wanted.filter((w) => w.main), ...silences.map((x) => ({ at: x.at + 0.5, stay: Math.max(0.3, x.seconds - 0.3), main: true }))];
  for (const w of wanted.filter((x) => !x.main)) if (out.every((t) => Math.abs(t.at - w.at) > 12)) out.push(w);
  return out.sort((a, b) => a.at - b.at).map(({ at: t, stay }) => ({ at: t, stay }));
}

/**
 * Where there is music at all: under the opening question, over each turn of the story, up to the film's
 * own answer, and through the last lines. In between the narrator is alone, which is what makes the
 * music mean something when it returns.
 */
export function musicSpans(openEnd: number, turns: number[], reveals: number[], totalSec: number): [number, number][] {
  const want: [number, number][] = [
    [0, Math.max(10, Math.min(openEnd + 3, 40))],
    ...turns.map((t): [number, number] => [t - 3, t + 11]),
    ...reveals.map((t): [number, number] => [t - 9, t + 14]), // it leaves for the answer itself, and needs time to come back
    [totalSec - Math.min(24, totalSec * 0.18), totalSec + 5],
  ];
  const out: [number, number][] = [];
  for (const [a, b] of want.sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a - last[1] < 8) last[1] = Math.max(last[1], b);
    else out.push([Math.max(0, a), b]);
  }
  return out;
}

/** A library track at 48 kHz stereo, repeated with a crossfade until it covers the video. */
async function libraryTrack(ctx: StageContext, file: string, totalSec: number): Promise<Stereo> {
  const wav = ctx.store.path("sound/track.wav");
  await ffmpeg(["-i", ctx.store.path(file), "-vn", "-ac", "2", "-ar", String(SR), "-c:a", "pcm_s16le", wav]);
  const src = readWav(wav).channels;
  fs.rmSync(wav, { force: true });
  const L = src[0]!;
  const R = src[1] ?? L;
  const n = Math.ceil(totalSec * SR);
  const out = stereo(n);
  const fade = Math.min(Math.floor(3 * SR), Math.floor(L.length / 4));
  const step = Math.max(1, L.length - fade);
  for (let at = 0; at < n; at += step) {
    for (let i = 0; i < L.length && at + i < n; i++) {
      const g = Math.min(1, at > 0 ? i / fade : 1, (L.length - i) / fade);
      out[0][at + i]! += L[i]! * g;
      out[1][at + i]! += R[i]! * g;
    }
  }
  const tail = Math.min(n, Math.floor(3 * SR));
  for (const c of out) for (let i = 0; i < tail; i++) c[n - 1 - i]! *= i / tail;
  return out;
}

/** One layer of the mix as a small file to listen to, or nothing when the film has none. */
async function alone(ctx: StageContext, name: string, layer: Stereo | null): Promise<void> {
  const [wav, out] = [ctx.store.path(`sound/${name}.wav`), ctx.store.path(`sound/${name}-only.mp3`)];
  fs.rmSync(out, { force: true });
  if (!layer) return;
  writeWav(wav, layer);
  await ffmpeg(["-i", wav, "-c:a", "libmp3lame", "-b:a", "160k", out]);
  fs.rmSync(wav, { force: true });
}

export const soundStage: Stage = {
  name: "sound",
  inputs: () => ["shots.json", "script.json", "voice/narration.wav", "voice/timings.json", "assets/ledger.json", "outline.json", "scenes3d/index.json", "storyboard/fixes.json"],
  outputs: ["sound/mix.wav", "sound/ledger.json"],
  prompts: [],
  configKeys: ["sound", "voice"],
  extraHash: () => {
    const here = path.join(import.meta.dirname, "..", "audio");
    return sha256(AUDIO.map((f) => fs.readFileSync(path.join(here, f), "utf8")).join("|")) + directionHash();
  },
  run: async (ctx) => {
    const { store, config } = ctx;
    const sc = config.sound;
    const { props } = buildRenderProps(ctx);
    const timings = store.read("voice/timings.json", TimingsSchema);
    fs.mkdirSync(store.path("sound"), { recursive: true });
    const totalSec = props.durationInFrames / props.fps;
    const seed = seedOf(store.id);

    const wav = readWav(store.path("voice/narration.wav"));
    const mono = new Float32Array(wav.channels[0]!.length);
    for (const c of wav.channels) for (let i = 0; i < c.length; i++) mono[i]! += c[i]! / wav.channels.length;
    const voice = new Float32Array(Math.ceil(totalSec * SR));
    voice.set(mono.subarray(0, voice.length));

    // The score turns where the story does: at chapter cards when there are any, else at the chapters.
    const turns = props.shots.filter((s) => s.data.type === "chapter").map((s) => s.startFrame / props.fps);
    const bounds = [0, ...(turns.length ? turns : props.chapters.map((c) => c.startFrame / props.fps))].filter((t, i, a) => i === 0 || (t - a[i - 1]! > 12 && totalSec - t > 8));
    const track = store.read("assets/ledger.json", LedgerSchema).entries.find((e) => e.kind === "music" && e.file);
    let music: Stereo | null = null;
    let musicName = "no music";
    if (sc.music !== "none" && sc.music !== "generated" && track) {
      music = await libraryTrack(ctx, track.file!, totalSec);
      musicName = `music: ${track.source}`;
    } else if (sc.music === "auto" || sc.music === "generated") {
      log.info("sound: composing the score");
      music = composeScore(arc(bounds, totalSec), totalSec, seed);
      musicName = `original score in ${bounds.length} section(s)`;
    } else if (sc.music === "library") {
      log.warn("sound: sound.music is library, but library/music/ has no usable track");
    }

    // The pause after a line that was meant to land belongs to nobody.
    const script = store.read("script.json", ScriptSchema);
    const held = timings.paragraphs.slice(0, -1).flatMap((p, i) => {
      const seconds = ((timings.words.find((w) => w.paragraph === timings.paragraphs[i + 1]!.id)?.startMs ?? p.endMs) - p.endMs) / 1000;
      return script.paragraphs.find((x) => x.id === p.id)?.hold && seconds >= 1 ? [{ at: p.endMs / 1000, seconds }] : [];
    });
    const drops = musicDrops(props.shots, props.fps, held);
    const reveals = props.shots.filter((s) => s.data.type === "insight").map((s) => (s.startFrame + (s.cues?.at(-1) ?? 0)) / props.fps);
    const spans = sc.musicWhere === "moments" ? musicSpans((timings.paragraphs[0]?.endMs ?? 20_000) / 1000, bounds.slice(1), reveals, totalSec) : undefined;
    const sfx = sc.sfx ? planSfx(props.shots, props.fps) : [];
    const { audio, effects, score, report } = mixdown({
      voice,
      music,
      speech: speechSpans(timings.words),
      sfx,
      totalSec,
      targetLufs: config.voice.targetLufs,
      musicUnderLu: sc.musicUnderLu,
      musicOpenLu: sc.musicOpenLu,
      sfxGainDb: sc.sfxGainDb,
      seed,
      drops,
      spans,
    });
    writeWav(store.path("sound/mix.wav"), audio);
    // Alone, a bad sound can't hide behind the voice.
    await alone(ctx, "effects", sfx.length ? effects : null);
    await alone(ctx, "music", score);

    const own = (id: string, source: string): LedgerEntry => ({ id, kind: "own_work", file: null, source, sourceUrl: null, author: null, license: "Own work", licenseUrl: null, attribution: null, allowsTvAndLicensing: true, aiGenerated: false, retrieved: new Date().toISOString().slice(0, 10), sha256: null });
    store.writeJson("sound/ledger.json", {
      entries: [...(music && !musicName.startsWith("music:") ? [own("score", "Original score, composed and synthesized by the pipeline's own code (src/audio/score.ts)")] : []), ...(sfx.length ? [own("sfx", "Sound effects synthesized by the pipeline's own code (src/audio/sfx.ts)")] : [])],
    });
    store.writeJson("sound/report.json", { ...report, music: musicName, bounds, drops, spans: spans ?? null, events: sfx });
    return { status: "done", message: `${musicName}; ${sfx.length} desk sounds; ${report.lufs.toFixed(1)} LUFS, peak ${report.truePeak.toFixed(1)} dBTP` };
  },
};
