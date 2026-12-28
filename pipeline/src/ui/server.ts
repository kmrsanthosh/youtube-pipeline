// The control panel: `npm run ui` opens a page in your browser for running the pipeline without
// typing commands. Every button runs the same CLI (src/cli.ts) as a background job, so the panel
// and the commands always behave the same way.
//
// Safety: the server listens on 127.0.0.1 only, refuses requests addressed to any other host name
// (so a web page can't reach it through DNS tricks), and every action needs a token that only this
// page receives. Secrets folders and browser profiles are never served.
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";
import { aiFor, aiOf, AIS, choiceOf, isAiChoice, videoLimit } from "../core/ai";
import { loadBible, loadConfig, pipelineRoot } from "../core/config";
import { keyStatus, saveKey } from "../core/env";
import { MARK, WORD } from "../../render/brand";
import { applySettings, badSetting, SETTINGS } from "../core/settings";
import { readLive, readTimings } from "../core/progress";
import { readCosts } from "../core/runner";
import { videoSlots } from "../core/schedule";
import { madeShorts, onlyShorts, setShortsOff, SHORT_NUMBERS, shortDir, shortFile, shortRecord, shortsOff, shortsWanted } from "../core/shorts";
import { OWN_WORK, HAND_SITES, type Wanted, foundFor, keepFound, kindOf, searchesFor } from "../core/wanted";
import { isHeld, setHeld, uploadsItself } from "../stages/upload";
import { VideoStore } from "../core/store";
import { continuesAt, pausedStep, PAUSED_EXIT } from "../core/usage-limit";
import type { PublishRecord } from "../schemas";
import { signedIn, signInExpired } from "../adapters/youtube";
import { syncPublished } from "../ops";
import { STAGE_NAMES, stageNamesOf, TUTORIAL_STAGE_NAMES } from "../pipeline";
import { estimator, filmMinutes, label, nextStep, PHASES, phasesWith, SHORT_MINUTES, SHORTS_PHASES, track, TUTORIAL_PHASES } from "./tracking";

const root = pipelineRoot();
const PORT = Number(process.env.UI_PORT ?? 4321);
const TOKEN = crypto.randomBytes(24).toString("hex");
const TSX = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const CLI = path.join(root, "src", "cli.ts");
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

// ---------- scopes: documentaries or tutorials, real or demo ----------

interface Scope {
  tutorial: boolean;
  demo: boolean;
}
const scopeOf = (q: URLSearchParams): Scope => ({ tutorial: q.get("ch") === "tut", demo: q.get("demo") === "1" });
const dataRootOf = (s: Scope) => path.join(s.demo ? path.join(root, "demo") : root, s.tutorial ? "tutorials" : "");
const relOf = (abs: string) => path.relative(root, abs).replace(/\\/g, "/");

// ---------- jobs: CLI runs started from the panel ----------

const COMMANDS = new Set(["doctor", "scout", "new", "run", "shorts", "approve", "rerun", "retake", "status", "costs", "youtube-auth", "publish", "publish-check", "analytics", "memo", "appeal-kit", "dashboard", "voice-design", "voice-file", "earth", "earth-login", "golden", "eval", "browser-login", "drift"]);
const UNSCOPED = new Set(["doctor", "scout", "voice-design", "eval"]);
const VIDEO_COMMANDS = new Set(["run", "shorts", "approve", "rerun", "retake", "publish", "publish-check", "voice-file", "earth", "appeal-kit", "analytics"]);

interface Job {
  id: string;
  args: string[];
  scope: Scope;
  videoId: string | null;
  title: string;
  /** paused: a usage limit ran out (see "carrying on" below). */
  status: "running" | "done" | "failed" | "stopped" | "paused";
  startedAt: string;
  endedAt: string | null;
  lines: string[];
  child: ChildProcess | null;
}
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

// Kept on disk, so the history and the end of each log survive a restart of the panel.
const JOBS_FILE = path.join(root, "data", "panel", "jobs.json");
const KEPT_LINES = 400;
const jobs: Job[] = loadJobs();

function loadJobs(): Job[] {
  try {
    const saved = JSON.parse(fs.readFileSync(JOBS_FILE, "utf8")) as Job[];
    return saved.map((j) => (j.status === "running" ? { ...j, child: null, status: "stopped", endedAt: j.endedAt ?? null, lines: [...j.lines, "— the panel was closed while this ran —"] } : { ...j, child: null }));
  } catch {
    return [];
  }
}

function saveJobs() {
  try {
    fs.mkdirSync(path.dirname(JOBS_FILE), { recursive: true });
    fs.writeFileSync(`${JOBS_FILE}.tmp`, JSON.stringify(jobs.map(({ child: _, ...j }) => ({ ...j, lines: j.lines.slice(-KEPT_LINES) }))));
    fs.renameSync(`${JOBS_FILE}.tmp`, JOBS_FILE);
  } catch (e) {
    console.error(`Couldn't save the job history: ${(e as Error).message}`);
  }
}

