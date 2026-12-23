// Kokoro: an open voice model (Apache 2.0) that runs on this computer. Free and natural enough to
// judge a cut by, until the channel's own ElevenLabs narrator is set up. The first use downloads
// the model (about 330 MB).
import fs from "node:fs";
import path from "node:path";
import { writeWav } from "../audio/dsp";
import { durationMs } from "../core/media";
import type { TtsClient, TtsContext, TtsResult } from "../ports/tts";

interface Speech {
  audio: Float32Array;
  sampling_rate: number;
}
interface Model { generate(text: string, o: { voice: string; speed: number }): Promise<Speech> }
let model: Promise<Model> | null = null;

/** Sentences, in runs the model can hold in one breath (it cuts off at about 500 sounds). */
export function breaths(text: string, max = 260): string[] {
  const out: string[] = [];
  for (const s of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?]["”']?)\s+(?=[\p{Lu}\p{N}"“'$])/u)) {
    if (out.length && out.at(-1)!.length + s.length < max) out[out.length - 1] += ` ${s}`;
    else out.push(s);
  }
  return out;
}

export class KokoroTts implements TtsClient {
  readonly name = "kokoro";
  readonly license = { text: "Kokoro-82M voice model (Apache 2.0), run locally", allowsPublishing: true };

  constructor(private readonly voice = "af_heart", private readonly speed = 0.96) {}

  async synthesize(text: string, outFile: string, _ctx?: TtsContext): Promise<TtsResult & { outFile: string }> {
    model ??= (async () => {
      const lib = "kokoro-js"; // optional: only installed if you use it
      const m = (await import(lib).catch(() => {
        throw new Error("The kokoro voice needs one package: npm install kokoro-js");
      })) as { KokoroTTS: { from_pretrained(id: string, o: object): Promise<Model> } };
      return m.KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
    })();
    const tts = await model;
    const wav = outFile.replace(/\.\w+$/, ".wav");
    fs.mkdirSync(path.dirname(wav), { recursive: true });
    const takes: Float32Array[] = [];
    let rate = 24000;
    for (const t of breaths(text)) {
      const { audio, sampling_rate } = await tts.generate(t, { voice: this.voice, speed: this.speed });
      if (takes.length) takes.push(new Float32Array(Math.round(sampling_rate * 0.14)));
      takes.push(audio);
      rate = sampling_rate;
    }
    const whole = new Float32Array(takes.reduce((n, t) => n + t.length, 0));
    let at = 0;
    for (const t of takes) {
      whole.set(t, at);
      at += t.length;
    }
    writeWav(wav, [whole], rate);
    return { outFile: wav, durationMs: await durationMs(wav), spans: [], voice: `Kokoro ${this.voice}` };
  }
}
