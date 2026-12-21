// Windows' built-in voice (System.Speech) as a free scratch narrator, for testing timing and the
// render before your voice clone exists. Robotic; not for publishing.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { durationMs, exec } from "../core/media";
import type { TtsClient, TtsContext, TtsResult } from "../ports/tts";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "sapi-tts.ps1");

export class SapiTts implements TtsClient {
  readonly name = "sapi";
  readonly license = { text: "Windows built-in voice (scratch narration for testing only)", allowsPublishing: false };

  constructor(private readonly voice = "") {
    if (process.platform !== "win32") throw new Error("The sapi voice needs Windows; set voice.provider to another option");
  }

  async synthesize(text: string, outFile: string, _ctx?: TtsContext): Promise<TtsResult & { outFile: string }> {
    const wav = outFile.replace(/\.\w+$/, ".wav");
    const tmp = path.join(os.tmpdir(), `sapi-${process.pid}-${Date.now()}.txt`);
    fs.writeFileSync(tmp, text, "utf8");
    try {
      const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-TextFile", tmp, "-OutFile", wav];
      if (this.voice) args.push("-Voice", this.voice);
      const { stdout } = await exec("powershell", args, { timeoutMs: 10 * 60 * 1000 });
      const data = JSON.parse(stdout.trim()) as { voice: string; words: { pos: number; len: number; ms: number }[] | { pos: number; len: number; ms: number } };
      const raw = Array.isArray(data.words) ? data.words : [data.words];
      // SAPI reports several progress events for one expanded token ("$3.3 billion"); keep the first.
      const seen = new Set<number>();
      const spans = raw
        .filter((w) => !seen.has(w.pos) && seen.add(w.pos))
        .map((w) => ({ charStart: w.pos, charEnd: w.pos + w.len, startMs: w.ms, endMs: null }));
      return { outFile: wav, durationMs: await durationMs(wav), spans, voice: data.voice };
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
}
