// Tutorial artifacts: the demo spec, the explorer's actions and log, the codified script, and the
// recording's timeline.
import { z } from "zod";

export const TutorialRequestSchema = z.object({
  tool: z.string(),
  task: z.string(),
  startUrl: z.string().nullable(),
  docsDomains: z.array(z.string()),
});
export type TutorialRequest = z.infer<typeof TutorialRequestSchema>;

export const VerifyCheck = z.object({
  type: z.enum(["url_contains", "text_visible"]),
  value: z.string(),
});

export const DemoSpecLlm = z.object({
  goal: z.string().describe("One sentence: what the viewer will have done by the end"),
  toolVersion: z.string().describe("The version or release the docs describe, or 'current web app'"),
  startUrl: z.string(),
  allowedDomains: z.array(z.string()).describe("Every domain the task needs; the browser may visit no others"),
  prerequisites: z.array(z.string()),
  steps: z.array(z.object({ title: z.string(), instruction: z.string(), claims: z.array(z.string()) })),
  expectedResult: z.string(),
  verify: z.array(VerifyCheck).describe("How code can confirm the task worked at the end"),
  commonMistakes: z.array(z.string()),
  originalTest: z.object({
    question: z.string().describe("What this video finds out that the docs don't say"),
    measure: z.enum(["action_count", "failures", "output_text"]),
  }),
  risky: z.boolean().describe("True only if the task must create, send, publish or pay for something real"),
});
export type DemoSpec = z.infer<typeof DemoSpecLlm>;

export const Target = z.object({
  role: z.string().nullable().describe("ARIA role from the snapshot, e.g. button, link, textbox"),
  name: z.string().nullable().describe("The accessible name exactly as in the snapshot"),
  text: z.string().nullable().describe("Visible text, only when role and name can't identify it"),
});

export const ActionLlm = z.object({
  action: z.enum(["click", "fill", "press", "select", "navigate", "wait", "done", "fail"]),
  target: Target,
  value: z.string().nullable().describe("Text to type, option to select, key to press (e.g. Enter) or URL to open"),
  step: z.number().int().describe("Index of the spec step this action belongs to"),
  why: z.string().describe("A few words, for the log"),
});
export type ActionLlmT = z.infer<typeof ActionLlm>;

export const LogEntrySchema = ActionLlm.extend({
  ok: z.boolean(),
  error: z.string().nullable(),
  url: z.string(),
  at: z.string(),
});
export type LogEntry = z.infer<typeof LogEntrySchema>;

export const CodifiedStepSchema = z.object({
  title: z.string(),
  actions: z.array(
    z.object({
      action: z.enum(["click", "fill", "press", "select", "navigate", "wait"]),
      target: Target,
      value: z.string().nullable(),
    }),
  ),
});
export const CodifiedSchema = z.object({
  tool: z.string(),
  startUrl: z.string(),
  allowedDomains: z.array(z.string()),
  verify: z.array(VerifyCheck),
  steps: z.array(CodifiedStepSchema),
});
export type Codified = z.infer<typeof CodifiedSchema>;

export const RecordingSchema = z.object({
  file: z.string(),
  width: z.number(),
  height: z.number(),
  durationMs: z.number(),
  recordedAt: z.string(),
  /** Where narration time 0 falls in the recording. */
  offsetMs: z.number(),
  /** Each section's start in the recording: the intro, each step, the outro. */
  sectionStartMs: z.array(z.number()),
  steps: z.array(z.object({ index: z.number(), title: z.string(), startMs: z.number(), endMs: z.number(), screenshot: z.string() })),
  clicks: z.array(z.object({ atMs: z.number(), x: z.number(), y: z.number(), step: z.number() })),
  verify: z.array(z.object({ type: z.string(), value: z.string(), ok: z.boolean() })),
  finalText: z.string(),
});
export type Recording = z.infer<typeof RecordingSchema>;
