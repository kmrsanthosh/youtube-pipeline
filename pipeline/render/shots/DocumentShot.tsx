import React, { useLayoutEffect, useRef, useState } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { C, mono, serif } from "../theme";
import type { ShotData } from "../types";
import { MarginNote, rand, seedOf } from "../hand";
import { ease } from "./common";

type Doc = Extract<ShotData, { type: "document" }>;

/** The saved source lies on the desk; a highlighter sweeps across the quoted passage. */
export const DocumentShot: React.FC<{ id: string; data: Doc; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const enter = ease(f, 0, 18);
  const sweep = ease(f, 18, 48);
  const settle = (rand(`${id}tilt`) - 0.5) * 3.2;
  const tilt = interpolate(enter, [0, 1], [settle - 2.5, settle]);
  // Where the highlighted words ended up after wrapping, so the margin note can point at them.
  const root = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (!note || !root.current || !mark.current) return;
    const r = root.current.getBoundingClientRect();
    const rects = mark.current.getClientRects();
    const last = rects[rects.length - 1];
    if (!last || r.width === 0) return;
    const k = 1920 / r.width;
    const t = { x: (last.right - r.left) * k + 14, y: (last.top + last.height / 2 - r.top) * k };
    if (!target || Math.abs(t.x - target.x) > 2 || Math.abs(t.y - target.y) > 2) setTarget(t);
  });
  return (
    <div ref={root} style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080 }}>
    <div
      style={{
        position: "absolute",
        left: 300 + rand(`${id}dx`) * 60,
        top: 150 + (1 - enter) * 60,
        width: 1260,
        minHeight: 520,
        maxHeight: 740,
        overflow: "hidden",
        background: C.sheet,
        boxShadow: "0 24px 50px rgba(60,45,25,0.22), 0 2px 6px rgba(60,45,25,0.18)",
        transform: `rotate(${tilt}deg)`,
        padding: "56px 72px",
      }}
    >
      <div style={{ fontFamily: mono, fontSize: 28, color: C.graphite, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: 10 }}>{data.publisher}</div>
      <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 42, color: C.ink, borderBottom: `2px solid ${C.ink}`, paddingBottom: 18, marginBottom: 28, lineHeight: 1.15 }}>
        {data.title}
      </div>
      <div className="prose" style={{ fontFamily: serif, fontSize: 34, lineHeight: 1.55, color: C.graphite }}>
        {/* Full graphite, not faded: the context has to stay readable on a TV across a room. The
            quote stands out by its ink colour, weight and highlight. */}
        <span>{data.before} </span>
        <span style={{ position: "relative", color: C.ink }}>
          <span
            ref={mark}
            style={{
              backgroundImage: `linear-gradient(178deg, transparent 6%, ${C.peach} 10%, ${C.peach} 88%, transparent 94%)`,
              backgroundRepeat: "no-repeat",
              backgroundSize: `${sweep * 100}% 100%`,
              boxDecorationBreak: "clone",
              WebkitBoxDecorationBreak: "clone",
              padding: "2px 0",
              fontWeight: 600,
            }}
          >
            {data.quote}
          </span>
        </span>
        <span>{/^[.,;:!?)\]]/.test(data.after) ? "" : " "}{data.after}</span>
      </div>
    </div>
    {note && target ? (
      <MarginNote text={note} seed={seedOf(id) + 4} x={Math.max(620, Math.min(1400, target.x + 120))} y={Math.min(900, target.y + 230)} tx={target.x - 70} ty={target.y + 30} delay={50} />
    ) : null}
    </div>
  );
};
