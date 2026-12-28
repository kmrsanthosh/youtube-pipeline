// ElevenLabs text-to-speech with character timestamps (Eleven v4 by default), plus Voice Design:
// a voice generated from a written description, unique to your channel.
// From elevenlabs.io/docs (read 2026-12-20):
// - POST /v1/text-to-speech/{voice_id}/with-timestamps, header xi-api-key; body text, model_id,
//   voice_settings, seed, previous_text / next_text (continuity between paragraphs); response
//   audio_base64 + alignment { characters, character_start_times_seconds, character_end_times_seconds }.
// - Models: eleven_v4 ($0.08 per 1,000 characters on the API; 1 credit per character on plans),
//   eleven_v3, eleven_multilingual_v2. v4 and v3 take audio tags in [square brackets].
// - Voice Design: POST /v1/text-to-voice/design (voice_description, model_id eleven_ttv_v4, text
//   100–1000 chars) returns previews[] { audio_base_64, generated_voice_id }; POST /v1/text-to-voice
//   (voice_name, voice_description, generated_voice_id) saves one and returns its voice_id.
// Not yet tested against the live API: it needs your key.
import fs from "node:fs";
import path from "node:path";
import { log } from "../core/log";
import { durationMs } from "../core/media";
import type { TtsClient, TtsContext, TtsResult } from "../ports/tts";

const API = "https://api.elevenlabs.io";

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export const TAG_MODELS = ["eleven_v4", "eleven_v4_turbo", "eleven_v3"];

function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("Set ELEVENLABS_API_KEY in the environment (ElevenLabs → Developers → API keys)");
  return key;
}

/** Between tries when ElevenLabs is busy or this account has too many requests under way, as with two films at once. */
const AGAIN_MS = [2_000, 5_000, 10_000, 20_000, 30_000, 60_000];

async function post(pathname: string, body: unknown, timeoutMs = 5 * 60 * 1000): Promise<unknown> {
  for (let tries = 0; ; tries++) {
    const res = await send(pathname, body, timeoutMs);
    if (res.ok) return res.json();
    const said = `ElevenLabs HTTP ${res.status} on ${pathname}: ${(await res.text()).slice(0, 400)}`;
    // Only "not now" is worth asking again. A 500 may already have been paid for.
    const pause = res.status === 429 || res.status === 503 ? AGAIN_MS[tries] : undefined;
    if (pause === undefined) throw new Error(said);
    log.info(`ElevenLabs is busy: trying again in ${pause / 1000}s`);
    await new Promise((r) => setTimeout(r, pause));
  }
}

