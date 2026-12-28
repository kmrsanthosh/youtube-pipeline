import { PRINT, NIGHT } from "./palette";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as loadPlexSans } from "@remotion/google-fonts/IBMPlexSans";
import { loadFont as loadPlexMono } from "@remotion/google-fonts/IBMPlexMono";

const newsreader = loadNewsreader("normal", { weights: ["400", "600"], subsets: ["latin"] });
const plexSans = loadPlexSans("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });
const plexMono = loadPlexMono("normal", { weights: ["400", "500"], subsets: ["latin"] });
export const serif = newsreader.fontFamily;
export const sans = plexSans.fontFamily;
export const mono = plexMono.fontFamily;
/** Resolves when they are in. document.fonts.ready doesn't wait: each font joins the page only once it has loaded. */
export const fontsLoaded = Promise.all([newsreader, plexSans, plexMono].map((f) => f.waitUntilDone()));

export const C = {
  paper: PRINT.paper,
  desktop: PRINT.desk,
  night: NIGHT.base,
  desk: PRINT.desk,
  sheet: PRINT.sheet,
  ink: `var(--ink, ${PRINT.ink})`,
  graphite: `var(--graphite, ${PRINT.graphite})`,
  signal: `var(--signal, ${PRINT.red})`,
  slate: `var(--slate, ${PRINT.blue})`,
  halo: `var(--halo, ${PRINT.paper})`,
  rule: `var(--rule, ${PRINT.rule})`,
  bar: `var(--bar, ${PRINT.bar})`,
  dot: `var(--dot, ${PRINT.sheet})`,
  wash: "var(--wash, #F4C23F66)",
  cell: "var(--cell, #FFFFFFB0)",
  peach: "#FFC4AE",
  stamp: PRINT.graphite,
};

/** Minimum on-screen label size at 1080p, so text reads on a TV across the room. */
export const MIN_LABEL_PX = 28;

/**
 * Line breaking for everything on screen: short text (headings, labels, captions) is balanced so
 * no word is left alone on a line; running text (document excerpts) uses "pretty" wrapping, which
 * avoids a single-word last line.
 */
export const WRAP_CSS = "*{text-wrap:balance}.prose{text-wrap:pretty}";
