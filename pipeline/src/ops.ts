// Phase 3 operations that act outside the video folder or on many videos: publishing, analytics,
// the weekly memo, the appeal kit and the dashboard. The upload stage publishes through here too.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { authedClient, insertParams, plainError, refusedByYouTube, YouTubeAnalytics, YouTubePublisher, type Publisher, type UploadRequest } from "./adapters/youtube";
import { chapterStamp } from "./checks/titles";
import { timedSentences, traceRetention, type RetentionReport } from "./checks/retention";
import type { Config } from "./core/config";
import { disclosure } from "./core/disclosure";
import type { Llm } from "./core/llm-call";
import { log } from "./core/log";
import { channelBrief } from "./core/prompts";
import type { HistoryRow } from "./core/runner";
import { readCosts, type StageContext } from "./core/runner";
import { homeStamp, pendingOf } from "./core/schedule";
import { onlyShorts, SHORT_NUMBERS, shortDir, shortFile, shortRecord } from "./core/shorts";
import { DVIDS_NOTE } from "./adapters/dvids";
import { COVERR_CREDIT } from "./adapters/stock-video";
import { VideoStore } from "./core/store";
import { PackageSchema, PublishRecordSchema, QaSchema, TimingsSchema, type PublishRecord } from "./schemas";
import { writeGuide } from "./stages/owned";
import { bytes, DESCRIPTION_BYTES, fitDescription, fitTags, shortCredits, sourceLines } from "./stages/package";
import { FINAL_FILES, finalFiles } from "./stages/qa";
import { DossierSchema, LedgerSchema, OutlineSchema, ScriptSchema } from "./schemas";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- Publish ----------

/** YouTube refuses a whole upload over one angle bracket. */
const allowed = (s: string) => s.replace(/[<>]/g, "");

/**
 * Uploads once. The marker written first holds the slot, and tells a later try that this one may have
 * reached YouTube before the connection dropped: then the video is looked up, not sent again.
 */
async function uploadOnce(store: VideoStore, record: string, yt: Publisher, req: UploadRequest, onProgress?: (pct: number) => void): Promise<{ videoId: string; publishAt: string }> {
  const marker = pendingOf(record);
  if (store.has(marker)) {
    const before = store.readJson<{ title: string; startedAt: string; publishAt: string }>(marker);
    const found = await yt.findRecent(before.title, before.startedAt).catch((e) => {
      throw plainError(e);
    });
    if (found) {
      log.info(`the earlier upload did reach YouTube (${found}); using it`);
      return { videoId: found, publishAt: before.publishAt };
    }
  }
  store.writeJson(marker, { title: req.title, publishAt: req.publishAt, startedAt: new Date().toISOString() });
  try {
    return { videoId: await yt.upload(req, onProgress), publishAt: req.publishAt };
  } catch (e) {
    if (refusedByYouTube(e)) fs.rmSync(store.path(marker), { force: true });
    throw plainError(e);
  }
}

const logUpload = (onProgress?: (fraction: number) => void) => {
  let last = -10;
  return (pct: number) => {
    onProgress?.(pct / 100);
    if (pct >= last + 10) {
      last = pct;
      log.info(`upload: ${pct}%`);
    }
  };
};

export interface PublishOptions {
  at: string;
  dryRun: boolean;
  /** The channel to upload to; the signed-in one when left out. */
  to?: Publisher;
  onProgress?: (fraction: number) => void;
}

