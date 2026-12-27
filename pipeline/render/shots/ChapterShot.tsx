import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Graded, Room } from "../room";
import { ease, useShot } from "../stage";
import { C, serif } from "../theme";
import type { ShotData } from "../types";

/**
 * A breath between chapters. The light goes down on what was, and comes up in the next chapter's own
 * colour behind its title: over the place it goes to, out of focus, when there is a picture of it.
 */
export const ChapterShot: React.FC<{ data: Extract<ShotData, { type: "chapter" }> }> = ({ data }) => {
  const { f, id, dur, tone = "ember" } = useShot();
  const L = data.title.length;
  const size = L > 34 ? 118 : L > 22 ? 142 : 172;
  const p = ease(f, 4, 34);
  const line = ease(f, 14, 48);
  const b = data.backdrop;
  const at = b ? `${b.focus.x * 100}% ${b.focus.y * 100}%` : "";
  return (
    <AbsoluteFill style={{ background: "#0A0908", overflow: "hidden" }}>
      {b ? <Img src={staticFile(b.src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", objectPosition: at, transformOrigin: at, filter: "blur(16px) brightness(0.36) contrast(1.25) saturate(0.45)", transform: `scale(${1.16 + 0.05 * (f / Math.max(1, dur))})`, opacity: ease(f, 0, 40) }} /> : <Room tone={tone} seed={id} />}
      {b ? (
        <>
          <Graded tone={tone} strength={1.8} />
          <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 62% at 50% 50%, rgba(8,6,4,0.30) 0%, rgba(8,6,4,0.72) 100%)" }} />
        </>
      ) : null}
      <div style={{ position: "absolute", left: 150, right: 150, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center", transform: `scale(${1 + 0.02 * (f / Math.max(1, dur))})` }}>
        <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1.06, letterSpacing: "-0.02em", color: "#FFF8EA", opacity: p, filter: p < 1 ? `blur(${(1 - p) * 9}px)` : undefined, textShadow: "0 0 90px rgba(255,190,130,0.35), 0 4px 30px rgba(0,0,0,0.6)" }}>{data.title}</div>
        <div style={{ marginTop: 46, width: 460 * line, height: 4, background: `linear-gradient(90deg, transparent, ${C.signal} 22%, ${C.signal} 78%, transparent)`, boxShadow: "0 0 26px rgba(255,120,50,0.7)" }} />
      </div>
    </AbsoluteFill>
  );
};
