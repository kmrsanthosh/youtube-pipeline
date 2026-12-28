// The last step: the finished film goes up to YouTube, then its Shorts. All are private with a
// publish time in the next free weekly slot (README, "When to publish"). It uploads only a film
// that passed the final check and wasn't kept back, and never the same film twice, not even one you
// deleted on YouTube. Shorts with no film go up by themselves in the same way.
import fs from "node:fs";
import { signInExpired, type Publisher } from "../adapters/youtube";
import type { Config } from "../core/config";
import { log } from "../core/log";
import { piece, progress } from "../core/progress";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import { slotText, videoSlots } from "../core/schedule";
import { madeShorts, onlyShorts, SHORT_NUMBERS, shortRecord, shortsOff, shortsText } from "../core/shorts";
import { VideoStore } from "../core/store";
import { atYouTube } from "../core/turns";
import { publish, publishShort, syncPublished } from "../ops";
import { PublishRecordSchema } from "../schemas";

/** A file, not part of state.json, so it can be set while a run is writing there. */
const HOLD = "keep-back";
export const isHeld = (store: VideoStore) => store.has(HOLD);
export function setHeld(store: VideoStore, held: boolean): void {
  if (held) store.writeText(HOLD, "This film doesn't upload by itself.\n");
  else fs.rmSync(store.path(HOLD), { force: true });
}

/** Whether this film uploads by itself, or will once it passes the final check. One approved without saying so waits for you. */
export function uploadsItself(store: VideoStore, config: Config): boolean {
  const c = store.state().approvals.C;
  return config.publish.auto && !isHeld(store) && (!c || c.upload === true);
}

const SIGN_IN = "Sign in to YouTube once; then it uploads by itself.";

/** `youtube`: null when nobody is signed in; left out in the demo and tests, where nothing is ever sent. */
export function makeUploadStage(youtube?: (dataRoot: string) => Publisher | null): Stage {
  return {
    name: "upload",
    inputs: () => [],
    outputs: [],
    prompts: [],
    extraHash: ({ store, config }) => {
      const c = store.state().approvals.C;
      return JSON.stringify([config.publish.auto, isHeld(store), c?.upload ?? false, c?.hash ?? null, store.has("publish.json"), ...SHORT_NUMBERS.map((n) => store.has(shortRecord(n))), ...(shortsOff(store) ? ["no Shorts"] : [])]);
    },
    run: (ctx) => upload(ctx, youtube),
  };
}

async function upload(ctx: StageContext, youtube?: (dataRoot: string) => Publisher | null): Promise<StageOutcome> {
  const { store, config } = ctx;
  if (!uploadsItself(store, config)) return { status: "done", message: "not uploaded by itself: upload it when you're ready" };
  const { schedule } = config.publish;
  const say = slotText;
  // A Short beyond the weekly slots stays here unless you upload it.
  const alone = onlyShorts(store) !== null;
  const shorts = madeShorts(store).filter((n) => store.has(shortRecord(n)) || (alone ? n <= onlyShorts(store)! : n <= schedule.shorts.length && !shortsOff(store)));
  if (!youtube) {
    const s = videoSlots(ctx.dataRoot, store.id, schedule);
    return { status: "done", message: `demo: nothing was sent. ${alone ? "Real Shorts" : "A real film"} would go public ${[...(alone ? [] : [say(s.video)]), ...(shorts.length ? [(alone ? (t: string[]) => t.join(" and ") : shortsText)(shorts.map((n) => say(s.shorts[n - 1]!)))] : [])].join(", and ")}` };
  }
  const to = youtube(ctx.dataRoot);
  if (!to) return { status: "waiting", message: SIGN_IN };
  return atYouTube(() => send(ctx, to, shorts, alone));
}

/** One film at a time, from choosing its slots to the last Short: two at once would choose the same Sunday. */
async function send(ctx: StageContext, to: Publisher, shorts: number[], alone: boolean): Promise<StageOutcome> {
  const { store, config: { publish: { schedule } } } = ctx;
  const gone = (file: string) => store.has(file) && store.read(file, PublishRecordSchema).gone === true;
  const say = slotText;
  try {
    // Dates changed in Studio count too, so two videos never share a slot; and one you uploaded by hand isn't sent again.
    await syncPublished(ctx.dataRoot, to).catch((e) => {
      if (signInExpired(e)) throw e;
      log.warn(`couldn't check the dates on YouTube (${(e as Error).message}); using the ones saved here`);
    });
    if (!alone && gone("publish.json")) return { status: "done", message: "the film was deleted on YouTube, so nothing is uploaded by itself any more" };
    const parts = (alone ? 0 : 1) + shorts.length;
    if (!alone && !store.has("publish.json")) {
      piece(0, parts);
      await publish(ctx, { at: videoSlots(ctx.dataRoot, store.id, schedule).video, thumbnail: 1, dryRun: false, to, onProgress: progress });
    }
    for (const [i, n] of shorts.entries()) {
      if (store.has(shortRecord(n))) continue;
      piece(parts - shorts.length + i, parts);
      await publishShort(ctx, n, { at: videoSlots(ctx.dataRoot, store.id, schedule).shorts[n - 1]!, dryRun: false, to, onProgress: progress });
    }
  } catch (e) {
    if (signInExpired(e)) return { status: "waiting", message: SIGN_IN };
    throw e;
  }
  const recs = [...(alone ? [] : [{ n: 0, file: "publish.json" }]), ...shorts.map((n) => ({ n, file: shortRecord(n) }))].map((x) => ({ ...x, rec: store.read(x.file, PublishRecordSchema) }));
  const there = recs.filter((x) => !x.rec.gone);
  // What went public before is only named by when it did.
  const line = (x: (typeof recs)[number]) => `${x.n ? `Short ${x.n}` : "The film"} ${x.rec.public ? "went" : "goes"} public ${say(x.rec.publishAt)}`;
  if (there.some((x) => x.rec.public) || there.length < recs.length || alone) return { status: "done", message: [`on YouTube. ${there.map(line).join("; ")}`, ...recs.filter((x) => x.rec.gone).map((x) => `Short ${x.n} was deleted there`)].join("; ") };
  return { status: "done", message: `private on YouTube. The film goes public ${say(there[0]!.rec.publishAt)}${shorts.length ? `; ${shortsText(there.slice(1).map((x) => say(x.rec.publishAt)))}` : ""}` };
}
