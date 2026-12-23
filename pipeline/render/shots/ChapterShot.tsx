import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Ink, inkOpts, seedOf } from "../hand";
import { Cam, Sheet, ease, settle, useShot } from "../stage";
import { C, serif } from "../theme";
import type { ShotData } from "../types";

/** The place the next chapter goes to, out of focus and dimmed, with the chapter's title over it. */
const OverPicture: React.FC<{ title: string; src: string; focus: { x: number; y: number } }> = ({ title, src, focus }) => {
  const { f, id, dur } = useShot();
  const at = `${focus.x * 100}% ${focus.y * 100}%`;
  const size = title.length > 34 ? 108 : title.length > 22 ? 132 : 160;
  const p = settle(f, 3, 18);
  return (
    <AbsoluteFill style={{ background: "#14100A", overflow: "hidden" }}>
      <Img src={staticFile(src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", objectPosition: at, transformOrigin: at, filter: "blur(9px) brightness(0.42) saturate(0.85)", transform: `scale(${1.12 + 0.05 * (f / Math.max(1, dur))})` }} />
      <div style={{ position: "absolute", left: 150, right: 150, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.015em", color: "#FFF9EC", opacity: ease(f, 3, 11), transform: `translateY(${(1 - p) * 26}px)`, textShadow: "0 4px 30px rgba(0,0,0,0.6)" }}>{title}</div>
        <svg width={900} height={60} style={{ overflow: "visible", marginTop: 34 }}>
          <Ink make={(g) => g.curve([[4, 26], [240, 12], [520, 30], [800, 14]], inkOpts(seedOf(id), { stroke: "#F0501A", strokeWidth: 11, roughness: 1.6 }))} progress={ease(f, 12, 26)} />
        </svg>
      </div>
    </AbsoluteFill>
  );
};

export const ChapterShot: React.FC<{ data: Extract<ShotData, { type: "chapter" }> }> = ({ data }) =>
  data.backdrop ? <OverPicture title={data.title} src={data.backdrop.src} focus={data.backdrop.focus} /> : <Folder data={data} />;

/** A breath between chapters: a kraft folder dropped on the desk, its title already on the tab. */
const Folder: React.FC<{ data: Extract<ShotData, { type: "chapter" }> }> = ({ data }) => {
  const { f, id, pre } = useShot();
  const t0 = -pre;
  const L = data.title.length;
  const size = L > 34 ? 104 : L > 22 ? 128 : 156;
  const p = settle(f, t0 + 5, t0 + 18);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }]} push={2.2}>
      <Sheet x={230} y={190} w={1460} h={720} stock="kraft" seed={id} tilt={-1.1} under={2}>
        <div style={{ position: "absolute", left: 70, top: -58, width: 340, height: 62, background: "#D9BE94", borderRadius: "12px 12px 0 0", boxShadow: "0 -3px 8px rgba(58,42,20,0.12)" }} />
        <div style={{ position: "absolute", left: 90, right: 90, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.015em", color: "#2A2118", opacity: ease(f, t0 + 5, t0 + 11), transform: `translateY(${(1 - p) * 34}px)` }}>{data.title}</div>
          <svg width={900} height={60} style={{ overflow: "visible", marginTop: 34 }}>
            <Ink make={(g) => g.curve([[4, 26], [240, 12], [520, 30], [800, 14]], inkOpts(seedOf(id), { stroke: C.signal, strokeWidth: 11, roughness: 1.6 }))} progress={ease(f, t0 + 14, t0 + 28)} />
          </svg>
        </div>
      </Sheet>
    </Cam>
  );
};
