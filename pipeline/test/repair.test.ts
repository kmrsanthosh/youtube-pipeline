// Problems are put right before checkpoint C, not waved through at it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeFetcher, FakeLlm, FakeTts } from "../src/adapters/fake";
import { reviewPicture, type PictureProblem } from "../src/checks/picture";
import { loadBible, loadConfig } from "../src/core/config";
import { FIXES, filmShots, pictureLedger, REPAIR_LEDGER, shotFixes } from "../src/core/film";
import { ffmpeg } from "../src/core/media";
import { runStages, type Stage, type StageContext } from "../src/core/runner";
import { VideoStore } from "../src/core/store";
import { buildContext, runVideo } from "../src/pipeline";
import { FactcheckSchema, QaSchema, ScriptSchema, type Shot } from "../src/schemas";
import { factcheckStage } from "../src/stages/factcheck";
import { makeQaStage } from "../src/stages/qa";
import { buildRenderProps, partKeys } from "../src/stages/render";
import { type Look, repairLog, runTogether, repairPictures, REPAIRS } from "../src/stages/repair";
import { approveScript } from "../src/stages/review";

const ROOT = path.resolve(__dirname, "..");
const NONE = { images: () => null, footage: () => null, pages: () => null, aerial: () => null };
let dataRoot: string;
let store: VideoStore;
let ctx: StageContext;

beforeAll(async () => {
  process.env.PIPELINE_QUIET = "1";
  dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repair-test-"));
  const base = { ...loadConfig(ROOT), checkpoints: { A: "manual", B: "manual", C: "manual" } as const };
  store = VideoStore.create(dataRoot, "How does Northgate Wholesale really make money?", null);
  const run = buildContext(ROOT, store, { llm: new FakeLlm(), fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts() }, { config: { ...base, script: { ...base.script, minWords: 100 } }, bible: loadBible(ROOT, "documentary") });
  await runVideo(run);
  approveScript({ store });
  expect((await runVideo(run, { until: "voice" })).stopped).toBe("until");
  ctx = run;
}, 60_000);
afterAll(() => fs.rmSync(dataRoot, { recursive: true, force: true }));

/** The same context with some answers of the model scripted; the rest come from the demo model. */
const answering = (answers: Record<string, (input: string, label: string) => unknown>): StageContext => ({
  ...ctx,
  llm: { json: (o: { output: { name: string }; label: string; input: { text?: string }[] }) => (answers[o.output.name] ? Promise.resolve(answers[o.output.name]!(o.input.map((i) => i.text ?? "").join("\n"), o.label)) : (ctx.llm.json as (x: unknown) => unknown)(o)) } as unknown as StageContext["llm"],
});
const problem = (shot: string, severity: "block" | "warn", over: Partial<PictureProblem> = {}): PictureProblem => ({ shot, atMs: 1000, type: "chart", severity, problem: `${shot} is wrong`, frame: "", fix: "none", heading: null, ...over });
const clean: Look = async (only) => ({ problems: [], looked: only?.size ?? 0, missed: [] });
const as = (id: string, change: Partial<Shot>) => ({ ...filmShots(store).find((s) => s.id === id)!, ...change });
const visible = (id: string) => buildRenderProps(ctx).props.shots.find((s) => s.id === id);
const repair = (c: StageContext, found: PictureProblem[], look: Look, warnings = true) => repairPictures(c, NONE, { found, where: "storyboard", dir: "storyboard", look, warnings });

describe("the run can go back", () => {
  const stage = (name: string, run: Stage["run"]): Stage => ({ name, inputs: () => [], prompts: [], outputs: [], run });
  it("rebuilds from the stage named, then carries on", async () => {
    const s = VideoStore.create(dataRoot, "again", null);
    const seen: string[] = [];
    let n = 0;
    const r = await runStages({ ...ctx, store: s }, [
      { ...stage("draw", async () => (seen.push("draw"), { status: "done" })), inputs: () => ["fix.json"] },
      stage("check", async () => (seen.push("check"), s.writeJson("fix.json", n), n++ ? { status: "done" } : { status: "again", from: "draw" })),
      stage("ask", async () => (seen.push("ask"), { status: "waiting" })),
    ]);
    expect(r).toMatchObject({ stopped: "waiting", stage: "ask" });
    expect(seen).toEqual(["draw", "check", "draw", "check", "ask"]);
  });
  it("doesn't go round for ever", async () => {
    const s = VideoStore.create(dataRoot, "for ever", null);
    const r = await runStages({ ...ctx, store: s }, [stage("draw", async () => ({ status: "done" })), stage("check", async () => ({ status: "again", from: "draw" }))]);
    expect(r).toMatchObject({ stopped: "failed", stage: "check" });
  });
});

