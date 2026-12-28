// Shorts (9:16). Not the long film in a box: a Short has its own pictures (src/stages/short-look.ts), each made
// or cut for a phone held upright and filling it. They change on the words that name them, the camera is
// always moving, one short line of caption stands in one place, and the last picture runs back into the first.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { BLACK, type Tone } from "./room";
import { Finish, ease } from "./stage";
import { sans, serif, WRAP_CSS } from "./theme";
import { ACCENT, CAPTION_Y, LIGHT, SAFE, SHADOW, TALL, Tall, type TallMove, type TallPicture } from "./shots/TallShots";
import { fit } from "./shots/layout";

export interface ShortShotProps {
  id: string;
  startFrame: number;
  durationInFrames: number;
  picture: TallPicture;
  move: TallMove;
  tone: Tone;
  /** rush: the camera races from the last picture into this one. */
  enter: "cut" | "rush";
  /** When each part of the picture is spoken (places, columns, the marked words), in frames from its start. */
  cues: number[];
  /** One figure over the picture, landing on the word. */
  figure: { display: string; label: string; at: number } | null;
  /** The name of what is seen. */
  label: string | null;
  /** The small print: who took it, or that it is made. */
  credit: string;
  /** The opening picture again, played back to its first frame. */
  back?: boolean;
}

export interface ShortProps {
  [key: string]: unknown;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  narration: string;
  shots: ShortShotProps[];
  pages: { from: number; to: number; words: { text: string; from: number; to: number }[] }[];
  /** A few words over the last picture that say where the film is, or null where there is no link to it. */
  pointer: string | null;
}

export const shortSample: ShortProps = { fps: 30, width: TALL.w, height: TALL.h, durationInFrames: 90, narration: "", shots: [], pages: [], pointer: null };

/** Frames of a rush on either side of the cut. */
const RUSH = 6;

