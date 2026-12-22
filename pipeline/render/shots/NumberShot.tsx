import React from "react";
import { interpolate } from "remotion";
import { Ink, MarginNote, inkOpts, rand, seedOf } from "../hand";
import { Cam, Sheet, ease, easeInOut, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import { COUNT } from "../timing";
import type { ShotData } from "../types";

/** Counts up to the number, keeping its prefix and suffix ("$3.3B", "41%"). */
export function countUp(display: string, t: number): string {
  if (t >= 1) return display;
  const m = /^([^\d]*)([\d,]*\.?\d+)(.*)$/.exec(display);
  if (!m) return display;
  const target = Number(m[2]!.replace(/,/g, ""));
  const decimals = (m[2]!.split(".")[1] ?? "").length;
  const v = target * Math.max(0, t);
  const body = m[2]!.includes(",") ? Math.round(v).toLocaleString("en-US") : v.toFixed(decimals);
  return `${m[1]}${body}${m[3]}`;
}

/** Big enough to read across a room, never wider than the card. */
export const fit = (text: string, max: number, width: number, per = 0.55) => Math.min(max, width / Math.max(1, text.length * per));

/** One number on an index card, counting up so that it lands as it is said. */
export const NumberShot: React.FC<{ data: Extract<ShotData, { type: "number" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const land = cue(0);
  const t = interpolate(f, [Math.min(-4, land - COUNT), land], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 3) });
  // The card takes the weight of the number when it lands.
  const hit = interpolate(f, [land - 1, land + 3, land + 14], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = fit(data.display, 350, 1180);
  const x = 960 + (rand(`${id}cx`) - 0.5) * 60;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 0.98 }, { at: land - 6, x: 960, y: 530, z: 1.09, over: 26 }]} push={1.2}>
      <Sheet x={x - 700} y={190} w={1400} h={690} stock="ruled" seed={id} under={1} fix={rand(`${id}fx`) > 0.5 ? "clip" : "pin"}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 58, height: 3, background: "rgba(194,65,12,0.45)" }} />
        <div style={{ position: "absolute", left: 90, right: 90, top: 100, height: 330, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.015em", color: C.signal, fontVariantNumeric: "tabular-nums", transform: `scale(${1 + hit * 0.045})`, whiteSpace: "nowrap" }}>
          {countUp(data.display, t)}
        </div>
        <svg width={1400} height={690} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Ink make={(g) => g.curve([[390, 462], [620, 448], [830, 462], [1010, 446]], inkOpts(seed, { strokeWidth: 7, roughness: 1.5 }))} progress={easeInOut(f, land + 2, land + 16)} />
        </svg>
        <div style={{ position: "absolute", left: 110, right: 110, top: 500, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: data.label.length > 60 ? 44 : 54, lineHeight: 1.18, color: C.ink, opacity: ease(f, -4, 10) }}>{data.label}</div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seed + 3} x={1580} y={226} tx={x + Math.min(560, data.display.length * size * 0.27 + 50)} ty={400} w={440} /> : null}
    </Cam>
  );
};