function startJob(args: string[], scope: Scope, title: string): Job {
  const cmd = args[0]!;
  const full = [...args, ...(UNSCOPED.has(cmd) ? [] : [...(scope.demo ? ["--demo"] : []), ...(scope.tutorial ? ["--tutorial"] : [])])];
  const job: Job = {
    id: crypto.randomBytes(6).toString("hex"),
    args: full,
    scope,
    videoId: VIDEO_COMMANDS.has(cmd) ? (args[1] ?? null) : null,
    title,
    status: "running",
    startedAt: new Date().toISOString(),
    endedAt: null,
    lines: [],
    child: null,
  };
  if (job.videoId) {
    const store = new VideoStore(dataRootOf(scope), job.videoId);
    const p = store.exists() ? pausedStep(store.state().stages) : null;
    if (p) resumed.set(store.dir, p.limit.hitAt);
  }
  const child = spawn(process.execPath, [TSX, CLI, ...full], { cwd: root, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" }, windowsHide: true });
  job.child = child;
  let partial = "";
  const onData = (chunk: Buffer) => {
    partial += chunk.toString("utf8");
    const parts = partial.split(/\r?\n/);
    partial = parts.pop() ?? "";
    for (const l of parts) {
      job.lines.push(l.replace(ANSI, ""));
      // A new video says its id first: from then on this job belongs to it.
      if (cmd === "new" && !job.videoId) job.videoId = /^Created (?:tutorial )?(\S+)/.exec(job.lines.at(-1)!)?.[1] ?? null;
    }
    if (job.lines.length > 5000) job.lines.splice(0, job.lines.length - 5000);
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("close", (code) => {
    if (partial) job.lines.push(partial.replace(ANSI, ""));
    if (job.status === "running") job.status = code === 0 ? "done" : code === PAUSED_EXIT ? "paused" : "failed";
    job.endedAt = new Date().toISOString();
    job.child = null;
    holdIfStuck(job);
    saveJobs();
  });
  child.on("error", (e) => {
    job.lines.push(`Could not start: ${e.message}`);
    job.status = "failed";
  });
  jobs.unshift(job);
  // Old finished jobs make room; one that is still running is never dropped.
  for (let i = jobs.length - 1; i >= 0 && jobs.length > 60; i--) if (jobs[i]!.status !== "running") jobs.splice(i, 1);
  saveJobs();
  return job;
}

function stopJob(job: Job) {
  if (!job.child?.pid) return;
  job.status = "stopped";
  job.lines.push("— stopped from the panel —");
  // The CLI runs child processes (ffmpeg, Blender, Claude Code): stop the whole tree.
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(job.child.pid), "/T", "/F"], { windowsHide: true });
  else job.child.kill("SIGTERM");
}

const busy = (scope: Scope, videoId: string) => jobs.find((j) => j.status === "running" && j.videoId === videoId && j.scope.demo === scope.demo && j.scope.tutorial === scope.tutorial);
/** Also true for a run started in a terminal: two runs at once would overwrite each other. */
const working = (scope: Scope, videoId: string) => Boolean(busy(scope, videoId) || readLive(path.join(dataRootOf(scope), "videos", videoId)));
const jobView = (j: Job) => ({ id: j.id, args: j.args, title: j.title, videoId: j.videoId, demo: j.scope.demo, tutorial: j.scope.tutorial, status: j.status, startedAt: j.startedAt, endedAt: j.endedAt, lastLine: j.lines.findLast((l) => l.trim()) ?? "", tail: j.status === "failed" ? j.lines.filter((l) => l.trim()).slice(-8) : [] });

// ---------- carrying on after a usage limit ----------

/** The pause each video was in when a run was started on it here, by its folder. */
const resumed = new Map<string, string>();
const dirOf = (scope: Scope, id: string) => path.join(dataRootOf(scope), "videos", id);

/** Says whether a paused video carries on by itself. False when it isn't paused. */
function setAuto(scope: Scope, id: string, auto: boolean): boolean {
  const store = new VideoStore(dataRootOf(scope), id);
  const p = store.exists() ? pausedStep(store.state().stages) : null;
  if (!p) return false;
  store.updateState((s) => void (s.stages[p.stage]!.limit!.auto = auto));
  return true;
}

/** A run that ended before it got going (stopped by you, or unable to start) is still in the same pause: it waits for you instead of starting again and again. */
function holdIfStuck(job: Job) {
  if (!job.videoId) return;
  const dir = dirOf(job.scope, job.videoId);
  const was = resumed.get(dir);
  resumed.delete(dir);
  try {
    const p = was ? pausedStep(new VideoStore(dataRootOf(job.scope), job.videoId).state().stages) : null;
    if (p && p.limit.hitAt === was) setAuto(job.scope, job.videoId, false);
  } catch (e) {
    console.error(`${job.videoId}: ${(e as Error).message}`);
  }
}

/** Starts every paused video whose limit has reset. It also finds the ones paused while the panel was closed. */
function carryOn() {
  for (const tutorial of [false, true]) {
    const scope: Scope = { tutorial, demo: false };
    for (const id of VideoStore.list(dataRootOf(scope))) {
      try {
        const st = new VideoStore(dataRootOf(scope), id).state();
        const p = pausedStep(st.stages);
        const at = p && continuesAt(p.limit);
        if (!p || at === null || at > Date.now() || working(scope, id)) continue;
        startJob(["run", id, ...(p.limit.until ? ["--until", p.limit.until] : [])], scope, `Continue after the limit: ${st.topic}`);
      } catch (e) {
        console.error(`${id}: ${(e as Error).message}`); // one unreadable video doesn't hold up the others
      }
    }
  }
}

// ---------- what is really on YouTube ----------

/** The answer to the last time YouTube was asked. Until the first one is in, nothing here claims to know what is public. */
interface Asked {
  state: "asking" | "ok" | "unreachable" | "signin";
  /** When YouTube last answered. */
  at: string | null;
  why: string | null;
}
const asked: Record<"doc" | "tut", Asked | null> = { doc: null, tut: null };
const askedOf = (s: Scope) => (s.demo ? null : asked[s.tutorial ? "tut" : "doc"]);

/** Asks YouTube about every upload of both channels: on starting, and every half hour, because Studio can change them at any time. */
async function askYouTube() {
  for (const tutorial of [false, true]) {
    const key = tutorial ? "tut" : "doc";
    const dataRoot = dataRootOf({ tutorial, demo: false });
    if (!signedIn(dataRoot)) {
      asked[key] = null;
      continue;
    }
    if (asked[key]?.state === "asking") continue;
    const at = asked[key]?.at ?? null;
    asked[key] = { state: "asking", at, why: null };
    try {
      await syncPublished(dataRoot);
      asked[key] = { state: "ok", at: new Date().toISOString(), why: null };
    } catch (e) {
      const why = (e as Error).message.split("\n")[0]!.slice(0, 200);
      asked[key] = { state: signInExpired(e) ? "signin" : "unreachable", at, why };
      console.error(`YouTube couldn't be asked what is published: ${why}`);
    }
  }
}

// ---------- reading videos ----------

/** Parsed JSON, read again only when the file changes: the page asks every two seconds. */
const parsed = new Map<string, { at: number; value: unknown }>();
function readOnce<T>(file: string, pick: (raw: never) => T): T | null {
  try {
    const at = fs.statSync(file).mtimeMs;
    const hit = parsed.get(file);
    if (hit?.at === at) return hit.value as T;
    const value = pick(JSON.parse(fs.readFileSync(file, "utf8")) as never);
    parsed.set(file, { at, value });
    return value;
  } catch {
    return null; // not there, or being written
  }
}

function minutesOf(dir: string): { minutes: number; measured: boolean } {
  const config = loadConfig(root);
  const alone = readOnce(path.join(dir, "state.json"), (s: { shortsOnly?: number }) => s.shortsOnly ?? 0);
  if (alone) return { minutes: alone * SHORT_MINUTES, measured: false };
  const voice = readOnce(path.join(dir, "voice", "timings.json"), (t: { durationMs: number }) => t.durationMs);
  const words = readOnce(path.join(dir, "script.json"), (s: { paragraphs: { text: string }[] }) => s.paragraphs.reduce((n, p) => n + p.text.split(/\s+/).length, 0));
  return { minutes: filmMinutes(voice, words, config.script, config.visuals.wordsPerMinute), measured: voice !== null };
}

/** Learns from every timed film in this scope; the demo has its own, because its steps are pretend. */
const estimatorFor = (scope: Scope) => {
  const dataRoot = dataRootOf(scope);
  return estimator(VideoStore.list(dataRoot).map((id) => path.join(dataRoot, "videos", id)).map((dir) => ({ minutes: minutesOf(dir).minutes, timings: readTimings(dir), shorts: madeShorts({ has: (rel) => fs.existsSync(path.join(dir, rel)) }).length })));
};

function summary(scope: Scope, id: string, estimate = estimatorFor(scope)) {
  const store = new VideoStore(dataRootOf(scope), id);
  const config = loadConfig(root);
  const st = store.state();
  const live = readLive(store.dir);
  const ai = aiOf(store, config);
  const cost = readCosts(store.path("costs.jsonl")).reduce((n, c) => n + c.usd, 0);
  const job = busy(scope, id);
  const film = minutesOf(store.dir);
  const uploads = uploadsItself(store, config);
  // A film that waits for you to upload it has no upload step to show.
  const alone = onlyShorts(store);
  const off = !scope.tutorial && shortsOff(store);
  const wanted = scope.tutorial ? 0 : shortsWanted(store, config);
  const names = stageNamesOf(store, scope.tutorial).filter((n) => (n !== "upload" || uploads) && (n !== "shorts" || wanted > 0));
  const t = track({ names, state: st, live, timings: readTimings(store.dir), filmMinutes: film.minutes, shorts: wanted, estimate, auto: (["B", "C"] as const).filter((c) => config.checkpoints[c] === "auto" && (!alone || config.checkpoints.B === "auto")) });
  const published = readOnce(store.path("publish.json"), (x: PublishRecord) => x);
  // Switched off: the ones on YouTube are still there, and the others don't count.
  const shorts = scope.tutorial ? [] : madeShorts(store).filter((n) => !off || store.has(shortRecord(n))).map((n) => ({ n, title: readOnce(store.path(shortFile(n)), (x: { title: string }) => x.title), published: readOnce(store.path(shortRecord(n)), (x: PublishRecord) => x) }));
  const sample = scope.demo && cost > 0;
  const isWorking = Boolean(job || live);
  const at = t.steps.find((s) => s.name === t.at);
  return {
    id,
    limit: videoLimit(config, ai),
    ai: { name: AIS[choiceOf(ai)].name, model: ai.model },
    sample,
    topic: st.topic,
    createdAt: st.createdAt,
    current: at ? { stage: at.name, status: at.status === "next" || at.status === "running" ? "pending" : at.status, message: at.message, limit: at.limit && { ...at.limit, continuesAt: continuesAt(at.limit) } } : null,
    cost,
    running: isWorking,
    /** The panel's own job, which it can stop; a run started in a terminal has none. */
    jobId: job?.id ?? null,
    live: live ? { since: live.since, note: live.note, waiting: live.waiting?.for ?? null } : null,
    film,
    track: { ...t, running: isWorking },
    next: nextStep({ sample, track: t, live: isWorking, published, shorts, hasAnalytics: store.has("analytics/latest.md"), alone: alone !== null, missing: shorts.some((s) => !s.published?.gone) || alone || config.voice.provider === "recorded" ? 0 : wanted }),
    published,
    shorts,
    /** Shorts with no film: how many. Null for a film. */
    alone,
    shortsOff: off,
    /** How many Shorts it has or will have. */
    shortsWanted: wanted,
    phases: phasesWith(scope.tutorial ? TUTORIAL_PHASES : alone ? SHORTS_PHASES : PHASES, names),
    /** It goes to YouTube by itself, now or once it passes the final check. */
    uploads,
    held: isHeld(store),
    thumb: store.has("package/thumbnail-1.png") ? relOf(store.path("package/thumbnail-1.png")) : null,
  };
}

/** What the other channel is up to, for the dot on its switch. */
function glance(scope: Scope) {
  const videos = VideoStore.list(dataRootOf(scope)).map((id) => summary(scope, id));
  return { working: videos.filter((v) => v.running).length, you: videos.filter((v) => v.next.who === "you").length };
}

const FILES: [string, string][] = [
  ["Review page", "review.html"],
  ["Script (editable)", "script.md"],
  ["Spec", "spec.md"],
  ["Research dossier", "dossier.md"],
  ["Outline", "outline.md"],
  ["Teleprompter", "outputs/teleprompter.html"],
  ["Final video", "final.mp4"],
  ["Google Earth steps", "earth/TO-DO.md"],
  ["QA report", "qa.md"],
  ["Pictures to find by hand", "assets/wanted.md"],
  ["Sources list", "outputs/sources.md"],
  ["Description", "package/description.txt"],
  ["Studio checklist", "package/studio-checklist.md"],
  ["Thumbnail 1", "package/thumbnail-1.png"],
  ["Thumbnail 2", "package/thumbnail-2.png"],
  ["Thumbnail 3", "package/thumbnail-3.png"],
  ["Newsletter draft", "owned/newsletter.md"],
  ["Facebook post", "owned/facebook.txt"],
  ["LinkedIn post", "owned/linkedin.txt"],
  ...SHORT_NUMBERS.flatMap((n): [string, string][] => [[`Short ${n}, YouTube`, `${shortDir(n)}/short-youtube.mp4`], [`Short ${n}, TikTok/Facebook`, `${shortDir(n)}/short-long.mp4`]]),
  ["Shorts posting notes", "shorts/posting.md"],
  ["Analytics", "analytics/latest.md"],
];

/** Model use by the step that asked for it ("script.draft (revision 1)" belongs to script). */
function costsByStep(file: string): { step: string; usd: number }[] {
  const by = new Map<string, number>();
  for (const c of readCosts(file)) {
    const step = /^[a-z0-9]+/i.exec(c.label)?.[0] ?? c.label;
    by.set(step, (by.get(step) ?? 0) + c.usd);
  }
  return [...by].map(([step, usd]) => ({ step, usd })).sort((a, b) => b.usd - a.usd);
}

function detail(scope: Scope, id: string) {
  const store = new VideoStore(dataRootOf(scope), id);
  const st = store.state();
  const files = FILES.filter(([, f]) => store.has(f)).map(([label, f]) => ({ label, path: relOf(store.path(f)) }));
  let paragraphs: { id: string; preview: string }[] = [];
  try {
    const script = JSON.parse(fs.readFileSync(store.path("script.json"), "utf8")) as { paragraphs: { id: string; text: string }[] };
    paragraphs = script.paragraphs.map((p) => ({ id: p.id, preview: p.text.slice(0, 110) }));
  } catch {
    /* no script yet */
  }
  return {
    ...summary(scope, id),
    angle: st.angleHint,
    files,
    folder: store.dir,
    paragraphs,
    qa: readOnce(store.path("qa.json"), (x: { checks: { name: string; ok: boolean; detail: string; severity: string }[] }) => x.checks),
    repairs: readOnce(store.path("storyboard/repairs.json"), (x: { fixed: { shot: string; atMs: number; problem: string; fix: string }[] }) => x.fixed) ?? [],
    wanted: wantedOf(store).map((w) => ({ ...w, found: foundFor(w, libraryDirs().photos, libraryDirs().footage), searches: searchesFor(w) })),
    sites: [...Object.entries(HAND_SITES).map(([id, s]) => ({ id, name: s.name })), { id: OWN_WORK, name: "My own work" }],
    issues: readOnce(store.path("factcheck.json"), (x: { issues: { paragraph: string | null; type: string; detail: string; severity: string }[] }) => x.issues) ?? [],
    notes: st.notes,
    approvals: st.approvals,
    costs: costsByStep(store.path("costs.jsonl")),
    slots: videoSlots(dataRootOf(scope), id, loadConfig(root).publish.schedule),
  };
}

const wantedOf = (store: { path(rel: string): string }): Wanted[] => readOnce(store.path("assets/wanted.json"), (x: Wanted[]) => x) ?? [];
const libraryDirs = () => {
  const { photosDir, footageDir } = loadConfig(root).assets;
  return { photos: path.join(root, photosDir), footage: path.join(root, footageDir) };
};

// ---------- the channel's mark, from the same numbers the films use ----------

const shapes = `<rect x="${MARK.left}" y="${MARK.top}" width="${MARK.pillar.w}" height="${MARK.pillar.h}" fill="#fff"/><rect x="${MARK.right}" y="${MARK.top}" width="${MARK.pillar.w}" height="${MARK.pillar.h}" fill="#fff"/><circle cx="${MARK.coin.x}" cy="${MARK.coin.y}" r="${MARK.coin.r}" fill="#F07A3A"/>`;
const MARK_SVG = `<svg viewBox="180 160 640 680" aria-hidden="true">${shapes}</svg>`;
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" rx="180"/>${shapes}</svg>`;
const WORD_SVG = `<svg viewBox="${WORD.box.join(" ")}" role="img" aria-label="${loadBible(root, "documentary").name}"><path d="${WORD.d}" fill="currentColor"/></svg>`;

// ---------- HTTP ----------

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".srt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".woff2": "font/woff2",
};

