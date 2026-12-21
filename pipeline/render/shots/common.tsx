import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { CoffeeRing, PaperGrain, rand, useHandheld } from "../hand";
import { C, mono, serif } from "../theme";

const TRANSITIONS = ["fade", "slide", "lift", "cut"] as const;

/**
 * Every shot sits on the desk. The way it arrives varies (a fade, a sheet slid in, a lift, a hard
 * cut), the camera drifts a little like a real rig, and the paper has grain, so no two frames look
 * stamped from one template.
 */
export const ShotFrame: React.FC<{ id: string; duration: number; heading: string | null; sourceTag: string | null; children: React.ReactNode }> = ({
  id,
  duration,
  heading,
  sourceTag,
  children,
}) => {
  const f = useCurrentFrame();
  const kind = TRANSITIONS[Math.floor(rand(`${id}tr`) * TRANSITIONS.length)]!;
  const t = interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 3) });
  const opacity = kind === "cut" ? 1 : kind === "fade" ? t : Math.min(1, t * 1.6);
  const enterX = kind === "slide" ? (1 - t) * (rand(`${id}dir`) > 0.5 ? 160 : -160) : 0;
  const enterY = kind === "lift" ? (1 - t) * 40 : 0;
  const push = interpolate(f, [0, Math.max(duration, 1)], [1.0, 1.02 + rand(`${id}z`) * 0.025]);
  const hh = useHandheld(id);
  const headTilt = (rand(`${id}ht`) - 0.5) * 0.8;
  return (
    <AbsoluteFill style={{ opacity }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${45 + rand(`${id}vx`) * 10}% ${40 + rand(`${id}vy`) * 10}%, ${C.paper} 52%, ${C.desk} 100%)` }} />
      <CoffeeRing seed={id} />
      <AbsoluteFill style={{ transform: `translate(${hh.x + enterX}px, ${hh.y + enterY}px) rotate(${hh.r}deg) scale(${push})` }}>
        <AbsoluteFill style={{ top: heading ? 120 : 0 }}>{children}</AbsoluteFill>
        {heading ? (
          <div style={{ position: "absolute", top: 140, left: 120, right: 120, fontFamily: serif, fontWeight: 600, fontSize: 64, lineHeight: 1.1, color: C.ink, transform: `rotate(${headTilt}deg)`, transformOrigin: "left center" }}>
            {heading}
          </div>
        ) : null}
      </AbsoluteFill>
      {sourceTag ? <SourceStamp text={sourceTag} seed={id} /> : null}
      <PaperGrain />
    </AbsoluteFill>
  );
};

/** A rubber stamp: never quite straight, never quite evenly inked. */
export const SourceStamp: React.FC<{ text: string; seed: string }> = ({ text, seed }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [10, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const s = interpolate(f, [10, 14], [1.08, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const rot = -0.6 - rand(`${seed}st`) * 1.6;
  return (
    <div
      style={{
        position: "absolute",
        left: 92 + rand(`${seed}sx`) * 14,
        bottom: 60 + rand(`${seed}sy`) * 10,
        opacity: o * (0.82 + rand(`${seed}si`) * 0.15),
        transform: `rotate(${rot}deg) scale(${s})`,
        border: `2.5px solid ${C.graphite}`,
        borderRadius: 5,
        padding: "6px 14px",
        fontFamily: mono,
        fontSize: 28,
        color: C.graphite,
        background: "rgba(251,248,242,0.7)",
        maxWidth: 1300,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        maskImage: "linear-gradient(100deg, black 70%, rgba(0,0,0,0.75) 85%, black 100%)",
      }}
    >
      SOURCE · {text}
    </div>
  );
};

export const ease = (f: number, from: number, to: number) =>
  interpolate(f, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
