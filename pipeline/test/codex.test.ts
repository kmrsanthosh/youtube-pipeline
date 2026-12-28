// The Codex CLI adapter against a stand-in for `codex exec` (the real CLI needs a ChatGPT sign-in).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { CodexLlm, dropNullOptionals, parseEvents, strictSchema } from "../src/adapters/codex";
import { loadConfig, routeFor } from "../src/core/config";

const FAKE = path.resolve(__dirname, "fixtures", "fake-codex.cjs");
const logFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "codex-log-")), "calls.jsonl");
process.env.FAKE_CODEX_LOG = logFile;
const calls = () => fs.readFileSync(logFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
afterEach(() => {
  fs.rmSync(logFile, { force: true });
  for (const k of ["FAKE_REFUSE_HIGH", "FAKE_RECONNECT", "FAKE_BUSY"]) delete process.env[k];
});
const ask = (llm: CodexLlm) => llm.run({ role: "writer", label: "t", system: "s", input: [{ type: "text", text: "x" }] }, { provider: "codex", model: "gpt-6.3-astra", effort: "high" });

const Out = z.object({ title: z.string().min(1), note: z.string().optional(), items: z.array(z.string()).min(1) });

describe("Codex structured output", () => {
  it("makes every field required, optional ones nullable, and drops validation keywords", () => {
    const s = strictSchema(z.toJSONSchema(Out, { target: "draft-7", io: "output" })) as Record<string, any>;
    expect(s.required).toEqual(["title", "note", "items"]);
    expect(s.additionalProperties).toBe(false);
    expect(s.properties.note.type).toEqual(["string", "null"]);
    expect(s.properties.title.minLength).toBeUndefined();
    expect(s.$schema).toBeUndefined();
  });
  it("removes the forced nulls again", () => {
    const js = z.toJSONSchema(Out, { target: "draft-7", io: "output" });
    expect(Out.parse(dropNullOptionals({ title: "x", note: null, items: ["a"] }, js))).toEqual({ title: "x", items: ["a"] });
  });
  it("reads usage, searches and failures from the event stream", () => {
    const p = parseEvents(['{"type":"item.completed","item":{"type":"web_search"}}', '{"type":"item.completed","item":{"type":"agent_message","text":"hi"}}', '{"type":"turn.completed","usage":{"input_tokens":10,"cached_input_tokens":4,"output_tokens":3}}'].join("\n"));
    expect(p).toMatchObject({ finalText: "hi", usage: { input: 10, cached: 4, output: 3 }, webSearches: 1, failure: null });
    expect(parseEvents('{"type":"turn.failed","error":{"message":"usage limit reached"}}').failure).toBe("usage limit reached");
  });
});

describe("Codex adapter", () => {
  it("runs codex exec headless with the model, effort, instructions, schema and search", async () => {
    const llm = new CodexLlm({ command: FAKE, maxEffort: "high" });
    const r = await llm.run(
      { role: "researcher", label: "t", system: "You are the researcher.", input: [{ type: "document", title: "10-K", text: "Fees were $3.3B." }], output: { name: "o", schema: Out }, tools: [{ kind: "web_search", maxUses: 5 }] },
      { provider: "codex", model: "gpt-6.3-astra", effort: "xhigh" },
    );
    const [c] = calls();
    expect(c.args.slice(0, 2)).toEqual(["exec", "--json"]);
    for (const f of ["--ephemeral", "--skip-git-repo-check", "-o"]) expect(c.args).toContain(f);
    expect(c.args[c.args.indexOf("--sandbox") + 1]).toBe("read-only");
    expect(c.args[c.args.indexOf("-m") + 1]).toBe("gpt-6.3-astra");
    expect(c.args).toContain('model_reasoning_effort="high"'); // xhigh capped to the plan's maximum
    expect(c.args).toContain('web_search="live"');
    expect(c.args.at(-1)).toBe("-"); // prompt from stdin
    expect(c.system).toBe("You are the researcher.");
    expect(c.stdin).toMatch(/<document title="10-K">/);
    expect(c.stdin).toMatch(/at most 5 web searches/);
    expect(c.schema.required).toEqual(["title", "note", "items"]);
    expect(Out.parse(JSON.parse(r.text))).toEqual({ title: "Fees", items: ["a", "b"] });
    expect(r.usage).toEqual({ inputTokens: 200, outputTokens: 300, cacheReadTokens: 1000, cacheWriteTokens: 0, webSearches: 1 });
  });

  it("turns search off when a call doesn't ask for it, and passes images as files", async () => {
    const llm = new CodexLlm({ command: FAKE });
    const png = Buffer.from("iVBORw0KGgo=", "base64").toString("base64");
    const r = await llm.run({ role: "qa_vision", label: "t", system: "s", input: [{ type: "image", mediaType: "image/png", base64: png }, { type: "text", text: "Look." }] }, { provider: "codex", model: "gpt-6.3-astra", effort: "low" });
    const [c] = calls();
    expect(c.args).toContain('web_search="disabled"');
    expect(c.args[c.args.indexOf("-i") + 1]).toMatch(/image-0\.png$/);
    expect(r.text).toBe("Plain answer.");
  });

  it("stops, rather than make a weaker film, when the plan refuses the effort", async () => {
    process.env.FAKE_REFUSE_HIGH = "1";
    const llm = new CodexLlm({ command: FAKE, maxEffort: "max" });
    await expect(ask(llm)).rejects.toThrow(/refuses effort "high".*weaker/);
    expect(calls()).toHaveLength(1);
  });

  it("takes an answer that came after Codex had to reconnect", async () => {
    process.env.FAKE_RECONNECT = "1";
    expect((await ask(new CodexLlm({ command: FAKE }))).text).toBe("Plain answer.");
    expect(calls()).toHaveLength(1);
  });

  it("asks again when OpenAI is busy, and gives up in the end", async () => {
    process.env.FAKE_BUSY = "2";
    expect((await ask(new CodexLlm({ command: FAKE, againMs: [1, 1, 1] }))).text).toBe("Plain answer.");
    expect(calls()).toHaveLength(3);
    process.env.FAKE_BUSY = "99";
    fs.rmSync(logFile);
    await expect(ask(new CodexLlm({ command: FAKE, againMs: [1] }))).rejects.toThrow(/429/);
    expect(calls()).toHaveLength(2);
  });

  it("leaves your own Codex settings, plugins and tools out", async () => {
    await ask(new CodexLlm({ command: FAKE }));
    const { args } = calls()[0];
    for (const f of ["--ignore-user-config", "--ignore-rules", "--no-subagents", "--no-read-memories"]) expect(args).toContain(f);
    expect(args.flatMap((a: string, i: number) => (args[i - 1] === "--disable" ? [a] : []))).toEqual(["plugins", "apps", "shell_tool"]);
  });
});

describe("routing", () => {
  it("gives a role that names codex but no model the codex model", () => {
    const config = loadConfig(path.resolve(__dirname, ".."));
    config.llm.roles.fact_checker = { provider: "codex", effort: "medium" };
    expect(routeFor(config, "fact_checker")).toEqual({ provider: "codex", model: "gpt-6.3-astra", effort: "medium" });
    expect(routeFor(config, "writer").provider).toBe("claude-code");
  });
});

describe("config edits", () => {
  it("changes only the edited values and keeps comments, alignment and line endings", async () => {
    const { setYamlValue, getYamlValue } = await import("../src/core/yaml-edit");
    const src = "llm:\r\n  default: { provider: claude-code, model: claude-opus-5-6 }   # who works\r\n  roles:\r\n    writer:         { effort: high }\r\n    fact_checker:   { effort: high }    # second opinion\r\nvoice:\r\n  provider: sapi\r\n  elevenlabs: { voiceId: \"\", modelId: eleven_v4 }\r\n";
    let t = setYamlValue(src, ["llm", "default"], { provider: "codex", model: "gpt-6.3-astra" });
    t = setYamlValue(t, ["llm", "roles", "fact_checker"], { ...(getYamlValue(t, ["llm", "roles", "fact_checker"]) as object), provider: "codex" });
    t = setYamlValue(t, ["voice", "elevenlabs", "voiceId"], "Ab12/x");
    t = setYamlValue(t, ["voice", "provider"], "elevenlabs");
    expect(t).toBe("llm:\r\n  default: { provider: codex, model: gpt-6.3-astra }   # who works\r\n  roles:\r\n    writer:         { effort: high }\r\n    fact_checker:   { effort: high, provider: codex }    # second opinion\r\nvoice:\r\n  provider: elevenlabs\r\n  elevenlabs: { voiceId: Ab12/x, modelId: eleven_v4 }\r\n");
    expect(() => setYamlValue(src, ["llm", "nope"], 1)).toThrow(/no llm.nope/);
  });
});
