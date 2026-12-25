// The set: one continuous desk, a camera over it, and the light in the room. Shots put sheets of
// paper on the desk; the camera moves between them and closes in on what is being said.
import React, { createContext, useContext } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { noise2D } from "@remotion/noise";
import deskPng from "./textures/desk.png";
import grainPng from "./textures/grain.png";
import paperPng from "./textures/paper.png";
import { rand, seedOf } from "./seed";
import { C, serif } from "./theme";
import type { Enter, Framing, RenderShot } from "./types";

export const TEX = { desk: `url(${deskPng})`, grain: `url(${grainPng})`, paper: `url(${paperPng})` };

export interface ShotInfo {
  id: string;
  /** Frames of the entrance that play before the shot's own start. */
  pre: number;
  dur: number;
  cues: number[];
  noteAt: number;
  enter: Enter;
  /** The film's opening shot is already in place on its first frame. */
  first?: boolean;
  /** Lit by a lamp on a dark desk. */
  evening?: boolean;
  /** How the camera moves in this shot (src/cuts.ts). */
  drift?: 1 | -1;
  framing?: Framing;
  hold?: RenderShot["hold"];
}
export const ShotContext = createContext<ShotInfo>({ id: "x", pre: 0, dur: 150, cues: [], noteAt: 40, enter: { kind: "cut", dir: [0, 0], frames: 0 } });

/** The shot's timing. `f` is the frame counted from the shot's start on the narration. */
export function useShot() {
  const c = useContext(ShotContext);
  return { ...c, f: useCurrentFrame() - c.pre, cue: (i: number) => c.cues[Math.min(i, c.cues.length - 1)] ?? 8 };
}

