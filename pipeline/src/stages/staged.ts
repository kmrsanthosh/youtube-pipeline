// Scenes built in Blender from a description: the models are looked for online and chosen by looking at
// them, quick test pictures are judged and the description improved, and only then are the frames made.
// Used by the 3D stage for shots of the film and by the packager for thumbnails.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { makeStudio, studioHash, type ModelRow, type SceneReport, type Studio, type UsedAsset } from "../adapters/scene-studio";
import type { findBlender } from "../adapters/blender";
import { SceneJudgeLlm, sceneScore, stagedProblem, stageSpec, thingKey, type Cast, type Finding, type SceneJudge, type SceneOpts } from "../checks/staged";
import { wrongCard } from "../core/gpu";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import type { ContentPart } from "../ports/llm";
import type { LedgerEntry, Staged } from "../schemas";

const CASTING = "scenes3d/casting.json";
/** Models pictured for each thing, and things shown in one question. */
const EACH = 6;
const PER_CALL = 4;
/** Searches for one thing: the planner's wordings, then better ones. */
const SEARCHES = 2;
const LOOK_MINUTES = 12;
const TEST_MINUTES = 15;

export const CastingLlm = z.object({
  things: z.array(
    z.object({
      id: z.string(),
      choice: z.number().int().nullable().describe("The number of the model to use, or null when none of them would do"),
      front: z.number().int().describe("Which of its four pictures, 1 to 4 from the left, shows its front: the side with the face, the keys, the dial, the windscreen, the entrance"),
      metres: z.number().describe("The real size of this thing in metres: its longest side seen from above, or its height if it is taller than wide"),
      why: z.string().describe("In a few words"),
      find: z.array(z.string()).nullable().describe("When choice is null: two or three other wordings to search for, or null when there is no point"),
    }),
  ),
});

export interface SceneItem {
  id: string;
  staged: Staged;
  /** What is heard over it, or the idea of a thumbnail. */
  about: string;
  opts: SceneOpts;
}
export interface TestedScene {
  item: SceneItem;
  staged: Staged;
  spec: Record<string, unknown>;
  score: number | null;
  judge: SceneJudge | null;
  findings: Finding[];
}

type Thing = Staged["things"][number];
type Bin = NonNullable<ReturnType<typeof findBlender>>;

