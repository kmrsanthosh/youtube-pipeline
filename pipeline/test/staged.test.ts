// Scenes built in Blender from a description, without Blender: the engine and the model are played by fakes.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeFetcher, FakeLlm, FakeTts } from "../src/adapters/fake";
import type { Studio } from "../src/adapters/scene-studio";
import { SCENE_WEIGHTS, sceneScore, stagedProblem, stageSpec, thingKey, type Cast } from "../src/checks/staged";
import { loadBible, loadConfig } from "../src/core/config";
import { filmShots, looksReal, madeScenes, SCENES } from "../src/core/film";
import type { StageContext } from "../src/core/runner";
import { VideoStore } from "../src/core/store";
import { buildContext, runVideo } from "../src/pipeline";
import { LedgerSchema, type Shot, type Staged } from "../src/schemas";
import { buildRenderProps } from "../src/stages/render";
import { approveScript } from "../src/stages/review";
import { makeScenes3dStage } from "../src/stages/scenes3d";
import { buildThumbScenes } from "../src/stages/thumbnails";
import { buildPlan } from "../src/stages/visualplan";

const thing = (id: string, over: Partial<Staged["things"][number]> = {}): Staged["things"][number] => ({ id, find: [id], looks: `an ordinary ${id}`, metres: 12, on: null, beside: null, side: "right", turn: 0, count: 1, arrange: "row", does: "nothing", ...over });
const scene = (over: Partial<Staged> = {}): Staged => ({ place: "open", mood: "day", ground: "asphalt", things: [thing("truck")], people: [], camera: { on: "truck", shot: "full", move: "push", light: "steady", angle: 35, eye: "eye", to: null }, ...over });
const model = (name: string): Cast => ({ model: { uid: name.padEnd(32, "0"), name, author: "Ann", license: "by", path: `glbs/000-000/${name}.glb` }, front: 90, metres: 12, tall: false });
const person = (over: Partial<Staged["people"][number]>): Staged["people"][number] => ({ cast: "clerk", pose: "stand", face: "calm", beside: null, faces: null, ...over });
const OPTS = { frames: 90, fps: 30, width: 1920, height: 1080, seed: 1 };

describe("what the planner may ask for", () => {
  const camera = (over: Partial<Staged["camera"]>) => ({ ...scene().camera, ...over });
  it.each<[string, Staged, string | null]>([
    ["a plain scene", scene(), null],
    ["nothing at all", scene({ things: [] }), "at least one"],
    ["the same id twice", scene({ things: [thing("truck"), thing("truck")] }), "id of its own"],
    ["an absurd size", scene({ things: [thing("truck", { metres: 9000 })] }), "real size"],
    ["too many copies", scene({ things: [thing("truck", { count: 500 })] }), "count must be"],
    ["a desk in the open", scene({ things: [thing("truck", { on: "desk" })] }), "neither an earlier thing"],
    ["a till on the counter of a shop", scene({ place: "shop", things: [thing("truck", { on: "counter" })] }), null],
    ["a train on rails", scene({ things: [thing("truck", { on: "rails" })] }), null],
    ["standing on something that comes later", scene({ things: [thing("truck", { on: "box" }), thing("box")] }), "neither an earlier thing"],
    ["flying on the ground", scene({ things: [thing("truck", { does: "fly" })] }), "only fly in the air"],
    ["nothing flying in the air", scene({ place: "air" }), "one thing that flies"],
    ["people on the dark stage, at its table", scene({ place: "studio", people: [person({ pose: "bend over table", beside: "table" })] }), null],
    ["an engine opened in the street", scene({ things: [thing("truck", { does: "apart" })] }), "only be shown opened"],
    ["a close look at the first person", scene({ people: [person({})], camera: camera({ on: "person 1" }) }), null],
    ["a close look at somebody who isn't there", scene({ people: [person({})], camera: camera({ on: "person 2" }) }), "there are 1 people"],
    ["a camera on nothing", scene({ camera: camera({ on: "boat" }) }), "not in the scene"],
    ["a camera on people who aren't there", scene({ camera: camera({ on: "people" }) }), "there are none"],
    ["a shoulder nobody has", scene({ camera: camera({ shot: "over the shoulder" }) }), "two people"],
    ["a focus that goes nowhere", scene({ camera: camera({ to: "boat" }) }), "not in the scene"],
  ])("%s", (_name, s, why) => {
    const got = stagedProblem(s);
    if (why) expect(got).toContain(why);
    else expect(got).toBeNull();
  });
});