describe("repairing a shot", () => {
  beforeEach(() => {
    store.writeJson(FIXES, {});
    store.writeJson(REPAIR_LEDGER, { entries: [] });
    store.writeJson(REPAIRS, { qaRounds: 0, fixed: [] });
    fs.rmSync(store.path("storyboard/asks"), { recursive: true, force: true });
  });
  const chart = () => filmShots(store).find((s) => buildRenderProps(ctx).props.shots.some((x) => x.id === s.id && x.heading))!;

  it("does the small repair the checker names, without asking the model", async () => {
    const { id } = chart();
    const c = answering({ shot_repairs: () => { throw new Error("not needed"); } });
    const r = await repair(c, [problem(id, "block", { fix: "drop_heading" })], clean);
    expect(r).toMatchObject({ open: [], fixed: [{ shot: id, fix: "took off the heading" }] });
    expect(visible(id)!.heading).toBeNull();
  });

  it("puts another shot in its place, and refuses one with a number of its own", async () => {
    const { id } = chart();
    const asked: string[] = [];
    const c = answering({
      shot_repairs: (input) => {
        asked.push(input);
        const heading = asked.length === 1 ? "Up 987% since then" : "Fees, year by year";
        return { repairs: [{ shot: id, action: "change", replacement: as(id, { heading }), picture: "none", why: "named the years" }] };
      },
    });
    const r = await repair(c, [problem(id, "block")], clean);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatch(/can't be used: .*987/);
    expect(visible(id)!.heading).toBe("Fees, year by year");
    expect(r.fixed[0]).toMatchObject({ shot: id, problem: `${id} is wrong`, fix: "named the years" });
    // The licence record covers the new shot too, or the render would refuse it.
    expect(store.readJson<{ entries: { id: string }[] }>(REPAIR_LEDGER).entries.map((e) => e.id)).toEqual([`render-${id}r1`]);
  });

  it("keeps what was there when the new version is no better", async () => {
    const { id, heading } = chart();
    const c = answering({ shot_repairs: () => ({ repairs: [{ shot: id, action: "change", replacement: as(id, { heading: "Another heading" }), picture: "none", why: "x" }] }) });
    const r = await repair(c, [problem(id, "warn")], async () => ({ problems: [problem(id, "block")], looked: 1, missed: [] }));
    expect(r.fixed).toEqual([]);
    expect(visible(id)!.heading).toBe(heading);
  });

  it("never counts a picture nobody looked at as repaired", async () => {
    const { id, heading } = chart();
    const r = await repair(ctx, [problem(id, "warn", { fix: "drop_heading" })], async (only) => ({ problems: [], looked: 0, missed: [...only!] }));
    expect(r.fixed).toEqual([]);
    expect(visible(id)!.heading).toBe(heading);
  });

  it("leaves no blocking problem behind when nothing the model tries works", async () => {
    const all = filmShots(store);
    const c = answering({ shot_repairs: () => ({ repairs: [] }) });
    // Whatever is drawn for these is refused, except the narrator's own words.
    const bad = [all[0]!.id, all[3]!.id, all[5]!.id, all[6]!.id];
    const look: Look = async (only) => {
      const now = new Map(buildRenderProps(ctx).props.shots.map((s) => [s.id, s.data.type]));
      return { problems: bad.filter((id) => only!.has(id) && now.has(id) && now.get(id) !== "statement").map((id) => problem(id, "block")), looked: only!.size, missed: [] };
    };
    const r = await repair(c, bad.map((id) => problem(id, "block")), look);
    expect(r.open).toEqual([]);
    expect(r.fixed.map((f) => f.shot).sort()).toEqual([...bad].sort());
    const { props } = buildRenderProps(ctx);
    // The first shot has nothing before it, so it can only be set in words.
    expect(props.shots[0]!.data.type).toBe("statement");
    expect(props.shots.at(-1)!.startFrame + props.shots.at(-1)!.durationInFrames).toBe(props.durationInFrames);
    expect(props.shots.every((s, i) => i === 0 || s.startFrame === props.shots[i - 1]!.startFrame + props.shots[i - 1]!.durationInFrames)).toBe(true);
  });

  it("a warning gets one try, and never costs the shot", async () => {
    const { id } = chart();
    let calls = 0;
    const c = answering({ shot_repairs: () => (calls++, { repairs: [{ shot: id, action: "leave", replacement: null, picture: "keep", why: "" }] }) });
    await repair(c, [problem(id, "warn")], clean);
    expect(calls).toBe(1);
    expect(shotFixes(store)).toEqual({});
  });

  it("never puts something cheaper in the place of a built scene for a mere warning", async () => {
    const { id } = chart();
    const file = store.readJson<{ shots: Shot[] }>("shots.json");
    const kept = structuredClone(file);
    const staged: Shot["staged"] = { place: "studio", room: null, mood: "red", ground: null, glow: null, things: [], people: [], camera: { on: "all", shot: "full", move: "push", light: "steady", angle: 0, eye: "eye", to: null } };
    Object.assign(file.shots.find((s) => s.id === id)!, { type: "staged", staged, heading: null, note: null });
    store.writeJson("shots.json", file);
    const files = ["scenes3d/scenes.json", "scenes3d/ledger.json"].map((f) => [f, store.has(f) ? fs.readFileSync(store.path(f)) : null] as const);
    store.writeJson("scenes3d/scenes.json", { [id]: { frames: 999, label: "3D illustration", credit: "", score: 6.3, place: "studio" } });
    fs.writeFileSync(store.path(`scenes3d/${id}.mp4`), "a clip");
    store.writeJson("scenes3d/ledger.json", { entries: [{ ...pictureLedger(store)[0]!, id: `blender-${id}`, kind: "own_work", file: `scenes3d/${id}.mp4` }] });
    try {
      let asked = 0;
      const c = answering({ shot_repairs: () => (asked++, { repairs: [] }) });
      const before = JSON.stringify(shotFixes(store));
      expect(visible(id)!.data.type).toBe("staged");
      await repair(c, [problem(id, "warn")], clean);
      expect([asked, JSON.stringify(shotFixes(store))]).toEqual([0, before]);
    } finally {
      store.writeJson("shots.json", kept);
      for (const [f, was] of files) was ? fs.writeFileSync(store.path(f), was) : fs.rmSync(store.path(f));
    }
  });

  it("credits the picture in the film, not the one it replaced", () => {
    const planned = store.readJson<{ entries: object[] }>("assets/ledger.json");
    const shots = store.readJson<{ shots: Shot[] }>("shots.json");
    const { id } = chart();
    const photo = (name: string) => ({ ...(planned.entries[0] as object), id: name, kind: "photo", attribution: name });
    store.writeJson("assets/ledger.json", { entries: [...planned.entries, photo("photo-old")] });
    store.writeJson("shots.json", { shots: shots.shots.map((s) => (s.id === id ? { ...s, assets: ["photo-old"] } : s)) });
    try {
      expect(pictureLedger(store).map((e) => e.id)).toContain("photo-old");
      store.writeJson(REPAIR_LEDGER, { entries: [photo("photo-new")] });
      store.writeJson(FIXES, { [id]: { shot: as(id, { assets: ["photo-new"] }) } });
      const now = pictureLedger(store).map((e) => e.id);
      expect(now).toContain("photo-new");
      expect(now).not.toContain("photo-old");
    } finally {
      store.writeJson("assets/ledger.json", planned);
      store.writeJson("shots.json", shots);
    }
  });

  it("names a source once while the shots after it come from the same one", () => {
    const { shots } = buildRenderProps(ctx).props;
    expect(shots.some((s) => s.sourceTag)).toBe(true);
    for (const [i, s] of shots.entries()) expect(s.sourceNew).toBe(s.sourceTag !== null && s.sourceTag !== (shots[i - 1]?.sourceTag ?? null));
  });

  it("tells a table that lost its columns from a sentence with figures in it", () => {
    expect(runTogether("13 Weeks Ended April 29, 2023\nAs Reported\nAdjustment\nAs Corrected ... Cost of sales\n$\n(2,988)\n$\n(4)\n$\n(2,992)")).toBe(true);
    expect(runTogether("SG&A expense of $8.0 billion, a $1.3 billion increase from 2020 and a $951 million decline from 2019.")).toBe(false);
    expect(runTogether("Net sales of $23.7 billion")).toBe(false);
  });

  it("draws only the parts of the film a repair touches", () => {
    const keys = () => {
      const { props, publicFiles } = buildRenderProps(ctx);
      const key = partKeys(ctx, props, publicFiles);
      const n = 12;
      return Array.from({ length: n }, (_, i) => key(Math.round((i * props.durationInFrames) / n), Math.round(((i + 1) * props.durationInFrames) / n) - 1));
    };
    const before = keys();
    expect(keys()).toEqual(before);
    store.writeJson(FIXES, { [chart().id]: { heading: "Shorter" } });
    const changed = keys().filter((k, i) => k !== before[i]).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThan(before.length / 2);
  });
});

describe("the checker's memory", () => {
  it("asks about a frame once, and again only when it looks different", async () => {
    const asked: string[] = [];
    const c = answering({ frame_review: (input) => (asked.push(input), { frames: [...(/Review frames ([\d, ]+)/.exec(input)?.[1] ?? "").matchAll(/\d+/g)].map((m) => ({ frame: Number(m[0]), problems: m[0] === "2" ? [{ severity: "block", problem: "cut off", fix: "none", heading: null }] : [] })) }) });
    const shots = [0, 1].map((i) => ({ id: `m${i}`, startFrame: i * 90, durationInFrames: 90, data: { type: "number" } }));
    const draw = (look: string) => async (s: { id: string }, _at: number, file: string) => fs.writeFileSync(file, `${s.id}${s.id === "m1" ? look : ""}`);
    const first = await reviewPicture(c, draw("a"), shots, 30, [], "memory");
    expect(first.problems).toMatchObject([{ shot: "m1", severity: "block" }]);
    expect(await reviewPicture(c, draw("a"), shots, 30, [], "memory")).toEqual(first);
    expect(asked).toHaveLength(1);
    await reviewPicture(c, draw("b"), shots, 30, [], "memory");
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatch(/Review frames 2\./);
  });
});

describe("the finished film", () => {
  it("goes back with its bad shot put right, then passes and says so", async () => {
    store.writeJson(FIXES, {});
    store.writeJson(REPAIR_LEDGER, { entries: [] });
    store.writeJson(REPAIRS, { qaRounds: 0, fixed: [] });
    const { props } = buildRenderProps(ctx);
    const id = props.shots.find((s) => s.heading)!.id;
    const seconds = props.durationInFrames / props.fps;
    await ffmpeg(["-loop", "1", "-framerate", "5", "-i", path.join(ROOT, "render", "textures", "grain.png"), "-i", store.path("voice/narration.wav"), "-t", seconds.toFixed(2), "-vf", "scale=320:180", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "libfdk_aac", store.path("final.mp4")]);
    let again = 0;
    const c = answering({
      // The chart's heading is at fault for as long as it is there.
      frame_review: (input) => ({ frames: [...input.matchAll(/^Frame (\d+) at .*\n(Heading: )?/gm)].map((m) => ({ frame: Number(m[1]), problems: m[2] && input.slice(m.index!).split(/^Frame \d+ at /m)[1]?.includes(`"${props.shots.find((s) => s.id === id)!.heading}"`) ? [{ severity: "block", problem: "The heading is cut off.", fix: "drop_heading", heading: null }] : [] })) }),
    });
    const draw: Stage = { name: "sound", inputs: () => [FIXES], prompts: [], outputs: ["render/props.json"], run: async (x) => (again++, x.store.writeJson("render/props.json", buildRenderProps(x).props), { status: "done" }) };
    const r = await runStages(c, [draw, makeQaStage(NONE, () => clean)]);
    expect(r.stopped).toBe("complete");
    expect(again).toBe(2);
    const qa = QaSchema.parse(store.readJson("qa.json"));
    expect(qa.checks.filter((x) => !x.ok && x.name.startsWith("picture at"))).toEqual([]);
    expect(repairLog(c)).toMatchObject({ qaRounds: 1, fixed: [{ shot: id, where: "finished film", problem: "The heading is cut off." }] });
    expect(store.readText("qa.md")).toMatch(/Put right before you saw it \(1\)/);
  }, 60_000);
});

describe("the script", () => {
  const lie = "The fridge keeps its own accounts.";
  const setup = (name: string) => {
    const s = VideoStore.create(dataRoot, name, null);
    for (const f of ["dossier.json", "outline.json"]) s.writeJson(f, store.readJson(f));
    fs.cpSync(store.path("sources"), s.path("sources"), { recursive: true });
    const script = store.read("script.json", ScriptSchema);
    s.writeJson("script.voiced.json", { ...script, paragraphs: script.paragraphs.map((p, i) => (i === 1 ? { ...p, text: `${p.text} ${lie}` } : p)) });
    return { s, target: script.paragraphs[1]!.id };
  };
  const checker = (target: string, repairWith: (text: string, input: string) => string, s: VideoStore) => ({
    claim_checks: () => ({ checks: [], uncitedFacts: [] }),
    revised_paragraphs: (input: string) => {
      const p = s.read("script.voiced.json", ScriptSchema).paragraphs.find((x) => x.id === target)!;
      return { paragraphs: [{ ...p, text: repairWith(p.text, input) }] };
    },
  });
  it("loses a line that can't be supported, instead of asking you to override it", async () => {
    const { s, target } = setup("cut");
    let current = `${lie}`;
    const c = answering({
      ...checker(target, (text, input) => {
        // Rewritten twice, and still a fact without a source; taken out when told to.
        const next = /take each flagged sentence/.test(input) ? text.replace(` ${lie}`, "") : text;
        current = next.includes(lie) ? lie : "";
        return next;
      }, s),
      claim_checks: () => ({ checks: [], uncitedFacts: current ? [{ paragraph: target, sentence: lie }] : [] }),
      policy_flags: () => ({ flags: [] }),
    });
    // Every citation gets its verdict in this test, so only the bad line is at stake.
    const plain = { ...c, store: s };
    const d = s.readJson<{ claims: unknown[] }>("dossier.json");
    s.writeJson("script.voiced.json", { ...s.readJson<object>("script.voiced.json"), paragraphs: s.read("script.voiced.json", ScriptSchema).paragraphs.map((p) => ({ ...p, claims: [] })) });
    expect(d.claims.length).toBeGreaterThan(0);
    await factcheckStage.run({ ...plain, config: { ...ctx.config, script: { ...ctx.config.script, minWords: 1 } } });
    const f = s.read("factcheck.json", FactcheckSchema);
    expect(f.issues.filter((i) => i.type === "uncited_fact")).toEqual([]);
    expect(s.read("script.json", ScriptSchema).paragraphs.map((p) => p.text).join(" ")).not.toContain(lie);
  });
  it("keeps the best version when a later rewrite makes things worse", async () => {
    const { s, target } = setup("best");
    let round = 0;
    const c = answering({
      claim_checks: () => ({ checks: [], uncitedFacts: round >= 2 ? [{ paragraph: target, sentence: "a" }, { paragraph: target, sentence: "b" }, { paragraph: target, sentence: "c" }] : round === 1 ? [{ paragraph: target, sentence: "a" }] : [{ paragraph: target, sentence: "a" }, { paragraph: target, sentence: "b" }] }),
      policy_flags: () => ({ flags: [] }),
      revised_paragraphs: () => (round++, { paragraphs: [{ ...s.read("script.voiced.json", ScriptSchema).paragraphs.find((x) => x.id === target)!, text: `Version ${round}.` }] }),
    });
    await factcheckStage.run({ ...c, store: s });
    expect(s.read("script.json", ScriptSchema).paragraphs.find((p) => p.id === target)!.text).toBe("Version 1.");
    expect(s.read("factcheck.json", FactcheckSchema).issues.filter((i) => i.type === "uncited_fact")).toHaveLength(1);
  });
});
