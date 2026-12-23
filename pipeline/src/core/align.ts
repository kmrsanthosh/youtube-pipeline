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
    .replace(/(\d)[.](?=\d)/g, "$1p") // 3.3 is not 33
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** One of these missing turns a sentence around ("did not disclose"). After norm(): no apostrophes. */
const NEGATIVE = /^(not|no|never|none|nobody|nothing|neither|nor|without|cannot|(?:do|does|did|is|are|was|were|has|have|had|ca|wo|would|could|should)nt)$/;

/** Words for alignment: "$3.3" and "3.3" both become "3p3"; empty tokens (dashes) are kept as gaps. */
function similar(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Numbers are spoken differently from how they're written; give them partial credit.
  if (/\d/.test(a) || /\d/.test(b)) {
    const digits = (s: string) => /\d[\dp]*/.exec(s)?.[0].replace(/p0+$/, "") ?? "";
    return digits(a) && digits(a) === digits(b) ? 0.8 : 0;
  }
  if (NEGATIVE.test(a) !== NEGATIVE.test(b)) return 0; // "could" is not "couldn't"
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
  /** Single numbers and negations that weren't heard as written: worth a listen, however good the coverage. */
  suspects: { at: number; text: string; heard: string; atMs: number }[];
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
  const suspects: Alignment["suspects"] = [];
  for (let i = 0; i < n; i++) {
    if (match[i]! >= 0 || !(NEGATIVE.test(S[i]!) || /\d/.test(S[i]!))) continue;
    // What was heard between the neighbours that did match.
    let a = i - 1;
    while (a >= 0 && match[a]! < 0) a--;
    let b = i + 1;
    while (b < n && match[b]! < 0) b++;
    const said = heard.slice(a >= 0 ? match[a]! + 1 : 0, b < n ? match[b]! : m).map((h) => h.text);
    // "3.3 billion" may come back as "three point three": only digits that disagree, or nothing at all, count.
    if (/\d/.test(S[i]!) && said.length && !said.some((t) => /\d/.test(t))) continue;
    if (NEGATIVE.test(S[i]!) && said.some((t) => NEGATIVE.test(norm(t)))) continue;
    suspects.push({ at: i, text: script.slice(Math.max(0, i - 3), i + 4).join(" "), heard: said.join(" "), atMs: times[i]!.startMs });
  }
  // The other way round: a "not" or a figure in the recording that the script never had.
  const paired = new Set(match.filter((k) => k >= 0));
  for (let j = 0; j < m; j++) {
    const extraNo = NEGATIVE.test(H[j]!);
    if (paired.has(j) || !(extraNo || /\d/.test(H[j]!))) continue;
    let a = n - 1;
    while (a >= 0 && !(match[a]! >= 0 && match[a]! < j)) a--;
    let b = a + 1;
    while (b < n && match[b]! < 0) b++;
    const near = S.slice(Math.max(0, a), b + 1);
    // "didn't" heard as "did not", or "three" as "3", is the same thing said.
    if (extraNo ? near.some((w) => NEGATIVE.test(w)) : near.length > 2 || near.some((w) => /\d/.test(w))) continue;
    const at = Math.min(n - 1, a + 1);
    if (n && !suspects.some((s) => s.at === at)) suspects.push({ at, text: script.slice(Math.max(0, at - 3), at + 4).join(" "), heard: heard[j]!.text, atMs: heard[j]!.startMs });
  }
  suspects.sort((x, y) => x.at - y.at);
  const countable = S.filter(Boolean).length || 1;
  return { times, coverage: times.filter((t, i) => t.heard && S[i]).length / countable, gaps, suspects };
}
