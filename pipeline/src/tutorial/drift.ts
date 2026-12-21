// The drift detector (plan: Tutorial pipeline, step 7). Replays a tutorial's codified steps; if the
// tool has changed underneath it, writes a report naming the broken step and the plan's fixed
// response order. Run it weekly (e.g. from Windows Task Scheduler): npm run pipe -- drift --tutorial
import fs from "node:fs";
import type { Config } from "../core/config";
import type { VideoStore } from "../core/store";
import { PublishRecordSchema } from "../schemas";
import { checkVerify, describe, openBrowser, perform, profileDirFor } from "./browser";
import { CodifiedSchema } from "./schemas";

export async function driftCheck(store: VideoStore, dataRoot: string, config: Config) {
  if (!store.has("codified.json")) return null;
  const c = store.read("codified.json", CodifiedSchema);
  const { context, page } = await openBrowser({ profileDir: profileDirFor(dataRoot, c.tool), headless: true, allowedDomains: c.allowedDomains, maskSelectors: [], maskPatterns: [] });
  let failedAt: string | null = null;
  let error = "";
  let verify: { type: string; value: string; ok: boolean }[] = [];
  try {
    await page.goto(c.startUrl, { waitUntil: "domcontentloaded" });
    outer: for (const [i, s] of c.steps.entries()) {
      for (const a of s.actions) {
        try {
          await perform(page, a, { human: false, riskyPattern: null, allowedDomains: c.allowedDomains });
        } catch (e) {
          failedAt = `step ${i + 1} "${s.title}", ${a.action} ${describe(a.target)}`;
          error = (e as Error).message.split("\n")[0]!;
          break outer;
        }
      }
    }
    if (!failedAt) {
      await page.waitForTimeout(500);
      verify = await checkVerify(page, c.verify);
      const bad = verify.filter((v) => !v.ok);
      if (bad.length) failedAt = `the end result (${bad.map((v) => `${v.type} "${v.value}"`).join(", ")})`;
    }
    if (failedAt) await page.screenshot({ path: store.path("drift-failure.png") }).catch(() => undefined);
  } finally {
    await context.close();
  }
  const date = new Date().toISOString().slice(0, 10);
  const row = { date, ok: !failedAt, failedAt, error };
  fs.appendFileSync(store.path("drift.jsonl"), JSON.stringify(row) + "\n");
  if (!failedAt) return { ok: true as const, failedAt: null, report: null };

  const pub = store.has("publish.json") ? PublishRecordSchema.parse(store.readJson("publish.json")) : null;
  const report = [
    `# Drift: ${c.tool} changed (${date})`,
    "",
    `${pub ? `Video: ${pub.url} · ` : ""}Broke at ${failedAt}${error ? `: ${error}` : ""}. Screenshot: drift-failure.png`,
    "",
    "Respond in this order (plan: Tutorial pipeline, drift detector), stopping when the video is accurate again:",
    "",
    "1. **Correct the description**: add a dated note on what changed and the new way to do it.",
    "2. **Pin a comment** explaining the change, so viewers stuck on that step see it first.",
    "3. **Trim the outdated section in Studio** (Editor → Trim), which keeps the URL, views and comments.",
    "4. **Only then re-record**: `npm run pipe -- new --tutorial ...` with the version or year in the title, and link the old and new videos both ways.",
    "",
    "Unlist the video only if it actively misleads. Change a title's year only after a re-run passes.",
    "",
  ].join("\n");
  store.writeText("drift.md", report);
  return { ok: false as const, failedAt, report: store.path("drift.md") };
}
