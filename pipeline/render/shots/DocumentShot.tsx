import React, { useLayoutEffect, useRef, useState } from "react";
import { interpolate } from "remotion";
import { Ink, MarginNote, inkOpts, rand, seedOf } from "../hand";
import { Cam, Sheet, easeInOut, useShot } from "../stage";
import { C, mono, serif } from "../theme";
import { SWEEP } from "../timing";
import type { ShotData } from "../types";

const X = 340;
const Y = 70;
const W = 1240;
const H = 1330;

/**
 * The saved source as a page on the desk. The camera starts on its title, so viewers see what they
 * are looking at, then moves in on the passage as the highlighter crosses it.
 */
export const DocumentShot: React.FC<{ data: Extract<ShotData, { type: "document" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cue, dur } = useShot();
  const mark = useRef<HTMLSpanElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ x: W / 2, y: 520, right: W - 200, h: 60 });
  // Where the passage landed after wrapping. offsetTop and friends ignore transforms, so the camera
  // can't disturb the measurement.
  useLayoutEffect(() => {
    const m = mark.current;
    if (!m) return;
    const b = { x: m.offsetLeft + m.offsetWidth / 2, y: m.offsetTop + m.offsetHeight / 2, right: m.offsetLeft + m.offsetWidth, h: m.offsetHeight };
    if (Math.abs(b.y - box.y) > 1 || Math.abs(b.h - box.h) > 1 || Math.abs(b.right - box.right) > 1) setBox(b);
  });
  const start = Math.min(cue(0), Math.max(12, dur * 0.4));
  const sweep = easeInOut(f, start, start + Math.min(SWEEP + box.h / 8, dur * 0.4));
  const tilt = (rand(`${id}tilt`) - 0.5) * 2.2;
  const py = Y + box.y;
  // Move in before the pen starts, so the eye is already there.
  const move = Math.max(6, start - 24);
  return (
    <Cam
      keys={[
        { at: 0, x: 960, y: Math.min(520, py - 40), z: 1.0 },
        { at: move, x: note ? 1010 : 960, y: py + 24, z: 1.3, over: 32 },
      ]}
      push={0.8}
    >
      <Sheet x={X} y={Y} w={W} h={H} seed={id} tilt={tilt} under={3} fix={rand(`${id}f`) > 0.5 ? "clip" : null}>
        <div ref={page} style={{ position: "absolute", inset: 0, padding: "74px 96px", overflow: "hidden" }}>
          <div style={{ fontFamily: mono, fontWeight: 500, fontSize: 25, color: C.graphite, letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 14 }}>{data.publisher}</div>
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: data.title.length > 70 ? 42 : 50, color: C.ink, borderBottom: `3px solid ${C.ink}`, paddingBottom: 22, marginBottom: 32, lineHeight: 1.12 }}>{data.title}</div>
          <div className="prose" style={{ fontFamily: serif, fontSize: 33, lineHeight: 1.62, color: "#6A655C" }}>
            <span>{data.before} </span>
            <span
              ref={mark}
              style={{
                // One stroke that runs line after line, the way a highlighter does.
                backgroundImage: "linear-gradient(177deg, transparent 8%, rgba(255,176,92,0.95) 13%, rgba(255,160,70,0.88) 84%, transparent 92%)",
                backgroundRepeat: "no-repeat",
                backgroundSize: `${sweep * 100}% 100%`,
                padding: "3px 4px",
                fontWeight: 600,
                color: sweep > 0.02 ? C.ink : "#4A463F",
              }}
            >
              {data.quote}
            </span>
            <span>{/^[.,;:!?)\]]/.test(data.after) ? "" : " "}{data.after}</span>
          </div>
        </div>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {/* A pencil bracket in the margin beside the passage. */}
          <Ink make={(g) => g.curve([[78, box.y - box.h / 2 - 2], [58, box.y - box.h / 2 + 10], [58, box.y + box.h / 2 - 10], [78, box.y + box.h / 2 + 2]], inkOpts(seedOf(id), { stroke: C.signal, strokeWidth: 5 }))} progress={interpolate(sweep, [0.85, 1], [0, 1], { extrapolateLeft: "clamp" })} />
        </svg>
      </Sheet>
      {note ? <MarginNote text={note} seed={seedOf(id) + 4} x={1588} y={py - 150 - box.h / 2} tx={Math.min(X + W - 60, X + box.right + 8)} ty={py - box.h / 2 + 8} w={215} /> : null}
    </Cam>
  );
};
