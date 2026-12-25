// Stage 9a: storyboard. One quick still of every shot, looked at before the long render, the way an
// editor flips through boards before committing. What is wrong is put right here, drawn again and
// looked at again (repair.ts), so the render starts from a film with nothing left to fix.
import path from "node:path";
import { mmss } from "../checks/picture";
import { FIXES, REPAIR_LEDGER } from "../core/film";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import type { Sources } from "./assets";
import { directionHash, renderCodeHash } from "./render";
import { lookAtStills, REPAIRS, repairPictures, type RepairLog } from "./repair";

export const makeStoryboardStage = (sources: Sources): Stage => ({
  name: "storyboard",
  inputs: () => ["shots.json", "voice/timings.json", "dossier.json", "outline.json", "earth/index.json", "scenes3d/index.json"],
  outputs: [FIXES],
  prompts: ["qa-vision", "shot-repair"],
  configKeys: ["qa"],
  extraHash: () => renderCodeHash() + directionHash(),
  run: async (ctx: StageContext) => {
    const { store, config } = ctx;
    store.writeJson(FIXES, {});
    store.writeJson(REPAIR_LEDGER, { entries: [] });
    store.writeJson(REPAIRS, { qaRounds: 0, fixed: [] } satisfies RepairLog);
    if (!config.qa.storyboard || !config.qa.visionCheck) return { status: "done", message: "off (qa.storyboard in config.yaml)" };
    try {
      const look = lookAtStills(ctx);
      const pic = await look(null, "storyboard");
      const { fixed, open } = await repairPictures(ctx, sources, { found: pic.problems, where: "storyboard", dir: "storyboard", look, warnings: true });
      store.writeJson(REPAIRS, { qaRounds: 0, fixed } satisfies RepairLog);
      for (const p of open) log.warn(`storyboard ${mmss(p.atMs)} ${p.shot}: ${p.problem}`);
      return { status: "done", message: `${pic.looked} shots looked at, ${fixed.length} put right${open.length ? `, ${open.length} problem(s) left for the check of the finished film` : ""}${pic.missed.length ? `, ${pic.missed.length} not looked at` : ""}; stills in ${path.join("storyboard", "frames")}` };
    } catch (e) {
      if (stopsTheRun(e)) throw e; // carries on from the boards already looked at
      // A second pair of eyes is worth having, but its absence must not stop the film.
      log.warn(`storyboard: couldn't run: ${(e as Error).message.slice(0, 300)}`);
      return { status: "done", message: "skipped after an error; the finished film is still checked, and repaired, in QA" };
    }
  },
});
