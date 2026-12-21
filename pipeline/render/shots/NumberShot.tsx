import React from "react";
import { useCurrentFrame } from "remotion";
import { Ink, MarginNote, inkOpts, seedOf } from "../hand";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { ease } from "./common";

type N = Extract<ShotData, { type: "number" }>;

/** Counts up to the number, keeping its prefix and suffix ("$3.3B", "41%"). */
function countUp(display: string, t: number): string {
  const m = /^([^\d]*)([\d,]*\.?\d+)(.*)$/.exec(display);
  if (!m) return display;
  const target = Number(m[2]!.replace(/,/g, ""));
  const decimals = (m[2]!.split(".")[1] ?? "").length;
  const v = target * t;
  const body = m[2]!.includes(",") ? Math.round(v).toLocaleString("en-US") : v.toFixed(decimals);
  return `${m[1]}${body}${m[3]}`;
}

export const NumberShot: React.FC<{ id: string; data: N; note: string | null }> = ({ id, data, note }) => {
  const f = useCurrentFrame();
  const t = ease(f, 4, 34);
  const seed = seedOf(id);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
        <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 260, lineHeight: 1, color: C.signal, fontVariantNumeric: "tabular-nums" }}>{countUp(data.display, t)}</div>
        <svg width={520} height={60} style={{ overflow: "visible", margin: "18px 0 22px" }}>
          <Ink make={(g) => g.curve([[20, 34], [200, 24], [380, 32], [500, 22]], inkOpts(seed, { strokeWidth: 5, roughness: 1.4 }))} progress={ease(f, 26, 40)} />
        </svg>
        <div style={{ fontFamily: sans, fontSize: 48, color: C.ink, maxWidth: 1300, lineHeight: 1.25, opacity: ease(f, 14, 28) }}>{data.label}</div>
      </div>
      {note ? <MarginNote text={note} seed={seed + 3} x={1560} y={250} tx={1330} ty={420} delay={36} /> : null}
    </div>
  );
};
