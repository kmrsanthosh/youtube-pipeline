import React from "react";
import { MarginNote, rand, seedOf } from "../hand";
import { Cam, ease, settle, useShot } from "../stage";
import { Cut, held } from "../cut";
import { NIGHT, PAPERS } from "../palette";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { Behind } from "./PictureShots";
import { em, fit } from "./layout";

/** One figure on paper or over a photograph. What it counts is there first; the figure lights up, whole, as it is said. */
export const NumberShot: React.FC<{ data: Extract<ShotData, { type: "number" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cue } = useShot();
  if (data.backdrop) {
    const at = cue(0);
    const rise = ease(f, at - 4, at + 8);
    return (
      <Behind of={data.backdrop} w={900}>
        {() => (
          <div style={{ position: "absolute", left: 80, right: 90, top: 0, bottom: 40, display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(data.display, 330, 720), lineHeight: 0.95, letterSpacing: "-0.025em", whiteSpace: "nowrap", color: C.signal, opacity: rise, transform: `translateY(${(1 - rise) * 26}px)` }}>{data.display}</div>
            <div style={{ marginTop: 38, fontFamily: sans, fontWeight: 500, fontSize: data.label.length > 60 ? 42 : 50, lineHeight: 1.2, color: C.ink, opacity: ease(f, 2, 14) }}>{data.label}</div>
          </div>
        )}
      </Behind>
    );
  }
  const seed = seedOf(id);
  const land = cue(0);
  const size = fit(data.display, note ? 360 : 420, note ? 940 : 1330);
  const wide = em(data.display) * size;
  const w = Math.min(1640, Math.max(note ? 640 : 760, wide + (note ? 200 : 260)));
  const h = size * 1.18 + 70;
  // A remark in the margin gets the room to the right of the sheet.
  const mid = note ? 790 : 960;
  const [x, y] = [mid - w / 2, 408 - h / 2];
  // The sheet waits face down in the place where the figure will be; it is turned up as the figure is said.
  const p = settle(held(f), land - 6, land + 6);
  const up = held(f) >= land - 6;
  // If it waits for more than a moment, what it will say is written on it, so the frame is never a blank card.
  const waits = land - 6 > 14;
  const label = data.label.length > 60 ? 48 : 58;
  const tilt = rand(`${id}n`) > 0.5 ? -1.4 : 1.2;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 0.97 }, { at: land - 6, x: 960, y: 535, z: 1.04, over: 40 }]} push={1.2}>
      <Cut x={x - 26} y={y + 20} w={w + 30} h={h + 6} seed={`${id}k`} color={PAPERS.kraft} level={1} tilt={-tilt * 1.5} edges={{ r: "torn", l: "torn" }} />
      {waits && p < 0.9 ? (
        <div style={{ position: "absolute", left: x + 70, width: w - 140, top: y + 20, height: h, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", transform: `rotate(${-tilt * 1.5}deg)`, fontFamily: sans, fontWeight: 500, fontSize: label, lineHeight: 1.2, color: C.ink, opacity: ease(f, -4, 10) }}>{data.label}</div>
      ) : null}
      {up ? (
        <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transformOrigin: "50% 100%", transform: `translateY(${(1 - p) * -50}px) rotate(${((1 - p) * 5).toFixed(2)}deg) scale(${1 + (1 - p) * 0.09})` }}>
          <Cut w={w} h={h} seed={id} color={PAPERS.brick} level={3} tilt={tilt} edges="torn" crease={0.7}>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingTop: size * 0.08, boxSizing: "border-box", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.03em", color: NIGHT.type, fontVariantNumeric: "lining-nums tabular-nums", whiteSpace: "nowrap" }}>{data.display}</div>
          </Cut>
        </div>
      ) : null}
      <div style={{ position: "absolute", left: mid - 720, width: 1440, top: 766, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: label, lineHeight: 1.2, color: C.ink, opacity: waits ? ease(f, land - 2, land + 8) : ease(f, -4, 10) }}>{data.label}</div>
      {note ? <MarginNote text={note} seed={seed + 3} x={Math.min(1660, mid + w / 2 + 250)} y={230} tx={mid + w / 2 + 34} ty={400} w={330} /> : null}
    </Cam>
  );
};
