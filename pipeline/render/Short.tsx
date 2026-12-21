// Vertical Shorts (9:16): the long video's own shots, re-timed and re-framed, with big word-by-word
// captions (most Shorts are watched muted at first), an on-screen hook in the first two seconds,
// and a pointer to the full video in the last five.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ShotBody } from "./Documentary";
import { PaperGrain } from "./hand";
import { ShotFrame } from "./shots/common";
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

const Hook: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 4, 54, 64], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 150, left: 70, right: 70, opacity: o, fontFamily: serif, fontWeight: 700, fontSize: 96, lineHeight: 1.02, color: C.ink, textAlign: "center" }}>
      {text}
    </div>
  );
};

const Captions: React.FC<{ pages: ShortProps["pages"] }> = ({ pages }) => {
  const f = useCurrentFrame();
  const page = pages.find((p) => f >= p.from && f < p.to);
  if (!page) return null;
  return (
    <div style={{ position: "absolute", top: 1240, left: 60, right: 60, textAlign: "center", fontFamily: sans, fontWeight: 700, fontSize: 84, lineHeight: 1.12 }}>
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
    <div style={{ position: "absolute", left: 70, right: 70, bottom: 150, transform: `translateY(${y}px) rotate(-1deg)`, background: C.sheet, padding: "26px 32px", boxShadow: "0 16px 34px rgba(60,45,25,0.25)" }}>
      <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 30, color: C.signal, letterSpacing: "0.06em" }}>THE FULL STORY ↓</div>
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 50, lineHeight: 1.1, color: C.ink, marginTop: 8 }}>{title}</div>
    </div>
  );
};

export const Short: React.FC<ShortProps> = (p) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, ${C.paper} 55%, ${C.desk} 100%)` }}>
    <style>{WRAP_CSS}</style>
    {p.shots.map((s) => (
      <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationInFrames} name={`${s.id} ${s.data.type}`}>
        <div style={{ position: "absolute", left: 0, top: 560, width: 1920, height: 1080, transform: `scale(${SCALE})`, transformOrigin: "top left", overflow: "hidden" }}>
          <ShotFrame id={s.id} duration={s.durationInFrames} heading={null} sourceTag={s.sourceTag}>
            <ShotBody shot={s} />
          </ShotFrame>
        </div>
      </Sequence>
    ))}
    <Sequence durationInFrames={70}>
      <Hook text={p.hook} />
    </Sequence>
    <Captions pages={p.pages} />
    <Sequence from={p.pointerFrom}>
      <Pointer title={p.longTitle} />
    </Sequence>
    <PaperGrain />
    {p.narration ? <Audio src={staticFile(p.narration)} /> : null}
  </AbsoluteFill>
);
