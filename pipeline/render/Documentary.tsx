import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ShotFrame } from "./shots/Frame";
import { Finish } from "./stage";
import { C, sans, WRAP_CSS } from "./theme";
import { lead } from "./timing";
import type { RenderProps, RenderShot } from "./types";

const Captions: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", bottom: 70, width: "100%", display: "flex", justifyContent: "center" }}>
    <div style={{ maxWidth: 1400, background: "rgba(28,27,25,0.82)", color: C.sheet, fontFamily: sans, fontSize: 40, lineHeight: 1.3, padding: "10px 22px", borderRadius: 6, textAlign: "center" }}>{text}</div>
  </div>
);

/** The window's light falls on the desk, not on photographs and film: those have light of their own. */
const Room: React.FC<{ shots: RenderShot[] }> = ({ shots }) => {
  const f = useCurrentFrame();
  const lit = (s: RenderShot | undefined) => {
    const d = s?.data;
    return !d || !(d.type === "photo" || d.type === "footage" || d.type === "staged" || d.type === "scene" || d.type === "zoom" || ("photo" in d && d.photo) || ("backdrop" in d && d.backdrop)) ? 1 : 0;
  };
  const from = (s: RenderShot) => s.startFrame - Math.min(lead(s.enter), s.startFrame);
  const i = Math.max(0, shots.findLastIndex((s) => from(s) <= f));
  const s = shots[i];
  // The light changes with the picture: at once on a cut, over the length of a dissolve.
  const t = s?.enter?.kind === "fade" && s.enter.frames > 0 ? Math.min(1, (f - from(s) + 1) / (s.enter.frames + 1)) : 1;
  return <Finish light={lit(s) * t + lit(shots[i - 1] ?? s) * (1 - t)} />;
};

export const Documentary: React.FC<RenderProps> = (props) => (
  <AbsoluteFill style={{ background: C.desktop }}>
    <style>{WRAP_CSS}</style>
    {props.shots.map((s, i) => {
      const next = props.shots[i + 1]?.enter ?? null;
      const pre = Math.min(lead(s.enter), s.startFrame);
      // Stay on screen until the next shot has fully arrived. On a cut that is at once: a page is
      // see-through at its foot, and the last picture must not show there.
      const tail = !next ? 0 : next.kind === "cut" ? -lead(next) : next.frames - lead(next);
      return (
        <Sequence key={s.id} from={s.startFrame - pre} durationInFrames={pre + s.durationInFrames + tail} name={`${s.id} ${s.data.type}`}>
          <ShotFrame shot={s} next={next} />
        </Sequence>
      );
    })}
    <Room shots={props.shots} />
    {props.captions?.map((c, i) => (
      <Sequence key={`cap${i}`} from={c.startFrame} durationInFrames={Math.max(1, c.endFrame - c.startFrame)} name="caption">
        <Captions text={c.text} />
      </Sequence>
    ))}
    {props.audio ? <Audio src={staticFile(props.audio)} /> : null}
  </AbsoluteFill>
);
