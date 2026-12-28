import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { SCENE_LOOKS } from "../checks/look";
import { DAYS } from "./schedule";
import { MAX_SHORTS } from "./shorts";

export const EffortSchema = z.enum(["low", "medium", "high", "xhigh", "max"]);
export type Effort = z.infer<typeof EffortSchema>;

export const ROLES = [
  "scout",
  "researcher",
  "writer",
  "editor",
  "explorer",
  "fact_checker",
  "policy_linter",
  "visual_planner",
  "qa_vision",
  "packager",
  "repurposer",
  "analyst",
] as const;
export type Role = (typeof ROLES)[number];

const SlotSchema = z.object({ day: z.enum(DAYS), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use 24-hour "HH:MM"') });
/** One Short is made for each slot in `shorts`. */
const ShortSlots = z.array(SlotSchema).min(1).max(MAX_SHORTS).refine((s) => new Set(s.map((x) => `${x.day} ${x.time}`)).size === s.length, "two Shorts can't share a day and time");
const ScheduleSchema = z.object({ timeZone: z.string(), video: SlotSchema, shorts: ShortSlots });
const SCHEDULE: z.infer<typeof ScheduleSchema> = { timeZone: "America/New_York", video: { day: "sunday", time: "10:00" }, shorts: [{ day: "tuesday", time: "16:00" }, { day: "friday", time: "16:00" }] };

const ModelRef = z.object({ provider: z.string(), model: z.string() });
const RoleRoute = z.object({
  provider: z.string().optional(),
  model: z.string().optional(),
  effort: EffortSchema.default("medium"),
  batch: z.boolean().optional(),
});
const Price = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number(),
  cacheWrite: z.number(),
});

