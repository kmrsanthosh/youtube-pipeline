// The cut: how one shot becomes the next, the source credit, and which component draws what.
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { rand } from "../seed";
import { Lamp, ShotContext, easeInOut, useShot } from "../stage";
import { C, mono } from "../theme";
import { CUT, cuesOf, lead, noteFrame } from "../timing";
import type { Enter, RenderShot } from "../types";
import { ChapterShot } from "./ChapterShot";
import { ChartShot } from "./ChartShot";
import { DocumentShot } from "./DocumentShot";
import { DoodleShot } from "./DoodleShot";
import { PriceTagShot, TableShot, ZoomShot } from "./ExplainShots";
import { MapShot } from "./MapShot";
import { NumberShot } from "./NumberShot";
import { ChangeShot, CutoutShot } from "./ObjectShots";
import { FootageShot, StagedShot, PhotoShot } from "./PictureShots";
import { FlowShot, InsightShot, ShareShot } from "./ReasonShots";
import { Scene3DShot } from "./Scene3DShot";
import { SceneShot } from "./SceneShots";
import { TimelineShot } from "./TimelineShot";
import { QuoteShot, StatementShot } from "./WordShots";

export const ShotBody: React.FC<{ shot: RenderShot }> = ({ shot }) => {
  const d = shot.data;
  const { heading, note } = shot;
  switch (d.type) {
    case "chart":
      return <ChartShot data={d} heading={heading} note={note} />;
    case "share":
      return <ShareShot data={d} heading={heading} note={note} />;
    case "insight":
      return <InsightShot data={d} heading={heading} />;
    case "flow":
      return <FlowShot data={d} heading={heading} note={note} />;
    case "document":
      return <DocumentShot data={d} note={note} />;
    case "quote":
      return <QuoteShot data={d} note={note} />;
    case "statement":
      return <StatementShot data={d} />;
    case "number":
      return <NumberShot data={d} note={note} />;
    case "timeline":
      return <TimelineShot data={d} heading={heading} note={note} />;
    case "map":
      return <MapShot data={d} heading={heading} note={note} />;
    case "scene3d":
      return <Scene3DShot data={d} heading={heading} note={note} />;
    case "scene":
      return <SceneShot data={d} heading={heading} />;
    case "photo":
      return <PhotoShot data={d} note={note} />;
    case "footage":
      return <FootageShot data={d} />;
    case "staged":
      return <StagedShot data={d} />;
    case "change":
      return <ChangeShot data={d} heading={heading} note={note} />;
    case "table":
      return <TableShot data={d} heading={heading} />;
    case "pricetag":
      return <PriceTagShot data={d} />;
    case "zoom":
      return <ZoomShot data={d} />;
    case "doodle":
      return <DoodleShot data={d} />;
    case "cutout":
      return <CutoutShot data={d} note={note} />;
    case "chapter":
      return <ChapterShot data={d} />;
  }
};

const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** Where the frame is during a transition: t runs 0 to 1, `out` for the shot that is leaving. */
function move(e: Enter, t: number, dt: number, out: boolean): { style: React.CSSProperties; blur: [number, number]; shade: number } {
  const [dx, dy] = e.dir;
  switch (e.kind) {
    case "pan": {
      const o = out ? -t : 1 - t;
      const v = Math.abs(dt);
      return { style: { transform: `translate(${dx * o * 1920}px, ${dy * o * 1080}px)` }, blur: [Math.abs(dx) * Math.min(70, v * 420), Math.abs(dy) * Math.min(70, v * 420)], shade: 0 };
    }
    case "slide":
      return out
        ? { style: { transform: `translate(${-dx * t * 130}px, ${-dy * t * 130}px) scale(${1 - t * 0.02})` }, blur: [0, 0], shade: t * 0.3 }
        : { style: { transform: `translate(${dx * (1 - t) * 1960}px, ${dy * (1 - t) * 1120}px) rotate(${dx * (1 - t) * 1.6}deg)`, boxShadow: "0 0 90px rgba(30,20,8,0.55)" }, blur: [Math.abs(dx) * Math.min(26, Math.abs(dt) * 150), Math.abs(dy) * Math.min(26, Math.abs(dt) * 150)], shade: 0 };
    case "push": // one picture at a time: they change places at the height of the blur
      return out
        ? { style: { transform: `scale(${1 + t * 0.7})`, opacity: t < 0.5 ? 1 : 0 }, blur: [t * 26, t * 26], shade: 0 }
        : { style: { transform: `scale(${1.16 - t * 0.16})`, opacity: t < 0.5 ? 0 : 1 }, blur: [(1 - t) * 26, (1 - t) * 26], shade: 0 };
    case "fade":
      if (e.bare) return { style: { opacity: smooth(out ? 1 - t / 0.55 : (t - 0.4) / 0.6) }, blur: [0, 0], shade: 0 };
      return { style: { opacity: out ? 1 : t * t * (3 - 2 * t) }, blur: [0, 0], shade: 0 };
    default:
      return { style: {}, blur: [0, 0], shade: 0 };
  }
}