describe("the description for the engine", () => {
  const known = (...ts: Staged["things"]) => new Map(ts.map((t) => [thingKey(t), model(t.id)]));
  it("carries the chosen model, its front and its size", () => {
    const s = scene();
    expect(stageSpec(s, known(...s.things), OPTS)).toMatchObject({ kind: "scene", place: "open", ground: "asphalt", frames: 90, things: [{ id: "truck", front: 90, long: 12, model: { name: "truck" } }], camera: { on: "truck" } });
  });
  it("leaves out what has no model, and whatever leaned on it", () => {
    const s = scene({ things: [thing("truck"), thing("box"), thing("lamp", { on: "box" })] });
    const spec = stageSpec(s, known(s.things[0]!, s.things[2]!), OPTS)!;
    expect(spec.things).toHaveLength(2);
    expect((spec.things as { on?: string }[])[1]!.on).toBeUndefined();
  });
  it("is nothing without the thing the shot is about", () => {
    const s = scene({ things: [thing("truck"), thing("box")] });
    expect(stageSpec(s, known(s.things[1]!), OPTS)).toBeNull();
  });
  it("lays the rails under a train", () => {
    const s = scene({ things: [thing("truck", { on: "rails" })] });
    expect(stageSpec(s, known(...s.things), OPTS)!.things).toMatchObject([{ id: "rails", own: "railway" }, { id: "truck", on: "rails" }]);
  });
});

describe("the altered-content label", () => {
  const made = (place: string, label: string) => ({ frames: 1, label, credit: "", score: 8, place });
  it("is needed for lifelike people anywhere, and for places, not for an object on the dark stage", () => {
    expect([made("studio", "3D illustration"), made("studio", "Reconstruction"), made("open", "3D illustration")].map(looksReal)).toEqual([false, true, true]);
  });
});

describe("the score", () => {
  const all = (v: number) => ({ modelling: v, materials: v, lighting: v, camera: v, environment: v, storytelling: v, rendering: v, compositing: v });
  it("weighs a hundred points", () => {
    expect(Object.values(SCENE_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    expect(sceneScore(all(10), []).total).toBe(10);
    expect(sceneScore({ ...all(10), lighting: 0 }, []).total).toBe(8);
  });
  it("measures the technical part instead of asking, and ignores marks off the scale", () => {
    const r = sceneScore(all(40), [{ level: "fix", what: "camera", why: "it jumps" }, { level: "note", what: "scene", why: "moved" }]);
    expect(r.parts).toMatchObject({ technical: 7, camera: 10 });
  });
});

/** A small grey PNG, for pictures nobody looks at. */
function png(file: string): void {
  const [w, h] = [64, 36];
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) for (let k = (c ^= x, 0); k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [len, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    len.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.alloc(h * (w * 3 + 1), 90))), chunk("IEND", Buffer.alloc(0))]));
}