export function buildUpload(store: VideoStore, config: Config, publishAt: string, thumbnail: number) {
  const approval = store.state().approvals.C;
  if (!approval) throw new Error("the final cut isn't approved (checkpoint C)");
  if (approval.hash !== store.hashFiles(FINAL_FILES)) throw new Error("the film has changed since you approved it: watch it again and approve it (checkpoint C)");
  if (store.state().stages.package?.status !== "done") throw new Error("package the video first: npm run pipe -- run <id>");
  const pkg = PackageSchema.parse(store.readJson("package/package.json"));
  const when = new Date(publishAt);
  if (Number.isNaN(when.getTime())) throw new Error(`--at must be a date and time, e.g. 2027-01-08T15:00:00Z (got "${publishAt}")`);
  if (when.getTime() < Date.now() + 15 * 60_000) throw new Error("--at must be at least 15 minutes in the future");
  const thumb = pkg.thumbnails[thumbnail - 1];
  if (!thumb) throw new Error(`--thumbnail must be 1–${pkg.thumbnails.length}`);
  const sources = () => sourceLines(store.read("script.json", ScriptSchema), store.read("dossier.json", DossierSchema)).map(allowed);
  const fit = (s: string) => fitDescription(allowed(s), sources);
  const description = fit(pkg.description);
  // YouTube only says so after the whole film has gone up.
  if (bytes(description) > DESCRIPTION_BYTES) throw new Error(`the description is ${bytes(description).toLocaleString("en-US")} bytes even without its sources, and YouTube allows ${DESCRIPTION_BYTES.toLocaleString("en-US")}: shorten it in package/package.json`);
  const translated = Object.entries(pkg.localizations ?? {}).map(([k, v]) => [k, { title: allowed(v.title), description: fit(v.description) }] as const);
  const fits = translated.filter(([, v]) => bytes(v.description) <= DESCRIPTION_BYTES);
  if (fits.length < translated.length) log.warn(`left out the translation into ${translated.filter((t) => !fits.includes(t)).map(([k]) => k).join(", ")}: its description is too long for YouTube`);
  const req: UploadRequest = {
    file: store.path("final.mp4"),
    title: allowed(pkg.chosen[0]!),
    description,
    tags: pkg.tags,
    categoryId: pkg.categoryId,
    language: pkg.defaultLanguage,
    publishAt: when.toISOString(),
    notifySubscribers: config.publish.notifySubscribers,
    containsSyntheticMedia: pkg.flags.containsSyntheticMedia,
    hasPaidProductPlacement: pkg.flags.hasPaidProductPlacement,
    localizations: Object.fromEntries(fits),
  };
  return { req, pkg, thumbFile: store.path(thumb.file) };
}

export async function publish(ctx: StageContext, opts: PublishOptions & { thumbnail: number }): Promise<PublishRecord | null> {
  const { store, config } = ctx;
  const before = store.has("publish.json") ? store.read("publish.json", PublishRecordSchema) : null;
  if (before && !before.gone && !opts.dryRun) throw new Error(`already uploaded as ${before.url}; change it in Studio`);
  const { req, pkg, thumbFile } = buildUpload(store, config, opts.at, opts.thumbnail);
  if (opts.dryRun) {
    const { media: _m, ...params } = { ...insertParams(req), media: undefined };
    console.log(JSON.stringify(params, null, 2));
    console.log(`\nThen: thumbnails.set (${path.basename(thumbFile)}), captions.insert (package/captions.srt)${pkg.playlistId ? `, playlistItems.insert (${pkg.playlistId})` : ""}.`);
    return null;
  }
  const yt = opts.to ?? new YouTubePublisher(authedClient(ctx.dataRoot));
  const { videoId, publishAt } = await uploadOnce(store, "publish.json", yt, req, logUpload(opts.onProgress));
  const rec: PublishRecord = {
    videoId,
    url: `https://youtu.be/${videoId}`,
    publishAt,
    uploadedAt: new Date().toISOString(),
    title: req.title,
    thumbnail: false,
    captions: false,
    playlist: false,
  };
  // Save the id at once, so a failure below never leads to a second upload.
  store.writeJson("publish.json", rec);
  fs.rmSync(store.path(pendingOf("publish.json")), { force: true });
  const step = async (name: keyof PublishRecord, fn: () => Promise<void>) => {
    try {
      await fn();
      (rec[name] as boolean) = true;
    } catch (e) {
      log.warn(`${name}: ${(e as Error).message} (do it in Studio)`);
    }
    store.writeJson("publish.json", rec);
  };
  await step("thumbnail", () => yt.setThumbnail(videoId, thumbFile));
  await step("captions", () => yt.addCaptions(videoId, store.path("package/captions.srt"), req.language));
  if (pkg.playlistId) await step("playlist", () => yt.addToPlaylist(videoId, pkg.playlistId!));
  // The written guide now embeds the video.
  await writeGuide(ctx, store.read("dossier.json", DossierSchema), store.read("outline.json", OutlineSchema), store.read("script.json", ScriptSchema), pkg);
  return rec;
}

