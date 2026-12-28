// Artifact schemas. "LLM" schemas are what a model returns (nullable, never optional, so they
// work with enforced structured output); the rest are what we store after code checks.
import { z } from "zod";

// ---------- Scout ----------
export const SlateLlm = z.object({
  topics: z.array(
    z.object({
      question: z.string().describe("The topic framed as a story question"),
      titles: z.array(z.string()).describe("Three YouTube titles it could go out with, 30 to 55 characters each, from three different ideas; every one true").default([]),
      search: z.string().describe("What to type into YouTube to find films on this subject: 2 to 5 plain words").default(""),
      names: z.array(z.string()).describe("The one to three names or words that a film about this subject would have in its title (\"Macy's\", \"Pizza Hut\"); any of them counts").default([]),
      thumbnail: z.string().describe("What the thumbnail shows: one real, recognisable thing or person, and at most four words").default(""),
      pitch: z.string(),
      lane: z.enum(["brand_decline", "fraud", "news_explainer", "hidden_mechanism", "tech_history", "business_model", "other"]),
      evergreen: z.boolean(),
      scores: z.object({
        storyPull: z.number().describe("Is there someone who wants something, an obstacle, and a question you need answered?"),
        fall: z.number().describe("Does something big, rich or smug fail, get found out or get what it deserved? 10 = a famous name brought down by its own doing; 0 = nobody loses anything"),
        tier1Appeal: z.number().describe("How much viewers in the US, UK, Canada and Australia care"),
        adSafety: z.number().describe("10 = any advertiser is happy beside it; 0 = YouTube would limit or remove ads"),
        primarySources: z.number(),
        legalSafety: z.number().describe("Higher means lower legal risk"),
        productionEase: z.number(),
      }),
      evidence: z.string().describe("The facts the story rests on, with URLs, and what still has to be checked"),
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
      speaker: z.string().nullable().describe("Quote claims: who said or wrote the words, by full name with their role, as the source gives it; otherwise null").default(null),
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
  speaker: z.string().nullable().optional(),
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
  angles: z.array(z.object({ thesis: z.string(), hook: z.string(), whyItIsNew: z.string(), against: z.string().describe("The strongest fact in the dossier against this thesis, or the best rival explanation") })),
  chosenAngle: z.number().int().describe("Index into angles"),
  structure: z.string().describe("A structure id from the allowed list"),
  workingTitle: z.string(),
  thumbnail: z.string().describe("The one picture that would sell this film beside its working title: a real thing or person that can be photographed, and at most four words").default(""),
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
    limits: z.string().describe("What the calculation does not show, in one sentence"),
  }),
  spine: z
    .object({
      question: z.string().describe("The one question that pulls through the whole film, as a viewer would ask it"),
      wants: z.string().describe("Who wants what: a person, a company or the people on its trail"),
      obstacle: z.string().describe("The definite thing in the way, from the claims"),
      stake: z.string().describe("Who pays if it goes wrong, and what an ordinary viewer has to do with it"),
      answerAtBeat: z.number().int().describe("Index of the beat in which the main answer lands"),
    })
    .default({ question: "", wants: "", obstacle: "", stake: "", answerAtBeat: 0 }),
  beats: z.array(
    z.object({
      title: z.string(),
      purpose: z.string(),
      turn: z.string().describe("What the viewer believed before this beat, and what gets in the way of it here").default(""),
      opensNext: z.string().describe("What is unsettled at its end and makes the next beat necessary").default(""),
      claims: z.array(z.string()),
      approxSeconds: z.number(),
    }),
  ),
  chapters: z.array(z.object({ title: z.string(), beatIndex: z.number().int() })),
});
export type OutlineLlmT = z.infer<typeof OutlineLlm>;

export const OutlineSchema = OutlineLlm.extend({
  // The two "against" fields came later; outlines saved before them still load.
  angles: z.array(OutlineLlm.shape.angles.element.extend({ against: z.string().default("") })),
  computedInsight: OutlineLlm.shape.computedInsight.extend({ result: z.number(), limits: z.string().default("") }),
});
export type Outline = z.infer<typeof OutlineSchema>;

// ---------- Script ----------
export const ParagraphSchema = z.object({
  id: z.string(),
  beat: z.number().int(),
  text: z.string(),
  claims: z.array(z.string()),
  visualOnly: z.boolean().describe("True if the line only makes sense with the picture"),
  picture: z.string().nullable().optional().describe("Production note only. What the viewer sees change and which cited evidence proves it. Never spoken."),
  /** The narrator falls silent for a moment after this paragraph. Missing in scripts saved before it existed. */
  hold: z.boolean().optional(),
});
export type Paragraph = z.infer<typeof ParagraphSchema>;

const ParagraphLlm = ParagraphSchema.extend({
  hold: z.boolean().describe("True if the narrator falls silent for a moment after this paragraph, because its last sentence needs to land. At most four in the whole film"),
});

export const ScriptLlm = z.object({
  paragraphs: z.array(ParagraphLlm),
  cutMemo: z.array(z.object({ item: z.string(), reason: z.string() })),
});
export const ScriptSchema = ScriptLlm.extend({ paragraphs: z.array(ParagraphSchema), wordCount: z.number(), revision: z.number().int() });
export type Script = z.infer<typeof ScriptSchema>;

const Mark = (d: string) => z.number().describe(`0 to 10: ${d}`);
export const ViewerCheckLlm = z.object({
  scores: z.object({
    openGrip: Mark("how badly you want to keep listening after the first 30 seconds"),
    openClear: Mark("how easily a stranger follows the first 30 seconds"),
    openContradiction: Mark("how strongly the first 60 seconds set two things against each other that shouldn't both be true"),
    throughLine: Mark("how much one question pulls through the whole film"),
    obstacle: Mark("how clearly something stands in the way of somebody who wants something"),
    escalation: Mark("how much the stakes or the surprise grow as it goes"),
    tension: Mark("how much unease or suspense there is"),
    causal: Mark("how much each part follows from the one before by but or therefore, not by and then"),
    handoffs: Mark("how often a section ends by making the next one needed"),
    concrete: Mark("concrete things, places and moments rather than general statements"),
    figures: Mark("how heavy the load of figures and dates is to follow by ear"),
    hedging: Mark("how much caveats and qualifications slow it down"),
    repeats: Mark("how much it says again what is already known"),
  }),
  drags: z.array(z.object({ paragraphs: z.array(z.string()), why: z.string(), cure: z.string() })),
});
export type ViewerCheckT = z.infer<typeof ViewerCheckLlm>;

export const HoldFixLlm = z.object({ cut: z.array(z.string()).describe("Ids of paragraphs to take out whole"), paragraphs: z.array(ParagraphLlm).describe("Only the paragraphs you changed") });
export const OpeningsLlm = z.object({ openings: z.array(z.object({ approach: z.string().describe("The way in, in a few words"), paragraphs: z.array(ParagraphLlm) })) });

export const RevisedParagraphsLlm = z.object({ paragraphs: z.array(ParagraphLlm) });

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
export const SHOT_TYPES = ["chart", "document", "quote", "number", "timeline", "scene3d", "photo", "footage", "map", "flow", "statement", "insight", "share", "change", "cutout", "scene", "table", "pricetag", "zoom", "doodle", "staged"] as const;
export const ShotType = z.enum(SHOT_TYPES);
export type ShotType = z.infer<typeof ShotType>;
/** Evidence visuals: built from the dossier's own data and documents. */
export const EVIDENCE_TYPES: ShotType[] = ["chart", "document", "timeline", "scene3d", "insight", "share", "change", "scene", "table"];
/** Shots that move and explain, drawn by the pipeline. */
export const ANIMATED_TYPES: ShotType[] = ["scene", "scene3d", "chart", "map", "flow", "timeline", "insight", "share", "change", "zoom", "staged"];
export const SCENE_KINDS = ["split", "stacks", "subtract", "crowd", "gate", "aisle", "model"] as const;
/** What a model can be of, and the pieces each one has to name. */
export const MODEL_PIECES = ["land", "building", "equipment", "stock", "sign", "people"] as const;
export const MODELS = {
  restaurant: ["land", "building", "equipment", "sign", "people"],
  store: ["land", "building", "stock", "sign", "people"],
  warehouse: ["land", "building", "stock", "people"],
  factory: ["land", "building", "equipment", "stock", "people"],
} as const satisfies Record<string, readonly (typeof MODEL_PIECES)[number][]>;
export const MODEL_SUBJECTS = ["restaurant", "store", "warehouse", "factory"] as const satisfies readonly (keyof typeof MODELS)[];
export const AI_TYPES: ShotType[] = [];

/** What the cut-out shot can put on the desk (drawn in render/shots/things.tsx). */
export const THINGS = ["card", "member_card", "cart", "receipt", "price_tag", "store", "warehouse", "box", "truck", "ship", "plane", "car", "factory", "office", "bank", "house", "coins", "banknote", "phone", "laptop", "server", "calendar", "clock", "door", "key", "padlock", "document", "gavel", "person", "chair", "barrel", "pill", "burger", "shirt", "film", "disc", "lightbulb", "scales", "bag"] as const;

export const POSES = ["stand", "shrug", "point", "cheer", "slump", "run"] as const;

// ---------- Scenes built in Blender (scenes3d/studio/stage.py) ----------
/** Where a staged scene can happen: a built place, a landscape, or a bare stage. */
export const PLACES = ["studio", "model", "open", "air", "city", "street", "land desert", "land hills", "land lake", "land mountains", "land sea", "farm", "apron", "hangar", "office", "boardroom", "interview", "evidence", "archive", "home", "lab", "shop", "warehouse", "factory", "assembly", "bank", "room"] as const;
export const STAGE_MOODS = ["day", "late sun", "cold", "lamp light", "teal and amber", "red", "red and blue"] as const;
export const GROUNDS = ["asphalt", "concrete", "grass", "soil", "sand", "snow", "cobbles"] as const;
// What somebody made for the film looks like. The same words as in scenes3d/studio/looks.py; a test compares them.
export const LOOK_SEXES = ["man", "woman"] as const;
export const LOOK_ORIGINS = ["european", "african", "east asian", "south asian", "middle eastern", "latin american"] as const;
export const LOOK_BUILDS = ["slim", "average", "strong", "heavy"] as const;
export const LOOK_HAIR = ["short", "cropped", "slicked back", "long", "bob", "tied back", "bald"] as const;
export const LOOK_HAIR_COLOURS = ["black", "dark brown", "brown", "blond", "greying", "grey", "white"] as const;
export const LOOK_WEARS = ["suit and tie", "double-breasted suit", "dinner jacket", "shirt and trousers", "blouse and skirt", "striped shirt and jeans", "jacket and jeans", "t-shirt and trousers", "jumper and trousers", "top and long skirt", "dungarees"] as const;
export const LOOK_COLOURS = ["charcoal", "black", "navy", "blue", "grey", "brown", "beige", "white", "dark green", "burgundy", "rust", "mustard", "teal"] as const;
export const LOOK_EXTRAS = ["glasses", "stubble", "hat"] as const;
// A room made for the film. The same words as in scenes3d/studio/plans.py.
export const ROOM_FLOORS = ["parquet", "floorboards", "dark planks", "light wood", "carpet", "tiles", "terrazzo", "concrete", "worn concrete", "cobbles"] as const;
export const ROOM_WALLS = ["painted", "plaster", "brick", "old brick", "concrete", "corrugated iron", "planks"] as const;
export const ROOM_PAINTS = ["cream", "white", "grey", "pale green", "pale blue", "ochre", "dark green", "dark red", "navy", "brown"] as const;
export const ROOM_LOWER = ["plain", "wood panels", "tiled", "painted band"] as const;
export const ROOM_CEILINGS = ["plain", "beams", "iron roof"] as const;
export const ROOM_WINDOWS = ["none", "small", "tall", "wide", "high strip", "factory", "glass wall"] as const;
export const ROOM_LAMPS = ["hanging lamps", "strip lights", "desk lamp", "wall lights", "none"] as const;
export const ROOM_CENTRES = ["desk", "table", "long table", "counter", "bench", "nothing"] as const;
export const ROOM_WOODS = ["walnut", "oak", "dark wood", "worn wood", "plywood", "steel", "white"] as const;
export const ROOM_SHELVES = ["none", "books", "files", "boxes", "goods"] as const;
/** The furnished places inside a building: one of them stands in when a room can't be made. */
export const READY_ROOMS = ["office", "boardroom", "interview", "evidence", "archive", "home", "lab", "shop", "warehouse", "factory", "bank"] as const;
export const STAGE_FACES = ["calm", "stern", "worried", "tired", "eyes down", "slight smile", "shocked"] as const;
export const STAGE_POSES = ["stand", "stand relaxed", "hands in pockets", "hands behind", "hands on hips", "arms crossed", "look down", "look back", "talk", "talk open", "point", "phone", "look at paper", "lean on desk", "bend over table", "handshake", "carry box", "stride", "run", "sit", "sit at desk", "think", "hands folded", "write", "type", "slump", "lean back", "sit talk"] as const;
/** A scene is a moment held still: a thing just is there, hangs in the air, or is shown opened into its pieces. */
export const STAGE_ACTS = ["nothing", "fly", "apart", "turn"] as const;

const StagedThing = z.object({
  id: z.string().describe("One or two plain words (truck, cash register). The same thing in another shot of the film gets the same id, find and looks, so that it is the same model"),
  find: z.array(z.string()).describe("Two to four ways a library of 3D models might title it, plainest first, 1 to 4 words each (cash register, vintage till)"),
  looks: z.string().describe("What it must be to be true here: kind, era, size class, colour, condition. At most 20 words"),
  metres: z.number().describe("Its real size in metres: its longest side seen from above, or its height when it is taller than it is wide"),
  on: z.string().nullable().describe("What it stands on: another thing's id, a piece of the place's furniture (desk, table, counter), rails for a train, or null for the ground"),
  beside: z.string().nullable().describe("Another thing's id it stands next to, or null"),
  side: z.enum(["left", "right", "front", "behind"]).describe("Which side of that thing"),
  turn: z.number().describe("Degrees turned from facing the camera's side, -180 to 180; 0 for most"),
  count: z.number().int().describe("How many of them, 1 to 60"),
  arrange: z.enum(["row", "grid", "ring", "scatter"]).describe("How several stand; row for one"),
  does: z.enum(STAGE_ACTS).describe("How it is held in this moment. turn: a single product rotates on the studio turntable. nothing: as it stands. fly: in the air, only in air. apart: a machine opened into its pieces, only in the studio"),
});
export const LookLlm = z.object({
  sex: z.enum(LOOK_SEXES),
  age: z.number().int().describe("Years, 20 to 90"),
  from: z.enum(LOOK_ORIGINS).describe("Where their family is from, as fits the place and time of the story"),
  build: z.enum(LOOK_BUILDS),
  hair: z.enum(LOOK_HAIR).describe("bob and tied back: women. cropped, slicked back and bald: men"),
  hairColour: z.enum(LOOK_HAIR_COLOURS),
  wears: z.enum(LOOK_WEARS).describe("What somebody in this job wore then"),
  colour: z.enum(LOOK_COLOURS).describe("Of the suit, shirt, jumper or dungarees; a dinner jacket and patterned clothes keep their own"),
  extras: z.array(z.enum(LOOK_EXTRAS)).describe("Only what helps to tell them apart; mostly empty. hat: a man before about 1965"),
});
export type Look = z.infer<typeof LookLlm>;
const StagedPerson = z.object({
  who: z.string().describe("Who this is in the story, in one to three plain words (founder, young cashier, investigator); never a name. The same person in another shot gets the same who and look"),
  look: LookLlm,
  pose: z.enum(STAGE_POSES),
  beside: z.string().nullable().describe("A thing's id they stand by (in the studio also table), person 1 (somebody listed before them), or null for a natural spot in the place"),
  faces: z.string().nullable().describe("A thing's id or a person (person 1, person 2) they look at, or null. Two people in one moment nearly always face each other or the same thing"),
  face: z.enum(STAGE_FACES).describe("What their face says"),
});
const RoomPiece = StagedThing.pick({ id: true, find: true, looks: true, metres: true }).extend({
  wall: z.enum(["back", "left", "right"]).describe("The wall it stands against or hangs on; back is the one the camera sees most"),
  hangs: z.boolean().describe("true: on the wall at eye level (picture, clock, sign); false: on the floor"),
  count: z.number().int().describe("How many side by side, 1 to 8"),
});
export const RoomLlm = z.object({
  name: z.string().describe("Two to four plain words (diner 1958, ministry office). The same room in another shot gets the same name and description"),
  year: z.number().int().describe("The year it shows: the things on the desk and the wear follow it"),
  width: z.number().describe("Metres from left to right, 3.2 to 24"),
  depth: z.number().describe("Metres from the camera's side to the back wall, 3.6 to 30"),
  height: z.number().describe("Metres, 2.4 to 9"),
  floor: z.enum(ROOM_FLOORS),
  walls: z.enum(ROOM_WALLS),
  paint: z.enum(ROOM_PAINTS).describe("The colour of painted walls"),
  lower: z.enum(ROOM_LOWER).describe("The lower part of the walls"),
  ceiling: z.enum(ROOM_CEILINGS),
  windows: z.enum(ROOM_WINDOWS),
  windowsAt: z.enum(["left", "right"]),
  blinds: z.boolean(),
  door: z.boolean().describe("A door in the back wall"),
  lamps: z.enum(ROOM_LAMPS),
  centre: z.enum(ROOM_CENTRES).describe("The furniture in the middle, with its chairs. The first person listed takes the place behind it, the second the one before it"),
  wood: z.enum(ROOM_WOODS).describe("What the furniture and shelves are made of"),
  shelves: z.enum(ROOM_SHELVES).describe("Shelves along a wall, and what fills them"),
  along: z.array(RoomPiece).describe("0 to 6 more pieces along the walls that make it this room and no other: models from the same library as things"),
  like: z.enum(READY_ROOMS).describe("The furnished place nearest to it, used if it can't be built well"),
});
export type Room = z.infer<typeof RoomLlm>;
export const StagedLlm = z.object({
  product: z.enum(["vacuum", "cartons"]).nullable().optional().describe("Assembly line only. Choose vacuum for generic robot vacuums or cartons for packaged goods."),
  place: z.enum(PLACES),
  room: RoomLlm.nullable().default(null).describe("place room only: the room to build; otherwise null"),
  mood: z.enum(STAGE_MOODS),
  ground: z.enum(GROUNDS).nullable().describe("open only: what the ground is; otherwise null"),
  things: z.array(StagedThing).describe("0 to 6 things, the one the shot is about first"),
  people: z.array(StagedPerson).describe("0 to 4 people. They look real and are nobody: never a likeness"),
  glow: z.string().nullable().default(null).describe("place model only: the id of the one thing that is lit in orange, all the rest being white; otherwise null"),
  camera: z.object({
    on: z.string().describe("A thing's id, person 1 (the first person listed; person 2 and so on), people, or all"),
    shot: z.enum(["establishing", "wide", "full", "hero", "medium", "close", "macro", "over the shoulder"]).describe("How much of the frame the subject takes, from a little to more than all of it. over the shoulder: past the second person listed into the face of the first; needs two people facing each other"),
    easing: z.enum(["drift", "settle", "smooth"]).nullable().optional(),
    focusAt: z.number().nullable().optional().describe("Fraction of the shot to finish the focus pull, 0.25 to 0.9"),
    move: z.enum(["push", "pull", "arc", "slide", "sink", "rise", "overhead", "reveal", "descend", "static"]).describe("push: slowly closer. descend: one long way in, from high and far off down to the subject; for the first picture of a film, 6 to 9 seconds. pull: slowly away. arc: round the subject. slide: sideways, so near and far come apart. sink: from above down to eye level. rise: up and over. overhead: looking down, slowly turning, as over a map. reveal: from a detail out to the whole"),
    light: z.enum(["steady", "comes up", "silhouette"]).describe("silhouette: the light is behind them, so they are dark shapes with a lit edge before a glow; for somebody nobody has seen yet, a secret, a power without a face. Not in air or model. comes up: it begins as a dark shape with a lit edge, and the light rises on it; for who or what a story turns out to be about, once or twice in a film"),
    angle: z.number().describe("Degrees round the subject from its front, -180 to 180: 0 straight on, 35 three-quarter, 90 its side"),
    eye: z.enum(["low", "eye", "high", "top"]).describe("How high the camera stands. top looks steeply down"),
    to: z.string().nullable().describe("A second thing's id the focus moves to on the reveal, or null"),
  }),
});
export type Staged = z.infer<typeof StagedLlm>;

const SCENE_PART = z.object({
  claim: z.string().describe("Number claim id; for a model, any claim that states the label"),
  label: z.string().describe("At most 6 words, in the narration's own words"),
  reads: z.enum(["takes", "leaves"]).nullable().describe("split only: takes = this percentage is a cost taken out; leaves = this percentage is what remains after it. Otherwise null"),
  piece: z.enum(MODEL_PIECES).nullable().describe("model only: the piece that lights up as this is spoken; otherwise null"),
});

export const DirectionSchema = z.object({
  sequence: z.string().describe("Stable name across this run of shots"),
  set: z.string().nullable().describe("Persistent physical set id, including on later returns"),
  intent: z.enum(["establish", "inspect", "transfer", "compare", "prove", "hold"]),
  tone: z.enum(["ember", "steel", "brass", "verdigris", "oxblood"]),
  reveal: z.string().describe("The visible change and where the eye should land. Production notes only"),
  entities: z.array(z.string()).describe("Stable subject ids in order of data items, never in screen order. Empty outside paired comparisons"),
});
export type Direction = z.infer<typeof DirectionSchema>;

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
      highlight: z.string().nullable().describe("Claim id or x label to draw in the accent colour; in a quote shot, the few words of the quote to underline once it is read; or null"),
      photoQuery: z.string().nullable().describe("For photo and footage shots: an archive search for a real picture (2-5 words); for number and statement shots: the real place or thing to set the type over; for pricetag, the product itself; for a quote, the speaker's name to look for a portrait; otherwise null"),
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
      change: z.object({
        from: z.string().describe("The old value as the claim states it, e.g. '$60'"),
        to: z.string().describe("The new value, e.g. '$65'"),
        when: z.string().describe("When it changed, e.g. 'September 2024'"),
        since: z.string().nullable().describe("The year the old value dates from, if the claim gives it, or null"),
      }).nullable().describe("Change shots: a price, rate or limit that moved from one value to another; otherwise null"),
      things: z.array(z.object({
        thing: z.enum(THINGS),
        label: z.string().nullable().describe("At most 4 words under it, in the narration's own words, or null"),
        claim: z.string().nullable().describe("Number claim id shown large beside it, or null"),
        many: z.boolean().describe("true: they pile up into a lot of them"),
        mark: z.enum(["none", "cross", "circle"]),
      })).describe("Cutout shots: 1-3 objects in the order they are spoken; otherwise empty"),
      scene: z.object({
        kind: z.enum(SCENE_KINDS),
        parts: z.array(SCENE_PART).describe("The amounts, in the order they are spoken"),
        rest: z.string().nullable().describe("split and subtract: at most 6 words for what is left over; otherwise null"),
        of: z.string().nullable().describe("split only: what the percentages are a share of, 1 to 5 words, as the claims put it (net sales); otherwise null"),
        subject: z.enum(MODEL_SUBJECTS).nullable().describe("model only: what the model is of; otherwise null"),
      }).nullable().describe("Scene shots: the animated 3D scene; otherwise null"),
      table: z.object({
        kind: z.enum(["compare", "ranking"]).describe("compare: a few companies or products side by side. ranking: the same things in order then and now, with a line from each old place to its new one"),
        columns: z.array(z.string()).describe("compare: 1-3 column headings of at most 4 words, each saying what is counted and when. ranking: exactly two dates, earlier first"),
        rows: z.array(z.object({
          name: z.string().describe("Company, product or place, at most 4 words"),
          claims: z.array(z.string()).describe("One number claim id per column, in column order"),
        })).describe("compare: 2-6 rows. ranking: 3-6 rows. In the order they are spoken"),
      }).nullable().describe("Table shots; otherwise null"),
      tags: z.array(z.object({
        claim: z.string().describe("Number claim id: the figure on the tag"),
        label: z.string().describe("What the figure is, at most 5 words"),
      })).describe("Pricetag shots: 1-3 figures pinned to the photographed product, in spoken order; otherwise empty"),
      site: z.object({
        name: z.string().describe("The business or public building as a map would list it, or its street address"),
        town: z.string(),
        region: z.string().nullable().describe("US state or province, or null"),
        country: z.string().describe("Country in English"),
        label: z.string().describe("What this place is to the story, at most 6 words"),
      }).nullable().describe("Zoom shots: the one site the camera falls towards; otherwise null"),
      doodle: z.object({
        figures: z.array(z.object({
          who: z.enum(["person", ...THINGS]),
          pose: z.enum(POSES).describe("How a person stands; ignored for things"),
          holds: z.enum(THINGS).nullable().describe("What a person is holding, or null"),
          label: z.string().nullable().describe("At most 3 words under it, or null. A person is a type (a shopper), never a real name"),
          says: z.string().nullable().describe("A speech bubble of at most 7 words, or null. At most one figure speaks"),
        })).describe("1-3 figures, left to right"),
        caption: z.string().describe("The joke, at most 12 words, under the drawing"),
      }).nullable().describe("Doodle shots: the film's one drawn joke; otherwise null"),
      direction: DirectionSchema.nullable().optional(),
      staged: StagedLlm.nullable().default(null).describe("Staged shots: the scene to build in 3D; otherwise null"),
      note: z.string().nullable().describe("Optional handwritten margin note: a wry aside or a pointer, at most 7 words; no new facts"),
      arrives: z.enum(["auto", "match", "flash"]).describe("auto almost always: code cuts on the word, or dissolves at a breath. match (photo following a photo or centered staged subject): the same thing then and now, or two things meant to be compared, lined up in the same place at the same size. flash (photo, once per film at most): a camera's flash, for the instant a picture was taken"),
      returnsTo: z.string().nullable().describe("Photo shots: the anchor of an earlier photo shot, copied exactly, to go back to that same picture, now pulled out wider because the viewer knows more; otherwise null"),
    }),
  ),
});

