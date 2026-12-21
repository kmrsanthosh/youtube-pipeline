import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, mono } from "../theme";
import { MarginNote, rand, seedOf } from "../hand";
import type { ShotData } from "../types";

type P = Extract<ShotData, { type: "photo" }>;

/** An archival print lying on the desk, with a slow pan across it and the credit underneath. */
export const PhotoShot: React.FC<{ id: string; data: P; duration: number; note: string | null }> = ({ id, data, duration, note }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, Math.max(duration, 1)], [1.06, 1.16]);
  const x = interpolate(f, [0, Math.max(duration, 1)], [-18, 18]);
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "center", alignItems: "center" }}>
      <div style={{ background: C.sheet, padding: 22, paddingBottom: 70, boxShadow: "0 24px 50px rgba(60,45,25,0.25)", transform: `rotate(${(rand(`${id}pr`) - 0.5) * 3}deg)` }}>
        <div style={{ width: 1280, height: 720, overflow: "hidden", background: C.desk }}>
          <Img src={staticFile(data.src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${s}) translateX(${x}px)`, filter: "sepia(0.12) contrast(1.02)" }} />
        </div>
        <div style={{ fontFamily: mono, fontSize: 24, color: C.graphite, marginTop: 16, maxWidth: 1280, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.credit}</div>
      </div>
      {note ? <MarginNote text={note} seed={seedOf(id)} x={1700} y={150} tx={1500} ty={300} delay={30} /> : null}
    </div>
  );
};
