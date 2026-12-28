// Wires config, adapters and stages together. The CLI and the tests both build runs from here.
import path from "node:path";
import { AnthropicLlm } from "./adapters/anthropic";
import { ClaudeCodeLlm } from "./adapters/claude-code";
import { CodexLlm } from "./adapters/codex";
import { EdgarConnector } from "./adapters/edgar";
import { HttpFetcher } from "./adapters/http-fetcher";
import { loadBible, loadConfig, pipelineRoot, type Bible, type Config } from "./core/config";
import { videoLimit } from "./core/ai";
import { appendHistory, readHistory } from "./core/history";
import { Llm } from "./core/llm-call";
import { FileCostSink, runStages, type Stage, type StageContext } from "./core/runner";
import { onlyShorts } from "./core/shorts";
import type { VideoStore } from "./core/store";
import type { DataConnector, Fetcher } from "./ports/fetcher";
import type { LlmClient } from "./ports/llm";
import { ElevenLabsTts } from "./adapters/elevenlabs";
import { FishTts } from "./adapters/fish";
import { CombinedFootage, PrelingerFootage } from "./adapters/internet-archive";
import { rememberSearches } from "./adapters/search-cache";
import { PexelsPhotos, PixabayPhotos } from "./adapters/stock-photo";
import { OwnFootage, OwnPhotos, PexelsFootage, PixabayFootage, CoverrFootage } from "./adapters/stock-video";
import { KokoroTts } from "./adapters/kokoro";
import { OpenAerial, type AerialCamera } from "./adapters/aerial";
import { BrowserPageCamera } from "./adapters/page-camera";
import { SapiTts } from "./adapters/sapi-tts";
import { DvidsFootage } from "./adapters/dvids";
import { EuropeanaSearch } from "./adapters/europeana";
import { IsoRepublicSearch } from "./adapters/iso-republic";
import { SmithsonianSearch } from "./adapters/smithsonian";
import { CombinedSearch, OpenverseSearch } from "./adapters/openverse";
import { WikimediaFootage, WikimediaSearch } from "./adapters/wikimedia";
import type { FootageSearch, ImageSearch, PageCamera } from "./ports/assets";
import type { TtsClient } from "./ports/tts";
import { makeAssetsStage, type Sources } from "./stages/assets";
import { editorStage } from "./stages/editor";
import { tutorialRenderStage } from "./tutorial/render";
import { codifyStage, exploreStage, makeDocsStage, recordStage, specReviewStage, specStage, tutorialScriptStage, tutorialVerifyStage } from "./tutorial/stages";
import { exportStage } from "./stages/export";
import { finalStage, makeQaStage, shortsFinalStage } from "./stages/qa";
import { ownedStage } from "./stages/owned";
import { makeUploadStage } from "./stages/upload";
import { authedClient, keyedApi, signedIn, signedInApi, YouTubePublisher, type Publisher } from "./adapters/youtube";
import { makePackageStage, type RivalSource } from "./stages/package";
import { findRivals } from "./adapters/rivals";
import { YouTubeSearchField, type SearchField } from "./adapters/search-gap";
import { YouTubeRadar, type TopicRadar } from "./adapters/topic-radar";
import { YouTubeSuggest, type SearchSuggest } from "./adapters/search-demand";
import { renderStage } from "./stages/render";
import { soundStage } from "./stages/sound";
import { makeStoryboardStage } from "./stages/storyboard";
import { EarthStudio, type EarthRenderer } from "./adapters/earth-studio";
import { makeEarthStage } from "./stages/earth";
import { scenes3dStage } from "./stages/scenes3d";
import { makeShortsStage } from "./stages/shorts";
import { makeVisualPlanStage } from "./stages/visualplan";
import { makeVoiceStage } from "./stages/voice";
import { factcheckStage } from "./stages/factcheck";
import { makeOutlineStage } from "./stages/outline";
import { researchStage } from "./stages/research";
import { reviewStage } from "./stages/review";
import { scriptStage } from "./stages/script";