/** Whose pictures and models are in a Short: its own ones, which the film's description doesn't name. */
export function creditsOfShort(store: VideoStore, n: number): string[] {
  const file = `${shortDir(n)}/ledger.json`;
  if (!store.has(file)) return [];
  const { entries } = store.read(file, LedgerSchema);
  const lines = [...new Set(entries.flatMap((e) => (e.attribution ? [`- ${e.attribution}`] : [])))];
  if (entries.some((e) => e.source.startsWith("coverr:"))) lines.push(`- ${COVERR_CREDIT}`);
  if (entries.some((e) => e.source.startsWith("dvids:"))) lines.push(`- ${DVIDS_NOTE}`);
  // The rest of a Short's description is a few lines, so the credits may take most of what YouTube allows.
  const fit = bytes(lines.join("\n")) > DESCRIPTION_BYTES - 1200 ? shortCredits(lines) : lines;
  return fit.length ? ["Credits", ...fit, ""] : [];
}

/** The hashtags in a Short's caption. Topic hashtags stay: they lead to hashtag pages. */
const hashtags = (caption: string) => caption.match(/#[\p{L}\p{N}_]+/gu) ?? [];

/**
 * One YouTube Short (the 30–60 second cut), uploaded private and scheduled like a long video. A film's Short
 * links to the film in its description, so the film must be uploaded first; in Studio you then set the
 * Short's Related video (no API for that). A Short with no film names its sources itself.
 */
export async function publishShort(ctx: StageContext, n: number, opts: PublishOptions): Promise<PublishRecord | null> {
  const { store, config } = ctx;
  const record = shortRecord(n);
  if (!store.has(shortFile(n))) throw new Error(`there is no Short ${n} yet: run the pipeline through the shorts stage`);
  const before = store.has(record) ? store.read(record, PublishRecordSchema) : null;
  if (before && !before.gone && !opts.dryRun) throw new Error(`Short ${n} is already uploaded: ${before.url}`);
  const alone = onlyShorts(store) !== null;
  const long = !alone && store.has("publish.json") ? store.read("publish.json", PublishRecordSchema) : null;
  if (!alone && !long && !opts.dryRun) throw new Error("upload the long video first (the Short links to it): npm run pipe -- publish <id> --at <time>");
  if (long?.gone && !opts.dryRun) throw new Error("the long video is no longer on YouTube, and the Short links to it: upload the long video again first");
  const short = store.readJson<{ title: string; caption: string; segments?: { claims: string[] }[]; lifelike?: boolean; cuts: { youtube: { file: string; seconds: number } } }>(shortFile(n));
  if (short.cuts.youtube.seconds > 60) throw new Error(`the YouTube cut is ${short.cuts.youtube.seconds}s; it must be 60s or less`);
  const tags = hashtags(short.caption);
  if (alone) {
    const ok = store.state().approvals.C;
    if (!ok) throw new Error("the Shorts aren't approved yet (checkpoint C)");
    if (ok.hash !== store.hashFiles(finalFiles(store))) throw new Error("the Shorts have changed since you approved them: watch them again and approve them (checkpoint C)");
  }
  const pkg = alone
    ? { tags: fitTags(tags.map((t) => t.slice(1).replace(/_/g, " "))), categoryId: config.publish.categoryId, defaultLanguage: config.publish.defaultLanguage, flags: { containsSyntheticMedia: false } }
    : store.read("package/package.json", PackageSchema);
  const sources = alone ? ["Sources", ...sourceLines({ paragraphs: short.segments ?? [] }, store.read("dossier.json", DossierSchema)), ""] : [];
  const when = new Date(opts.at);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 15 * 60_000) throw new Error("--at must be a date and time at least 15 minutes in the future");
  const req: UploadRequest = {
    file: store.path(short.cuts.youtube.file),
    title: allowed(short.title),
    // YouTube shows the first three hashtags.
    description: allowed([hashtags(short.caption).reduce((t, h) => t.replace(h, ""), short.caption).trim(), "", ...(alone ? [] : [`The full story: ${long?.url ?? "<long video link>"}`, ""]), ...sources, disclosure(ctx.bible, "description", store.state()), "", ...creditsOfShort(store, n), tags.slice(0, 3).join(" ")].join("\n").trim()),
    tags: pkg.tags.slice(0, 8),
    categoryId: pkg.categoryId,
    language: pkg.defaultLanguage,
    publishAt: when.toISOString(),
    notifySubscribers: false,
    containsSyntheticMedia: pkg.flags.containsSyntheticMedia || short.lifelike === true,
    hasPaidProductPlacement: false,
  };
  if (opts.dryRun) {
    console.log(JSON.stringify({ ...insertParams(req) }, null, 2));
    return null;
  }
  const yt = opts.to ?? new YouTubePublisher(authedClient(ctx.dataRoot));
  const { videoId, publishAt } = await uploadOnce(store, record, yt, req, logUpload(opts.onProgress));
  const rec: PublishRecord = { videoId, url: `https://youtube.com/shorts/${videoId}`, publishAt, uploadedAt: new Date().toISOString(), title: req.title, thumbnail: false, captions: false, playlist: false };
  // Captions are burned into the Short itself, so no caption file is uploaded.
  store.writeJson(record, rec);
  fs.rmSync(store.path(pendingOf(record)), { force: true });
  return rec;
}