/** Widths are in metres across the frame; the outline is in fractions of the closest picture's width, from its centre. */
export const AerialSchema = z.object({
  layers: z.array(z.object({ file: z.string(), width: z.number() })),
  /** How wide the view is when the town, and then the site, is reached. */
  town: z.number(),
  site: z.number(),
  outline: z.array(z.tuple([z.number(), z.number()])).nullable(),
  /** Where it is; null in plans made before Google Earth shots existed. */
  lat: z.number().nullable().default(null),
  lon: z.number().nullable().default(null),
  /** False where open imagery only shows the town: the spot is ringed, not the building. */
  close: z.boolean(),
  credit: z.string(),
});
export type Aerial = z.infer<typeof AerialSchema>;

export const ShotSchema = VisualPlanLlm.shape.shots.element.extend({
  id: z.string(),
  /** Index of the first narration word the shot covers, across the whole script. */
  startWord: z.number().int(),
  /** Asset ids from the ledger the shot uses (photos, footage). */
  assets: z.array(z.string()).default([]),
  /** What matters in the picture (0..1), and its shape; set when the photo is chosen. */
  focus: z.object({ x: z.number(), y: z.number() }).optional(),
  aspect: z.number().optional(),
  /** A photograph of the source page, and where the quoted lines are on it (document shots). */
  page: z.object({ width: z.number(), height: z.number(), lines: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })) }).optional(),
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
  change: VisualPlanLlm.shape.shots.element.shape.change.default(null),
  things: VisualPlanLlm.shape.shots.element.shape.things.default([]),
  scene: VisualPlanLlm.shape.shots.element.shape.scene.unwrap().extend({ of: z.string().nullable().default(null), subject: z.enum(MODEL_SUBJECTS).nullable().default(null), parts: z.array(SCENE_PART.extend({ piece: SCENE_PART.shape.piece.default(null) })) }).nullable().default(null),
  table: VisualPlanLlm.shape.shots.element.shape.table.default(null),
  tags: VisualPlanLlm.shape.shots.element.shape.tags.default([]),
  site: VisualPlanLlm.shape.shots.element.shape.site.default(null),
  doodle: VisualPlanLlm.shape.shots.element.shape.doodle.default(null),
  staged: VisualPlanLlm.shape.shots.element.shape.staged,
  arrives: VisualPlanLlm.shape.shots.element.shape.arrives.default("auto"),
  /** The id of the earlier shot, once the plan is checked. */
  returnsTo: VisualPlanLlm.shape.shots.element.shape.returnsTo.default(null),
  /** How much of the picture's height its subject takes (0..1), as judged when it was chosen. */
  subject: z.number().nullable().optional(),
  /** Pictures from the air for a zoom, widest first, all centred on the site (set when they are fetched). */
  aerial: AerialSchema.optional(),
  /** How much film there is, for footage. */
  clipSeconds: z.number().optional(),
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
  kind: z.enum(["own_work", "photo", "stock", "ai_image", "ai_video", "music", "voice", "model3d", "page", "aerial"]),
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
  titles: z
    .array(
      z.object({
        title: z.string(),
        shape: z.string(),
        why: z.string(),
        keptBy: z.string().describe("5 to 15 words copied exactly from the opening of the script that begin to keep this title's promise").default(""),
        thumbnail: z.number().int().describe("The number of the thumbnail idea this title belongs with").default(1),
      }),
    )
    .describe("Twenty candidates, best first"),
  hook: z.string().describe("The description's opening paragraph: two or three sentences that make someone want to watch"),
  thumbnails: z
    .array(
      z.object({
        idea: z.string().describe("What a stranger sees, and the question it puts in their head").default(""),
        style: z.enum(["photo", "split", "board", "object", "render"]),
        staged: StagedLlm.nullable().describe("render: the scene to build in 3D for this picture; otherwise null").default(null),
        words: z.string().describe("One to five words, large on the thumbnail; empty when the picture says it alone"),
        claim: z.string().nullable().describe("Number claim id for a big figure above the words, or null"),
        photos: z
          .array(
            z.object({
              id: z.string().describe("A photograph from the list"),
              x: z.number().describe("Centre of the subject, as a fraction of the width"),
              y: z.number().describe("Centre of the subject, as a fraction of the height"),
              height: z.number().describe("How much of the picture's height the subject takes, 0.05 to 1"),
              width: z.number().describe("How much of the picture's width it takes, 0.05 to 1: all of a name on a sign, not a part of it"),
            }),
          )
          .describe("photo: one; split: two, left then right; board: the main one first, then two or three others; object: none")
          .default([]),
        spotlight: z.boolean().describe("photo: everything but the subject goes dark and grey, for a busy picture").default(false),
        mark: z.enum(["none", "circle", "arrow", "cross", "fall"]).describe("photo and object: at most one thing pointing at the subject; fall (photo only): a red line falling off the picture").default("none"),
        type: z.enum(["headline", "boxes"]).describe("photo and split: words right across the bottom, or on small cards beside the subject").default("headline"),
        accent: z.string().nullable().describe("headline: the one of its words to put in colour, or null").default(null),
        label: z.string().nullable().describe("photo: one or two words on a small tag tied to the subject, or null").default(null),
        labels: z.array(z.string()).describe("split: one or two words for each side, or empty").default([]),
        thing: z.enum(THINGS).nullable().describe("object: the drawn object, or null for the video's 3D scene").default(null),
      }),
    )
    .describe("Ten thumbnail ideas, different from each other"),
  searchPhrase: z.string().describe("The one search phrase this video should be found for, from the search list when one fits honestly"),
  summaryLine: z.string().describe("The description's first sentence, under 150 characters: plainly what the video is about, containing the search phrase or its key words"),
  tags: z.array(z.string()),
  hashtags: z.array(z.string()).describe("Three specific hashtags, without spaces, e.g. #Blockbuster"),
  pinnedComment: z.string().describe("A comment for you to pin: one specific question viewers can answer from their own experience"),
  financeTopic: z.boolean().describe("True if the video discusses stocks, investing or personal finance decisions"),
  series: z.string().nullable().describe("Which of the channel's series this belongs to (exact name), or null"),
});

