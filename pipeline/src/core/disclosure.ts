// The AI disclosure lines from the channel bible, true for the film they go with: `{review}` becomes
// what a person really did, so a film that approved itself never says a human approved it.
import type { Bible } from "./config";
import type { VideoState } from "./store";

const REVIEW = ["review_film", "review_script", "review_none"];

export function disclosure(bible: Pick<Bible, "disclosure">, key: string, { approvals }: Pick<VideoState, "approvals">): string {
  const byHuman = (checkpoint: "B" | "C") => approvals[checkpoint]?.mode === "manual";
  const review = REVIEW[byHuman("C") ? 0 : byHuman("B") ? 1 : 2]!;
  return (bible.disclosure[key] ?? "").replaceAll("{review}", bible.disclosure[review] ?? "");
}

/** The lines meant to be used, without the ones that only fill in `{review}`. */
export const disclosureKeys = (bible: Pick<Bible, "disclosure">): string[] => Object.keys(bible.disclosure).filter((k) => !REVIEW.includes(k));
