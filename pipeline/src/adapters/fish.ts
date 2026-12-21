// Fish Audio text-to-speech, for the Drama 3 model with a clone of your voice.
// From docs.fish.audio (read 2026-12-20): POST https://api.fish.audio/v1/tts, Bearer auth, the
// model chosen by the `model` HEADER (a missing or misspelled header silently falls back to
// s3-pro), JSON body with `text`, `reference_id`, `format`; the response is raw audio with no
// timestamps, so the voice stage aligns words with whisper.cpp. Drama 3 takes delivery directions
// in [square brackets] and paired tags such as <emphasis>…</emphasis>.
// Price: $50 per million UTF-8 bytes of text, tags included. Not yet tested: it needs your key.
import fs from "node:fs";
import { durationMs } from "../core/media";
import type { TtsClient, TtsResult } from "../ports/tts";

export const FISH_MODELS = ["drama-3", "s3-pro", "s2.1-pro"] as const;

export class FishTts implements TtsClient {
  readonly name = "fish";
  readonly directions = true;
  readonly license = { text: "Fish Audio clone of the narrator's own voice (commercial use per your Fish Audio plan)", allowsPublishing: true };
  private readonly apiKey: string;

  constructor(
    private readonly voiceId: string,
    private readonly model: string,
  ) {
    const key = process.env.FISH_API_KEY;
    if (!key) throw new Error("Set FISH_API_KEY in the environment to use the fish voice");
    if (!voiceId) throw new Error("Set voice.fish.voiceId in config.yaml (the reference_id of your cloned voice on fish.audio)");
    if (!(FISH_MODELS as readonly string[]).includes(model)) throw new Error(`voice.fish.model must be one of ${FISH_MODELS.join(", ")}`);
    this.apiKey = key;
  }

  async synthesize(text: string, outFile: string): Promise<TtsResult & { outFile: string }> {
    const mp3 = outFile.replace(/\.\w+$/, ".mp3");
    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json", model: this.model },
      body: JSON.stringify({ text, reference_id: this.voiceId, format: "mp3", mp3_bitrate: 192, sample_rate: 44100, normalize: true, latency: "normal" }),
      signal: AbortSignal.timeout(5 * 60 * 1000),
    });
    if (!res.ok) throw new Error(`Fish Audio HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    fs.writeFileSync(mp3, Buffer.from(await res.arrayBuffer()));
    // No timestamps from this endpoint: the voice stage aligns the words afterwards.
    return { outFile: mp3, durationMs: await durationMs(mp3), spans: [], voice: `fish:${this.model}:${this.voiceId}` };
  }
}

const TAGS = ["whisper", "emphasis", "soft", "fast", "slow", "stress", "forceful"];

/** The words a viewer hears, without Drama 3's directions and scoped tags. */
export function stripDirections(s: string): string {
  return s
    .replace(/\[[^\]]*\]\s*/g, "")
    .replace(new RegExp(`</?(${TAGS.join("|")})>`, "g"), "")
    .replace(/\s+/g, " ")
    .trim();
}
