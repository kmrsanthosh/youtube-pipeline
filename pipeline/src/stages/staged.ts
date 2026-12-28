// Scenes built in Blender from a description: the models are looked for online and chosen by looking at
// them, quick test pictures are judged and the description improved, and only then are the frames made.
// Used by the 3D stage for shots of the film and by the packager for thumbnails.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { canMakePeople, makeStudio, peopleHash, studioHash, type ModelRow, type SceneReport, type Studio, type UsedAsset } from "../adapters/scene-studio";
import type { findBlender } from "../adapters/blender";
import { elsewhere, modelled, ownProp, PeopleJudgeLlm, personKey, roomKey, SceneJudgeLlm, sceneScore, stagedProblem, stageSpec, thingKey, type Cast, type Finding, type SceneJudge, type SceneOpts } from "../checks/staged";
import { lookWords, type SceneLook } from "../checks/look";
import { wrongCard } from "../core/gpu";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import type { ContentPart } from "../ports/llm";
import { StagedLlm, type LedgerEntry, type Look, type Room, type Staged } from "../schemas";

const CASTING = "scenes3d/casting.json";
/** Models pictured for each thing, and things shown in one question. */
const EACH = 6;
const PER_CALL = 4;
/** Searches for one thing: the planner's wordings, then better ones. */
const SEARCHES = 2;
const LOOK_MINUTES = 12;
const PEOPLE = "scenes3d/people.json";
const ROOMS = "scenes3d/rooms.json";
/** Tries for one person, and people judged in one question. */
const TRIES = 2;
const FACES_PER_CALL = 3;
const PERSON_MINUTES = 4;
/** Somebody of the film: how they look, and the file they are in. Null: nobody could be made, the standing cast plays them. */
interface Player {
  look: Look;
  file: string | null;
  /** What they were made from and with; another value means they are made again. */
  made: string;
}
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
  /** A test picture from the middle of it. */
  still: string;
}

type Thing = ReturnType<typeof modelled>[number];
type Bin = NonNullable<ReturnType<typeof findBlender>>;