function safeFile(rel: string): string | null {
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  const r = relOf(abs);
  if (/(^|\/)node_modules(\/|$)/.test(r) || /(^|\/)data\/(secrets|browser)(\/|$)/.test(r) || /(^|\/)\.env/.test(r)) return null;
  return fs.existsSync(abs) && fs.statSync(abs).isFile() ? abs : null;
}

/** Unlike pipe(), closes the file when the browser stops loading it part way, as it does with every video. */
const stream = (file: fs.ReadStream, res: http.ServerResponse) => pipeline(file, res, () => {});

function sendFile(req: http.IncomingMessage, res: http.ServerResponse, abs: string) {
  const size = fs.statSync(abs).size;
  const type = TYPES[path.extname(abs).toLowerCase()] ?? "application/octet-stream";
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start < 0) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Cache-Control": "no-store" });
    stream(fs.createReadStream(abs, { start, end }), res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Cache-Control": "no-store" });
  stream(fs.createReadStream(abs), res);
}

const json = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

async function body(req: http.IncomingMessage, limit = 2_000_000): Promise<string> {
  let n = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    n += (c as Buffer).length;
    if (n > limit) throw new Error("request too large");
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function openLocal(target: string) {
  if (process.platform === "win32") {
    if (fs.statSync(target).isDirectory()) spawn("explorer.exe", [target], { detached: true, stdio: "ignore" }).unref();
    else spawn("notepad.exe", [target], { detached: true, stdio: "ignore" }).unref();
  } else spawn(process.platform === "darwin" ? "open" : "xdg-open", [target], { detached: true, stdio: "ignore" }).unref();
}

/** What a new film can be made with; the default first. */
function aiChoices() {
  const config = loadConfig(root);
  const usual = choiceOf(config.llm.default);
  return (Object.keys(AIS) as (keyof typeof AIS)[]).map((id) => ({ id, name: AIS[id].name, model: aiFor(config, id).model, usual: id === usual })).sort((a, b) => Number(b.usual) - Number(a.usual));
}

function voiceInfo() {
  const config = loadConfig(root);
  const lastFile = path.join(root, "data", "voice-design", "last.json");
  const last = fs.existsSync(lastFile) ? (JSON.parse(fs.readFileSync(lastFile, "utf8")) as { description: string; previews: { file: string }[] }) : null;
  return {
    llm: { choice: choiceOf(config.llm.default), held: config.llm.codex.maxEffort === "max" ? null : config.llm.codex.maxEffort },
    provider: config.voice.provider,
    model: config.voice.elevenlabs.modelId,
    voiceId: config.voice.elevenlabs.voiceId,
    keys: keyStatus(),
    hasElevenKey: keyStatus().ELEVENLABS_API_KEY,
    channelUrl: config.links.channel,
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.path.reduce<unknown>((o, p) => (o as Record<string, unknown> | undefined)?.[p], config)])),
    hasYoutubeClient: fs.existsSync(path.join(root, "data", "secrets", "youtube-client.json")),
    hasYoutubeToken: fs.existsSync(path.join(root, "data", "secrets", "youtube-token.json")),
    lastDesign: last ? { description: last.description, previews: last.previews.map((p, i) => ({ n: i + 1, path: relOf(p.file) })) } : null,
  };
}

