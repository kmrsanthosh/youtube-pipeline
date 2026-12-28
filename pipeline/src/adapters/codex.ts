// Codex CLI adapter: runs each model call through OpenAI's Codex CLI in headless mode
// (`codex exec`), so the pipeline can use GPT-6.3 Astra on your ChatGPT plan instead of API
// credits. Usage counts against the plan's Codex limits; the costs logged are what the same
// tokens would cost at API rates (config.yaml prices).
//
// From the Codex docs (learn.chatgpt.com/docs, read 2026-12-21):
// - `codex exec` reuses the saved `codex login` (ChatGPT) sign-in; CODEX_API_KEY switches it to
//   API billing.
// - --json prints JSONL events: item.completed (agent_message text, web searches), turn.completed
//   with usage { input_tokens, cached_input_tokens, output_tokens, reasoning_output_tokens },
//   turn.failed and error.
// - --output-schema <file> asks for a final answer matching a JSON Schema; -i attaches images;
//   --ephemeral saves no session; --sandbox read-only is the default for exec.
// - Settings through -c key=value (TOML values): model_reasoning_effort, web_search
//   (disabled | cached | indexed | live), model_instructions_file (replaces the built-in
//   instructions, which are written for coding).
// Not yet run against the live CLI: it isn't installed on this machine.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { Effort } from "../core/config";
import { log } from "../core/log";
import { readLimit } from "../core/usage-limit";
import { UsageLimitError, type ContentPart, type LlmCapabilities, type LlmClient, type LlmRequest, type LlmResult } from "../ports/llm";

const TIMEOUT_MS = 30 * 60 * 1000;
/**
 * Between tries when OpenAI couldn't be reached or was asked too much at once, which passes. Codex has by then tried
 * for a while itself. Films made at the same time share one account.
 */
const AGAIN_MS = [15_000, 45_000, 120_000, 300_000];
const PASSES = /\b(429|5\d\d)\b|too many requests|reconnecting|stream (disconnected|error)|connection (reset|closed|failed)|timed? ?out waiting|overloaded|at capacity|high demand|error sending request/i;
const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

export interface CodexOptions {
  /** The codex executable or its codex.js; found automatically when installed with npm. */
  command?: string;
  /** Never ask for more than this. Normally the highest, so that Codex works with the same effort as Claude. */
  maxEffort?: Effort;
  cwd?: string;
  /** Waits between tries, in ms; shorter in tests. */
  againMs?: number[];
}

/** How to start Codex: a native executable, or the npm package's codex.js run with this Node. */
export function resolveCodex(command?: string): { file: string; pre: string[] } {
  const explicit = command || process.env.CODEX_BIN;
  if (explicit) return /\.[cm]?js$/.test(explicit) ? { file: process.execPath, pre: [explicit] } : { file: explicit, pre: [] };
  if (process.platform === "win32") {
    // npm installs a codex.cmd shim on Windows, which can't be started without a shell; run the
    // package's own entry script instead.
    const roots: string[] = [];
    const npmRoot = spawnSync("npm", ["root", "-g"], { encoding: "utf8", shell: true, windowsHide: true });
    if (npmRoot.status === 0 && npmRoot.stdout.trim()) roots.push(npmRoot.stdout.trim());
    if (process.env.APPDATA) roots.push(path.join(process.env.APPDATA, "npm", "node_modules"));
    for (const r of roots) {
      const js = path.join(r, "@openai", "codex", "bin", "codex.js");
      if (fs.existsSync(js)) return { file: process.execPath, pre: [js] };
    }
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
      const exe = path.join(dir, "codex.exe");
      if (dir && fs.existsSync(exe)) return { file: exe, pre: [] };
    }
  }
  return { file: "codex", pre: [] };
}