export function sceneMaker(ctx: StageContext, bin: Bin, given?: Studio) {
  const studio = given ?? makeStudio(bin);
  const { store, config } = ctx;
  const root = path.resolve(ctx.dataRoot, "data", "blender-cache");
  const gpu = config.gpu.require;
  const words = lookWords(config.blender.look);
  const checked = async (...a: Parameters<Studio>) => {
    const [script, job, dir, o] = a;
    const r = await studio(script, { ...job, shelf: shelfOf(store) }, dir, o);
    if (r.busy) throw new Error("another 3D scene has held the graphics card for hours: look for a Blender that hangs, then run this again");
    // Not a reason to go without: the card has to be put right.
    if (r.wrongCard) throw new Error(wrongCard("Blender", r.gpu ?? "unknown", gpu));
    return r;
  };
  const jpeg = async (file: string, width: number): Promise<ContentPart> => {
    const out = `${file}.jpg`;
    await ffmpeg(["-i", file, "-vf", `scale=${width}:-2`, "-frames:v", "1", "-q:v", "3", out]);
    return { type: "image", mediaType: "image/jpeg", base64: fs.readFileSync(out).toString("base64") };
  };

  /** Searched for in every wording and not found: not searched for again in this run. */
  const nowhere = new Set<string>();

  /** A model for every thing the scenes need, chosen from pictures. What is chosen is kept for the whole film. */
  const cast = async (scenes: Staged[], not: Map<string, string[]> = new Map()): Promise<Map<string, Cast>> => {
    const known = new Map(Object.entries(store.has(CASTING) ? store.readJson<Record<string, Cast>>(CASTING) : {}));
    for (const k of not.keys()) known.delete(k);
    let open = new Map<string, Thing>();
    for (const t of scenes.flatMap(modelled)) if (!known.has(thingKey(t)) && !nowhere.has(thingKey(t))) open.set(thingKey(t), t);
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
          else nowhere.add(k), log.warn(`scenes3d: no model of "${open.get(k)!.id}" would do${a?.why ? `: ${a.why}` : ""}`);
        }
        store.writeJson(CASTING, Object.fromEntries(known));
      }
      open = next;
    }
    for (const [k, t] of open) {
      nowhere.add(k);
      log.warn(`scenes3d: no usable model of "${t.id}" was found`);
    }
    return known;
  };

  const players = () => (store.has(PEOPLE) ? store.readJson<Record<string, Player>>(PEOPLE) : {});
  const rooms = () => (store.has(ROOMS) ? store.readJson<Record<string, Room>>(ROOMS) : {});
  const files = () => new Map(Object.entries(players()).flatMap(([k, p]) => (p.file && fs.existsSync(store.path(p.file)) ? [[k, path.resolve(store.path(p.file))] as const] : [])));

  /** The people of these scenes, made for this film, each looked at before they play. Who has been made stays the same person to the end of the film. */
  const people = async (scenes: Staged[]): Promise<void> => {
    if (!config.blender.newPeople) return;
    const all = players();
    const code = peopleHash();
    const madeFrom = (k: string, look: Look) => sha256(JSON.stringify([store.id, k, look, code])).slice(0, 16);
    let open = new Map<string, { look: Look; face: number }>();
    for (const p of scenes.flatMap((s) => s.people)) {
      const k = personKey(p);
      const had = all[k];
      if (open.has(k) || (had && had.made === madeFrom(k, had.look) && (!had.file || fs.existsSync(store.path(had.file))))) continue;
      open.set(k, { look: had?.look ?? p.look, face: 1 });
    }
    if (!open.size) return;
    if (!given && !canMakePeople()) return void log.warn("scenes3d: the generator for people isn't installed (scenes3d/README.md); the standing cast plays them");
    const keep = (k: string, look: Look, file: string | null) => {
      all[k] = { look, file, made: madeFrom(k, look) };
      store.writeJson(PEOPLE, all);
    };
    const folder = store.path("scenes3d/people");
    const second = new Map<string, { look: Look; file: string }>(); // passable, in case the next try is no better
    for (let round = 1; round <= TRIES && open.size; round++) {
      log.info(`scenes3d: making ${[...open.keys()].join(", ")}`);
      const job = [...open].map(([k, x]) => ({ who: k, look: x.look, id: `${sha256(k).slice(0, 6)}-${sha256(JSON.stringify([store.id, k, x, code])).slice(0, 12)}`, seed: `${store.id} ${k} ${x.face}` }));
      const made = await checked("make_people.py", { people: job.map(({ id, look, seed }) => ({ id, look, seed })) }, folder, { timeoutMs: (2 + PERSON_MINUTES * job.length) * 60_000 });
      if (!made.ok) return void log.warn(`scenes3d: nobody could be made, the standing cast plays them: ${made.error}`);
      const here = job.filter((j) => {
        const ok = made.people?.[j.id]?.ok;
        const best = second.get(j.who);
        if (!ok && best) keep(j.who, best.look, best.file);
        else if (!ok) {
          log.warn(`scenes3d: ${j.who} could not be made: ${made.people?.[j.id]?.error ?? "no answer"}`);
          keep(j.who, j.look, null);
        }
        return ok;
      });
      const shown: { who: string; look: Look; file: string; pictures: ContentPart[] }[] = [];
      for (const j of here) {
        const file = `scenes3d/people/${j.id}.blend`;
        const pictures: ContentPart[] = [];
        for (const [shot, pose] of [["full", "stand relaxed"], ["close", "stand"]] as const) {
          const dir = path.join(folder, `${j.id}-${shot}`);
          const r = await checked("make_scene.py", { kind: "scene", ...(config.blender.look === "paper" ? { look: "paper" } : {}), place: "studio", mood: "day", things: [], people: [{ cast: j.who, look: j.look, file: path.resolve(store.path(file)), pose, face: "calm" }], camera: { on: "people", shot, angle: 20, eye: "eye", move: "static" }, frames: 1, fps: 24, width: shot === "full" ? 1280 : 960, height: 960, seed: 7, profile: "preview", stills: [1], gpu }, dir, { timeoutMs: TEST_MINUTES * 60_000 });
          if (r.ok) pictures.push(await jpeg(path.join(dir, "still_1.png"), 720));
          else log.warn(`scenes3d: no picture of ${j.who}: ${r.error}`);
        }
        if (pictures.length === 2) shown.push({ who: j.who, look: j.look, file, pictures });
        else keep(j.who, second.get(j.who)?.look ?? j.look, second.get(j.who)?.file ?? null); // who can't be shown alone would spoil a scene
      }
      const next = new Map<string, { look: Look; face: number }>();
      for (let i = 0; i < shown.length; i += FACES_PER_CALL) {
        const group = shown.slice(i, i + FACES_PER_CALL);
        const input: ContentPart[] = group.flatMap((g, n) => [{ type: "text" as const, text: `Person ${n + 1}: "${g.who}". Asked for: ${JSON.stringify(g.look)}` }, ...g.pictures]);
        let said: z.infer<typeof PeopleJudgeLlm>["people"] = [];
        try {
          said = (await ctx.llm.json({ role: "visual_planner", label: `scenes3d.people ${round}.${i / FACES_PER_CALL + 1}`, system: loadPrompt(ctx.root, "people-judge", words).text, input: [...input, { type: "text", text: `Judge ${group.map((g, n) => `${n + 1}. ${g.who}`).join("; ")}, in this order, one entry for each.` }], output: { name: "people_judge", schema: PeopleJudgeLlm } })).people;
        } catch (e) {
          if (stopsTheRun(e)) throw e;
          log.warn(`scenes3d: nobody could look at the new people (${(e as Error).message.slice(0, 160)})`);
        }
        for (const [n, g] of group.entries()) {
          const a = said[n];
          if (a?.verdict === "passable" && !second.has(g.who)) second.set(g.who, g);
          const best = second.get(g.who);
          if (!a || a.verdict === "good") keep(g.who, g.look, g.file);
          else if (round < TRIES) next.set(g.who, { look: a.look ?? g.look, face: round + 1 });
          else if (best) {
            log.info(`scenes3d: ${g.who} is passable (${a.problem})`);
            keep(g.who, best.look, best.file);
          } else {
            log.warn(`scenes3d: ${g.who} isn't good enough (${a.problem}); somebody of the standing cast plays them`);
            keep(g.who, g.look, null);
          }
        }
      }
      open = next;
    }
  };

  /** People and rooms that the film has shown already stay as they were. */
  const settled = (s: Staged): Staged => {
    const [who, where] = [players(), rooms()];
    return { ...s, room: s.place === "room" && s.room ? (where[roomKey(s.room)] ?? s.room) : null, people: s.people.map((p) => ({ ...p, look: who[personKey(p)]?.look ?? p.look })) };
  };

  const spec = (staged: Staged, known: Map<string, Cast>, o: SceneOpts) => stageSpec(staged, known, { ...o, look: config.blender.look }, files());

  /** Why a scene was given up, for whoever thinks of another. */
  const gaveUp = new Map<string, string>();

  /** The scene, tested. One that stays poor was often the wrong picture for the line, and no change of light or lens
   * saves it: then another idea is asked for, once. A thumbnail has other ideas beside it already. */
  const test = async (item: SceneItem, known: Map<string, Cast>): Promise<TestedScene | null> => {
    const first = await testIdea(item, known);
    if (first || item.opts.frames <= 1) return first;
    let other: Staged;
    try {
      other = settled(
        await ctx.llm.json({
          role: "visual_planner",
          label: `scenes3d.again ${item.id}`,
          system: loadPrompt(ctx.root, "scene-again", words).text,
          input: [{ type: "text", text: `${item.about}\n\nThe idea that failed:\n${JSON.stringify(settled(item.staged))}\n\nWhy it failed: ${gaveUp.get(item.id) ?? "it could not be built"}` }],
          output: { name: "scene_again", schema: StagedLlm },
        }),
      );
    } catch (e) {
      if (stopsTheRun(e)) throw e;
      log.warn(`scenes3d: ${item.id}: no other idea came (${(e as Error).message.slice(0, 160)})`);
      return null;
    }
    const why = stagedProblem(other);
    if (why) {
      log.info(`scenes3d: ${item.id}: the other idea can't be built: ${why}`);
      return null;
    }
    log.info(`scenes3d: ${item.id}: another idea is tried`);
    await people([other]);
    return testIdea({ ...item, id: `${item.id}-again`, staged: other }, await cast([other])).then((t) => t && { ...t, item });
  };

  /** One idea. When a room made for it doesn't come out well, the furnished place nearest to it is tried. */
  const testIdea = async (item: SceneItem, known: Map<string, Cast>): Promise<TestedScene | null> => {
    const staged = settled(item.staged);
    const first = await tryOut({ ...item, staged }, known);
    if (first?.staged.place === "room" && first.staged.room) store.writeJson(ROOMS, { [roomKey(first.staged.room)]: first.staged.room, ...rooms() });
    if (first || staged.place !== "room") return first;
    log.info(`scenes3d: ${item.id}: the room "${staged.room!.name}" didn't come out well; it is set in the ready-made ${staged.room!.like}`);
    return tryOut({ ...item, id: `${item.id}-ready`, staged: elsewhere(staged) }, known).then((t) => t && { ...t, item });
  };

  const standIns = (s: Staged) => {
    const made = files();
    const who = s.people.filter((p) => !made.has(personKey(p))).map((p) => p.who);
    return who.length ? `\n\nPlayed by the nearest person there is, so their age, hair and clothes differ from the description; judge only whether they fit the story: ${who.join(", ")}` : "";
  };

  /** Three quick pictures of the scene, judged; the description is improved while that helps. */
  const tryOut = async (item: SceneItem, known: Map<string, Cast>): Promise<TestedScene | null> => {
    let staged = item.staged;
    let best: TestedScene | null = null;
    const last = item.opts.frames;
    const stills = last > 1 ? [Math.max(1, Math.round(last * 0.08)), Math.round(last * 0.5), Math.round(last * 0.94)] : [1];
    for (let round = 0; round <= config.blender.reviewRounds; round++) {
      const s = spec(staged, known, item.opts);
      if (!s) {
        log.warn(`scenes3d: ${item.id}: there is no model of what the shot is about`);
        gaveUp.set(item.id, "the library has no model of what the shot is about: choose something else to show");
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
          system: loadPrompt(ctx.root, "scene-judge", words).text,
          input: [
            { type: "text", text: `${last > 1 ? `One shot with its directed camera and action lasting in ${(last / item.opts.fps).toFixed(1)} seconds: near the start, the middle, near the end.` : "One picture, for a thumbnail."}` },
            ...(await Promise.all(stills.map((f) => jpeg(path.join(dir, `still_${f}.png`), 960)))),
            { type: "text", text: `Only now, what it is for:\n${item.about}\n\nThe description it was built from:\n${JSON.stringify(staged)}\n\nThe models in it: ${modelled(staged).map((t) => `${t.id} = ${known.get(thingKey(t))?.model.name ?? "left out, none was found"}`).join("; ") || "none"}${staged.things.some(ownProp) ? `\nMade by the engine itself: ${staged.things.filter(ownProp).map((t) => t.id).join(", ")}` : ""}${standIns(staged)}\n\nWhat the engine measured:\n${findings.map((f) => `- ${f.what}: ${f.why}`).join("\n") || "- no faults"}` },
          ],
          output: { name: "scene_judge", schema: SceneJudgeLlm },
        });
      } catch (e) {
        if (stopsTheRun(e)) throw e;
        log.warn(`scenes3d: ${item.id}: nobody could look at it (${(e as Error).message.slice(0, 160)})`);
      }
      const blocked = judge?.problems.some((p) => p.severity === "block") ?? false;
      const score = judge ? sceneScore(judge.scores, findings).total - (blocked ? 3 : 0) : null;
      const now: TestedScene = { item, staged, spec: s, score, judge, findings, still: path.join(dir, `still_${stills[Math.floor(stills.length / 2)]}.png`) };
      if (!best || (score ?? 0) > (best.score ?? 0)) best = now;
      store.writeJson(`scenes3d/tests/${item.id}-${round + 1}/review.json`, { score, parts: judge ? sceneScore(judge.scores, findings).parts : null, judge, findings, staged });
      if (!judge || (score! >= config.blender.goodScore && !blocked) || round === config.blender.reviewRounds) break;
      // What stands in a room that the film has shown already stays there.
      const open = staged.room && rooms()[roomKey(staged.room)] ? { ...staged, room: null } : staged;
      const wrong = judge.recast.flatMap((id) => modelled(open).filter((t) => t.id === id && known.has(thingKey(t))));
      const better = judge.better && settled(judge.better);
      const why = better ? stagedProblem(better) : null;
      if (why) log.info(`scenes3d: ${item.id}: the improved description can't be built: ${why}`);
      if ((!better || why) && !wrong.length) break;
      if (better && !why) staged = better;
      await people([staged]); // it may have brought somebody new
      if (wrong.length) known = await cast([staged], new Map(wrong.map((t) => [thingKey(t), [known.get(thingKey(t))!.model.uid]])));
      else if (modelled(staged).some((t) => !known.has(thingKey(t)) && !nowhere.has(thingKey(t)))) known = await cast([staged]);
    }
    if (best && best.score !== null && best.score < config.blender.leastScore) {
      gaveUp.set(item.id.replace(/-ready$/, ""), `an art director gave it ${best.score.toFixed(1)} of 10: ${best.judge?.problems.map((p) => p.problem).join(" ")}`);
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

  return { cast, people, test, film, picture };
}

/** Each film borrows its models into a folder of its own, so one that is done never takes them from another that isn't. */
const shelfOf = (store: StageContext["store"]) => path.join(os.tmpdir(), "scene-studio-models", sha256(path.resolve(store.dir)).slice(0, 16));

/** Downloaded models are only borrowed: they are fetched again if a scene is ever made again. */
export const forgetModels = (store: StageContext["store"]): void => fs.rmSync(shelfOf(store), { recursive: true, force: true });

/** The licence record of what went into a scene: one entry for each model that asks for credit. */
export function modelCredits(used: UsedAsset[], today: string, look: SceneLook = "real"): LedgerEntry[] {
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
      attribution: `3D model "${u.title}" by ${u.authors.join(", ")} (${u.source}), ${u.license}${u.licenseUrl ? ` (${u.licenseUrl})` : ""}, changed: ${look === "paper" ? "simplified, covered in paper, " : ""}placed, lit and scaled`,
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
  return { label: staged.people.length && staged.place !== "model" ? "Reconstruction" : "3D illustration", credit: names.length ? `Models: ${shown} / CC BY` : "" };
}
