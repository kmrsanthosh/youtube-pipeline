// Artifact schemas. "LLM" schemas are what a model returns (nullable, never optional, so they
// work with enforced structured output); the rest are what we store after code checks.
import { z } from "zod";

// ---------- Scout ----------
export const SlateLlm = z.object({
  topics: z.array(
    z.object({
      question: z.string().describe("The topic framed as a story question"),
      pitch: z.string(),
      lane: z.enum(["brand_decline", "fraud", "news_explainer", "hidden_mechanism", "tech_history", "business_model", "other"]),
      evergreen: z.boolean(),
      scores: z.object({
        demand: z.number(),
        competition: z.number().describe("Higher means less crowded"),
        tier1Appeal: z.number(),
        sponsorFit: z.number(),
        durability: z.number(),
        primarySources: z.number(),
        legalSafety: z.number().describe("Higher means lower legal risk"),
        productionEase: z.number(),
      }),
      evidence: z.string().describe("What the demand score rests on, with URLs"),
      originality: z.object({
        existingVideos: z.array(z.object({ title: z.string(), url: z.string().nullable(), note: z.string() })),
        unusedSources: z.array(z.string()),
        newAngle: z.string(),
      }),
      exploration: z.boolean().describe("True for the slot given to an untested group of topics"),
    }),
  ),
});
export type Slate = z.infer<typeof SlateLlm>;

// ---------- Research ----------
export const SourcePickLlm = z.object({
  sources: z.array(
    z.object({
      url: z.string(),
      title: z.string(),
      publisher: z.string(),
      kind: z.enum(["primary", "secondary"]),
      why: z.string(),
    }),
  ),
  tickers: z.array(z.string()).describe("US-listed tickers central to the story, for EDGAR data; empty if none"),
});

export const SourceSchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  publisher: z.string(),
  kind: z.enum(["primary", "secondary"]),
  retrieved: z.string(),
  file: z.string(),
  sha256: z.string(),
  chars: z.number(),
});
export type Source = z.infer<typeof SourceSchema>;

export const ClaimKind = z.enum(["number", "date", "fact", "quote", "allegation"]);

export const ClaimsLlm = z.object({
  claims: z.array(
    z.object({
      text: z.string().describe("The claim in your own words, one fact per claim"),
      kind: ClaimKind,
      value: z.number().nullable().describe("For number claims: the number, with percentages as fractions (-38% = -0.38)"),
      unit: z.string().nullable(),
      quote: z.string().describe("Word-for-word passage from the source that supports the claim; use ... to skip words"),
    }),
  ),
});

