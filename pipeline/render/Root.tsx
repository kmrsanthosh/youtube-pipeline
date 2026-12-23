import React from "react";
import { Composition, Still } from "remotion";
import { Documentary } from "./Documentary";
import { Ident, IDENT_FRAMES } from "./Ident";
import { sampleProps } from "./sample";
import { Thumbnail, thumbnailSample } from "./Thumbnail";
import { Tutorial, tutorialSample, type TutorialProps } from "./Tutorial";
import { Short, shortSample, type ShortProps } from "./Short";
import type { RenderProps } from "./types";

export const Root: React.FC = () => (
  <>
  <Composition
    id="Short"
    component={Short}
    defaultProps={shortSample}
    durationInFrames={shortSample.durationInFrames}
    fps={30}
    width={1080}
    height={1920}
    calculateMetadata={({ props }: { props: ShortProps }) => ({ durationInFrames: props.durationInFrames, fps: props.fps, width: props.width, height: props.height })}
  />
  <Composition id="Ident" component={Ident} durationInFrames={IDENT_FRAMES} fps={30} width={1920} height={1080} />
  <Still id="Thumbnail" component={Thumbnail} defaultProps={thumbnailSample} width={1280} height={720} />
  <Composition
    id="Tutorial"
    component={Tutorial}
    defaultProps={tutorialSample}
    durationInFrames={tutorialSample.durationInFrames}
    fps={30}
    width={1920}
    height={1080}
    calculateMetadata={({ props }: { props: TutorialProps }) => ({ durationInFrames: props.durationInFrames, fps: props.fps, width: props.width, height: props.height })}
  />
  <Composition
    id="Documentary"
    component={Documentary}
    defaultProps={sampleProps}
    durationInFrames={sampleProps.durationInFrames}
    fps={sampleProps.fps}
    width={sampleProps.width}
    height={sampleProps.height}
    calculateMetadata={({ props }: { props: RenderProps }) => ({
      durationInFrames: props.durationInFrames,
      fps: props.fps,
      width: props.width,
      height: props.height,
    })}
  />
  </>
);
