// Paper desk house style (see the style mockups): one warm tabletop, ink, one signal-orange accent.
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
  paper: "#EFE8DB",
  /** The desk top under the sheets: nearly black, so paper is the bright thing in the frame and the 3D scenes sit in the same room. */
  desktop: "#241D16",
  /** The same desk in the evening. */
  night: "#1B1510",
  desk: "#E2D8C6",
  sheet: "#FBF8F2",
  ink: "#1C1B19",
  graphite: "#615C54",
  signal: "#C2410C",
  slate: "#64819A",
  peach: "#F6C7A3",
  stamp: "#4A5A68",
};

/** The sea on printed maps. */
export const TEX_PAPER_SEA = "linear-gradient(160deg, #D3DEDF 0%, #C6D4D8 55%, #BCCCD2 100%)";

/** Minimum on-screen label size at 1080p, so text reads on a TV across the room. */
export const MIN_LABEL_PX = 28;

/**
 * Line breaking for everything on screen: short text (headings, labels, captions) is balanced so
 * no word is left alone on a line; running text (document excerpts) uses "pretty" wrapping, which
 * avoids a single-word last line.
 */
export const WRAP_CSS = "*{text-wrap:balance}.prose{text-wrap:pretty}";
