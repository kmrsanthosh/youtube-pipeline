// The cut: how one shot becomes the next, the source credit, and which component draws what.
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { onPaper, PRINT } from "../palette";
import { IN_LIGHT, ON_PAPER } from "../room";
import { ShotContext, easeInOut, useShot } from "../stage";
import { held, tearFront } from "../cut";
import { sans } from "../theme";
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
import { ComparisonShot, TransferShot } from "./SequenceShots";
import { SceneShot } from "./SceneShots";
import { TimelineShot } from "./TimelineShot";
import { QuoteShot, StatementShot } from "./WordShots";

export const ShotBody: React.FC<{ shot: RenderShot }> = ({ shot }) => {
  const d = shot.data;
  const { heading, note } = shot;
  if (shot.comparison) return <ComparisonShot comparison={shot.comparison} heading={heading} />;
  if (shot.transfer && d.type === "flow") return <TransferShot data={d} heading={heading} at={shot.transfer.at} />;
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
        : { style: { transform: `translate(${dx * (1 - t) * 1960}px, ${dy * (1 - t) * 1120}px) rotate(${dx * (1 - t) * 1.6}deg)`, boxShadow: "0 0 90px rgba(28,18,10,0.55)" }, blur: [Math.abs(dx) * Math.min(26, Math.abs(dt) * 150), Math.abs(dy) * Math.min(26, Math.abs(dt) * 150)], shade: 0 };
    case "push": // one picture at a time: they change places at the height of the blur
      return out
        ? { style: { transform: `scale(${1 + t * 0.7})`, opacity: t < 0.5 ? 1 : 0 }, blur: [t * 26, t * 26], shade: 0 }
        : { style: { transform: `scale(${1.16 - t * 0.16})`, opacity: t < 0.5 ? 0 : 1 }, blur: [(1 - t) * 26, (1 - t) * 26], shade: 0 };
    case "fade":
      if (e.bare) return { style: { opacity: smooth(out ? 1 - t / 0.55 : (t - 0.4) / 0.6) }, blur: [0, 0], shade: 0 };
      return { style: { opacity: out ? 1 : t * t * (3 - 2 * t) }, blur: [0, 0], shade: 0 };
    case "tear": // the sheet below gives a little as the new one is drawn over it
      return out ? { style: { transform: `translate(${-dx * t * 46}px, ${-dy * t * 30}px)` }, blur: [0, 0], shade: t * 0.16 } : { style: {}, blur: [0, 0], shade: 0 };
    default:
      return { style: {}, blur: [0, 0], shade: 0 };
  }
}

/**
 * Wraps a shot with both of its transitions. It mounts `lead(enter)` frames early and stays until the
 * next shot has fully arrived, so the two halves of each move overlap.
 */
export const ShotFrame: React.FC<{ shot: RenderShot; next?: Enter | null; }> = ({ shot, next = null }) => {
  const frame = useCurrentFrame();
  const { id } = shot;
  const paper = !!shot.comparison || onPaper(shot.data);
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
  // Paper is pulled across by hand: it moves in poses, and its torn front leads.
  const tear = enter.kind === "tear" && frame < enter.frames ? tearFront(easeInOut(Math.min(enter.frames, held(frame) + 1), -2, enter.frames), enter.dir, 1920, 1080, id) : null;
  const blurred = m.blur[0] > 0.6 || m.blur[1] > 0.6;
  return (
    <ShotContext.Provider value={{ id, paper, intent: shot.direction?.intent, curve: shot.curve, pre, dur, cues, noteAt: noteFrame(cues, dur), enter, first: shot.startFrame === 0, tone: shot.tone ?? "ember", drift: shot.drift, framing: shot.framing, hold: shot.hold }}>
      {paper && next?.bare && frame >= pre + dur - lead(next) && <AbsoluteFill style={{ background: PRINT.paper }} />}
      {blurred ? (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <filter id={`mb-${id}`} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={`${m.blur[0].toFixed(1)} ${m.blur[1].toFixed(1)}`} />
          </filter>
        </svg>
      ) : null}
      {tear ? (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "hidden", filter: "drop-shadow(0 0 5px rgba(40,24,10,0.5)) drop-shadow(0 10px 34px rgba(40,24,10,0.5))" }}>
          <path d={tear.rim} fill="#FFFBF0" />
        </svg>
      ) : null}
      <AbsoluteFill style={{ ...(tear ? { clipPath: tear.clip } : {}), ...(paper ? ON_PAPER : IN_LIGHT), ...m.style, ...(blurred ? { filter: `url(#mb-${id})` } : {}) }}>
        {shot.curve ? <svg width="0" height="0" style={{position:"absolute"}}>
          <filter id={`grade-${id}`} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={shot.curve.join(" ")} />
              <feFuncG type="table" tableValues={shot.curve.join(" ")} />
              <feFuncB type="table" tableValues={shot.curve.join(" ")} />
            </feComponentTransfer>
          </filter>
        </svg> : null}
        <ShotBody shot={shot} />
        {shot.sourceTag && shot.sourceNew !== false ? <Source text={shot.sourceTag} paper={paper || panelLeft(shot.data)} /> : null}
        {enter.kind === "flash" ? <Flash frame={frame} /> : null}
        {m.shade > 0 ? <AbsoluteFill style={{ background: `rgba(28,18,10,${m.shade})` }} /> : null}
      </AbsoluteFill>
    </ShotContext.Provider>
  );
};

/** A camera's flash: two frames of warm white, never quite blank, gone before anyone can say what it was. */
const FLASH = [0.55, 0.9, 0.62, 0.34, 0.16, 0.06];
const Flash: React.FC<{ frame: number }> = ({ frame }) => (FLASH[frame] ? <AbsoluteFill style={{ background: PRINT.sheet, opacity: FLASH[frame] }} /> : null);

/** Where a fact comes from: the picture credits' quiet type at the other corner, a little larger because this one is
 * meant to be read. It stays for a few seconds; a run of shots from one source says so once. */
const SOURCE_STAYS = 150;
/** Type over a photograph stands on a sheet of paper (`Behind`); on the left it lies under the source line too. */
const panelLeft = (d: RenderShot["data"]) => (d.type === "number" || d.type === "statement") && !!d.backdrop && d.backdrop.focus.x >= 0.5;
const Source: React.FC<{ text: string; paper: boolean }> = ({ text, paper }) => {
  const { f } = useShot();
  const opacity = interpolate(f, [6, 18, SOURCE_STAYS, SOURCE_STAYS + 24], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity }}>
      {!paper && <div style={{ position: "absolute", left: 0, bottom: 0, width: 1250, height: 190, background: "radial-gradient(ellipse 100% 100% at 0% 100%, #1C1511DC, transparent)" }} />}
      <div style={{ position: "absolute", left: 24, bottom: 18, maxWidth: 1100, fontFamily: sans, fontWeight: 400, fontSize: 26, lineHeight: 1.2, color: paper ? PRINT.graphite : PRINT.sheet, background: paper ? PRINT.paper + "ED" : undefined, padding: "3px 9px", textShadow: paper ? undefined : "0 1px 3px #000", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Source: {text}</div>
    </AbsoluteFill>
  );
};
