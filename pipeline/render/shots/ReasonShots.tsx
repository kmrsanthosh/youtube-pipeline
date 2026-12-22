// Shots that explain: a share as a hundred squares, the video's own calculation worked out by hand,
// and a diagram of how the money moves.
import React from "react";
import { interpolate } from "remotion";
import { Arrow, Hand, Ink, MarginNote, hand, inkOpts, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, easeInOut, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { countUp, fit } from "./NumberShot";

/** A hundred squares, inked in to the share being described. */
export const ShareShot: React.FC<{ data: Extract<ShotData, { type: "share" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const share = Math.max(0, Math.min(1, data.value));
  const full = Math.round(share * 100);
  const at = Math.max(2, cue(0) - 22);
  const t = interpolate(f, [at, at + 40], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
  const filled = t * full;
  const S = 56;
  const G = 9;
  const top = heading ? 170 : 112;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, { at: at + 20, x: 1010, y: 540, z: 1.07, over: 60 }]}>
      <Sheet x={190} y={96} w={1540} h={860} stock="ledger" seed={id} under={2} fix="tape">
        <Heading text={heading} />
        <svg width={1540} height={860} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {Array.from({ length: 100 }, (_, i) => {
            const x = 110 + (i % 10) * (S + G);
            const y = top + (9 - Math.floor(i / 10)) * (S + G);
            const on = Math.max(0, Math.min(1, filled - i));
            return (
              <g key={i}>
                <rect x={x} y={y} width={S} height={S} fill="rgba(255,255,255,0.5)" stroke={C.graphite} strokeWidth={2} opacity={ease(f, -8 + (i % 10), 2 + (i % 10))} />
                {on > 0 ? <Ink opacity={on} make={(g) => g.rectangle(x + 2, y + 2, S - 4, S - 4, inkOpts(seed + i, { fill: C.signal, fillStyle: "solid", stroke: C.signal, roughness: 1.3, strokeWidth: 2 }))} /> : null}
              </g>
            );
          })}
        </svg>
        <div style={{ position: "absolute", left: 860, right: 80, top: top + 60 }}>
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(data.display, 270, 600), lineHeight: 1, color: C.signal, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{countUp(data.display, t)}</div>
          <div style={{ fontFamily: sans, fontWeight: 500, fontSize: 46, lineHeight: 1.2, color: C.ink, marginTop: 26 }}>{data.label}</div>
          {data.rest ? <div style={{ fontFamily: sans, fontSize: 34, lineHeight: 1.25, color: C.graphite, marginTop: 22, opacity: ease(f, at + 40, at + 54) }}>{data.rest}</div> : null}
        </div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seed + 3} x={1420} y={842} tx={990} ty={top + 640} w={520} /> : null}
    </Cam>
  );
};

/** The video's own calculation, worked through on paper: each input as it is named, then the answer. */
/** Rough width of a figure in ems: a percent sign is nearly twice as wide as a digit. */
const textEm = (s: string) => [...s].reduce((n, c) => n + (c === "%" ? 0.86 : /[.,]/.test(c) ? 0.25 : /[A-Z]/.test(c) ? 0.66 : 0.52), 0);

export const InsightShot: React.FC<{ data: Extract<ShotData, { type: "insight" }>; heading: string | null }> = ({ data, heading }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.inputs.length;
  const res = cue(n);
  const rowH = Math.min(118, 330 / Math.max(1, n));
  const top = heading ? 176 : 96;
  const lineY = top + n * rowH + 18;
  const work = Math.max(...Array.from({ length: n }, (_, i) => cue(i))) + 12;
  const size = fit(data.result, 250, 760);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 500, z: 1.02 }, { at: Math.max(10, res - 26), x: 960 + 40, y: 575, z: 1.07, over: 34 }]}>
      <Sheet x={260} y={70} w={1400} h={940} stock="ruled" seed={id} under={2} fix="clip">
        <Heading text={heading} x={100} y={60} w={1200} size={54} />
        {data.inputs.map((inp, i) => {
          const o = ease(f, cue(i) - 4, cue(i) + 8);
          return (
            <div key={i} style={{ position: "absolute", left: 110, right: 120, top: top + i * rowH, height: rowH, display: "flex", alignItems: "center", justifyContent: "space-between", opacity: o, transform: `translateX(${(1 - o) * -30}px)` }}>
              <span style={{ fontFamily: sans, fontWeight: 500, fontSize: 46, color: C.ink }}>{inp.label}</span>
              <span style={{ flex: 1, margin: "14px 26px 0", borderBottom: "4px dotted rgba(97,92,84,0.45)" }} />
              <span style={{ fontFamily: serif, fontWeight: 600, fontSize: 80, color: C.ink, fontVariantNumeric: "tabular-nums" }}>{inp.display}</span>
            </div>
          );
        })}
        <svg width={1400} height={940} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Ink make={(g) => g.line(100, lineY, 1290, lineY + 5, inkOpts(seed, { strokeWidth: 5 }))} progress={easeInOut(f, work - 8, work + 6)} />
          <Ink make={(g) => g.ellipse(900, lineY + 220, Math.min(900, textEm(data.result) * size + 210), size * 1.26, inkOpts(seed + 5, { stroke: C.signal, strokeWidth: 7, roughness: 1.8 }))} progress={easeInOut(f, res + 8, res + 26)} />
        </svg>
        <Hand text={`${data.working} =`} x={110} y={lineY + 86} at={work} size={74} color={C.graphite} tilt={-1.5} w={560} align="left" />
        <div style={{ position: "absolute", left: 480, width: 840, top: lineY + 220 - size / 2, textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, color: C.signal, opacity: f >= res - 2 ? 1 : 0, transform: `scale(${interpolate(f, [res - 2, res + 5, res + 12], [1.35, 0.97, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`, letterSpacing: "-0.02em" }}>{data.result}</div>
        <div style={{ position: "absolute", left: 110, right: 110, bottom: 54, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: 40, lineHeight: 1.2, color: C.ink, opacity: ease(f, res + 6, res + 20) }}>{data.label}</div>
      </Sheet>
    </Cam>
  );
};

