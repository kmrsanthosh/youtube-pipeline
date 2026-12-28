// The film as it stands now: the planned shots with the repairs on top (storyboard/fixes.json), and the
// licence record of the pictures in it. Everything after the storyboard asks here, so a picture that was
// thrown out is neither shown, nor credited, nor put on a thumbnail.
import { z } from "zod";
import { LedgerSchema, type LedgerEntry, type Shot } from "../schemas";
import type { VideoStore } from "./store";

export const ShotsFile = z.object({ shots: z.array(z.custom<Shot>()) });
export const FIXES = "storyboard/fixes.json";
export const REPAIR_LEDGER = "storyboard/ledger.json";

/** One shot's repairs, applied over the plan. */
export interface ShotFix {
  /** Another shot in its place, with its pictures already found; the other fixes go on top of it. */
  shot?: Shot;
  dropNote?: boolean;
  dropHeading?: boolean;
  dropCaption?: boolean;
  heading?: string;
  drop?: boolean;
}

export const shotFixes = (store: VideoStore): Record<string, ShotFix> => (store.has(FIXES) ? store.readJson<Record<string, ShotFix>>(FIXES) : {});

export const withFix = (s: Shot, f: ShotFix | undefined): Shot => {
  if (!f) return s;
  const base = f.shot ?? s;
  return { ...base, direction: base.direction ?? (s.direction && { ...s.direction, entities: [], intent: "inspect" }), note: f.dropNote ? null : base.note, heading: f.dropHeading ? null : (f.heading ?? base.heading), caption: f.dropCaption ? null : base.caption };
};

/** The shots in the film, repaired. Dropped ones are still here: the renderer lets the shot before run over them. */
export function filmShots(store: VideoStore): Shot[] {
  const fixes = shotFixes(store);
  return store.read("shots.json", ShotsFile).shots.map((s) => settleStaged(store, withFix(s, fixes[s.id])));
}

/** What the 3D stage notes about each scene it made, by shot. */
export interface MadeScene {
  frames: number;
  label: string;
  credit: string;
  score: number | null;
  place: string;
}
/** Looks like something that happened: lifelike people, or a real kind of place. A lone object on a dark stage and a model in white clay don't. */
export const looksReal = (s: MadeScene) => !["studio", "model"].includes(s.place) || s.label === "Reconstruction";
export const SCENES = "scenes3d/scenes.json";
export const madeScenes = (store: VideoStore): Record<string, MadeScene> => (store.has(SCENES) ? store.readJson<Record<string, MadeScene>>(SCENES) : {});

/** A scene that Blender made stands on its own. One it couldn't make is the photograph that was found in case. */
function settleStaged(store: VideoStore, s: Shot): Shot {
  if (s.type !== "staged") return s;
  if (madeScenes(store)[s.id]) return { ...s, assets: [`blender-${s.id}`] };
  const photo = s.assets.find((a) => !a.startsWith("render-"));
  return photo ? { ...s, type: "photo", staged: null, assets: [photo] } : s;
}

const PICTURES = new Set<LedgerEntry["kind"]>(["photo", "stock", "page", "aerial"]);

/** The licence record of every picture, without the ones a repair took out of the film. */
export function pictureLedger(store: VideoStore): LedgerEntry[] {
  const planned = store.read("assets/ledger.json", LedgerSchema).entries;
  if (!store.has("shots.json") || !store.has(REPAIR_LEDGER)) return planned;
  const shown = new Set(filmShots(store).flatMap((s) => s.assets));
  return [...planned, ...store.read(REPAIR_LEDGER, LedgerSchema).entries].filter((e) => !PICTURES.has(e.kind) || shown.has(e.id));
}
