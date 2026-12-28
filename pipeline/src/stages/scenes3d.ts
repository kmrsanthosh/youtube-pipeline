// Also the scenes built from a description (shot type "staged", stages/staged.ts): their models are chosen,
// the scene is tested and improved in quick pictures, and then every frame is made, one scene at a time.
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
import { sceneBudget } from "../checks/staged";
import { parseUnit } from "../checks/units";
import { sha256 } from "../core/store";
import { SCENES, ShotsFile, type MadeScene } from "../core/film";
import { studioHash, type Studio } from "../adapters/scene-studio";
import { TimingsSchema, type LedgerEntry, type Staged } from "../schemas";
import { forgetModels, modelCredits, sceneLabel, sceneMaker, type SceneItem } from "./staged";
import { cuesOf, lead } from "../../render/timing";
import { writeAnimatic } from "../core/animatic";
import { buildRenderProps, directionHash } from "./render";

export const ownClip = (id: string, file: string, source: string, clip: string, today: string): LedgerEntry => ({
  id, kind: "own_work", file, source, sourceUrl: null, author: null, license: "Own work", licenseUrl: null, attribution: null, allowsTvAndLicensing: true, aiGenerated: false, retrieved: today, sha256: sha256(fs.readFileSync(clip)),
});

/** The same people and things in the same place are the same moment: every shot of it is dressed alike, only the camera stands elsewhere. */
export const tableau = (video: string, s: Staged) => parseInt(sha256(JSON.stringify([video, s.place, s.room?.name, s.things.map((t) => t.id), s.people.map((p) => p.who)])).slice(0, 6), 16);