/** A look at the drawn thumbnails, small, beside the titles. */
export const ThumbnailJudgeLlm = z.object({
  looks: z.array(
    z.object({
      thumbnail: z.number().int().describe("The thumbnail's number"),
      sees: z.string(),
      question: z.string(),
      readable: z.boolean(),
      oneThing: z.boolean(),
      misleads: z.string().nullable(),
      score: z.number(),
      fix: z
        .object({
          words: z.string().nullable().describe("New words, an empty string for none, or null to keep them"),
          dropFigure: z.boolean(),
          dropLabel: z.boolean(),
          mark: z.enum(["none", "circle", "arrow", "cross", "fall"]).nullable(),
          type: z.enum(["headline", "boxes"]).nullable().default(null),
          spotlight: z.boolean().nullable(),
          subject: z.object({ x: z.number(), y: z.number(), height: z.number(), width: z.number() }).nullable(),
        })
        .nullable(),
    }),
  ),
  titles: z.array(z.object({ title: z.number().int().describe("The title's number"), misleads: z.string().nullable() })).describe("Every title: what it makes a viewer believe wrongly, or null").default([]),
  pairs: z.array(z.object({ title: z.number().int().describe("The title's number"), thumbnail: z.number().int(), why: z.string() })).describe("The three best pairs, best first"),
});
export type ThumbnailJudge = z.infer<typeof ThumbnailJudgeLlm>;

