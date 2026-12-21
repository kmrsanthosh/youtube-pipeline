// The tutorial channel's frame, in the Drafting table style (plan stage 6): a blueprint grid, a
// drawing border around the real screen recording, a step list, and an engineering title block
// with the tool version and test date. The recording zooms toward each click.
import { loadFont as loadBarlow } from "@remotion/google-fonts/BarlowCondensed";
import React from "react";
import { AbsoluteFill, Audio, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { mono, sans, WRAP_CSS } from "./theme";

const barlow = loadBarlow("normal", { weights: ["500", "700"], subsets: ["latin"] }).fontFamily;

export const D = { blue: "#0F2A44", deep: "#0A1E33", chalk: "#E8EEF2", pencil: "#8FA8BD", amber: "#F2B134", sheet: "#F4F1EA" };

export interface TutorialSegment {
  from: number; // composition frame
  duration: number;
  trimBefore: number; // recording frame where the segment starts
  rate: number;
  playFrames: number; // composition frames of real playback; the rest holds the last frame
}

export interface TutorialProps {
  [key: string]: unknown;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  narration: string;
  recording: string;
  title: string;
  tool: string;
  version: string;
  testedOn: string;
  channel: string;
  segments: TutorialSegment[];
  steps: { title: string; from: number; duration: number }[];
  clicks: { frame: number; x: number; y: number }[];
  outro: { from: number; lines: string[] };
}

const SX = 60;
const SY = 60;
const SW = 1600;
const SH = 900;

/** Zoom toward the nearest click: ease in before it, hold, ease out. */
function zoomAt(frame: number, fps: number, clicks: TutorialProps["clicks"]) {
  let best = { z: 1, x: SW / 2, y: SH / 2 };
  for (const c of clicks) {
    const t = (frame - c.frame) / fps;
    if (t < -0.7 || t > 2.2) continue;
    const z =
      t < -0.1 ? interpolate(t, [-0.7, -0.1], [1, 1.45], { easing: (x) => x * x * (3 - 2 * x) })
      : t < 1.3 ? 1.45
      : interpolate(t, [1.3, 2.2], [1.45, 1], { easing: (x) => x * x * (3 - 2 * x) });
    if (z > best.z) best = { z, x: c.x, y: c.y };
  }
  return best;
}

const Grid: React.FC = () => (
  <AbsoluteFill
    style={{
      background: D.blue,
      backgroundImage: `linear-gradient(rgba(232,238,242,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(232,238,242,0.07) 1px, transparent 1px),
        linear-gradient(rgba(232,238,242,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(232,238,242,0.035) 1px, transparent 1px)`,
      backgroundSize: "120px 120px, 120px 120px, 24px 24px, 24px 24px",
    }}
  />
);

const Screen: React.FC<TutorialProps> = (p) => {
  const f = useCurrentFrame();
  const zoom = zoomAt(f, p.fps, p.clicks);
  return (
    <div style={{ position: "absolute", left: SX, top: SY, width: SW, height: SH, overflow: "hidden", background: "#fff", outline: `3px solid ${D.chalk}`, outlineOffset: 10 }}>
      <div style={{ position: "absolute", inset: 0, transform: `scale(${zoom.z})`, transformOrigin: `${(zoom.x / SW) * 100}% ${(zoom.y / SH) * 100}%` }}>
        {p.segments.map((s, i) => (
          <Sequence key={i} from={s.from} durationInFrames={s.duration} name={`segment ${i}`}>
            <Sequence durationInFrames={Math.max(1, s.playFrames)}>
              <OffthreadVideo src={staticFile(p.recording)} trimBefore={s.trimBefore} playbackRate={s.rate} muted style={{ width: SW, height: SH }} />
            </Sequence>
            {s.duration > s.playFrames ? (
              <Sequence from={s.playFrames}>
                <Freeze frame={Math.max(0, s.playFrames - 1)}>
                  <OffthreadVideo src={staticFile(p.recording)} trimBefore={s.trimBefore} playbackRate={s.rate} muted style={{ width: SW, height: SH }} />
                </Freeze>
              </Sequence>
            ) : null}
          </Sequence>
        ))}
      </div>
    </div>
  );
};

/** Dimension ticks along the drawing border, like a technical drawing. */
const Ticks: React.FC = () => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
    {Array.from({ length: 17 }, (_, i) => (
      <line key={`t${i}`} x1={SX + i * 100} y1={SY - 22} x2={SX + i * 100} y2={SY - (i % 4 === 0 ? 34 : 28)} stroke={D.pencil} strokeWidth={1.5} />
    ))}
    {Array.from({ length: 10 }, (_, i) => (
      <line key={`l${i}`} x1={SX - 22} y1={SY + i * 100} x2={SX - (i % 4 === 0 ? 34 : 28)} y2={SY + i * 100} stroke={D.pencil} strokeWidth={1.5} />
    ))}
  </svg>
);

