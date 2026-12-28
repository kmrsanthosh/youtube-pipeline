// Real pictures: archival photographs and footage.
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useVideoConfig } from "remotion";
import { seedOf } from "../hand";
import { Sheet, ease, settle, useShot } from "../stage";
import { C, sans } from "../theme";
import { framed } from "../framing";
import { Graded, ON_PAPER, Room, TONES } from "../room";
import { Cut, Tape, held } from "../cut";
import { PRINT } from "../palette";
import type { Backdrop, Framing, ShotData } from "../types";

/** What is done to the photograph itself; the light of the room is laid over it by Graded (room.tsx). It still shows what it showed. */
export const GRADE = "contrast(1.055) saturate(1.02)";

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
      fontFamily: sans, fontSize: tall ? 16 : 20, fontWeight: 400, lineHeight: 1.2,
      textAlign: "right", overflowWrap: "anywhere", color: "#FDFAF4", opacity: 0.78,
      textShadow: "0 1px 3px rgba(0,0,0,0.8)",
    }}>
      {caption ? <div>{caption}</div> : null}
      {text}
    </div>
  );
};

const Shade: React.FC = () => {
  const { tone, intent } = useShot();
  return (
    <>
      <Graded tone={tone ?? "ember"} strength={intent === "prove" ? 0.3 : 0.72} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(28,18,10,0.55) 0%, rgba(28,18,10,0.10) 22%, transparent 36%)" }} />
    </>
  );
};

/**
 * An archival photograph. Wide pictures fill the frame, with a slow move toward what matters in them;
 * others hang in the room as prints, so nothing is cropped away.
 */
