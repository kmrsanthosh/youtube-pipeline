// What the control panel says about a video: the phase it is in, how long the rest will take, and
// what happens next. Plain functions over what the pipeline saves, so they can be tested.
import type { Live, Timing } from "../core/progress";
import type { VideoState } from "../core/store";
import { continuesAt, type Limit } from "../core/usage-limit";

export interface Phase {
  name: string;
  stages: string[];
}

export const PHASES: Phase[] = [
  { name: "Script", stages: ["research", "outline", "script", "editor", "factcheck"] },
  { name: "Your review", stages: ["review"] },
  { name: "Pictures and voice", stages: ["export", "visualplan", "assets", "voice", "earth", "scenes3d", "storyboard", "sound"] },
  { name: "Render", stages: ["render", "qa"] },
  { name: "Your final check", stages: ["final"] },
  { name: "Packaging", stages: ["package", "owned", "shorts"] },
  { name: "Upload", stages: ["upload"] },
];
export const TUTORIAL_PHASES: Phase[] = [
  { name: "Spec", stages: ["docs", "spec"] },
  { name: "Your spec review", stages: ["specreview"] },
  { name: "Walkthrough", stages: ["explore", "codify"] },
  { name: "Script", stages: ["script", "editor", "factcheck"] },
  { name: "Your review", stages: ["review"] },
  { name: "Recording", stages: ["export", "voice", "record", "verify"] },
  { name: "Render", stages: ["render", "qa"] },
  { name: "Your final check", stages: ["final"] },
  { name: "Packaging", stages: ["package", "owned"] },
  { name: "Upload", stages: ["upload"] },
];
/** Shorts with no film. */
export const SHORTS_PHASES: Phase[] = [
  { name: "Research", stages: ["research"] },
  { name: "Shorts", stages: ["shorts"] },
  { name: "Your final check", stages: ["final"] },
  { name: "Upload", stages: ["upload"] },
];
/** The phases with only the steps this one has (no Shorts, or no upload), and none that is empty. */
export const phasesWith = (phases: Phase[], names: readonly string[]): Phase[] => phases.map((p) => ({ ...p, stages: p.stages.filter((s) => names.includes(s)) })).filter((p) => p.stages.length);

const CHECKPOINTS: Record<string, "S" | "B" | "C"> = { specreview: "S", review: "B", final: "C" };

// ---------- how long a step takes ----------

/**
 * Seconds a step takes: a fixed part, and a part for each minute of film. The documentary numbers
 * are fitted to two real films (4 and 16 minutes, December 2026); render is measured on the RTX 4050.
 * The steps only tutorials have are guesses until one has been timed.
 */
const TYPICAL: Record<string, [fixed: number, perFilmMinute: number]> = {
  research: [370, 0], outline: [20, 4], script: [0, 60], editor: [18, 8], factcheck: [10, 21],
  visualplan: [360, 56], assets: [870, 59], voice: [0, 26], earth: [360, 0], scenes3d: [900, 240], storyboard: [60, 55], sound: [14, 3],
  render: [60, 174], qa: [0, 38], package: [45, 2], owned: [17, 2], upload: [60, 60],
  docs: [300, 0], spec: [90, 0], explore: [300, 0], codify: [120, 0], record: [60, 60], verify: [90, 0],
};
/** Each Short, however long the film is. Measured on 2026-12-28: 25 pictures, 5 scenes filmed at 5 to 22 seconds a frame. */
const PER_SHORT = 10_800;
const typical = (stage: string, filmMinutes: number, shorts: number) => {
  if (stage === "shorts") return PER_SHORT * shorts;
  const [fixed, per] = TYPICAL[stage] ?? [0, 0];
  return fixed + per * filmMinutes;
};

export interface TimedFilm {
  minutes: number;
  timings: Timing[];
  /** How many Shorts it got; two when left out. */
  shorts?: number;
}

/** Seconds each step should take for a film of this length: the typical time, corrected by how this computer's films really went. */
export function estimator(films: TimedFilm[]): (stage: string, filmMinutes: number, shorts?: number) => { seconds: number; from: number } {
  const ratios = new Map<string, number[]>();
  for (const f of films) {
    // A redo reuses most of the earlier work, so a film's longest run of a step is the real one.
    const longest = new Map<string, number>();
    // With none made, the step was over at once, which says nothing about how long they take.
    for (const t of f.timings) if (t.stage !== "shorts" || f.shorts !== 0) longest.set(t.stage, Math.max(longest.get(t.stage) ?? 0, t.seconds));
    for (const [stage, s] of longest) {
      const usual = typical(stage, f.minutes, f.shorts ?? 2);
      if (usual > 0) ratios.set(stage, [...(ratios.get(stage) ?? []), s / usual]);
    }
  }
  return (stage, minutes, shorts = 2) => {
    const r = (ratios.get(stage) ?? []).sort((a, b) => a - b);
    const mid = r.length ? (r[(r.length - 1) >> 1]! + r[r.length >> 1]!) / 2 : 1;
    return { seconds: typical(stage, minutes, shorts) * mid, from: r.length };
  };
}