/** A page runs off the bottom of the frame: it fades out there, so the source under it reads on its own. */
const PAGE_END = "linear-gradient(to bottom, #000 870px, transparent 970px)";

/**
 * Wraps a shot with both of its transitions. It mounts `lead(enter)` frames early and stays until the
 * next shot has fully arrived, so the two halves of each move overlap.
 */
export const ShotFrame: React.FC<{ shot: RenderShot; next?: Enter | null; }> = ({ shot, next = null }) => {
  const frame = useCurrentFrame();
  const { id } = shot;
  const enter = shot.enter ?? CUT;
  const pre = lead(enter);
  const dur = shot.durationInFrames;
  const cues = cuesOf(shot);
  let m: ReturnType<typeof move> = { style: {}, blur: [0, 0], shade: 0 };
  if (enter.frames > 0 && frame < enter.frames) {
    const t = enter.kind === "fade" ? (frame + 1) / (enter.frames + 1) : easeInOut(frame, 0, enter.frames);
    m = move(enter, t, t - easeInOut(frame - 1, 0, enter.frames), false);
  } else if (next && next.frames > 0) {
    const from = pre + dur - lead(next);
    if (frame >= from) {
      const t = next.bare ? (frame - from + 1) / (next.frames + 1) : easeInOut(frame, from, from + next.frames);
      m = move(next, t, t - easeInOut(frame - 1, from, from + next.frames), true);
    }
  }
  const blurred = m.blur[0] > 0.6 || m.blur[1] > 0.6;
  return (
    <ShotContext.Provider value={{ id, pre, dur, cues, noteAt: noteFrame(cues, dur), enter, first: shot.startFrame === 0, evening: shot.evening === true, drift: shot.drift, framing: shot.framing, hold: shot.hold }}>
      {blurred ? (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <filter id={`mb-${id}`} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={`${m.blur[0].toFixed(1)} ${m.blur[1].toFixed(1)}`} />
          </filter>
        </svg>
      ) : null}
      <AbsoluteFill style={{ ...m.style, ...(blurred ? { filter: `url(#mb-${id})` } : {}) }}>
        {shot.data.type === "document" && shot.sourceTag ? (
          <AbsoluteFill style={{ maskImage: PAGE_END, WebkitMaskImage: PAGE_END }}>
            <ShotBody shot={shot} />
          </AbsoluteFill>
        ) : (
          <ShotBody shot={shot} />
        )}
        {shot.evening && !["photo", "footage", "staged", "scene", "zoom"].includes(shot.data.type) && !("backdrop" in shot.data && shot.data.backdrop) && !("photo" in shot.data && shot.data.photo) ? <Lamp /> : null}
        {shot.sourceTag ? shot.sourceNew === false ? <Credit text={shot.sourceTag} /> : <SourceStamp text={shot.sourceTag} seed={id} /> : null}
        {enter.kind === "flash" ? <Flash frame={frame} /> : null}
        {m.shade > 0 ? <AbsoluteFill style={{ background: `rgba(30,20,8,${m.shade})` }} /> : null}
      </AbsoluteFill>
    </ShotContext.Provider>
  );
};

/** A camera's flash: two frames of warm white, never quite blank, gone before anyone can say what it was. */
const FLASH = [0.55, 0.9, 0.62, 0.34, 0.16, 0.06];
const Flash: React.FC<{ frame: number }> = ({ frame }) => (FLASH[frame] ? <AbsoluteFill style={{ background: "#FBF5E9", opacity: FLASH[frame] }} /> : null);

/** The first time a source is used it is stamped on the desk: never quite straight, never evenly inked. */
const SourceStamp: React.FC<{ text: string; seed: string }> = ({ text, seed }) => {
  const { f } = useShot();
  const { width } = useVideoConfig();
  if (width === 0) return null;
  const o = interpolate(f, [12, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const s = interpolate(f, [12, 16, 20], [1.5, 0.98, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute", left: 72 + rand(`${seed}sx`) * 14, bottom: 40 + rand(`${seed}sy`) * 8, opacity: o * 0.96, transform: `rotate(${-0.5 - rand(`${seed}st`) * 1.1}deg) scale(${s})`, transformOrigin: "20% 50%",
        border: `3px solid ${C.stamp}`, borderRadius: 6, padding: "7px 16px 8px", fontFamily: mono, fontWeight: 500, fontSize: 30, color: C.stamp, background: "rgba(253,250,244,0.97)", maxWidth: 1240, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      }}
    >
      SOURCE · {text}
    </div>
  );
};

/** Later uses of the same source: the same information, quietly. */
const Credit: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", left: 76, bottom: 40, fontFamily: mono, fontWeight: 500, fontSize: 28, color: "#3E3930", background: "rgba(253,250,244,0.92)", padding: "5px 13px 6px", borderRadius: 4, maxWidth: 1240, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Source: {text}</div>
);
