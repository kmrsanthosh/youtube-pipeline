// Stage 9a: storyboard. One quick still of every shot, looked at before the long render, the way an
// editor flips through boards before committing. What can be repaired safely is repaired (a colliding
// note, a heading that doesn't fit, a wrong picture); the rest is reported at checkpoint C.
import fs from "node:fs";
import path from "node:path";
import { untracedNumbers } from "../checks/numbers";
import { mmss, reviewPicture, type PictureProblem } from "../checks/picture";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import { TimingsSchema } from "../schemas";
import { buildRenderProps, directionHash, openComposition, renderCodeHash, type ShotFix } from "./render";

/** Turns reported problems into repairs. A shortened heading may not bring in a number of its own. */
export function planFixes(problems: PictureProblem[], headings: Map<string, string | null>, maxDrops: number): Record<string, ShotFix> {
  const fixes: Record<string, ShotFix> = {};
  let drops = 0;
  for (const p of problems) {
    const f = (fixes[p.shot] ??= {});
    if (p.fix === "drop_note") f.dropNote = true;
    else if (p.fix === "drop_caption") f.dropCaption = true;
    else if (p.fix === "drop_heading") f.dropHeading = true;
    else if (p.fix === "shorten_heading") {
      const old = headings.get(p.shot) ?? "";
      const h = p.heading?.trim();
      if (h && h.length < old.length && untracedNumbers(h, [{ text: old, quote: old, value: null }]).length === 0) f.heading = h;
      else f.dropHeading = true;
    } else if (p.fix === "drop_shot" && p.severity === "block" && drops < maxDrops) {
      f.drop = true;
      drops++;
    }
  }
  for (const [id, f] of Object.entries(fixes)) if (!Object.keys(f).length) delete fixes[id];
  return fixes;
}

export const storyboardStage: Stage = {
  name: "storyboard",
  inputs: () => ["shots.json", "voice/timings.json", "dossier.json", "outline.json", "earth/index.json", "scenes3d/index.json"],
  outputs: ["storyboard/fixes.json"],
  prompts: ["qa-vision"],
  configKeys: ["qa"],
  extraHash: () => renderCodeHash() + directionHash(),
  run: async (ctx: StageContext) => {
    const { store, config } = ctx;
    store.writeJson("storyboard/fixes.json", {});
    if (!config.qa.storyboard || !config.qa.visionCheck) return { status: "done", message: "off (qa.storyboard in config.yaml)" };
    const { props, publicFiles } = buildRenderProps(ctx);
    const words = store.read("voice/timings.json", TimingsSchema).words;
    const comp = await openComposition(ctx, props, publicFiles);
    try {
      const still = (s: { startFrame: number }, atMs: number, file: string) => comp.still(Math.round((atMs / 1000) * props.fps), file);
      // Chapter cards are one fixed design; there is nothing in them to go wrong.
      const shots = props.shots.filter((s) => s.data.type !== "chapter");
      const pic = await reviewPicture(ctx, still, shots as unknown as Parameters<typeof reviewPicture>[2], props.fps, words, "storyboard");
      const fixes = planFixes(pic.problems, new Map(shots.map((s) => [s.id, s.heading])), Math.floor(shots.length / 8));
      // The shot before a dropped one has to run on, which a clip cut to length can't do.
      props.shots.forEach((s, i) => {
        const before = props.shots[i - 1]?.data.type;
        if (fixes[s.id]?.drop && (!before || ["scene3d", "footage", "chapter"].includes(before))) delete fixes[s.id];
      });
      store.writeJson("storyboard/fixes.json", fixes);
      const open = pic.problems.filter((p) => p.severity === "block" && !fixes[p.shot]);
      for (const p of open) log.warn(`storyboard ${mmss(p.atMs)} ${p.shot}: ${p.problem}`);
      const n = Object.keys(fixes).length;
      return { status: "done", message: `${pic.looked} shots looked at, ${n} repaired${open.length ? `, ${open.length} for you to decide` : ""}${pic.missed.length ? `, ${pic.missed.length} not looked at` : ""}; stills in ${path.join("storyboard", "frames")}` };
    } catch (e) {
      if (stopsTheRun(e)) throw e; // carries on from the boards already looked at
      // A second pair of eyes is worth having, but its absence must not stop the film.
      log.warn(`storyboard: couldn't run: ${(e as Error).message.slice(0, 300)}`);
      return { status: "done", message: "skipped after an error; the finished film is still checked in QA" };
    } finally {
      fs.rmSync(comp.publicDir, { recursive: true, force: true });
    }
  },
};