/** Seconds left in a step that started `elapsed` seconds ago. */
export function remaining(estimate: number, elapsed: number, progress: number | null): number {
  if (progress !== null && progress >= 0.05) {
    const atThisRate = (elapsed * (1 - progress)) / progress;
    // The further along it is, the more its own speed says and the less the estimate does.
    return Math.max(progress * atThisRate + (1 - progress) * estimate * (1 - progress), 5);
  }
  return Math.max(estimate - elapsed, estimate * 0.1);
}

export type StepStatus = "done" | "running" | "waiting" | "paused" | "failed" | "blocked" | "next" | "pending";
export interface Step {
  name: string;
  status: StepStatus;
  message: string | null;
  finishedAt: string | null;
  /** Seconds it took, when it was timed. */
  took: number | null;
  /** Seconds it should take. */
  estimate: number;
  /** A usage limit stopped it. */
  limit: Limit | null;
}

export interface Track {
  steps: Step[];
  /** The step that is running, waiting, failed or next; null when everything is done. */
  at: string | null;
  running: boolean;
  elapsed: number | null;
  progress: number | null;
  /** Seconds left in the running step. */
  left: number | null;
  /** Running longer than it should by a good margin. */
  slow: boolean;
  /** The next step that stops for you, and the seconds of work until then. */
  stop: { stage: string; seconds: number } | null;
  /** Every stop still ahead, the one it is at included. */
  stops: { stage: string; seconds: number }[];
  /** Seconds of work until every step is done, not counting the time it waits for you. */
  total: number;
  /** Share of all the work that is done, 0 to 1. */
  done: number;
  /** How many timed films the estimate rests on: the fewest behind any step before the next stop, and before the end. */
  basis: number;
  basisAll: number;
}

export interface TrackInput {
  names: readonly string[];
  state: Pick<VideoState, "stages">;
  live: Live | null;
  timings: Timing[];
  filmMinutes: number;
  /** How many Shorts it gets; two when left out. */
  shorts?: number;
  estimate: ReturnType<typeof estimator>;
  /** Checkpoints set to approve themselves in config.yaml. */
  auto?: ("B" | "C" | "S")[];
  now?: number;
}

export function track(i: TrackInput): Track {
  const now = i.now ?? Date.now();
  const stage = i.live?.stage && i.names.includes(i.live.stage) ? i.live.stage : null;
  const firstOpen = i.names.findIndex((n) => i.state.stages[n]?.status !== "done");
  const liveAt = stage ? i.names.indexOf(stage) : -1;
  const at = liveAt >= 0 ? liveAt : firstOpen;
  const steps: Step[] = i.names.map((name, k) => {
    const s = i.state.stages[name];
    let status: StepStatus = s?.status ?? "pending";
    if (k === liveAt) status = "running";
    // A step that runs again changes what the later ones were made from, so they run again too.
    else if (liveAt >= 0 && k > liveAt) status = "pending";
    // A run is under way: whatever stopped the last one is about to be tried again.
    else if (i.live && status !== "done") status = "pending";
    // Left over from an earlier run that got further: it isn't there now.
    else if (k > at && at >= 0 && status !== "done") status = "pending";
    if (status === "pending" && k === at) status = "next";
    if (status === "failed" && s?.limit) status = "paused"; // a usage limit, not a fault
    const kept = status === "done" || status === "waiting" || status === "paused" || status === "failed" || status === "blocked";
    return {
      name,
      status,
      message: kept ? (s?.message ?? null) : null,
      limit: kept ? (s?.limit ?? null) : null,
      finishedAt: kept ? (s?.finishedAt ?? null) : null,
      took: status === "done" ? (i.timings.filter((t) => t.stage === name).at(-1)?.seconds ?? null) : null,
      estimate: i.estimate(name, i.filmMinutes, i.shorts).seconds,
    };
  });

  // While it waits for its turn, the step's clock stands still.
  const clock = i.live?.waiting ? Date.parse(i.live.waiting.since) : now;
  const elapsed = stage && i.live?.stageSince ? Math.max(0, (clock - Date.parse(i.live.stageSince)) / 1000) : null;
  const progress = stage ? (i.live?.progress ?? null) : null;
  const left = liveAt >= 0 ? remaining(steps[liveAt]!.estimate, elapsed ?? 0, progress) : null;
  let total = 0;
  const stops: Track["stops"] = [];
  let basis = Infinity;
  let basisAll = Infinity;
  for (let k = at; k >= 0 && k < steps.length; k++) {
    const s = steps[k]!;
    if (s.status === "done") continue;
    const letter = CHECKPOINTS[s.name];
    if (letter) {
      if (!i.auto?.includes(letter)) stops.push({ stage: s.name, seconds: total });
      continue;
    }
    total += k === liveAt ? left! : s.estimate;
    if (s.estimate > 0) {
      const from = i.estimate(s.name, i.filmMinutes, i.shorts).from;
      basisAll = Math.min(basisAll, from);
      // Waiting at a stop, the work that counts is what follows it.
      if (stops.filter((x) => x.seconds > 0).length === 0) basis = Math.min(basis, from);
    }
  }
  const all = steps.reduce((n, s) => n + s.estimate, 0);
  return {
    steps,
    at: at >= 0 ? i.names[at]! : null,
    running: Boolean(i.live),
    elapsed,
    progress,
    left,
    slow: elapsed !== null && steps[liveAt]!.estimate > 0 && elapsed > Math.max(steps[liveAt]!.estimate * 1.5, steps[liveAt]!.estimate + 60),
    stop: stops[0] ?? null,
    stops,
    total,
    done: all > 0 ? Math.max(0, Math.min(1, 1 - total / all)) : 1,
    basis: Number.isFinite(basis) ? basis : 0,
    basisAll: Number.isFinite(basisAll) ? basisAll : 0,
  };
}

