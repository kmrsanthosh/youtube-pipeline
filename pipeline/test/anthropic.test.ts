// The Claude API adapter's handling of how an answer ends, with a stand-in for the API client.
import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AnthropicLlm } from "../src/adapters/anthropic";
import { LlmRefusalError, LlmSchemaStopError, LlmTruncatedError, type LlmRequest } from "../src/ports/llm";

type Sent = { model: string; output_config: { effort: string; format?: Record<string, unknown> } };

function adapter(answers: { stop: string; text: string }[]) {
  const sent: Sent[] = [];
  const client = {
    beta: {
      messages: {
        stream: (params: Sent) => {
          const a = answers[sent.length]!;
          sent.push(params);
          return {
            finalMessage: async () => ({
              model: params.model,
              stop_reason: a.stop,
              content: [{ type: "text", text: a.text }],
              usage: { input_tokens: 10, output_tokens: 5 },
            }),
          };
        },
      },
    },
  } as unknown as Anthropic;
  return { llm: new AnthropicLlm({ refusalFallback: true, client }), sent };
}

const req = {
  role: "writer",
  label: "test",
  system: "s",
  input: [{ type: "text", text: "hi" }],
  output: { name: "Out", schema: z.object({ a: z.number().nullable() }) },
} as LlmRequest;
const route = { model: "claude-opus-5-6", effort: "high" as const };

describe("Claude API adapter", () => {
  it("sends the schema without a parser and without keywords outside JSON Schema", async () => {
    const { llm, sent } = adapter([{ stop: "end_turn", text: '{"a":1}' }]);
    expect((await llm.run(req, route)).text).toBe('{"a":1}');
    expect(Object.keys(sent[0]!.output_config.format!).sort()).toEqual(["schema", "type"]);
    expect(JSON.stringify(sent[0]!.output_config.format)).not.toContain('"nullable"');
  });

  it("asks once more when the answer broke its schema, and counts both answers' tokens", async () => {
    const { llm, sent } = adapter([
      { stop: "schema_enforcement_failed", text: '{"a":' },
      { stop: "end_turn", text: '{"a":2}' },
    ]);
    const r = await llm.run(req, route);
    expect(r.text).toBe('{"a":2}');
    expect(sent).toHaveLength(2);
    expect(r.usage.outputTokens).toBe(10);
  });

  it("names the reason when an answer can't be used", async () => {
    const bad = { stop: "schema_enforcement_failed", text: "{" };
    await expect(adapter([bad, bad]).llm.run(req, route)).rejects.toThrow(LlmSchemaStopError);
    await expect(adapter([{ stop: "max_tokens", text: '{"a":' }]).llm.run(req, route)).rejects.toThrow(LlmTruncatedError);
    await expect(adapter([{ stop: "refusal", text: "" }]).llm.run(req, route)).rejects.toThrow(LlmRefusalError);
  });
});
