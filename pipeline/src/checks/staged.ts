// Staged scenes: what the planner may ask Blender for, turned into the description that
// scenes3d/studio/stage.py builds, and how a finished scene is scored.
import { z } from "zod";
import type { SceneLook } from "./look";
import { LookLlm, StagedLlm, type Look, type Room, type Staged } from "../schemas";

export const MAX_THINGS = 6;
export const MAX_PEOPLE = 4;
const MOST_COPIES = 60;
/** The film length `blender.maxScenes` is meant for, and the fewest a film of any length may have. */
const FULL_LENGTH = 15 * 60;
const FEWEST = 3;
/** Under this many seconds a film is too short for rules about where its scenes come. */
const SHORT_FILM = 5 * 60;
/** The first scene comes within this many seconds, and no longer stretch than the second goes without one. */
const OPENING = 40;
const LONG_GAP = 3 * 60;
const MAX_PLACES = 5;
/** Furniture that places bring along: a thing may stand on it. */
const FURNITURE: Partial<Record<Staged["place"], string[]>> = { studio: ["table"], office: ["desk"], interview: ["table"], boardroom: ["table"], shop: ["counter"], lab: ["bench"], archive: ["table"], home: ["table"], factory: ["bench"], bank: ["counter"], evidence: ["table"] };
const CENTRES: Partial<Record<Room["centre"], string>> = { desk: "desk", table: "table", "long table": "table", counter: "counter", bench: "bench" };
const MAX_PIECES = 6;
/** What stands in the place already, by the names a thing may be put on. */
const furniture = (s: Staged): string[] => (s.place === "room" ? [CENTRES[s.room?.centre ?? "nothing"]].flatMap((x) => (x ? [x] : [])) : (FURNITURE[s.place] ?? []));

/** Why a staged scene can't be built as described, or null. */
export function stagedProblem(s: Staged): string | null {
  if (s.place === "assembly") {
    if (!s.product || s.people.length || s.things.length || s.camera.on !== "all" || s.camera.to) return "assembly needs a product, empty things and people, camera on all and no second focus";
    if (!["push", "pull", "static", "descend"].includes(s.camera.move)) return "use push, pull, static or descend on the line";
    return null;
  }
  const ids = s.things.map((t) => t.id);
  if (!ids.length && !s.people.length) return "needs at least one thing or person";
  if (ids.length > MAX_THINGS) return `at most ${MAX_THINGS} things`;
  if (s.people.length > MAX_PEOPLE) return `at most ${MAX_PEOPLE} people`;
  if (new Set(ids).size !== ids.length) return "every thing needs an id of its own";
  if (s.place === "room" && !s.room) return "place room needs the description of the room";
  if (s.place === "room") {
    if (!s.room!.name.trim()) return "the room needs a name";
    if (s.room!.along.length > MAX_PIECES) return `at most ${MAX_PIECES} pieces along the walls of a room`;
    const odd = s.room!.along.find((t) => !t.id.trim() || !t.find.some((f) => f.trim()) || !(t.metres >= 0.05 && t.metres <= 8));
    if (odd) return `the piece "${odd.id}" of the room needs an id, wordings to find it by and a real size`;
  }
  if (s.people.some((p) => !p.who.trim())) return "every person needs a word for who they are";
  const there = furniture(s);
  for (const [i, t] of s.things.entries()) {
    const before = ids.slice(0, i);
    if (!t.id.trim() || !t.find.some((f) => f.trim())) return "every thing needs an id and wordings to find it by";
    if (!(t.metres >= 0.01 && t.metres <= 600)) return `${t.id}: ${t.metres} metres is not a real size`;
    if (t.count < 1 || t.count > MOST_COPIES) return `${t.id}: count must be 1 to ${MOST_COPIES}`;
    if (t.on && !before.includes(t.on) && t.on !== "rails" && !there.includes(t.on)) return `${t.id} stands on "${t.on}", which is neither an earlier thing nor furniture of the ${s.place}${there.length ? ` (${there.join(", ")})` : ""}`;
    if (t.beside && !before.includes(t.beside)) return `${t.id} stands beside "${t.beside}", which is not an earlier thing`;
    if (t.does === "fly" && s.place !== "air") return `${t.id} can only fly in the air`;
    if (t.does === "fly" && s.place === "model") return `${t.id} can't fly on a model`;
    if (t.does === "turn" && (s.place !== "studio" || t.count !== 1 || s.things.length !== 1 || s.people.length)) return "turn needs one isolated product in the studio";
    if (t.does === "apart" && s.place !== "studio") return `${t.id} can only be shown opened in the studio`;
  }
  if (s.place === "air" && (s.people.length || !s.things.some((t) => t.does === "fly"))) return "in the air there is one thing that flies, and nobody standing";
  if (s.place === "model" && !ids.length) return "a model needs things to be made of";
  if (s.place === "model" && s.glow && !ids.includes(s.glow)) return `the part that glows, "${s.glow}", is not in the scene`;
  if (s.camera.light === "silhouette" && (s.place === "model" || s.place === "air")) return `there are no silhouettes in place ${s.place}`;
  const { on, to } = s.camera;
  const one = /^person (\d)$/.exec(on);
  if (one && !s.people[Number(one[1]) - 1]) return `the camera looks at "${on}", and there are ${s.people.length} people`;
  if (!one && on !== "people" && on !== "all" && !ids.includes(on)) return `the camera looks at "${on}", which is not in the scene`;
  if (on === "people" && !s.people.length) return "the camera looks at people, and there are none";
  if (s.camera.shot === "over the shoulder" && s.people.length < 2) return "over the shoulder needs two people";
  if (to && !ids.includes(to)) return `the focus moves to "${to}", which is not in the scene`;
  for (const [i, p] of s.people.entries()) {
    const [by, at] = [p.beside, p.faces].map((x) => Number(/^person (\d)$/.exec(x ?? "")?.[1] ?? NaN) - 1);
    if (by! >= i) return `person ${i + 1} stands by "${p.beside}", who is not listed before them`;
    if (at === i || at! >= s.people.length) return `person ${i + 1} faces "${p.faces}", and there is nobody else by that number`;
  }
  const lost = s.people.flatMap((p) => [p.beside, p.faces]).find((x) => x && !/^person \d$/.test(x) && !ids.includes(x) && !there.includes(x));
  return lost ? `somebody stands by or faces "${lost}", which is not in the scene` : null;
}

