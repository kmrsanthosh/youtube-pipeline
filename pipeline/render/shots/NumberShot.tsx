import React from "react";
import { interpolate } from "remotion";
import { MarginNote, rand, seedOf } from "../hand";
import { Cam, Sheet, ease, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { Behind } from "./PictureShots";
import { fit } from "./layout";


/** One number on an index card. What it counts is there first; the figure lands, whole, as it is said. */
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
  const hit = interpolate(f, [land - 3, land + 3, land + 9], [1.28, 0.98, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = fit(data.display, 380, 1180);
  const x = 960 + (rand(`${id}cx`) - 0.5) * 60;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 0.98 }, { at: land - 6, x: 960, y: 530, z: 1.09, over: 26 }]} push={1.2}>
      <Sheet x={x - 700} y={190} w={1400} h={690} stock="ruled" seed={id} under={1} fix={rand(`${id}fx`) > 0.5 ? "clip" : "pin"}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 58, height: 3, background: "rgba(194,65,12,0.45)" }} />
        <div style={{ position: "absolute", left: 90, right: 90, top: 110, height: 350, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.015em", color: C.signal, fontVariantNumeric: "tabular-nums", opacity: f >= land - 3 ? 1 : 0, transform: `scale(${hit})`, whiteSpace: "nowrap" }}>{data.display}</div>
        <div style={{ position: "absolute", left: 110, right: 110, top: 486, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: data.label.length > 60 ? 46 : 58, lineHeight: 1.18, color: C.ink, opacity: ease(f, -4, 10) }}>{data.label}</div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seed + 3} x={1580} y={226} tx={x + Math.min(560, data.display.length * size * 0.27 + 50)} ty={400} w={440} /> : null}
    </Cam>
  );
};
