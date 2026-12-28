import React from "react";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, settle, useShot, type CamKey } from "../stage";
import { Cut, held } from "../cut";
import { NIGHT, PAPERS, PRINT } from "../palette";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { dateKey, displayDate } from "./dates";
import { lines } from "./layout";

/**
 * Places dates along the line so that the distance between them is the time between them, with
 * enough room kept for every label. Labels alternate sides, so only every other one can collide.
 */
export function timelineX(dates: string[], x0: number, total: number, room: number): number[] {
  const n = dates.length;
  const keys = dates.map(dateKey);
  const gaps = keys.slice(1).map((k, i) => (k !== null && keys[i] !== null ? Math.max(0, k - keys[i]!) : NaN));
  const sum = gaps.reduce((a, b) => a + b, 0);
  const even = gaps.map(() => total / Math.max(1, n - 1));
  const free = total - room * (n - 1);
  const real = Number.isFinite(sum) && sum > 0 && free > 0 ? gaps.map((g) => room + (free * g) / sum) : even;
  return real.reduce((xs, g) => [...xs, xs.at(-1)! + g], [x0]);
}

/** The date and label at the largest size at which both stay on the paper, on their side of the line. */
export function timelineText(date: string, label: string, width: number, room: number): { date: number; label: number } {
  // Dates stay on one line: "February" on one and "27, 2024" on the next is two dates to a quick reader.
  const d = Math.min(66, width / Math.max(1, date.length * 0.5));
  for (let s = 38; s >= 26; s--) if (d * 1.05 + 8 + lines(label, s, width) * s * 1.2 <= room) return { date: d, label: s };
  return { date: d, label: 26 };
}

/** How far the camera may lean towards a date before the paper's far edge, and the words on it, leave the frame. */
const LEAN = 46;

