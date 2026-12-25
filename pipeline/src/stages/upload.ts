// The last step: the film you approved goes up to YouTube, then its Short. Both are private with a
// publish time in the next free weekly slot (README, "When to publish"). It uploads only what a
// person approved for uploading, and never the same film twice.
import { signInExpired, type Publisher } from "../adapters/youtube";
import type { Config } from "../core/config";
import { log } from "../core/log";
import { piece, progress } from "../core/progress";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import { slotText, videoSlots } from "../core/schedule";
import { VideoStore, type VideoState } from "../core/store";
import { checkPublished, publish, publishShort } from "../ops";
import { PublishRecordSchema } from "../schemas";

/** Whether this film uploads by itself, or will once you approve it. One approved without saying so waits for you. */
export const uploadsItself = (state: Pick<VideoState, "approvals">, config: Config): boolean => config.publish.auto && (state.approvals.C ? state.approvals.C.upload === true : config.checkpoints.C === "manual");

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
      return JSON.stringify([config.publish.auto, c?.upload ?? false, c?.hash ?? null, store.has("publish.json"), store.has("shorts/publish.json")]);
    },
    run: (ctx) => upload(ctx, youtube),
  };
}

async function upload(ctx: StageContext, youtube?: (dataRoot: string) => Publisher | null): Promise<StageOutcome> {
  const { store, config } = ctx;
  if (!uploadsItself(store.state(), config)) return { status: "done", message: "not uploaded by itself: upload it when you're ready" };
  const { schedule } = config.publish;
  const say = slotText;
  const hasShort = store.has("shorts/shorts.json");
  if (!youtube) {
    const s = videoSlots(ctx.dataRoot, store.id, schedule);
    return { status: "done", message: `demo: nothing was sent. A real film would go public ${say(s.video)}${hasShort ? `, and its Short ${say(s.short)}` : ""}` };
  }
  const to = youtube(ctx.dataRoot);
  if (!to) return { status: "waiting", message: SIGN_IN };
  try {
    // Dates changed in Studio count too, so two videos never share a slot.
    await checkPublished(ctx.dataRoot, scheduled(ctx), to).catch((e) => {
      if (signInExpired(e)) throw e;
      log.warn(`couldn't check the dates on YouTube (${(e as Error).message}); using the ones saved here`);
    });
    const parts = hasShort ? 2 : 1;
    if (!store.has("publish.json")) {
      piece(0, parts);
      await publish(ctx, { at: videoSlots(ctx.dataRoot, store.id, schedule).video, thumbnail: 1, dryRun: false, to, onProgress: progress });
    }
    if (hasShort && !store.has("shorts/publish.json")) {
      piece(1, parts);
      await publishShort(ctx, { at: videoSlots(ctx.dataRoot, store.id, schedule).short, dryRun: false, to, onProgress: progress });
    }
  } catch (e) {
    if (signInExpired(e)) return { status: "waiting", message: SIGN_IN };
    throw e;
  }
  const when = (file: string) => say(store.read(file, PublishRecordSchema).publishAt);
  return { status: "done", message: `private on YouTube. The film goes public ${when("publish.json")}${hasShort ? `; its Short ${when("shorts/publish.json")}` : ""}` };
}

/** Videos on the channel whose date is still ahead. */
function scheduled(ctx: StageContext): string[] {
  return VideoStore.list(ctx.dataRoot).map((id) => new VideoStore(ctx.dataRoot, id)).filter((s) => ["publish.json", "shorts/publish.json"].some((f) => s.has(f) && Date.parse(s.read(f, PublishRecordSchema).publishAt) > Date.now())).map((s) => s.id);
}