/** The model chosen for a thing: a row from the search (scenes3d/studio/shelf.py) and which way it faces. */
export interface Cast {
  model: { uid: string; name: string; author: string; license: string; path: string; faces?: number };
  /** Degrees to turn it so that its front faces the camera. */
  front: number;
  metres: number;
  tall: boolean;
}

/** Things asked for in the same words are the same model, in every shot of the film. */
export const thingKey = (t: { id: string; find: string[] }) => [t.id, ...t.find].join("|").toLowerCase().replace(/\s+/g, " ").trim();

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Somebody called the same is the same person in every shot of the film; so is a room. */
export const personKey = (p: { who: string }) => plain(p.who);
export const roomKey = (r: { name: string }) => plain(r.name);

/** How many staged scenes a film of this length may have, and how many to aim for: a few are lost to the quality check. */
export function sceneBudget(max: number, seconds: number): { most: number; aim: number } {
  if (max <= 0) return { most: 0, aim: 0 };
  const most = Math.max(Math.min(FEWEST, max), Math.min(Math.round((max * seconds) / FULL_LENGTH), Math.round(max * 1.5)));
  return { most, aim: Math.max(1, Math.round((most * 5) / 6)) };
}

/** What is wrong with where the staged scenes come in a film: advice for the planner, never a reason to refuse a plan. */
export function spreadProblems(scenes: { atSec: number; staged: Staged }[], aim: number, seconds: number): string[] {
  if (aim <= 0 || seconds < SHORT_FILM) return [];
  const out: string[] = [];
  if (scenes.length < Math.ceil(aim * 0.6)) out.push(`only ${scenes.length} staged scenes: aim for about ${aim}, in place of stock pictures at moments the claims support`);
  if (!scenes.length) return out;
  const at = scenes.map((s) => s.atSec).sort((a, b) => a - b);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  if (at[0]! > OPENING) out.push(`the first staged scene comes at ${clock(at[0]!)}: put one or more in the first ${OPENING} seconds`);
  const stops = [...at, seconds];
  const gap = at.map((from, i) => ({ from, to: stops[i + 1]! })).sort((a, b) => b.to - b.from - (a.to - a.from))[0]!;
  if (gap.to - gap.from > LONG_GAP) out.push(`no staged scene between ${clock(gap.from)} and ${clock(gap.to)}: move or add one at a turn of the story there`);
  const places = new Set(scenes.map(({ staged: s }) => (s.place === "room" && s.room ? `room ${roomKey(s.room)}` : s.place)));
  if (places.size > MAX_PLACES) out.push(`the staged scenes use ${places.size} different places: come back to the same 3 or 4`);
  return out;
}