export const ConfigSchema = z.object({
  channel: z.string(),
  llm: z.object({
    default: ModelRef,
    refusalFallback: z.boolean().default(true),
    /** OpenAI's Codex CLI (`codex exec`) on your ChatGPT plan. */
    codex: z
      .object({
        model: z.string().default("gpt-6.3-astra"),
        maxEffort: EffortSchema.default("max"),
        command: z.string().default(""),
      })
      .default({ model: "gpt-6.3-astra", maxEffort: "max", command: "" }),
    roles: z.record(z.enum(ROLES), RoleRoute),
  }),
  prices: z
    .object({ webSearchPer1000: z.number() })
    .catchall(z.union([Price, z.number()])),
  /** The topic scout: whose films it watches for hits, and how much of the day's 10,000 free YouTube lookups it may use. */
  scout: z
    .object({
      watch: z.array(z.string()).default([]),
      discover: z.array(z.string()).default([]),
      maxUnits: z.number().int().default(5000),
      candidates: z.number().int().default(30),
    })
    .default({ watch: [], discover: [], maxUnits: 5000, candidates: 30 }),
  budgets: z.object({ perVideoUsd: z.number(), perScoutUsd: z.number() }),
  checkpoints: z.object({ A: z.enum(["manual", "auto"]), B: z.enum(["manual", "auto"]), C: z.enum(["manual", "auto"]).default("manual") }),
  research: z.object({
    minSources: z.number().int(),
    minPrimarySources: z.number().int(),
    maxShareFromOneSource: z.number(),
    maxSourcesToSnapshot: z.number().int(),
    maxSearches: z.number().int(),
    maxSourceChars: z.number().int(),
    secUserAgent: z.string().default(""),
  }),
  script: z.object({
    minWords: z.number().int(),
    maxWords: z.number().int(),
    repairRounds: z.number().int(),
    /** Whole plans and drafts made side by side; a blind panel picks the one to go on with. */
    plans: z.number().int().min(1).max(3).default(3),
    drafts: z.number().int().min(1).max(2).default(2),
    /** Times the script is scored as a viewer and rewritten where it sags; a rewrite has to win blind to be kept. */
    holdRounds: z.number().int().min(0).max(4).default(2),
  }),
  similarity: z.object({ window: z.number().int(), maxShingleOverlap: z.number() }),
  visuals: z.object({
    enabledTypes: z.array(z.string()),
    minEvidenceShare: z.number(),
    /** Photographs, film and source pages: the share of the film that shows something real. */
    minRealShare: z.number().default(0),
    /** Scenes, charts, maps and diagrams that move and explain. */
    minAnimatedShare: z.number().default(0),
    /** Still photographs filling the frame, at most. */
    maxStillShare: z.number().default(1),
    /** Drawn objects are a seasoning: more than a couple and the film looks like clip art. */
    maxCutouts: z.number().int().default(99),
    maxAiShare: z.number(),
    maxSameTypeSeconds: z.number(),
    shotSeconds: z.tuple([z.number(), z.number()]),
    /** The opening is cut faster: for its first `seconds`, shots average at most `average` and may be as short as `shortest`. */
    opening: z.object({ seconds: z.number(), average: z.number(), shortest: z.number() }).default({ seconds: 30, average: 3.5, shortest: 1.4 }),
    wordsPerMinute: z.number(),
  }),
  assets: z.object({
    wikimediaUserAgent: z.string(),
    musicDir: z.string(),
    /** Your own clips; the file name says what each one shows. */
    footageDir: z.string().default("library/footage"),
    /** Your own photographs, named the same way. */
    photosDir: z.string().default("library/photos"),
    /** Also search Openverse (Flickr, museums and more), keeping only CC0, CC BY and public domain. */
    openverse: z.boolean().default(true),
    /** The model looks at the candidates and picks the one that fits, or none. */
    pickByEye: z.boolean().default(true),
    /** Show the real source page, photographed, instead of a typeset copy (short extracts of primary sources). */
    pageShots: z.boolean().default(true),
    /** Zooms from the air: public-domain imagery, with the place looked up in OpenStreetMap. */
    aerial: z.boolean().default(true),
    /** Make each zoom in Google Earth Studio, which looks far better; waits for you if it can't. */
    earthStudio: z.boolean().default(false),
  }),
  voice: z.object({
    provider: z.enum(["sapi", "kokoro", "elevenlabs", "fish", "recorded"]),
    kokoro: z.object({ voice: z.string(), speed: z.number() }).default({ voice: "af_heart", speed: 0.96 }),
    sapiVoice: z.string().default(""),
    elevenlabs: z.object({
      voiceId: z.string(),
      modelId: z.string(),
      stability: z.number().nullable().default(null),
      directions: z.boolean().default(false),
      outputFormat: z.string().default("mp3_44100_192"),
    }),
    fish: z.object({ voiceId: z.string(), model: z.string(), directions: z.boolean() }).default({ voiceId: "", model: "drama-3", directions: true }),
    alignModel: z.string().default("base.en"),
    checkTranscript: z.boolean().default(true),
    /** How fast the finished reading plays, at the same pitch: 1 = as the voice came. */
    pace: z.number().min(0.85).max(1.25).default(1),
    /** Pauses between paragraphs: inside a beat, between beats, and under a chapter card. */
    paragraphGapMs: z.number(),
    beatGapMs: z.number().default(750),
    chapterGapMs: z.number().default(2700),
    /** The silence after a paragraph marked to land (script: hold). */
    holdGapMs: z.number().default(1500),
    /** Fresh readings of a paragraph whose words can't be heard back clearly. */
    autoRetakes: z.number().int().min(0).max(3).default(1),
    targetLufs: z.number(),
  }),
  sound: z
    .object({
      /** auto: a track from your library if there is one, else an original score written in code. */
      music: z.enum(["auto", "library", "generated", "none"]).default("auto"),
      /** Music loudness relative to the narrator, in LU: while they speak, and in the pauses. */
      musicUnderLu: z.number().default(-25),
      musicOpenLu: z.number().default(-19),
      /** moments: under the opening, the turns, the reveal and the ending. throughout: from start to end. */
      musicWhere: z.enum(["moments", "throughout"]).default("moments"),
      sfx: z.boolean().default(true),
      sfxGainDb: z.number().default(0),
    })
    .default({ music: "auto", musicUnderLu: -25, musicOpenLu: -19, musicWhere: "moments", sfx: true, sfxGainDb: 0 }),
  blender: z
    .object({ enabled: z.boolean(), command: z.string(), maxShots: z.number().int(), samples: z.number().int(), timeoutMinutes: z.number(),
      /** Scenes built from a description (shot type "staged") in a film of 15 minutes; other lengths get their share. 0: none. */
      maxScenes: z.number().int().default(18),
      sceneProfile: z.enum(["preview", "development", "standard", "high", "final"]).default("standard"),
      /** paper: everything folded from card, like the rest of the film. real: lifelike people, things and light. */
      look: z.enum(SCENE_LOOKS).default("paper"),
      /** Lines of picture height; the film scales it up like any clip. */
      sceneHeight: z.number().int().default(1080),
      sceneTimeoutMinutes: z.number().default(180),
      /** A test picture this good (of 10) is not improved further; one below leastScore is not used. */
      goodScore: z.number().default(7.5),
      leastScore: z.number().default(5.5),
      reviewRounds: z.number().int().default(2),
      /** People made for each film. Off: the standing cast plays everybody. */
      newPeople: z.boolean().default(true),
      /** Thumbnail ideas drawn in Blender for one film. */
      maxThumbnails: z.number().int().default(2),
      /** Scenes made upright for each Short. 0: none. */
      shortScenes: z.number().int().default(6),
    })
    .default({ enabled: false, command: "auto", maxShots: 4, samples: 48, timeoutMinutes: 20, maxScenes: 18, sceneProfile: "standard", look: "paper", sceneHeight: 1080, sceneTimeoutMinutes: 180, goodScore: 7.5, leastScore: 5.5, reviewRounds: 2, newPeople: true, maxThumbnails: 2, shortScenes: 6 }),
  gpu: z
    .object({
      /** Part of the graphics card's name that must do the drawing. Empty accepts any card. */
      require: z.string(),
      /** Browsers drawing parts of the film side by side, and the tabs in each. */
      browsers: z.number().int().min(1).max(6).default(2),
      tabs: z.number().int().min(1).max(16).default(3),
    })
    .default({ require: "NVIDIA", browsers: 2, tabs: 3 }),
  publish: z
    .object({
      categoryId: z.string(),
      defaultLanguage: z.string(),
      notifySubscribers: z.boolean(),
      playlists: z.record(z.string(), z.string()).default({}),
      containsSyntheticMedia: z.union([z.literal("auto"), z.boolean()]),
      /** Languages to translate the title and description into (YouTube localizations). */
      localizations: z.array(z.string()).default([]),
      /** Upload and schedule a film, then its Shorts, once you approve the final cut. */
      auto: z.boolean().default(true),
      schedule: ScheduleSchema.default(SCHEDULE),
    })
    .default({ categoryId: "27", defaultLanguage: "en", notifySubscribers: true, playlists: {}, containsSyntheticMedia: "auto", localizations: [], auto: true, schedule: SCHEDULE }),
  links: z.object({ site: z.string(), newsletter: z.string(), channel: z.string().default("") }).default({ site: "", newsletter: "", channel: "" }),
  tutorial: z
    .object({
      research: z.object({ minSources: z.number(), minPrimarySources: z.number(), maxShareFromOneSource: z.number() }),
      maxExploreActions: z.number().int(),
      headless: z.boolean(),
      riskyPattern: z.string(),
      maskSelectors: z.array(z.string()),
      maskPatterns: z.array(z.string()),
      affiliates: z.record(z.string(), z.object({ url: z.string(), terms: z.string().optional() })).default({}),
    })
    .default({
      research: { minSources: 2, minPrimarySources: 1, maxShareFromOneSource: 1 },
      maxExploreActions: 40,
      headless: true,
      riskyPattern: "delete|remove|buy|purchase|pay|checkout|subscribe|upgrade|send|invite|publish",
      maskSelectors: ["input[type=password]"],
      maskPatterns: [],
      affiliates: {},
    }),
  render: z.object({
    fps: z.number().int(),
    width: z.number().int(),
    height: z.number().int(),
    burnSubtitles: z.boolean(),
    /** nvenc: the NVIDIA card's own video encoder. x264: the processor, which at 4K holds the render back. */
    encoder: z.enum(["nvenc", "x264"]).default("x264"),
    /** nvenc's quality level, as crf is x264's: lower is better and bigger. */
    cq: z.number().int().min(1).max(51).default(21),
    crf: z.number().int(),
    /** Output size multiplier: 2 renders the 1080p design at 3840x2160. */
    scale: z.number().min(1).max(3).default(1),
    x264Preset: z.enum(["ultrafast", "superfast", "veryfast", "faster", "fast", "medium", "slow", "slower", "veryslow"]).default("medium"),
    /** jpeg is captured at quality 100, which the finished video can't be told apart from; png is lossless and half as fast. */
    frameFormat: z.enum(["png", "jpeg"]).default("png"),
  }),
  qa: z
    .object({
      /** Look at a frame of every shot with a vision model before checkpoint C. */
      visionCheck: z.boolean().default(true),
      /** Look at a still of every shot before the long render, and repair what can be repaired. */
      storyboard: z.boolean().default(true),
      /** How often a shot with a problem is put right and looked at again before it is taken out, and how often the finished film may go back. */
      repairRounds: z.number().int().min(0).max(6).default(3),
    })
    .default({ visionCheck: true, storyboard: true, repairRounds: 3 }),
});
export type Config = z.infer<typeof ConfigSchema>;
export type ModelPrice = z.infer<typeof Price>;

