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
import { loadBible, loadConfig, pipelineRoot } from "../core/config";
import { keyStatus, saveKey } from "../core/env";
import { MARK, WORD } from "../../render/brand";
import { applySettings, badSetting, SETTINGS } from "../core/settings";
import { readCosts } from "../core/runner";
import { videoSlots } from "../core/schedule";
import { VideoStore } from "../core/store";
import { STAGE_NAMES, TUTORIAL_STAGE_NAMES } from "../pipeline";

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
const namesOf = (s: Scope): readonly string[] => (s.tutorial ? TUTORIAL_STAGE_NAMES : STAGE_NAMES);
const relOf = (abs: string) => path.relative(root, abs).replace(/\\/g, "/");

// ---------- jobs: CLI runs started from the panel ----------

const COMMANDS = new Set(["doctor", "scout", "new", "run", "approve", "rerun", "retake", "status", "costs", "youtube-auth", "publish", "analytics", "memo", "appeal-kit", "dashboard", "voice-design", "voice-file", "earth", "earth-login", "golden", "eval", "browser-login", "drift"]);
const UNSCOPED = new Set(["doctor", "scout", "voice-design", "youtube-auth", "eval"]);
const VIDEO_COMMANDS = new Set(["run", "approve", "rerun", "retake", "publish", "voice-file", "earth", "appeal-kit", "analytics"]);