/** The packager's second round: new ideas, once the first have been ranked among real videos. */
export const RepackageLlm = z.object({
  why: z.string().describe("In two sentences: why the best real ones beat yours"),
  thumbnails: PackageLlm.shape.thumbnails.describe("Six new thumbnail ideas"),
  titles: PackageLlm.shape.titles.describe("Ten new titles; each names one of the six new ideas by its number, 1 to 6"),
});

/** videos/<id>/sponsor.json, written by you when a brand paid for the video. */
export const SponsorSchema = z.object({
  name: z.string().min(1),
  /** The line in the description, e.g. "Try Odoo's first app free". The link and "(ad)" are added. */
  line: z.string().min(1),
  url: z.url(),
});

export const PackageSchema = z.object({
  titles: z.array(z.object({ title: z.string(), shape: z.string(), score: z.number(), problems: z.array(z.string()) })),
  chosen: z.array(z.string()).describe("Up to three titles for YouTube's A/B test; the first is the upload title"),
  thumbnails: z.array(z.object({ file: z.string(), words: z.string(), display: z.string().nullable(), style: z.string() })).describe("Best first; each belongs to the title in the same place in chosen"),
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
  /** For each chosen title, the thumbnail (1 to 3) it is tested with. In order since December 25, 2026. */
  pairs: z.array(z.number().int()).default([]),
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
  /** What YouTube said when it was last asked (`publish-check`). */
  checkedAt: z.string().optional(),
  public: z.boolean().optional(),
  /** Something on YouTube's side that needs you: rejected, deleted, or private with no date. */
  problem: z.string().nullable().optional(),
  /** YouTube no longer has it (you deleted it, or are signed in to another account). It holds no slot and isn't uploaded again by itself. */
  gone: z.boolean().optional(),
});
export type PublishRecord = z.infer<typeof PublishRecordSchema>;

