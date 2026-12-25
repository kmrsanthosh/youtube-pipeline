// Shots that explain: a share as a hundred squares, the video's own calculation worked out by hand,
// and a diagram of how the money moves.
import React from "react";
import { interpolate } from "remotion";
import { Arrow, Hand, Ink, MarginNote, hand, inkOpts, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, easeInOut, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { em, edge, fit, flowLayout, lines } from "./layout";

/** A hundred squares, inked in to the share being described. */
export const ShareShot: React.FC<{ data: Extract<ShotData, { type: "share" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const share = Math.max(0, Math.min(1, data.value));
  const full = Math.round(share * 100);
  // The squares fill in the second before the figure is spoken; the figure lands with it.
  const land = Math.max(16, cue(0));
  const at = Math.max(2, land - 24);
  const t = interpolate(f, [at, land], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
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
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(data.display, 270, 600), lineHeight: 1, color: C.signal, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em", opacity: f >= land - 2 ? 1 : 0, transform: `scale(${interpolate(f, [land - 2, land + 4, land + 10], [1.25, 0.98, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`, transformOrigin: "20% 50%" }}>{data.display}</div>
          <div style={{ fontFamily: sans, fontWeight: 500, fontSize: 50, lineHeight: 1.18, color: C.ink, marginTop: 26, opacity: ease(f, land + 2, land + 12) }}>{data.label}</div>
          {data.rest ? <div style={{ fontFamily: sans, fontSize: 38, lineHeight: 1.25, color: C.graphite, marginTop: 22, opacity: ease(f, land + 24, land + 38) }}>{data.rest}</div> : null}
        </div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seed + 3} x={1420} y={842} tx={990} ty={top + 640} w={520} /> : null}
    </Cam>
  );
};

/**
 * One amount measured against another, both drawn to the same scale. The answer is marked on the
 * bars themselves, so viewers see that it is a comparison and not a slice of the larger one.
 */
const Measured: React.FC<{ data: Extract<ShotData, { type: "insight" }>; parts: [number, number]; heading: string | null }> = ({ data, parts, heading }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const x0 = 100;
  const W = 1250;
  const wide = [W * (parts[0] / parts[1]), W];
  const top = heading ? 226 : 150;
  const rowY = [top, top + 186];
  const H = 98;
  const res = cue(2);
  const guide = easeInOut(f, res - 22, res - 6);
  const x1 = x0 + wide[0]!;
  const foot = rowY[1]! + H;
  const size = fit(data.result, 220, 620);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 530, z: 1.01 }, { at: Math.max(10, res - 26), x: 940, y: 556, z: 1.05, over: 34 }]}>
      <Sheet x={210} y={36} w={1500} h={950} stock="ledger" seed={id} under={2} fix="clip">
        <Heading text={heading} x={x0} y={50} w={1200} size={56} />
        <svg width={1500} height={950} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {[0, 1].map((i) => {
            const g = ease(f, cue(i) - 2, cue(i) + 20);
            return g > 0 ? <Ink key={i} make={(r) => r.rectangle(x0, rowY[i]!, Math.max(2, wide[i]! * g), H, inkOpts(seed + i * 7, { fill: i ? "#7F8E9A" : C.signal, fillStyle: i ? "hachure" : "solid", hachureGap: 10, fillWeight: 2.8, strokeWidth: 3.4 }))} /> : null;
          })}
          <line x1={x1} x2={x1} y1={rowY[0]! - 8} y2={rowY[0]! - 8 + (foot + 26 - rowY[0]!) * guide} stroke={C.ink} strokeWidth={5} strokeDasharray="4 12" strokeLinecap="round" opacity={guide > 0 ? 1 : 0} />
          <Ink make={(g) => g.curve([[x0 + 2, foot + 20], [x0 + 14, foot + 48], [(x0 + x1) / 2 - 22, foot + 48], [(x0 + x1) / 2, foot + 74], [(x0 + x1) / 2 + 22, foot + 48], [x1 - 14, foot + 48], [x1 - 2, foot + 20]], inkOpts(seed + 5, { stroke: C.signal, strokeWidth: 7 }))} progress={easeInOut(f, res - 12, res + 2)} />
        </svg>
        {[0, 1].map((i) => (
          // The guide comes down through the second row: a small first amount would strike out its figure.
          <div key={i} style={{ position: "absolute", left: i && wide[0]! < 460 ? x1 + 26 : x0, width: W, top: rowY[i]! - 66, display: "flex", alignItems: "baseline", gap: 26, opacity: ease(f, cue(i) - 3, cue(i) + 6), whiteSpace: "nowrap" }}>
            <span style={{ fontFamily: serif, fontWeight: 600, fontSize: 74, lineHeight: "64px", color: i ? C.ink : C.signal }}>{data.inputs[i]!.display}</span>
            <span style={{ fontFamily: sans, fontWeight: 500, fontSize: 42, color: C.ink }}>{data.inputs[i]!.label}</span>
          </div>
        ))}
        <div style={{ position: "absolute", left: Math.max(x0, (x0 + x1) / 2 - 400), width: 800, top: foot + 84, textAlign: (x0 + x1) / 2 - 400 < x0 ? "left" : "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, color: C.signal, letterSpacing: "-0.02em", opacity: f >= res - 2 ? 1 : 0, transform: `scale(${interpolate(f, [res - 2, res + 5, res + 12], [1.35, 0.97, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})` }}>{data.result}</div>
        <div style={{ position: "absolute", left: 100, right: 100, bottom: 62, textAlign: (x0 + x1) / 2 - 400 < x0 ? "left" : "center", fontFamily: sans, fontWeight: 500, fontSize: 44, lineHeight: 1.16, color: C.ink, opacity: ease(f, res + 6, res + 20) }}>{data.label}</div>
      </Sheet>
    </Cam>
  );
};

