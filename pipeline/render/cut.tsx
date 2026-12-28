// Paper that somebody cut or tore: the material of every drawn shot. A piece has an edge of its own, a
// thickness that shows as a white core where it is torn, and a shadow that falls to the lower right,
// because the lamp hangs at the upper left in the whole film.
//
// It also moves the way paper moves under a stop-motion camera: a piece is put down in steps of a twelfth of
// a second, while the camera over it glides on every frame.
import React from "react";
import { AbsoluteFill } from "remotion";
import craftPng from "./textures/craft.png";
import crumplePng from "./textures/crumple.png";
import paperPng from "./textures/paper.png";
import { PAPERS, PRINT } from "./palette";
import { rand } from "./seed";

/** Frames a piece of paper rests before its next pose: twelve poses a second at 30 fps. */
const POSE = 2.5;
/** The frame as a stop-motion camera sees it. Use it for things made of paper, never for the camera. */
export const held = (f: number) => Math.floor(Math.floor(f / POSE + 1e-6) * POSE);

export const SHEET_TEX = { paper: `url(${paperPng})`, crumple: `url(${crumplePng})`, craft: `url(${craftPng})` };

export type Edge = "cut" | "torn" | "none";
export type Edges = Edge | { t?: Edge; r?: Edge; b?: Edge; l?: Edge };
type P = [number, number];

const sideOf = (e: Edges, s: "t" | "r" | "b" | "l"): Edge => (typeof e === "string" ? e : (e[s] ?? "cut"));

/**
 * A line from one corner to the next, as scissors or fingers leave it. `out` is the way off the sheet.
 * Scissors run straight for a hand's width, then set again a hair to the side; a tear wanders and frays.
 */
export function edgeLine(a: P, b: P, kind: Edge, seed: string, rough = 1): P[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (kind === "none" || len < 2) return [a];
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const [ox, oy] = [uy, -ux];
  const step = kind === "cut" ? 150 : 9;
  const n = Math.max(2, Math.round(len / step));
  const wave = [0, 1, 2].map((k) => [rand(`${seed}p${k}`) * 6.28, (0.7 + rand(`${seed}q${k}`) * 0.7) * [0.0042, 0.013, 0.041][k]!] as const);
  return Array.from({ length: n }, (_, i): P => {
    const s = (i / n) * len;
    const ends = Math.min(1, Math.min(s, len - s) / 40);
    const off = kind === "cut"
      ? (rand(`${seed}c${i}`) - 0.5) * 3.4 * rough
      : ((Math.sin(s * wave[0]![1] * 6.28 + wave[0]![0]) * 6 + Math.sin(s * wave[1]![1] * 6.28 + wave[1]![0]) * 3.6 + Math.sin(s * wave[2]![1] * 6.28 + wave[2]![0]) * 1.6) * ends + (rand(`${seed}t${i}`) - 0.5) * 4.4) * rough;
    return [a[0] + ux * s + ox * off, a[1] + uy * s + oy * off];
  });
}

