import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Img, interpolate, staticFile, useDelayRender } from "remotion";
import { Ink, MarginNote, inkOpts, rand, seedOf } from "../hand";
import { Cam, Sheet, easeInOut, useShot } from "../stage";
import { C, fontsLoaded, mono, serif } from "../theme";
import { SWEEP } from "../timing";
import type { ShotData } from "../types";

const X = 340;
const Y = 70;
const W = 1240;
const H = 1330;

/**
 * The saved source as a page on the table, under the lamp. The camera starts on its title, so viewers see what they
 * are looking at, then moves in on the passage as the highlighter crosses it.
 */
const PAGE = 1500;

/** The page itself, photographed: the camera finds the passage and the highlighter goes over its own lines. */
const ScannedPage: React.FC<{ scan: NonNullable<Extract<ShotData, { type: "document" }>["scan"]>; note: string | null }> = ({ scan, note }) => {
  const { f, id, cue, dur } = useShot();
  const s = PAGE / scan.width;
  const x0 = 960 - PAGE / 2;
  const y0 = -((scan.height * s) / 2 - 540);
  const L = scan.lines;
  const left = Math.min(...L.map((l) => l.x));
  const right = Math.max(...L.map((l) => l.x + l.w));
  const top = L[0]!.y;
  const bottom = L.at(-1)!.y + L.at(-1)!.h;
  const cx = x0 + ((left + right) / 2) * s;
  const cy = y0 + ((top + bottom) / 2) * s;
  const line = L.reduce((n, l) => n + l.h, 0) / L.length;
  // Close enough to read from a sofa, never so close that a line runs out of the frame.
  const z = Math.max(1.1, Math.min(2.6, 58 / (line * s), 1640 / ((right - left) * s), 760 / ((bottom - top) * s)));
  const start = Math.min(cue(0), Math.max(12, dur * 0.4));
  const total = L.reduce((n, l) => n + l.w, 0);
  const sweep = easeInOut(f, start, start + Math.min(SWEEP + L.length * 12, dur * 0.4)) * total;
  let before = 0;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1.04 }, { at: Math.max(6, start - 26), x: cx, y: cy, z, over: 34 }]} push={0.8} table={{ lean: Math.max(6, start - 26) }}>
      <Sheet real x={x0} y={y0} w={PAGE} h={scan.height * s} seed={id} tilt={(rand(`${id}tilt`) - 0.5) * 1.2} under={2}>
        <Img src={staticFile(scan.src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        {L.map((l, i) => {
          const w = Math.max(0, Math.min(l.w, sweep - before));
          before += l.w;
          return <div key={i} style={{ position: "absolute", left: l.x * s - 5, top: l.y * s - 2, width: w ? w * s + 10 : 0, height: l.h * s + 4, background: "linear-gradient(177deg, rgba(255,186,96,0.55) 0%, rgba(255,170,74,0.95) 14%, rgba(255,160,64,0.9) 86%, rgba(255,160,64,0.5) 100%)", mixBlendMode: "multiply", borderRadius: 3 }} />;
        })}
      </Sheet>
      {note ? <MarginNote text={note} seed={seedOf(id) + 4} x={cx + 420 / z} y={cy - 330 / z} tx={cx + 160 / z} ty={y0 + top * s - 10} w={420 / z} /> : null}
    </Cam>
  );
};

export const DocumentShot: React.FC<{ data: Extract<ShotData, { type: "document" }>; note: string | null }> = (p) => (p.data.scan ? <ScannedPage scan={p.data.scan} note={p.note} /> : <TypedPage {...p} />);

const TypedPage: React.FC<{ data: Extract<ShotData, { type: "document" }>; note: string | null }> = ({ data, note }) => {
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
  // The first frame a browser tab draws can be laid out before the fonts arrive, which wraps the
  // text differently and points the camera wrong. It waits for them and measures again: a film is
  // drawn in parts by several tabs, so a "first frame" can fall anywhere in it.
  const { delayRender, continueRender } = useDelayRender();
  const [hold] = useState(() => delayRender("fonts for the page"));
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    void fontsLoaded.then(() => setFonts(true));
  }, []);
  useLayoutEffect(() => {
    if (fonts) continueRender(hold);
  }, [fonts, hold, continueRender]);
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
        { at: move, x: note ? 1100 : 960, y: py + 24, z: 1.3, over: 32 },
      ]}
      push={0.8}
      table={{ lean: move }}
    >
      <Sheet real x={X} y={Y} w={W} h={H} seed={id} tilt={tilt} under={3} fix={rand(`${id}f`) > 0.5 ? "clip" : null}>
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
      {/* On the bare table beside the page, where only a light pen can be read. */}
      {note ? <div style={{ "--signal": "#FFC08F" } as React.CSSProperties}><MarginNote text={note} seed={seedOf(id) + 4} x={1712} y={py - 120 - box.h / 2} tx={Math.min(X + W + 8, X + box.right + 8)} ty={py - box.h / 2 + 8} w={215} /></div> : null}
    </Cam>
  );
};