// ---------- what happens next ----------

export interface Next {
  /** you: it waits for you. work: the pipeline is busy. ready: your call, nothing is blocked. wait: a date. paused: a usage limit, and it carries on by itself. done: nothing left. */
  who: "paused" | "you" | "work" | "ready" | "wait" | "done";
  title: string;
  detail: string;
}

export const LABELS: Record<string, { name: string; doing: string }> = {
  research: { name: "Research", doing: "Finding and checking sources" },
  outline: { name: "Outline", doing: "Planning the story" },
  script: { name: "Script", doing: "Writing the script" },
  editor: { name: "Editor pass", doing: "Rewriting in the channel's voice" },
  factcheck: { name: "Fact check", doing: "Checking every fact against its source" },
  review: { name: "Your script review", doing: "Preparing the review page" },
  export: { name: "Export", doing: "Writing the teleprompter and sources" },
  visualplan: { name: "Visual plan", doing: "Choosing what is on screen" },
  assets: { name: "Images", doing: "Finding pictures and film" },
  voice: { name: "Voice", doing: "Recording the narration" },
  earth: { name: "Google Earth", doing: "Making the zooms" },
  scenes3d: { name: "3D scenes", doing: "Drawing 3D scenes in Blender" },
  storyboard: { name: "Storyboard check", doing: "Looking over every shot" },
  sound: { name: "Music and sound", doing: "Composing and mixing" },
  render: { name: "Render", doing: "Rendering the film" },
  qa: { name: "Quality check", doing: "Checking the finished film" },
  final: { name: "Your final check", doing: "Preparing the final check" },
  package: { name: "Package", doing: "Making titles, thumbnails and the description" },
  owned: { name: "Newsletter and posts", doing: "Writing the newsletter and posts" },
  shorts: { name: "Shorts", doing: "Making the Shorts" },
  upload: { name: "Upload", doing: "Uploading to YouTube" },
  docs: { name: "Docs", doing: "Reading the official docs" },
  spec: { name: "Spec", doing: "Writing the tutorial spec" },
  specreview: { name: "Your spec review", doing: "Preparing the spec review" },
  explore: { name: "Explore the tool", doing: "Trying the task in the real tool" },
  codify: { name: "Write the steps", doing: "Writing down the exact steps" },
  record: { name: "Screen recording", doing: "Recording the screen" },
  verify: { name: "Verify", doing: "Checking the recording" },
};
export const label = (stage: string) => LABELS[stage]?.name ?? stage;

export interface Upload {
  publishAt?: string | null;
  problem?: string | null;
  /** YouTube no longer has it. */
  gone?: boolean;
  /** YouTube says so. */
  public?: boolean;
}

