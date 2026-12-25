// Claude Code adapter: runs each model call through Claude Code's headless mode (`claude -p`),
// so the pipeline uses your Claude subscription instead of API credits. Usage counts against the
// plan's usage limits; the costs logged are what the same tokens would cost at API rates.
//
// Differences from the API adapter:
// - Web search goes through Claude Code's WebSearch tool, which returns no hit list, so stages
//   take source URLs from the model's answer.
// - No PDFs yet (documents are passed as text in the prompt). Pictures go inside the message, at full
//   size, so the model sees them all at once and spends no turns on opening files.
// - Prompt caching is off for calls that take one turn. Claude Code would store each prompt for an hour
//   at twice the input price, and these prompts are almost never sent twice. Calls that search the web
//   take several turns and keep a five-minute cache. Neither changes what the model is sent or answers.
// - Calls are slower to start, so run fewer at once.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { Effort } from "../core/config";
import { isClaudeLimit, readLimit } from "../core/usage-limit";
import { UsageLimitError, type ContentPart, type LlmCapabilities, type LlmClient, type LlmRequest, type LlmResult } from "../ports/llm";

const TIMEOUT_MS = 30 * 60 * 1000;
/** Well under the API's request limit (128 MB). Beyond this many characters of pictures, the model opens them as files instead. */
const MAX_INLINE_CHARS = 24_000_000;

const ResultSchema = z.object({
  type: z.literal("result"),
  subtype: z.string(),
  is_error: z.boolean(),
  result: z.string().optional().default(""),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number().optional().default(0),
  usage: z
    .object({
      input_tokens: z.number().default(0),
      output_tokens: z.number().default(0),
      cache_read_input_tokens: z.number().nullable().default(0),
      cache_creation_input_tokens: z.number().nullable().default(0),
    })
    .partial()
    .default({}),
  modelUsage: z.record(z.string(), z.object({ webSearchRequests: z.number().optional() }).partial()).optional(),
  api_error_status: z.unknown().optional(),
});

export interface ClaudeCodeOptions {
  /** The claude executable; "claude" if it is on PATH. */
  command?: string;
  /** Working directory for the headless sessions (an empty scratch folder by default). */
  cwd?: string;
}

export class ClaudeCodeLlm implements LlmClient {
  readonly name = "claude-code";
  readonly concurrency = 2;
  readonly capabilities: LlmCapabilities = {
    serverWebSearch: true,
    serverWebFetch: true,
    citations: false,
    structuredOutput: true,
    vision: true,
    pdfInput: false,
    batch: false,
    promptCaching: true,
    samplingParams: false,
    forcedToolChoice: false,
  };
  private readonly command: string;
  private readonly cwd: string;

  constructor(opts: ClaudeCodeOptions = {}) {
    this.command = opts.command ?? process.env.CLAUDE_CODE_BIN ?? "claude";
    // An empty folder, so the headless session reads no project files or CLAUDE.md.
    this.cwd = opts.cwd ?? fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-cc-"));
  }

