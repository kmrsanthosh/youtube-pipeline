// Thumbnails in the house style: one object or number, one accent, two to four words, readable
// at phone size and across a room. Static (a Remotion Still), drawn with the same ink as the video.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Ink, PaperGrain, hand, inkOpts, rand, seedOf } from "./hand";
import { C, serif, WRAP_CSS } from "./theme";

export interface ThumbnailProps {
  [key: string]: unknown;
  words: string;
  display: string | null;
  style: "number" | "quote_scrap" | "object" | "screen";
  tool?: string;
  image: string | null; // a still from the video's 3D scene
  seed: string;
}

export const thumbnailSample: ThumbnailProps = { words: "The real business", display: "$3.3B", style: "number", image: null, seed: "t1" };

const Words: React.FC<{ text: string; size: number; color?: string; width: number }> = ({ text, size, color = C.ink, width }) => (
  <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 0.98, color, width, letterSpacing: "-0.01em" }}>{text}</div>
);

export const Thumbnail: React.FC<ThumbnailProps> = ({ words, display, style, image, seed, tool }) => {
  if (style === "screen") return <ScreenThumb words={words} image={image} seed={seed} tool={tool ?? ""} />;
  const s = seedOf(seed);
  const tilt = (rand(`${seed}t`) - 0.5) * 3;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 40% 45%, ${C.paper} 50%, ${C.desk} 100%)` }}>
      <style>{WRAP_CSS}</style>
      {style === "object" && image ? (
        <AbsoluteFill>
          <Img src={staticFile(image)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 40%" }} />
        </AbsoluteFill>
      ) : null}

      {style === "number" || (style === "object" && !image) ? (() => {
        const size = display && display.length > 5 ? 220 : 270;
        const w = (display ?? "").length * size * 0.56;
        const cx = 90 + w / 2;
        const cy = 110 + size * 0.55;
        return (
          <>
            <div style={{ position: "absolute", left: 90, top: 110, fontFamily: serif, fontWeight: 700, fontSize: size, color: C.signal, lineHeight: 1, transform: `rotate(${tilt}deg)`, whiteSpace: "nowrap" }}>
              {display ?? ""}
            </div>
            {display ? (
              <svg width={1280} height={720} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
                <Ink make={(g) => g.ellipse(cx, cy, w + 150, size * 1.3, inkOpts(s, { stroke: C.signal, strokeWidth: 8, roughness: 1.8 }))} />
              </svg>
            ) : null}
            <div style={{ position: "absolute", right: 70, bottom: 60, transform: `rotate(${-tilt / 2}deg)` }}>
              <Words text={words} size={112} width={600} />
            </div>
          </>
        );
      })() : null}

      {style === "quote_scrap" ? (
        <>
          {image ? (
            <div style={{ position: "absolute", right: 0, top: 0, width: 860, height: 720, overflow: "hidden", maskImage: "linear-gradient(to right, transparent 0%, black 35%)", WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 35%)" }}>
              <Img src={staticFile(image)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 45%" }} />
            </div>
          ) : null}
          <div
            style={{
              position: "absolute",
              left: 70,
              top: 170,
              width: image ? 640 : 900,
              padding: "48px 56px 56px",
              background: C.sheet,
              boxShadow: "0 22px 40px rgba(60,45,25,0.28)",
              transform: `rotate(${tilt - 2.5}deg)`,
              clipPath: "polygon(0 4%, 6% 0, 18% 3%, 33% 0, 51% 2%, 68% 0, 84% 3%, 100% 1%, 99% 96%, 87% 100%, 70% 97%, 52% 100%, 35% 97%, 17% 100%, 2% 97%)",
            }}
          >
            <Words text={words} size={image ? 112 : 140} width={image ? 540 : 800} />
            <svg width={520} height={40} style={{ overflow: "visible", marginTop: 10 }}>
              <Ink make={(g) => g.curve([[0, 22], [180, 12], [360, 26], [500, 14]], inkOpts(s + 1, { stroke: C.signal, strokeWidth: 9, roughness: 1.5 }))} />
            </svg>
            {display ? <div style={{ fontFamily: hand, fontWeight: 700, fontSize: 110, color: C.signal, marginTop: 6 }}>{display}</div> : null}
          </div>
        </>
      ) : null}

      {style === "object" && image ? (
        <>
          <div style={{ position: "absolute", left: 60, top: 60, padding: "18px 28px", background: "rgba(251,248,242,0.92)", transform: `rotate(${tilt}deg)` }}>
            <Words text={words} size={96} width={620} />
          </div>
          {display ? <div style={{ position: "absolute", right: 70, bottom: 50, fontFamily: serif, fontWeight: 700, fontSize: 190, color: C.signal, textShadow: "0 4px 18px rgba(251,248,242,0.9)" }}>{display}</div> : null}
        </>
      ) : null}
      <PaperGrain />
    </AbsoluteFill>
  );
};

/** Tutorial thumbnails, Drafting table style: the real screen, a blueprint panel, two to four words. */
const ScreenThumb: React.FC<{ words: string; image: string | null; seed: string; tool: string }> = ({ words, image, seed, tool }) => {
  const s = seedOf(seed);
  return (
    <AbsoluteFill style={{ background: "#0F2A44", backgroundImage: "linear-gradient(rgba(232,238,242,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(232,238,242,0.08) 1px, transparent 1px)", backgroundSize: "64px 64px" }}>
      {image ? (
        <div style={{ position: "absolute", right: 40, top: 70, width: 760, height: 428, overflow: "hidden", outline: "4px solid #E8EEF2", outlineOffset: 8, transform: `rotate(${(rand(`${seed}r`) - 0.5) * 2}deg)` }}>
          <Img src={staticFile(image)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%" }} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 60, top: 90, width: 520 }}>
        {tool ? <div style={{ fontFamily: serif, fontSize: 44, color: "#F2B134", fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }}>{tool}</div> : null}
        <div style={{ fontFamily: serif, fontWeight: 700, fontSize: 104, lineHeight: 0.98, color: "#E8EEF2", marginTop: 10 }}>{words}</div>
        <svg width={400} height={40} style={{ overflow: "visible", marginTop: 14 }}>
          <Ink make={(g) => g.curve([[0, 20], [140, 10], [280, 24], [380, 12]], inkOpts(s, { stroke: "#F2B134", strokeWidth: 9, roughness: 1.4 }))} />
        </svg>
      </div>
      <div style={{ position: "absolute", left: 60, bottom: 50, fontFamily: "monospace", fontSize: 30, color: "#8FA8BD", letterSpacing: "0.1em" }}>TESTED ON A REAL ACCOUNT</div>
    </AbsoluteFill>
  );
};
