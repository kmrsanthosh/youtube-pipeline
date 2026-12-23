// The channel's mark, animated: the pillars rise, the coin drops between them and settles, the name
// appears. Two and a half seconds, silent. Never put it before the hook: it belongs after the opening
// question or at the very end.
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { BRAND, MARK, WORD } from "./brand";

export const IDENT_FRAMES = 75;

const t = (f: number, a: number, b: number, easing = Easing.bezier(0.2, 0.8, 0.2, 1)) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });

/** Height of the coin above its resting place: a fall, then two small bounces. */
export function coinHeight(f: number): number {
  if (f < 10) return 640;
  if (f < 24) return 640 * (1 - ((f - 10) / 14) ** 2);
  for (const [from, len, h] of [[24, 12, 74], [36, 8, 18]] as const) {
    if (f < from + len) return 4 * h * ((f - from) / len) * (1 - (f - from) / len);
  }
  return 0;
}

export const Ident: React.FC = () => {
  const f = useCurrentFrame();
  const h = MARK.pillar.h * t(f, 0, 18);
  const word = t(f, 34, 52);
  const [x, y, w, wh] = WORD.box;
  const width = 620;
  return (
    <AbsoluteFill style={{ background: BRAND.black, opacity: 1 - t(f, 68, 74, Easing.linear) }}>
      <svg viewBox="0 0 1000 1000" style={{ position: "absolute", left: 960 - 300, top: 150, width: 600, height: 600, overflow: "visible" }}>
        <rect x={MARK.left} y={MARK.top + MARK.pillar.h - h} width={MARK.pillar.w} height={h} fill={BRAND.white} />
        <rect x={MARK.right} y={MARK.top} width={MARK.pillar.w} height={h} fill={BRAND.white} />
        <circle cx={MARK.coin.x} cy={MARK.coin.y - coinHeight(f)} r={MARK.coin.r} fill={BRAND.coin} opacity={t(f, 9, 13)} />
      </svg>
      <svg viewBox={`${x} ${y} ${w} ${wh}`} style={{ position: "absolute", left: 960 - width / 2, top: 800 + (1 - word) * 14, width, height: (width * wh) / w, opacity: word }}>
        <path d={WORD.d} fill={BRAND.white} />
      </svg>
    </AbsoluteFill>
  );
};
