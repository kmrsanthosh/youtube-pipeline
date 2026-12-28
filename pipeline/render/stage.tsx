// Camera, paper surfaces, practical sheets and the photographic stage.
import React, { createContext, useContext } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { noise2D } from "@remotion/noise";
import deskPng from "./textures/desk.png";
import grainPng from "./textures/grain.png";
import paperPng from "./textures/paper.png";
import { rand, seedOf } from "./seed";
import { C, serif } from "./theme";
import { PAPERS, PRINT } from "./palette";
import { Cut, Stock, Tape, held } from "./cut";
import { IN_LIGHT, ON_PAPER, Room, type Tone } from "./room";
import type { Enter, Framing, RenderShot } from "./types";

export const TEX = { desk: `url(${deskPng})`, grain: `url(${grainPng})`, paper: `url(${paperPng})` };

/**
 * The cream sheet everything is laid on: fibres, creases that gather towards its edges, and the lamp's light
 * from the upper left. It moves a little less than what lies on it, so the pieces stand off the sheet.
 */
export const PaperField: React.FC<{ dx?: number; dy?: number; seed?: string }> = ({ dx = 0, dy = 0, seed = "field" }) => (
  <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
    <div style={{ position: "absolute", inset: -140, transform: `translate(${(dx * 0.35).toFixed(2)}px, ${(dy * 0.35).toFixed(2)}px)` }}>
      <Stock color={PRINT.paper} seed={seed} crease={0.34} />
      {/* Crushed at the edges, where hands held it; nearly smooth where the words go. */}
      <AbsoluteFill style={{ maskImage: EDGES, WebkitMaskImage: EDGES }}><Stock color={PRINT.paper} seed={seed} crease={0.95} /></AbsoluteFill>
    </div>
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 100% at 24% 12%, rgba(255,251,240,0.72) 0%, rgba(255,251,240,0) 64%), radial-gradient(ellipse 96% 100% at 40% 40%, transparent 56%, rgba(120,84,42,0.20) 100%)" }} />
  </AbsoluteFill>
);
const EDGES = "radial-gradient(ellipse 62% 64% at 50% 50%, transparent 56%, #000 100%)";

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
  paper?: boolean;
  tone?: Tone;
  /** How the camera moves in this shot (src/cuts.ts). */
  drift?: 1 | -1;
  framing?: Framing;
  hold?: RenderShot["hold"];
  intent?: NonNullable<RenderShot["direction"]>["intent"];
  curve?: number[];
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
  const { f, id, dur, drift, hold, intent } = useShot();
  const locked = intent === "prove" || intent === "hold";
  if (locked) push = 0;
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
    x: cur.x + slide * u + noise2D(`${id}x`, t, 0) * (locked ? 0 : 5) + (hold ? (hold.x - 960) * hold.by * 1.3 * lean : 0),
    y: cur.y + noise2D(`${id}y`, 0, t) * (locked ? 0 : 4) + (hold ? (hold.y - 540) * hold.by * 0.6 * lean : 0),
    z: cur.z * (1 + 0.0062 * push * (Math.max(-10, f) / 30)) * (1 + (hold?.by ?? 0) * lean),
    r: noise2D(`${id}r`, t * 0.6, 3) * (locked ? 0 : 0.22),
  };
}

const view = (c: { x: number; y: number; z: number; r: number }, k = 1) =>
  `translate(960px, 540px) scale(${1 + (c.z - 1) * k}) rotate(${c.r * k}deg) translate(${-(960 + (c.x - 960) * k)}px, ${-(540 + (c.y - 540) * k)}px)`;

/** Turns the whole picture about the middle of the frame. */
const turned = (rx: number, ry: number) => `translate(960px, 540px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) translate(-960px, -540px)`;

/**
 * What is before the camera. The picture is a plane in space: the camera comes round to
 * face it, then keeps turning slightly for as long as the shot lasts, and the sheet behind moves less.
 * `table`: real paper lying on a table, seen from a chair and then leaned over, with the lamp on it.
 */
