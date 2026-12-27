import React from "react";
import { interpolate } from "remotion";
import { MarginNote, seedOf } from "../hand";
import { Cam, ease, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { Behind } from "./PictureShots";
import { em, fit } from "./layout";

/** One number, alone in the dark. What it counts is there first; the figure lights up, whole, as it is said. */
export const NumberShot: React.FC<{ data: Extract<ShotData, { type: "number" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cue } = useShot();
  if (data.backdrop) {
    const at = cue(0);
    const rise = ease(f, at - 4, at + 8);
    return (
      <Behind of={data.backdrop}>
        {(side) => (
          <div style={{ position: "absolute", [side]: 120, bottom: 150, width: 1000, textAlign: side, color: "#FFFDF7" }}>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(data.display, 340, 980), lineHeight: 0.95, letterSpacing: "-0.025em", whiteSpace: "nowrap", color: "#FFA366", opacity: rise, transform: `translateY(${(1 - rise) * 26}px)` }}>{data.display}</div>
            <div style={{ marginTop: 34, fontFamily: sans, fontWeight: 500, fontSize: data.label.length > 60 ? 44 : 54, lineHeight: 1.18, opacity: ease(f, 2, 14) }}>{data.label}</div>
          </div>
        )}
      </Behind>
    );
  }
  const seed = seedOf(id);
  const land = cue(0);
  const p = ease(f, land - 4, land + 9);
  const size = fit(data.display, note ? 420 : 470, 1500);
  const half = Math.min(750, (em(data.display) * size) / 2);
  // A breath of light as it lands, which then settles to a glow.
  const flare = interpolate(f, [land - 4, land + 3, land + 40], [0, 1, 0.42], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 0.97 }, { at: land - 6, x: 960, y: 535, z: 1.05, over: 40 }]} push={1.2}>
      <div style={{ position: "absolute", left: 160, right: 160, top: 120, height: 720, opacity: flare, background: "radial-gradient(ellipse 50% 50% at 50% 46%, rgba(255,128,56,0.36) 0%, rgba(255,128,56,0.12) 46%, transparent 100%)" }} />
      <div style={{ position: "absolute", left: 100, right: 100, top: 210, height: 440, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.03em", color: C.signal, fontVariantNumeric: "lining-nums tabular-nums", opacity: p, transform: `scale(${1.07 - 0.07 * p})`, textShadow: "0 0 70px rgba(255,120,50,0.45)", whiteSpace: "nowrap" }}>{data.display}</div>
      <div style={{ position: "absolute", left: 960 - 250 * ease(f, -4, 26), width: 500 * ease(f, -4, 26), top: 672, height: 2, background: "linear-gradient(90deg, transparent, rgba(246,238,223,0.6), transparent)" }} />
      <div style={{ position: "absolute", left: 240, right: 240, top: 706, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: data.label.length > 60 ? 48 : 58, lineHeight: 1.2, color: C.ink, opacity: ease(f, -4, 10) }}>{data.label}</div>
      {note ? <MarginNote text={note} seed={seed + 3} x={Math.min(1600, 960 + half + 190)} y={214} tx={960 + half - 20} ty={360} w={400} /> : null}
    </Cam>
  );
};
