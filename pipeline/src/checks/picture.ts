// The picture check: a vision model looks at one frame of every shot of the finished video, with
// the shot's data and the narration heard over it, and reports what a picture editor would fix:
// wrong numbers on screen, cut-off or overlapping text, broken charts, unrelated photos.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ffmpeg } from "../core/media";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";

export const FrameReviewLlm = z.object({
  frames: z.array(
    z.object({
      frame: z.number().int().describe("The frame number given in the input"),
      problems: z.array(
        z.object({
          severity: z.enum(["block", "warn"]),
          problem: z.string(),
          fix: z.enum(["none", "drop_note", "drop_heading", "shorten_heading", "drop_caption", "drop_shot"]).describe("The smallest change that would solve it, or none if it needs a person"),
          heading: z.string().nullable().describe("For shorten_heading: the shorter heading, with no new facts or numbers; otherwise null"),
        }),
      ),
    }),
  ),
});

interface PropsShot {
  id: string;
  startFrame: number;
  durationInFrames: number;
  heading?: string | null;
  note?: string | null;
  sourceTag?: string | null;
  data: { type: string } & Record<string, unknown>;
}
interface Word {
  text: string;
  startMs: number;
}

export interface PictureProblem {
  shot: string;
  atMs: number;
  type: string;
  severity: "block" | "warn";
  problem: string;
  frame: string;
  fix: "none" | "drop_note" | "drop_heading" | "shorten_heading" | "drop_caption" | "drop_shot";
  heading: string | null;
}

const PER_CALL = 4;

/** When to look: after the shot's entrance animation (count-ups, pen strokes) has settled. */
export function frameTimeMs(s: PropsShot & { cues?: number[] }, fps: number): number {
  const start = (s.startFrame / fps) * 1000;
  const dur = (s.durationInFrames / fps) * 1000;
  // Everything on screen has arrived a second and a half after the last cue.
  const settled = s.cues?.length ? (Math.max(...s.cues) / fps) * 1000 + 1500 : 1800;
  return Math.round(start + Math.min(Math.max(settled, dur * 0.6), Math.max(0, dur - 450)));
}

export const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

/** `still` writes one shot's frame to a file: from the finished video, or straight from the composition. */
export async function reviewPicture(
  ctx: StageContext,
  source: string | ((s: PropsShot, atMs: number, file: string) => Promise<void>),
  shots: PropsShot[],
  fps: number,
  words: Word[],
  where = "qa",
): Promise<{ problems: PictureProblem[]; looked: number }> {
  const dir = ctx.store.path(`${where}/frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const items: { s: PropsShot; atMs: number; file: string; narration: string }[] = [];
  for (const [i, s] of shots.entries()) {
    const atMs = frameTimeMs(s, fps);
    const file = path.join(dir, `${String(i + 1).padStart(3, "0")}-${s.id}.png`);
    // 1600 px wide: plenty for reading on-screen text, without sending 4K frames.
    if (typeof source === "string") await ffmpeg(["-ss", (atMs / 1000).toFixed(3), "-i", source, "-frames:v", "1", "-vf", "scale=1600:-2", file]);
    else await source(s, atMs, file);
    const from = (s.startFrame / fps) * 1000;
    const to = from + (s.durationInFrames / fps) * 1000;
    const narration = words.filter((w) => w.startMs >= from && w.startMs < to).map((w) => w.text).join(" ");
    items.push({ s, atMs, file, narration });
  }

  const prompt = loadPrompt(ctx.root, "qa-vision");
  const problems: PictureProblem[] = [];
  for (let k = 0; k < items.length; k += PER_CALL) {
    const batch = items.slice(k, k + PER_CALL);
    const input = batch.flatMap((it, j) => [
      { type: "text" as const, text: describe(k + j + 1, it) },
      { type: "image" as const, mediaType: "image/png" as const, base64: fs.readFileSync(it.file).toString("base64") },
    ]);
    const out = await ctx.llm.json({
      role: "qa_vision",
      label: `${where}.picture ${k + 1}-${k + batch.length}`,
      system: prompt.text,
      input: [...input, { type: "text", text: `Review frames ${k + 1} to ${k + batch.length}. Return one entry per frame.` }],
      output: { name: "frame_review", schema: FrameReviewLlm },
    });
    for (const f of out.frames) {
      const it = items[f.frame - 1];
      if (!it || !batch.includes(it)) continue;
      for (const p of f.problems) problems.push({ shot: it.s.id, atMs: it.atMs, type: it.s.data.type, severity: p.severity, problem: p.problem, fix: p.fix ?? "none", heading: p.heading ?? null, frame: path.relative(ctx.store.dir, it.file).replace(/\\/g, "/") });
    }
  }
  ctx.store.writeJson(`${where}/picture.json`, { looked: items.length, problems });
  return { problems, looked: items.length };
}

function describe(n: number, it: { s: PropsShot; atMs: number; narration: string }): string {
  const { s } = it;
  const data = JSON.stringify(s.data);
  return [
    `Frame ${n} at ${mmss(it.atMs)}: a ${s.data.type} shot.`,
    s.heading ? `Heading: "${s.heading}".` : "",
    s.note ? `Handwritten margin note: "${s.note}".` : "",
    s.sourceTag ? `Source tag: "${s.sourceTag}".` : "",
    `Shot data: ${data.length > 1500 ? `${data.slice(0, 1500)}…` : data}`,
    `Narration while it's on screen: "${it.narration || "(none)"}"`,
  ]
    .filter(Boolean)
    .join("\n");
}
