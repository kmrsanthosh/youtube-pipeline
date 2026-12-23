// The human layer: hand-drawn ink (rough.js, seeded so every frame draws the same stroke),
// handwriting, paper grain, and small irregularities that stop frames looking machine-perfect.
import React, { useMemo } from "react";
import rough from "roughjs";
import { interpolate } from "remotion";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { C } from "./theme";
import { rand, seedOf } from "./seed";
import { TEX, useShot } from "./stage";

export const hand = loadCaveat("normal", { weights: ["500", "700"], subsets: ["latin"] }).fontFamily;

const gen = rough.generator();
type Drawable = ReturnType<typeof gen.rectangle>;

export { rand, seedOf };

/**
 * Renders a rough.js drawable as SVG paths. `progress` (0..1) draws the stroke on like a pen;
 * fills fade in with it.
 */
export const Ink: React.FC<{ make: (g: typeof gen) => Drawable; progress?: number; opacity?: number }> = ({ make, progress = 1, opacity = 1 }) => {
  const paths = useMemo(() => gen.toPaths(make(gen)), [make]);
  return (
    <g opacity={opacity}>
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          fill={p.fill ?? "none"}
          pathLength={1}
          strokeDasharray={progress < 1 ? 1 : undefined}
          strokeDashoffset={progress < 1 ? 1 - progress : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={p.fill && p.fill !== "none" ? Math.min(1, progress * 1.5) : 1}
        />
      ))}
    </g>
  );
};

/** Ink options in the house style. */
export const inkOpts = (seed: number, o: Record<string, unknown> = {}) => ({
  seed,
  roughness: 1.1,
  bowing: 1.2,
  stroke: C.ink,
  strokeWidth: 2.6,
  ...o,
});

/** Static grain for stills (thumbnails). Video frames get moving grain from Finish (stage.tsx). */
export const PaperGrain: React.FC = () => <div style={{ position: "absolute", inset: 0, pointerEvents: "none", backgroundImage: TEX.grain, backgroundSize: "512px 512px", opacity: 0.16 }} />;

/** An arrow drawn by hand from (x1, y1) to (x2, y2), bowed a little. */
export const Arrow: React.FC<{ x1: number; y1: number; x2: number; y2: number; seed: number; progress: number; bow?: number; color?: string; width?: number; head?: number }> = ({ x1, y1, x2, y2, seed, progress, bow = 40, color = C.signal, width = 4, head = 26 }) => {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const mx = (x1 + x2) / 2 + nx * bow;
  const my = (y1 + y2) / 2 + ny * bow;
  const a = Math.atan2(y2 - my, x2 - mx);
  return (
    <>
      <Ink make={(g) => g.curve([[x1, y1], [mx, my], [x2, y2]], inkOpts(seed, { stroke: color, strokeWidth: width }))} progress={Math.min(1, progress / 0.75)} />
      {progress > 0.72 ? (
        <Ink
          make={(g) => g.linearPath([[x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45)], [x2, y2], [x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45)]], inkOpts(seed + 1, { stroke: color, strokeWidth: width }))}
          progress={(progress - 0.72) / 0.28}
        />
      ) : null}
    </>
  );
};

/** Handwriting that is written, not faded in. (x, y) is the centre of the words. */
export const Hand: React.FC<{ text: string; x: number; y: number; at: number; size?: number; color?: string; tilt?: number; w?: number; align?: "left" | "center" }> = ({ text, x, y, at, size = 58, color = C.signal, tilt = -2, w = 560, align = "center" }) => {
  const { f } = useShot();
  const shown = interpolate(f, [at, at + Math.max(8, text.length * 0.9)], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: align === "center" ? x - w / 2 : x, top: y - size * 0.6, width: w, textAlign: align, fontFamily: hand, fontWeight: 700, fontSize: size, lineHeight: 1.02, color, transform: `rotate(${tilt}deg)` }}>
      {[...text].map((ch, i) => (
        <span key={i} style={{ opacity: Math.max(0, Math.min(1, shown - i)) }}>
          {ch}
        </span>
      ))}
    </div>
  );
};

/** A handwritten margin note at (x, y) with an arrow to (tx, ty). Written after the shot has made its point. */
export const MarginNote: React.FC<{ text: string; x: number; y: number; tx: number; ty: number; seed: number; w?: number }> = ({ text, x, y, tx, ty, seed, w = 420 }) => {
  const { f, noteAt, evening } = useShot();
  const draw = interpolate(f, [noteAt + 10, noteAt + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Leave from the edge of the words that faces the target.
  const lines = Math.ceil((text.length * 21) / w);
  const half = 32 * lines;
  const dx = tx - x;
  const dy = ty - y;
  const sideways = Math.abs(dx) > Math.abs(dy) * 1.4;
  const wide = Math.min(w / 2, (text.length * 21) / lines / 2);
  const sx = sideways ? x + Math.sign(dx) * (wide + 16) : x + Math.max(-wide * 0.5, Math.min(wide * 0.5, dx * 0.4));
  const sy = sideways ? y : y + Math.sign(dy) * (half + 10);
  return (
    <>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {draw > 0 ? <Arrow x1={sx} y1={sy} x2={tx} y2={ty} seed={seed} progress={draw} bow={(rand(`${seed}b`) > 0.5 ? 1 : -1) * Math.min(46, Math.hypot(tx - sx, ty - sy) * 0.2)} /> : null}
      </svg>
      {/* On the dark desk, a scrap of paper to write on. */}
      {evening ? <div style={{ position: "absolute", left: x - wide - 34, top: y - half - 16, width: wide * 2 + 68, height: half * 2 + 30, background: "#FFFDF8", boxShadow: "0 8px 20px rgba(20,12,4,0.45)", transform: "rotate(-1.6deg)", opacity: interpolate(f, [noteAt - 4, noteAt], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} /> : null}
      <Hand text={text} x={x} y={y} at={noteAt} w={lines === 1 ? text.length * 26 + 40 : w} tilt={-3 + rand(`${seed}t`) * 4} />
    </>
  );
};
