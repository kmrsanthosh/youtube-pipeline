// Real pictures: archival photographs and footage.
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useVideoConfig } from "remotion";
import { seedOf } from "../hand";
import { Sheet, useShot } from "../stage";
import { C, sans } from "../theme";
import { framed } from "../framing";
import type { Backdrop, Framing, ShotData } from "../types";

/** Nearly nothing: a real photograph should look like one, not like everything else on the desk. */
export const GRADE = "contrast(1.04) saturate(0.95)";

/** Keep the credit still while the picture moves. Leave room for the buttons on Shorts. */
export const PictureCredit: React.FC<{ text: string; caption?: string | null; bottom?: number }> = ({ text, caption, bottom = 18 }) => {
  const { width, height } = useVideoConfig();
  const tall = height > width;
  if (!text && !caption) return null;
  // Shorts centre-crop wide footage. Measure from the visible edge even inside a 1920px shot.
  const right = tall ? `calc(50% - ${width / 2 - 200}px)` : 24;
  return (
    <div style={{
      position: "absolute", right, bottom, maxWidth: tall ? 800 : 560,
      fontFamily: sans, fontSize: tall ? 16 : 14, fontWeight: 400, lineHeight: 1.2,
      textAlign: "right", overflowWrap: "anywhere", color: "#FDFAF4", opacity: 0.5,
      textShadow: "0 1px 3px rgba(0,0,0,0.8)",
    }}>
      {caption ? <div>{caption}</div> : null}
      {text}
    </div>
  );
};

const Shade: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(20,12,4,0.58) 0%, rgba(20,12,4,0.12) 24%, transparent 40%), radial-gradient(ellipse 80% 85% at 50% 48%, transparent 55%, rgba(20,12,4,0.42) 100%)" }} />;

/**
 * An archival photograph. Wide pictures fill the frame, with a slow move toward what matters in them;
 * others lie on the desk as prints, so nothing is cropped away.
 */
