// The human layer: hand-drawn ink (rough.js, seeded so every frame draws the same stroke),
// handwriting, paper grain, and small irregularities that stop frames looking machine-perfect.
import React, { useMemo } from "react";
import rough from "roughjs";
import { interpolate, useCurrentFrame } from "remotion";
import { noise2D } from "@remotion/noise";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { C } from "./theme";

export const hand = loadCaveat("normal", { weights: ["500", "700"], subsets: ["latin"] }).fontFamily;

const gen = rough.generator();
type Drawable = ReturnType<typeof gen.rectangle>;

/** A stable number from a string, for seeding. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h) % 2147483647 || 1;
}

/** A deterministic value in [0, 1) for a key. */
export const rand = (key: string) => (seedOf(key) % 10000) / 10000;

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

/** Static paper grain over the whole frame (a fixed noise texture, so it doesn't shimmer). */
export const PaperGrain: React.FC = () => (
  <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "multiply", opacity: 0.18 }}>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={3} seed={4} stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.55" />
      </feComponentTransfer>
    </filter>
    <rect width="100%" height="100%" filter="url(#grain)" />
  </svg>
);

/** Very slow, small camera drift, like a tabletop rig on a person's slider. */
export function useHandheld(seed: string, amount = 1) {
  const f = useCurrentFrame();
  const t = f / 90;
  return {
    x: noise2D(`${seed}x`, t, 0) * 7 * amount,
    y: noise2D(`${seed}y`, 0, t) * 5 * amount,
    r: noise2D(`${seed}r`, t, t) * 0.25 * amount,
  };
}

/** A handwritten margin note with a drawn arrow pointing toward (tx, ty). */
export const MarginNote: React.FC<{ text: string; x: number; y: number; tx: number; ty: number; seed: number; delay?: number }> = ({ text, x, y, tx, ty, seed, delay = 26 }) => {
  const f = useCurrentFrame();
  const write = interpolate(f, [delay, delay + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const draw = interpolate(f, [delay + 8, delay + 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const tilt = (rand(`${seed}t`) - 0.5) * 6;
  // The arrow leaves from just under the handwriting, on the side facing the target, and bows gently.
  const sx = x + Math.max(-200, Math.min(200, (tx - x) * 0.5));
  // The handwriting sits between y - 80 and y - 25: leave from its top or bottom edge.
  const sy = ty < y - 80 ? y - 92 : y + 14;
  const bow = (rand(`${seed}b`) > 0.5 ? 1 : -1) * 50;
  const mx = (sx + tx) / 2 + bow;
  const my = (sy + ty) / 2 - Math.abs(bow) * 0.6;
  return (
    <>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <Ink make={(g) => g.curve([[sx, sy], [mx, my], [tx, ty]], inkOpts(seed, { stroke: C.signal, strokeWidth: 3 }))} progress={draw} />
        <Ink
          make={(g) => {
            const a = Math.atan2(ty - my, tx - mx);
            const l = 22;
            return g.linearPath(
              [
                [tx - l * Math.cos(a - 0.45), ty - l * Math.sin(a - 0.45)],
                [tx, ty],
                [tx - l * Math.cos(a + 0.45), ty - l * Math.sin(a + 0.45)],
              ],
              inkOpts(seed + 1, { stroke: C.signal, strokeWidth: 3 }),
            );
          }}
          progress={draw}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          left: x - 260,
          top: y - 80,
          width: 520,
          textAlign: "center",
          fontFamily: hand,
          fontWeight: 700,
          fontSize: 50,
          lineHeight: 1.05,
          color: C.signal,
          transform: `rotate(${tilt}deg)`,
          clipPath: `inset(0 ${(1 - write) * 100}% 0 0)`,
        }}
      >
        {text}
      </div>
    </>
  );
};

/** A coffee ring, because real desks have them. Shown on some frames, never the same place twice. */
export const CoffeeRing: React.FC<{ seed: string }> = ({ seed }) => {
  if (rand(`${seed}cup`) > 0.22) return null;
  // Half off the edge of the frame, where a real mug would have sat beside the work.
  const x = 1790 + rand(`${seed}cx`) * 120;
  const y = rand(`${seed}cy`) > 0.5 ? 40 + rand(`${seed}cy2`) * 60 : 1000 + rand(`${seed}cy2`) * 50;
  const s = seedOf(seed);
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.12 }}>
      <Ink make={(g) => g.circle(x, y, 190, inkOpts(s, { stroke: "#7A5230", strokeWidth: 7, roughness: 2.2 }))} />
      <Ink make={(g) => g.arc(x + 4, y + 3, 176, 176, 0.3, 2.6, false, inkOpts(s + 3, { stroke: "#7A5230", strokeWidth: 3, roughness: 2 }))} />
    </svg>
  );
};