/** Between two pictures: a cut, with the new one still arriving for a moment, or a rush through both. */
const Joined: React.FC<{ shot: ShortShotProps; next?: ShortShotProps; children: React.ReactNode }> = ({ shot, next, children }) => {
  const f = useCurrentFrame();
  const left = shot.durationInFrames - f;
  let scale = 1;
  let blur = 0;
  if (shot.startFrame > 0) {
    if (shot.enter === "rush") {
      const p = ease(f, 0, RUSH + 5);
      scale *= 1 + 0.55 * (1 - p);
      blur = 16 * (1 - ease(f, 0, RUSH));
    } else if (!shot.back) scale *= 1 + 0.035 * (1 - ease(f, 0, 9));
  }
  if (next?.enter === "rush" && left <= RUSH) {
    const p = 1 - left / RUSH;
    scale *= 1 + 0.7 * p * p;
    blur = Math.max(blur, 16 * p * p);
  }
  return <AbsoluteFill style={{ transform: scale === 1 ? undefined : `scale(${scale.toFixed(4)})`, transformOrigin: "50% 45%", filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** One figure, as large as the phone allows, over the picture it belongs to. In a scene it stands lower, clear of the face. */
const Figure: React.FC<{ of: NonNullable<ShortShotProps["figure"]>; low: boolean }> = ({ of, low }) => {
  const f = useCurrentFrame();
  const size = fit(of.display, 330, 940, /%/.test(of.display) ? 0.66 : 0.55);
  const land = interpolate(f, [of.at - 3, of.at + 3, of.at + 9], [1.35, 0.985, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const drift = 1 + 0.0007 * Math.max(0, f - of.at);
  return (
    <div style={{ position: "absolute", left: 40, width: 1000, top: low ? 800 : 560, textAlign: "center", transform: `scale(${land * drift})`, opacity: f >= of.at - 3 ? 1 : 0 }}>
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.03em", color: ACCENT, whiteSpace: "nowrap", fontVariantNumeric: "lining-nums", textShadow: "0 6px 40px rgba(0,0,0,0.65), 0 0 120px rgba(255,214,90,0.35)" }}>{of.display}</div>
      <div style={{ margin: "26px auto 0", width: 820, fontFamily: sans, fontWeight: 600, fontSize: of.label.length > 34 ? 52 : 62, lineHeight: 1.12, color: LIGHT, textShadow: SHADOW, opacity: ease(f, of.at + 2, of.at + 12) }}>{of.label}</div>
    </div>
  );
};

/** A name written into the picture, with a short line of light over it. */
const Label: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame();
  const p = ease(f, 3, 15);
  return (
    <div style={{ position: "absolute", left: SAFE.side, top: SAFE.top + 24, width: 860, color: LIGHT, textShadow: SHADOW, opacity: p }}>
      <div style={{ width: 120 * p, height: 7, background: ACCENT, marginBottom: 24 }} />
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(text, 112, 860, 0.5), lineHeight: 1, letterSpacing: "-0.01em", whiteSpace: "nowrap", transform: `translateX(${(1 - p) * -26}px)` }}>{text}</div>
    </div>
  );
};

/** One short line, always in the same place. A word is dim until it is spoken; figures take the accent. */
const Captions: React.FC<{ pages: ShortProps["pages"] }> = ({ pages }) => {
  const f = useCurrentFrame();
  const page = pages.find((p) => f >= p.from && f < p.to);
  if (!page) return null;
  const text = page.words.map((w) => w.text).join(" ");
  return (
    <div style={{ position: "absolute", left: 0, width: TALL.w, top: CAPTION_Y - 50, height: 100, display: "flex", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap", fontFamily: sans, fontWeight: 600, fontSize: fit(text, 74, 840, 0.54), letterSpacing: "-0.005em", transform: `scale(${0.95 + 0.05 * ease(f, page.from, page.from + 4)})`, textShadow: "0 0 3px rgba(0,0,0,0.9), 0 3px 6px rgba(0,0,0,0.85), 0 0 30px rgba(0,0,0,0.7)" }}>
      <div>
        {page.words.map((w, i) => (
          <span key={i} style={{ color: /\d/.test(w.text) ? ACCENT : LIGHT, opacity: f >= w.from - 1 ? 1 : 0.5 }}>{w.text}{i < page.words.length - 1 ? " " : ""}</span>
        ))}
      </div>
    </div>
  );
};

export const Short: React.FC<ShortProps> = (p) => (
  <AbsoluteFill style={{ background: BLACK }}>
    <style>{WRAP_CSS}</style>
    {p.shots.map((s, i) => (
      <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationInFrames} name={`${s.id} ${s.picture.kind}`}>
        <Joined shot={s} next={p.shots[i + 1]}>
          <Tall picture={s.picture} info={{ id: s.id, dur: s.durationInFrames, move: s.move, tone: s.tone, cues: s.cues, back: s.back, dimFrom: s.figure?.at ?? null }} />
        </Joined>
        {/* The words need some ground of their own, whatever is behind them. */}
        <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(28,18,10,0.72) 0%, rgba(28,18,10,0.46) 24%, transparent 42%)" }} />
        {s.label ? <><AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(28,18,10,0.6) 0%, rgba(28,18,10,0.36) 18%, transparent 34%)" }} /><Label text={s.label} /></> : null}
        {s.figure ? <Figure of={s.figure} low={s.picture.kind === "scene"} /> : null}
        {s.credit ? <div style={{ position: "absolute", left: SAFE.side, top: SAFE.bottom - 34, width: 780, fontFamily: sans, fontSize: 20, lineHeight: 1.2, color: LIGHT, opacity: 0.5, textShadow: "0 1px 3px rgba(0,0,0,0.9)" }}>{s.credit}</div> : null}
        {p.pointer && s.back ? <Pointer text={p.pointer} dur={s.durationInFrames} /> : null}
      </Sequence>
    ))}
    <Finish />
    <Captions pages={p.pages} />
    {p.narration ? <Audio src={staticFile(p.narration)} /> : null}
  </AbsoluteFill>
);

/** Gone before the last frame, which is the first one again. */
const Pointer: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, width: TALL.w, top: SAFE.top + 40, display: "flex", justifyContent: "center", opacity: ease(f, 4, 14) * (1 - ease(f, dur - 9, dur - 2)) }}>
      <div style={{ padding: "16px 34px 19px", borderRadius: 60, background: "rgba(12,10,8,0.62)", boxShadow: "inset 0 0 0 1.5px rgba(255,240,218,0.28)", fontFamily: sans, fontWeight: 600, fontSize: 42, color: LIGHT }}>{text}</div>
    </div>
  );
};