/**
 * Phase 1, the script factory: research → checkpoint B → hand-off files.
 * Phase 2, the video factory: visual plan → assets → voice → render → QA → checkpoint C.
 */
export const STAGE_NAMES = ["research", "outline", "script", "editor", "factcheck", "review", "export", "visualplan", "assets", "voice", "earth", "scenes3d", "storyboard", "sound", "render", "qa", "final", "package", "owned", "shorts", "upload"] as const;

export function documentaryStages(adapters: Adapters): Stage[] {
  const sources: Sources = { images: adapters.images, footage: adapters.footage ?? (() => null), pages: adapters.pages ?? (() => null), aerial: adapters.aerial ?? (() => null) };
  const stages = [
    researchStage,
    makeOutlineStage(adapters.suggest ?? null, adapters.field ?? null),
    scriptStage,
    editorStage,
    factcheckStage,
    reviewStage,
    exportStage,
    makeVisualPlanStage(adapters.images, adapters.footage ?? (() => null)),
    makeAssetsStage(sources.images, sources.footage, sources.pages, sources.aerial),
    makeVoiceStage(adapters.tts),
    makeEarthStage(adapters.earth ?? (() => null)),
    scenes3dStage,
    makeStoryboardStage(sources),
    soundStage,
    renderStage,
    makeQaStage(sources),
    finalStage,
    makePackageStage(adapters.suggest ?? null, adapters.field ?? null, adapters.rivals ?? null),
    ownedStage,
    makeShortsStage(adapters.tts, { ...sources, ...(adapters.upright ?? {}) }),
    makeUploadStage(adapters.youtube),
  ];
  if (stages.map((s) => s.name).join() !== STAGE_NAMES.join()) throw new Error("stage list and STAGE_NAMES disagree");
  return stages;
}

/** Shorts on a topic of their own, with no long film: the same research, the same Shorts, and the final check on them. */
export const SHORTS_STAGE_NAMES = ["research", "shorts", "final", "upload"] as const;

export function shortsStages(adapters: Adapters): Stage[] {
  const all = new Map(documentaryStages(adapters).map((s) => [s.name, s]));
  return SHORTS_STAGE_NAMES.map((n) => (n === "final" ? shortsFinalStage : all.get(n)!));
}

/** What a finished film still goes through when only its Shorts are made. */
export const JUST_SHORTS: readonly string[] = ["shorts", "upload"];

/** The steps this project has. */
export const stageNamesOf = (store: Pick<VideoStore, "state">, tutorial = false): readonly string[] => (tutorial ? TUTORIAL_STAGE_NAMES : onlyShorts(store) ? SHORTS_STAGE_NAMES : STAGE_NAMES);

/** The tutorial channel (plan: Tutorial pipeline), sharing the editor, checks, voice, QA and packaging. */
export const TUTORIAL_STAGE_NAMES = ["docs", "spec", "specreview", "explore", "codify", "script", "editor", "factcheck", "review", "export", "voice", "record", "verify", "render", "qa", "final", "package", "owned", "upload"] as const;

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
    makeQaStage(),
    finalStage,
    makePackageStage(adapters.suggest ?? null, adapters.field ?? null, adapters.rivals ?? null),
    ownedStage,
    makeUploadStage(adapters.youtube),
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
  /** Where Shorts look for pictures: like the two above, with upright ones first. Missing in the demo and tests. */
  upright?: { images: () => ImageSearch | null; footage: () => FootageSearch | null };
  /** Photographs source pages; missing in the demo and tests, where the page is typeset instead. */
  pages?: () => PageCamera | null;
  /** Satellite and aerial pictures for zooms; missing in the demo and tests, where a printed map is shown. */
  aerial?: () => AerialCamera | null;
  /** Makes zooms in Google Earth Studio; missing in the demo and tests. */
  earth?: () => EarthRenderer | null;
  tts: () => TtsClient;
  /** The channel finished films go to: null when nobody is signed in. Missing in the demo and tests, which never upload. */
  youtube?: (dataRoot: string) => Publisher | null;
  /** YouTube search suggestions for packaging; null in the demo and tests. */
  suggest?: SearchSuggest | null;
  /** Who ranks for a search now; needs YOUTUBE_API_KEY. */
  field?: SearchField | null;
  /** What people watch now, for the topic scout: null without a YouTube sign-in or key. */
  radar?: (dataRoot: string) => TopicRadar | null;
  /** Real videos, with their thumbnails, that a new title and thumbnail are ranked against. */
  rivals?: RivalSource;
}

