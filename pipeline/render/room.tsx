// The dark coloured papers, and the one grade over all photographs.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Cut, Stock } from "./cut";
import { rand } from "./seed";

import { NIGHT, PRINT, TONES } from "./palette";
export { TONES };
export type Tone = keyof typeof TONES;
export const BLACK = NIGHT.base;

export const IN_LIGHT = {
  "--ink": NIGHT.type, "--graphite": NIGHT.secondary, "--signal": NIGHT.signal, "--slate": NIGHT.blue,
  "--halo": NIGHT.base, "--rule": "#DCCDB449", "--bar": "#CDB48E", "--dot": NIGHT.base,
  "--wash": "#F4C23F26", "--cell": "#FCF4E512",
} as React.CSSProperties;
export const ON_PAPER = {
  "--ink": PRINT.ink, "--graphite": PRINT.graphite, "--signal": PRINT.red, "--slate": PRINT.blue,
  "--halo": PRINT.paper, "--rule": PRINT.rule, "--bar": PRINT.bar, "--dot": PRINT.sheet,
  "--wash": PRINT.marker + "66", "--cell": "#FFFFFFB0",
} as React.CSSProperties;

export const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

/**
 * The chapter's own dark sheet, for prints, models and titles: coloured craft paper under the lamp, a second torn
 * sheet of a lighter tone along one side. `dx`, `dy`: how far the camera has moved, of which the paper follows a part.
 */
export const Room: React.FC<{ tone: Tone; seed: string; dx?: number; dy?: number; width?: number; height?: number; plain?: boolean }> = ({ tone, seed, dx = 0, dy = 0, width = 1920, height = 1080, plain = false }) => {
  const { paper, second } = TONES[tone];
  const tall = height > width;
  const low = rand(`${seed}side`) > 0.5;
  // Along the foot of the picture, or down one side: never where the words are.
  const strip = tall || low ? { x: -160, y: height - 128, w: width + 320, h: 420, edges: { t: "torn" as const }, tilt: (rand(`${seed}st`) - 0.5) * 3.2 } : { x: width - 138, y: -160, w: 460, h: height + 320, edges: { l: "torn" as const }, tilt: (rand(`${seed}st`) - 0.5) * 3.2 };
  return (
    <AbsoluteFill style={{ background: paper, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: -160, transform: `translate(${(dx * 0.35).toFixed(2)}px, ${(dy * 0.35).toFixed(2)}px)` }}><Stock color={paper} seed={seed} crease={0.6} /></div>
      {plain ? null : <div style={{ position: "absolute", inset: 0, transform: `translate(${(dx * 0.62).toFixed(2)}px, ${(dy * 0.62).toFixed(2)}px)` }}><Cut {...strip} seed={`${seed}strip`} color={second} level={2} crease={0.55} /></div>}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 84% 92% at 30% 14%, ${alpha("#FFE2B4", 0.20)} 0%, transparent 62%), radial-gradient(ellipse 92% 96% at 42% 42%, transparent 44%, rgba(20,10,4,0.44) 100%)` }} />
    </AbsoluteFill>
  );
};

/**
 * One grade over photographs and film, so that pictures from forty sources look shot by one crew: the
 * lamp's colour in the lights, its answer in the shadows, darker towards the edges. Light enough that a
 * document photograph still shows what it showed.
 */
export const Graded: React.FC<{ tone: Tone; strength?: number }> = ({ tone, strength = 1 }) => {
  const { key, fill } = TONES[tone];
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ mixBlendMode: "soft-light", opacity: 0.24 * strength, background: `linear-gradient(168deg, ${key} 0%, ${alpha(key, 0.55)} 38%, ${fill} 100%)` }} />
      <AbsoluteFill style={{ mixBlendMode: "lighten", opacity: 0.025 * strength, background: fill }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 74% 80% at 50% 47%, transparent 42%, rgba(30,18,8,0.16) 78%, rgba(30,18,8,0.40) 100%)" }} />
    </AbsoluteFill>
  );
};
