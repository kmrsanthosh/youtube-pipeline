import type { ShotData } from "./types";

// Shared by Remotion, the shot planner and the HTML animatic. Keep this module browser-independent.
// One set of pigments for the whole film: a cream sheet, black ink, and a few coloured papers cut and laid on it.
export const PRINT = {
  paper: "#F3EAD9", sheet: "#FCF7EC", desk: "#C39B68",
  ink: "#211C18", graphite: "#5C5145", blue: "#1B5866", red: "#B8381F",
  marker: "#F4C23F", rule: "#CBBB9F", bar: "#8E7B62", track: "#DFD2B8",
} as const;

/** Paper, cream type and the marker's yellow, for photographs and for the dark coloured papers. */
export const NIGHT = {
  base: "#1C1511", type: "#FCF4E5", secondary: "#DCCDB4", signal: "#F4C23F", blue: "#9CC9C8",
} as const;

export const LANES = [PRINT.blue, PRINT.red] as const;
export const MARKER_STROKE = `linear-gradient(177deg, transparent 6%, ${PRINT.marker}EF 13%, ${PRINT.marker}DC 86%, transparent 94%)`;

/** Coloured papers for what is cut out and laid on the cream sheet. */
export const PAPERS = {
  kraft: "#CDA673", ochre: "#DFA32F", brick: "#B8381F", teal: "#1B5866", navy: "#27415A", sage: "#8E9C7C", rose: "#DB9A82", cream: "#FCF7EC",
} as const;

// key and fill: the light over a chapter's photographs. paper and second: the dark coloured sheets its
// titles, prints and models lie on. Cream type reads on every one of them.
export const TONES = {
  ember: { key: "#FFA268", fill: "#4B8792", paper: "#7E3423", second: "#A64A2E" },
  brass: { key: "#FFC865", fill: "#4A7F88", paper: "#614419", second: "#8A6325" },
  steel: { key: "#8FBCD0", fill: "#E39A62", paper: "#22405A", second: "#34597A" },
  verdigris: { key: "#5DB8AC", fill: "#D9965F", paper: "#184D4E", second: "#2B6D6B" },
  oxblood: { key: "#EA6D58", fill: "#4B7E92", paper: "#5C2224", second: "#823231" },
} as const;
export type Tone = keyof typeof TONES;

export function onPaper(data: ShotData) {
  switch (data.type) {
    case "photo": case "footage": case "staged": case "chapter":
    case "scene": case "scene3d": case "zoom": return false;
    case "number": case "statement": return !data.backdrop;
    case "pricetag": return !data.photo;
    default: return true;
  }
}