export const PhotoShot: React.FC<{ data: Extract<ShotData, { type: "photo" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, dur, pre, framing, tone, drift, curve } = useShot();
  const aspect = data.aspect ?? 16 / 9;
  const focus = data.focus ?? { x: 0.5, y: 0.45 };
  const t = interpolate(f, [-pre, dur], [0, 1], { extrapolateRight: "clamp" });
  if ((data.treatment ?? "full") === "full" && aspect >= 1.25) {
    return (
      <AbsoluteFill style={{ background: "#1C1511", overflow: "hidden" }}>
        <Picture src={data.src} aspect={aspect} focus={focus} move={framing ?? plainMove(focus, (dur + pre) / 30)} filter={curve ? `url(#grade-${id}) saturate(1.02)` : GRADE} />
        <Shade />
        <PictureCredit caption={data.caption} text={data.credit} />
        {note ? <PhotoNote note={note} seed={seedOf(id)} /> : null}
      </AbsoluteFill>
    );
  }
  // A tall or small picture is shown whole: a print taped to the chapter's dark paper, with a torn sheet under it.
  const h = Math.min(800, 1400 / aspect);
  const w = h * aspect;
  // Its push runs at the same speed as every other picture's, however long it stays.
  const u = t * Math.min(1, (dur + pre) / 30 / 6);
  const way = drift ?? 1;
  const down = settle(held(f), -pre, -pre + 12);
  const b = 26; // the white border of the print
  const tilt = way * (1.1 + (seedOf(id) % 7) * 0.12);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Room tone={tone ?? "ember"} seed={id} dx={way * 90 * (0.5 - t)} />
      <AbsoluteFill style={{ transform: `translateX(${(way * 46 * (0.5 - t)).toFixed(2)}px) scale(${(0.985 + 0.055 * u).toFixed(4)})` }}>
        <Cut x={960 - w / 2 - 92} y={500 - h / 2 - 34} w={w + 150} h={h + 104} seed={`${id}under`} color={TONES[tone ?? "ember"].second} level={1} tilt={-tilt * 2.1} edges="torn" crease={0.6} />
        <div style={{ position: "absolute", left: 960 - w / 2 - b, top: 505 - h / 2 - b, width: w + b * 2, height: h + b * 2, transform: `translateY(${((1 - down) * -40).toFixed(1)}px) rotate(${(tilt + (1 - down) * 4).toFixed(2)}deg) scale(${(1 + (1 - down) * 0.06).toFixed(4)})` }}>
          <Cut w={w + b * 2} h={h + b * 2} seed={id} color="#FFFDF6" level={3} crease={0}>
            <div style={{ position: "absolute", inset: b, overflow: "hidden" }}>
              <Img src={staticFile(data.src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE }} />
            </div>
            <Tape x={-58} y={2} w={170} tilt={-39} seed={`${id}ta`} />
            <Tape x={w + b * 2 - 112} y={0} w={170} tilt={37} seed={`${id}tb`} />
          </Cut>
        </div>
      </AbsoluteFill>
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
 * A photograph with a torn sheet of cream paper laid over one side of it, for type. The sheet covers the side the
 * subject is not on, `w` wide at 1920; the picture is moved over so that what matters stays clear of it.
 */
export const Behind: React.FC<{ of: Backdrop; w?: number; children: (side: "left" | "right") => React.ReactNode }> = ({ of, w = 900, children }) => {
  const { f, id, dur, pre, framing, tone, drift, enter } = useShot();
  const side = of.focus.x >= 0.5 ? "left" : "right";
  const sign = side === "left" ? -1 : 1;
  // Pulled in from its side, unless the shot itself is just arriving over the same picture.
  const p = settle(held(f), -pre, -pre + (enter.frames > 6 ? enter.frames + 8 : 13));
  const off = (1 - p) * sign * (w + 80);
  const t = interpolate(f, [-pre, dur], [-0.5, 0.5], { extrapolateRight: "clamp" }) * (drift ?? 1) * -14;
  const edges = side === "left" ? ({ r: "torn", t: "none", b: "none", l: "none" } as const) : ({ l: "torn", t: "none", b: "none", r: "none" } as const);
  return (
    <AbsoluteFill style={{ background: PRINT.ink, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translateX(${-sign * 190}px) scale(1.22)` }}>
        <Picture src={of.src} aspect={of.aspect ?? 16 / 9} focus={of.focus} move={framing ?? plainMove(of.focus, (dur + pre) / 30)} filter={GRADE} />
      </AbsoluteFill>
      <Graded tone={tone ?? "ember"} strength={0.8} />
      <div style={{ ...ON_PAPER, position: "absolute", top: 0, [side]: 0, width: w, height: 1080, transform: `translateX(${(off + t).toFixed(1)}px)` }}>
        <Cut x={side === "left" ? -200 : -44} y={-90} w={w + 244} h={1260} seed={`${id}b2`} color={TONES[tone ?? "ember"].second} level={3} tilt={sign * -1.7} edges={edges} crease={0.6} />
        <Cut x={side === "left" ? -200 : 0} y={-90} w={w + 200} h={1260} seed={`${id}b1`} color={PRINT.paper} level={2} tilt={sign * 0.8} edges={edges} crease={0.55} />
        {children(side)}
      </div>
      {side === "right" ? null : <PictureCredit text={of.credit} />}
      {side === "right" && of.credit ? <div style={{ position: "absolute", left: 24, top: 20, maxWidth: 560, fontFamily: sans, fontSize: 20, lineHeight: 1.2, color: "#FDFAF4", opacity: 0.82, textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>{of.credit}</div> : null}
    </AbsoluteFill>
  );
};

/** On a full-frame photo the note goes on a white card, so it stays readable over anything. */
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
  const { id, curve } = useShot();
  return (
    <AbsoluteFill style={{ background: "#1C1511", overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(data.src)} muted playbackRate={data.rate ?? 1} style={{ width: "100%", height: "100%", objectFit: "cover", filter: curve ? `url(#grade-${id}) saturate(1.02)` : GRADE }} />
      <Shade />
      <PictureCredit caption={data.caption} text={data.credit} />
    </AbsoluteFill>
  );
};
