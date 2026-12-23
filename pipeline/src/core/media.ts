// ffmpeg and ffprobe: the copies bundled with Remotion's compositor, or whatever is on PATH.
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

function bundledBinary(name: "ffmpeg" | "ffprobe"): string {
  const pkg = `@remotion/compositor-${process.platform}-${process.arch}${process.platform === "win32" ? "-msvc" : process.platform === "linux" ? "-gnu" : ""}`;
  try {
    const dir = path.dirname(require.resolve(`${pkg}/package.json`));
    const file = path.join(dir, process.platform === "win32" ? `${name}.exe` : name);
    if (fs.existsSync(file)) return file;
  } catch {
    // fall through to PATH
  }
  return name;
}

export const ffmpegPath = () => process.env.FFMPEG_BIN ?? bundledBinary("ffmpeg");
export const ffprobePath = () => process.env.FFPROBE_BIN ?? bundledBinary("ffprobe");

export function exec(cmd: string, args: string[], opts: { timeoutMs?: number } = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = opts.timeoutMs ? setTimeout(() => child.kill(), opts.timeoutMs) : null;
    child.stdout.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString("utf8")));
    child.on("error", (e) => reject(new Error(`could not run ${path.basename(cmd)}: ${e.message}`)));
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${path.basename(cmd)} exited with code ${code}: ${stderr.slice(-800)}`));
    });
  });
}

export const ffmpeg = (args: string[]) => exec(ffmpegPath(), ["-hide_banner", "-y", ...args], { timeoutMs: 60 * 60 * 1000 });

/** The size and length of a video file. */
export async function probeVideo(file: string): Promise<{ width: number; height: number; seconds: number }> {
  const { stdout } = await exec(ffprobePath(), ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]);
  const j = JSON.parse(stdout) as { streams?: { width: number; height: number }[]; format?: { duration?: string } };
  return { width: j.streams?.[0]?.width ?? 0, height: j.streams?.[0]?.height ?? 0, seconds: Number(j.format?.duration ?? 0) };
}

export async function durationMs(file: string): Promise<number> {
  const { stdout } = await exec(ffprobePath(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const s = Number(stdout.trim());
  if (!Number.isFinite(s)) throw new Error(`could not read the duration of ${file}`);
  return Math.round(s * 1000);
}

/** Integrated loudness (LUFS) and true peak (dBTP) of an audio or video file. */
export async function loudness(file: string): Promise<{ lufs: number; truePeak: number }> {
  // Audio forced to PCM: Remotion's slim ffmpeg has few encoders for the null muxer.
  const { stderr } = await ffmpeg(["-i", file, "-vn", "-af", "loudnorm=print_format=json", "-c:a", "pcm_s16le", "-f", "null", "-"]);
  const json = stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1);
  const d = JSON.parse(json) as { input_i: string; input_tp: string };
  return { lufs: Number(d.input_i), truePeak: Number(d.input_tp) };
}

const FRAME_W = 64;
const FRAME_H = 36;

/**
 * Tiny grayscale frames, `fps` per second. Remotion's ffmpeg has no blackdetect, freezedetect or
 * rawvideo muxer, so frames come as raw video inside AVI and are measured here.
 */
export async function sampleFrames(file: string, fps = 2): Promise<Uint8Array[]> {
  const tmp = `${file}.frames-${process.pid}.avi`;
  try {
    await ffmpeg(["-i", file, "-an", "-r", String(fps), "-vf", `scale=${FRAME_W}:${FRAME_H},format=gray`, "-c:v", "rawvideo", "-f", "avi", tmp]);
    return parseAviFrames(fs.readFileSync(tmp), FRAME_W * FRAME_H);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** Walks the RIFF chunks inside the AVI "movi" list and returns each video frame's bytes. */
export function parseAviFrames(buf: Buffer, frameBytes: number): Uint8Array[] {
  const frames: Uint8Array[] = [];
  const walk = (start: number, end: number) => {
    let p = start;
    while (p + 8 <= end) {
      const id = buf.toString("latin1", p, p + 4);
      const size = buf.readUInt32LE(p + 4);
      const body = p + 8;
      if (id === "RIFF" || id === "LIST") walk(body + 4, Math.min(end, body + size));
      else if (/^\d\d(db|dc)$/.test(id) && size >= frameBytes) frames.push(buf.subarray(body, body + frameBytes));
      p = body + size + (size % 2);
    }
  };
  walk(0, buf.length);
  return frames;
}

/** Black and frozen stretches (seconds), measured on sampled frames. */
export function frameIssues(frames: Uint8Array[], fps: number, opts = { blackMean: 16, blackSeconds: 0.5, frozenDiff: 0.4, frozenSeconds: 10 }) {
  const mean = (f: Uint8Array) => f.reduce((n, v) => n + v, 0) / f.length;
  const diff = (a: Uint8Array, b: Uint8Array) => {
    let d = 0;
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i]! - b[i]!);
    return d / a.length;
  };
  const spans = (flags: boolean[], minSeconds: number) => {
    const out: { start: number; end: number }[] = [];
    let s = -1;
    flags.forEach((on, i) => {
      if (on && s < 0) s = i;
      if ((!on || i === flags.length - 1) && s >= 0) {
        const e = on ? i + 1 : i;
        if ((e - s) / fps >= minSeconds) out.push({ start: s / fps, end: e / fps });
        s = -1;
      }
    });
    return out;
  };
  const black = spans(frames.map((f) => mean(f) < opts.blackMean), opts.blackSeconds);
  const still = frames.map((f, i) => i > 0 && diff(f, frames[i - 1]!) < opts.frozenDiff);
  const frozen = spans(still, opts.frozenSeconds);
  return { black, frozen };
}

/**
 * Loudness normalization (EBU R128, loudnorm's dynamic mode, which reaches the target even when
 * peaks block a plain gain change). The audio is made stereo first, so it is measured as it will
 * be heard and the renderer applies no mono-to-stereo pan law later.
 */
export async function normalizeLoudness(input: string, output: string, targetLufs: number): Promise<{ lufs: number }> {
  const stereo = `${output}.stereo-${process.pid}.wav`;
  try {
    await ffmpeg(["-i", input, "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", stereo]);
    await ffmpeg(["-i", stereo, "-af", `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", output]);
  } finally {
    fs.rmSync(stereo, { force: true });
  }
  return { lufs: (await loudness(output)).lufs };
}