export const BibleSchema = z.object({
  kind: z.enum(["documentary", "tutorial"]).default("documentary"),
  name: z.string(),
  positioning: z.string(),
  audience: z.string(),
  series: z.array(z.string()),
  voice: z.object({ narrator: z.string(), rules: z.array(z.string()) }),
  banned_phrases: z.array(z.string()),
  humor: z
    .object({ style: z.string(), frequency: z.string(), rules: z.array(z.string()), examples: z.array(z.string()) })
    .default({ style: "", frequency: "", rules: [], examples: [] }),
  ai_tells: z.object({ phrases: z.array(z.string()), notXbutY: z.boolean() }).default({ phrases: [], notXbutY: true }),
  alarm_words: z.array(z.string()),
  structures: z.array(z.object({ id: z.string(), description: z.string() })).min(2),
  rotation: z.object({ noRepeatInARow: z.boolean(), maxShareOfLast10: z.number() }),
  title_shapes: z.array(z.string()),
  policy_rules: z.array(z.string()),
  visual_style: z.string(),
  disclosure: z.record(z.string(), z.string()),
});
export type Bible = z.infer<typeof BibleSchema>;

export interface RouteFor {
  provider: string;
  model: string;
  effort: Effort;
}

export const CLAUDE_MODEL = "claude-opus-5-6";