/** A line of light longer than the frame; the camera walks along it as each date is mentioned. */
export const TimelineShot: React.FC<{ data: Extract<ShotData, { type: "timeline" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.items.length;
  const step = n <= 3 ? 540 : 470;
  const total = (n - 1) * step;
  const x0 = n <= 3 ? 960 - total / 2 : 420;
  const xs = timelineX(data.items.map((it) => it.date), x0, total, 270);
  const w = total + 700;
  const left = x0 - 350;
  const walk = n > 3;
  // A heading on the paper needs a strip of its own above the first dates.
  const titled = !walk && Boolean(heading);
  const [top, tall] = titled ? [84, 900] : [150, 790];
  const y = titled ? 592 : 560;
  const ceiling = titled ? top + 122 : top + 26;
  const lo = 860;
  const hi = Math.max(lo, left + w - 860);
  const keys: CamKey[] = walk
    ? [{ at: -20, x: Math.max(lo, Math.min(hi, xs[0]! + 200)), y: 540, z: 1.04 }, ...xs.slice(1).map((x, i) => ({ at: cue(i + 1) - 16, x: Math.max(lo, Math.min(hi, x - 60)), y: 540, z: 1.04, over: 34 }))]
    : [{ at: 0, x: 960, y: 540, z: 1 }, { at: cue(data.current), x: 960 + Math.max(-LEAN, Math.min(LEAN, (xs[data.current]! - 960) * 0.22)), y: titled ? 536 : 545, z: 1.04, over: 50 }];
  // The pen line reaches each date as it comes up.
  const reach = xs.reduce((r, x, i) => Math.max(r, (i === 0 ? left + 40 : xs[i - 1]!) + (x + 120 - (i === 0 ? left + 40 : xs[i - 1]!)) * ease(f, cue(i) - 14, cue(i) + 4)), left + 40);
  const k = data.current;
  const above = (i: number) => i % 2 === 0;
  return (
    <>
      <Cam keys={keys}>
        <Sheet x={left} y={top} w={w} h={tall} stock="plain" seed={id}>
          {!walk ? <Heading text={heading} y={34} size={56} /> : null}
        </Sheet>
        {/* The strip of time itself, longer than the frame, and the thread that runs along it. */}
        <Cut x={Math.min(left, 0) - 260} y={y - 33} w={Math.max(left + w, 1920) - Math.min(left, 0) + 520} h={70} seed={`${id}strip`} color={PAPERS.kraft} level={1} tilt={-0.12} edges={{ l: "torn", r: "torn" }} crease={0.6} />
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <defs>
            <clipPath id={`tl-${id}`}>
              <rect x={left} y={0} width={Math.max(0, reach - left)} height={1080} />
            </clipPath>
          </defs>
          <g clipPath={`url(#tl-${id})`}>
            <Ink make={(g) => g.line(left + 50, y, left + w - 50, y + 3, inkOpts(seed, { stroke: PRINT.red, strokeWidth: 6, roughness: 0.9 }))} />
          </g>
          {xs.map((x, i) => {
            const on = i === k;
            const at = cue(i) - 3;
            const t = settle(held(f), at, at + 9);
            if (held(f) < at) return null;
            const r = on ? 23 : 17;
            return (
              <g key={i} transform={`translate(${(1 - t) * 14} ${(1 - t) * -46})`}>
                <ellipse cx={x + 7} cy={y + 11} rx={r} ry={r * 0.75} fill="rgba(48,30,14,0.30)" />
                <circle cx={x} cy={y} r={r} fill={on ? PAPERS.brick : PAPERS.teal} />
                <circle cx={x - r * 0.32} cy={y - r * 0.36} r={r * 0.32} fill="rgba(255,250,236,0.55)" />
              </g>
            );
          })}
        </svg>
        {data.items.map((it, i) => {
          const on = i === k;
          const o = settle(held(f), cue(i), cue(i) + 11);
          const shown = displayDate(it.date);
          // On a crowded strip the text keeps to its own stretch, but may lean over its neighbours, whose labels are on the other side.
          const wide = Math.min(step * 0.94, 2 * Math.min(xs[i]! - left - 40, left + w - 40 - xs[i]!));
          const size = timelineText(shown, it.label, wide, above(i) ? y - 68 - ceiling : top + tall - y - 68 - 26);
          return (
            <div key={i} style={{ position: "absolute", left: xs[i]! - wide / 2, width: wide, textAlign: "center", opacity: held(f) < cue(i) ? 0 : 1, transform: `translateY(${(1 - o) * (above(i) ? -30 : 30)}px)`, ...(above(i) ? { bottom: 1080 - y + 62 } : { top: y + 62 }) }}>
              <DateTag text={shown} size={size.date * 0.82} on={on} seed={`${id}d${i}`} />
              <div style={{ fontFamily: sans, fontWeight: 500, fontSize: size.label, lineHeight: 1.2, color: C.ink, marginTop: 14 }}>{it.label}</div>
            </div>
          );
        })}
        {/* Straight across the line from the date it is about: the neighbours' labels are to either side. */}
        {note ? <MarginNote text={note} seed={seed + 9} x={xs[k]!} y={above(k) ? y + 230 : y - 230} tx={xs[k]! + 4} ty={above(k) ? y + 36 : y - 36} w={360} /> : null}
      </Cam>
      {/* The strip runs on out of the frame, but its words fade there, so a date half out of the frame is never read as half a date. */}
      {walk ? [{ top: 0, height: 512 }, { top: 610, height: 470 }].map((at) => <div key={at.top} style={{ position: "absolute", left: 0, right: 0, ...at, background: "linear-gradient(90deg, #EFE6D4 0%, rgba(239,230,212,0.9) 5%, transparent 15%, transparent 85%, rgba(239,230,212,0.9) 95%, #EFE6D4 100%)" }} />) : null}
      {walk && heading ? <div style={{ position: "absolute", left: 96, top: 62, fontFamily: serif, fontWeight: 600, fontSize: 48, color: C.ink }}>{heading}</div> : null}
    </>
  );
};

/** The date, on a tag cut for it. */
const DateTag: React.FC<{ text: string; size: number; on: boolean; seed: string }> = ({ text, size, on, seed }) => {
  const w = text.length * size * 0.5 + size * 0.9;
  const h = size * 1.42;
  return (
    <div style={{ display: "inline-block", position: "relative", width: w, height: h }}>
      <Cut w={w} h={h} seed={seed} color={on ? PAPERS.brick : PAPERS.cream} level={2} tilt={(seedOf(seed) % 2 ? 1 : -1) * 0.9} crease={0.5}>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingTop: size * 0.08, boxSizing: "border-box", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, whiteSpace: "nowrap", color: on ? NIGHT.type : PRINT.ink }}>{text}</div>
      </Cut>
    </div>
  );
};