function send(pathname: string, body: unknown, timeoutMs: number): Promise<Response> {
  return fetch(`${API}${pathname}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export interface ElevenOptions {
  voiceId: string;
  /** e.g. mp3_44100_192 (Creator plan and above) or pcm_44100 (Pro); falls back to mp3_44100_128. */
  outputFormat?: string;
  modelId: string;
  stability: number | null;
  /** Send delivery tags ([sarcastic], [curious]); the voice stage then times words with whisper. */
  directions: boolean;
}

export class ElevenLabsTts implements TtsClient {
  readonly name = "elevenlabs";
  readonly directions: boolean;
  readonly license = { text: "ElevenLabs voice designed for this channel (commercial use per your ElevenLabs plan; Starter and above)", allowsPublishing: true };

  constructor(private readonly o: ElevenOptions) {
    apiKey();
    if (!o.voiceId) throw new Error('Set voice.elevenlabs.voiceId in config.yaml (create one with: npm run pipe -- voice-design "description")');
    this.directions = o.directions && TAG_MODELS.includes(o.modelId);
  }

  /** The best format the plan accepts; learned on the first call and kept. */
  private format: string | null = null;

  async synthesize(text: string, outFile: string, ctx: TtsContext = {}): Promise<TtsResult & { outFile: string }> {
    const body = {
      text,
      model_id: this.o.modelId,
      ...(this.o.stability !== null ? { voice_settings: { stability: this.o.stability } } : {}),
      ...(ctx.previousText ? { previous_text: ctx.previousText } : {}),
      ...(ctx.nextText ? { next_text: ctx.nextText } : {}),
      apply_text_normalization: "auto",
    };
    const url = (fmt: string) => `/v1/text-to-speech/${encodeURIComponent(this.o.voiceId)}/with-timestamps?output_format=${fmt}`;
    const wanted = this.format ?? this.o.outputFormat ?? "mp3_44100_192";
    let data: { audio_base64: string; alignment: Alignment | null };
    try {
      data = (await post(url(wanted), body)) as typeof data;
      this.format = wanted;
    } catch (e) {
      // Higher-quality formats need a higher plan (192 kbps: Creator; PCM 44.1 kHz: Pro).
      if (wanted === "mp3_44100_128" || !/HTTP 4(?!29)\d\d/.test((e as Error).message)) throw e; // being busy says nothing about the plan
      data = (await post(url("mp3_44100_128"), body)) as typeof data;
      this.format = "mp3_44100_128";
      console.warn(`ElevenLabs: ${wanted} isn't available on this plan; using mp3_44100_128 (set voice.elevenlabs.outputFormat to skip this check).`);
    }
    const audio = Buffer.from(data.audio_base64, "base64");
    const pcm = /^pcm_(\d+)$/.exec(this.format);
    const mp3 = outFile.replace(/\.\w+$/, pcm ? ".wav" : ".mp3");
    fs.writeFileSync(mp3, pcm ? wavFile(audio, Number(pcm[1])) : audio);
    const dur = await durationMs(mp3);
    const voice = `elevenlabs:${this.o.modelId}:${this.o.voiceId}`;
    // With delivery tags in the text, the provider's character timings include the tags; let the
    // voice stage time the spoken words with whisper instead.
    if (/\[[^\]]+\]/.test(text) || !data.alignment) return { outFile: mp3, durationMs: dur, spans: [], voice };

    // Character timings -> spans of non-space runs (the voice stage maps them to script words).
    const a = data.alignment;
    const spans: TtsResult["spans"] = [];
    let i = 0;
    let offset = 0;
    while (i < a.characters.length) {
      const ch = a.characters[i]!;
      if (/\s/.test(ch)) {
        offset += ch.length;
        i++;
        continue;
      }
      const start = i;
      const charStart = offset;
      while (i < a.characters.length && !/\s/.test(a.characters[i]!)) offset += a.characters[i++]!.length;
      spans.push({
        charStart,
        charEnd: offset,
        startMs: Math.round(a.character_start_times_seconds[start]! * 1000),
        endMs: Math.round(a.character_end_times_seconds[i - 1]! * 1000),
      });
    }
    return { outFile: mp3, durationMs: dur, spans, voice };
  }
}

/** Raw 16-bit mono PCM (ElevenLabs' pcm_* formats) with a WAV header, so every tool can read it. */
export function wavFile(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export const DEFAULT_PREVIEW_TEXT =
  "In 2004, the company had nine thousand stores and a plan nobody questioned. Six years later, it had a bankruptcy filing. " +
  "This is the story of what happened in between: the decisions, the numbers, and the one fee that turned out to matter more than anyone in the boardroom thought.";

/** Voice Design: generate preview voices from a description. Saves each preview as an MP3. */
export async function designVoice(description: string, text: string, outDir: string): Promise<{ file: string; generatedVoiceId: string }[]> {
  if (text.length < 100 || text.length > 1000) throw new Error("the preview text must be 100–1000 characters");
  const data = (await post("/v1/text-to-voice/design", { voice_description: description, model_id: "eleven_ttv_v4", text }, 3 * 60 * 1000)) as {
    previews: { audio_base_64: string; generated_voice_id: string; media_type?: string }[];
  };
  fs.mkdirSync(outDir, { recursive: true });
  return data.previews.map((p, i) => {
    const file = path.join(outDir, `preview-${i + 1}.mp3`);
    fs.writeFileSync(file, Buffer.from(p.audio_base_64, "base64"));
    return { file, generatedVoiceId: p.generated_voice_id };
  });
}

/** Saves a designed preview as a permanent voice in your account; returns its voice_id. */
export async function saveDesignedVoice(generatedVoiceId: string, name: string, description: string): Promise<string> {
  const data = (await post("/v1/text-to-voice", { voice_name: name, voice_description: description, generated_voice_id: generatedVoiceId })) as { voice_id: string };
  if (!data.voice_id) throw new Error("ElevenLabs returned no voice_id");
  return data.voice_id;
}
