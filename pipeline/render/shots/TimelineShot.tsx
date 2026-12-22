import React from "react";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, useShot, type CamKey } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { displayDate } from "./dates";

/** A strip of paper longer than the desk; the camera walks along it as each date is mentioned. */
export const TimelineShot: React.FC<{ data: Extract<ShotData, { type: "timeline" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.items.length;
  const step = n <= 3 ? 540 : 470;
  const x0 = n <= 3 ? 960 - ((n - 1) * step) / 2 : 420;
  const xs = data.items.map((_, i) => x0 + i * step);
  const w = (n - 1) * step + 700;
  const left = x0 - 350;
  const y = 560;
  const walk = n > 3;
  const lo = 860;
  const hi = Math.max(lo, left + w - 860);
  const keys: CamKey[] = walk
    ? [{ at: -20, x: Math.max(lo, Math.min(hi, xs[0]! + 200)), y: 540, z: 1.04 }, ...xs.slice(1).map((x, i) => ({ at: cue(i + 1) - 16, x: Math.max(lo, Math.min(hi, x - 60)), y: 540, z: 1.04, over: 34 }))]
    : [{ at: 0, x: 960, y: 540, z: 1 }, { at: cue(data.current), x: 960 + (xs[data.current]! - 960) * 0.22, y: 545, z: 1.08, over: 50 }];
  // The pen line reaches each date as it comes up.
  const reach = xs.reduce((r, x, i) => Math.max(r, (i === 0 ? left + 40 : xs[i - 1]!) + (x + 120 - (i === 0 ? left + 40 : xs[i - 1]!)) * ease(f, cue(i) - 14, cue(i) + 4)), left + 40);
  const k = data.current;
  const above = (i: number) => i % 2 === 0;
  return (
    <>
      <Cam keys={keys}>
        <Sheet x={left} y={150} w={w} h={790} stock="plain" seed={id} tilt={-0.35} under={1} fix="tape">
          {!walk ? <Heading text={heading} y={40} size={56} /> : null}
        </Sheet>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <defs>
            <clipPath id={`tl-${id}`}>
              <rect x={left} y={0} width={Math.max(0, reach - left)} height={1080} />
            </clipPath>
          </defs>
          <g clipPath={`url(#tl-${id})`}>
            <Ink make={(g) => g.line(left + 50, y, left + w - 50, y + 5, inkOpts(seed, { strokeWidth: 6, roughness: 1.3 }))} />
          </g>
          {xs.map((x, i) => {
            const on = i === k;
            const o = ease(f, cue(i) - 3, cue(i) + 9);
            if (o <= 0) return null;
            return (
              <g key={i}>
                <Ink make={(g) => g.line(x, y, x + 2, above(i) ? y - 56 : y + 56, inkOpts(seed + i, { stroke: on ? C.signal : C.ink, strokeWidth: 4 }))} progress={o} />
                <Ink make={(g) => g.circle(x, y, (on ? 44 : 30) * (0.6 + 0.4 * o), inkOpts(seed + 20 + i, { stroke: on ? C.signal : C.ink, fill: on ? C.signal : "#FDFAF4", fillStyle: "solid", strokeWidth: 4 }))} />
              </g>
            );
          })}
        </svg>
        {data.items.map((it, i) => {
          const on = i === k;
          const o = ease(f, cue(i) + 2, cue(i) + 14);
          return (
            <div key={i} style={{ position: "absolute", left: xs[i]! - step * 0.47, width: step * 0.94, textAlign: "center", opacity: o, transform: `translateY(${(1 - o) * (above(i) ? 18 : -18)}px)`, ...(above(i) ? { bottom: 1080 - y + 68 } : { top: y + 68 }) }}>
              <div style={{ fontFamily: serif, fontWeight: 600, fontSize: on ? 72 : 56, lineHeight: 1.05, color: on ? C.signal : C.ink }}>{displayDate(it.date)}</div>
              <div style={{ fontFamily: sans, fontWeight: 500, fontSize: it.label.length > 70 ? 28 : 33, lineHeight: 1.2, color: on ? C.ink : C.graphite, marginTop: 8 }}>{it.label}</div>
            </div>
          );
        })}
        {/* Straight across the line from the date it is about: the neighbours' labels are to either side. */}
        {note ? <MarginNote text={note} seed={seed + 9} x={xs[k]!} y={above(k) ? y + 230 : y - 230} tx={xs[k]! + 4} ty={above(k) ? y + 36 : y - 36} w={360} /> : null}
      </Cam>
      {walk && heading ? <div style={{ position: "absolute", left: 96, top: 62, padding: "10px 26px 12px", background: "rgba(253,250,244,0.94)", boxShadow: "0 8px 22px rgba(58,42,20,0.24)", fontFamily: serif, fontWeight: 600, fontSize: 48, color: C.ink, transform: "rotate(-0.6deg)" }}>{heading}</div> : null}
    </>
  );
};
