// Forced alignment for any voice: whisper.cpp transcribes the audio with word timestamps, then a
// sequence alignment maps what was heard onto the script's words. It gives exact word timings for
// your own recording and for voices that return none (Fish Audio), and it shows what was skipped.
import fs from "node:fs";
import path from "node:path";
import { log } from "./log";
import { exec, ffmpeg } from "./media";

const WHISPER_VERSION = "1.7.6";

export interface HeardWord {
  text: string;
  startMs: number;
  endMs: number;
}

export function whisperDir(dataRoot: string): string {
  return path.join(dataRoot, "data", "whisper");
}

/** Installs whisper.cpp and the model once (a few hundred MB), then transcribes with word timings. */
export async function transcribeWords(file: string, dataRoot: string, model: string): Promise<HeardWord[]> {
  const w = await import("@remotion/install-whisper-cpp");
  const dir = whisperDir(dataRoot);
  const bin = path.join(dir, "whisper.cpp");
  if (!fs.existsSync(bin)) log.info(`alignment: installing whisper.cpp ${WHISPER_VERSION} (once)`);
  await w.installWhisperCpp({ version: WHISPER_VERSION, to: bin, printOutput: false });
  // The Windows release unpacks into Release/, but the helper runs build/bin/whisper-cli.exe.
  const expected = path.join(bin, "build", "bin");
  if (process.platform === "win32" && !fs.existsSync(path.join(expected, "whisper-cli.exe")) && fs.existsSync(path.join(bin, "Release", "whisper-cli.exe"))) {
    fs.mkdirSync(expected, { recursive: true });
    fs.cpSync(path.join(bin, "Release"), expected, { recursive: true });
  }
  await w.downloadWhisperModel({ model: model as never, folder: bin, printOutput: false });
  const wav = `${file}.16k-${process.pid}.wav`;
  try {
    await ffmpeg(["-i", file, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
    // Run whisper-cli directly (the helper's own launcher fails on Windows); keep its JSON format.
    const base = `${wav}.out`;
    await exec(path.join(expected, process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli"), [
      "-m", path.join(bin, `ggml-${model}.bin`),
      "-f", wav,
      "-l", "en",
      "-ojf",
      "-of", base,
      "--dtw", model,
      "--max-len", "1",
      "--split-on-word",
      "-np",
    ], { timeoutMs: 60 * 60 * 1000 });
    const out = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
    fs.rmSync(`${base}.json`, { force: true });
    const { captions } = w.toCaptions({ whisperCppOutput: out });
    return captions.map((c) => ({ text: c.text.trim(), startMs: c.startMs, endMs: c.endMs })).filter((c) => c.text);
  } finally {
    fs.rmSync(wav, { force: true });
  }
}

const norm = (w: string) =>
  w
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Words for alignment: "$3.3" and "3.3" both become "33"; empty tokens (dashes) are kept as gaps. */
function similar(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Numbers are spoken differently from how they're written; give them partial credit.
  if (/\d/.test(a) || /\d/.test(b)) return a.replace(/\D/g, "") && a.replace(/\D/g, "") === b.replace(/\D/g, "") ? 0.8 : 0;
  // Close spellings (whisper's "Northgates" for "Northgate's").
  if (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a))) return 0.7;
  return 0;
}

export interface Alignment {
  /** Per script word: its timing (interpolated when the word wasn't heard). */
  times: { startMs: number; endMs: number; heard: boolean }[];
  coverage: number;
  /** Runs of three or more script words that weren't heard, with their position. */
  gaps: { from: number; to: number; text: string }[];
}

/**
 * Needleman–Wunsch alignment of script words to heard words. Matches carry the heard timing;
 * unheard script words are interpolated between their neighbours.
 */
export function alignWords(script: string[], heard: HeardWord[], totalMs: number): Alignment {
  const S = script.map(norm);
  const H = heard.map((h) => norm(h.text));
  const n = S.length;
  const m = H.length;
  const GAP = -0.6;
  const score = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const move = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); // 1 diag, 2 up (skip script), 3 left (extra heard)
  for (let i = 1; i <= n; i++) {
    score[i]![0] = i * GAP;
    move[i]![0] = 2;
  }
  for (let j = 1; j <= m; j++) {
    score[0]![j] = j * GAP;
    move[0]![j] = 3;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sim = similar(S[i - 1]!, H[j - 1]!);
      const d = score[i - 1]![j - 1]! + (sim > 0 ? sim : -1);
      const u = score[i - 1]![j]! + GAP;
      const l = score[i]![j - 1]! + GAP;
      if (d >= u && d >= l) {
        score[i]![j] = d;
        move[i]![j] = 1;
      } else if (u >= l) {
        score[i]![j] = u;
        move[i]![j] = 2;
      } else {
        score[i]![j] = l;
        move[i]![j] = 3;
      }
    }
  }
  const match = new Array<number>(n).fill(-1);
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const mv = move[i]![j]!;
    if (mv === 1) {
      if (similar(S[i - 1]!, H[j - 1]!) > 0) match[i - 1] = j - 1;
      i--;
      j--;
    } else if (mv === 2) i--;
    else j--;
  }

  const times = script.map((_, i) => {
    const k = match[i]!;
    return k >= 0 ? { startMs: heard[k]!.startMs, endMs: heard[k]!.endMs, heard: true } : { startMs: NaN, endMs: NaN, heard: false };
  });
  // Interpolate unheard words between the nearest heard neighbours.
  for (let i = 0; i < n; i++) {
    if (times[i]!.heard) continue;
    let a = i - 1;
    while (a >= 0 && !times[a]!.heard) a--;
    let b = i + 1;
    while (b < n && !times[b]!.heard) b++;
    const from = a >= 0 ? times[a]!.endMs : 0;
    const to = b < n ? times[b]!.startMs : totalMs;
    const slots = b - a - 1;
    const k = i - a;
    const step = (to - from) / (slots + 1);
    times[i] = { startMs: from + step * (k - 1) + step * 0.15, endMs: from + step * k, heard: false };
  }
  for (let i = 1; i < n; i++) if (times[i]!.startMs < times[i - 1]!.startMs) times[i]!.startMs = times[i - 1]!.startMs;

  const gaps: Alignment["gaps"] = [];
  for (let i = 0; i < n; ) {
    if (times[i]!.heard || !S[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && (!times[j]!.heard || !S[j])) j++;
    if (j - i >= 3) gaps.push({ from: i, to: j, text: script.slice(i, j).join(" ") });
    i = j;
  }
  const countable = S.filter(Boolean).length || 1;
  return { times, coverage: times.filter((t, i) => t.heard && S[i]).length / countable, gaps };
}