export function sceneMaker(ctx: StageContext, bin: Bin, studio: Studio = makeStudio(bin)) {
  const { store, config } = ctx;
  const root = path.resolve(ctx.dataRoot, "data", "blender-cache");
  const gpu = config.gpu.require;
  const checked = async (...a: Parameters<Studio>) => {
    const r = await studio(...a);
    // Not a reason to go without: the card has to be put right.
    if (r.wrongCard) throw new Error(wrongCard("Blender", r.gpu ?? "unknown", gpu));
    return r;
  };
  const jpeg = async (file: string, width: number): Promise<ContentPart> => {
    const out = `${file}.jpg`;
    await ffmpeg(["-i", file, "-vf", `scale=${width}:-2`, "-frames:v", "1", "-q:v", "3", out]);
    return { type: "image", mediaType: "image/jpeg", base64: fs.readFileSync(out).toString("base64") };
  };

  /** A model for every thing the scenes need, chosen from pictures. What is chosen is kept for the whole film. */
  const cast = async (scenes: Staged[], not: Map<string, string[]> = new Map()): Promise<Map<string, Cast>> => {
    const known = new Map(Object.entries(store.has(CASTING) ? store.readJson<Record<string, Cast>>(CASTING) : {}));
    for (const k of not.keys()) known.delete(k);
    let open = new Map<string, Thing>();
    for (const t of scenes.flatMap((s) => s.things)) if (!known.has(thingKey(t))) open.set(thingKey(t), t);
    for (let round = 1; round <= SEARCHES && open.size; round++) {
      const keys = [...open.keys()];
      const dir = store.path(`scenes3d/casting/${sha256(JSON.stringify([keys, [...open.values()].map((t) => t.find)])).slice(0, 10)}`);
      log.info(`scenes3d: looking for ${[...open.values()].map((t) => t.id).join(", ")}`);
      const seen = await checked("look_models.py", { each: EACH, things: keys.map((k) => ({ id: k, find: open.get(k)!.find, not: not.get(k) ?? [] })) }, dir, { timeoutMs: LOOK_MINUTES * 60_000 });
      if (!seen.ok) throw new Error(`the models could not be looked at: ${seen.error}`);
      if (seen.searchFailed) log.warn(`scenes3d: the model library did not answer for everything: ${seen.searchFailed}`);
      const next = new Map<string, Thing>();
      for (let i = 0; i < keys.length; i += PER_CALL) {
        const asked = keys.slice(i, i + PER_CALL);
        const options = new Map(asked.map((k) => [k, Object.entries(seen.models ?? {}).filter(([, m]) => m.ok && m.thing === k && m.row && m.size)]));
        const input: ContentPart[] = [];
        for (const [n, k] of asked.entries()) {
          const t = open.get(k)!;
          input.push({ type: "text", text: `Thing ${n + 1}: "${t.id}". It must be: ${t.looks} About ${t.metres} m.\n${options.get(k)!.length ? "The models found:" : "Nothing was found for it."}` });
          for (const [j, [file, m]] of options.get(k)!.entries()) input.push({ type: "text", text: `Thing ${n + 1}, model ${j + 1}: "${m.row!.name}", ${m.size!.map((v) => v.toPrecision(3)).join(" by ")} (its own units: width, depth, height)` }, await jpeg(path.join(dir, `${file}.png`), 1000));
        }
        const out = await ctx.llm.json({ role: "visual_planner", label: `scenes3d.casting ${round}.${i / PER_CALL + 1}`, system: loadPrompt(ctx.root, "scene-casting").text, input: [...input, { type: "text", text: `Choose for: ${asked.map((k, n) => `${n + 1}. ${open.get(k)!.id}`).join("; ")}. Answer in this order, one entry for each.` }], output: { name: "scene_casting", schema: CastingLlm } });
        for (const [n, k] of asked.entries()) {
          const a = out.things[n];
          const pick = a?.choice ? options.get(k)![a.choice - 1]?.[1] : undefined;
          if (a && pick) {
            const [w, d, h] = pick.size!;
            const { uid, name, author, license, path: file, faces } = pick.row as ModelRow;
            // A wild size would ruin the whole scene; the planner's own is kept then.
            const metres = a.metres > 0 && a.metres / open.get(k)!.metres < 5 && open.get(k)!.metres / a.metres < 5 ? a.metres : open.get(k)!.metres;
            known.set(k, { model: { uid, name, author, license, path: file, faces }, front: ((Math.max(1, Math.min(4, a.front)) - 1) * 90) % 360, metres, tall: h > Math.max(w, d) });
          } else if (a?.find?.length) next.set(k, { ...open.get(k)!, find: a.find });
          else log.warn(`scenes3d: no model of "${open.get(k)!.id}" would do${a?.why ? `: ${a.why}` : ""}`);
        }
        store.writeJson(CASTING, Object.fromEntries(known));
      }
      open = next;
    }
    for (const t of open.values()) log.warn(`scenes3d: no usable model of "${t.id}" was found`);
    return known;
  };

  const spec = (staged: Staged, known: Map<string, Cast>, o: SceneOpts) => stageSpec(staged, known, o);

  /** Three quick pictures of the scene, judged; the description is improved while that helps. */
  const test = async (item: SceneItem, known: Map<string, Cast>): Promise<TestedScene | null> => {
    let staged = item.staged;
    let best: TestedScene | null = null;
    const last = item.opts.frames;
    const stills = last > 1 ? [Math.max(1, Math.round(last * 0.08)), Math.round(last * 0.5), Math.round(last * 0.94)] : [1];
    for (let round = 0; round <= config.blender.reviewRounds; round++) {
      const s = spec(staged, known, item.opts);
      if (!s) {
        log.warn(`scenes3d: ${item.id}: there is no model of what the shot is about`);
        break;
      }
      const dir = store.path(`scenes3d/tests/${item.id}-${round + 1}`);
      const made = await checked("make_scene.py", { ...s, profile: "preview", stills, gpu }, dir, { timeoutMs: TEST_MINUTES * 60_000 });
      if (!made.ok) {
        log.warn(`scenes3d: ${item.id}: the test pictures failed: ${made.error}`);
        break;
      }
      const findings = made.findings ?? [];
      let judge: SceneJudge | null = null;
      try {
        judge = await ctx.llm.json({
          role: "visual_planner",
          label: `scenes3d.judge ${item.id} ${round + 1}`,
          system: loadPrompt(ctx.root, "scene-judge").text,
          input: [
            { type: "text", text: `${last > 1 ? `One held moment that the camera moves through in ${(last / item.opts.fps).toFixed(1)} seconds: near the start, the middle, near the end.` : "One picture, for a thumbnail."}` },
            ...(await Promise.all(stills.map((f) => jpeg(path.join(dir, `still_${f}.png`), 960)))),
            { type: "text", text: `Only now, what it is for:\n${item.about}\n\nThe description it was built from:\n${JSON.stringify(staged)}\n\nThe models in it: ${staged.things.map((t) => `${t.id} = ${known.get(thingKey(t))?.model.name ?? "left out, none was found"}`).join("; ") || "none"}\n\nWhat the engine measured:\n${findings.map((f) => `- ${f.what}: ${f.why}`).join("\n") || "- no faults"}` },
          ],
          output: { name: "scene_judge", schema: SceneJudgeLlm },
        });
      } catch (e) {
        if (stopsTheRun(e)) throw e;
        log.warn(`scenes3d: ${item.id}: nobody could look at it (${(e as Error).message.slice(0, 160)})`);
      }
      const blocked = judge?.problems.some((p) => p.severity === "block") ?? false;
      const score = judge ? sceneScore(judge.scores, findings).total - (blocked ? 3 : 0) : null;
      const now: TestedScene = { item, staged, spec: s, score, judge, findings };
      if (!best || (score ?? 0) > (best.score ?? 0)) best = now;
      store.writeJson(`scenes3d/tests/${item.id}-${round + 1}/review.json`, { score, parts: judge ? sceneScore(judge.scores, findings).parts : null, judge, findings, staged });
      if (!judge || (score! >= config.blender.goodScore && !blocked) || round === config.blender.reviewRounds) break;
      const wrong = judge.recast.flatMap((id) => staged.things.filter((t) => t.id === id && known.has(thingKey(t))));
      const why = judge.better ? stagedProblem(judge.better) : null;
      if (why) log.info(`scenes3d: ${item.id}: the improved description can't be built: ${why}`);
      if ((!judge.better || why) && !wrong.length) break;
      if (judge.better && !why) staged = judge.better;
      if (wrong.length) known = await cast([staged], new Map(wrong.map((t) => [thingKey(t), [known.get(thingKey(t))!.model.uid]])));
      else if (staged.things.some((t) => !known.has(thingKey(t)))) known = await cast([staged]);
    }
    if (best && best.score !== null && best.score < config.blender.leastScore) {
      log.warn(`scenes3d: ${item.id} scores ${best.score.toFixed(1)} of 10 at best, below ${config.blender.leastScore}: ${best.judge?.problems.map((p) => p.problem).join(" ").slice(0, 300)}`);
      return null;
    }
    return best;
  };

  /** All the frames, as a clip. Frames that are there already, from a run that was interrupted, are kept. */
  const film = async (t: TestedScene, onFrame?: (f: number, of: number) => void): Promise<{ clip: string; report: SceneReport; cached: boolean } | null> => {
    const job = { ...t.spec, profile: config.blender.sceneProfile, gpu };
    const dir = path.join(root, sha256(JSON.stringify(job) + studioHash()).slice(0, 20));
    const clip = path.join(dir, "clip.mp4");
    const report = () => JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8")) as SceneReport;
    if (fs.existsSync(clip) && fs.existsSync(path.join(dir, "report.json"))) return { clip, report: report(), cached: true };
    const r = await checked("make_scene.py", job, dir, { timeoutMs: config.blender.sceneTimeoutMinutes * 60_000, onFrame });
    if (!r.ok) {
      log.warn(`scenes3d: ${t.item.id} failed: ${r.error}`);
      return null;
    }
    const part = path.join(dir, "clip.part.mp4");
    await ffmpeg(["-framerate", String(t.item.opts.fps), "-i", path.join(dir, "f_%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", part]);
    fs.renameSync(part, clip);
    for (const f of fs.readdirSync(dir)) if (/^f_\d+\.png$/.test(f)) fs.rmSync(path.join(dir, f));
    return { clip, report: report(), cached: false };
  };

  /** One finished picture, for a thumbnail. */
  const picture = async (t: TestedScene, file: string): Promise<SceneReport | null> => {
    const dir = path.join(root, sha256(JSON.stringify([t.spec, "still"]) + studioHash()).slice(0, 20));
    if (!fs.existsSync(path.join(dir, "still.png")) || !fs.existsSync(path.join(dir, "report.json"))) {
      const r = await checked("make_scene.py", { ...t.spec, profile: "high", still: 1, gpu }, dir, { timeoutMs: TEST_MINUTES * 60_000 });
      if (!r.ok) {
        log.warn(`scenes3d: ${t.item.id} failed: ${r.error}`);
        return null;
      }
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(path.join(dir, "still.png"), file);
    return JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8")) as SceneReport;
  };

  return { cast, test, film, picture };
}

/** Downloaded models are only borrowed: they are fetched again if a scene is ever made again. */
export function forgetModels(): void {
  const dir = path.join(os.tmpdir(), "scene-studio-models");
  fs.rmSync(dir, { recursive: true, force: true });
}

/** The licence record of what went into a scene: one entry for each model that asks for credit. */
export function modelCredits(used: UsedAsset[], today: string): LedgerEntry[] {
  return used
    .filter((u) => u.kind === "model" && !/^CC0/i.test(u.license ?? ""))
    .map((u) => ({
      id: `model3d-${u.id}`,
      kind: "model3d",
      file: null,
      source: u.source,
      sourceUrl: u.source,
      author: u.authors.join(", "),
      license: u.license ?? "unknown",
      licenseUrl: u.licenseUrl ?? null,
      attribution: `3D model "${u.title}" by ${u.authors.join(", ")} (${u.source}), ${u.license}${u.licenseUrl ? ` (${u.licenseUrl})` : ""}, changed: placed, lit and scaled`,
      allowsTvAndLicensing: true,
      aiGenerated: false,
      retrieved: today,
      sha256: null,
    }));
}

/** The small print under a scene: that it is made, and whose models stand in it. */
export function sceneLabel(staged: Staged, used: UsedAsset[]): { label: string; credit: string } {
  const names = [...new Set(used.filter((u) => u.kind === "model" && !/^CC0/i.test(u.license ?? "")).flatMap((u) => u.authors))];
  const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
  return { label: staged.people.length ? "Reconstruction" : "3D illustration", credit: names.length ? `Models: ${shown} / CC BY` : "" };
}
