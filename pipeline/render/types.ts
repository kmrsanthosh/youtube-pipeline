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

export type ShotData =
  | { type: "chart"; kind: "bar"; unit: string; bars: Bar[] }
  | { type: "chart"; kind: "line"; unit: string; series: { name: string; points: { x: string; y: number; display: string }[] }[]; highlightX: string | null; ticks?: { y: number; display: string }[] }
  | { type: "share"; value: number; display: string; label: string; rest: string | null }
  | { type: "document"; title: string; publisher: string; before: string; quote: string; after: string }
  | { type: "quote"; text: string; attribution: string; portrait?: { src: string; credit: string; focus: { x: number; y: number } } | null }
  | { type: "number"; display: string; label: string }
  | { type: "statement"; text: string; emphasis: string | null }
  | { type: "insight"; inputs: { label: string; display: string }[]; working: string; result: string; label: string }
  | { type: "flow"; nodes: { label: string; display: string | null; highlight: boolean }[]; links: { from: number; to: number; label: string | null }[] }
  | { type: "timeline"; items: { date: string; label: string }[]; current: number }
  | { type: "map"; us: boolean; places: Place[]; route: boolean }
  /** `track`: where each bar's foot is on screen (0..1) at each frame of the Blender clip. */
  | { type: "scene3d"; unit: string; bars: Bar[]; clip: string | null; track?: [number, number][][] | null }
  | { type: "photo"; src: string; credit: string; caption?: string | null; aspect?: number; focus?: { x: number; y: number }; treatment?: "full" | "print" }
  | { type: "footage"; src: string; credit: string; caption: string | null }
  | { type: "chapter"; index: number; title: string };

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