/** What no library has, and the engine makes itself: paper, by the last word of what it is called. */
export const ownProp = (t: { id: string }): "papers" | "folder" | "money" | null => {
  const word = plain(t.id).split(" ").at(-1)!;
  if (/^(contracts?|papers?|letters?|documents?|agreements?|pages?|memos?|invoices?|receipts?|telegrams?|reports?)$/.test(word)) return "papers";
  if (/^(folders?|files?|dossiers?)$/.test(word)) return "folder";
  return /^(money|cash|banknotes?|dollars)$/.test(word) ? "money" : null;
};

/** Everything a scene needs a model for. */
export const modelled = (s: Staged) => [...s.things.filter((t) => !ownProp(t)), ...(s.place === "room" ? (s.room?.along ?? []) : [])];

/** The same scene in the furnished place nearest to the room that was asked for. */
export function elsewhere(s: Staged): Staged {
  if (s.place !== "room" || !s.room) return s;
  const [was, place] = [furniture(s)[0], s.room.like];
  const now = FURNITURE[place]?.[0] ?? null;
  const ids = s.things.map((t) => t.id);
  const move = (x: string | null) => (x && x === was && !ids.includes(x) ? now : x);
  return { ...s, place, room: null, things: s.things.map((t) => ({ ...t, on: move(t.on) })), people: s.people.map((p) => ({ ...p, beside: move(p.beside), faces: move(p.faces) })) };
}

export interface SceneOpts {
  frames: number;
  fps: number;
  width: number;
  height: number;
  seed: number;
  look?: SceneLook;
  /** Room for words on one side of a thumbnail. */
  space?: "left" | "right" | null;
}

/** The description for scenes3d/studio/stage.py. Things without a model are left out; null when the one the shot is about has none. `people`: the files of those made for this film; the engine takes the nearest of its own cast for the others. */
export function stageSpec(s: Staged, cast: Map<string, Cast>, o: SceneOpts, people: Map<string, string> = new Map()): Record<string, unknown> | null {
  const there = s.things.filter((t) => ownProp(t) || cast.has(thingKey(t)));
  const ids = new Set(there.map((t) => t.id));
  const lead = /^(people|person \d)$/.test(s.camera.on) ? null : s.camera.on === "all" ? (s.people.length ? null : s.things[0]?.id) : s.camera.on;
  if (lead && !ids.has(lead)) return null;
  const things: Record<string, unknown>[] = [];
  for (const t of there) {
    const own = ownProp(t);
    const c = cast.get(thingKey(t))!;
    if (t.on === "rails" && !things.some((x) => x.own === "railway")) things.push({ id: "rails", own: "railway", exact: true });
    things.push({
      id: t.id,
      ...(own ? { own } : { model: c.model, front: c.front, [c.tall ? "tall" : "long"]: c.metres }),
      turn: t.turn,
      ...(t.on ? { on: ids.has(t.on) || !s.things.some((x) => x.id === t.on) ? t.on : undefined } : {}),
      ...(t.beside && ids.has(t.beside) ? { beside: t.beside, side: t.side } : {}),
      ...(t.count > 1 && !own ? { count: t.count, arrange: t.arrange } : {}),
      ...(t.does !== "nothing" ? { does: t.does } : {}),
    });
  }
  const cold = s.mood === "day" || s.mood === "cold";
  return {
    kind: "scene",
    ...(o.look === "paper" ? { look: "paper" } : {}),
    place: s.place,
    ...(s.place === "assembly" ? { product: s.product } : {}),
    ...(s.things.some((t) => t.does === "turn") ? { alive: true } : {}),
    mood: s.mood,
    ...(s.place === "room" && s.room
      ? {
          room: {
            ...s.room,
            along: s.room.along.flatMap((t) => {
              const c = cast.get(thingKey(t));
              return c ? [{ id: t.id, model: c.model, front: c.front, [c.tall ? "tall" : "long"]: c.metres, wall: t.wall, hangs: t.hangs, count: t.count }] : [];
            }),
            // Its shelves are filled alike in every shot, whoever is in it.
            seed: [...roomKey(s.room)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 1_000_003, 7),
          },
        }
      : {}),
    ...(s.place === "open" ? { ground: s.ground ?? "concrete" } : {}),
    ...(s.place === "air" ? { weather: cold ? "overcast" : "golden" } : {}),
    things,
    people: s.people.map((p) => ({
      cast: p.who,
      look: p.look,
      ...(people.has(personKey(p)) ? { file: people.get(personKey(p)) } : {}),
      pose: p.pose,
      face: p.face,
      // Furniture of the place is known to the engine by its name; a thing must have a model.
      ...(p.beside && (ids.has(p.beside) || !s.things.some((t) => t.id === p.beside)) ? { beside: p.beside } : {}),
      ...(p.faces && (ids.has(p.faces) || !s.things.some((t) => t.id === p.faces)) ? { faces: p.faces } : {}),
    })),
    ...(s.place === "model" && s.glow && ids.has(s.glow) ? { glow: s.glow } : {}),
    camera: { ...s.camera, on: s.camera.on, to: s.camera.to && ids.has(s.camera.to) ? s.camera.to : undefined, ...(o.space ? { space: o.space } : {}) },
    frames: o.frames,
    fps: o.fps,
    width: o.width,
    height: o.height,
    seed: o.seed,
  };
}

