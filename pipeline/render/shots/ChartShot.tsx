import React from "react";
import { useCurrentFrame } from "remotion";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { ease } from "./common";

type ChartData = Extract<ShotData, { type: "chart" }>;

const LEFT = 210;
const TOP = 190;
const W = 1500;
const H = 500;

export const ChartShot: React.FC<{ id: string; data: ChartData; note: string | null }> = ({ id, data, note }) =>
  data.kind === "bar" ? <Bars id={id} data={data} note={note} /> : <Lines id={id} data={data} note={note} />;

/** Ink bars, hatched by hand, with the bar that proves the point filled in the accent and circled. */
const Bars: React.FC<{ id: string; data: Extract<ChartData, { kind: "bar" }>; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const seed = seedOf(id);
  const max = Math.max(...data.bars.map((b) => Math.abs(b.value)), 1e-9);
  const n = data.bars.length;
  const slot = W / n;
  const bw = Math.min(180, slot * 0.56);
  const hi = data.bars.findIndex((b) => b.highlight);
  const geo = data.bars.map((b, i) => {
    const h = (Math.abs(b.value) / max) * (H - 90);
    return { x: i * slot + (slot - bw) / 2, h };
  });
  const circle = ease(f, 34, 50);
  return (
    <div style={{ position: "absolute", left: LEFT, top: TOP, width: W, height: H + 140 }}>
      <svg width={W} height={H + 140} style={{ overflow: "visible" }}>
        <Ink make={(g) => g.line(-10, H, W + 10, H, inkOpts(seed, { strokeWidth: 3 }))} progress={ease(f, 0, 12)} />
        {data.bars.map((b, i) => {
          const grow = ease(f, 6 + i * 5, 28 + i * 5);
          const { x, h } = geo[i]!;
          const gh = Math.max(2, h * grow);
          return (
            <g key={i}>
              <Ink
                make={(g) =>
                  g.rectangle(x, H - gh, bw, gh, inkOpts(seed + i * 7, {
                    fill: b.highlight ? C.signal : "#8C857A",
                    fillStyle: b.highlight ? "solid" : "hachure",
                    hachureGap: 9,
                    fillWeight: 2.2,
                    hachureAngle: -41 + i * 7,
                  }))
                }
              />
              <text x={x + bw / 2} y={H - gh - 24} textAnchor="middle" fontFamily={serif} fontWeight={600} fontSize={b.highlight ? 56 : 44} fill={b.highlight ? C.signal : C.graphite} opacity={grow}>
                {b.display}
              </text>
              <text x={x + bw / 2} y={H + 54} textAnchor="middle" fontFamily={sans} fontSize={32} fill={C.ink}>
                {b.label}
              </text>
            </g>
          );
        })}
        {hi >= 0 ? (
          <Ink
            make={(g) => g.ellipse(geo[hi]!.x + bw / 2, H - geo[hi]!.h - 40, 250, 104, inkOpts(seed + 99, { stroke: C.signal, strokeWidth: 3.5, roughness: 1.6 }))}
            progress={circle}
          />
        ) : null}
      </svg>
      {note && hi >= 0 ? (() => {
        // Write the note above the shorter neighbour, so it never sits on another bar.
        const left = hi > 0 ? geo[hi - 1]!.h : Infinity;
        const right = hi < n - 1 ? geo[hi + 1]!.h : Infinity;
        const side = left <= right ? -1 : 1;
        const cx = geo[hi]!.x + bw / 2;
        const top = H - geo[hi]!.h - 40;
        return (
          <div style={{ position: "absolute", left: -LEFT, top: -TOP, width: 1920, height: 1080 }}>
            <MarginNote
              text={note}
              seed={seed + 5}
              x={Math.max(300, Math.min(1620, LEFT + cx + side * 380))}
              y={TOP + Math.max(40, top - 150)}
              tx={LEFT + cx + side * 130}
              ty={TOP + top - 10}
            />
          </div>
        );
      })() : null}
    </div>
  );
};

const Lines: React.FC<{ id: string; data: Extract<ChartData, { kind: "line" }>; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const seed = seedOf(id);
  const xs = data.series[0]?.points.map((p) => p.x) ?? [];
  const all = data.series.flatMap((s) => s.points.map((p) => p.y));
  const lo = Math.min(0, ...all);
  const hi = Math.max(...all, 1e-9);
  const px = (i: number) => (xs.length <= 1 ? W / 2 : (i / (xs.length - 1)) * W);
  const py = (y: number) => H - ((y - lo) / (hi - lo)) * (H - 60);
  const draw = ease(f, 6, 48);
  const colors = [C.signal, C.slate];
  const labelEvery = Math.max(1, Math.ceil(xs.length / 8));
  const last = data.series[0]?.points.length ? data.series[0].points.length - 1 : 0;
  return (
    <div style={{ position: "absolute", left: LEFT, top: TOP }}>
      <svg width={W} height={H + 140} style={{ overflow: "visible" }}>
        <Ink make={(g) => g.line(-10, H, W + 10, H, inkOpts(seed, { strokeWidth: 3 }))} progress={ease(f, 0, 12)} />
        {xs.map((x, i) =>
          i % labelEvery === 0 || i === xs.length - 1 ? (
            <text key={x} x={px(i)} y={H + 54} textAnchor="middle" fontFamily={sans} fontSize={30} fill={C.ink}>
              {x}
            </text>
          ) : null,
        )}
        {data.series.map((s, si) => (
          <g key={s.name}>
            <Ink make={(g) => g.linearPath(s.points.map((p, i) => [px(i), py(p.y)] as [number, number]), inkOpts(seed + si * 13, { stroke: colors[si % 2], strokeWidth: 5, roughness: 0.9 }))} progress={draw} />
            {s.points.map((p, i) =>
              (i === s.points.length - 1 || p.x === data.highlightX) && draw > i / Math.max(1, s.points.length - 1) ? (
                <g key={i}>
                  <circle cx={px(i)} cy={py(p.y)} r={9} fill={colors[si % 2]} />
                  <text x={px(i)} y={py(p.y) - 28} textAnchor="middle" fontFamily={serif} fontWeight={600} fontSize={48} fill={colors[si % 2]}>
                    {p.display}
                  </text>
                </g>
              ) : null,
            )}
          </g>
        ))}
        {data.series.length > 1
          ? data.series.map((s, si) => (
              <text key={s.name} x={0} y={-30 - si * 40} fontFamily={sans} fontSize={30} fill={colors[si % 2]}>
                ● {s.name}
              </text>
            ))
          : null}
      </svg>
      {note && data.series[0] ? (
        <div style={{ position: "absolute", left: -LEFT, top: -TOP, width: 1920, height: 1080 }}>
          <MarginNote text={note} seed={seed + 5} x={LEFT + W * 0.4} y={TOP + 40} tx={LEFT + px(last) - 40} ty={TOP + py(data.series[0].points[last]!.y) - 80} />
        </div>
      ) : null}
    </div>
  );
};
