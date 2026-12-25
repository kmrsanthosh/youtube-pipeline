// Quality settings and checks: render encoding, narration format, timeline dates, the picture check.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { displayDate } from "../render/shots/dates";
import { ElevenLabsTts, wavFile } from "../src/adapters/elevenlabs";
import { frameTimeMs, mmss } from "../src/checks/picture";
import { loadConfig } from "../src/core/config";
import { CHROMIUM_OPTIONS, cardName, rightCard } from "../src/core/gpu";
import { filmParts } from "../src/core/render-film";
import { onTheCard, renderQuality } from "../src/core/render-quality";

const config = loadConfig(path.resolve(__dirname, ".."));
afterEach(() => vi.unstubAllGlobals());

describe("render quality", () => {
  it("renders 4K from full-quality frames, tagged BT.709", () => {
    const q = renderQuality(config);
    expect(q).toMatchObject({ codec: "h264", imageFormat: "jpeg", jpegQuality: 100, colorSpace: "bt709", pixelFormat: "yuv420p", scale: 2, x264Preset: "slow", audioBitrate: "320k" });
    expect(q.crf).toBeLessThanOrEqual(16);
    const lossless = renderQuality({ ...config, render: { ...config.render, frameFormat: "png" } });
    expect("jpegQuality" in lossless).toBe(false);
  });
  it("encodes on the card, at its best preset, and leaves the joining step alone", () => {
    const args = onTheCard(["-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-preset", "slow", "-y", "a.ts"], 21);
    expect(args.join(" ")).toMatch(/^-i - -c:v h264_nvenc -preset p7 .*-cq 21 .*-pix_fmt yuv420p -y a\.ts$/);
    expect(args.join(" ")).not.toMatch(/crf|slow/);
    expect(onTheCard(["-c:v", "copy", "a.mp4"], 21)).toEqual(["-c:v", "copy", "a.mp4"]);
    expect(renderQuality(config).ffmpegOverride).toBeTypeOf("function");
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

describe("graphics card", () => {
  const nvidia = "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028E1) Direct3D11 vs_5_0 ps_5_0, D3D11)";
  const intel = "ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)";
  it("asks Chrome for the fast card in every render", () => {
    expect(CHROMIUM_OPTIONS).toEqual({ gl: "angle", flags: { force_high_performance_gpu: true } });
    expect(renderQuality(config).chromiumOptions).toBe(CHROMIUM_OPTIONS);
  });
  it("accepts the 4050 and refuses the Intel card and software drawing", () => {
    expect(rightCard(nvidia, config.gpu.require)).toBe(true);
    expect(rightCard(intel, config.gpu.require)).toBe(false);
    expect(rightCard("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", config.gpu.require)).toBe(false);
    expect(rightCard(intel, "")).toBe(true);
  });
  it("shortens the name Chrome gives", () => {
    expect(cardName(nvidia)).toBe("NVIDIA GeForce RTX 4050 Laptop GPU");
    expect(cardName(intel)).toBe("Intel(R) Arc(TM) Graphics");
  });
  it("leaves no browser launch without it", () => {
    const src = path.resolve(__dirname, "..", "src");
    for (const f of fs.readdirSync(src, { recursive: true, encoding: "utf8" }).filter((x) => x.endsWith(".ts"))) {
      const code = fs.readFileSync(path.join(src, f), "utf8");
      const opens = code.match(/\b(renderStill|renderMedia|selectComposition|chromium\.launch\w*)\(/g)?.length ?? 0;
      const asks = code.match(/chromiumOptions: CHROMIUM_OPTIONS|= renderQuality\(|GPU_ARGS\b(?!,? .*from| =)/g)?.length ?? 0;
      expect(asks, f).toBeGreaterThanOrEqual(opens);
    }
  });
});

describe("parts of a film", () => {
  it("covers every frame once, in order", () => {
    for (const [frames, browsers] of [[27_000, 2], [1801, 2], [7, 3], [1, 2]] as const) {
      const parts = filmParts(frames, browsers);
      expect(parts[0]![0]).toBe(0);
      expect(parts.at(-1)![1]).toBe(frames - 1);
      parts.forEach(([a, b], i) => {
        expect(b).toBeGreaterThanOrEqual(a);
        if (i) expect(a).toBe(parts[i - 1]![1] + 1);
      });
    }
  });
  it("gives each browser work, in parts of at most 40 seconds", () => {
    expect(filmParts(600, 2)).toHaveLength(2);
    expect(filmParts(3052, 2)).toHaveLength(4); // never one browser waiting for the other's last part
    expect(Math.max(...filmParts(27_000, 2).map(([a, b]) => b - a + 1))).toBeLessThanOrEqual(1200);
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