export const PhotoShot: React.FC<{ data: Extract<ShotData, { type: "photo" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, dur, pre, framing } = useShot();
  const aspect = data.aspect ?? 16 / 9;
  const focus = data.focus ?? { x: 0.5, y: 0.45 };
  const t = interpolate(f, [-pre, dur], [0, 1], { extrapolateRight: "clamp" });
  if ((data.treatment ?? "full") === "full" && aspect >= 1.25) {
    return (
      <AbsoluteFill style={{ background: "#1B150D", overflow: "hidden" }}>
        <Picture src={data.src} aspect={aspect} focus={focus} move={framing ?? plainMove(focus, (dur + pre) / 30)} filter={GRADE} />
        <Shade />
        <PictureCredit caption={data.caption} text={data.credit} />
        {note ? <PhotoNote note={note} seed={seedOf(id)} /> : null}
      </AbsoluteFill>
    );
  }
  // A tall or small picture is shown whole, with itself, out of focus, filling the rest of the frame.
  const h = Math.min(1000, 1560 / aspect);
  const w = h * aspect;
  // Its push runs at the same speed as every other picture's, however long it stays.
  const u = t * Math.min(1, (dur + pre) / 30 / 6);
  return (
    <AbsoluteFill style={{ background: "#14100A", overflow: "hidden" }}>
      <Img src={staticFile(data.src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: "blur(38px) brightness(0.5) saturate(0.9)", transform: `scale(${1.2 + 0.05 * u})` }} />
      <div style={{ position: "absolute", left: 960 - w / 2, top: 540 - h / 2, width: w, height: h, overflow: "hidden", boxShadow: "0 24px 90px rgba(0,0,0,0.6)", transform: `scale(${1 + 0.025 * u})` }}>
        <Img src={staticFile(data.src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`, transform: `scale(${1.01 + 0.1 * u})` }} />
      </div>
      <Shade />
      <PictureCredit caption={data.caption} text={data.credit} />
      {note ? <PhotoNote note={note} seed={seedOf(id)} /> : null}
    </AbsoluteFill>
  );
};

/** A move for a picture nobody planned one for (Shorts, previews): in towards its subject, at the usual speed. */
const plainMove = (focus: { x: number; y: number }, secs: number): Framing => {
  const at = { x: 0.5 + (focus.x - 0.5) * 0.5, y: 0.5 + (focus.y - 0.5) * 0.5 };
  return { from: { ...focus, z: 1.04 }, to: { ...at, z: 1.04 * (1 + Math.min(0.2, 0.02 * secs)) } };
};

/** A photograph filling the frame, moving as planned. It is scaled and shifted as one layer, so a slow move has no steps in it. */
const Picture: React.FC<{ src: string; aspect: number; focus: { x: number; y: number }; move: Framing; filter: string }> = ({ src, aspect, focus, move, filter }) => {
  const { f, dur, pre } = useShot();
  const p = framed(aspect, focus, move, (f + pre) / Math.max(1, dur + pre), dur + pre);
  return <Img src={staticFile(src)} style={{ position: "absolute", left: 0, top: 0, width: p.w, height: p.h, maxWidth: "none", objectFit: "cover", filter, transformOrigin: "0 0", transform: `translate(${p.left}px, ${p.top}px) scale(${p.z})` }} />;
};

/**
 * A photograph filling the frame, darkened on one side for type. The type sits away from the subject.
 * Its colours are held down, so that the one warm thing in the frame is the word or figure that matters.
 */
export const Behind: React.FC<{ of: Backdrop; children: (side: "left" | "right") => React.ReactNode }> = ({ of, children }) => {
  const { dur, pre, framing } = useShot();
  const side = of.focus.x >= 0.5 ? "left" : "right";
  return (
    <AbsoluteFill style={{ background: "#14100A", overflow: "hidden" }}>
      <Picture src={of.src} aspect={of.aspect ?? 16 / 9} focus={of.focus} move={framing ?? plainMove(of.focus, (dur + pre) / 30)} filter="contrast(1.04) saturate(0.5) brightness(0.64)" />
      <AbsoluteFill style={{ background: `linear-gradient(${side === "left" ? 90 : 270}deg, rgba(12,9,5,0.82) 0%, rgba(12,9,5,0.56) 42%, rgba(12,9,5,0.05) 78%)` }} />
      {children(side)}
      <PictureCredit text={of.credit} />
    </AbsoluteFill>
  );
};

/** On a full-frame photo the note goes on a scrap of paper, so it stays readable over anything. */
const PhotoNote: React.FC<{ note: string; seed: number }> = ({ note, seed }) => {
  const { noteAt } = useShot();
  const w = Math.min(560, note.length * 25 + 90);
  return (
    <Sheet x={1920 - w - 96} y={84} w={w} h={note.length * 25 > 480 ? 150 : 104} stock="card" seed={`n${seed}`} at={noteAt - 4} tilt={2.2} fix="pin">
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "10px 24px 0", fontFamily: "Caveat", fontWeight: 700, fontSize: 52, lineHeight: 0.95, color: C.signal }}>{note}</div>
    </Sheet>
  );
};

/** A scene built in Blender: lit and graded there, so nothing is laid over it but the line that says it is made. */
export const StagedShot: React.FC<{ data: Extract<ShotData, { type: "staged" }> }> = ({ data }) => (
  <AbsoluteFill style={{ background: "#0B0B0C", overflow: "hidden" }}>
    <OffthreadVideo src={staticFile(data.src)} muted playbackRate={data.rate ?? 1} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    <PictureCredit caption={data.label} text={data.credit} />
  </AbsoluteFill>
);

/** Moving pictures, cut to length and graded with everything else. */
export const FootageShot: React.FC<{ data: Extract<ShotData, { type: "footage" }> }> = ({ data }) => {
  const { f, dur } = useShot();
  return (
    <AbsoluteFill style={{ background: "#1B150D", overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(data.src)} muted playbackRate={data.rate ?? 1} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE, transform: `scale(${1.03 + 0.05 * Math.max(0, f / Math.max(1, dur))})` }} />
      <Shade />
      <PictureCredit caption={data.caption} text={data.credit} />
    </AbsoluteFill>
  );
};