/** Every upload a film can have: itself, then its Shorts. */
export const RECORDS = [{ file: "publish.json", short: null }, ...SHORT_NUMBERS.map((n) => ({ file: shortRecord(n), short: n }))];

/** Changes when an uploaded film, or one of its Shorts, goes public. */
export async function reschedule(store: VideoStore, opts: { at: string; short: number | null; to?: Publisher }): Promise<PublishRecord> {
  const file = opts.short ? shortRecord(opts.short) : "publish.json";
  if (!store.has(file)) throw new Error(`${opts.short ? `Short ${opts.short}` : "this video"} isn't uploaded yet`);
  const rec = store.read(file, PublishRecordSchema);
  if (rec.gone) throw new Error("it is no longer on YouTube");
  const when = new Date(opts.at);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 15 * 60_000) throw new Error("pick a time at least 15 minutes from now");
  const publicAt = (f: string) => new Date(store.read(f, PublishRecordSchema).publishAt);
  if (opts.short && store.has("publish.json") && when < publicAt("publish.json")) throw new Error("the Short links to the long video, so it can't go public first");
  const early = opts.short ? undefined : SHORT_NUMBERS.find((n) => store.has(shortRecord(n)) && when > publicAt(shortRecord(n)));
  if (early) throw new Error(`its Short ${early} would go public first and link to a private video: move that Short to a later time, then this`);
  const yt = opts.to ?? new YouTubePublisher(authedClient(store.root));
  await yt.move(rec.videoId, when.toISOString()).catch((e) => {
    throw plainError(e);
  });
  const next: PublishRecord = { ...rec, publishAt: when.toISOString(), problem: null };
  store.writeJson(file, next);
  return next;
}

