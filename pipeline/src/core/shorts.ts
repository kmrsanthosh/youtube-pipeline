// Where a film's Shorts live, and whether it gets any. The first keeps the plain folder, so films made when
// there was only one still work.
import fs from "node:fs";
import type { Config } from "./config";
import type { VideoStore } from "./store";

export const MAX_SHORTS = 3;
export const SHORT_NUMBERS = Array.from({ length: MAX_SHORTS }, (_, i) => i + 1);

export const shortDir = (n: number) => (n === 1 ? "shorts" : `shorts/${n}`);
export const shortFile = (n: number) => `${shortDir(n)}/shorts.json`;
export const shortRecord = (n: number) => `${shortDir(n)}/publish.json`;

/** The numbers of the Shorts this film has. */
export const madeShorts = (store: { has: (rel: string) => boolean }): number[] => SHORT_NUMBERS.filter((n) => store.has(shortFile(n)));

/** A file, not part of state.json, so it can be set while a run is writing there. */
const OFF = "no-shorts";
/** You switched Shorts off for this film. */
export const shortsOff = (store: Pick<VideoStore, "has">): boolean => store.has(OFF);
export function setShortsOff(store: VideoStore, off: boolean): void {
  if (off) store.writeText(OFF, "This film gets no Shorts.\n");
  else fs.rmSync(store.path(OFF), { force: true });
}

/** A project that is Shorts and nothing else, with no long film: how many. Null for a film. */
export const onlyShorts = (store: Pick<VideoStore, "state">): number | null => store.state().shortsOnly ?? null;

/** How many Shorts this project should have: one for each weekly slot, unless they are off or it is Shorts only. */
export const shortsWanted = (store: VideoStore, config: Config): number => onlyShorts(store) ?? (shortsOff(store) ? 0 : config.publish.schedule.shorts.length);

/** "its Short Friday" or "its Shorts Tuesday and Friday". */
export const shortsText = (times: string[]) => (times.length === 1 ? `its Short ${times[0]}` : `its Shorts ${times.slice(0, -1).join(", ")} and ${times.at(-1)}`);

/** Shorts you deleted on YouTube, put aside so that new ones can take their place: only when you ask for them. Says which. */
export function retireDeleted(store: VideoStore): number[] {
  const gone = SHORT_NUMBERS.filter((n) => store.has(shortRecord(n)) && store.readJson<{ gone?: boolean }>(shortRecord(n)).gone);
  for (const n of gone) {
    for (const file of [shortRecord(n), shortFile(n)]) if (store.has(file)) fs.renameSync(store.path(file), store.path(file.replace(/\.json$/, ".deleted.json")));
  }
  return gone;
}
