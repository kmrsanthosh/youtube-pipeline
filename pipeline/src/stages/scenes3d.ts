// Stage 9a: Blender scenes (tier-2 3D). For up to `blender.maxShots` 3D shots, writes a settings
// file, renders the template headless, and encodes the frames. Renders are cached by a fingerprint
// of the settings and the template script, so a fix elsewhere never re-renders them. A failed or
// slow render falls back to the Remotion 3D version of the same shot; it never holds up the video.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { findBlender, runBlender, TEMPLATE_SCRIPT, type BlenderSettings } from "../adapters/blender";
import { timeShots } from "../checks/visual";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import type { Stage } from "../core/runner";
import { sha256 } from "../core/store";
import { DossierSchema, LedgerSchema, TimingsSchema, type LedgerEntry, type Shot } from "../schemas";
import { shotData } from "./render";

const ShotsFile = z.object({ shots: z.array(z.custom<Shot>()) });

export const scenes3dStage: Stage = {
  name: "scenes3d",
  inputs: () => ["shots.json", "voice/timings.json", "dossier.json"],
  outputs: ["scenes3d/index.json"],
  prompts: [],
  configKeys: ["blender", "render"],
  extraHash: () => sha256(fs.readFileSync(TEMPLATE_SCRIPT)),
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

    const { shots } = store.read("shots.json", ShotsFile);
    const dossier = store.read("dossier.json", DossierSchema);
    const timings = store.read("voice/timings.json", TimingsSchema);
    const timed = timeShots(shots, timings.words.map((w) => w.startMs), timings.durationMs + 1500);
    const ledgerFiles = new Map(store.read("assets/ledger.json", LedgerSchema).entries.filter((e) => e.file).map((e) => [e.id, e.file!]));
    const wanted = timed.filter((t) => t.shot.type === "scene3d").slice(0, config.blender.maxShots);
    if (!wanted.length) return finish("no 3D shots in this video");

    const script = fs.readFileSync(TEMPLATE_SCRIPT);
    // Absolute: Blender runs from its own folder, so a relative path would land somewhere else.
    const cacheRoot = path.resolve(ctx.dataRoot, "data", "blender-cache");
    let rendered = 0;
    let cached = 0;
    for (const t of wanted) {
      const data = shotData(ctx, t.shot, dossier, ledgerFiles);
      if (data.type !== "scene3d") continue;
      const frames = Math.ceil(((t.endMs - t.startMs) / 1000) * config.render.fps) + 10;
      const money = /usd|\$|dollar|revenue|income|fee/i.test(data.unit);
      const base: Omit<BlenderSettings, "out_dir"> = {
        template: money ? "paper_stacks" : "desk_bars",
        bars: data.bars.map((b) => ({ label: b.label, value: b.value, highlight: b.highlight })),
        fps: config.render.fps,
        frames,
        // Rendered at the final output size, so 3D shots stay as sharp as the rest at 4K.
        width: Math.round(config.render.width * config.render.scale),
        height: Math.round(config.render.height * config.render.scale),
        samples: config.blender.samples,
        seed: parseInt(sha256(store.id + t.shot.id).slice(0, 6), 16),
      };
      const key = sha256(JSON.stringify(base) + sha256(script)).slice(0, 20);
      const cacheDir = path.join(cacheRoot, key);
      const clip = path.join(cacheDir, "clip.mp4");
      if (fs.existsSync(clip)) {
        cached++;
      } else {
        log.info(`scenes3d: ${t.shot.id} (${base.template}, ${frames} frames) in Blender…`);
        const frameDir = path.join(cacheDir, "frames");
        fs.rmSync(frameDir, { recursive: true, force: true });
        fs.mkdirSync(frameDir, { recursive: true });
        const settingsFile = path.join(cacheDir, "settings.json");
        fs.writeFileSync(settingsFile, JSON.stringify({ ...base, out_dir: frameDir }, null, 2));
        const r = await runBlender(bin, settingsFile, frameDir, config.blender.timeoutMinutes * 60_000);
        if (!r.ok) {
          log.warn(`scenes3d: ${t.shot.id} failed (${r.error}); it falls back to the Remotion 3D version`);
          continue;
        }
        await ffmpeg(["-framerate", String(base.fps), "-i", path.join(frameDir, "f_%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", clip]);
        fs.rmSync(frameDir, { recursive: true, force: true });
        rendered++;
        log.info(`scenes3d: ${t.shot.id} rendered in ${r.seconds}s`);
      }
      const rel = `scenes3d/${t.shot.id}.mp4`;
      fs.mkdirSync(store.path("scenes3d"), { recursive: true });
      fs.copyFileSync(clip, store.path(rel));
      index[t.shot.id] = rel;
      entries.push({
        id: `blender-${t.shot.id}`,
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