/** The video's own calculation, worked through on paper: each input as it is named, then the answer. */
export const InsightShot: React.FC<{ data: Extract<ShotData, { type: "insight" }>; heading: string | null }> = (p) => (p.data.parts ? <Measured {...p} parts={p.data.parts} /> : <Worked {...p} />);

const Worked: React.FC<{ data: Extract<ShotData, { type: "insight" }>; heading: string | null }> = ({ data, heading }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.inputs.length;
  const res = cue(n);
  const rowH = Math.min(118, 330 / Math.max(1, n));
  const top = heading ? 176 : 96;
  const lineY = top + n * rowH + 18;
  const work = Math.max(...Array.from({ length: n }, (_, i) => cue(i))) + 12;
  // The ring has the room between the line and the caption, however many inputs stand above it.
  const ring = Math.min(315, 756 - (lineY + 26));
  const size = fit(data.result, ring / 1.26, 640);
  const mid = lineY + 26 + ring / 2;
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
          <Ink make={(g) => g.ellipse(940, mid, Math.min(740, em(data.result) * size + 190), size * 1.26, inkOpts(seed + 5, { stroke: C.signal, strokeWidth: 7, roughness: 1.8 }))} progress={easeInOut(f, res + 8, res + 26)} />
        </svg>
        <Hand text={`${data.working} =`} x={110} y={mid - 90} at={work} size={data.working.length > 22 ? 60 : 74} color={C.graphite} tilt={-1.5} w={470} align="left" />
        <div style={{ position: "absolute", left: 560, width: 760, top: mid - size / 2, textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, color: C.signal, opacity: f >= res - 2 ? 1 : 0, transform: `scale(${interpolate(f, [res - 2, res + 5, res + 12], [1.35, 0.97, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`, letterSpacing: "-0.02em" }}>{data.result}</div>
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
  const box = flowLayout(n, data.links, Boolean(heading));
  const c = (i: number) => ({ x: box[i]!.x + box[i]!.w / 2, y: box[i]!.y + box[i]!.h / 2 });
  // Every figure at one size: a smaller amount in larger type would say the opposite of the number.
  const figure = Math.min(...data.nodes.map((x, i) => (x.display ? fit(x.display, Math.min(116, box[i]!.h * 0.42), box[i]!.w - 60) : 116)));
  const on = data.nodes.findIndex((x) => x.highlight);
  const deskInk = "#F3E6CC"; // drawn on the desk itself, which is dark at any hour
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, ...(on >= 0 ? [{ at: cue(on), x: 960 + (c(on).x - 960) * 0.06, y: 540, z: 1.04, over: 50 }] : [])]}>
      {heading ? (
        <Sheet x={960 - Math.min(1500, heading.length * 31 + 120) / 2} y={70} w={Math.min(1500, heading.length * 31 + 120)} h={112} stock="card" seed={`${id}h`} tilt={-0.5}>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: 56, color: C.ink, whiteSpace: "nowrap" }}>{heading}</div>
        </Sheet>
      ) : null}
      {/* Where each card will go, chalked on the desk: the shape of the idea is there before its parts are, and the frame is never empty. */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {box.map((b, i) => (
          <rect key={i} x={b.x + 8} y={b.y + 8} width={b.w - 16} height={b.h - 16} rx={12} fill="rgba(243,230,204,0.035)" stroke={deskInk} strokeWidth={3} strokeDasharray="4 13" strokeLinecap="round" opacity={0.5 * ease(f, -4 + i * 3, 10 + i * 3) * (1 - ease(f, cue(i) - 5, cue(i) + 6))} />
        ))}
      </svg>
      {data.nodes.map((nd, i) => (
        <Sheet key={i} x={box[i]!.x} y={box[i]!.y} w={box[i]!.w} h={box[i]!.h} stock="card" seed={`${id}n${i}`} at={cue(i) - 5} fix={i === on ? "pin" : null}>
          <div style={{ position: "absolute", inset: 18, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: box[i]!.h < 180 ? 4 : 10 }}>
            {nd.display ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: figure, lineHeight: 1, color: nd.highlight ? C.signal : C.ink }}>{nd.display}</div> : null}
            <div style={{ fontFamily: nd.display ? sans : serif, fontWeight: nd.display ? 500 : 600, fontSize: nd.display ? (box[i]!.h < 180 ? 32 : 40) : box[i]!.h < 180 ? 40 : nd.label.length > 22 ? 44 : 56, lineHeight: 1.12, color: nd.highlight && !nd.display ? C.signal : C.ink }}>{nd.label}</div>
          </div>
        </Sheet>
      ))}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {data.links.map((l, i) => {
          const at = Math.max(cue(l.from), cue(l.to)) + 7;
          const p = interpolate(f, [at, at + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const e = edge(box[l.from]!, box[l.to]!);
          return (
            <g key={i}>
              {p > 0 ? <Arrow {...e} seed={seed + i * 5} progress={p} bow={-24} width={6} head={32} color={deskInk} /> : null}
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
        const e = edge(box[l.from]!, box[l.to]!);
        const at = Math.max(cue(l.from), cue(l.to)) + 14;
        const flat = Math.abs(e.x2 - e.x1) > Math.abs(e.y2 - e.y1);
        // The words fit between the cards, on as many lines as that takes: a label that runs onto a card can't be read there.
        const room = flat ? Math.max(120, Math.abs(e.x2 - e.x1) + 26) : 300;
        const said = l.label.split(/\s+/);
        const size = Math.max(34, Math.min(50, room / (Math.max(...said.map((w) => w.length)) * 0.43)));
        const rows = lines(l.label, size * 0.78, room);
        const mid = { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 };
        // Of two arrows from the same side that end together, the lower one is labelled underneath, so each label has its arrow to itself.
        const under = flat && data.links.some((x) => x !== l && x.to === l.to && Math.abs(box[x.from]!.x - box[l.from]!.x) < 40 && box[x.from]!.y < box[l.from]!.y);
        // The arrow's bow lifts it above the straight line when it runs right, and drops it below when it runs left.
        const bow = e.x2 > e.x1 ? 20 : -20;
        return (
          <div key={i} style={{ position: "absolute", left: mid.x - room / 2 + (flat ? 0 : 170), top: mid.y + (flat ? (under ? 26 - bow : -30 - bow - rows * size * 0.95) : -30), width: room, textAlign: "center", fontFamily: hand, fontWeight: 700, fontSize: size, lineHeight: 0.95, color: "#FFC49B", textShadow: "0 2px 8px rgba(20,12,4,0.7)", opacity: ease(f, at, at + 10) }}>{l.label}</div>
        );
      })}
      {note && on >= 0 ? <MarginNote text={note} seed={seed + 50} x={Math.max(330, Math.min(1590, c(on).x + (c(on).x > 960 ? -330 : 330)))} y={902} tx={c(on).x} ty={box[on]!.y + box[on]!.h + 14} w={460} /> : null}
    </Cam>
  );
};