/** The outline of a sheet w by h. `inset` draws it smaller: the printed face of a torn piece ends before its core does. */
export function outline(w: number, h: number, edges: Edges, seed: string, inset = 0, rough = 1): P[] {
  const at = (s: "t" | "r" | "b" | "l") => (sideOf(edges, s) === "torn" ? inset : 0);
  const [t, r, b, l] = [at("t"), at("r"), at("b"), at("l")];
  const c: P[] = [[l, t], [w - r, t], [w - r, h - b], [l, h - b]];
  // The face is torn along a line of its own, close to the core's but not the same.
  const k = inset ? "f" : "";
  return (["t", "r", "b", "l"] as const).flatMap((s, i) => edgeLine(c[i]!, c[(i + 1) % 4]!, sideOf(edges, s), seed + s + k, rough));
}
export const polygon = (pts: P[]) => `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;
export const pathOf = (pts: P[]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

/** How high a piece lies over what is under it: flat on it, a sheet, a card on a sheet, propped up. */
const SHADOWS = [
  "drop-shadow(1px 1.5px 1px rgba(48,30,14,0.34))",
  "drop-shadow(2px 3px 1.5px rgba(48,30,14,0.34)) drop-shadow(7px 11px 11px rgba(48,30,14,0.20))",
  "drop-shadow(3px 4px 2px rgba(48,30,14,0.34)) drop-shadow(14px 20px 18px rgba(48,30,14,0.25))",
  "drop-shadow(4px 6px 3px rgba(40,24,10,0.36)) drop-shadow(26px 38px 32px rgba(40,24,10,0.30))",
];
export const shadowOf = (level: number) => SHADOWS[Math.max(0, Math.min(3, Math.round(level)))]!;

const light = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
};

/** The surface of a sheet of any colour: its fibres, its creases and the lamp's light across it. */
export const Stock: React.FC<{ color: string; seed?: string; crease?: number; lines?: string | null; linesSize?: string; dx?: number; dy?: number }> = ({ color, seed = "s", crease = 0.5, lines = null, linesSize, dx = 0, dy = 0 }) => {
  const pale = light(color) > 0.8;
  const [ox, oy] = [Math.round(rand(`${seed}ox`) * 1600 + dx), Math.round(rand(`${seed}oy`) * 1200 + dy)];
  return (
    <AbsoluteFill style={{ backgroundColor: color, isolation: "isolate" }}>
      {lines ? <AbsoluteFill style={{ backgroundImage: lines, backgroundSize: linesSize }} /> : null}
      <AbsoluteFill style={pale
        ? { backgroundImage: SHEET_TEX.paper, backgroundSize: "640px 640px", backgroundPosition: `${ox}px ${oy}px`, mixBlendMode: "multiply" }
        : { backgroundImage: SHEET_TEX.craft, backgroundSize: "600px 600px", backgroundPosition: `${ox}px ${oy}px`, mixBlendMode: "soft-light", opacity: 0.95 }} />
      {crease ? <AbsoluteFill style={{ backgroundImage: SHEET_TEX.crumple, backgroundSize: "1600px 1200px", backgroundPosition: `${ox}px ${oy}px`, mixBlendMode: "hard-light", opacity: crease }} /> : null}
    </AbsoluteFill>
  );
};

export interface CutProps {
  x?: number;
  y?: number;
  w: number;
  h: number;
  seed: string;
  color?: string;
  edges?: Edges;
  /** 0 flat on the sheet … 3 propped up over it. */
  level?: number;
  tilt?: number;
  crease?: number;
  /** Where the clip-path is taken from instead of a rectangle: any outline in the piece's own pixels. */
  shape?: P[];
  lines?: string | null;
  linesSize?: string;
  style?: React.CSSProperties;
  /** Laid on the paper and cut with it: a photograph, a pattern. */
  face?: React.ReactNode;
  children?: React.ReactNode;
}

/** One piece of paper. `children` lie on it and are not cut with it. */
export const Cut: React.FC<CutProps> = ({ x = 0, y = 0, w, h, seed, color = PAPERS.cream, edges = "cut", level = 1, tilt = 0, crease = 0.38, shape, lines, linesSize, style, face, children }) => {
  const torn = !shape && (["t", "r", "b", "l"] as const).some((s) => sideOf(edges, s) === "torn");
  const core = polygon(shape ?? outline(w, h, edges, seed));
  const top = torn ? polygon(outline(w, h, edges, seed, 6)) : core;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: tilt ? `rotate(${tilt.toFixed(2)}deg)` : undefined, ...style }}>
      <div style={{ position: "absolute", inset: 0, filter: shadowOf(level) }}>
        {torn ? <div style={{ position: "absolute", inset: 0, clipPath: core, background: "#FFFDF6" }}><div style={{ position: "absolute", inset: 0, backgroundImage: SHEET_TEX.craft, mixBlendMode: "soft-light", opacity: 0.8 }} /></div> : null}
        <div style={{ position: "absolute", inset: 0, clipPath: top }}>
          <Stock color={color} seed={seed} crease={crease} lines={lines} linesSize={linesSize} />
          {face}
        </div>
      </div>
      {children}
    </div>
  );
};

/** A strip of masking tape, torn off at both ends. */
export const Tape: React.FC<{ x: number; y: number; w?: number; h?: number; tilt: number; seed: string }> = ({ x, y, w = 150, h = 44, tilt, seed }) => {
  const zig = (at: number, k: string): P[] => Array.from({ length: 6 }, (_, i): P => [at + (rand(`${seed}${k}${i}`) - 0.5) * 9, (i / 5) * h]);
  const shape = polygon([...zig(4, "a"), ...zig(w - 4, "b").reverse()]);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `rotate(${tilt}deg)`, filter: "drop-shadow(1px 2px 2px rgba(48,30,14,0.28))" }}>
      <div style={{ position: "absolute", inset: 0, clipPath: shape, background: "rgba(236,214,160,0.86)" }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: SHEET_TEX.craft, backgroundSize: "420px 420px", mixBlendMode: "multiply", opacity: 0.4 }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,255,255,0.32), transparent 30%, transparent 74%, rgba(96,62,20,0.14))" }} />
      </div>
    </div>
  );
};

/** Printed dots, as a cheap press leaves them. */
export const Halftone: React.FC<{ color?: string; size?: number; opacity?: number }> = ({ color = PRINT.ink, size = 7, opacity = 0.16 }) => (
  <AbsoluteFill style={{ opacity, transform: "scale(1.5) rotate(24deg)", backgroundImage: `radial-gradient(circle, ${color} 0 28%, transparent 34%)`, backgroundSize: `${size}px ${size}px` }} />
);

/** The torn front of a sheet as it is pulled across the frame, for the join between two shots: `p` runs 0 to 1. */
export function tearFront(p: number, dir: [number, number], W: number, H: number, seed: string): { clip: string; rim: string } {
  const flat = dir[0] !== 0;
  const long = flat ? H : W;
  const wide = flat ? W : H;
  const from = flat ? dir[0] : dir[1];
  // Past both sides of the frame at the ends of the move.
  const at = -70 + (wide + 140) * p;
  const line = (off: number, k: string) => edgeLine([0, 0], [long + 40, 0], "torn", seed + k, 2.1).map(([s, o]): P => {
    const d = at + off + o + (s / long - 0.5) * 90; // never quite square to the frame
    const u = from > 0 ? wide - d : d;
    return flat ? [u, s - 20] : [s - 20, u];
  });
  const back: P[] = flat ? [[from > 0 ? W + 200 : -200, H + 40], [from > 0 ? W + 200 : -200, -40]] : [[W + 40, from > 0 ? H + 200 : -200], [-40, from > 0 ? H + 200 : -200]];
  return { clip: polygon([...line(-16, "f"), ...back]), rim: pathOf([...line(0, ""), ...back]) };
}
