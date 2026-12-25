// The last step: the finished film goes up to YouTube, then its Shorts. All are private with a
// publish time in the next free weekly slot (README, "When to publish"). It uploads only a film
// that passed the final check and wasn't kept back, and never the same film twice.
import fs from "node:fs";
import { signInExpired, type Publisher } from "../adapters/youtube";
import type { Config } from "../core/config";
import { log } from "../core/log";
import { piece, progress } from "../core/progress";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import { slotText, videoSlots } from "../core/schedule";
import { madeShorts, SHORT_NUMBERS, shortRecord, shortsText } from "../core/shorts";
import { VideoStore } from "../core/store";
import { checkPublished, publish, publishShort, RECORDS } from "../ops";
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
      return JSON.stringify([config.publish.auto, isHeld(store), c?.upload ?? false, c?.hash ?? null, store.has("publish.json"), ...SHORT_NUMBERS.map((n) => store.has(shortRecord(n)))]);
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
  const shorts = madeShorts(store).filter((n) => n <= schedule.shorts.length || store.has(shortRecord(n)));
  if (!youtube) {
    const s = videoSlots(ctx.dataRoot, store.id, schedule);
    return { status: "done", message: `demo: nothing was sent. A real film would go public ${say(s.video)}${shorts.length ? `, and ${shortsText(shorts.map((n) => say(s.shorts[n - 1]!)))}` : ""}` };
  }
  const to = youtube(ctx.dataRoot);
  if (!to) return { status: "waiting", message: SIGN_IN };
  try {
    // Dates changed in Studio count too, so two videos never share a slot.
    await checkPublished(ctx.dataRoot, scheduled(ctx), to).catch((e) => {
      if (signInExpired(e)) throw e;
      log.warn(`couldn't check the dates on YouTube (${(e as Error).message}); using the ones saved here`);
    });
    const parts = 1 + shorts.length;
    if (!store.has("publish.json")) {
      piece(0, parts);
      await publish(ctx, { at: videoSlots(ctx.dataRoot, store.id, schedule).video, thumbnail: 1, dryRun: false, to, onProgress: progress });
    }
    for (const [i, n] of shorts.entries()) {
      if (store.has(shortRecord(n))) continue;
      piece(i + 1, parts);
      await publishShort(ctx, n, { at: videoSlots(ctx.dataRoot, store.id, schedule).shorts[n - 1]!, dryRun: false, to, onProgress: progress });
    }
  } catch (e) {
    if (signInExpired(e)) return { status: "waiting", message: SIGN_IN };
    throw e;
  }
  const when = (file: string) => say(store.read(file, PublishRecordSchema).publishAt);
  return { status: "done", message: `private on YouTube. The film goes public ${when("publish.json")}${shorts.length ? `; ${shortsText(shorts.map((n) => when(shortRecord(n))))}` : ""}` };
}

/** Videos on the channel whose date is still ahead. */
function scheduled(ctx: StageContext): string[] {
  return VideoStore.list(ctx.dataRoot).map((id) => new VideoStore(ctx.dataRoot, id)).filter((s) => RECORDS.some(({ file: f }) => s.has(f) && Date.parse(s.read(f, PublishRecordSchema).publishAt) > Date.now())).map((s) => s.id);
}
