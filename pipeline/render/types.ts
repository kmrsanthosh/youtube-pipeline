// Props passed from the pipeline to the Remotion compositions. Everything is resolved on the Node
// side (numbers formatted from the dossier, quotes located in sources), so components only draw.

export interface Bar {
  label: string;
  value: number;
  display: string;
  highlight: boolean;
}

export type ShotData =
  | { type: "chart"; kind: "bar"; unit: string; bars: Bar[] }
  | { type: "chart"; kind: "line"; unit: string; series: { name: string; points: { x: string; y: number; display: string }[] }[]; highlightX: string | null }
  | { type: "document"; title: string; publisher: string; before: string; quote: string; after: string }
  | { type: "quote"; text: string; attribution: string }
  | { type: "number"; display: string; label: string }
  | { type: "timeline"; items: { date: string; label: string }[]; current: number }
  | { type: "scene3d"; unit: string; bars: Bar[]; clip: string | null }
  | { type: "photo"; src: string; credit: string };

export interface RenderShot {
  id: string;
  startFrame: number;
  durationInFrames: number;
  heading: string | null;
  sourceTag: string | null;
  /** A handwritten margin aside (a few words), or null. */
  note: string | null;
  data: ShotData;
}

export interface RenderProps {
  [key: string]: unknown;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  style: string;
  narration: string;
  music: string | null;
  musicVolume: number;
  /** Speech spans (frames) the music ducks under. */
  musicDuck: [number, number][];
  shots: RenderShot[];
  chapters: { title: string; startFrame: number }[];
  captions: { startFrame: number; endFrame: number; text: string }[] | null;
}