/** The model a provider uses when a role names the provider but no model. */
export function defaultModelFor(config: Config, provider: string): string {
  if (provider === config.llm.default.provider) return config.llm.default.model;
  if (provider === "codex") return config.llm.codex.model;
  return CLAUDE_MODEL;
}

export function routeFor(config: Config, role: Role): RouteFor {
  const r = config.llm.roles[role];
  const provider = r?.provider ?? config.llm.default.provider;
  return {
    provider,
    model: r?.model ?? defaultModelFor(config, provider),
    effort: r?.effort ?? "medium",
  };
}

export function priceFor(config: Config, model: string): ModelPrice | undefined {
  const p = config.prices[model];
  return typeof p === "object" ? p : undefined;
}

function readYaml(file: string): unknown {
  return parseYaml(fs.readFileSync(file, "utf8"));
}

function formatZodError(file: string, err: z.ZodError): string {
  const lines = err.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`);
  return `${file} is invalid:\n${lines.join("\n")}`;
}

/** Root of the pipeline package (the folder holding config.yaml). */
export function pipelineRoot(): string {
  return process.env.PIPELINE_ROOT ?? process.cwd();
}

export function loadConfig(root = pipelineRoot()): Config {
  const file = path.join(root, "config.yaml");
  const parsed = ConfigSchema.safeParse(readYaml(file));
  if (!parsed.success) throw new Error(formatZodError(file, parsed.error));
  return parsed.data;
}

export function loadBible(root: string, channel: string): Bible {
  const file = path.join(root, "bible", `${channel}.yaml`);
  const parsed = BibleSchema.safeParse(readYaml(file));
  if (!parsed.success) throw new Error(formatZodError(file, parsed.error));
  return parsed.data;
}
