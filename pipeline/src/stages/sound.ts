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
import { LedgerSchema, TimingsSchema, type LedgerEntry } from "../schemas";
import { seedOf } from "../../render/seed";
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

export const soundStage: Stage = {
  name: "sound",
  inputs: () => ["shots.json", "voice/narration.wav", "voice/timings.json", "assets/ledger.json", "outline.json", "scenes3d/index.json", "storyboard/fixes.json"],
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

    const drops = props.shots.flatMap((s) => (s.data.type === "insight" && s.cues?.length ? [(s.startFrame + s.cues.at(-1)!) / props.fps] : []));
    const sfx = sc.sfx ? planSfx(props.shots, props.fps) : [];
    const { audio, report } = mixdown({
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
    });
    writeWav(store.path("sound/mix.wav"), audio);

    const own = (id: string, source: string): LedgerEntry => ({ id, kind: "own_work", file: null, source, sourceUrl: null, author: null, license: "Own work", licenseUrl: null, attribution: null, allowsTvAndLicensing: true, aiGenerated: false, retrieved: new Date().toISOString().slice(0, 10), sha256: null });
    store.writeJson("sound/ledger.json", {
      entries: [...(music && !musicName.startsWith("music:") ? [own("score", "Original score, composed and synthesized by the pipeline's own code (src/audio/score.ts)")] : []), ...(sfx.length ? [own("sfx", "Sound effects synthesized by the pipeline's own code (src/audio/sfx.ts)")] : [])],
    });
    store.writeJson("sound/report.json", { ...report, music: musicName, bounds, drops, events: sfx });
    return { status: "done", message: `${musicName}; ${sfx.length} desk sounds; ${report.lufs.toFixed(1)} LUFS, peak ${report.truePeak.toFixed(1)} dBTP` };
  },
};
