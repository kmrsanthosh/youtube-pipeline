import React from "react";
import { useCurrentFrame } from "remotion";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { ease } from "./common";

type T = Extract<ShotData, { type: "timeline" }>;

// The accent circle encloses the current event's label: its near edge meets the end of the stem
// (48 px from the line, clear of the 30 px dot), and the label sits a little further out than the
// others so the circle's curve never crosses the date.
const CIRCLE_DY = 152;
const CIRCLE_H = 204;
const CIRCLE_W = 480;
const LABEL_GAP = 62;
const LABEL_GAP_ON = 84;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2024-09" reads as a code on screen; "Sep 2024" reads as a date. Anything else is shown as written. */
export function displayDate(d: string): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d.trim());
  if (!m) return d;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return d;
  return m[3] ? `${month} ${Number(m[3])}, ${m[1]}` : `${month} ${m[1]}`;
}

/** A pen line across the desk; events alternate above and below; the current one is circled in the accent. */
export const TimelineShot: React.FC<{ id: string; data: T; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const seed = seedOf(id);
  const n = data.items.length;
  const left = 280;
  const width = 1360;
  const y = 520;
  const step = n > 1 ? width / (n - 1) : 0;
  const xs = data.items.map((_, i) => (n > 1 ? left + i * step : left + width / 2));
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <Ink make={(g) => g.line(left - 70, y, left + width + 70, y + 4, inkOpts(seed, { strokeWidth: 4, roughness: 1.3 }))} progress={ease(f, 0, 22)} />
        {xs.map((x, i) => {
          const on = i === data.current;
          const o = ease(f, 8 + i * 6, 18 + i * 6);
          const above = i % 2 === 0;
          return (
            <g key={i}>
              <Ink make={(g) => g.line(x, y, x + 2, above ? y - 48 : y + 48, inkOpts(seed + i, { stroke: on ? C.signal : C.ink }))} progress={o} />
              <Ink make={(g) => g.circle(x, y, on ? 30 : 20, inkOpts(seed + 20 + i, { stroke: on ? C.signal : C.ink, fill: on ? C.signal : C.sheet, fillStyle: "solid" }))} progress={o} />
              {on ? <Ink make={(g) => g.ellipse(x, above ? y - CIRCLE_DY : y + CIRCLE_DY, CIRCLE_W, CIRCLE_H, inkOpts(seed + 50, { stroke: C.signal, strokeWidth: 3, roughness: 1.7 }))} progress={ease(f, 30, 46)} /> : null}
            </g>
          );
        })}
      </svg>
      {data.items.map((it, i) => {
        const on = i === data.current;
        const above = i % 2 === 0;
        const o = ease(f, 8 + i * 6, 18 + i * 6);
        return (
          <div key={i} style={{ position: "absolute", left: xs[i]! - 190, width: 380, textAlign: "center", opacity: o, ...(above ? { bottom: 1080 - y + (on ? LABEL_GAP_ON : LABEL_GAP) } : { top: y + (on ? LABEL_GAP_ON : LABEL_GAP) }) }}>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: on ? 52 : 42, color: on ? C.signal : C.ink }}>{displayDate(it.date)}</div>
            <div style={{ fontFamily: sans, fontSize: 30, lineHeight: 1.25, color: on ? C.ink : C.graphite, marginTop: 6 }}>{it.label}</div>
          </div>
        );
      })}
      {note ? (() => {
        const cx = xs[data.current]!;
        const above = data.current % 2 === 0;
        const side = cx < 960 ? 1 : -1;
        const cy = above ? y - CIRCLE_DY : y + CIRCLE_DY;
        return <MarginNote text={note} seed={seed + 9} x={cx + side * 420} y={above ? 220 : 880} tx={cx + side * (CIRCLE_W / 2)} ty={cy} delay={44} />;
      })() : null}
    </div>
  );
};