export const ease = (f: number, from: number, to: number) =>
  interpolate(f, [from, Math.max(to, from + 0.001)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
export const easeInOut = (f: number, from: number, to: number) =>
  interpolate(f, [from, Math.max(to, from + 0.001)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
/** Starts and stops without a corner, and is nearly even in between: for moves that last many seconds. */
export const sway = (f: number, from: number, to: number) =>
  interpolate(f, [from, Math.max(to, from + 0.001)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => t * t * (3 - 2 * t) });
/** Lands with a small overshoot, like something set down by hand. */
export const settle = (f: number, from: number, to: number) => {
  const t = interpolate(f, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return 1 + 1.9 * Math.pow(t - 1, 3) + 0.9 * Math.pow(t - 1, 2);
};

export interface CamKey {
  /** The frame the move starts. */
  at: number;
  x: number;
  y: number;
  z: number;
  over?: number;
}

/** The camera: eased moves between keys, a slow constant push, and the slight sway of a hand. */
export function useCamera(keys: CamKey[], push = 1) {
  const { f, id, dur, drift, hold } = useShot();
  let cur = { x: keys[0]?.x ?? 960, y: keys[0]?.y ?? 540, z: keys[0]?.z ?? 1 };
  for (const k of keys.slice(1)) {
    const p = easeInOut(f, k.at, k.at + (k.over ?? 34));
    if (p > 0) cur = { x: cur.x + (k.x - cur.x) * p, y: cur.y + (k.y - cur.y) * p, z: cur.z + (k.z - cur.z) * p };
  }
  const t = f / 80;
  // The same speed in every shot, and the same way across a cut: a change of direction is something the eye reads.
  const slide = (drift ?? (rand(`${id}sl`) > 0.5 ? 1 : -1)) * Math.min(26, dur * 0.12) * push;
  const u = f / Math.max(1, dur) - 0.5;
  // Everything has been said here but the talk goes on: lean in, slowly, on what it is about.
  const lean = hold ? sway(f, hold.at, hold.at + hold.over) : 0;
  return {
    x: cur.x + slide * u + noise2D(`${id}x`, t, 0) * 5 + (hold ? (hold.x - 960) * hold.by * 1.3 * lean : 0),
    y: cur.y + noise2D(`${id}y`, 0, t) * 4 + (hold ? (hold.y - 540) * hold.by * 0.6 * lean : 0),
    z: cur.z * (1 + 0.0062 * push * (Math.max(-10, f) / 30)) * (1 + (hold?.by ?? 0) * lean),
    r: noise2D(`${id}r`, t * 0.6, 3) * 0.22,
  };
}

const view = (c: { x: number; y: number; z: number; r: number }, k = 1) =>
  `translate(960px, 540px) scale(${1 + (c.z - 1) * k}) rotate(${c.r * k}deg) translate(${-(960 + (c.x - 960) * k)}px, ${-(540 + (c.y - 540) * k)}px)`;

/** Everything on the desk, seen through the camera. The desk itself moves less, which gives depth. */
export const Cam: React.FC<{ keys?: CamKey[]; push?: number; desk?: boolean; children: React.ReactNode }> = ({ keys = [{ at: 0, x: 960, y: 540, z: 1 }], push = 1, desk = true, children }) => {
  const c = useCamera(keys, push);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {desk ? <Desk transform={view(c, 0.55)} /> : null}
      <AbsoluteFill style={{ transform: view(c), transformOrigin: "0 0" }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Desk: React.FC<{ transform?: string; dark?: boolean }> = ({ transform, dark }) => {
  const { evening } = useContext(ShotContext);
  return (
  <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transform, transformOrigin: "0 0" }}>
    <div style={{ position: "absolute", left: -960, top: -1080, width: 3840, height: 4320, backgroundColor: (dark ?? evening) ? C.night : C.desktop, backgroundImage: TEX.desk, backgroundSize: "1920px 1080px", backgroundPosition: "960px 0px", backgroundBlendMode: "multiply" }} />
  </div>
  );
};

/** A desk lamp: warm on the paper, dark at the edges of the room. */
export const Lamp: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "multiply", background: "radial-gradient(ellipse 72% 78% at 50% 44%, #FFF6E2 0%, #FBE9C9 46%, #A98F72 82%, #6B5847 100%)" }} />
);

export type Stock = "plain" | "ledger" | "ruled" | "kraft" | "card";
const STOCK: Record<Stock, { color: string; lines: string | null }> = {
  plain: { color: "#FDFAF4", lines: null },
  card: { color: "#FFFDF8", lines: null },
  kraft: { color: "#D9BE94", lines: null },
  ledger: { color: "#FCFAF3", lines: "linear-gradient(rgba(100,129,154,0.17) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(100,129,154,0.17) 1.5px, transparent 1.5px)" },
  ruled: { color: "#FDFBF4", lines: "linear-gradient(transparent 58px, rgba(100,129,154,0.24) 58px, rgba(100,129,154,0.24) 60px)" },
};

/**
 * A sheet of paper lying on the desk: texture, a curl of light, a contact shadow and a soft one.
 * It lies there when the shot starts; one that comes later (`at`) is set down.
 */
export const Sheet: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  stock?: Stock;
  tilt?: number;
  seed: string;
  at?: number;
  under?: number;
  fix?: "tape" | "clip" | "pin" | null;
  land?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ x, y, w, h, stock = "plain", tilt, seed, at, under = 0, fix = null, land, style, children }) => {
  const { f, pre } = useShot();
  const rot = tilt ?? (rand(`${seed}rot`) - 0.5) * 1.6;
  const lands = land ?? at !== undefined;
  const t0 = at ?? -pre;
  const p = lands ? settle(f, t0, t0 + 13) : 1;
  const o = lands ? interpolate(f, [t0, t0 + 4], [at === undefined ? 0.35 : 0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const lift = Math.max(0, 1 - p);
  const s = STOCK[stock];
  const paper = (color: string, lines: string | null): React.CSSProperties => ({
    backgroundColor: color,
    backgroundImage: [lines, TEX.paper].filter(Boolean).join(", "),
    backgroundSize: lines ? (stock === "ledger" ? "44px 44px, 44px 44px, 640px 640px" : "100% 60px, 640px 640px") : "640px 640px",
    backgroundBlendMode: "multiply",
  });
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: o, transform: `translateY(${lift * -26}px) rotate(${rot + lift * (rand(`${seed}l`) > 0.5 ? 2.4 : -2.4)}deg) scale(${1 + lift * 0.05})` }}>
      {Array.from({ length: under }, (_, i) => {
        const k = `${seed}u${i}`;
        return (
          <div key={i} style={{ position: "absolute", inset: 0, ...paper("#F3EDE0", null), transform: `translate(${(rand(`${k}x`) - 0.5) * 38}px, ${(rand(`${k}y`) - 0.35) * 30}px) rotate(${(rand(`${k}r`) - 0.5) * 4.4}deg)`, boxShadow: "0 3px 9px rgba(58,42,20,0.22)" }} />
        );
      })}
      <div
        style={{
          position: "absolute",
          inset: 0,
          ...paper(s.color, s.lines),
          boxShadow: `0 ${1 + lift * 14}px ${3 + lift * 14}px rgba(58,42,20,0.30), 0 ${14 + lift * 50}px ${34 + lift * 50}px rgba(58,42,20,0.24), 0 ${40 + lift * 60}px ${90 + lift * 40}px rgba(58,42,20,0.12)`,
          borderRadius: stock === "card" ? 10 : 2,
        }}
      />
      <div style={{ position: "absolute", inset: 0, borderRadius: stock === "card" ? 10 : 2, background: `linear-gradient(${100 + rand(`${seed}g`) * 50}deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0) 32%, rgba(90,66,34,0) 68%, rgba(90,66,34,0.10) 100%)` }} />
      {fix === "tape" ? <Tape seed={seed} w={w} /> : null}
      {fix === "clip" ? <Clip x={w - 210 - rand(`${seed}c`) * 70} /> : null}
      {fix === "pin" ? <Pin x={w / 2} /> : null}
      <div style={{ position: "absolute", inset: 0, ...style }}>{children}</div>
    </div>
  );
};