  async run(req: LlmRequest, route: { model: string; effort: Effort }): Promise<LlmResult> {
    for (const p of req.input) {
      if (p.type === "pdf") throw new Error(`The claude-code adapter can't send PDF input yet ("${req.label}")`);
    }
    const pictures = req.input.reduce((n, p) => n + (p.type === "image" ? p.base64.length : 0), 0);
    const inline = pictures > 0 && pictures <= MAX_INLINE_CHARS;
    // Too many to send in one message: saved beside the session and opened with Claude Code's Read tool.
    const imageFiles: string[] = [];
    const input = req.input.map((p) => {
      if (p.type !== "image" || inline) return p;
      const ext = p.mediaType.split("/")[1] ?? "png";
      const f = path.join(this.cwd, `image-${process.pid}-${Date.now()}-${imageFiles.length}.${ext}`);
      fs.writeFileSync(f, Buffer.from(p.base64, "base64"));
      imageFiles.push(f);
      return { type: "text" as const, text: `[Image: ${f} — open it with the Read tool and look at it before answering.]` };
    });
    const sysFile = path.join(this.cwd, `system-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.md`);
    fs.writeFileSync(sysFile, req.system, "utf8");

    const tools: string[] = [];
    for (const t of req.tools ?? []) tools.push(t.kind === "web_search" ? "WebSearch" : "WebFetch");
    if (imageFiles.length) tools.push("Read");
    const args = [
      "-p",
      // Pictures can only be sent inside a message in the streaming format, which needs --verbose.
      ...(inline ? ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"] : ["--output-format", "json"]),
      "--model", route.model,
      "--effort", route.effort,
      "--no-session-persistence",
      "--strict-mcp-config",
      "--system-prompt-file", sysFile,
      "--tools", tools.join(","),
      ...(tools.length ? ["--allowedTools", tools.join(",")] : []),
    ];
    if (req.output) {
      const schema = z.toJSONSchema(req.output.schema, { target: "draft-7", io: "output" });
      args.push("--json-schema", JSON.stringify(schema));
    }
    const searchBudget = req.tools?.find((t) => t.kind === "web_search")?.maxUses;
    const budgetNote = searchBudget ? `\n\n(Use at most ${searchBudget} web searches.)` : "";
    const prompt = inline ? messageLine(input, budgetNote) : renderInput(input) + budgetNote;
    const env = { ...process.env };
    if (tools.length) env.CLAUDE_CODE_PROMPT_CACHE_TTL = "5m";
    else env.DISABLE_PROMPT_CACHING = "1";

    try {
      const stdout = await this.exec(args, prompt, req.label, env);
      const parsed = ResultSchema.safeParse(JSON.parse(resultLine(stdout)));
      if (!parsed.success) throw new Error(`Unexpected output from claude -p for "${req.label}": ${stdout.slice(0, 400)}`);
      const r = parsed.data;
      // Normally marked as an error; the check on structured_output is for when it comes as a plain answer.
      if (r.structured_output === undefined && isClaudeLimit(r.result)) throw new UsageLimitError(readLimit("Claude", r.result));
      if (r.is_error || r.subtype !== "success") {
        throw new Error(`claude -p failed for "${req.label}" (${r.subtype}): ${r.result.slice(0, 500)}`);
      }
      const text = req.output && r.structured_output !== undefined ? JSON.stringify(r.structured_output) : r.result;
      const searches = Object.values(r.modelUsage ?? {}).reduce((n, m) => n + (m.webSearchRequests ?? 0), 0);
      return {
        text,
        searchHits: [],
        usage: {
          inputTokens: r.usage.input_tokens ?? 0,
          outputTokens: r.usage.output_tokens ?? 0,
          cacheReadTokens: r.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: r.usage.cache_creation_input_tokens ?? 0,
          webSearches: searches,
        },
        model: route.model,
        servedByFallback: false,
        reportedUsd: r.total_cost_usd,
      };
    } finally {
      fs.rmSync(sysFile, { force: true });
      for (const f of imageFiles) fs.rmSync(f, { force: true });
    }
  }

  private exec(args: string[], stdin: string, label: string, env: NodeJS.ProcessEnv): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, args, { cwd: this.cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`claude -p timed out after ${TIMEOUT_MS / 60000} minutes ("${label}")`));
      }, TIMEOUT_MS);
      // Decoded as a stream, so a "£" or "é" that falls across two chunks stays whole.
      child.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
      child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(new Error(`Couldn't start Claude Code (${this.command}): ${e.message}. Is it installed and signed in?`));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        // A failed call still prints its JSON result; let the caller read it when there is one.
        if (code !== 0 && !out.trim() && isClaudeLimit(err)) reject(new UsageLimitError(readLimit("Claude", err)));
        else if (code !== 0 && !out.trim()) reject(new Error(`claude -p exited with code ${code} ("${label}"): ${err.slice(0, 500)}`));
        else resolve(out);
      });
      child.stdin.end(stdin, "utf8");
    });
  }
}

function renderInput(parts: ContentPart[]): string {
  return parts
    .map((p) => {
      if (p.type === "document") return `<document title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</document>`;
      if (p.type === "text") return p.text;
      return "";
    })
    .join("\n\n");
}

/** One user message for the streaming input format, with the pictures where the stage put them. */
function messageLine(parts: ContentPart[], note: string): string {
  const content = parts.map((p) =>
    p.type === "image" ? { type: "image", source: { type: "base64", media_type: p.mediaType, data: p.base64 } } : { type: "text", text: renderInput([p]) },
  );
  if (note) content.push({ type: "text", text: note.trim() });
  return JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
}

/** The final result: the whole output in the json format, the last "result" line in the streaming one. */
export function resultLine(stdout: string): string {
  const lines = stdout.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("{"));
  for (const l of lines.toReversed()) {
    try {
      if ((JSON.parse(l) as { type?: string }).type === "result") return l;
    } catch {
      // not a whole JSON line
    }
  }
  return lines.at(-1) ?? stdout.trim();
}
