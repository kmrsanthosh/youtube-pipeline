// Wires config, adapters and stages together. The CLI and the tests both build runs from here.
import path from "node:path";
import { AnthropicLlm } from "./adapters/anthropic";
import { ClaudeCodeLlm } from "./adapters/claude-code";
import { CodexLlm } from "./adapters/codex";
import { EdgarConnector } from "./adapters/edgar";
import { HttpFetcher } from "./adapters/http-fetcher";
import { loadBible, loadConfig, type Bible, type Config } from "./core/config";
import { appendHistory, readHistory } from "./core/history";
import { Llm } from "./core/llm-call";
import { FileCostSink, runStages, type Stage, type StageContext } from "./core/runner";
import type { VideoStore } from "./core/store";
import type { DataConnector, Fetcher } from "./ports/fetcher";
import type { LlmClient } from "./ports/llm";
import { ElevenLabsTts } from "./adapters/elevenlabs";
import { FishTts } from "./adapters/fish";
import { SapiTts } from "./adapters/sapi-tts";
import { CombinedSearch, OpenverseSearch } from "./adapters/openverse";
import { WikimediaFootage, WikimediaSearch } from "./adapters/wikimedia";
import type { FootageSearch, ImageSearch } from "./ports/assets";
import type { TtsClient } from "./ports/tts";
import { makeAssetsStage } from "./stages/assets";
import { editorStage } from "./stages/editor";
import { tutorialRenderStage } from "./tutorial/render";
import { codifyStage, exploreStage, makeDocsStage, recordStage, specReviewStage, specStage, tutorialScriptStage, tutorialVerifyStage } from "./tutorial/stages";
import { exportStage } from "./stages/export";
import { finalStage, qaStage } from "./stages/qa";
import { ownedStage } from "./stages/owned";
import { makePackageStage } from "./stages/package";
import { YouTubeSuggest, type SearchSuggest } from "./adapters/search-demand";
import { renderStage } from "./stages/render";
import { soundStage } from "./stages/sound";
import { storyboardStage } from "./stages/storyboard";
import { scenes3dStage } from "./stages/scenes3d";
import { makeShortsStage } from "./stages/shorts";
import { visualPlanStage } from "./stages/visualplan";
import { makeVoiceStage } from "./stages/voice";
import { factcheckStage } from "./stages/factcheck";
import { outlineStage } from "./stages/outline";
import { researchStage } from "./stages/research";
import { reviewStage } from "./stages/review";
import { scriptStage } from "./stages/script";

/**
 * Phase 1, the script factory: research → checkpoint B → hand-off files.
 * Phase 2, the video factory: visual plan → assets → voice → render → QA → checkpoint C.
 */
export const STAGE_NAMES = ["research", "outline", "script", "editor", "factcheck", "review", "export", "visualplan", "assets", "voice", "scenes3d", "storyboard", "sound", "render", "qa", "final", "package", "owned", "shorts"] as const;

export function documentaryStages(adapters: Adapters): Stage[] {
  const stages = [
    researchStage,
    outlineStage,
    scriptStage,
    editorStage,
    factcheckStage,
    reviewStage,
    exportStage,
    visualPlanStage,
    makeAssetsStage(adapters.images, adapters.footage ?? (() => null)),
    makeVoiceStage(adapters.tts),
    scenes3dStage,
    storyboardStage,
    soundStage,
    renderStage,
    qaStage,
    finalStage,
    makePackageStage(adapters.suggest ?? null),
    ownedStage,
    makeShortsStage(adapters.tts),
  ];
  if (stages.map((s) => s.name).join() !== STAGE_NAMES.join()) throw new Error("stage list and STAGE_NAMES disagree");
  return stages;
}

/** The tutorial channel (plan: Tutorial pipeline), sharing the editor, checks, voice, QA and packaging. */
export const TUTORIAL_STAGE_NAMES = ["docs", "spec", "specreview", "explore", "codify", "script", "editor", "factcheck", "review", "export", "voice", "record", "verify", "render", "qa", "final", "package", "owned"] as const;

export function tutorialStages(adapters: Adapters, config: Config): Stage[] {
  const stages = [
    makeDocsStage(config.tutorial.research),
    specStage,
    specReviewStage,
    exploreStage,
    codifyStage,
    tutorialScriptStage,
    editorStage,
    factcheckStage,
    reviewStage,
    exportStage,
    makeVoiceStage(adapters.tts),
    recordStage,
    tutorialVerifyStage,
    tutorialRenderStage,
    qaStage,
    finalStage,
    makePackageStage(adapters.suggest ?? null),
    ownedStage,
  ];
  if (stages.map((s) => s.name).join() !== TUTORIAL_STAGE_NAMES.join()) throw new Error("tutorial stage list and names disagree");
  return stages;
}