/** Asks YouTube about uploaded videos and saves what it says: a date changed in Studio, a video now public, a rejection. */
export async function checkPublished(dataRoot: string, ids: string[], to?: Publisher): Promise<{ id: string; short: number | null; record: PublishRecord }[]> {
  const all = ids.flatMap((id) => {
    const store = new VideoStore(dataRoot, id);
    return RECORDS.filter((r) => store.has(r.file)).map(({ file, short }) => ({ id, store, file, short, record: store.read(file, PublishRecordSchema) }));
  });
  if (!all.length) return [];
  const yt = to ?? new YouTubePublisher(authedClient(dataRoot));
  const said = await yt.status(all.map((x) => x.record.videoId)).catch((e) => {
    throw plainError(e);
  });
  return all.map(({ id, store, file, short, record: asked }) => {
    // Read again: an upload may have added to it while YouTube was answering.
    const record = store.read(file, PublishRecordSchema);
    if (record.videoId !== asked.videoId) return { id, short, record };
    const s = said.get(record.videoId);
    const gone = !s || s.upload === "deleted";
    const problem = gone
      ? "It isn't on YouTube any more."
      : s.upload === "rejected" || s.upload === "failed"
        ? `YouTube ${s.upload === "rejected" ? "rejected it" : "couldn't process it"}${s.reason ? ` (${s.reason})` : ""}.`
        : s.privacy === "private" && !s.publishAt
          ? "It is private with no publish date."
          : s.privacy === "unlisted"
            ? "It is unlisted: only people with the link can see it."
            : null;
    const next: PublishRecord = { ...record, publishAt: s?.publishAt ? new Date(s.publishAt).toISOString() : record.publishAt, public: !gone && s!.privacy === "public", gone, problem, checkedAt: new Date().toISOString() };
    store.writeJson(file, next);
    return { id, short, record: next };
  });
}

/**
 * What the channel really holds, asked when the panel or a run starts: every upload on record, and what you uploaded
 * by hand. A finished film or Short with exactly the title of a video on the channel is that video, so it is never sent twice.
 */
export async function syncPublished(dataRoot: string, to?: Publisher): Promise<Awaited<ReturnType<typeof checkPublished>>> {
  const ids = VideoStore.list(dataRoot);
  const stores = ids.map((id) => new VideoStore(dataRoot, id));
  const known = new Set<string>();
  const open: { store: VideoStore; file: string; titles: string[] }[] = [];
  for (const store of stores) {
    for (const { file, short } of RECORDS) {
      const rec = store.has(file) ? store.read(file, PublishRecordSchema) : null;
      if (rec) known.add(rec.videoId);
      if ((rec && !rec.gone) || store.has(pendingOf(file))) continue; // an upload that was cut off is looked up when it is tried again
      const from = short ? shortFile(short) : "package/package.json";
      if (!store.has(from)) continue;
      const made = store.readJson<{ title?: string; chosen?: string[] }>(from);
      open.push({ store, file, titles: (short ? [made.title ?? ""] : (made.chosen ?? [])).map((t) => allowed(t)).filter(Boolean) });
    }
  }
  if (!open.length && !known.size) return [];
  const yt = to ?? new YouTubePublisher(authedClient(dataRoot));
  if (open.length) {
    const there = await yt.latest().catch((e) => {
      throw plainError(e);
    });
    for (const { store, file, titles } of open) {
      const v = there.find((x) => !known.has(x.videoId) && titles.includes(x.title) && x.uploadedAt >= store.state().createdAt);
      if (!v) continue;
      known.add(v.videoId);
      // Its date follows from the check below. What was set by hand is Studio's business.
      const rec: PublishRecord = { videoId: v.videoId, url: file === "publish.json" ? `https://youtu.be/${v.videoId}` : `https://youtube.com/shorts/${v.videoId}`, publishAt: v.uploadedAt, uploadedAt: v.uploadedAt, title: v.title, thumbnail: true, captions: true, playlist: true };
      store.writeJson(file, rec);
      log.info(`found on the channel: "${v.title}" (${rec.url})`);
    }
  }
  return checkPublished(dataRoot, ids, yt);
}

// ---------- Analytics ----------

