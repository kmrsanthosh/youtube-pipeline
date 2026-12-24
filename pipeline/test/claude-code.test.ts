// The Claude Code adapter against a stand-in for `claude -p`.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const FAKE = path.resolve(__dirname, "fixtures", "fake-claude.cjs");
// The adapter starts one executable; run the stand-in through node.
vi.mock("node:child_process", async (load) => {
  const real = await load<typeof import("node:child_process")>();
  return { ...real, spawn: (_cmd: string, args: string[], opts: object) => real.spawn(process.execPath, [FAKE, ...args], opts) };
});
const { ClaudeCodeLlm, resultLine } = await import("../src/adapters/claude-code");

const logFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "claude-log-")), "calls.jsonl");
const call = () => JSON.parse(fs.readFileSync(logFile, "utf8").trim().split("\n").at(-1)!);
beforeEach(() => {
  vi.stubEnv("FAKE_CLAUDE_LOG", logFile);
  vi.stubEnv("DISABLE_PROMPT_CACHING", undefined);
  vi.stubEnv("CLAUDE_CODE_PROMPT_CACHE_TTL", undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(logFile, { force: true });
});

const route = { provider: "claude-code", model: "claude-opus-5-6", effort: "high" as const };
const png = (data: string) => ({ type: "image" as const, mediaType: "image/png" as const, base64: data });

describe("Claude Code adapter", () => {
  it("sends pictures inside the message, in order, in one uncached turn", async () => {
    const r = await new ClaudeCodeLlm().run(
      { role: "qa_vision", label: "t", system: "Look.", input: [{ type: "text", text: "Frame 1" }, png("AAAA"), { type: "text", text: "Frame 2" }, png("BBBB")], output: { name: "o", schema: z.object({ title: z.string() }) } },
      route,
    );
    const c = call();
    const content = JSON.parse(c.stdin).message.content;
    expect(content.map((p: any) => p.text ?? p.source.data)).toEqual(["Frame 1", "AAAA", "Frame 2", "BBBB"]);
    expect(content[1].source).toEqual({ type: "base64", media_type: "image/png", data: "AAAA" });
    expect(c.args[c.args.indexOf("--tools") + 1]).toBe(""); // nothing to open, so no tools
    expect(c.args[c.args.indexOf("--model") + 1]).toBe("claude-opus-5-6");
    expect(c.args[c.args.indexOf("--effort") + 1]).toBe("high");
    expect(c.system).toBe("Look.");
    expect(c.noCache).toBe("1");
    expect(JSON.parse(r.text)).toEqual({ title: "Café £" });
  });

  it("caches only calls that search the web, for five minutes", async () => {
    const llm = new ClaudeCodeLlm();
    await llm.run({ role: "writer", label: "t", system: "s", input: [{ type: "text", text: "Write." }] }, route);
    expect(call()).toMatchObject({ stdin: "Write.", noCache: "1", ttl: null });
    await llm.run({ role: "researcher", label: "t", system: "s", input: [{ type: "text", text: "Find." }], tools: [{ kind: "web_search", maxUses: 4 }] }, route);
    expect(call()).toMatchObject({ noCache: null, ttl: "5m" });
    expect(call().stdin).toMatch(/at most 4 web searches/);
    expect(process.env.DISABLE_PROMPT_CACHING).toBeUndefined(); // set for the call, not for the pipeline
  });

  it("opens pictures as files when they are too big for one message", async () => {
    await new ClaudeCodeLlm().run({ role: "visual_planner", label: "t", system: "s", input: [png("A".repeat(13_000_000)), png("B".repeat(13_000_000))] }, route);
    const c = call();
    expect(c.files).toEqual([true, true]);
    expect(c.args[c.args.indexOf("--tools") + 1]).toBe("Read");
  });

  it("reports a failed picture call with Claude Code's own message", async () => {
    vi.stubEnv("FAKE_CLAUDE_FAIL", "usage limit reached");
    await expect(new ClaudeCodeLlm().run({ role: "qa_vision", label: "t", system: "s", input: [png("AAAA")] }, route)).rejects.toThrow(/usage limit reached/);
  });

  it("finds the result among other lines", () => {
    expect(resultLine('{"type":"system"}\n{"type":"result","a":1}\n{"type":"system"}\n')).toBe('{"type":"result","a":1}');
    expect(resultLine('{"is_error":true}')).toBe('{"is_error":true}');
  });
});