export const Cam: React.FC<{ keys?: CamKey[]; push?: number; table?: { lean: number } | null; tilt?: number; plain?: boolean; children: React.ReactNode }> = ({ keys = [{ at: 0, x: 960, y: 540, z: 1 }], push = 1, table = null, tilt = 0, plain, children }) => {
  const c = useCamera(keys, push);
  const { id, f, pre, dur, drift, tone, intent, paper } = useShot();
  if (!tone) {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Desk transform={view(c, 0.55)} />
        <AbsoluteFill style={{ transform: view(c), transformOrigin: "0 0" }}>{children}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const way = drift ?? 1;
  const come = 1 - ease(f, -pre, 58);
  const rest = intent === "prove" ? 0 : 0.5 - f / Math.max(1, dur);
  if (table) {
    const down = easeInOut(f, table.lean - 6, table.lean + 40);
    const rx = 27 - 18 * down;
    const all = `${turned(rx, 0)} translate(960px, 540px) rotateZ(${(way * (3.4 - 2.6 * down + rest * 0.7)).toFixed(3)}deg) translate(-960px, -540px) ${view(c)}`;
    return (
      <AbsoluteFill style={{ overflow: "hidden", background: C.desk, perspective: 1900 }}>
        <div style={{ position: "absolute", inset: 0, transform: all, transformOrigin: "0 0" }}>
          <div style={{ position: "absolute", left: -1920, top: -1620, width: 5760, height: 5400 }}><Stock color={C.desk} seed={id} crease={0.5} /></div>
          {children}
        </div>
        {/* Out of focus at the far and the near edge of the table. */}
        {[["to bottom", 1 - down * 0.35], ["to top", 0.7]].map(([to, o]) => (
          <AbsoluteFill key={to} style={{ opacity: Number(o), backdropFilter: "blur(7px)", maskImage: `linear-gradient(${to}, #000 0%, #000 6%, transparent 27%)`, WebkitMaskImage: `linear-gradient(${to}, #000 0%, #000 6%, transparent 27%)` }} />
        ))}
        {/* Keep the centre of the scan neutral and roll off the edges. */}
        <AbsoluteFill style={{ mixBlendMode: "multiply", background: `radial-gradient(ellipse ${58 + 8 * down}% ${62 + 12 * down}% at ${50 - way * 3}% 47%, #FFFFFF 0%, #FFFFFF 48%, #FBF6EC 68%, #D9C4A4 100%)` }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ overflow: "hidden", perspective: 2300 }}>
      {paper ? <PaperField dx={960 - c.x} dy={540 - c.y} seed={id} /> : <Room tone={tone} seed={id} plain={plain} dx={960 - c.x + rest * way * 60} dy={540 - c.y} />}
      <div style={{ position: "absolute", inset: 0, transform: `${turned(tilt + 2.4 * come + 0.5, way * (6.5 * come + 2.4 * rest))} ${view(c)}`, transformOrigin: "0 0" }}>{children}</div>
    </AbsoluteFill>
  );
};

export const Desk: React.FC<{ transform?: string; dark?: boolean }> = ({ transform, dark }) => {
  return (
  <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transform, transformOrigin: "0 0" }}>
    <div style={{ position: "absolute", left: -960, top: -1080, width: 3840, height: 4320, backgroundColor: dark ? C.night : C.desktop, backgroundImage: TEX.desk, backgroundSize: "1920px 1080px", backgroundPosition: "960px 0px", backgroundBlendMode: "multiply" }} />
  </div>
  );
};