export async function pullAnalytics(dataRoot: string, ids: string[]): Promise<{ id: string; report: string }[]> {
  const ya = new YouTubeAnalytics(authedClient(dataRoot));
  const today = new Date().toISOString().slice(0, 10);
  const out: { id: string; report: string }[] = [];
  for (const id of ids) {
    const store = new VideoStore(dataRoot, id);
    if (!store.has("publish.json")) continue;
    const pub = PublishRecordSchema.parse(store.readJson("publish.json"));
    const start = pub.publishAt.slice(0, 10);
    if (start > today || pub.gone) continue;
    const stats = await ya.stats(pub.videoId, start, today);
    const curve = await ya.retention(pub.videoId, start, today);
    const terms = await ya.searchTerms(pub.videoId, start, today).catch(() => []); // too few views to report yet
    const timings = TimingsSchema.parse(store.readJson("voice/timings.json"));
    const retention = traceRetention(curve, timings.durationMs + 1500, timedSentences(timings.words));
    store.writeJson(`analytics/${today}.json`, { date: today, stats, curve, retention, terms });
    const report = `${retentionMarkdown(id, pub, stats, retention)}\n\n${searchTermsMarkdown(terms, store.has("package/description.txt") ? `${pub.title} ${store.readText("package/description.txt")}` : pub.title)}`;
    store.writeText("analytics/latest.md", report);
    fs.mkdirSync(path.join(dataRoot, "data"), { recursive: true });
    fs.appendFileSync(path.join(dataRoot, "data", "analytics.jsonl"), JSON.stringify({ id, date: today, ...stats, at30s: retention.at30s }) + "\n");
    out.push({ id, report });
  }
  return out;
}

export function retentionMarkdown(id: string, pub: { title: string; url: string }, stats: { views: number; averageViewPercentage: number; minutesWatched: number }, r: RetentionReport): string {
  const pct = (x: number | null) => (x === null ? "n/a" : `${Math.round(x * 100)}%`);
  return [
    `# ${pub.title}`,
    "",
    `${pub.url} · ${stats.views.toLocaleString("en-US")} views · ${Math.round(stats.averageViewPercentage)}% average viewed · ${Math.round(stats.minutesWatched).toLocaleString("en-US")} minutes watched`,
    "",
    `Still watching at 30 seconds: **${pct(r.at30s)}** · at the end: ${pct(r.atEnd)}`,
    "",
    "## Where viewers left",
    ...(r.drops.length ? r.drops.map((d) => `- ${chapterStamp(d.atMs)} (−${(d.lost * 100).toFixed(1)} pts) [${d.paragraph}] "${d.sentence}"`) : ["- not enough data yet"]),
    "",
    "## Where they rewatched",
    ...(r.holds.length ? r.holds.map((d) => `- ${chapterStamp(d.atMs)} (+${(d.gained * 100).toFixed(1)} pts) [${d.paragraph}] "${d.sentence}"`) : ["- none yet"]),
    "",
    `<!-- ${id} -->`,
  ].join("\n");
}