export function ttsFor(config: Config): TtsClient {
  switch (config.voice.provider) {
    case "elevenlabs":
      return new ElevenLabsTts(config.voice.elevenlabs);
    case "fish":
      return new FishTts(config.voice.fish.voiceId, config.voice.fish.model);
    case "recorded":
      throw new Error("the recorded voice has no synthesizer; the voice stage uses your recording");
    case "kokoro":
      return new KokoroTts(config.voice.kokoro.voice, config.voice.kokoro.speed);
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

/** Archives: a week. Stock sites ask for a day, and their addresses expire after one. */
const WEEK = 24 * 7;
const DAY = 23;

export function realAdapters(config: Config): Adapters {
  const { PEXELS_API_KEY: pexels, PIXABAY_API_KEY: pixabay, COVERR_API_KEY: coverr, EUROPEANA_API_KEY: europeana, SMITHSONIAN_API_KEY: smithsonian, DVIDS_API_KEY: dvids, OPENVERSE_CLIENT_ID: ovId, OPENVERSE_CLIENT_SECRET: ovSecret } = process.env;
  const answers = path.join(pipelineRoot(), "data", "archive-searches");
  const ua = config.assets.wikimediaUserAgent;
  return {
    llm: new RoutingLlm(config),
    fetcher: new HttpFetcher(),
    data: config.research.secUserAgent.trim() ? new EdgarConnector(config.research.secUserAgent) : null,
    images: () => {
      return new CombinedSearch([
        new OwnPhotos(path.join(pipelineRoot(), config.assets.photosDir)),
        rememberSearches(new WikimediaSearch(ua), answers, WEEK),
        ...(config.assets.openverse ? [rememberSearches(new OpenverseSearch(ua, ovId && ovSecret ? { id: ovId, secret: ovSecret } : undefined), answers, WEEK)] : []),
        // A second question for each picture, so only with the registration that lifts the ten a day.
        ...(config.assets.openverse && ovId && ovSecret ? [rememberSearches(new OpenverseSearch(ua, { id: ovId, secret: ovSecret }, "stocksnap"), answers, WEEK)] : []),
        ...(europeana ? [rememberSearches(new EuropeanaSearch(europeana, ua), answers, WEEK)] : []),
        ...(smithsonian ? [rememberSearches(new SmithsonianSearch(smithsonian, ua), answers, WEEK)] : []),
        rememberSearches(new IsoRepublicSearch(ua), answers, WEEK),
        ...(pexels ? [rememberSearches(new PexelsPhotos(pexels), answers, DAY)] : []),
        ...(pixabay ? [rememberSearches(new PixabayPhotos(pixabay), answers, DAY)] : []),
      ]);
    },
    footage: () => new CombinedFootage([
      new OwnFootage(path.join(pipelineRoot(), config.assets.footageDir)),
      ...(pexels ? [rememberSearches(new PexelsFootage(pexels), answers, DAY)] : []),
      ...(pixabay ? [rememberSearches(new PixabayFootage(pixabay), answers, DAY)] : []),
      ...(coverr ? [rememberSearches(new CoverrFootage(coverr), answers, DAY)] : []),
      ...(dvids ? [rememberSearches(new DvidsFootage(dvids, ua), answers, WEEK)] : []),
      rememberSearches(new WikimediaFootage(ua), answers, WEEK), rememberSearches(new PrelingerFootage(ua), answers, WEEK)]),
    // For Shorts: upright stock first, and whatever is large enough for a strip of it to fill a phone.
    upright: {
      images: () => new CombinedSearch([
        new OwnPhotos(path.join(pipelineRoot(), config.assets.photosDir)),
        rememberSearches(new WikimediaSearch(ua), answers, WEEK),
        ...(config.assets.openverse ? [rememberSearches(new OpenverseSearch(ua, ovId && ovSecret ? { id: ovId, secret: ovSecret } : undefined), answers, WEEK)] : []),
        ...(europeana ? [rememberSearches(new EuropeanaSearch(europeana, ua), answers, WEEK)] : []),
        ...(smithsonian ? [rememberSearches(new SmithsonianSearch(smithsonian, ua), answers, WEEK)] : []),
        ...(pexels ? [rememberSearches(new PexelsPhotos(pexels, true), answers, DAY)] : []),
        ...(pixabay ? [rememberSearches(new PixabayPhotos(pixabay, true), answers, DAY)] : []),
      ]),
      footage: () => new CombinedFootage([
        new OwnFootage(path.join(pipelineRoot(), config.assets.footageDir)),
        ...(pexels ? [rememberSearches(new PexelsFootage(pexels, true), answers, DAY)] : []),
        ...(coverr ? [rememberSearches(new CoverrFootage(coverr, true), answers, DAY), rememberSearches(new CoverrFootage(coverr), answers, DAY)] : []),
        ...(pixabay ? [rememberSearches(new PixabayFootage(pixabay), answers, DAY)] : []),
        ...(dvids ? [rememberSearches(new DvidsFootage(dvids, ua), answers, WEEK)] : []),
        rememberSearches(new WikimediaFootage(ua), answers, WEEK),
      ]),
    },
    pages: () => (config.assets.pageShots ? new BrowserPageCamera() : null),
    aerial: () => (config.assets.aerial ? new OpenAerial(config.assets.wikimediaUserAgent) : null),
    earth: () => new EarthStudio(path.join(pipelineRoot(), "data", "browser", "earth-studio")),
    tts: () => ttsFor(config),
    youtube: (dataRoot) => (signedIn(dataRoot) ? new YouTubePublisher(authedClient(dataRoot)) : null),
    field: process.env.YOUTUBE_API_KEY ? new YouTubeSearchField(process.env.YOUTUBE_API_KEY, { language: config.publish.defaultLanguage }) : null,
    suggest: new YouTubeSuggest({ language: config.publish.defaultLanguage }),
    rivals: (dataRoot) => findRivals(dataRoot, radarFor(config, dataRoot)),
    radar: (dataRoot) => radarFor(config, dataRoot),
  };
}

function radarFor(config: Config, dataRoot: string): TopicRadar | null {
  const own = signedIn(dataRoot);
  const key = process.env.YOUTUBE_API_KEY;
  if (!own && !key) return null;
  const { watch, discover, maxUnits } = config.scout;
  return new YouTubeRadar(own ? signedInApi(dataRoot) : keyedApi(key!), { watch, discover, maxUnits, own, file: path.join(dataRoot, "data", "scout", "channels.json") });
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
    llm: new Llm(adapters.llm, config, costs, videoLimit(config)),
    fetcher: adapters.fetcher,
    data: adapters.data,
    history: () => readHistory(store.root),
    appendHistory: (row) => appendHistory(store.root, row),
    notesFor: (stage) => store.state().notes[stage] ?? [],
    stages: overrides?.tutorial ? tutorialStages(adapters, config) : onlyShorts(store) ? shortsStages(adapters) : documentaryStages(adapters),
  };
}

export async function runVideo(ctx: RunContext, opts: { until?: string } = {}) {
  const { store } = ctx;
  if (!store.state().justShorts) return runStages(ctx, ctx.stages, opts);
  // The film is done, and may be older than today's way of making films: running all of it would make it anew.
  const r = await runStages(ctx, ctx.stages.filter((s) => JUST_SHORTS.includes(s.name)), opts);
  if (r.stopped === "complete") store.updateState((s) => void delete s.justShorts);
  return r;
}