interface Job {
  id: string;
  args: string[];
  scope: Scope;
  videoId: string | null;
  title: string;
  status: "running" | "done" | "failed" | "stopped";
  startedAt: string;
  endedAt: string | null;
  lines: string[];
  child: ChildProcess | null;
}
const jobs: Job[] = [];
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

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
  const child = spawn(process.execPath, [TSX, CLI, ...full], { cwd: root, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" }, windowsHide: true });
  job.child = child;
  let partial = "";
  const onData = (chunk: Buffer) => {
    partial += chunk.toString("utf8");
    const parts = partial.split(/\r?\n/);
    partial = parts.pop() ?? "";
    for (const l of parts) job.lines.push(l.replace(ANSI, ""));
    if (job.lines.length > 5000) job.lines.splice(0, job.lines.length - 5000);
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("close", (code) => {
    if (partial) job.lines.push(partial.replace(ANSI, ""));
    if (job.status === "running") job.status = code === 0 ? "done" : "failed";
    job.endedAt = new Date().toISOString();
    job.child = null;
  });
  child.on("error", (e) => {
    job.lines.push(`Could not start: ${e.message}`);
    job.status = "failed";
  });
  jobs.unshift(job);
  if (jobs.length > 60) jobs.splice(60).forEach((j) => j.child?.kill());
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
const jobView = (j: Job) => ({ id: j.id, args: j.args, title: j.title, videoId: j.videoId, demo: j.scope.demo, tutorial: j.scope.tutorial, status: j.status, startedAt: j.startedAt, endedAt: j.endedAt, lastLine: j.lines.at(-1) ?? "" });

// ---------- reading videos ----------

function summary(scope: Scope, id: string) {
  const dataRoot = dataRootOf(scope);
  const st = new VideoStore(dataRoot, id).state();
  let current: { stage: string; status: string; message: string | null } | null = null;
  for (const n of namesOf(scope)) {
    const s = st.stages[n];
    if (!s || s.status !== "done") {
      current = { stage: n, status: s?.status ?? "pending", message: s?.message ?? null };
      break;
    }
  }
  const cost = readCosts(path.join(dataRoot, "videos", id, "costs.jsonl")).reduce((n, c) => n + c.usd, 0);
  const running = busy(scope, id);
  const limit = loadConfig(root).budgets.perVideoUsd;
  return { id, limit, sample: scope.demo && cost > 0, topic: st.topic, createdAt: st.createdAt, current, cost, running: running ? running.id : null };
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
  ["Sources list", "outputs/sources.md"],
  ["Description", "package/description.txt"],
  ["Studio checklist", "package/studio-checklist.md"],
  ["Thumbnail 1", "package/thumbnail-1.png"],
  ["Thumbnail 2", "package/thumbnail-2.png"],
  ["Thumbnail 3", "package/thumbnail-3.png"],
  ["Newsletter draft", "owned/newsletter.md"],
  ["Facebook post", "owned/facebook.txt"],
  ["LinkedIn post", "owned/linkedin.txt"],
  ["YouTube Short", "shorts/short-youtube.mp4"],
  ["TikTok/Facebook cut", "shorts/short-long.mp4"],
  ["Shorts posting notes", "shorts/posting.md"],
  ["Analytics", "analytics/latest.md"],
];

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
  const read = (f: string) => (store.has(f) ? JSON.parse(fs.readFileSync(store.path(f), "utf8")) : null);
  return {
    ...summary(scope, id),
    angle: st.angleHint,
    stages: namesOf(scope).map((n) => ({ name: n, ...(st.stages[n] ?? { status: "pending" }) })),
    files,
    folder: store.dir,
    paragraphs,
    published: read("publish.json"),
    shortPublished: read("shorts/publish.json"),
    slots: videoSlots(dataRootOf(scope), id, loadConfig(root).publish.schedule),
  };
}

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
  ".css": "text/css",
  ".js": "text/javascript",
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
    fs.createReadStream(abs, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Cache-Control": "no-store" });
  fs.createReadStream(abs).pipe(res);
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

function voiceInfo() {
  const config = loadConfig(root);
  const lastFile = path.join(root, "data", "voice-design", "last.json");
  const last = fs.existsSync(lastFile) ? (JSON.parse(fs.readFileSync(lastFile, "utf8")) as { description: string; previews: { file: string }[] }) : null;
  const llmChoice = config.llm.default.provider === "codex" ? "codex" : "claude";
  return {
    llm: { choice: llmChoice, provider: config.llm.default.provider, model: config.llm.default.model, codexModel: config.llm.codex.model, codexMaxEffort: config.llm.codex.maxEffort },
    provider: config.voice.provider,
    model: config.voice.elevenlabs.modelId,
    voiceId: config.voice.elevenlabs.voiceId,
    keys: keyStatus(),
    hasElevenKey: keyStatus().ELEVENLABS_API_KEY,
    channelUrl: config.links.channel,
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.path.reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], config)])),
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
          const items = JSON.parse(fs.readFileSync(path.join(scoutDir, d, "slate.json"), "utf8")) as { question: string; ev?: number }[];
          return { date: d, path: relOf(path.join(scoutDir, d, "slate.md")), items: items.map((t, i) => ({ n: i + 1, question: t.question, ev: t.ev ?? null })) };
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
    if (p.startsWith("/files/") && req.method === "GET") {
      const abs = safeFile(decodeURIComponent(p.slice("/files/".length)));
      if (!abs) return json(res, 404, { error: "not found" });
      return sendFile(req, res, abs);
    }

    const scope = scopeOf(q);
    if (p === "/api/overview" && req.method === "GET") {
      const ids = VideoStore.list(dataRootOf(scope));
      const videos = ids.map((id) => summary(scope, id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json(res, 200, { videos, jobs: jobs.map(jobView), stages: namesOf(scope) });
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
        if (busy(scope, store.id)) return json(res, 409, { error: "the pipeline is working on this video; wait for it to stop" });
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
      if (VIDEO_COMMANDS.has(args[0] as string) && args[1] && busy(s, args[1] as string)) return json(res, 409, { error: "this video is already being worked on; wait for it to finish or stop it" });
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
    if (p === "/api/voice" && req.method === "GET") return json(res, 200, voiceInfo());
    if (p === "/api/weekly" && req.method === "GET") return json(res, 200, weekly());
    if (p === "/api/llm" && req.method === "POST") {
      // Which model does all the work, fact checks included: Claude (Claude Code) or GPT-6.3 Astra
      // (Codex). Edits config.yaml and keeps its comments.
      const b = JSON.parse(await body(req)) as { choice: string; maxEffort?: string };
      if (!["claude", "codex"].includes(b.choice)) return json(res, 400, { error: "unknown choice" });
      if (b.maxEffort && !["low", "medium", "high", "xhigh", "max"].includes(b.maxEffort)) return json(res, 400, { error: "unknown effort" });
      if (jobs.some((j) => j.status === "running")) return json(res, 409, { error: "wait for running jobs to finish before switching models" });
      const { getYamlValue, setYamlValue } = await import("../core/yaml-edit");
      const file = path.join(root, "config.yaml");
      const before = fs.readFileSync(file, "utf8");
      let text = before;
      const codexModel = String(getYamlValue(text, ["llm", "codex", "model"]) ?? "gpt-6.3-astra");
      text = setYamlValue(text, ["llm", "default"], b.choice === "codex" ? { provider: "codex", model: codexModel } : { provider: "claude-code", model: "claude-opus-5-6" });
      // One model does everything, the fact check included: no role keeps a provider of its own.
      const fc = getYamlValue(text, ["llm", "roles", "fact_checker"]) as Record<string, string | number | boolean | null> | undefined;
      if (fc && "provider" in fc) {
        const { provider: _, ...rest } = fc;
        text = setYamlValue(text, ["llm", "roles", "fact_checker"], rest);
      }
      if (b.maxEffort) text = setYamlValue(text, ["llm", "codex", "maxEffort"], b.maxEffort);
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
server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") console.error(`Port ${PORT} is busy: the panel may already be running at http://127.0.0.1:${PORT}/ (or set UI_PORT).`);
  else console.error(e.message);
  process.exit(1);
});
const shutdown = () => {
  for (const j of jobs) if (j.status === "running") stopJob(j);
  setTimeout(() => process.exit(0), 300);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