/** The searches that bring viewers, and which of their words the title and description never use. */
export function searchTermsMarkdown(terms: { term: string; views: number }[], text: string): string {
  const known = new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const missing = (t: string) => (t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((w) => !known.has(w));
  return ["## Searches that found it", ...(terms.length ? terms.slice(0, 15).map((t) => `- "${t.term}": ${t.views} views${missing(t.term).length ? ` (not in the title or description: ${missing(t.term).join(", ")})` : ""}`) : ["- none reported yet"])].join("\n");
}

export async function weeklyMemo(llm: Llm, ctx: Pick<StageContext, "bible" | "dataRoot">, history: HistoryRow[]): Promise<string> {
  const reports = history
    .map((h) => {
      const f = path.join(ctx.dataRoot, "videos", h.id, "analytics", "latest.md");
      return fs.existsSync(f) ? `## ${h.id} (structure ${h.structure}, title shape ${h.titleShape})\n${fs.readFileSync(f, "utf8")}` : null;
    })
    .filter(Boolean);
  if (!reports.length) throw new Error("no analytics yet: publish a video, wait a few days, then run `pipe analytics`");
  const r = await llm.text({
    role: "analyst",
    label: "weekly memo",
    system:
      channelBrief(ctx.bible) +
      "\n\nYou are the channel's analyst. Write a short weekly memo for the creator from the reports below. " +
      "Cover: what the best videos did differently; which story structures, title shapes and openings hold viewers; the script lines where viewers left most and what those lines have in common; and three specific, testable changes for the next scripts or topic choices. " +
      "Say plainly when the data is too thin to conclude anything. Under 600 words, Markdown.",
    input: [{ type: "text", text: reports.join("\n\n") }],
  });
  const today = new Date().toISOString().slice(0, 10);
  const file = path.join(ctx.dataRoot, "data", "memos", `${today}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, r.text);
  return file;
}

// ---------- Appeal kit ----------

const KIT = [
  ["state.json", "Stage history and your approvals (checkpoints B and C), with timestamps"],
  ["edits.jsonl", "Every edit you made to the script, before and after"],
  ["script.draft.json", "The first draft, for comparison with what you approved"],
  ["script.json", "The approved script"],
  ["review.html", "The checkpoint B review page you worked from"],
  ["factcheck.json", "Every fact and policy check result"],
  ["dossier.json", "The research: claims with word-for-word quotes and sources"],
  ["sources", "Saved copies of every source"],
  ["assets/ledger.json", "License record of every visual"],
  ["storyboard/ledger.json", "License record of the pictures put in by repairs"],
  ["voice/ledger.json", "Narration record"],
  ["scenes3d/ledger.json", "Blender scenes (own work) and the licences of the models in them"],
  ["earth/ledger.json", "Google Earth Studio shots"],
  ["sound/ledger.json", "Original score and sound effects (own work)"],
  ["shorts/ledger.json", "Pictures, 3D scenes and models in Short 1"],
  ["shorts/2/ledger.json", "Pictures, 3D scenes and models in Short 2"],
  ["shorts/3/ledger.json", "Pictures, 3D scenes and models in Short 3"],
  ["shorts/facts.json", "Fact and policy check of Short 1"],
  ["shorts/2/facts.json", "Fact and policy check of Short 2"],
  ["shorts/3/facts.json", "Fact and policy check of Short 3"],
  ["qa.md", "Automatic QA report"],
  ["package/description.txt", "Published description with sources and credits"],
  ["publish.json", "Upload record"],
  ["costs.jsonl", "Every model call, showing the AI's role was assistance"],
] as const;

export function appealKit(store: VideoStore): string {
  const dir = path.join(store.root, "appeal", store.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const included: string[] = [];
  for (const [rel, what] of KIT) {
    if (!store.has(rel)) continue;
    fs.cpSync(store.path(rel), path.join(dir, rel), { recursive: true });
    included.push(`- \`${rel}\`: ${what}`);
  }
  const st = store.state();
  // Evidence has to be true: a checkpoint that approved itself is not the creator's approval.
  const by = (a: (typeof st.approvals)[string] | undefined) => (!a ? "n/a" : a.mode === "auto" ? `no, it passed the automatic checks (${a.at})` : `${a.at}${a.override ? ` (override: ${a.override})` : ""}`);
  const edits = store.readJsonl("edits.jsonl").length;
  const sources = store.has("sources.json") ? store.readJson<unknown[]>("sources.json").length : 0;
  fs.writeFileSync(
    path.join(dir, "README.md"),
    [
      `# Evidence of human creative input: ${store.id}`,
      "",
      `Topic: ${st.topic}`,
      "",
      `- Script approved by the creator: ${by(st.approvals.B)}`,
      `- Final cut approved by the creator: ${by(st.approvals.C)}`,
      `- Script edits by the creator: ${edits}`,
      `- Primary and secondary sources saved: ${sources}`,
      "",
      "## Contents",
      ...included,
      "",
      "Appeal within 21 days of a monetization decision. Don't delete, re-upload or disguise videos while it's under review.",
      "",
    ].join("\n"),
  );
  const zip = `${dir}.zip`;
  try {
    fs.rmSync(zip, { force: true });
    // Windows ships bsdtar, which writes zip with -a; a GNU tar earlier on PATH can't.
    const tar = process.platform === "win32" ? path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    execFileSync(tar, ["-a", "-c", "-f", zip, "-C", path.dirname(dir), path.basename(dir)], { windowsHide: true, stdio: "ignore" });
    return zip;
  } catch {
    return dir;
  }
}