/** `studio`: how scenes are built; tests give one that draws nothing. */
export const makeScenes3dStage = (studio: Studio | null = null): Stage => ({
  name: "scenes3d",
  inputs: () => ["shots.json", "voice/timings.json", "dossier.json", "outline.json"],
  outputs: ["scenes3d/index.json"],
  prompts: ["scene-casting", "scene-judge", "scene-again", "people-judge"],
  configKeys: ["blender", "render"],
  extraHash: () => sha256(fs.readFileSync(TEMPLATE_SCRIPT)) + studioHash() + directionHash(),
  run: async (ctx) => {
    const { store, config } = ctx;
    const index: Record<string, string> = {};
    const scenes: Record<string, MadeScene> = {};
    const entries: LedgerEntry[] = [];
    const finish = (message: string) => {
      store.writeJson("scenes3d/index.json", index);
      store.writeJson("scenes3d/ledger.json", { entries: [...new Map(entries.map((e) => [e.id, e])).values()] });
      store.writeJson(SCENES, scenes);
      return { status: "done" as const, message };
    };
    const planned = store.read("shots.json", ShotsFile).shots;
    const edit = planned.some(s => s.direction) ? buildRenderProps(ctx, { planned: true }) : null;
    if (edit) writeAnimatic(store, planned, edit.props, edit.publicFiles);
    if (!config.blender.enabled) return finish("Blender off (blender.enabled in config.yaml); 3D shots use Remotion");
    const bin = studio ? { command: "none", detached: false } : findBlender(config.blender.command);
    if (!bin) return finish("Blender not found; 3D shots use Remotion (set blender.command in config.yaml)");

    // The same direction the render uses: when each bar is named, and how the shot arrives and leaves.
    const { shots } = (edit ?? buildRenderProps(ctx, { planned: true })).props;
    const wanted = shots
      .map((s, i) => ({ s, next: shots[i + 1]?.enter }))
      .filter((x) => x.s.data.type === "scene3d")
      .slice(0, config.blender.maxShots);
    // The plan kept to the number for the length it expected; the voice may come out a little shorter.
    const { most } = sceneBudget(config.blender.maxScenes, store.read("voice/timings.json", TimingsSchema).durationMs / 1000);
    const staged = planned.filter((s) => s.type === "staged" && s.staged).slice(0, most && most + 1);
    if (!wanted.length && !staged.length) return finish("no 3D shots in this video");
    const parts = wanted.length + staged.length;

    const script = fs.readFileSync(TEMPLATE_SCRIPT);
    // Absolute: Blender runs from its own folder, so a relative path would land somewhere else.
    const cacheRoot = path.resolve(ctx.dataRoot, "data", "blender-cache");
    let rendered = 0;
    let cached = 0;
    for (const [i, { s: shot, next }] of wanted.entries()) {
      progress(i / parts);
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
        if (r.busy) throw new Error("another 3D scene has held the graphics card for hours: look for a Blender that hangs, then run this again");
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
      entries.push(ownClip(`blender-${shot.id}`, rel, `Rendered in Blender from the dossier (template ${base.template})`, clip, new Date().toISOString().slice(0, 10)));
    }
    if (!staged.length) return finish(`${Object.keys(index).length} of ${wanted.length} 3D shot(s) from Blender (${rendered} rendered, ${cached} from cache)`);

    const words = store.read("voice/timings.json", TimingsSchema).words;
    const height = config.blender.sceneHeight;
    const sets = new Map<string, Staged>();
    const items = staged.flatMap((shot): SceneItem[] => {
      const at = shots.findIndex((x) => x.id === shot.id);
      const on = shots[at];
      if (!on) return [];
      const next = shots[at + 1]?.enter;
      const id = shot.direction?.set;
      const stage = shot.staged!;
      const original = id && sets.get(id);
      // Reuse room geometry, while leaving the subject and camera free to change.
      const same = original && original.place === stage.place && original.room?.name === stage.room?.name;
      const dressed = same && original.room ? { ...stage, room: original.room } : stage;
      if (id && !original) sets.set(id, stage);
      const [from, to] = [(on.startFrame / config.render.fps) * 1000, ((on.startFrame + on.durationInFrames) / config.render.fps) * 1000];
      return [{
        id: shot.id,
        staged: dressed,
        about: `${shot.direction?.reveal ?? ""} Heard over it: "${words.filter((w) => w.startMs >= from && w.startMs < to).map((w) => w.text).join(" ")}"`,
        opts: { frames: lead(on.enter) + on.durationInFrames + (next ? next.frames - lead(next) : 0) + 6, fps: config.render.fps, width: Math.round((height * 16) / 9), height, seed: id ? parseInt(sha256(JSON.stringify([store.id, id])).slice(0,6),16) : tableau(store.id, dressed) },
      }];
    });
    const today = new Date().toISOString().slice(0, 10);
    try {
      const maker = sceneMaker(ctx, bin, studio ?? undefined);
      let known = await maker.cast(items.map((i) => i.staged));
      await maker.people(items.map((i) => i.staged));
      for (const [n, item] of items.entries()) {
        const share = (wanted.length + n) / parts;
        progress(share);
        const tested = await maker.test(item, known);
        const made = tested && (await maker.film(tested, (f, of) => progress(share + f / of / parts)));
        if (!made) {
          log.warn(`scenes3d: ${item.id} is left out; a photograph takes its place, or the shot before runs on`);
          continue;
        }
        known = await maker.cast([]); // what a review changed holds for the scenes after it
        const rel = `scenes3d/${item.id}.mp4`;
        fs.copyFileSync(made.clip, store.path(rel));
        index[item.id] = rel;
        scenes[item.id] = { frames: item.opts.frames, ...sceneLabel(tested.staged, made.report.used), score: tested.score, place: tested.staged.place };
        entries.push({ ...ownClip(`blender-${item.id}`, rel, "Built in Blender from a description, as a reconstruction", made.clip, today) }, ...modelCredits(made.report.used, today, config.blender.look));
        log.info(`scenes3d: ${item.id} ${made.cached ? "from cache" : "made"}${tested.score === null ? "" : `, scored ${tested.score.toFixed(1)} of 10`}`);
      }
    } finally {
      forgetModels(store);
    }
    const got = Object.keys(scenes).length;
    return finish(`${got} of ${items.length} scene(s) built in Blender${wanted.length ? `; ${Object.keys(index).length - got} of ${wanted.length} 3D chart(s)` : ""}`);
  },
});

export const scenes3dStage = makeScenes3dStage();