export const ClaimSchema = z.object({
  id: z.string(),
  text: z.string(),
  kind: ClaimKind,
  value: z.number().nullable(),
  unit: z.string().nullable(),
  source: z.string(),
  quote: z.string(),
  url: z.string(),
  retrieved: z.string(),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const RejectedClaimSchema = ClaimSchema.extend({ reason: z.string() });
export type RejectedClaim = z.infer<typeof RejectedClaimSchema>;

export const DataSeriesSchema = z.object({
  id: z.string(),
  title: z.string(),
  unit: z.string(),
  source: z.string(),
  points: z.array(z.object({ x: z.string(), y: z.number() })),
});
export type DataSeries = z.infer<typeof DataSeriesSchema>;

export const DossierLlm = z.object({
  summary: z.string(),
  timeline: z.array(z.object({ date: z.string(), event: z.string(), claims: z.array(z.string()) })),
  entities: z.array(z.object({ name: z.string(), role: z.string(), claims: z.array(z.string()) })),
  disputed: z.array(z.object({ point: z.string(), claims: z.array(z.string()) })),
  surprising: z.array(z.object({ fact: z.string(), claims: z.array(z.string()) })),
  openQuestions: z.array(z.string()),
});

export const DossierSchema = DossierLlm.extend({
  topic: z.string(),
  sources: z.array(SourceSchema),
  claims: z.array(ClaimSchema),
  rejected: z.array(RejectedClaimSchema),
  dataSeries: z.array(DataSeriesSchema),
  standards: z.object({
    sources: z.number(),
    primarySources: z.number(),
    maxShare: z.number(),
    maxShareSource: z.string().nullable(),
    passed: z.boolean(),
    problems: z.array(z.string()),
  }),
});
export type Dossier = z.infer<typeof DossierSchema>;

// ---------- Outline ----------
export const OutlineLlm = z.object({
  angles: z.array(z.object({ thesis: z.string(), hook: z.string(), whyItIsNew: z.string() })),
  chosenAngle: z.number().int().describe("Index into angles"),
  structure: z.string().describe("A structure id from the allowed list"),
  workingTitle: z.string(),
  titleShape: z.string(),
  computedInsight: z.object({
    question: z.string(),
    inputs: z.array(
      z.object({
        name: z.string().describe("A short variable name, letters and underscores only"),
        value: z.number(),
        claim: z.string().nullable().describe("Claim id the value comes from, or null if from a data series"),
        series: z.string().nullable().describe("Data series id and x value, e.g. 'D1@2023', or null"),
      }),
    ),
    expression: z.string().describe("Arithmetic over the input names, e.g. (profit / fees) * 100"),
    resultUnit: z.string(),
    chartIdea: z.string(),
  }),
  beats: z.array(
    z.object({
      title: z.string(),
      purpose: z.string(),
      claims: z.array(z.string()),
      approxSeconds: z.number(),
    }),
  ),
  chapters: z.array(z.object({ title: z.string(), beatIndex: z.number().int() })),
});
export type OutlineLlmT = z.infer<typeof OutlineLlm>;

export const OutlineSchema = OutlineLlm.extend({
  computedInsight: OutlineLlm.shape.computedInsight.extend({ result: z.number() }),
});
export type Outline = z.infer<typeof OutlineSchema>;

// ---------- Script ----------
export const ParagraphSchema = z.object({
  id: z.string(),
  beat: z.number().int(),
  text: z.string(),
  claims: z.array(z.string()),
  visualOnly: z.boolean().describe("True if the line only makes sense with the picture"),
});
export type Paragraph = z.infer<typeof ParagraphSchema>;

export const ScriptLlm = z.object({
  paragraphs: z.array(ParagraphSchema),
  cutMemo: z.array(z.object({ item: z.string(), reason: z.string() })),
});
export const ScriptSchema = ScriptLlm.extend({ wordCount: z.number(), revision: z.number().int() });
export type Script = z.infer<typeof ScriptSchema>;

export const TableReadLlm = z.object({
  notes: z.array(z.object({ paragraph: z.string(), problem: z.enum(["lost", "flat", "repeat", "tangle", "promise", "landing"]), note: z.string() })),
});

export const RevisedParagraphsLlm = z.object({ paragraphs: z.array(ParagraphSchema) });

// ---------- Fact and policy check ----------
export const Verdict = z.enum(["supported", "partly_supported", "unsupported", "contradicted"]);
export const ClaimCheckLlm = z.object({
  checks: z.array(
    z.object({
      paragraph: z.string(),
      claim: z.string(),
      verdict: Verdict,
      note: z.string(),
    }),
  ),
  uncitedFacts: z.array(z.object({ paragraph: z.string(), sentence: z.string() })),
});

export const PolicyLlm = z.object({
  flags: z.array(
    z.object({
      paragraph: z.string(),
      type: z.enum([
        "investment_advice",
        "credential_claim",
        "ai_persona",
        "unattributed_allegation",
        "advertiser_unfriendly",
        "invented_quote",
        "alarmist",
        "humor_risk",
        "other",
      ]),
      detail: z.string(),
      severity: z.enum(["block", "warn"]),
    }),
  ),
});

export const IssueSchema = z.object({
  paragraph: z.string().nullable(),
  source: z.enum(["code", "fact_checker", "policy"]),
  type: z.string(),
  detail: z.string(),
  severity: z.enum(["block", "warn"]),
});
export type Issue = z.infer<typeof IssueSchema>;

export const FactcheckSchema = z.object({
  rounds: z.number().int(),
  passed: z.boolean(),
  issues: z.array(IssueSchema),
  checks: ClaimCheckLlm.shape.checks,
  similarity: z.object({ maxOverlap: z.number(), against: z.string().nullable() }),
});
export type Factcheck = z.infer<typeof FactcheckSchema>;

// ---------- Visual plan (stage 6) ----------
// The model picks shot types and points at dossier data by id; numbers on screen always come from
// the dossier, never from the model.
export const SHOT_TYPES = ["chart", "document", "quote", "number", "timeline", "scene3d", "photo", "footage", "map", "flow", "statement", "insight", "share"] as const;
export const ShotType = z.enum(SHOT_TYPES);
export type ShotType = z.infer<typeof ShotType>;
/** Evidence visuals: built from the dossier's own data and documents. */
export const EVIDENCE_TYPES: ShotType[] = ["chart", "document", "timeline", "scene3d", "insight", "share"];
export const AI_TYPES: ShotType[] = [];

export const VisualPlanLlm = z.object({
  shots: z.array(
    z.object({
      paragraph: z.string().describe("Paragraph id the shot belongs to"),
      anchor: z.string().describe("The exact words in that paragraph where the shot starts (3-8 words, copied exactly)"),
      type: ShotType,
      heading: z.string().nullable().describe("Short on-screen heading, at most 8 words, or null"),
      claims: z.array(z.string()).describe("Claim ids the shot shows: chart bars, the document's quote, the quote, the number"),
      labels: z.array(z.string()).describe("For chart or scene3d shots built from claims: one short bar label per claim (e.g. 'FY2021'); otherwise empty"),
      series: z.array(z.string()).describe("Data series ids for chart or scene3d shots; otherwise empty"),
      timelineItems: z.array(z.number().int()).describe("Indexes into the dossier timeline for timeline shots; otherwise empty"),
      highlight: z.string().nullable().describe("Claim id or x label to draw in the accent colour, or null"),
      photoQuery: z.string().nullable().describe("For photo and footage shots: an archive search for a real picture (2-5 words); for a quote, the speaker's name to look for a portrait; otherwise null"),
      caption: z.string().nullable().describe("Photo and footage: what the picture shows, at most 9 words. Share and insight: the line that says what the number is. Otherwise null"),
      text: z.string().nullable().describe("Statement shots: 3-14 consecutive words copied exactly from the paragraph; otherwise null"),
      emphasis: z.string().nullable().describe("Statement shots: the 1-4 words of the text to draw in the accent colour, or null"),
      places: z.array(z.object({
        name: z.string().describe("City, US state or country"),
        region: z.string().nullable().describe("US state or province for a city, or null"),
        country: z.string().describe("Country in English"),
        label: z.string().nullable().describe("At most 5 words under the name, or null"),
      })).describe("Map shots: 1-6 places in the order they are spoken; otherwise empty"),
      route: z.boolean().describe("Map shots: true to draw a line from each place to the next; otherwise false"),
      nodes: z.array(z.object({
        label: z.string().describe("At most 4 words"),
        claim: z.string().nullable().describe("Number claim id whose value the card shows, or null"),
      })).describe("Flow shots: 2-6 cards in the order they are spoken; otherwise empty"),
      links: z.array(z.object({
        from: z.number().int(),
        to: z.number().int(),
        label: z.string().nullable().describe("At most 3 words on the arrow, or null"),
      })).describe("Flow shots: arrows between cards, by index; otherwise empty"),
      note: z.string().nullable().describe("Optional handwritten margin note: a wry aside or a pointer, at most 7 words; no new facts"),
    }),
  ),
});

export const ShotSchema = VisualPlanLlm.shape.shots.element.extend({
  id: z.string(),
  /** Index of the first narration word the shot covers, across the whole script. */
  startWord: z.number().int(),
  /** Asset ids from the ledger the shot uses (photos, footage). */
  assets: z.array(z.string()).default([]),
  /** What matters in the picture (0..1), and its shape; set when the photo is chosen. */
  focus: z.object({ x: z.number(), y: z.number() }).optional(),
  aspect: z.number().optional(),
  /** Large enough to fill a 4K frame; smaller pictures are shown as prints on the desk. */
  fillsFrame: z.boolean().optional(),
  // Added later than the rest, so plans saved before them still load.
  caption: VisualPlanLlm.shape.shots.element.shape.caption.default(null),
  text: VisualPlanLlm.shape.shots.element.shape.text.default(null),
  emphasis: VisualPlanLlm.shape.shots.element.shape.emphasis.default(null),
  places: VisualPlanLlm.shape.shots.element.shape.places.default([]),
  route: VisualPlanLlm.shape.shots.element.shape.route.default(false),
  nodes: VisualPlanLlm.shape.shots.element.shape.nodes.default([]),
  links: VisualPlanLlm.shape.shots.element.shape.links.default([]),
});
export type Shot = z.infer<typeof ShotSchema>;

export const VisualPlanSchema = z.object({
  shots: z.array(ShotSchema),
  /** Estimated from word counts at plan time; the render uses real timings. */
  estimated: z.object({ evidenceShare: z.number(), aiShare: z.number(), problems: z.array(z.string()) }),
});
export type VisualPlan = z.infer<typeof VisualPlanSchema>;

// ---------- License ledger (stage 7) ----------
export const LedgerEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(["own_work", "photo", "stock", "ai_image", "ai_video", "music", "voice", "model3d"]),
  file: z.string().nullable().describe("Path inside the video folder, or null for rendered visuals"),
  source: z.string(),
  sourceUrl: z.string().nullable(),
  author: z.string().nullable(),
  license: z.string(),
  licenseUrl: z.string().nullable(),
  attribution: z.string().nullable().describe("Credit line for the description, or null if none is required"),
  allowsTvAndLicensing: z.boolean(),
  aiGenerated: z.boolean(),
  retrieved: z.string(),
  sha256: z.string().nullable(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;
export const LedgerSchema = z.object({ entries: z.array(LedgerEntrySchema) });
export type Ledger = z.infer<typeof LedgerSchema>;

// ---------- Voice and timing (stage 8) ----------
export const WordTimingSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  paragraph: z.string(),
});
export type WordTiming = z.infer<typeof WordTimingSchema>;
export const TimingsSchema = z.object({
  provider: z.string(),
  voice: z.string(),
  durationMs: z.number(),
  audioFile: z.string(),
  words: z.array(WordTimingSchema),
  paragraphs: z.array(z.object({ id: z.string(), startMs: z.number(), endMs: z.number() })),
});
export type Timings = z.infer<typeof TimingsSchema>;

// ---------- QA (stage 10) ----------
export const QaSchema = z.object({
  passed: z.boolean(),
  checks: z.array(z.object({ name: z.string(), ok: z.boolean(), detail: z.string(), severity: z.enum(["block", "warn"]) })),
});
export type Qa = z.infer<typeof QaSchema>;

// ---------- Package (stage 11) ----------
export const LocalizationLlm = z.object({
  languages: z.array(
    z.object({
      language: z.string().describe("The language code given"),
      title: z.string().describe("The title, translated naturally for that language's viewers, under 100 characters"),
      summaryLine: z.string(),
      hook: z.string(),
      chapters: z.array(z.string()).describe("The chapter titles, translated, in the same order"),
    }),
  ),
});

export const PackageLlm = z.object({
  titles: z.array(z.object({ title: z.string(), shape: z.string(), why: z.string() })).describe("Ten candidates"),
  hook: z.string().describe("The description's opening paragraph: two or three sentences that make someone want to watch"),
  thumbnails: z
    .array(
      z.object({
        words: z.string().describe("Two to four words, large on the thumbnail"),
        claim: z.string().nullable().describe("Number claim id for the big number, or null"),
        style: z.enum(["number", "quote_scrap", "object"]),
      }),
    )
    .describe("Three thumbnail ideas, different from each other"),
  searchPhrase: z.string().describe("The one search phrase this video should be found for, from the search list when one fits honestly"),
  summaryLine: z.string().describe("The description's first sentence, under 150 characters: plainly what the video is about, containing the search phrase or its key words"),
  tags: z.array(z.string()),
  hashtags: z.array(z.string()).describe("Three specific hashtags, without spaces, e.g. #Blockbuster"),
  pinnedComment: z.string().describe("A comment for you to pin: one specific question viewers can answer from their own experience"),
  financeTopic: z.boolean().describe("True if the video discusses stocks, investing or personal finance decisions"),
  series: z.string().nullable().describe("Which of the channel's series this belongs to (exact name), or null"),
});

export const PackageSchema = z.object({
  titles: z.array(z.object({ title: z.string(), shape: z.string(), score: z.number(), problems: z.array(z.string()) })),
  chosen: z.array(z.string()).describe("Up to three titles for YouTube's A/B test; the first is the upload title"),
  thumbnails: z.array(z.object({ file: z.string(), words: z.string(), display: z.string().nullable(), style: z.string() })),
  description: z.string(),
  tags: z.array(z.string()),
  chapters: z.array(z.object({ at: z.string(), title: z.string() })),
  flags: z.object({
    containsSyntheticMedia: z.boolean(),
    selfDeclaredMadeForKids: z.literal(false),
    hasPaidProductPlacement: z.boolean(),
  }),
  categoryId: z.string(),
  defaultLanguage: z.string(),
  playlistId: z.string().nullable(),
  /** Discovery: the phrase the video targets, its hashtags, a comment to pin, and the search list used. */
  searchPhrase: z.string().default(""),
  hashtags: z.array(z.string()).default([]),
  pinnedComment: z.string().default(""),
  /** Translated title and description per language code, for viewers searching in other languages. */
  localizations: z.record(z.string(), z.object({ title: z.string(), description: z.string() })).default({}),
});
export type Package = z.infer<typeof PackageSchema>;

// ---------- Owned outputs (stage 14) ----------
export const OwnedLlm = z.object({
  newsletter: z.object({
    subject: z.string(),
    preview: z.string(),
    body: z.string().describe("Markdown, 450-700 words, in the narrator's voice; cite claim ids in square brackets after facts, e.g. [c4]"),
  }),
  facebookCaption: z.string().describe("Under 300 characters, no links, at most five hashtags"),
});

export const PublishRecordSchema = z.object({
  videoId: z.string(),
  url: z.string(),
  publishAt: z.string(),
  uploadedAt: z.string(),
  title: z.string(),
  thumbnail: z.boolean(),
  captions: z.boolean(),
  playlist: z.boolean(),
});
export type PublishRecord = z.infer<typeof PublishRecordSchema>;

// ---------- Shorts (stage 13) ----------
export const ShortLlm = z.object({
  segments: z.array(
    z.object({
      text: z.string(),
      claims: z.array(z.string()),
      shot: z.string().nullable().describe("Shot id from the long video, or null"),
      cut: z.enum(["both", "long"]).describe("both = in every cut; long = only in the 61-90 second cut"),
    }),
  ),
  title: z.string(),
  onScreenHook: z.string(),
  caption: z.string(),
});
export type ShortLlmT = z.infer<typeof ShortLlm>;
