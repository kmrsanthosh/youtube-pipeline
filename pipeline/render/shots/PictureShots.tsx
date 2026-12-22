// Real pictures: archival photographs and footage.
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile } from "remotion";
import { MarginNote, rand, seedOf } from "../hand";
import { Cam, Sheet, ease, useShot } from "../stage";
import { C, mono, sans } from "../theme";
import type { ShotData } from "../types";

const GRADE = "sepia(0.14) contrast(1.06) saturate(0.88) brightness(1.01)";

/** What the picture shows, on a typed label, with its credit underneath. */
const Label: React.FC<{ caption: string | null | undefined; credit: string }> = ({ caption, credit }) => {
  const { f, id } = useShot();
  const o = ease(f, 6, 18);
  return (
    <div style={{ position: "absolute", left: 84, bottom: 62, maxWidth: 1240, opacity: o, transform: `translateX(${(1 - o) * -40}px) rotate(${-0.5 - rand(`${id}lb`) * 0.7}deg)` }}>
      {caption ? <div style={{ display: "inline-block", background: "#FDFAF4", boxShadow: "0 8px 22px rgba(20,14,6,0.4)", padding: "9px 22px 11px", fontFamily: sans, fontWeight: 600, fontSize: 38, lineHeight: 1.2, color: C.ink }}>{caption}</div> : null}
      <div style={{ marginTop: 10, fontFamily: mono, fontSize: 21, lineHeight: 1.25, color: "rgba(253,250,244,0.92)", textShadow: "0 1px 5px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.7)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{credit}</div>
    </div>
  );
};

const Shade: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(20,12,4,0.58) 0%, rgba(20,12,4,0.12) 24%, transparent 40%), radial-gradient(ellipse 80% 85% at 50% 48%, transparent 55%, rgba(20,12,4,0.42) 100%)" }} />;

/**
 * An archival photograph. Wide pictures fill the frame, with a slow move toward what matters in them;
 * others lie on the desk as prints, so nothing is cropped away.
 */
export const PhotoShot: React.FC<{ data: Extract<ShotData, { type: "photo" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, dur, pre } = useShot();
  const aspect = data.aspect ?? 16 / 9;
  const focus = data.focus ?? { x: 0.5, y: 0.45 };
  const t = interpolate(f, [-pre, dur], [0, 1], { extrapolateRight: "clamp" });
  const out = rand(`${id}dir`) > 0.72; // now and then pull back instead
  const u = out ? 1 - t : t;
  if ((data.treatment ?? "full") === "full" && aspect >= 1.25) {
    const z = 1.04 + 0.19 * u;
    return (
      <AbsoluteFill style={{ background: "#1B150D", overflow: "hidden" }}>
        <Img
          src={staticFile(data.src)}
          style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", objectPosition: `${focus.x * 100}% ${focus.y * 100}%`, filter: GRADE, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`, transform: `translate(${(0.5 - focus.x) * 150 * u}px, ${(0.5 - focus.y) * 90 * u}px) scale(${z})` }}
        />
        <Shade />
        <Label caption={data.caption} credit={data.credit} />
        {note ? <PhotoNote note={note} seed={seedOf(id)} /> : null}
      </AbsoluteFill>
    );
  }
  // A print: sized to its own shape.
  const h = Math.min(800, 1300 / aspect);
  const w = h * aspect;
  const x = 960 - (w + 56) / 2 + (note ? -120 : 0);
  const z = 1.02 + 0.13 * u;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, { at: 6, x: 960 + (focus.x - 0.5) * 120, y: 540 + (focus.y - 0.5) * 80, z: 1.08, over: Math.max(90, dur) }]}>
      <Sheet x={x} y={530 - (h + 120) / 2} w={w + 56} h={h + 120} stock="card" seed={id} under={1} fix="tape" tilt={(rand(`${id}pr`) - 0.5) * 4}>
        <div style={{ position: "absolute", left: 28, top: 28, width: w, height: h, overflow: "hidden", background: C.desk }}>
          <Img src={staticFile(data.src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`, transform: `scale(${z})` }} />
          <div style={{ position: "absolute", inset: 0, boxShadow: "inset 0 0 40px rgba(40,26,8,0.35)" }} />
        </div>
        <div style={{ position: "absolute", left: 30, right: 30, top: h + 38, display: "flex", flexDirection: "column", gap: 2 }}>
          {data.caption ? <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 32, lineHeight: 1.15, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.caption}</div> : null}
          <div style={{ fontFamily: mono, fontSize: 19, color: C.graphite, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.credit}</div>
        </div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seedOf(id)} x={Math.min(1690, x + w + 250)} y={250} tx={x + w + 70} ty={400} w={360} /> : null}
    </Cam>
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

/** Moving pictures, cut to length and graded with everything else. */
export const FootageShot: React.FC<{ data: Extract<ShotData, { type: "footage" }> }> = ({ data }) => {
  const { f, dur } = useShot();
  return (
    <AbsoluteFill style={{ background: "#1B150D", overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(data.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE, transform: `scale(${1.03 + 0.05 * Math.max(0, f / Math.max(1, dur))})` }} />
      <Shade />
      <Label caption={data.caption} credit={data.credit} />
    </AbsoluteFill>
  );
};