/** Who pays whom, or how the thing works: cards joined by arrows, with money moving along them. */
export const FlowShot: React.FC<{ data: Extract<ShotData, { type: "flow" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.nodes.length;
  const w = n <= 3 ? 390 : n === 4 ? 320 : 370;
  const h = n <= 3 ? 290 : 250;
  const top = heading ? 40 : 0;
  // Up to four in a row, gently staggered; five or six go round in two rows.
  const pos = data.nodes.map((_, i) => {
    if (n <= 4) {
      const span = 1920 - 330 - w;
      return { x: 165 + (n === 1 ? span / 2 : (i * span) / (n - 1)), y: 390 + top + (i % 2 ? 84 : -54) };
    }
    const cols = Math.ceil(n / 2);
    const row = i < cols ? 0 : 1;
    const c = row ? n - 1 - i : i;
    const inRow = row ? n - cols : cols;
    return { x: 190 + (inRow === 1 ? 595 : (c * (1920 - 380 - w)) / (inRow - 1)), y: 230 + top + row * 370 };
  });
  const c = (i: number) => ({ x: pos[i]!.x + w / 2, y: pos[i]!.y + h / 2 });
  const edge = (a: number, b: number) => {
    const p = c(a);
    const q = c(b);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const k = Math.min((w / 2 + 22) / Math.max(1e-6, Math.abs(dx)), (h / 2 + 22) / Math.max(1e-6, Math.abs(dy)));
    return { x1: p.x + dx * k, y1: p.y + dy * k, x2: q.x - dx * k, y2: q.y - dy * k };
  };
  const on = data.nodes.findIndex((x) => x.highlight);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, ...(on >= 0 ? [{ at: cue(on), x: 960 + (c(on).x - 960) * 0.15, y: 540, z: 1.05, over: 50 }] : [])]}>
      {heading ? (
        <Sheet x={960 - Math.min(1500, heading.length * 31 + 120) / 2} y={70} w={Math.min(1500, heading.length * 31 + 120)} h={112} stock="card" seed={`${id}h`} tilt={-0.5}>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: 56, color: C.ink, whiteSpace: "nowrap" }}>{heading}</div>
        </Sheet>
      ) : null}
      {data.nodes.map((nd, i) => (
        <Sheet key={i} x={pos[i]!.x} y={pos[i]!.y} w={w} h={h} stock="card" seed={`${id}n${i}`} at={cue(i) - 5} fix={i === on ? "pin" : null}>
          <div style={{ position: "absolute", inset: 18, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 10 }}>
            {nd.display ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(nd.display, 116, w - 60), lineHeight: 1, color: nd.highlight ? C.signal : C.ink }}>{nd.display}</div> : null}
            <div style={{ fontFamily: nd.display ? sans : serif, fontWeight: nd.display ? 500 : 600, fontSize: nd.display ? 34 : nd.label.length > 22 ? 42 : 56, lineHeight: 1.12, color: nd.highlight && !nd.display ? C.signal : C.ink }}>{nd.label}</div>
          </div>
        </Sheet>
      ))}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {data.links.map((l, i) => {
          const at = Math.max(cue(l.from), cue(l.to)) + 7;
          const p = interpolate(f, [at, at + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const e = edge(l.from, l.to);
          return (
            <g key={i}>
              {p > 0 ? <Arrow {...e} seed={seed + i * 5} progress={p} bow={-24} width={6} head={32} color={C.ink} /> : null}
              {/* Coins keep travelling: the diagram stays alive while the narrator explains it. */}
              {f > at + 18
                ? [0, 1].map((k) => {
                    const u = (((f - at - 18) / 46 + k * 0.5) % 1 + 1) % 1;
                    const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1) || 1;
                    const b = Math.sin(u * Math.PI) * -18;
                    return <circle key={k} cx={e.x1 + (e.x2 - e.x1) * u - ((e.y2 - e.y1) / len) * b} cy={e.y1 + (e.y2 - e.y1) * u + ((e.x2 - e.x1) / len) * b} r={12} fill={C.signal} stroke="#FFFDF8" strokeWidth={3.5} opacity={Math.sin(u * Math.PI)} />;
                  })
                : null}
            </g>
          );
        })}
      </svg>
      {data.links.map((l, i) => {
        if (!l.label) return null;
        const e = edge(l.from, l.to);
        const at = Math.max(cue(l.from), cue(l.to)) + 14;
        const flat = Math.abs(e.x2 - e.x1) > Math.abs(e.y2 - e.y1);
        return (
          <div key={i} style={{ position: "absolute", left: (e.x1 + e.x2) / 2 - 150 + (flat ? 0 : 170), top: (e.y1 + e.y2) / 2 + (flat ? -128 : -30), width: 300, textAlign: "center", fontFamily: hand, fontWeight: 700, fontSize: 44, lineHeight: 0.95, color: C.signal, opacity: ease(f, at, at + 10) }}>{l.label}</div>
        );
      })}
      {note && on >= 0 ? <MarginNote text={note} seed={seed + 50} x={Math.max(330, Math.min(1590, c(on).x + (c(on).x > 960 ? -330 : 330)))} y={902} tx={c(on).x} ty={pos[on]!.y + h + 14} w={460} /> : null}
    </Cam>
  );
};