// ---------- JSON Schema for --output-schema ----------
// OpenAI's structured outputs want every property listed in `required` and
// additionalProperties: false. Optional fields become nullable instead, and the nulls are removed
// again after the answer comes back. Validation keywords are dropped: our own zod check runs on
// every answer anyway.
const DROP = new Set(["$schema", "default", "minLength", "maxLength", "pattern", "format", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minItems", "maxItems", "uniqueItems", "minProperties", "maxProperties"]);
type Json = { [k: string]: unknown };

function nullable(p: Json): Json {
  if (!p.enum && typeof p.type === "string") return { ...p, type: [p.type, "null"] };
  if (!p.enum && Array.isArray(p.type)) return p.type.includes("null") ? p : { ...p, type: [...p.type, "null"] };
  if (Array.isArray(p.anyOf)) return (p.anyOf as Json[]).some((b) => b.type === "null") ? p : { ...p, anyOf: [...(p.anyOf as Json[]), { type: "null" }] };
  return { anyOf: [p, { type: "null" }] };
}

export function strictSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(strictSchema);
  if (!s || typeof s !== "object") return s;
  const out: Json = {};
  for (const [k, v] of Object.entries(s as Json)) if (!DROP.has(k)) out[k] = strictSchema(v);
  if ("const" in out) {
    out.enum = [out.const];
    delete out.const;
  }
  if (out.type === "object" || out.properties) {
    const props = (out.properties ?? {}) as Record<string, Json>;
    const req = new Set((out.required as string[] | undefined) ?? []);
    for (const key of Object.keys(props)) if (!req.has(key)) props[key] = nullable(props[key]!);
    out.properties = props;
    out.required = Object.keys(props);
    out.additionalProperties = false;
  }
  return out;
}

/** True when the schema has a free-form map (z.record), which strict structured output can't express. */
export function hasOpenMap(s: unknown): boolean {
  if (Array.isArray(s)) return s.some(hasOpenMap);
  if (!s || typeof s !== "object") return false;
  const o = s as Json;
  if (o.additionalProperties && typeof o.additionalProperties === "object") return true;
  return Object.values(o).some(hasOpenMap);
}

/** Removes the nulls the strict schema forced into fields that were optional. */
export function dropNullOptionals(v: unknown, schema: unknown): unknown {
  const sch = (schema ?? {}) as Json;
  if (Array.isArray(v)) return v.map((x) => dropNullOptionals(x, sch.items));
  if (v && typeof v === "object") {
    const branch = Array.isArray(sch.anyOf) ? ((sch.anyOf as Json[]).find((b) => b.properties) ?? sch) : sch;
    const props = (branch.properties ?? {}) as Record<string, unknown>;
    const req = new Set((branch.required as string[] | undefined) ?? []);
    const o = v as Record<string, unknown>;
    for (const k of Object.keys(o)) {
      if (o[k] === null && props[k] && !req.has(k)) delete o[k];
      else o[k] = dropNullOptionals(o[k], props[k]);
    }
  }
  return v;
}

// ---------- the JSONL event stream ----------
interface Parsed {
  finalText: string;
  usage: { input: number; cached: number; output: number };
  webSearches: number;
  failure: string | null;
}

export function parseEvents(stdout: string): Parsed {
  const p: Parsed = { finalText: "", usage: { input: 0, cached: 0, output: 0 }, webSearches: 0, failure: null };
  for (const line of stdout.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    let e: Json;
    try {
      e = JSON.parse(t) as Json;
    } catch {
      continue;
    }
    const type = e.type as string | undefined;
    if (type === "item.completed") {
      const item = (e.item ?? {}) as Json;
      if (item.type === "agent_message" && typeof item.text === "string") p.finalText = item.text;
      if (item.type === "web_search") p.webSearches++;
    } else if (type === "turn.completed") {
      // It got there in the end: "Reconnecting... 1/5" on the way was not the outcome.
      p.failure = null;
      const u = (e.usage ?? {}) as Json;
      // OpenAI counts cached input inside input_tokens, and reasoning inside output_tokens.
      p.usage.input += Number(u.input_tokens ?? 0);
      p.usage.cached += Number(u.cached_input_tokens ?? 0);
      p.usage.output += Number(u.output_tokens ?? 0);
    } else if (type === "turn.failed") {
      const err = (e.error ?? {}) as Json;
      p.failure = String(err.message ?? JSON.stringify(e).slice(0, 400));
    } else if (type === "error") {
      p.failure = String(e.message ?? JSON.stringify(e).slice(0, 400));
    }
  }
  return p;
}

export class CodexLlm implements LlmClient {
  readonly name = "codex";
  readonly concurrency = 2;
  readonly capabilities: LlmCapabilities = {
    serverWebSearch: true,
    serverWebFetch: false,
    citations: false,
    structuredOutput: true,
    vision: true,
    pdfInput: false,
    batch: false,
    promptCaching: true,
    samplingParams: false,
    forcedToolChoice: false,
  };
  private readonly bin: { file: string; pre: string[] };
  private readonly cwd: string;
  private readonly maxEffort: Effort;
  private readonly againMs: number[];

  constructor(opts: CodexOptions = {}) {
    this.bin = resolveCodex(opts.command);
    this.maxEffort = opts.maxEffort ?? "max";
    this.againMs = opts.againMs ?? AGAIN_MS;
    // An empty folder, so Codex finds no AGENTS.md or project config to follow.
    this.cwd = opts.cwd ?? fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-codex-"));
  }

  private clamp(effort: Effort): Effort {
    return EFFORTS.indexOf(effort) > EFFORTS.indexOf(this.maxEffort) ? this.maxEffort : effort;
  }

  async run(req: LlmRequest, route: { provider?: string; model: string; effort: Effort }): Promise<LlmResult> {
    for (const p of req.input) if (p.type === "pdf") throw new Error(`The codex adapter can't send PDF input ("${req.label}")`);
    const effort = this.clamp(route.effort);
    for (let tries = 0; ; tries++) try {
      return await this.once(req, route.model, effort);
    } catch (e) {
      const pause = this.againMs[tries];
      if (pause !== undefined && !(e instanceof UsageLimitError) && PASSES.test((e as Error).message) && !/codex exec timed out/.test((e as Error).message)) {
        log.info(`${req.label}: OpenAI is busy, trying again in ${Math.round(pause / 1000)}s`);
        await new Promise((r) => setTimeout(r, pause));
        continue;
      }
      // A plan that doesn't offer this effort for the model. Going on with less would make a weaker film without
      // saying so: the run stops, and nothing done so far is lost.
      const msg = (e as Error).message;
      if (/effort|reasoning/i.test(msg) && /support|invalid|allowed|unavailable|not available/i.test(msg)) {
        throw new Error(`your ChatGPT plan refuses effort "${effort}" for ${route.model}, so this film would come out weaker than on Claude. Run it again once the plan offers it, or accept less with llm.codex.maxEffort in config.yaml. (${msg.slice(0, 200)})`, { cause: e });
      }
      throw e;
    }
  }

  private async once(req: LlmRequest, model: string, effort: Effort): Promise<LlmResult> {
    const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const temp: string[] = [];
    const tmp = (name: string, data: string | Buffer) => {
      const f = path.join(this.cwd, `${stamp}-${name}`);
      fs.writeFileSync(f, data);
      temp.push(f);
      return f;
    };
    const toml = (s: string) => `'${s.replace(/'/g, "")}'`; // TOML literal string: no escapes needed for Windows paths

    const searchTool = req.tools?.find((t) => t.kind === "web_search");
    const args = [
      ...this.bin.pre,
      "exec",
      "--json",
      "--ephemeral",
      "--skip-git-repo-check",
      // Your own Codex settings, plugins and tools are for your work: a film gets the prompt and nothing else, as with Claude.
      "--ignore-user-config",
      "--ignore-rules",
      "--no-subagents",
      "--no-read-memories",
      ...["plugins", "apps", "shell_tool"].flatMap((f) => ["--disable", f]),
      "--sandbox", "read-only",
      "-C", this.cwd,
      "-m", model,
      "-c", `model_reasoning_effort="${effort}"`,
      "-c", `web_search="${searchTool ? "live" : "disabled"}"`,
      "-c", `model_instructions_file=${toml(tmp("system.md", req.system))}`,
    ];
    req.input.forEach((p, i) => {
      if (p.type === "image") args.push("-i", tmp(`image-${i}.${p.mediaType.split("/")[1] ?? "png"}`, Buffer.from(p.base64, "base64")));
    });

    let jsonSchema: unknown = null;
    let schemaInPrompt = "";
    if (req.output) {
      jsonSchema = z.toJSONSchema(req.output.schema, { target: "draft-7", io: "output" });
      if (hasOpenMap(jsonSchema)) schemaInPrompt = `\n\nReply with only a JSON object matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`;
      else args.push("--output-schema", tmp("schema.json", JSON.stringify(strictSchema(jsonSchema))));
    }
    const lastFile = path.join(this.cwd, `${stamp}-last.txt`);
    temp.push(lastFile);
    args.push("-o", lastFile, "-");

    const rules: string[] = [];
    if (searchTool) {
      rules.push(`Use at most ${searchTool.maxUses} web searches.`);
      if (searchTool.allowedDomains?.length) rules.push(`Only use results from these sites: ${searchTool.allowedDomains.join(", ")}.`);
      if (searchTool.blockedDomains?.length) rules.push(`Ignore results from these sites: ${searchTool.blockedDomains.join(", ")}.`);
    }
    rules.push("Don't run shell commands or edit files; answer from the material given" + (searchTool ? " and your web searches." : "."));
    const prompt = renderInput(req.input) + `\n\n(${rules.join(" ")})` + schemaInPrompt;

    try {
      const { stdout, stderr, code } = await this.exec(args, prompt, req.label);
      const ev = parseEvents(stdout);
      if (ev.failure && /usage limit/i.test(ev.failure)) throw new UsageLimitError(readLimit("OpenAI", ev.failure));
      if (ev.failure) throw new Error(`codex exec failed for "${req.label}": ${ev.failure}`);
      let text = fs.existsSync(lastFile) ? fs.readFileSync(lastFile, "utf8").trim() : ev.finalText.trim();
      if (!text) throw new Error(`codex exec returned no answer for "${req.label}" (exit ${code}): ${stderr.slice(-600)}`);
      if (req.output && !schemaInPrompt) {
        try {
          text = JSON.stringify(dropNullOptionals(JSON.parse(text), jsonSchema));
        } catch {
          /* not JSON: our validator reports it and asks for a repair */
        }
      }
      return {
        text,
        searchHits: [],
        usage: {
          inputTokens: Math.max(0, ev.usage.input - ev.usage.cached),
          outputTokens: ev.usage.output,
          cacheReadTokens: ev.usage.cached,
          cacheWriteTokens: 0,
          webSearches: ev.webSearches,
        },
        model,
        servedByFallback: false,
      };
    } finally {
      for (const f of temp) fs.rmSync(f, { force: true });
    }
  }

  private exec(args: string[], stdin: string, label: string): Promise<{ stdout: string; stderr: string; code: number | null }> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.bin.file, args, { cwd: this.cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`codex exec timed out after ${TIMEOUT_MS / 60000} minutes ("${label}")`));
      }, TIMEOUT_MS);
      child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
      child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(new Error(`Couldn't start the Codex CLI (${this.bin.file}): ${e.message}. Install it with: npm install -g @openai/codex, then run: codex login`));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0 && !out.trim()) reject(new Error(`codex exec exited with code ${code} ("${label}"): ${err.slice(-600)}`));
        else resolve({ stdout: out, stderr: err, code });
      });
      child.stdin.end(stdin, "utf8");
    });
  }
}

function renderInput(parts: ContentPart[]): string {
  let image = 0;
  return parts
    .map((p) => {
      if (p.type === "document") return `<document title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</document>`;
      if (p.type === "text") return p.text;
      if (p.type === "image") return `[Attached image ${++image}]`;
      return "";
    })
    .join("\n\n");
}