// ---------- Dashboard ----------

export function dashboard(dataRoot: string, stageNames: readonly string[]): string {
  const ids = VideoStore.list(dataRoot);
  const analytics = new Map<string, { views: number; averageViewPercentage: number; estimatedRevenue: number | null }>();
  const af = path.join(dataRoot, "data", "analytics.jsonl");
  if (fs.existsSync(af)) for (const l of fs.readFileSync(af, "utf8").split("\n").filter(Boolean)) {
    const r = JSON.parse(l);
    analytics.set(r.id, r);
  }
  let totalCost = 0;
  let totalRevenue = 0;
  const rows = ids.map((id) => {
    const store = new VideoStore(dataRoot, id);
    const st = store.state();
    const cost = readCosts(store.path("costs.jsonl")).reduce((n, r) => n + r.usd, 0);
    totalCost += cost;
    const last = [...stageNames].reverse().find((s) => st.stages[s]);
    const stage = last ? `${last}: ${st.stages[last]!.status}` : "not started";
    const qa = store.has("qa.json") ? (QaSchema.parse(store.readJson("qa.json")).passed ? "passed" : "issues") : "";
    const pub = store.has("publish.json") ? PublishRecordSchema.parse(store.readJson("publish.json")) : null;
    const a = analytics.get(id);
    if (a?.estimatedRevenue) totalRevenue += a.estimatedRevenue;
    return `<tr><td>${esc(id)}<br><span>${esc(st.topic)}</span></td><td>${esc(stage)}</td><td>${qa}</td><td>${pub ? `<a href="${esc(pub.url)}">${esc(homeStamp(pub.publishAt).slice(0, 10))}</a>` : ""}</td><td class="n">${a ? a.views.toLocaleString("en-US") : ""}</td><td class="n">${a ? Math.round(a.averageViewPercentage) + "%" : ""}</td><td class="n">$${cost.toFixed(2)}</td><td class="n">${a?.estimatedRevenue != null ? "$" + a.estimatedRevenue.toFixed(2) : ""}</td></tr>`;
  });
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Pipeline dashboard</title>
<style>body{margin:0;background:#EFE8DB;color:#1C1B19;font:15px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:0 auto;padding:32px 20px}
h1{font:600 30px Georgia,serif;margin:0 0 6px}table{width:100%;border-collapse:collapse;background:#FBF8F2}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #E2D8C6;vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#615C54}td span{color:#615C54;font-size:13px}.n{text-align:right;font-variant-numeric:tabular-nums}
.cards{display:flex;gap:14px;margin:18px 0 26px}.card{background:#FBF8F2;padding:14px 18px;border-radius:6px;min-width:160px}.card b{display:block;font:600 26px Georgia,serif}a{color:#64819A}</style></head>
<body><main><h1>Pipeline dashboard</h1><p>${homeStamp(new Date())} IST · model costs are API-rate estimates when running on a subscription</p>
<div class="cards"><div class="card">Videos<b>${ids.length}</b></div><div class="card">Model cost<b>$${totalCost.toFixed(2)}</b></div><div class="card">Est. revenue<b>$${totalRevenue.toFixed(2)}</b></div></div>
<table><tr><th>Video</th><th>Stage</th><th>QA</th><th>Published</th><th class="n">Views</th><th class="n">Avg viewed</th><th class="n">Cost</th><th class="n">Revenue</th></tr>${rows.join("")}</table></main></body></html>`;
  const file = path.join(dataRoot, "data", "dashboard.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return file;
}