function weekly() {
  const scoutDir = path.join(root, "scout");
  const slates = fs.existsSync(scoutDir)
    ? fs
        .readdirSync(scoutDir)
        .filter((d) => fs.existsSync(path.join(scoutDir, d, "slate.json")))
        .sort()
        .reverse()
        .map((d) => {
          const items = JSON.parse(fs.readFileSync(path.join(scoutDir, d, "slate.json"), "utf8")) as { question: string; title?: string; beats?: number | null; ev?: number }[];
          return { date: d, path: relOf(path.join(scoutDir, d, "slate.md")), items: items.map((t, i) => ({ n: i + 1, question: t.question, title: t.title || null, beats: t.beats ?? null, ev: t.ev ?? null })) };
        })
    : [];
  const memoDir = path.join(root, "data", "memos");
  const memos = fs.existsSync(memoDir) ? fs.readdirSync(memoDir).filter((f) => f.endsWith(".md")).sort().reverse().map((f) => ({ name: f, path: relOf(path.join(memoDir, f)) })) : [];
  const dash = path.join(root, "data", "dashboard.html");
  return { slates, memos, dashboard: fs.existsSync(dash) ? relOf(dash) : null };
}

const server = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host ?? "")) return json(res, 403, { error: "wrong host" });
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    const q = url.searchParams;
    const p = url.pathname;
    const write = req.method !== "GET" && req.method !== "HEAD";
    if (write && req.headers["x-ui-token"] !== TOKEN) return json(res, 403, { error: "missing token: reload the page" });

    if (p === "/" && req.method === "GET") {
      const html = fs.readFileSync(path.join(root, "src", "ui", "index.html"), "utf8").replace("__TOKEN__", TOKEN).replace(/__MARK__/g, MARK_SVG).replace("__ICON__", encodeURIComponent(ICON_SVG)).replace("__WORD__", WORD_SVG);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(html);
    }
    const asset = /^\/ui\/(app\.css|app\.js)$/.exec(p);
    if (asset && req.method === "GET") return sendFile(req, res, path.join(root, "src", "ui", asset[1]!));
    if (p.startsWith("/files/") && req.method === "GET") {
      const abs = safeFile(decodeURIComponent(p.slice("/files/".length)));
      if (!abs) return json(res, 404, { error: "not found" });
      return sendFile(req, res, abs);
    }

    const scope = scopeOf(q);
    if (p === "/api/overview" && req.method === "GET") {
      const estimate = estimatorFor(scope);
      const videos = VideoStore.list(dataRootOf(scope)).map((id) => summary(scope, id, estimate)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json(res, 200, {
        videos,
        jobs: jobs.map(jobView),
        youtube: askedOf(scope),
        /** Work on one Short, in seconds. */
        shortSeconds: estimate("shorts", 0, 1).seconds,
        labels: Object.fromEntries([...STAGE_NAMES, ...TUTORIAL_STAGE_NAMES].map((n) => [n, label(n)])),
        other: glance({ ...scope, tutorial: !scope.tutorial }),
        slots: videoSlots(dataRootOf(scope), "", loadConfig(root).publish.schedule),
        schedule: loadConfig(root).publish.schedule,
        auto: loadConfig(root).publish.auto,
        checkpoints: loadConfig(root).checkpoints,
        ais: aiChoices(),
        now: new Date().toISOString(),
      });
    }
    if (p === "/api/video" && req.method === "GET") {
      const id = q.get("id") ?? "";
      if (!new VideoStore(dataRootOf(scope), id).exists()) return json(res, 404, { error: "no such video" });
      return json(res, 200, detail(scope, id));
    }
    if (p === "/api/script") {
      const store = new VideoStore(dataRootOf(scope), q.get("id") ?? "");
      if (!store.exists()) return json(res, 404, { error: "no such video" });
      if (req.method === "GET") return json(res, 200, { text: store.has("script.md") ? fs.readFileSync(store.path("script.md"), "utf8") : "" });
      if (req.method === "PUT") {
        if (working(scope, store.id)) return json(res, 409, { error: "the pipeline is working on this video; wait for it to stop" });
        if (store.state().stages.review?.status !== "waiting") return json(res, 409, { error: "the script can only be edited while it waits for your review (checkpoint B)" });
        const { text } = JSON.parse(await body(req)) as { text: string };
        if (typeof text !== "string" || !text.trim()) return json(res, 400, { error: "empty script" });
        fs.writeFileSync(store.path("script.md"), text);
        return json(res, 200, { ok: true });
      }
    }
    if (p === "/api/jobs" && req.method === "GET") return json(res, 200, { jobs: jobs.map(jobView) });
    if (p === "/api/jobs" && req.method === "POST") {
      const b = JSON.parse(await body(req)) as { args: unknown; title?: string; ch?: string; demo?: boolean };
      const args = b.args;
      if (!Array.isArray(args) || !args.length || !args.every((a) => typeof a === "string" && a.length < 8000 && !a.includes("\0"))) return json(res, 400, { error: "bad arguments" });
      if (!COMMANDS.has(args[0] as string)) return json(res, 400, { error: `unknown command ${args[0]}` });
      const s: Scope = { tutorial: b.ch === "tut", demo: b.demo === true };
      if (VIDEO_COMMANDS.has(args[0] as string) && args[1] && working(s, args[1] as string)) return json(res, 409, { error: "this video is already being worked on; wait for it to finish or stop it" });
      const job = startJob(args as string[], s, typeof b.title === "string" ? b.title : (args as string[]).join(" "));
      return json(res, 200, jobView(job));
    }
    const jm = /^\/api\/jobs\/([a-f0-9]+)(\/stop)?$/.exec(p);
    if (jm) {
      const job = jobs.find((j) => j.id === jm[1]);
      if (!job) return json(res, 404, { error: "no such job" });
      if (jm[2] && req.method === "POST") {
        stopJob(job);
        return json(res, 200, jobView(job));
      }
      const from = Math.max(0, Number(q.get("from") ?? 0));
      return json(res, 200, { ...jobView(job), lines: job.lines.slice(from), next: job.lines.length });
    }
    if (p === "/api/limit" && req.method === "POST") {
      const b = JSON.parse(await body(req)) as { id: string; auto: boolean; ch?: string; demo?: boolean };
      const s: Scope = { tutorial: b.ch === "tut", demo: b.demo === true };
      if (typeof b.id !== "string" || typeof b.auto !== "boolean") return json(res, 400, { error: "bad request" });
      if (!VideoStore.list(dataRootOf(s)).includes(b.id)) return json(res, 404, { error: "no such video" });
      if (working(s, b.id)) return json(res, 409, { error: "it is already running again" });
      return setAuto(s, b.id, b.auto) ? json(res, 200, { ok: true }) : json(res, 409, { error: "this video isn't paused by a limit any more" });
    }
    if (p === "/api/hold" && req.method === "POST") {
      const b = JSON.parse(await body(req)) as { id: string; held: boolean; ch?: string; demo?: boolean };
      const s: Scope = { tutorial: b.ch === "tut", demo: b.demo === true };
      if (typeof b.id !== "string" || typeof b.held !== "boolean") return json(res, 400, { error: "bad request" });
      if (!VideoStore.list(dataRootOf(s)).includes(b.id)) return json(res, 404, { error: "no such video" });
      setHeld(new VideoStore(dataRootOf(s), b.id), b.held);
      return json(res, 200, { ok: true });
    }
    if (p === "/api/shorts" && req.method === "POST") {
      // Can be pressed while the film is being made: the run looks at it before each piece of work on a Short.
      const b = JSON.parse(await body(req)) as { id: string; on: boolean; demo?: boolean };
      const s: Scope = { tutorial: false, demo: b.demo === true };
      if (typeof b.id !== "string" || typeof b.on !== "boolean") return json(res, 400, { error: "bad request" });
      if (!VideoStore.list(dataRootOf(s)).includes(b.id)) return json(res, 404, { error: "no such video" });
      const store = new VideoStore(dataRootOf(s), b.id);
      if (onlyShorts(store)) return json(res, 400, { error: "this one is Shorts and nothing else" });
      setShortsOff(store, !b.on);
      return json(res, 200, { ok: true });
    }
    if (p === "/api/youtube" && req.method === "POST") {
      await askYouTube();
      return json(res, 200, { youtube: asked });
    }
    if (p === "/api/voice" && req.method === "GET") return json(res, 200, voiceInfo());
    if (p === "/api/weekly" && req.method === "GET") return json(res, 200, weekly());
    if (p === "/api/llm" && req.method === "POST") {
      // The AI for new films and for the work outside them (topics, the weekly memo). A film that was
      // started keeps its own, so this can change while films are made. Edits config.yaml and keeps its comments.
      const b = JSON.parse(await body(req)) as { choice: unknown };
      if (!isAiChoice(b.choice)) return json(res, 400, { error: "unknown choice" });
      const { getYamlValue, setYamlValue } = await import("../core/yaml-edit");
      const file = path.join(root, "config.yaml");
      const before = fs.readFileSync(file, "utf8");
      let text = before;
      text = setYamlValue(text, ["llm", "default"], { ...aiFor(loadConfig(root), b.choice) });
      // One model does everything, the fact check included: no role keeps a provider of its own.
      const fc = getYamlValue(text, ["llm", "roles", "fact_checker"]) as Record<string, string | number | boolean | null> | undefined;
      if (fc && "provider" in fc) {
        const { provider: _, ...rest } = fc;
        text = setYamlValue(text, ["llm", "roles", "fact_checker"], rest);
      }
      fs.writeFileSync(file, text);
      try {
        loadConfig(root);
      } catch (e) {
        fs.writeFileSync(file, before); // never leave a broken config behind
        throw e;
      }
      return json(res, 200, { ok: true });
    }
    if (p === "/api/keys" && req.method === "POST") {
      // Written to .env and never sent back: the page only ever learns whether a key exists.
      const b = JSON.parse(await body(req, 4000)) as { name: string; value: string };
      try {
        saveKey(String(b.name), String(b.value));
      } catch (e) {
        return json(res, 400, { error: (e as Error).message });
      }
      return json(res, 200, { ok: true });
    }
    if (p === "/api/settings" && req.method === "POST") {
      const b = JSON.parse(await body(req, 4000)) as Record<string, unknown>;
      const bad = badSetting(b);
      if (bad) return json(res, 400, { error: `that value isn't allowed for ${bad}` });
      if (jobs.some((j) => j.status === "running")) return json(res, 409, { error: "wait for running jobs to finish before changing settings" });
      const file = path.join(root, "config.yaml");
      const before = fs.readFileSync(file, "utf8");
      const text = applySettings(before, b);
      if (text !== before) fs.writeFileSync(file, text);
      try {
        loadConfig(root);
      } catch (e) {
        fs.writeFileSync(file, before); // never leave a broken config behind
        throw e;
      }
      return json(res, 200, { ok: true });
    }
    if (p === "/api/open" && req.method === "POST") {
      const b = JSON.parse(await body(req)) as { target: string; id?: string; ch?: string; demo?: boolean };
      const s: Scope = { tutorial: b.ch === "tut", demo: b.demo === true };
      const targets: Record<string, string> = {
        config: path.join(root, "config.yaml"),
        bible: path.join(root, "bible", "documentary.yaml"),
        "tutorial-bible": path.join(root, "bible", "tutorial.yaml"),
        pipeline: root,
      };
      let target = targets[b.target];
      if (b.target === "folder" && b.id) {
        const store = new VideoStore(dataRootOf(s), b.id);
        if (store.exists()) target = store.dir;
      }
      if (!target) return json(res, 400, { error: "unknown target" });
      openLocal(target);
      return json(res, 200, { ok: true });
    }
    if (p === "/api/picture" && req.method === "POST") {
      // A picture found by hand: kept in the library under the name the next search will match.
      const store = new VideoStore(dataRootOf(scope), q.get("id") ?? "");
      if (!store.exists()) return json(res, 404, { error: "no such video" });
      const w = wantedOf(store).find((x) => x.shot === q.get("shot"));
      if (!w) return json(res, 404, { error: "that picture is no longer on the list: reload the page" });
      const ext = (q.get("ext") ?? "").toLowerCase();
      if (!kindOf(ext)) return json(res, 400, { error: "use a jpg or png picture, or an mp4, mov or webm clip" });
      const dir = path.join(dataRootOf(scope), "data", "uploads");
      fs.mkdirSync(dir, { recursive: true });
      const temp = path.join(dir, `picture-${Date.now()}.${ext}`);
      try {
        const out = fs.createWriteStream(temp);
        let n = 0, tooLarge = false;
        for await (const c of req) {
          n += (c as Buffer).length;
          if (n > 500_000_000) { tooLarge = true; break; }
          if (!out.write(c)) await new Promise<void>((r) => out.once("drain", () => r()));
        }
        await new Promise<void>((r) => out.end(() => r()));
        if (tooLarge) return json(res, 413, { error: "file too large (500 MB at most)" });
        return json(res, 200, { file: keepFound(temp, ext, w, q.get("from") ?? "", libraryDirs()) });
      } catch (e) {
        return json(res, 400, { error: (e as Error).message });
      } finally {
        fs.rmSync(temp, { force: true });
      }
    }
    if (p === "/api/upload" && req.method === "POST") {
      // Your own recording, saved where `voice-file` can pick it up.
      const ext = (q.get("ext") ?? "").toLowerCase();
      if (!["wav", "mp3", "m4a", "flac", "ogg", "aac", "mp4"].includes(ext)) return json(res, 400, { error: "use a wav, mp3, m4a, flac, ogg or aac file, or an mp4 for a picture" });
      const dir = path.join(dataRootOf(scope), "data", "uploads");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `recording-${Date.now()}.${ext}`);
      const out = fs.createWriteStream(file);
      let n = 0;
      for await (const c of req) {
        n += (c as Buffer).length;
        if (n > 2_000_000_000) {
          out.destroy();
          fs.rmSync(file, { force: true });
          return json(res, 413, { error: "file too large" });
        }
        out.write(c);
      }
      await new Promise<void>((r) => out.end(r));
      return json(res, 200, { file });
    }
    return json(res, 404, { error: "not found" });
  } catch (e) {
    return json(res, 500, { error: (e as Error).message });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const link = `http://127.0.0.1:${PORT}/`;
  console.log(`Control panel: ${link}\nLeave this window open while you use it; close it (Ctrl+C) to stop the panel and any running jobs.`);
  if (!process.argv.includes("--no-open")) {
    if (process.platform === "win32") spawn("cmd", ["/c", "start", "", link], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    else spawn(process.platform === "darwin" ? "open" : "xdg-open", [link], { detached: true, stdio: "ignore" }).unref();
  }
});
// Only once it has the port: a second panel that can't open must not start runs either.
server.on("listening", () => {
  carryOn();
  setInterval(carryOn, 30_000);
  void askYouTube();
  setInterval(() => void askYouTube(), 30 * 60_000);
});
server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") console.error(`Port ${PORT} is busy: the panel may already be running at http://127.0.0.1:${PORT}/ (or set UI_PORT).`);
  else console.error(e.message);
  process.exit(1);
});
const shutdown = () => {
  for (const j of jobs) if (j.status === "running") stopJob(j);
  saveJobs();
  setTimeout(() => process.exit(0), 300);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
