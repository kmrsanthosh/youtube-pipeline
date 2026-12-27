// Vertical Shorts (9:16): the long video's own shots, re-timed and laid out for an upright phone, with
// big captions (most Shorts are watched muted at first), an on-screen hook in the first two seconds,
// and a pointer to the full video in the last five.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ShotFrame } from "./shots/Frame";
import { portrait } from "./shots/PortraitShots";
import { BLACK, IN_LIGHT, Room } from "./room";
import { Finish, Sheet, ShotContext } from "./stage";
import { CUT, cuesOf } from "./timing";
import { C, sans, serif, WRAP_CSS } from "./theme";
import type { RenderShot, ShotData } from "./types";

export interface ShortProps {
  [key: string]: unknown;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  narration: string;
  hook: string;
  longTitle: string;
  shots: RenderShot[];
  pages: { from: number; to: number; words: { text: string; from: number; to: number }[] }[];
  pointerFrom: number;
}

export const shortSample: ShortProps = {
  fps: 30,
  width: 1080,
  height: 1920,
  durationInFrames: 90,
  narration: "",
  hook: "Two thirds before you shop",
  longTitle: "The Card Behind the Groceries",
  shots: [],
  pages: [],
  pointerFrom: 60,
};

/** The picture's place on the phone: below the apps' top bar, above the captions. */
const TOP = 210;
const TALL = 1150;
/** How much of the wide frame matters for each kind of shot: it is framed that close, and no closer. */
const WIDTH: Partial<Record<ShotData["type"], number>> = { chart: 1590, scene3d: 1500, scene: 1560, insight: 1450, document: 1300, footage: 1080, staged: 1080, map: 1500, flow: 1800, timeline: 1860, doodle: 1500 };

const Wide: React.FC<{ shot: RenderShot }> = ({ shot }) => {
  const k = 1080 / (WIDTH[shot.data.type] ?? 1600);
  return (
    <div style={{ position: "absolute", left: (1080 - 1920 * k) / 2, top: TOP + TALL / 2 - (1080 * k) / 2, width: 1920, height: 1080, transform: `scale(${k})`, transformOrigin: "top left", ...(shot.data.type === "scene3d" ? { maskImage: SOFT, WebkitMaskImage: SOFT } : {}) }}>
      <ShotFrame shot={{ ...shot, enter: CUT, sourceTag: null }} />
    </div>
  );
};

const Upright: React.FC<{ shot: RenderShot; children: React.ReactNode }> = ({ shot, children }) => {
  const f = useCurrentFrame();
  const drift = 1 + 0.03 * Math.min(1, f / Math.max(1, shot.durationInFrames));
  // While the hook is up, the first picture sits below it, whole; then it takes the room the hook leaves.
  const open = shot.startFrame === 0;
  const k = open ? interpolate(f, [HOOK - 9, HOOK + 5], [0.72, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) }) : 1;
  // Muted and mid-scroll, nobody waits for the figure to be spoken.
  const lone = open && ((shot.data.type === "cutout" && shot.data.items.length === 1) || shot.data.type === "number");
  return (
    <ShotContext.Provider value={{ id: shot.id, pre: 0, dur: shot.durationInFrames, cues: lone ? [-30] : cuesOf(shot), noteAt: 9999, enter: CUT, first: shot.startFrame === 0, tone: shot.tone ?? "ember" }}>
      <div style={{ ...IN_LIGHT, position: "absolute", left: 0, top: TOP, width: 1080, height: TALL, transform: `scale(${drift * k})`, transformOrigin: open ? "50% 100%" : "50% 50%" }}>{children}</div>
    </ShotContext.Provider>
  );
};

/** A Blender clip has a desk of its own; its edges melt into ours. */
const SOFT = "linear-gradient(to bottom, transparent 0%, #000 10%, #000 96%, transparent 100%)";

const Hook: React.FC<{ text: string }> = ({ text }) => {
  // There from the first frame (most people see it muted, mid-scroll), then out of the picture's way.
  const f = useCurrentFrame();
  const size = text.length > 26 ? 104 : 124;
  const lines = Math.ceil((text.length * size * 0.5) / 840);
  const h = lines * size * 1.06 + 90;
  const away = interpolate(f, [HOOK - 9, HOOK], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => t * t });
  return (
    <AbsoluteFill style={{ transform: `translateY(${-away * 1100}px) rotate(${away * -5}deg)` }}>
      <Sheet x={50} y={215} w={980} h={h} stock="card" seed="hook" tilt={-1.4} land={false} fix="tape">
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 44px", fontFamily: serif, fontWeight: 700, fontSize: size, lineHeight: 1.04, color: C.ink, textAlign: "center" }}>{text}</div>
      </Sheet>
    </AbsoluteFill>
  );
};
const HOOK = 57;

/** The accent, light enough to read as text on the dark desk (the logo's coin). */
const BRIGHT = "#F07A3A";

/** Whole phrases, so the eye reads once and goes back to the picture. Only figures take the accent. */
const Captions: React.FC<{ pages: ShortProps["pages"] }> = ({ pages }) => {
  const f = useCurrentFrame();
  const page = pages.find((p) => f >= p.from && f < p.to);
  if (!page) return null;
  const long = page.words.map((w) => w.text).join(" ").length > 30;
  return (
    <div style={{ position: "absolute", top: 1376, left: 64, width: 850, textAlign: "center", fontFamily: sans, fontWeight: 700, fontSize: long ? 66 : 76, lineHeight: 1.12, textShadow: "0 2px 14px rgba(0,0,0,0.75)" }}>
      {page.words.map((w, i) => (
        <span key={i} style={{ color: /\d/.test(w.text) ? BRIGHT : C.sheet }}>
          {w.text}{" "}
        </span>
      ))}
    </div>
  );
};

const Pointer: React.FC<{ title: string }> = ({ title }) => {
  const f = useCurrentFrame();
  const y = interpolate(f, [0, 10], [-300, 0], { extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
  return (
    <div style={{ position: "absolute", left: 60, width: 850, top: 60, transform: `translateY(${y}px) rotate(-1deg)`, background: C.sheet, padding: "26px 32px", boxShadow: "0 16px 34px rgba(60,45,25,0.25)" }}>
      <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 30, color: C.signal, letterSpacing: "0.06em" }}>THE FULL STORY ↓</div>
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 50, lineHeight: 1.1, color: C.ink, marginTop: 8 }}>{title}</div>
    </div>
  );
};

export const Short: React.FC<ShortProps> = (p) => (
  <AbsoluteFill style={{ background: BLACK }}>
    <style>{WRAP_CSS}</style>
    <Room tone={p.shots[0]?.tone ?? "ember"} seed={p.longTitle} width={1080} height={1920} />
    {/* Hard cuts: a Short has no time for camera moves between shots. */}
    {p.shots.map((s) => {
      const upright = portrait(s.data);
      return (
        <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationInFrames} name={`${s.id} ${s.data.type}`}>
          {upright ? <Upright shot={s}>{upright}</Upright> : <Wide shot={s} />}
        </Sequence>
      );
    })}
    <Sequence durationInFrames={HOOK}>
      <Hook text={p.hook} />
    </Sequence>
    <Finish />
    <Captions pages={p.pages} />
    <Sequence from={p.pointerFrom}>
      <Pointer title={p.longTitle} />
    </Sequence>
    {p.narration ? <Audio src={staticFile(p.narration)} /> : null}
  </AbsoluteFill>
);