describe("from description to clip", () => {
  const ROOT = path.resolve(__dirname, "..");
  let dataRoot: string;
  let store: VideoStore;
  let ctx: StageContext;
  let jobs: { script: string; job: Record<string, unknown> }[] = [];
  let asks: string[] = [];
  let choice: number | null = 1;
  let marks: number[] = [];

  /** Draws nothing, but answers and leaves files behind as Blender does. */
  const studio: Studio = async (script, job, dir) => {
    jobs.push({ script, job });
    fs.mkdirSync(dir, { recursive: true });
    if (script === "look_models.py") {
      const things = job.things as { id: string }[];
      things.forEach((_, i) => png(path.join(dir, `${i + 1}.png`)));
      return { ok: true, models: Object.fromEntries(things.map((t, i) => [String(i + 1), { ok: true, thing: t.id, size: [2, 6, 3], row: { uid: `${i}`.repeat(32), name: `Model ${i + 1}`, author: "Ann", license: "by", path: "glbs/000-000/a.glb" } }])) };
    }
    for (const f of (job.stills as number[] | undefined) ?? []) png(path.join(dir, `still_${f}.png`));
    if (job.still) png(path.join(dir, "still.png"));
    if (!job.stills && !job.still) for (let f = 1; f <= (job.frames as number); f++) png(path.join(dir, `f_${String(f).padStart(4, "0")}.png`));
    fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify({ findings: [], subject: { x: 0.6, y: 0.5, width: 0.4, height: 0.7 }, used: [{ id: "0".repeat(32), kind: "model", title: "Model 1", authors: ["Ann"], source: "https://sketchfab.com/3d-models/x", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" }, { id: "sky", kind: "sky", title: "Sky", authors: ["Bo"], source: "https://polyhaven.com/a/sky", license: "CC0 1.0" }] }));
    return { ok: true, findings: [] };
  };
  const llm = {
    json: (o: { output: { name: string }; label: string }) => {
      if (!o.output.name.startsWith("scene_")) return (ctx.llm.json as (x: unknown) => unknown)(o);
      asks.push(o.label);
      if (o.output.name === "scene_casting") return Promise.resolve({ things: [{ id: "truck", choice, front: 2, metres: 14, why: "", find: choice ? null : ["lorry"] }] });
      const v = marks.shift() ?? 8;
      return Promise.resolve({ seen: "a truck", scores: { modelling: v, materials: v, lighting: v, camera: v, environment: v, storytelling: v, rendering: v, compositing: v }, problems: [], better: scene({ mood: "late sun" }), recast: [] });
    },
  } as unknown as StageContext["llm"];
  const run = async (o: { choice?: number | null; marks?: number[] } = {}) => {
    [jobs, asks, choice, marks] = [[], [], o.choice === undefined ? 1 : o.choice, o.marks ?? []];
    for (const f of ["scenes3d/casting.json", SCENES]) fs.rmSync(store.path(f), { force: true });
    fs.rmSync(path.join(dataRoot, "data", "blender-cache"), { recursive: true, force: true });
    return makeScenes3dStage(studio).run({ ...ctx, llm });
  };
  let id = "";

  beforeAll(async () => {
    process.env.PIPELINE_QUIET = "1";
    dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "staged-test-"));
    const base = loadConfig(ROOT);
    store = VideoStore.create(dataRoot, "How does Northgate Wholesale really make money?", null);
    const film = buildContext(ROOT, store, { llm: new FakeLlm(), fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts() }, { config: { ...base, checkpoints: { A: "manual", B: "manual", C: "manual" }, script: { ...base.script, minWords: 100 }, blender: { ...base.blender, enabled: true } }, bible: loadBible(ROOT, "documentary") });
    ctx = film;
    await runVideo(film);
    approveScript({ store });
    expect((await runVideo(film, { until: "voice" })).stopped).toBe("until");
    // One of the film's shots becomes a scene.
    const file = store.readJson<{ shots: Shot[] }>("shots.json");
    const s = file.shots[2]!;
    id = s.id;
    Object.assign(s, { type: "staged", staged: scene(), heading: null, note: null, photoQuery: "delivery truck", scene: null });
    for (const x of file.shots) if (x.type === "scene3d") Object.assign(x, { type: "chart" });
    store.writeJson("shots.json", file);
  }, 60_000);
  afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

  it("chooses a model, tests, renders, and credits whoever made the model", async () => {
    expect(await run()).toMatchObject({ status: "done", message: "1 of 1 scene(s) built in Blender" });
    expect(jobs.map((j) => [j.script, j.job.profile])).toEqual([["look_models.py", undefined], ["make_scene.py", "preview"], ["make_scene.py", "standard"]]);
    expect(jobs[2]!.job).toMatchObject({ things: [{ front: 90, long: 14 }], width: 1920, height: 1080 });
    const ledger = store.read("scenes3d/ledger.json", LedgerSchema).entries;
    expect(ledger.map((e) => e.kind)).toEqual(["own_work", "model3d"]); // the sky is CC0 and asks for nothing
    expect(ledger[1]!.attribution).toContain('"Model 1" by Ann');
    const { props, publicFiles } = buildRenderProps(ctx);
    const shot = props.shots.find((s) => s.id === id)!;
    expect(shot.data).toMatchObject({ type: "staged", src: `${id}.mp4`, label: "3D illustration", credit: "Models: Ann / CC BY" });
    expect(publicFiles.some((f) => f.to === `${id}.mp4`)).toBe(true);
    // As long as the shot is on screen, and a little over.
    expect(madeScenes(store)[id]!.frames).toBeGreaterThanOrEqual(shot.durationInFrames);
  }, 60_000);

  it("improves a weak scene, and stops when it is good", async () => {
    await run({ marks: [6, 9] });
    expect(asks.filter((a) => a.includes("judge"))).toHaveLength(2);
    expect(jobs.at(-1)!.job).toMatchObject({ mood: "late sun" });
    expect(madeScenes(store)[id]!.score).toBe(9.0);
  }, 60_000);

  it("keeps the better of two versions", async () => {
    await run({ marks: [7, 6, 5] });
    expect(jobs.at(-1)!.job).toMatchObject({ mood: "day" });
  }, 60_000);

  it("leaves out a scene that stays poor, and the film goes on without it", async () => {
    await run({ marks: [3, 3, 3] });
    expect(madeScenes(store)).toEqual({});
    expect(jobs.every((j) => j.job.profile !== "standard")).toBe(true);
    const { props } = buildRenderProps(ctx);
    expect(props.shots.some((s) => s.id === id || s.data.type === "staged")).toBe(false);
    expect(props.shots.reduce((n, s) => n + s.durationInFrames, 0)).toBe(props.durationInFrames); // no hole where it was
  }, 60_000);

  it("searches again with other words when no model will do, then gives up", async () => {
    await run({ choice: null });
    expect(jobs.map((j) => (j.job.things as { find?: string[] }[])[0]!.find)).toEqual([["truck"], ["lorry"]]);
    expect(madeScenes(store)).toEqual({});
  }, 60_000);

  it("falls back to the photograph that was found in case", () => {
    const file = store.readJson<{ shots: Shot[] }>("shots.json");
    const s = file.shots.find((x) => x.id === id)!;
    const before = s.assets;
    s.assets = [`render-${id}`, "photo-9"];
    store.writeJson("shots.json", file);
    expect(filmShots(store).find((x) => x.id === id)).toMatchObject({ type: "photo", assets: ["photo-9"], staged: null });
    s.assets = before;
    store.writeJson("shots.json", file);
  });

  it("builds a thumbnail's scene, and says where its subject is", async () => {
    [jobs, asks, choice, marks] = [[], [], 1, []];
    const { pictures, credits } = await buildThumbScenes({ ...ctx, llm }, [{ n: 4, idea: "One truck", staged: scene() }, { n: 5, idea: "broken", staged: scene({ things: [] }) }], studio);
    expect([...pictures]).toEqual([[4, { file: "package/scenes/4.png", width: 1920, height: 1080, focus: { x: 0.6, y: 0.5 }, subject: 0.7, wide: 0.4 }]]);
    expect(credits).toHaveLength(1);
    expect(jobs.at(-1)!.job).toMatchObject({ still: 1, profile: "high", camera: { move: "static" } });
  }, 60_000);

  it("is checked in the plan like any other shot", () => {
    const script = store.readJson<never>("script.json");
    const draft = { ...store.readJson<{ shots: Shot[] }>("shots.json").shots.find((s) => s.id === id)! };
    const plan = (over: Partial<Shot>) => buildPlan(ctx, [{ ...draft, ...over }], script, store.readJson<never>("dossier.json"), store.readJson<never>("outline.json"));
    expect(plan({}).shots).toHaveLength(1);
    expect(plan({ photoQuery: null }).errors[0]).toContain("photoQuery");
    expect(plan({ staged: null }).errors[0]).toContain("needs staged");
  });
});
