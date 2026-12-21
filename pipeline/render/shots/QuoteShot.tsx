import React from "react";
import { useCurrentFrame } from "remotion";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { MarginNote, seedOf } from "../hand";
import { ease } from "./common";

type Q = Extract<ShotData, { type: "quote" }>;

export const QuoteShot: React.FC<{ id: string; data: Q; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const words = data.text.split(/\s+/);
  const size = data.text.length > 140 ? 58 : data.text.length > 80 ? 70 : 84;
  return (
    <div style={{ position: "absolute", left: 220, right: 220, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div style={{ fontFamily: serif, fontSize: 220, lineHeight: 0.6, color: C.signal, height: 110 }}>“</div>
      <div style={{ fontFamily: serif, fontSize: size, lineHeight: 1.2, color: C.ink }}>
        {words.map((w, i) => (
          <span key={i} style={{ opacity: ease(f, 4 + i * 1.6, 10 + i * 1.6) }}>
            {w}{" "}
          </span>
        ))}
      </div>
      <div style={{ marginTop: 44, fontFamily: sans, fontSize: 36, color: C.graphite, opacity: ease(f, 20, 32) }}>— {data.attribution}</div>
      {note ? <MarginNote text={note} seed={seedOf(id)} x={1240} y={780} tx={1000} ty={640} delay={Math.min(60, 12 + words.length * 1.6)} /> : null}
    </div>
  );
};
