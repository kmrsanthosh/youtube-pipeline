// The only language-model surface a stage may use. Stages never import a vendor SDK.
import type { z } from "zod";
import type { Effort, Role } from "../core/config";
import type { Limit } from "../core/usage-limit";

export interface LlmCapabilities {
  serverWebSearch: boolean; // provider runs searches inside the request
  serverWebFetch: boolean;
  citations: boolean; // provider returns quote-level citations
  structuredOutput: boolean; // provider enforces a JSON schema
  vision: boolean;
  pdfInput: boolean;
  batch: boolean; // discounted asynchronous batches
  promptCaching: boolean;
  samplingParams: boolean; // Claude Opus 5.6 rejects them
  forcedToolChoice: boolean; // Claude Opus 5.6 rejects it
}

export type ContentPart =
  | { type: "text"; text: string }
  /** A saved source document, plain text. */
  | { type: "document"; title: string; text: string }
  | { type: "pdf"; title: string; base64: string }
  | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp"; base64: string };

/** Provider-run tools. A provider without them gets a search port instead (stage code checks capabilities). */
export type ToolSpec =
  | { kind: "web_search"; maxUses: number; allowedDomains?: string[]; blockedDomains?: string[] }
  | { kind: "web_fetch"; maxUses: number; allowedDomains?: string[]; blockedDomains?: string[] };

export interface LlmRequest<T = unknown> {
  role: Role; // config maps it to provider, model and effort
  /** Stable text first, so the provider can cache it. */
  system: string;
  input: ContentPart[];
  tools?: ToolSpec[];
  /** Validated again by our own code (zod), whatever the provider promises. */
  output?: { name: string; schema: z.ZodType<T> };
  effort?: Effort; // overrides the role's effort
  /** Short label for logs and the cost ledger, e.g. "research.extract S4". */
  label: string;
}

export interface SearchHit {
  url: string;
  title: string;
  pageAge?: string | null;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
}

export interface LlmResult {
  text: string;
  searchHits: SearchHit[];
  usage: LlmUsage;
  model: string;
  /** True when the provider's refusal fallback answered instead of the routed model. */
  servedByFallback: boolean;
  /** Cost the provider reported (e.g. Claude Code's API-rate estimate); preferred over our price table. */
  reportedUsd?: number;
}

export interface LlmClient {
  readonly name: string;
  readonly capabilities: LlmCapabilities;
  /** How many calls may run at once (default 3). */
  readonly concurrency?: number;
  /** Streaming, retries and refusals are handled inside. Returns raw text; callers validate. */
  run(req: LlmRequest, route: { provider: string; model: string; effort: Effort }): Promise<LlmResult>;
}

/** The subscription's usage limit has run out. Nothing is wrong: the same call works once it resets. */
export class UsageLimitError extends Error {
  constructor(readonly limit: Limit) {
    super(`${limit.by}'s usage limit has run out: ${limit.said}`);
  }
}

export class LlmRefusalError extends Error {
  constructor(
    readonly label: string,
    readonly category: string | null,
    explanation: string | null,
  ) {
    super(`Model declined "${label}"${category ? ` (${category})` : ""}${explanation ? `: ${explanation}` : ""}`);
  }
}

export class LlmTruncatedError extends Error {
  constructor(readonly label: string) {
    super(`Model output for "${label}" hit max_tokens and was cut off`);
  }
}

export class LlmSchemaStopError extends Error {
  constructor(readonly label: string) {
    super(`Model output for "${label}" never matched the required schema, even when asked again`);
  }
}
