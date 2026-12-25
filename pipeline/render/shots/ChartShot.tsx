import React from "react";
import { interpolate } from "remotion";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, easeInOut, useShot, type CamKey } from "../stage";
import { C, sans, serif } from "../theme";
import { GROW } from "../timing";
import type { Bar, ShotData } from "../types";

type ChartData = Extract<ShotData, { type: "chart" }>;

// The sheet, and the plot area on it.
const SX = 190;
const SY = 96;
const SW = 1540;
const SH = 846;

export const ChartShot: React.FC<{ data: ChartData; heading: string | null; note: string | null }> = (p) =>
  p.data.kind === "bar" ? <Bars {...p} data={p.data} /> : <Lines {...p} data={p.data} />;

/** Ink bars that rise as they are named; the one that proves the point is filled in the accent. Figures appear whole, all the same size. */
const Bars: React.FC<{ data: Extract<ChartData, { kind: "bar" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const n = data.bars.length;
  const top = heading ? 262 : 176;
  const W = SW - 220;
  const x0 = 110;
  const lo = Math.min(0, ...data.bars.map((b) => b.value));
  const hi = Math.max(0, ...data.bars.map((b) => b.value), lo === 0 ? 1e-9 : 0);
  const H = SH - 150 - top - (lo < 0 ? 70 : 0);
  const py = (v: number) => top + ((hi - v) / (hi - lo || 1)) * H;
  const zero = py(0);
  const slot = W / n;
  const bw = Math.min(210, slot * 0.6);
  const k = data.bars.findIndex((b) => b.highlight);
  const cx = (i: number) => x0 + i * slot + slot / 2;
  const small = n > 5;
  const keys: CamKey[] = [{ at: 0, x: 960, y: 540, z: 1 }];
  if (k >= 0) keys.push({ at: cue(k) + 4, x: 960 + (SX + cx(k) - 960) * 0.16, y: 555, z: 1.07, over: 60 });
  const neighbour = (i: number) => (i < 0 || i >= n ? Infinity : Math.abs(data.bars[i]!.value));
  const side = neighbour(k - 1) <= neighbour(k + 1) ? -1 : 1;
  return (
    <Cam keys={keys}>
      <Sheet x={SX} y={SY} w={SW} h={SH} stock="ledger" seed={id} under={2} fix="tape">
        <Heading text={heading} />
        <svg width={SW} height={SH} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {data.bars.map((b, i) => {
            const g = ease(f, cue(i), cue(i) + GROW);
            const y1 = py(b.value);
            const h = Math.abs(zero - y1);
            const gh = h * g;
            const y = b.value >= 0 ? zero - gh : zero;
            return (
              <g key={i}>
                {/* The space each bar will fill, pencilled in, so the chart reads before the numbers land. */}
                <rect x={cx(i) - bw / 2} y={Math.min(zero, y1)} width={bw} height={Math.max(2, h)} fill="none" stroke={C.graphite} strokeWidth={3} strokeDasharray="4 11" strokeLinecap="round" opacity={0.8 * (1 - g)} />
                {g > 0 ? (
                  <Ink
                    make={(r) =>
                      r.rectangle(cx(i) - bw / 2, y, bw, Math.max(2, gh), inkOpts(seed + i * 7, {
                        fill: b.highlight ? C.signal : "#7F8E9A",
                        fillStyle: b.highlight ? "solid" : "hachure",
                        hachureGap: 10,
                        fillWeight: 2.8,
                        hachureAngle: -41 + i * 5,
                        strokeWidth: 3.2,
                      }))
                    }
                  />
                ) : null}
              </g>
            );
          })}
          <Ink make={(g) => g.line(x0 - 26, zero, x0 + W + 26, zero, inkOpts(seed, { strokeWidth: 3.6 }))} progress={ease(f, -6, 8)} />
        </svg>
        {data.bars.map((b, i) => {
          const g = ease(f, cue(i), cue(i) + GROW);
          const y1 = b.value >= 0 ? zero - (zero - py(b.value)) * g : zero + (py(b.value) - zero) * g;
          return (
            <React.Fragment key={i}>
              <div style={{ position: "absolute", left: cx(i) - slot / 2, width: slot, top: b.value >= 0 ? y1 - 92 : y1 + 18, textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: Math.min(small ? 50 : 76, (slot * 1.75) / Math.max(3, b.display.length)), lineHeight: "80px", color: b.highlight ? C.signal : C.ink, opacity: ease(f, cue(i), cue(i) + 5), fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                {b.display}
              </div>
              <div style={{ position: "absolute", left: cx(i) - slot / 2 + 6, width: slot - 12, top: (lo < 0 ? py(lo) + 100 : zero + 18), textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: small ? 32 : 40, lineHeight: 1.15, color: C.ink, opacity: 0.45 + 0.55 * g }}>{b.label}</div>
            </React.Fragment>
          );
        })}
        {note && k >= 0 ? <BarNote note={note} seed={seed} x={cx(k)} y={py(data.bars[k]!.value) - 76} side={k === 0 ? 1 : k === n - 1 ? -1 : side} bars={data.bars} k={k} slot={slot} top={top} py={py} /> : null}
      </Sheet>
    </Cam>
  );
};

/** The note sits over a shorter neighbour, never on top of another bar's number. */
const BarNote: React.FC<{ note: string; seed: number; x: number; y: number; side: number; bars: Bar[]; k: number; slot: number; top: number; py: (v: number) => number }> = ({ note, seed, x, y, side, bars, k, slot, top, py }) => {
  const nb = bars[k + side];
  const nx = Math.max(240, Math.min(SW - 240, x + side * Math.max(400, slot * 0.95)));
  const roof = nb ? py(nb.value) - 100 : Infinity;
  const ny = Math.min(roof - 60, Math.max(top - 30, y));
  if (ny < top - 90) {
    // The taller neighbour takes the room above: write in the gap between the two bars, if it's wide enough.
    const gap = slot - Math.min(210, slot * 0.6);
    if (gap < 400) return null; // no clear space: leave the chart alone
    return <MarginNote text={note} seed={seed + 5} x={x + side * (slot / 2 + 30)} y={Math.max(top - 10, y - 110)} tx={x + side * 134} ty={y} w={gap - 130} />;
  }
  return <MarginNote text={note} seed={seed + 5} x={nx} y={ny} tx={x + side * 134} ty={y} w={Math.min(420, slot * 0.95 + 80)} />;
};

/** A line drawn at the speed of the sentence, with the value riding on the pen tip. */
const Lines: React.FC<{ data: Extract<ChartData, { kind: "line" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue, dur } = useShot();
  const seed = seedOf(id);
  const legend = data.series.length > 1;
  const top = (heading ? 216 : 120) + (legend ? 44 : 0);
  const x0 = 170;
  const W = SW - 380;
  const H = SH - 130 - top;
  const first = data.series[0]!;
  const xs = data.xs ?? first.points.map((p) => p.x);
  /** A point's place on the shared time axis, and a series' first and last. */
  const ix = (s: (typeof data.series)[number], k: number) => s.points[k]!.i ?? k;
  const all = data.series.flatMap((s) => s.points.map((p) => p.y));
  const ticks = data.ticks ?? [];
  const lo = Math.min(0, ...all, ...ticks.map((t) => t.y));
  const hi = Math.max(...all, ...ticks.map((t) => t.y), 1e-9);
  const px = (i: number) => x0 + (xs.length <= 1 ? W / 2 : (i / (xs.length - 1)) * W);
  const py = (v: number) => top + ((hi - v) / (hi - lo || 1)) * H;
  // The pen takes its time: up to two thirds of what is left of the shot.
  const from = Math.min(cue(0), dur * 0.3);
  const over = Math.max(40, Math.min(110, (dur - from) * 0.6));
  const draw = easeInOut(f, from, from + over);
  const colors = [C.signal, C.slate, C.graphite];
  const every = Math.max(1, Math.ceil(xs.length / 9));
  const mark = first.points.findIndex((p) => p.x === data.highlightX);
  const at = (s: (typeof data.series)[number], t: number) => {
    // Where the pen is on the time axis; a series that starts later or ends sooner waits its turn.
    const n = s.points.length - 1;
    const u = Math.max(ix(s, 0), Math.min(ix(s, n), t * (xs.length - 1)));
    let k = 0;
    while (k < n && ix(s, k + 1) <= u) k++;
    const a = s.points[k]!;
    const b = s.points[Math.min(n, k + 1)]!;
    const span = ix(s, Math.min(n, k + 1)) - ix(s, k) || 1;
    const q = (u - ix(s, k)) / span;
    return { x: px(u), y: py(a.y + (b.y - a.y) * q), near: a, done: u >= ix(s, n), on: t * (xs.length - 1) >= ix(s, 0) };
  };
  const focus = mark >= 0 ? mark : first.points.length - 1;
  return (
    <Cam
      keys={[
        { at: 0, x: 960, y: 540, z: 1 },
        { at: from + over * 0.55, x: 960 + (SX + px(ix(first, focus)) - 960) * 0.17, y: 540 + (SY + py(first.points[focus]!.y) - 540) * 0.1, z: 1.075, over: 60 },
      ]}
    >
      <Sheet x={SX} y={SY} w={SW} h={SH} stock="ledger" seed={id} under={2} fix="tape">
        <Heading text={heading} />
        <svg width={SW} height={SH} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {ticks.map((t, i) => (
            <g key={i} opacity={ease(f, -4 + i * 3, 10 + i * 3)}>
              <line x1={x0} x2={x0 + W} y1={py(t.y)} y2={py(t.y)} stroke={C.graphite} strokeWidth={t.y === 0 ? 0 : 1.6} strokeDasharray="4 9" opacity={0.55} />
              <text x={x0 - 22} y={py(t.y) + 10} textAnchor="end" fontFamily={sans} fontSize={32} fill={C.graphite}>{t.display}</text>
            </g>
          ))}
          <Ink make={(g) => g.line(x0 - 8, py(0), x0 + W + 20, py(0), inkOpts(seed, { strokeWidth: 3.4 }))} progress={ease(f, -6, 8)} />
          {xs.map((x, i) =>
            (i % every === 0 && xs.length - 1 - i >= every * 0.6) || i === xs.length - 1 ? (
              <text key={i} x={px(i)} y={py(lo) + 54} textAnchor="middle" fontFamily={sans} fontWeight={500} fontSize={34} fill={C.ink}>{x}</text>
            ) : null,
          )}
          <defs>
            <clipPath id={`area-${id}`}>
              <rect x={0} y={0} width={x0 + W * draw} height={SH} />
            </clipPath>
          </defs>
          {data.series.length === 1 ? (
            <g clipPath={`url(#area-${id})`} opacity={0.34}>
              <Ink make={(g) => g.polygon([[px(ix(first, 0)), py(0)], ...first.points.map((p, i) => [px(ix(first, i)), py(p.y)] as [number, number]), [px(ix(first, first.points.length - 1)), py(0)]], inkOpts(seed + 3, { stroke: "none", fill: C.signal, fillStyle: "hachure", hachureGap: 13, fillWeight: 2 }))} />
            </g>
          ) : null}
          {data.series.map((s, si) => {
            const color = colors[si % colors.length]!;
            const tip = at(s, draw);
            const m = s.points.findIndex((p) => p.x === data.highlightX);
            return (
              <g key={si}>
                {draw > 0 ? (
                  <g clipPath={`url(#area-${id})`}>
                    <Ink make={(g) => g.linearPath(s.points.map((p, i) => [px(ix(s, i)), py(p.y)] as [number, number]), inkOpts(seed + si * 13, { stroke: color, strokeWidth: 6.5, roughness: 0.7, disableMultiStroke: true }))} />
                  </g>
                ) : null}
                {draw > 0 && tip.on ? <circle cx={tip.x} cy={tip.y} r={12} fill={color} stroke="#FCFAF3" strokeWidth={4} /> : null}
                {/* The value is written once the pen rests on it, never in between. */}
                {draw > 0 && tip.done ? <text x={Math.min(tip.x + 24, SW - 190)} y={tip.y + (si === 0 ? -20 : 46)} fontFamily={serif} fontWeight={600} fontSize={56} fill={color} stroke="#FCFAF3" strokeWidth={9} paintOrder="stroke">{tip.near.display}</text> : null}
                {m >= 0 && m !== s.points.length - 1 && draw * (xs.length - 1) >= ix(s, m) ? (
                  <g>
                    <circle cx={px(ix(s, m))} cy={py(s.points[m]!.y)} r={11} fill="#FCFAF3" stroke={color} strokeWidth={5} />
                    <text x={px(ix(s, m))} y={py(s.points[m]!.y) - 32} textAnchor="middle" fontFamily={serif} fontWeight={600} fontSize={56} fill={color} stroke="#FCFAF3" strokeWidth={9} paintOrder="stroke">{s.points[m]!.display}</text>
                  </g>
                ) : null}
              </g>
            );
          })}
          {legend
            ? data.series.map((s, si) => (
                <g key={si} transform={`translate(${x0 + si * (W / data.series.length)}, ${top - 52})`}>
                  <line x1={0} x2={44} y1={-9} y2={-9} stroke={colors[si % colors.length]} strokeWidth={7} strokeLinecap="round" />
                  <text x={58} y={0} fontFamily={sans} fontWeight={500} fontSize={34} fill={C.ink}>{s.name.length > 34 ? `${s.name.slice(0, 33)}…` : s.name}</text>
                </g>
              ))
            : null}
        </svg>
        {note && !legend ? <LineNote note={note} seed={seed} tx={px(ix(first, focus))} ty={py(first.points[focus]!.y)} below={py(first.points[focus]!.y) < top + H * 0.5} x0={x0} /> : null}
      </Sheet>
    </Cam>
  );
};

const LineNote: React.FC<{ note: string; seed: number; tx: number; ty: number; below: boolean; x0: number }> = ({ note, seed, tx, ty, below, x0 }) => (
  <MarginNote text={note} seed={seed + 5} x={Math.max(x0 + 250, tx - 330)} y={below ? ty + 190 : ty - 190} tx={tx - 14} ty={below ? ty + 34 : ty - 90} w={400} />
);

/** Fades a value in with a slight rise, for labels that arrive with their bar. */
export const rise = (f: number, at: number) => ({ opacity: ease(f, at, at + 10), transform: `translateY(${interpolate(ease(f, at, at + 14), [0, 1], [16, 0])}px)` });
