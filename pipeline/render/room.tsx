// The room the whole film takes place in: dark, with one lamp whose colour belongs to the chapter.
// What the narrator thinks out loud (figures, lines, diagrams) is drawn in light in that room; what is
// evidence (a filing, a letter) is real paper lying under the lamp; photographs, film and the 3D scenes
// are graded into the same light. See research_notes/visual-direction-study.md for where this comes from.
import React from "react";
import { noise2D } from "@remotion/noise";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rand } from "./seed";

/** The light of a chapter: the lamp, and the cooler or warmer light that answers it from the other side. */
export const TONES = {
  ember: { key: "#E07A34", fill: "#2C5F80" },
  brass: { key: "#D6A03C", fill: "#3B566E" },
  steel: { key: "#5A8DBA", fill: "#B9622C" },
  verdigris: { key: "#3E9C8C", fill: "#B0602F" },
  oxblood: { key: "#BE3A2B", fill: "#2F6079" },
} as const;
export type Tone = keyof typeof TONES;

/** Nearly black, and a little warm: the same black the 3D stage stands in. */
export const BLACK = "#0A0908";

/** What the colours of theme.ts turn into when something is drawn in light instead of ink. */
export const IN_LIGHT = {
  "--ink": "#F6EEDF", "--graphite": "#A89F90", "--signal": "#FF8B47", "--slate": "#8FB2CE", "--halo": "#0F0D0B", "--rule": "rgba(246,238,223,0.20)", "--bar": "#8C9CA9", "--dot": "#14110E", "--wash": "rgba(255,139,71,0.12)", "--cell": "rgba(246,238,223,0.05)",
} as React.CSSProperties;
/** And back again, on anything that really is paper. */
export const ON_PAPER = {
  "--ink": "#1C1B19", "--graphite": "#615C54", "--signal": "#C2410C", "--slate": "#64819A", "--halo": "#FCFAF3", "--rule": "rgba(97,92,84,0.45)", "--bar": "#7F8E9A", "--dot": "#FDFAF4", "--wash": "rgba(194,65,12,0.13)", "--cell": "rgba(255,255,255,0.5)",
} as React.CSSProperties;

export const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

/** Specks in the lamplight, some near and out of focus. They drift against the camera, which is what makes the dark deep. */
const Dust: React.FC<{ seed: string; color: string; dx: number; width: number; height: number }> = ({ seed, color, dx, width, height }) => {
  const f = useCurrentFrame();
  return (
    <>
      {Array.from({ length: 34 }, (_, i) => {
        const k = `${seed}d${i}`;
        const near = rand(`${k}n`) ** 3; // most are far away and small
        const size = 3 + near * 46;
        const x = ((rand(`${k}x`) * 1.2 - 0.1) * width + dx * (0.4 + near * 3.4) + f * (rand(`${k}v`) - 0.35) * (0.22 + near * 0.5)) ;
        const y = (rand(`${k}y`) * 1.1 - 0.05) * height - f * (0.08 + near * 0.16) + noise2D(k, f / 160, 0) * 16;
        const o = (near > 0.25 ? 0.05 : 0.3) * (0.55 + 0.45 * noise2D(`${k}o`, f / 90, 1));
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: size, height: size, borderRadius: size, opacity: Math.max(0, o), background: near > 0.25 ? `radial-gradient(circle, ${alpha(color, 0.9)} 0%, ${alpha(color, 0.65)} 62%, transparent 72%)` : `radial-gradient(circle, ${color} 0%, transparent 70%)` }} />;
      })}
    </>
  );
};

/**
 * The dark behind everything drawn in light. `dx`, `dy`: how far the camera has moved, of which the room
 * follows only a part. Gradients only, no blur filters: this is on screen for half of a film.
 */
export const Room: React.FC<{ tone: Tone; seed: string; dx?: number; dy?: number; width?: number; height?: number; dust?: boolean }> = ({ tone, seed, dx = 0, dy = 0, width = 1920, height = 1080, dust = true }) => {
  const f = useCurrentFrame();
  const { key, fill } = TONES[tone];
  const side = rand(`${seed}side`) > 0.5 ? 1 : -1;
  const sx = 50 + side * 25 + noise2D("lamp", f / 420, 0) * 3;
  const breathe = 0.94 + 0.06 * noise2D("breath", f / 170, 2);
  return (
    <AbsoluteFill style={{ background: BLACK, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: "-14%", transform: `translate(${dx * 0.35}px, ${dy * 0.35}px)` }}>
        <AbsoluteFill style={{ opacity: breathe, background: `radial-gradient(ellipse 62% 74% at ${sx}% 6%, ${alpha(key, 0.40)} 0%, ${alpha(key, 0.17)} 34%, ${alpha(key, 0.05)} 62%, transparent 80%)` }} />
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 52% 62% at ${100 - sx}% 88%, ${alpha(fill, 0.26)} 0%, ${alpha(fill, 0.09)} 46%, transparent 76%)` }} />
        {/* A shaft of the lamp's light through the air. */}
        <div style={{ position: "absolute", left: `${sx - 34}%`, top: "-24%", width: "68%", height: "150%", transformOrigin: "50% 0", transform: `rotate(${side * (17 + noise2D("beam", f / 520, 3) * 2)}deg)`, background: `linear-gradient(90deg, transparent 18%, ${alpha(key, 0.075)} 40%, ${alpha(key, 0.12)} 50%, ${alpha(key, 0.06)} 61%, transparent 82%)`, maskImage: "linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.5) 45%, transparent 88%)", WebkitMaskImage: "linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.5) 45%, transparent 88%)" }} />
        {/* The floor catches a little of it. */}
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 58% 17% at ${50 + side * 6}% 89%, ${alpha(key, 0.16)} 0%, transparent 100%)` }} />
      </div>
      {dust ? <Dust seed={seed} color={key} dx={dx} width={width} height={height} /> : null}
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
      <AbsoluteFill style={{ mixBlendMode: "soft-light", opacity: 0.42 * strength, background: `linear-gradient(168deg, ${key} 0%, ${alpha(key, 0.55)} 38%, ${fill} 100%)` }} />
      <AbsoluteFill style={{ mixBlendMode: "lighten", opacity: 0.09 * strength, background: fill }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 74% 80% at 50% 47%, transparent 42%, rgba(6,5,4,0.34) 78%, rgba(6,5,4,0.66) 100%)" }} />
    </AbsoluteFill>
  );
};
