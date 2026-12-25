// Stage 9a: Blender scenes (tier-2 3D). For up to `blender.maxShots` 3D shots, writes a settings
// file, renders the template headless, and encodes the frames. Renders are cached by a fingerprint
// of the settings and the template script, so a fix elsewhere never re-renders them. A failed or
// slow render falls back to the Remotion 3D version of the same shot; it never holds up the video.
import fs from "node:fs";
import path from "node:path";
import { findBlender, runBlender, TEMPLATE_SCRIPT, type BlenderSettings } from "../adapters/blender";
import { wrongCard } from "../core/gpu";
import { log } from "../core/log";
import { progress } from "../core/progress";
import { ffmpeg } from "../core/media";
import type { Stage } from "../core/runner";
import { parseUnit } from "../checks/units";
import { sha256 } from "../core/store";
import type { LedgerEntry } from "../schemas";
import { cuesOf, lead } from "../../render/timing";
import { buildRenderProps, directionHash } from "./render";

export const scenes3dStage: Stage = {
  name: "scenes3d",
  inputs: () => ["shots.json", "voice/timings.json", "dossier.json", "outline.json"],
  outputs: ["scenes3d/index.json"],
  prompts: [],
  configKeys: ["blender", "render"],
  extraHash: () => sha256(fs.readFileSync(TEMPLATE_SCRIPT)) + directionHash(),
  run: async (ctx) => {
    const { store, config } = ctx;
    const index: Record<string, string> = {};
    const entries: LedgerEntry[] = [];
    const finish = (message: string) => {
      store.writeJson("scenes3d/index.json", index);
      store.writeJson("scenes3d/ledger.json", { entries });
      return { status: "done" as const, message };
    };
    if (!config.blender.enabled) return finish("Blender off (blender.enabled in config.yaml); 3D shots use Remotion");
    const bin = findBlender(config.blender.command);
    if (!bin) return finish("Blender not found; 3D shots use Remotion (set blender.command in config.yaml)");

    // The same direction the render uses: when each bar is named, and how the shot arrives and leaves.
    const { shots } = buildRenderProps(ctx, { planned: true }).props;
    const wanted = shots
      .map((s, i) => ({ s, next: shots[i + 1]?.enter }))
      .filter((x) => x.s.data.type === "scene3d")
      .slice(0, config.blender.maxShots);
    if (!wanted.length) return finish("no 3D shots in this video");

    const script = fs.readFileSync(TEMPLATE_SCRIPT);
    // Absolute: Blender runs from its own folder, so a relative path would land somewhere else.
    const cacheRoot = path.resolve(ctx.dataRoot, "data", "blender-cache");
    let rendered = 0;
    let cached = 0;
    for (const [i, { s: shot, next }] of wanted.entries()) {
      progress(i / wanted.length);
      const data = shot.data;
      if (data.type !== "scene3d") continue;
      const pre = lead(shot.enter);
      const frames = pre + shot.durationInFrames + (next ? next.frames - lead(next) : 0) + 6;
      // "growth in revenue" is a percentage, not a pile of money.
      const money = !["percent", "points"].includes(parseUnit(data.unit).kind) && /usd|\$|dollar|revenue|income|fee/i.test(data.unit);
      const base: Omit<BlenderSettings, "out_dir"> = {
        template: money ? "paper_stacks" : "desk_bars",
        bars: data.bars.map((b) => ({ label: b.label, value: b.value, highlight: b.highlight })),
        starts: cuesOf(shot).map((c) => c + pre),
        fps: config.render.fps,
        frames,
        // Rendered at the final output size, so 3D shots stay as sharp as the rest at 4K.
        width: Math.round(config.render.width * config.render.scale),
        height: Math.round(config.render.height * config.render.scale),
        samples: config.blender.samples,
        seed: parseInt(sha256(store.id + shot.id).slice(0, 6), 16),
      };
      const key = sha256(JSON.stringify(base) + sha256(script)).slice(0, 20);
      const cacheDir = path.join(cacheRoot, key);
      const clip = path.join(cacheDir, "clip.mp4");
      if (fs.existsSync(clip)) {
        cached++;
      } else {
        log.info(`scenes3d: ${shot.id} (${base.template}, ${frames} frames) in Blender…`);
        const frameDir = path.join(cacheDir, "frames");
        fs.rmSync(frameDir, { recursive: true, force: true });
        fs.mkdirSync(frameDir, { recursive: true });
        const settingsFile = path.join(cacheDir, "settings.json");
        fs.writeFileSync(settingsFile, JSON.stringify({ ...base, out_dir: frameDir }, null, 2));
        const r = await runBlender(bin, settingsFile, frameDir, config.blender.timeoutMinutes * 60_000, config.gpu.require);
        // Not a reason for the flatter Remotion version: the card has to be put right.
        if (r.wrongCard) throw new Error(wrongCard("Blender", r.gpu ?? "unknown", config.gpu.require));
        if (!r.ok) {
          log.warn(`scenes3d: ${shot.id} failed (${r.error}); it falls back to the Remotion 3D version`);
          continue;
        }
        await ffmpeg(["-framerate", String(base.fps), "-i", path.join(frameDir, "f_%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", clip]);
        fs.copyFileSync(path.join(frameDir, "track.json"), path.join(cacheDir, "track.json"));
        fs.rmSync(frameDir, { recursive: true, force: true });
        rendered++;
        log.info(`scenes3d: ${shot.id} rendered in ${r.seconds}s on ${r.gpu}`);
      }
      const rel = `scenes3d/${shot.id}.mp4`;
      fs.mkdirSync(store.path("scenes3d"), { recursive: true });
      fs.copyFileSync(clip, store.path(rel));
      const track = path.join(cacheDir, "track.json");
      if (fs.existsSync(track)) fs.copyFileSync(track, store.path(`scenes3d/${shot.id}.track.json`));
      index[shot.id] = rel;
      entries.push({
        id: `blender-${shot.id}`,
        kind: "own_work",
        file: rel,
        source: `Rendered in Blender from the dossier (template ${base.template})`,
        sourceUrl: null,
        author: null,
        license: "Own work",
        licenseUrl: null,
        attribution: null,
        allowsTvAndLicensing: true,
        aiGenerated: false,
        retrieved: new Date().toISOString().slice(0, 10),
        sha256: sha256(fs.readFileSync(clip)),
      });
    }
    return finish(`${Object.keys(index).length} of ${wanted.length} 3D shot(s) from Blender (${rendered} rendered, ${cached} from cache)`);
  },
};
