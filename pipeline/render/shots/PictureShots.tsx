// Real pictures: archival photographs and footage.
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useVideoConfig } from "remotion";
import { seedOf } from "../hand";
import { Sheet, ease, useShot } from "../stage";
import { C, sans } from "../theme";
import { framed } from "../framing";
import { Graded, Room } from "../room";
import type { Backdrop, Framing, ShotData } from "../types";

/** What is done to the photograph itself; the light of the room is laid over it by Graded (room.tsx). It still shows what it showed. */
export const GRADE = "contrast(1.09) saturate(0.82) brightness(0.95)";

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

const Shade: React.FC = () => {
  const { tone } = useShot();
  return (
    <>
      <Graded tone={tone ?? "ember"} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(8,6,4,0.55) 0%, rgba(8,6,4,0.10) 22%, transparent 36%)" }} />
    </>
  );
};

/**
 * An archival photograph. Wide pictures fill the frame, with a slow move toward what matters in them;
 * others hang in the room as prints, so nothing is cropped away.
 */
export const PhotoShot: React.FC<{ data: Extract<ShotData, { type: "photo" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, dur, pre, framing, tone, drift } = useShot();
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
  // A tall or small picture is shown whole: a thing in the dark room, lit from above, that the camera comes round.
  const h = Math.min(850, 1440 / aspect);
  const w = h * aspect;
  // Its push runs at the same speed as every other picture's, however long it stays.
  const u = t * Math.min(1, (dur + pre) / 30 / 6);
  const way = drift ?? 1;
  const up = ease(f, -pre, 26);
  const print = (
    <Img src={staticFile(data.src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`, transform: `scale(${1.01 + 0.05 * u})` }} />
  );
  return (
    <AbsoluteFill style={{ overflow: "hidden", perspective: 1700 }}>
      <Room tone={tone ?? "ember"} seed={id} dx={way * 90 * (0.5 - t)} />
      <div style={{ position: "absolute", left: 960 - w / 2, top: 500 - h / 2, width: w, height: h, transform: `rotateX(${3 - 2 * up}deg) rotateY(${way * (17 - 15 * ease(f, -pre, 74) - 3 * u)}deg) scale(${0.97 + 0.055 * u})` }}>
        <div style={{ position: "absolute", inset: -170, background: "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(255,214,168,0.20) 40%, transparent 100%)", opacity: up }} />
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", boxShadow: "0 0 0 1.5px rgba(255,240,218,0.34), 0 50px 110px rgba(0,0,0,0.75)" }}>
          {print}
          {/* The lamp above it: brighter at the top, and coming up as the shot begins. */}
          <AbsoluteFill style={{ background: "linear-gradient(176deg, rgba(255,232,200,0.13) 0%, transparent 34%, rgba(8,6,4,0.34) 100%)" }} />
          <AbsoluteFill style={{ background: "#0A0908", opacity: 0.72 * (1 - up) }} />
        </div>
        {/* It stands on the dark floor, which gives a little of it back. */}
        <div style={{ position: "absolute", left: 0, right: 0, top: h + 3, height: h, overflow: "hidden", opacity: 0.2 * up, transform: "scaleY(-1)", maskImage: "linear-gradient(to top, #000 0%, transparent 24%)", WebkitMaskImage: "linear-gradient(to top, #000 0%, transparent 24%)" }}>{print}</div>
      </div>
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
  const { dur, pre, framing, tone } = useShot();
  const side = of.focus.x >= 0.5 ? "left" : "right";
  return (
    <AbsoluteFill style={{ background: "#14100A", overflow: "hidden" }}>
      <Picture src={of.src} aspect={of.aspect ?? 16 / 9} focus={of.focus} move={framing ?? plainMove(of.focus, (dur + pre) / 30)} filter="contrast(1.06) saturate(0.42) brightness(0.52)" />
      <Graded tone={tone ?? "ember"} strength={1.25} />
      <AbsoluteFill style={{ background: `linear-gradient(${side === "left" ? 90 : 270}deg, rgba(12,9,5,0.82) 0%, rgba(12,9,5,0.56) 42%, rgba(12,9,5,0.05) 78%)` }} />
      {children(side)}
      <PictureCredit text={of.credit} />
    </AbsoluteFill>
  );
};

/** On a full-frame photo the note goes on a dark plate, so it stays readable over anything. */
const PhotoNote: React.FC<{ note: string; seed: number }> = ({ note, seed }) => {
  const { noteAt } = useShot();
  const w = Math.min(560, note.length * 25 + 90);
  return (
    <Sheet x={1920 - w - 96} y={84} w={w} h={note.length * 25 > 480 ? 150 : 104} stock="card" seed={`n${seed}`} at={noteAt - 4}>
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
