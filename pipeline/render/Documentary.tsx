import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ChartShot } from "./shots/ChartShot";
import { DocumentShot } from "./shots/DocumentShot";
import { NumberShot } from "./shots/NumberShot";
import { PhotoShot } from "./shots/PhotoShot";
import { QuoteShot } from "./shots/QuoteShot";
import { Scene3DShot } from "./shots/Scene3DShot";
import { TimelineShot } from "./shots/TimelineShot";
import { ShotFrame } from "./shots/common";
import { C, sans, WRAP_CSS } from "./theme";
import { musicVolumeAt } from "./ducking";
import type { RenderProps, RenderShot } from "./types";

export const ShotBody: React.FC<{ shot: RenderShot }> = ({ shot }) => {
  const d = shot.data;
  const common = { id: shot.id, note: shot.note };
  switch (d.type) {
    case "chart":
      return <ChartShot {...common} data={d} />;
    case "document":
      return <DocumentShot {...common} data={d} />;
    case "quote":
      return <QuoteShot {...common} data={d} />;
    case "number":
      return <NumberShot {...common} data={d} />;
    case "timeline":
      return <TimelineShot {...common} data={d} />;
    case "scene3d":
      return <Scene3DShot {...common} data={d} duration={shot.durationInFrames} offsetTop={shot.heading ? 120 : 0} />;
    case "photo":
      return <PhotoShot {...common} data={d} duration={shot.durationInFrames} />;
  }
};

const ChapterBand: React.FC<{ title: string }> = ({ title }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 10, 80, 95], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const x = interpolate(f, [0, 12], [-40, 0], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 64, left: 96, opacity: o, transform: `translateX(${x}px)`, display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ width: 14, height: 14, background: C.signal, borderRadius: 2 }} />
      <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 30, letterSpacing: "0.08em", textTransform: "uppercase", color: C.ink, transform: "rotate(-0.6deg)" }}>{title}</div>
    </div>
  );
};

const Captions: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", bottom: 70, width: "100%", display: "flex", justifyContent: "center" }}>
    <div style={{ maxWidth: 1400, background: "rgba(28,27,25,0.82)", color: C.sheet, fontFamily: sans, fontSize: 40, lineHeight: 1.3, padding: "10px 22px", borderRadius: 6, textAlign: "center" }}>{text}</div>
  </div>
);

export const Documentary: React.FC<RenderProps> = (props) => (
  <AbsoluteFill style={{ background: C.paper }}>
    <style>{WRAP_CSS}</style>
    {props.shots.map((s) => (
      <Sequence key={s.id} from={s.startFrame} durationInFrames={s.durationInFrames} name={`${s.id} ${s.data.type}`}>
        <ShotFrame id={s.id} duration={s.durationInFrames} heading={s.heading} sourceTag={s.sourceTag}>
          <ShotBody shot={s} />
        </ShotFrame>
      </Sequence>
    ))}
    {props.chapters.map((c, i) => (
      <Sequence key={`ch${i}`} from={c.startFrame} durationInFrames={100} name={`chapter ${c.title}`}>
        <ChapterBand title={c.title} />
      </Sequence>
    ))}
    {props.captions?.map((c, i) => (
      <Sequence key={`cap${i}`} from={c.startFrame} durationInFrames={Math.max(1, c.endFrame - c.startFrame)} name="caption">
        <Captions text={c.text} />
      </Sequence>
    ))}
    {props.narration ? <Audio src={staticFile(props.narration)} /> : null}
    {props.music ? (
      <Audio
        src={staticFile(props.music)}
        loop
        volume={(f) =>
          musicVolumeAt(f, { speech: props.musicDuck, fps: props.fps, totalFrames: props.durationInFrames, under: props.musicVolume * 0.6, open: props.musicVolume * 2, rampSeconds: 0.35, fadeOutSeconds: 1.5 })
        }
      />
    ) : null}
  </AbsoluteFill>
);
