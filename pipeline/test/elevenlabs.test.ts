// The ElevenLabs adapter against a stand-in for its API (the live API needs your key).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { designVoice, ElevenLabsTts } from "../src/adapters/elevenlabs";
import { ffmpeg } from "../src/core/media";

let mp3b64 = "";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eleven-"));
beforeAll(async () => {
  const f = path.join(tmp, "silence.mp3");
  await ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", "1.2", "-c:a", "libmp3lame", f]).catch(async () => {
    await ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", "1.2", f]);
  });
  mp3b64 = fs.readFileSync(f).toString("base64");
  process.env.ELEVENLABS_API_KEY = "test-key";
});
afterEach(() => vi.unstubAllGlobals());

const chars = (s: string, step = 0.05) => ({
  characters: [...s],
  character_start_times_seconds: [...s].map((_, i) => i * step),
  character_end_times_seconds: [...s].map((_, i) => i * step + step),
});

describe("ElevenLabs adapter", () => {
  it("sends the documented request and turns character timings into word spans", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ audio_base64: mp3b64, alignment: chars("Fees rose. Again.") }), { status: 200 });
    });
    const tts = new ElevenLabsTts({ voiceId: "v1", modelId: "eleven_v4", stability: 0.4, directions: false });
    const r = await tts.synthesize("Fees rose. Again.", path.join(tmp, "p1.audio"), { previousText: "Before.", nextText: "After." });
    expect(calls[0]!.url).toBe("https://api.elevenlabs.io/v1/text-to-speech/v1/with-timestamps?output_format=mp3_44100_192");
    expect((calls[0]!.init.headers as Record<string, string>)["xi-api-key"]).toBe("test-key");
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body).toMatchObject({ text: "Fees rose. Again.", model_id: "eleven_v4", voice_settings: { stability: 0.4 }, previous_text: "Before.", next_text: "After." });
    expect(r.spans.map((s) => [s.charStart, s.charEnd])).toEqual([[0, 4], [5, 10], [11, 17]]);
    expect(r.spans[1]!.startMs).toBe(250);
    expect(r.outFile.endsWith(".mp3")).toBe(true);
  });

  it("leaves timing to whisper when the text carries delivery tags", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ audio_base64: mp3b64, alignment: chars("[dry] Generous.") }), { status: 200 }));
    const tts = new ElevenLabsTts({ voiceId: "v1", modelId: "eleven_v4", stability: null, directions: true });
    expect(tts.directions).toBe(true);
    const r = await tts.synthesize("[dry] Generous.", path.join(tmp, "p2.audio"));
    expect(r.spans).toEqual([]);
    expect(new ElevenLabsTts({ voiceId: "v1", modelId: "eleven_multilingual_v2", stability: null, directions: true }).directions).toBe(false);
  });

  it("asks again when ElevenLabs is busy, and never settles for less sound because of it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url.split("output_format=")[1]!);
      return asked.length < 3 ? new Response("too_many_concurrent_requests", { status: 429 }) : new Response(JSON.stringify({ audio_base64: mp3b64, alignment: chars("Fees rose.") }), { status: 200 });
    });
    const tts = new ElevenLabsTts({ voiceId: "v1", modelId: "eleven_v4", stability: null, directions: false });
    const done = tts.synthesize("Fees rose.", path.join(tmp, "busy.audio"));
    await vi.advanceTimersByTimeAsync(8000);
    vi.useRealTimers();
    await done;
    expect(asked).toEqual(["mp3_44100_192", "mp3_44100_192", "mp3_44100_192"]);
  });

  it("refuses to run without a voice", () => {
    expect(() => new ElevenLabsTts({ voiceId: "", modelId: "eleven_v4", stability: null, directions: false })).toThrow(/voice-design/);
  });

  it("designs voices and saves the previews", async () => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ previews: [{ audio_base_64: mp3b64, generated_voice_id: "g1" }, { audio_base_64: mp3b64, generated_voice_id: "g2" }] }), { status: 200 });
    });
    const p = await designVoice("warm, dry narrator", "x".repeat(150), path.join(tmp, "design"));
    expect(body).toMatchObject({ voice_description: "warm, dry narrator", model_id: "eleven_ttv_v4" });
    expect(p.map((x) => x.generatedVoiceId)).toEqual(["g1", "g2"]);
    expect(fs.existsSync(p[0]!.file)).toBe(true);
    await expect(designVoice("x", "too short", tmp)).rejects.toThrow(/100–1000/);
  });
});