export interface Adapters {
  llm: LlmClient;
  fetcher: Fetcher;
  data: DataConnector | null;
  /** Created on first use, so a missing key only matters once a stage needs it. */
  images: () => ImageSearch | null;
  /** Archival footage; missing in the demo and tests. */
  footage?: () => FootageSearch | null;
  tts: () => TtsClient;
  /** YouTube search suggestions for packaging; null in the demo and tests. */
  suggest?: SearchSuggest | null;
}

export function ttsFor(config: Config): TtsClient {
  switch (config.voice.provider) {
    case "elevenlabs":
      return new ElevenLabsTts(config.voice.elevenlabs);
    case "fish":
      return new FishTts(config.voice.fish.voiceId, config.voice.fish.model);
    case "recorded":
      throw new Error("the recorded voice has no synthesizer; the voice stage uses your recording");
    default:
      return new SapiTts(config.voice.sapiVoice);
  }
}

/** Sends each call to the adapter for its role's provider (config.yaml), creating adapters on first use. */
export class RoutingLlm implements LlmClient {
  readonly name = "routing";
  private readonly clients = new Map<string, LlmClient>();
  private readonly defaultClient: LlmClient;

  constructor(private readonly config: Config) {
    this.defaultClient = this.client(config.llm.default.provider);
  }

  private client(provider: string): LlmClient {
    let c = this.clients.get(provider);
    if (!c) {
      if (provider === "anthropic") c = new AnthropicLlm({ refusalFallback: this.config.llm.refusalFallback });
      else if (provider === "claude-code") c = new ClaudeCodeLlm();
      else if (provider === "codex") c = new CodexLlm({ maxEffort: this.config.llm.codex.maxEffort, command: this.config.llm.codex.command || undefined });
      else throw new Error(`Unknown model provider "${provider}" in config.yaml (use claude-code, codex or anthropic)`);
      this.clients.set(provider, c);
    }
    return c;
  }

  get capabilities() {
    return this.defaultClient.capabilities;
  }

  get concurrency() {
    return this.defaultClient.concurrency;
  }

  run(req: Parameters<LlmClient["run"]>[0], route: Parameters<LlmClient["run"]>[1]) {
    return this.client(route.provider).run(req, route);
  }
}

export function realAdapters(config: Config): Adapters {
  return {
    llm: new RoutingLlm(config),
    fetcher: new HttpFetcher(),
    data: config.research.secUserAgent.trim() ? new EdgarConnector(config.research.secUserAgent) : null,
    images: () => {
      const ua = config.assets.wikimediaUserAgent;
      return new CombinedSearch([new WikimediaSearch(ua), ...(config.assets.openverse ? [new OpenverseSearch(ua)] : [])]);
    },
    footage: () => new WikimediaFootage(config.assets.wikimediaUserAgent),
    tts: () => ttsFor(config),
    suggest: new YouTubeSuggest({ language: config.publish.defaultLanguage }),
  };
}

export type RunContext = StageContext & { stages: Stage[] };

export function buildContext(root: string, store: VideoStore, adapters: Adapters, overrides?: { config?: Config; bible?: Bible; tutorial?: boolean }): RunContext {
  const config = overrides?.config ?? loadConfig(root);
  const bible = overrides?.bible ?? loadBible(root, overrides?.tutorial ? "tutorial" : config.channel);
  const costs = new FileCostSink(path.join(store.dir, "costs.jsonl"));
  return {
    root,
    dataRoot: store.root,
    config,
    bible,
    store,
    llm: new Llm(adapters.llm, config, costs, config.budgets.perVideoUsd),
    fetcher: adapters.fetcher,
    data: adapters.data,
    history: () => readHistory(store.root),
    appendHistory: (row) => appendHistory(store.root, row),
    notesFor: (stage) => store.state().notes[stage] ?? [],
    stages: overrides?.tutorial ? tutorialStages(adapters, config) : documentaryStages(adapters),
  };
}

export async function runVideo(ctx: RunContext, opts: { until?: string } = {}) {
  return runStages(ctx, ctx.stages, opts);
}