const StepList: React.FC<{ steps: TutorialProps["steps"] }> = ({ steps }) => {
  const f = useCurrentFrame();
  const cur = steps.findIndex((s) => f >= s.from && f < s.from + s.duration);
  return (
    <div style={{ position: "absolute", left: 1700, top: SY, width: 190 }}>
      <div style={{ fontFamily: barlow, fontWeight: 700, fontSize: 30, color: D.pencil, letterSpacing: "0.08em", marginBottom: 14 }}>STEPS</div>
      {steps.map((s, i) => (
        <div key={i} style={{ display: "flex", gap: 10, marginBottom: 16, color: i === cur ? D.amber : i < cur ? D.pencil : D.chalk, opacity: i < cur ? 0.7 : 1 }}>
          <div style={{ fontFamily: barlow, fontWeight: 700, fontSize: 30, minWidth: 26 }}>{i + 1}</div>
          <div style={{ fontFamily: barlow, fontWeight: 500, fontSize: 28, lineHeight: 1.1, textTransform: "uppercase" }}>{s.title}</div>
        </div>
      ))}
    </div>
  );
};

const TitleBlock: React.FC<TutorialProps> = (p) => {
  const f = useCurrentFrame();
  const cur = p.steps.findIndex((s) => f >= s.from && f < s.from + s.duration);
  const cells: [string, string][] = [
    ["TOOL", p.tool],
    ["VERSION", p.version],
    ["TESTED", p.testedOn],
    ["STEP", cur >= 0 ? `${cur + 1} / ${p.steps.length}` : "—"],
    ["DRAWN BY", p.channel],
  ];
  return (
    <div style={{ position: "absolute", left: SX, top: 1000, width: 1830, height: 56, display: "flex", border: `2px solid ${D.chalk}` }}>
      {cells.map(([k, v], i) => (
        <div key={k} style={{ flex: i === 1 || i === 4 ? 1.4 : 1, borderLeft: i ? `2px solid ${D.chalk}` : "none", padding: "4px 12px", overflow: "hidden" }}>
          <div style={{ fontFamily: mono, fontSize: 13, color: D.pencil, letterSpacing: "0.1em" }}>{k}</div>
          <div style={{ fontFamily: barlow, fontWeight: 700, fontSize: 28, lineHeight: 1, color: k === "STEP" ? D.amber : D.chalk, whiteSpace: "nowrap", textTransform: "uppercase" }}>{v}</div>
        </div>
      ))}
    </div>
  );
};

const IntroCard: React.FC<{ title: string; sub: string }> = ({ title, sub }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 8, 95, 110], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: SX, top: SY, width: SW, height: SH, background: "rgba(10,30,51,0.88)", opacity: o, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 110px" }}>
      <div style={{ fontFamily: barlow, fontWeight: 700, fontSize: 92, lineHeight: 1, color: D.chalk, textTransform: "uppercase" }}>{title}</div>
      <div style={{ width: 220, height: 6, background: D.amber, margin: "30px 0" }} />
      <div style={{ fontFamily: mono, fontSize: 30, color: D.pencil }}>{sub}</div>
    </div>
  );
};

const OutroCard: React.FC<{ lines: string[] }> = ({ lines }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: SX + 900, top: SY + 120, width: 640, background: D.sheet, padding: "30px 36px", boxShadow: "0 18px 40px rgba(0,0,0,0.35)", transform: "rotate(-1deg)" }}>
      <div style={{ fontFamily: barlow, fontWeight: 700, fontSize: 34, color: D.blue, letterSpacing: "0.06em", marginBottom: 12 }}>WHAT THE RUN SHOWED</div>
      {lines.map((l, i) => (
        <div key={i} style={{ fontFamily: sans, fontSize: 30, lineHeight: 1.3, color: D.deep, marginBottom: 14, opacity: interpolate(f, [10 + i * 12, 22 + i * 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          <span style={{ color: "#B7791F", fontWeight: 700 }}>▸ </span>
          {l}
        </div>
      ))}
    </div>
  );
};

export const tutorialSample: TutorialProps = {
  fps: 30,
  width: 1920,
  height: 1080,
  durationInFrames: 150,
  narration: "",
  recording: "recording.webm",
  title: "Create and export a note in Notely",
  tool: "Notely",
  version: "Web app",
  testedOn: "2026-12-20",
  channel: "TODO",
  segments: [],
  steps: [{ title: "Open a new note", from: 0, duration: 150 }],
  clicks: [],
  outro: { from: 9999, lines: [] },
};

export const Tutorial: React.FC<TutorialProps> = (p) => (
  <AbsoluteFill>
    <style>{WRAP_CSS}</style>
    <Grid />
    <Ticks />
    <Screen {...p} />
    <StepList steps={p.steps} />
    <TitleBlock {...p} />
    <Sequence durationInFrames={115} name="intro card">
      <IntroCard title={p.title} sub={`Tested ${p.testedOn} · ${p.version} · a real account`} />
    </Sequence>
    <Sequence from={p.outro.from} name="outro card">
      <OutroCard lines={p.outro.lines} />
    </Sequence>
    {p.narration ? <Audio src={staticFile(p.narration)} /> : null}
  </AbsoluteFill>
);