const Tape: React.FC<{ seed: string; w: number }> = ({ seed, w }) => (
  <>
    {[0, 1].map((i) => (
      <div
        key={i}
        style={{
          position: "absolute",
          width: 158,
          height: 46,
          left: i ? w - 96 : -62,
          top: -16,
          transform: `rotate(${(i ? 38 : -38) + (rand(`${seed}t${i}`) - 0.5) * 14}deg)`,
          background: "linear-gradient(90deg, rgba(240,226,184,0.62), rgba(250,240,208,0.74) 45%, rgba(236,220,174,0.62))",
          boxShadow: "0 2px 5px rgba(58,42,20,0.16)",
          clipPath: "polygon(0 0, 2% 20%, 0 40%, 2% 60%, 0 80%, 2% 100%, 98% 100%, 100% 80%, 98% 60%, 100% 40%, 98% 20%, 100% 0)",
        }}
      />
    ))}
  </>
);

const Clip: React.FC<{ x: number }> = ({ x }) => (
  <svg width={64} height={150} style={{ position: "absolute", left: x, top: -44, overflow: "visible", filter: "drop-shadow(1px 3px 2px rgba(40,30,15,0.35))" }}>
    <path d="M14 40 V112 a18 18 0 0 0 36 0 V26 a13 13 0 0 0 -26 0 V104 a7 7 0 0 0 14 0 V44" fill="none" stroke="#8E9296" strokeWidth={5.5} strokeLinecap="round" />
    <path d="M14 40 V112 a18 18 0 0 0 36 0 V26 a13 13 0 0 0 -26 0 V104 a7 7 0 0 0 14 0 V44" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth={1.6} strokeLinecap="round" transform="translate(-1 -0.6)" />
  </svg>
);

const Pin: React.FC<{ x: number }> = ({ x }) => (
  <div style={{ position: "absolute", left: x - 17, top: -8, width: 34, height: 34, borderRadius: 17, background: `radial-gradient(circle at 35% 30%, #F08A5A, ${C.signal} 55%, #7E2A08)`, boxShadow: "5px 9px 9px rgba(40,30,15,0.38)" }} />
);

/** The heading, written at the top of the sheet it belongs to. */
export const Heading: React.FC<{ text: string | null; x?: number; y?: number; w?: number; size?: number }> = ({ text, x = 84, y = 58, w = 1300, size = 60 }) =>
  text ? <div style={{ position: "absolute", left: x, top: y, width: w, fontFamily: serif, fontWeight: 600, fontSize: text.length > 44 ? size * 0.84 : size, lineHeight: 1.08, color: C.ink }}>{text}</div> : null;

/** Late sun through a window, drifting as slowly as it does. It ties every shot to one room. */
const WindowLight: React.FC<{ strength: number }> = ({ strength }) => {
  const f = useCurrentFrame();
  const x = Math.sin(f / 900) * 130 + noise2D("light", f / 500, 0) * 60;
  const breathe = 0.9 + 0.1 * noise2D("cloud", f / 260, 1);
  return (
    <AbsoluteFill style={{ mixBlendMode: "soft-light", opacity: breathe * strength }}>
      <div
        style={{
          position: "absolute",
          inset: "-30%",
          transform: `translateX(${x}px)`,
          background:
            "linear-gradient(112deg, rgba(52,38,20,0.42) 0%, rgba(52,38,20,0.34) 24%, rgba(255,244,214,0.62) 31%, rgba(255,244,214,0.66) 41%, rgba(70,52,28,0.12) 45%, rgba(255,244,214,0.60) 49%, rgba(255,244,214,0.52) 60%, rgba(52,38,20,0.18) 70%, rgba(52,38,20,0.46) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * Lens and film, over the whole picture: light, vignette and grain that moves. The grain is just enough
 * to stop the soft gradients from banding: at twice this strength it took most of the file's bits.
 */
export const Finish: React.FC<{ light?: number }> = ({ light = 1 }) => {
  const f = useCurrentFrame();
  const g = Math.floor(f / 2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {light > 0 ? <WindowLight strength={light} /> : null}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 78% 82% at 50% 47%, rgba(40,27,10,0) 52%, rgba(40,27,10,0.30) 100%)" }} />
      <AbsoluteFill style={{ backgroundImage: TEX.grain, backgroundSize: "512px 512px", backgroundPosition: `${(seedOf(`gx${g}`) % 512)}px ${(seedOf(`gy${g}`) % 512)}px`, opacity: 0.09 }} />
    </AbsoluteFill>
  );
};