export function nextStep(v: { sample: boolean; track: Track; live: boolean; published: Upload | null; shorts: { n: number; published: Upload | null }[]; hasAnalytics: boolean; now?: number;
  /** Shorts with no film. */
  alone?: boolean;
  /** The film was to get Shorts and has none yet. */
  missing?: number;
}): Next {
  const now = v.now ?? Date.now();
  const { track: t } = v;
  if (v.live) {
    const stop = t.stop ? `Then it needs you: ${label(t.stop.stage).replace(/^Your /, "")}.` : "Then it's finished.";
    const working = t.steps.find((s) => s.status === "running");
    return { who: "work", title: working ? (LABELS[working.name]?.doing ?? label(working.name)) : "Checking what is already done", detail: stop };
  }
  if (v.sample) return { who: "done", title: "Test copy", detail: "Only for watching." };
  const at = t.steps.find((s) => s.name === t.at);
  if (at) {
    const m = at.message ?? "";
    if (at.status === "waiting") {
      const ask: Record<string, [string, string]> = {
        review: ["Review the script", "Read it beside its sources, then approve it or ask for changes."],
        specreview: ["Check the spec", "The next step works in your account, so read it first."],
        final: v.alone ? ["Watch the Shorts", "Then approve them, or have them made again."] : ["Watch the video", "Then approve it, or send it back with a note."],
        voice: ["Add the narration", "It waits for your recording."],
        upload: ["Sign in to YouTube", "Then it uploads and schedules by itself."],
        earth: ["Make the Google Earth shots", "Sign in to Earth Studio once, or use free pictures."],
      };
      const [title, detail] = ask[at.name] ?? [`Look at ${label(at.name)}`, m];
      return { who: "you", title, detail };
    }
    if (at.limit) {
      const on = continuesAt(at.limit);
      if (on !== null) return { who: "paused", title: `Paused until ${at.limit.by}'s limit resets`, detail: `It continues by itself at ${new Date(on).toISOString()}. Nothing is lost.` };
      return { who: "you", title: `Continue once ${at.limit.by}'s limit resets`, detail: at.limit.resetsAt ? `It resets at ${at.limit.resetsAt}. Nothing is lost.` : `${at.limit.said}. Nothing is lost.` };
    }
    if (/Budget reached/.test(m)) return { who: "you", title: "Raise the spending limit", detail: `It stopped at ${label(at.name)}. Nothing is lost.` };
    if (at.status === "failed") return { who: "you", title: `Fix the problem at ${label(at.name)}`, detail: m.split("\n")[0]!.slice(0, 200) };
    if (at.status === "blocked") return { who: "you", title: `Unblock ${label(at.name)}`, detail: m.split("\n")[0]!.slice(0, 200) };
    return { who: "you", title: "Continue", detail: `Paused before ${label(at.name)}. Finished steps aren't repeated.` };
  }
  const goneNote = "It's still here, and it won't be uploaded again by itself.";
  if (v.published?.gone) return { who: "done", title: "Deleted from YouTube", detail: goneNote };
  const bad = v.shorts.find((s) => s.published?.problem && !s.published.gone);
  const trouble = v.published?.problem ? `The film: ${v.published.problem}` : bad ? `Short ${bad.n}: ${bad.published!.problem}` : null;
  if (trouble) return { who: "you", title: "Look at it on YouTube", detail: trouble };
  if (v.alone && v.shorts.length && v.shorts.every((s) => s.published?.gone)) return { who: "done", title: "Deleted from YouTube", detail: goneNote };
  if (!v.published && !v.alone) return { who: "ready", title: "Publish it", detail: "Approved and packaged. Pick a date and upload." };
  const unsent = v.shorts.filter((s) => !s.published);
  if (unsent.length) return { who: "ready", title: unsent.length > 1 ? "Upload the Shorts" : v.shorts.length > 1 ? `Upload Short ${unsent[0]!.n}` : "Upload the Short", detail: v.alone ? "Approved. Pick a date and upload." : unsent.length > 1 ? "They link to the long video." : "It links to the long video." };
  if (v.missing) {
    const again = v.shorts.length > 0;
    return { who: "ready", title: `Make ${again && v.missing === 1 ? "a new" : again ? "new" : "its"} ${v.missing > 1 ? "Shorts" : "Short"}`, detail: `${again ? "The old ones were deleted on YouTube." : "The film has none yet."} The film stays as it is.` };
  }
  const ahead = (p: Upload | null) => Boolean(p?.publishAt && !p.gone && !p.public && Date.parse(p.publishAt) > now);
  if (v.alone ? v.shorts.some((s) => ahead(s.published)) : ahead(v.published)) return { who: "wait", title: "Scheduled", detail: v.alone ? "Nothing to do until then." : "Do the Studio checklist before it goes public." };
  if (!v.hasAnalytics && !v.alone) return { who: "ready", title: "Pull analytics", detail: "See where viewers left." };
  return { who: "done", title: "Published", detail: "Nothing left to do." };
}

/** Shorts have no film: about a minute each, in the longer cut. */
export const SHORT_MINUTES = 1.2;

/** How long the film is, or will be, in minutes: the recorded voice, else the script's words, else the usual length. */
export function filmMinutes(voiceMs: number | null, words: number | null, script: { minWords: number; maxWords: number }, wordsPerMinute: number): number {
  if (voiceMs) return voiceMs / 60_000;
  return (words ?? (script.minWords + script.maxWords) / 2) / wordsPerMinute;
}
