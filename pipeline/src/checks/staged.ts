// Staged scenes: what the planner may ask Blender for, turned into the description that
// scenes3d/studio/stage.py builds, and how a finished scene is scored.
import { z } from "zod";
import { StagedLlm, type Staged } from "../schemas";

export const MAX_THINGS = 6;
export const MAX_PEOPLE = 4;
const MOST_COPIES = 60;
/** Furniture that places bring along: a thing may stand on it. */
const FURNITURE: Partial<Record<Staged["place"], string[]>> = { studio: ["table"], office: ["desk"], interview: ["table"], boardroom: ["table"], shop: ["counter"], lab: ["bench"], archive: ["table"], home: ["table"], factory: ["bench"], bank: ["counter"], evidence: ["table"] };

/** Why a staged scene can't be built as described, or null. */
export function stagedProblem(s: Staged): string | null {
  const ids = s.things.map((t) => t.id);
  if (!ids.length && !s.people.length) return "needs at least one thing or person";
  if (ids.length > MAX_THINGS) return `at most ${MAX_THINGS} things`;
  if (s.people.length > MAX_PEOPLE) return `at most ${MAX_PEOPLE} people`;
  if (new Set(ids).size !== ids.length) return "every thing needs an id of its own";
  for (const [i, t] of s.things.entries()) {
    const before = ids.slice(0, i);
    if (!t.id.trim() || !t.find.some((f) => f.trim())) return "every thing needs an id and wordings to find it by";
    if (!(t.metres >= 0.01 && t.metres <= 600)) return `${t.id}: ${t.metres} metres is not a real size`;
    if (t.count < 1 || t.count > MOST_COPIES) return `${t.id}: count must be 1 to ${MOST_COPIES}`;
    if (t.on && !before.includes(t.on) && t.on !== "rails" && !FURNITURE[s.place]?.includes(t.on)) return `${t.id} stands on "${t.on}", which is neither an earlier thing nor furniture of the ${s.place}${FURNITURE[s.place] ? ` (${FURNITURE[s.place]!.join(", ")})` : ""}`;
    if (t.beside && !before.includes(t.beside)) return `${t.id} stands beside "${t.beside}", which is not an earlier thing`;
    if (t.does === "fly" && s.place !== "air") return `${t.id} can only fly in the air`;
    if (t.does === "apart" && s.place !== "studio") return `${t.id} can only be shown opened in the studio`;
  }
  if (s.place === "air" && (s.people.length || !s.things.some((t) => t.does === "fly"))) return "in the air there is one thing that flies, and nobody standing";
  const { on, to } = s.camera;
  const one = /^person (\d)$/.exec(on);
  if (one && !s.people[Number(one[1]) - 1]) return `the camera looks at "${on}", and there are ${s.people.length} people`;
  if (!one && on !== "people" && on !== "all" && !ids.includes(on)) return `the camera looks at "${on}", which is not in the scene`;
  if (on === "people" && !s.people.length) return "the camera looks at people, and there are none";
  if (s.camera.shot === "over the shoulder" && s.people.length < 2) return "over the shoulder needs two people";
  if (to && !ids.includes(to)) return `the focus moves to "${to}", which is not in the scene`;
  const lost = s.people.flatMap((p) => [p.beside, p.faces]).find((x) => x && !ids.includes(x) && !FURNITURE[s.place]?.includes(x));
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
export const thingKey = (t: Staged["things"][number]) => [t.id, ...t.find].join("|").toLowerCase().replace(/\s+/g, " ").trim();

export interface SceneOpts {
  frames: number;
  fps: number;
  width: number;
  height: number;
  seed: number;
  /** Room for words on one side of a thumbnail. */
  space?: "left" | "right" | null;
}

/** The description for scenes3d/studio/stage.py. Things without a model are left out; null when the one the shot is about has none. */
export function stageSpec(s: Staged, cast: Map<string, Cast>, o: SceneOpts): Record<string, unknown> | null {
  const there = s.things.filter((t) => cast.has(thingKey(t)));
  const ids = new Set(there.map((t) => t.id));
  const lead = /^(people|person \d)$/.test(s.camera.on) ? null : s.camera.on === "all" ? s.things[0]?.id : s.camera.on;
  if (lead && !ids.has(lead)) return null;
  const things: Record<string, unknown>[] = [];
  for (const t of there) {
    const c = cast.get(thingKey(t))!;
    if (t.on === "rails" && !things.some((x) => x.own === "railway")) things.push({ id: "rails", own: "railway", exact: true });
    things.push({
      id: t.id,
      model: c.model,
      front: c.front,
      [c.tall ? "tall" : "long"]: c.metres,
      turn: t.turn,
      ...(t.on ? { on: ids.has(t.on) || !s.things.some((x) => x.id === t.on) ? t.on : undefined } : {}),
      ...(t.beside && ids.has(t.beside) ? { beside: t.beside, side: t.side } : {}),
      ...(t.count > 1 ? { count: t.count, arrange: t.arrange } : {}),
      ...(t.does !== "nothing" ? { does: t.does } : {}),
    });
  }
  const cold = s.mood === "day" || s.mood === "cold";
  return {
    kind: "scene",
    place: s.place,
    mood: s.mood,
    ...(s.place === "open" ? { ground: s.ground ?? "concrete" } : {}),
    ...(s.place === "air" ? { weather: cold ? "overcast" : "golden" } : {}),
    things,
    people: s.people.map((p) => ({
      cast: p.cast,
      pose: p.pose,
      face: p.face,
      // Furniture of the place is known to the engine by its name; a thing must have a model.
      ...(p.beside && (ids.has(p.beside) || !s.things.some((t) => t.id === p.beside)) ? { beside: p.beside } : {}),
      ...(p.faces && (ids.has(p.faces) || !s.things.some((t) => t.id === p.faces)) ? { faces: p.faces } : {}),
    })),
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
    modelling: mark("things and people have the right shapes, detailed enough for how close the camera is, to scale with each other; a pose and a face look like a real person's"),
    materials: mark("surfaces read as what they are: metal, paint, paper, cloth, skin"),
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
