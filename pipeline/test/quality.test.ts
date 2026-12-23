// Quality settings and checks: render encoding, narration format, timeline dates, the picture check.
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { displayDate } from "../render/shots/dates";
import { ElevenLabsTts, wavFile } from "../src/adapters/elevenlabs";
import { frameTimeMs, mmss } from "../src/checks/picture";
import { loadConfig } from "../src/core/config";
import { renderQuality } from "../src/core/render-quality";

const config = loadConfig(path.resolve(__dirname, ".."));
afterEach(() => vi.unstubAllGlobals());

describe("render quality", () => {
  it("renders 4K from lossless frames, tagged BT.709", () => {
    const q = renderQuality(config);
    expect(q).toMatchObject({ codec: "h264", imageFormat: "png", colorSpace: "bt709", pixelFormat: "yuv420p", scale: 2, x264Preset: "slow", audioBitrate: "320k" });
    expect(q.crf).toBeLessThanOrEqual(16);
    expect("jpegQuality" in q).toBe(false);
  });
  it("keeps Shorts at 1080x1920", () => {
    expect(renderQuality(config, { maxScale: 1 }).scale).toBe(1);
  });
  it("gives the thinking roles high effort", () => {
    expect(config.llm.roles.writer?.effort).toBe("high");
    expect(config.llm.roles.fact_checker?.effort).toBe("high");
    expect(config.llm.roles.qa_vision?.effort).toBe("high");
  });
});

describe("timeline dates", () => {
  it("shows dates the way viewers read them", () => {
    expect(displayDate("2024-09")).toBe("Sep 2024");
    expect(displayDate("2024-09-15")).toBe("Sep 15, 2024");
    expect(displayDate("2021")).toBe("2021");
    expect(displayDate("Q3 2024")).toBe("Q3 2024");
    expect(displayDate("2024-13")).toBe("2024-13");
  });
});

describe("picture check timing", () => {
  it("looks after the entrance animation, inside the shot", () => {
    expect(frameTimeMs({ id: "a", startFrame: 300, durationInFrames: 300, data: { type: "number" } }, 30)).toBe(16000); // 60% into a 10 s shot
    expect(frameTimeMs({ id: "b", startFrame: 0, durationInFrames: 90, data: { type: "quote" } }, 30)).toBe(1800); // at least 1.8 s in
    expect(frameTimeMs({ id: "c", startFrame: 0, durationInFrames: 45, data: { type: "quote" } }, 30)).toBe(1050); // a short shot: before the next one starts to push in
    expect(mmss(75_400)).toBe("1:15");
  });
});

describe("narration format", () => {
  it("wraps raw PCM as a valid WAV", () => {
    const w = wavFile(Buffer.alloc(88200), 44100);
    expect(w.subarray(0, 4).toString()).toBe("RIFF");
    expect(w.readUInt32LE(24)).toBe(44100);
    expect(w.readUInt32LE(40)).toBe(88200);
    expect(w.length).toBe(88244);
  });
  it("asks for 192 kbps and falls back to 128 when the plan doesn't allow it", async () => {
    process.env.ELEVENLABS_API_KEY = "k";
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(new URL(url).searchParams.get("output_format")!);
      if (asked.length === 1) return new Response('{"detail":"output format requires Creator tier"}', { status: 403 });
      return new Response(JSON.stringify({ audio_base64: "", alignment: null }), { status: 200 });
    });
    const tts = new ElevenLabsTts({ voiceId: "v", modelId: "eleven_v4", stability: null, directions: false, outputFormat: "mp3_44100_192" });
    await tts.synthesize("Hi.", path.join(require("node:os").tmpdir(), "fmt-test.audio")).catch(() => null); // empty audio fails later; the request order is what matters
    expect(asked).toEqual(["mp3_44100_192", "mp3_44100_128"]);
  });
});

describe("fact check", () => {
  it("uses one model: the one selected for everything", () => {
    expect(config.llm.roles.fact_checker?.provider).toBeUndefined(); // follows llm.default (the panel's choice)
    expect(Object.keys(config.llm.roles)).not.toContain("second_checker");
  });
});
