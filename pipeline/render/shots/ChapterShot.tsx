import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Cut, Halftone, held } from "../cut";
import { NIGHT, PAPERS } from "../palette";
import { Room, TONES } from "../room";
import { ease, settle, sway, useShot } from "../stage";
import { serif } from "../theme";
import type { ShotData } from "../types";

/**
 * A breath between chapters: a collage on the next chapter's own coloured paper. The picture of where it goes,
 * printed in one ink and torn out, a strip of ochre, and the title beside them.
 */
export const ChapterShot: React.FC<{ data: Extract<ShotData, { type: "chapter" }> }> = ({ data }) => {
  const { f, id, pre, dur, tone = "ember" } = useShot();
  const b = data.backdrop;
  const L = data.title.length;
  const size = b ? Math.min(L > 34 ? 98 : L > 18 ? 116 : 138, 770 / (Math.max(...data.title.split(/\s+/).map((w) => w.length)) * 0.53)) : L > 34 ? 118 : L > 22 ? 142 : 172;
  const t = sway(f, -pre, dur);
  const lay = (at: number) => settle(held(f), at - pre, at - pre + 11);
  const [one, two, three] = [lay(3), lay(8), lay(13)];
  const { paper, second } = TONES[tone];
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: paper }}>
      <Room tone={tone} seed={id} dx={(0.5 - t) * 70} plain={!!b} />
      <AbsoluteFill style={{ transform: `translateX(${((0.5 - t) * 34).toFixed(2)}px) scale(${(1 + 0.03 * t).toFixed(4)})` }}>
        {b ? (
          <>
            <div style={{ position: "absolute", inset: 0, transform: `translateX(${(1 - one) * 260}px) rotate(${((1 - one) * 5).toFixed(2)}deg)` }}>
              <Cut x={1010} y={92} w={830} h={900} seed={`${id}c0`} color={second} level={1} tilt={3.2} edges="torn" crease={0.6} />
              <Cut x={962} y={130} w={840} h={780} seed={`${id}c1`} color="#E9DCC2" level={3} tilt={-1.7} edges="torn" crease={0.5} face={
                <AbsoluteFill style={{ overflow: "hidden" }}>
                  {/* One ink on pale stock: a picture from an old paper, not a photograph with a filter. */}
                  <AbsoluteFill style={{ background: "#EADFC8" }} />
                  <Img src={staticFile(b.src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: `${b.focus.x * 100}% ${b.focus.y * 100}%`, filter: "grayscale(1) contrast(1.35) brightness(1.12)", mixBlendMode: "multiply" }} />
                  <AbsoluteFill style={{ background: paper, mixBlendMode: "lighten", opacity: 0.85 }} />
                  <Halftone color={paper} size={8} opacity={0.3} />
                </AbsoluteFill>
              } />
            </div>
            <div style={{ position: "absolute", inset: 0, opacity: held(f) >= 8 - pre ? 1 : 0, transform: `translateX(${(1 - two) * -220}px)` }}>
              <Cut x={-60} y={838} w={1130} h={34} seed={`${id}c2`} color={PAPERS.ochre} level={2} tilt={-1.4} edges={{ r: "torn" }} crease={0.5} />
            </div>
          </>
        ) : null}
        <div style={{ position: "absolute", left: 130, top: 0, bottom: 0, width: b ? 790 : 1660, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: b ? "flex-start" : "center", textAlign: b ? "left" : "center", opacity: ease(f, 5 - pre, 13 - pre), transform: `translateY(${((1 - three) * 18).toFixed(1)}px)` }}>
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1.06, letterSpacing: "-0.018em", color: NIGHT.type, textShadow: "0 3px 2px rgba(20,10,4,0.45), 0 0 34px rgba(20,10,4,0.55)" }}>{data.title}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