// ---------- Shorts (stage 13) ----------
export const ShortLlm = z.object({
  segments: z.array(
    z.object({
      text: z.string(),
      claims: z.array(z.string()),
      cut: z.enum(["both", "long"]).describe("both = in every cut; long = only in the 61-90 second cut"),
    }),
  ),
  title: z.string(),
  caption: z.string(),
});
export type ShortLlmT = z.infer<typeof ShortLlm>;

const SpotLlm = z.object({ x: z.number(), y: z.number() });
/** The pictures of a Short: a shot list of its own, made for an upright phone (src/stages/short-look.ts). */
export const ShortShotLlm = z.object({
  segment: z.string().describe("Id of the segment it belongs to: s1, s2…"),
  anchor: z.string().describe("The exact words in that segment where the picture changes (1 to 5 words, copied exactly)"),
  kind: z.enum(["scene", "film", "photo", "footage", "map", "paper", "compare"]),
  scene: StagedLlm.nullable().describe("scene: the moment to build in 3D, framed for an upright picture; otherwise null"),
  film: z.string().nullable().describe("film: the id of the long film's picture to use; otherwise null"),
  focus: SpotLlm.nullable().describe("film: the middle of the upright strip that is cut out of the wide picture, 0 to 1 from its left and top; otherwise null"),
  photoQuery: z.string().nullable().describe("photo and footage: what to search the archives for (2 to 5 words). scene: the real thing, shown if the scene can't be built. Otherwise null"),
  caption: z.string().nullable().describe("photo and footage: what the picture should show, at most 9 words; otherwise null"),
  places: z.array(z.object({
    name: z.string().describe("City, US state or country"),
    region: z.string().nullable().describe("US state or province for a city, or null"),
    country: z.string().nullable(),
    label: z.string().nullable().describe("At most 4 words under the name, or null"),
  })).describe("map: 1 to 3 places in the order they are spoken; otherwise empty"),
  close: z.enum(["country", "region", "town"]).nullable().describe("map: how far down the camera falls; otherwise null"),
  paper: z.object({ claim: z.string(), words: z.string().describe("The 3 to 12 words of the claim's quote that are marked, copied exactly") }).nullable().describe("paper only; otherwise null"),
  compare: z.array(z.object({ claim: z.string(), label: z.string().describe("At most 4 words") })).describe("compare: 2 or 3 amounts of the same kind; otherwise empty"),
  figure: z.object({ claim: z.string(), label: z.string().describe("At most 6 words: what the figure counts") }).nullable().describe("One figure standing large over the picture as it is spoken, or null. Not with compare"),
  label: z.string().nullable().describe("At most 4 words written into the picture: the name of a person, place, thing or date shown. Null for most shots"),
  move: z.enum(["in", "out", "left", "right", "up", "down"]).describe("How the camera moves over a flat picture. In a scene its own camera decides"),
  enter: z.enum(["cut", "rush"]).describe("rush: the camera races from the last picture into this one. At most 3 in a Short, where the story turns or jumps to another place"),
});
export type ShortShot = z.infer<typeof ShortShotLlm>;
export const ShortLookLlm = z.object({ shots: z.array(ShortShotLlm) });

/** What someone who only sees the frames finds wrong with a Short's pictures. */
export const ShortJudgeLlm = z.object({
  shots: z.array(z.object({
    id: z.string(),
    problem: z.string().nullable().describe("What is wrong with this picture, in a few words, or null when it is good"),
    focus: SpotLlm.nullable().describe("When only the crop is wrong: the middle of the strip that should be shown, 0 to 1 of the whole picture; otherwise null"),
    search: z.string().nullable().describe("When the picture itself is wrong: 2 to 5 words to find a better photograph; otherwise null"),
    film: z.string().nullable().describe("When the picture itself is wrong and one of the long film's pictures fits: its id; otherwise null"),
    dropLabel: z.boolean().describe("True when the words written into the picture are wrong, unreadable or in the way"),
    drop: z.boolean().describe("True when the shot is better left out: the one before it then runs on"),
  })),
});
