// Claude adapter: translates the provider-neutral LlmRequest into Claude API calls.
// API facts (December 2026, @anthropic-ai/sdk 1.23): Opus 5.5 always thinks, effort defaults to
// "medium" so we set it per role, sampling params and forced tool_choice are rejected, refusals
// arrive as stop_reason "refusal", and long server-tool turns can stop with "pause_turn".
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Effort } from "../core/config";
import {
  LlmRefusalError,
  LlmTruncatedError,
  type ContentPart,
  type LlmCapabilities,
  type LlmClient,
  type LlmRequest,
  type LlmResult,
  type SearchHit,
  type ToolSpec,
} from "../ports/llm";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaContentBlockParam = Anthropic.Beta.Messages.BetaContentBlockParam;
type BetaToolUnion = Anthropic.Beta.Messages.BetaToolUnion;
type BetaMessage = Anthropic.Beta.Messages.BetaMessage;

const MAX_PAUSE_RESUMES = 5;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export interface AnthropicAdapterOptions {
  refusalFallback: boolean;
  client?: Anthropic;
}

export class AnthropicLlm implements LlmClient {
  readonly name = "anthropic";
  readonly capabilities: LlmCapabilities = {
    serverWebSearch: true,
    serverWebFetch: true,
    citations: true,
    structuredOutput: true,
    vision: true,
    pdfInput: true,
    batch: true,
    promptCaching: true,
    samplingParams: false,
    forcedToolChoice: false,
  };
  private readonly client: Anthropic;

  constructor(private readonly opts: AnthropicAdapterOptions) {
    // Resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
    this.client = opts.client ?? new Anthropic();
  }

  async run(req: LlmRequest, route: { model: string; effort: Effort }): Promise<LlmResult> {
    const messages: BetaMessageParam[] = [{ role: "user", content: req.input.map(toBlock) }];
    const tools = req.tools?.map(toTool);
    const outputConfig: Record<string, unknown> = { effort: route.effort };
    if (req.output) outputConfig.format = betaZodOutputFormat(req.output.schema);

    const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 };
    const searchHits: SearchHit[] = [];
    let servedByFallback = false;
    let final: BetaMessage | undefined;

    for (let attempt = 0; attempt <= MAX_PAUSE_RESUMES; attempt++) {
      const stream = this.client.beta.messages.stream({
        model: route.model,
        max_tokens: 64000,
        // The system prompt is the stable prefix (bible + instructions); cache it.
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages,
        ...(tools?.length ? { tools } : {}),
        output_config: outputConfig as Anthropic.Beta.Messages.BetaOutputConfig,
        ...(this.opts.refusalFallback ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
      });
      const msg = await stream.finalMessage();
      final = msg;

      usage.inputTokens += msg.usage.input_tokens;
      usage.outputTokens += msg.usage.output_tokens;
      usage.cacheReadTokens += msg.usage.cache_read_input_tokens ?? 0;
      usage.cacheWriteTokens += msg.usage.cache_creation_input_tokens ?? 0;
      usage.webSearches += msg.usage.server_tool_use?.web_search_requests ?? 0;
      if ((msg.usage.iterations ?? []).some((it) => it.type === "fallback_message")) servedByFallback = true;

      for (const block of msg.content) {
        if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          for (const r of block.content) searchHits.push({ url: r.url, title: r.title, pageAge: r.page_age });
        }
      }

      // Check the stop reason before reading any content.
      if (msg.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: msg.content as BetaContentBlockParam[] });
        continue;
      }
      break;
    }
    if (!final) throw new Error(`No response for "${req.label}"`);
    if (final.stop_reason === "pause_turn") {
      throw new Error(`"${req.label}" was still paused after ${MAX_PAUSE_RESUMES} resumes`);
    }
    if (final.stop_reason === "refusal") {
      throw new LlmRefusalError(req.label, final.stop_details?.category ?? null, final.stop_details?.explanation ?? null);
    }
    if (final.stop_reason === "max_tokens") throw new LlmTruncatedError(req.label);

    const text = final.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return { text, searchHits, usage, model: final.model, servedByFallback };
  }
}

function toBlock(part: ContentPart): BetaContentBlockParam {
  switch (part.type) {
    case "text":
      return { type: "text", text: part.text };
    case "document":
      return {
        type: "document",
        title: part.title,
        source: { type: "text", media_type: "text/plain", data: part.text },
      };
    case "pdf":
      return {
        type: "document",
        title: part.title,
        source: { type: "base64", media_type: "application/pdf", data: part.base64 },
      };
    case "image":
      return { type: "image", source: { type: "base64", media_type: part.mediaType, data: part.base64 } };
  }
}

function toTool(spec: ToolSpec): BetaToolUnion {
  const domains = {
    ...(spec.allowedDomains?.length ? { allowed_domains: spec.allowedDomains } : {}),
    ...(spec.blockedDomains?.length ? { blocked_domains: spec.blockedDomains } : {}),
  };
  if (spec.kind === "web_search") {
    return { type: "web_search_20260318", name: "web_search", max_uses: spec.maxUses, ...domains };
  }
  return { type: "web_fetch_20260318", name: "web_fetch", max_uses: spec.maxUses, ...domains };
}
