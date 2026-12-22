// Thumbnails in the house style: one object or number, one accent, two to four words, readable
// at phone size and across a room. Static (a Remotion Still), drawn with the same ink as the video.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Ink, hand, inkOpts, rand, seedOf } from "./hand";
import { Desk, Finish, Sheet } from "./stage";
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

/** Rough width of a line in ems, for fitting big type into the frame. */
const em = (s: string) => [...s].reduce((n, c) => n + (c === " " ? 0.24 : c === "%" ? 0.88 : /[.,'’iljt]/.test(c) ? 0.3 : /[A-Z$]/.test(c) ? 0.66 : 0.53), 0);

/** Two to four words over one or two strips of paper, as in the film. */
const Strips: React.FC<{ words: string; x: number; y: number; w: number; max: number; seed: string; oneLine?: boolean }> = ({ words, x, y, w, max, seed, oneLine }) => {
  const all = words.split(/\s+/).filter(Boolean);
  // The split that lets the type be largest.
  const splits = [[all.join(" ")], ...(oneLine ? [] : all.slice(1)).map((_, i) => [all.slice(0, i + 1).join(" "), all.slice(i + 1).join(" ")])];
  const sizeOf = (rows: string[]) => Math.min(max / (rows.length === 1 ? 1 : 1.12), (w - 70) / Math.max(...rows.map(em)));
  const rows = splits.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
  const size = sizeOf(rows);
  const h = size * 1.26;
  return (
    <>
      {rows.map((r, i) => (
        <Sheet key={i} x={x + i * 26} y={y + i * (h - 6)} w={em(r) * size + 70} h={h} stock="card" seed={`${seed}w${i}`} tilt={i % 2 ? 1.1 : -1.6} land={false}>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: "-0.015em", whiteSpace: "nowrap", color: C.ink }}>{r}</div>
        </Sheet>
      ))}
    </>
  );
};

/** The scene from the film, moved right so its subject stands clear of the words. */
const Scene: React.FC<{ image: string }> = ({ image }) => {
  const fade = "linear-gradient(to right, transparent 0%, black 26%)";
  return <Img src={staticFile(image)} style={{ position: "absolute", left: 250, top: -40, width: 1420, height: 799, objectFit: "cover", filter: "contrast(1.06) saturate(1.12)", maskImage: fade, WebkitMaskImage: fade }} />;
};

export const Thumbnail: React.FC<ThumbnailProps> = ({ words, display, style, image, seed, tool }) => {
  if (style === "screen") return <ScreenThumb words={words} image={image} seed={seed} tool={tool ?? ""} />;
  const s = seedOf(seed);
  const scene = style !== "number" && image;
  const big = display ? Math.min(380, 980 / em(display)) : 0;
  return (
    <AbsoluteFill style={{ background: C.desktop, overflow: "hidden" }}>
      <style>{WRAP_CSS}</style>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transform: "scale(0.6667)", transformOrigin: "0 0" }}>
        <Desk />
      </div>
      {scene ? <Scene image={image} /> : null}
      <Finish />
      {!scene && display ? (
        <>
          <Sheet x={96} y={48} w={1088} h={400} stock="ruled" seed={seed} tilt={-1.8} under={2} land={false}>
            <div style={{ position: "absolute", inset: "36px 0 0", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 700, fontSize: big, lineHeight: 1, letterSpacing: "-0.03em", color: C.signal, whiteSpace: "nowrap" }}>{display}</div>
          </Sheet>
          <Strips words={words} x={96} y={476} w={1088} max={170} seed={seed} oneLine />
        </>
      ) : null}
      {!scene && !display ? <Strips words={words} x={90} y={170} w={1080} max={230} seed={seed} /> : null}
      {scene && display && style === "object" ? (
        <>
          <div style={{ position: "absolute", left: 56, top: 40, fontFamily: serif, fontWeight: 700, fontSize: Math.min(230, 560 / em(display)), lineHeight: 1, letterSpacing: "-0.03em", color: C.signal, whiteSpace: "nowrap", textShadow: "0 3px 0 rgba(253,250,244,0.55)" }}>{display}</div>
          <Strips words={words} x={50} y={330} w={590} max={150} seed={seed} />
        </>
      ) : null}
      {scene && !(display && style === "object") ? (
        <>
          <Strips words={words} x={50} y={150} w={600} max={170} seed={seed} />
          {display ? <div style={{ position: "absolute", left: 80, top: 540, fontFamily: hand, fontWeight: 700, fontSize: 120, color: C.signal, transform: "rotate(-3deg)" }}>{display}</div> : null}
          <svg width={1280} height={720} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            {display ? null : <Ink make={(g) => g.curve([[90, 560], [260, 546], [430, 562], [580, 548]], inkOpts(s + 1, { stroke: C.signal, strokeWidth: 12, roughness: 1.5 }))} />}
          </svg>
        </>
      ) : null}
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
