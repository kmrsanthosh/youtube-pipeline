// Vertical Shorts (9:16): the long video's own shots, re-timed and re-framed, with big word-by-word
// captions (most Shorts are watched muted at first), an on-screen hook in the first two seconds,
// and a pointer to the full video in the last five.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ShotFrame } from "./shots/Frame";
import { Desk, Finish, Sheet } from "./stage";
import { CUT } from "./timing";
import { C, sans, serif, WRAP_CSS } from "./theme";
import type { RenderShot } from "./types";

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
  longTitle: "Northgate Doesn't Sell Groceries",
  shots: [],
  pages: [],
  pointerFrom: 60,
};

const SCALE = 1080 / 1920;
/** Where the long film's frame sits. Nothing is clipped, so its desk carries on above and below. */
const PICTURE: React.CSSProperties = { position: "absolute", left: 0, top: 490, width: 1920, height: 1080, transform: `scale(${SCALE})`, transformOrigin: "top left" };
/** A Blender clip has a desk of its own; its edges melt into ours. */
const SOFT = "linear-gradient(to bottom, transparent 0%, #000 10%, #000 96%, transparent 100%)";

const Hook: React.FC<{ text: string }> = ({ text }) => {
  // There from the first frame (most people see it muted, mid-scroll), and it stays for those who join late.
  const size = text.length > 26 ? 84 : 98;
  const lines = Math.ceil((text.length * size * 0.5) / 800);
  const h = lines * size * 1.06 + 76;
  return (
    <Sheet x={90} y={330 - h / 2} w={900} h={h} stock="card" seed="hook" tilt={-1.4} land={false} fix="tape">
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 44px", fontFamily: serif, fontWeight: 700, fontSize: size, lineHeight: 1.06, color: C.ink, textAlign: "center" }}>{text}</div>
    </Sheet>
  );
};

const Captions: React.FC<{ pages: ShortProps["pages"] }> = ({ pages }) => {
  const f = useCurrentFrame();
  const page = pages.find((p) => f >= p.from && f < p.to);
  if (!page) return null;
  return (
    <div style={{ position: "absolute", top: 1165, left: 60, right: 60, textAlign: "center", fontFamily: sans, fontWeight: 700, fontSize: 84, lineHeight: 1.12 }}>
      {page.words.map((w, i) => (
        <span key={i} style={{ color: f >= w.from && f < w.to ? C.signal : C.ink }}>
          {w.text}{" "}
        </span>
      ))}
    </div>
  );
};

const Pointer: React.FC<{ title: string }> = ({ title }) => {
  const f = useCurrentFrame();
  const y = interpolate(f, [0, 10], [60, 0], { extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
  return (
    <div style={{ position: "absolute", left: 70, right: 70, bottom: 350, transform: `translateY(${y}px) rotate(-1deg)`, background: C.sheet, padding: "26px 32px", boxShadow: "0 16px 34px rgba(60,45,25,0.25)" }}>
      <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 30, color: C.signal, letterSpacing: "0.06em" }}>THE FULL STORY ↓</div>
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 50, lineHeight: 1.1, color: C.ink, marginTop: 8 }}>{title}</div>
    </div>
  );
};

export const Short: React.FC<ShortProps> = (p) => (
  <AbsoluteFill style={{ background: C.desktop }}>
    <style>{WRAP_CSS}</style>
    <div style={PICTURE}>
      <Desk />
    </div>
    {p.shots.map((s) => (
      <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationInFrames} name={`${s.id} ${s.data.type}`}>
        <div style={{ ...PICTURE, ...(s.data.type === "scene3d" ? { maskImage: SOFT, WebkitMaskImage: SOFT } : {}) }}>
          {/* Hard cuts: a Short has no time for camera moves between shots. */}
          <ShotFrame shot={{ ...s, enter: CUT }} />
        </div>
      </Sequence>
    ))}
    <Hook text={p.hook} />
    <Finish />
    <Captions pages={p.pages} />
    <Sequence from={p.pointerFrom}>
      <Pointer title={p.longTitle} />
    </Sequence>
    {p.narration ? <Audio src={staticFile(p.narration)} /> : null}
  </AbsoluteFill>
);