export type Stock = "plain" | "ledger" | "ruled" | "kraft" | "card";
const STOCK: Record<Stock, { color: string; lines: string | null }> = {
  plain: { color: C.sheet, lines: null },
  card: { color: C.sheet, lines: null },
  kraft: { color: PAPERS.kraft, lines: null },
  ledger: { color: C.sheet, lines: "linear-gradient(rgba(27,88,102,0.15) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(27,88,102,0.15) 1.5px, transparent 1.5px)" },
  ruled: { color: C.sheet, lines: "linear-gradient(transparent 58px, rgba(27,88,102,0.22) 58px, rgba(27,88,102,0.22) 60px)" },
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
  /** Paper even in the dark room: something that exists, not something the narrator draws. */
  real?: boolean;
  /** The card that matters: lit from within. */
  lit?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = (props) => {
  const { tone } = useShot();
  return tone && !props.real ? <Graphic {...props} /> : <Paper {...props} />;
};

type SheetProps = React.ComponentProps<typeof Sheet>;

/**
 * What a drawing is made on. "ledger": a sheet of squared paper, torn off its block and laid on the cream. "card":
 * a piece cut out and put down when it is named; the one that matters is ochre. Anything else is drawn on the field itself.
 */
const Graphic: React.FC<SheetProps> = ({ x, y, w, h, stock = "plain", seed, tilt, at, land, lit, style, children }) => {
  const { f, pre } = useShot();
  const lands = land ?? at !== undefined;
  const t0 = at ?? -pre;
  const p = lands ? settle(held(f), t0, t0 + 12) : 1;
  const lift = Math.max(0, 1 - p);
  const small = stock === "card";
  const rot = tilt ?? (rand(`${seed}rot`) - 0.5) * (small ? 1.6 : 0.7);
  const up = lands ? `translate(${lift * -16}px, ${lift * -34}px) rotate(${(lift * (rand(`${seed}l`) > 0.5 ? 5 : -5)).toFixed(2)}deg) scale(${1 + lift * 0.07})` : undefined;
  return (
    <div style={{ position: "absolute", ...ON_PAPER, left: x, top: y, width: w, height: h, opacity: lands && held(f) < t0 ? 0 : 1, transform: up }}>
      {small ? <Cut w={w} h={h} seed={seed} color={lit ? PAPERS.ochre : PAPERS.cream} level={lift > 0.12 ? 3 : 2} tilt={rot} /> : null}
      {stock === "ledger" ? (
        <>
          <Cut x={-34} y={-22} w={w + 74} h={h + 52} seed={`${seed}k`} color={PAPERS.kraft} level={1} tilt={rot - 1.3} edges={{ r: "torn", b: "torn" }} />
          <Cut x={-14} y={-14} w={w + 28} h={h + 28} seed={seed} color={C.sheet} level={2} tilt={rot} edges={{ t: "torn" }} crease={0.42} lines={SQUARES} linesSize="44px 44px" />
        </>
      ) : null}
      {stock === "ruled" ? <Cut x={-10} y={-10} w={w + 20} h={h + 20} seed={seed} color={C.sheet} level={2} tilt={rot} edges={{ t: "torn" }} crease={0.42} /> : null}
      <div style={{ position: "absolute", inset: 0, transform: small ? `rotate(${rot.toFixed(2)}deg)` : undefined, ...style }}>{children}</div>
    </div>
  );
};
const SQUARES = "linear-gradient(rgba(27,88,102,0.15) 1.4px, transparent 1.4px), linear-gradient(90deg, rgba(27,88,102,0.15) 1.4px, transparent 1.4px)";

const Paper: React.FC<SheetProps> = ({ x, y, w, h, stock = "plain", tilt, seed, at, under = 0, fix = null, land, style, children }) => {
  const { f, pre } = useShot();
  const rot = tilt ?? (rand(`${seed}rot`) - 0.5) * 1.6;
  const lands = land ?? at !== undefined;
  const t0 = at ?? -pre;
  const p = lands ? settle(held(f), t0, t0 + 13) : 1;
  const o = lands && at !== undefined && held(f) < t0 ? 0 : 1;
  const lift = Math.max(0, 1 - p);
  const s = STOCK[stock];
  return (
    <div style={{ ...ON_PAPER, position: "absolute", left: x, top: y, width: w, height: h, opacity: o, transform: `translateY(${lift * -26}px) rotate(${rot + lift * (rand(`${seed}l`) > 0.5 ? 2.4 : -2.4)}deg) scale(${1 + lift * 0.05})` }}>
      {Array.from({ length: under }, (_, i) => {
        const k = `${seed}u${i}`;
        return <Cut key={i} x={(rand(`${k}x`) - 0.5) * 46} y={(rand(`${k}y`) - 0.35) * 34} w={w} h={h} seed={k} color={i % 2 ? PAPERS.kraft : "#EFE4CC"} level={1} tilt={(rand(`${k}r`) - 0.5) * 4.6} />;
      })}
      <Cut w={w} h={h} seed={seed} color={s.color} lines={s.lines} linesSize={stock === "ledger" ? "44px 44px" : "100% 60px"} level={lift > 0.1 ? 3 : 2} crease={0.34} />
      {fix === "tape" ? <><Tape x={-66} y={-14} w={168} tilt={-37} seed={`${seed}ta`} /><Tape x={w - 104} y={-16} w={168} tilt={36} seed={`${seed}tb`} /></> : null}
      {fix === "clip" ? <Clip x={w - 210 - rand(`${seed}c`) * 70} /> : null}
      {fix === "pin" ? <Pin x={w / 2} /> : null}
      <div style={{ position: "absolute", inset: 0, ...style }}>{children}</div>
    </div>
  );
};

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

/**
 * Lens and film, over the whole picture: a vignette and grain that moves. The grain is just enough to
 * stop the soft gradients from banding: at twice this strength it took most of the file's bits.
 */
export const Finish: React.FC = () => {
  const f = useCurrentFrame();
  const g = Math.floor(f / 2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 84% at 50% 48%, rgba(38,24,10,0) 59%, rgba(38,24,10,0.13) 100%)" }} />
      <AbsoluteFill style={{ backgroundImage: TEX.grain, backgroundSize: "512px 512px", backgroundPosition: `${(seedOf(`gx${g}`) % 512)}px ${(seedOf(`gy${g}`) % 512)}px`, opacity: 0.09 }} />
    </AbsoluteFill>
  );
};

/** Everything inside is drawn in light. */
export const inLight = IN_LIGHT;
