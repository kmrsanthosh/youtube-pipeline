// Claude Code adapter: runs each model call through Claude Code's headless mode (`claude -p`),
// so the pipeline uses your Claude subscription instead of API credits. Usage counts against the
// plan's usage limits; the costs logged are what the same tokens would cost at API rates.
//
// Differences from the API adapter:
// - Web search goes through Claude Code's WebSearch tool, which returns no hit list, so stages
//   take source URLs from the model's answer.
// - No PDFs or images yet (documents are passed as text in the prompt).
// - Calls are slower to start, so run fewer at once.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { Effort } from "../core/config";
import type { ContentPart, LlmCapabilities, LlmClient, LlmRequest, LlmResult } from "../ports/llm";

const TIMEOUT_MS = 30 * 60 * 1000;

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
    vision: true, // images go through Claude Code's Read tool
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
    // Images: saved beside the session; the model opens them with Claude Code's Read tool.
    const imageFiles: string[] = [];
    const input = req.input.map((p) => {
      if (p.type !== "image") return p;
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
      "--output-format", "json",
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
    const prompt = renderInput(input) + (searchBudget ? `\n\n(Use at most ${searchBudget} web searches.)` : "");

    try {
      const stdout = await this.exec(args, prompt, req.label);
      const parsed = ResultSchema.safeParse(JSON.parse(lastJsonLine(stdout)));
      if (!parsed.success) throw new Error(`Unexpected output from claude -p for "${req.label}": ${stdout.slice(0, 400)}`);
      const r = parsed.data;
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

  private exec(args: string[], stdin: string, label: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, args, { cwd: this.cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`claude -p timed out after ${TIMEOUT_MS / 60000} minutes ("${label}")`));
      }, TIMEOUT_MS);
      child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
      child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(new Error(`Couldn't start Claude Code (${this.command}): ${e.message}. Is it installed and signed in?`));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        // A failed call still prints its JSON result; let the caller read it when there is one.
        if (code !== 0 && !out.trim()) reject(new Error(`claude -p exited with code ${code} ("${label}"): ${err.slice(0, 500)}`));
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

function lastJsonLine(stdout: string): string {
  const t = stdout.trim();
  if (t.startsWith("{")) return t;
  const lines = t.split("\n").filter((l) => l.trim().startsWith("{"));
  return lines.at(-1) ?? t;
}