/** What a finished scene is judged on, and what each part counts for: 100 in all. */
export const SCENE_WEIGHTS = { modelling: 14, materials: 14, lighting: 20, camera: 14, environment: 10, storytelling: 14, rendering: 7, compositing: 5, technical: 2 } as const;
export type SceneScores = Record<keyof typeof SCENE_WEIGHTS, number>;

const mark = (what: string) => z.number().describe(`0 to 10: ${what}`);
export const SceneJudgeLlm = z.object({
  seen: z.string().describe("One sentence: what a viewer sees, before thinking about what was asked for"),
  scores: z.object({
    modelling: mark("things and people have the right shapes, detailed enough for how close the camera is, to scale with each other; a pose and a face read at once as somebody's"),
    materials: mark("surfaces are convincing for the look your instructions describe"),
    lighting: mark("the subject stands out, light has a direction and a reason, nothing important is lost"),
    camera: mark("framing, height, lens and the camera's move serve the point; nothing is cut off or in the way"),
    environment: mark("the place is believable and belongs to the story"),
    storytelling: mark("somebody hearing the narration sees at once what it is about"),
    rendering: mark("clean picture; ignore the grain of these quick test pictures"),
    compositing: mark("colour, contrast and haze hold the picture together"),
  }),
  problems: z.array(z.object({
    severity: z.enum(["block", "warn"]).describe("block: it would mislead a viewer or look broken; warn: it could be better"),
    problem: z.string(),
  })),
  better: StagedLlm.nullable().describe("When a changed description would clearly fix a problem: the whole new description; otherwise null"),
  recast: z.array(z.string()).describe("Ids of things whose model is wrong for the job, so another is looked for; otherwise empty"),
});
export type SceneJudge = z.infer<typeof SceneJudgeLlm>;

/** Somebody made for the film, looked at before they are in any scene. */
export const PeopleJudgeLlm = z.object({
  people: z.array(z.object({
    who: z.string(),
    verdict: z.enum(["good", "passable", "bad"]).describe("good: a viewer would take them for somebody of this age, job and time. passable: something is off, but in a scene most viewers wouldn't notice. bad: broken, or plainly somebody else than was asked for"),
    problem: z.string().describe("What is wrong, in a few words; empty when good"),
    look: LookLlm.nullable().describe("When not good: the look to try instead, changed where the problem is. Null to try another face with the same look"),
  })),
});
export type { Look };

export interface Finding {
  level: "stop" | "fix" | "note";
  what: string;
  why: string;
}

/** 0 to 10. The technical part is measured by the engine's own checks (scenes3d/studio/check.py), never judged. */
export function sceneScore(scores: SceneJudge["scores"], findings: Finding[]): { total: number; parts: SceneScores } {
  const faults = findings.filter((f) => f.level !== "note").length;
  const clamp = (v: number) => Math.max(0, Math.min(10, v));
  const parts: SceneScores = { ...scores, technical: clamp(10 - 3 * faults) };
  let sum = 0;
  for (const [k, w] of Object.entries(SCENE_WEIGHTS) as [keyof SceneScores, number][]) sum += (parts[k] = clamp(parts[k])) * w;
  return { total: Math.round(sum / 10) / 10, parts };
}
