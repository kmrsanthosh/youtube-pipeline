// Props passed from the pipeline to the Remotion compositions. Everything is resolved on the Node
// side (numbers formatted from the dossier, quotes located in sources, places looked up in the
// gazetteer, every cue timed to the narration), so components only draw.

export interface Bar {
  label: string;
  value: number;
  display: string;
  highlight: boolean;
}

export interface Place {
  name: string;
  label: string | null;
  lon: number;
  lat: number;
  /** A country or US state to shade (its atlas name) when the place is a region rather than a city. */
  region: string | null;
  highlight: boolean;
}

/** Objects the cut-out shot can draw (render/shots/things.tsx). */
export type Thing =
  | "card" | "member_card" | "cart" | "receipt" | "price_tag" | "store" | "warehouse" | "box" | "truck" | "ship" | "plane" | "car" | "factory" | "office" | "bank" | "house" | "coins" | "banknote" | "phone" | "laptop"
  | "server" | "calendar" | "clock" | "door" | "key" | "padlock" | "document" | "gavel" | "person" | "chair" | "barrel" | "pill" | "burger" | "shirt" | "film" | "disc" | "lightbulb" | "scales" | "bag";

/** A real photograph behind a figure or a line of type. */
export interface Backdrop {
  src: string;
  credit: string;
  focus: { x: number; y: number };
}

export type SceneKind = "split" | "stacks" | "subtract" | "crowd" | "gate" | "aisle" | "model";
/** What a model can be of, and the pieces it comes apart into (render/shots/ModelScene.tsx). */
export type ModelSubject = "restaurant" | "store" | "warehouse" | "factory";
export type ModelPiece = "land" | "building" | "equipment" | "stock" | "sign" | "people";
export interface SceneItem {
  label: string;
  display: string;
  value: number;
  highlight: boolean;
  /** model only: the piece it names. */
  piece?: ModelPiece;
}

export type Pose = "stand" | "shrug" | "point" | "cheer" | "slump" | "run";

export type ShotData =
  | { type: "chart"; kind: "bar"; unit: string; bars: Bar[] }
  | { type: "chart"; kind: "line"; unit: string; xs?: string[]; series: { name: string; points: { i?: number; x: string; y: number; display: string }[] }[]; highlightX: string | null; ticks?: { y: number; display: string }[] }
  | { type: "share"; value: number; display: string; label: string; rest: string | null }
  | { type: "document"; title: string; publisher: string; before: string; quote: string; after: string; scan?: { src: string; width: number; height: number; lines: { x: number; y: number; w: number; h: number }[] } | null }
  | { type: "quote"; text: string; attribution: string; emphasis?: string | null; portrait?: { src: string; credit: string; focus: { x: number; y: number } } | null }
  | { type: "number"; display: string; label: string; backdrop?: Backdrop | null }
  | { type: "statement"; text: string; emphasis: string | null; backdrop?: Backdrop | null }
  | { type: "insight"; inputs: { label: string; display: string }[]; working: string; result: string; label: string; parts?: [number, number] | null }
  | { type: "change"; from: string; to: string; when: string; since: number | null; until: number; up: boolean }
  | { type: "cutout"; items: { thing: Thing; label: string | null; display: string | null; many: boolean; mark: "none" | "cross" | "circle" }[] }
  | { type: "flow"; nodes: { label: string; display: string | null; highlight: boolean }[]; links: { from: number; to: number; label: string | null }[] }
  | { type: "timeline"; items: { date: string; label: string }[]; current: number }
  | { type: "map"; us: boolean; places: Place[]; route: boolean }
  /** `track`: where each bar's foot is on screen (0..1) at each frame of the Blender clip. */
  | { type: "scene3d"; unit: string; bars: Bar[]; clip: string | null; track?: [number, number][][] | null }
  /** An animated 3D scene. `value` is a percentage for split, 0..1 for crowd, the amount itself for stacks and subtract. `whole` says what a split takes apart; `subject` is what a model is of, and its items may carry no figure. */
  | { type: "scene"; kind: SceneKind; items: SceneItem[]; rest: SceneItem | null; whole?: string | null; subject?: ModelSubject }
  /** Companies side by side, or the same ones in order then and now (cells hold the value, for the order). */
  | { type: "table"; kind: "compare" | "ranking"; columns: string[]; rows: { name: string; cells: { display: string; value: number }[]; highlight: boolean }[] }
  /** Figures hung on a photograph of the product; without a photograph the tags lie on the desk. */
  | { type: "pricetag"; tags: { display: string; label: string }[]; photo: (Backdrop & { aspect: number; treatment: "full" | "print" }) | null }
  /** Falling from the country to the town to the site. Widths in metres; outline as in schemas.ts. */
  | { type: "zoom"; layers: { src: string; width: number }[]; town: number; site: number; outline: [number, number][] | null; close: boolean; places: string[]; credit: string; /** Made in Google Earth Studio, with its own credit in the picture. */ clip: { src: string; seconds: number; /** The site is dead centre: ring it this wide. */ ring: number | null; /** Printed under Google's own mark, which can vanish on a white roof. */ credit: string } | null }
  | { type: "doodle"; figures: { who: Thing | "person"; pose: Pose; holds: Thing | null; label: string | null; says: string | null }[]; caption: string }
  | { type: "photo"; src: string; credit: string; caption?: string | null; aspect?: number; focus?: { x: number; y: number }; treatment?: "full" | "print" }
  | { type: "footage"; src: string; credit: string; caption: string | null; rate?: number }
  | { type: "chapter"; index: number; title: string; backdrop?: Backdrop | null };

/** How a shot arrives. The outgoing shot plays the other half of the same move. */
export interface Enter {
  kind: "cut" | "pan" | "slide" | "push" | "fade";
  dir: [number, number];
  frames: number;
}

export interface RenderShot {
  id: string;
  startFrame: number;
  durationInFrames: number;
  heading: string | null;
  sourceTag: string | null;
  /** True the first time a source appears: it gets the stamp; later shots carry a quiet credit. */
  sourceNew?: boolean;
  /** A handwritten margin aside (a few words), or null. */
  note: string | null;
  enter?: Enter;
  /** Told by lamplight: the harder middle of a story. */
  evening?: boolean;
  /** When each element of the shot is spoken, in frames from the shot's start. */
  cues?: number[];
  data: ShotData;
}

export interface RenderProps {
  [key: string]: unknown;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  style: string;
  /** The finished sound mix (voice, score, desk sounds), or the bare narration. */
  audio: string;
  shots: RenderShot[];
  chapters: { title: string; startFrame: number }[];
  captions: { startFrame: number; endFrame: number; text: string }[] | null;
}
