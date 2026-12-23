// Thumbnails in the house style: one object or number, one accent, two to four words, readable
// at phone size and across a room. Static (a Remotion Still), drawn with the same ink as the video.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Ink, hand, inkOpts, rand, seedOf } from "./hand";
import { Desk, Finish, Sheet } from "./stage";
import { ThingArt } from "./shots/things";
import { C, serif, WRAP_CSS } from "./theme";
import type { Thing } from "./types";

export interface ThumbnailProps {
  [key: string]: unknown;
  words: string;
  display: string | null;
  style: "photo" | "number" | "quote_scrap" | "object" | "screen";
  focus?: { x: number; y: number } | null; // photo style: where the subject is
  tool?: string;
  thing?: Thing | null; // the object the video turns on
  mark?: "none" | "cross" | "circle";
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

/**
 * One object and a few words on the dark desk. Light type on dark, and nothing else: it has to be
 * understood at 160 pixels wide, between two brighter thumbnails.
 */
const ObjectThumb: React.FC<{ words: string; display: string | null; thing: Thing; mark: "none" | "cross" | "circle"; seed: string }> = ({ words, display, thing, mark, seed }) => {
  const s = seedOf(seed);
  const all = words.split(/\s+/).filter(Boolean);
  const W = 640;
  const splits = all.map((_, i) => [all.slice(0, i + 1).join(" "), all.slice(i + 1).join(" ")].filter(Boolean));
  const sizeOf = (rows: string[]) => Math.min(190, W / Math.max(...rows.map(em)));
  const rows = splits.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a), [all.join(" ")]);
  const size = sizeOf(rows);
  const top = 360 - ((display ? 250 : 0) + rows.length * size * 1.04) / 2;
  return (
    <AbsoluteFill style={{ background: C.night, overflow: "hidden" }}>
      <style>{WRAP_CSS}</style>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transform: "scale(0.6667)", transformOrigin: "0 0" }}>
        <Desk dark />
      </div>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 48% 72% at 74% 50%, rgba(255,214,150,0.42), transparent 74%), linear-gradient(90deg, rgba(14,9,4,0.62), rgba(14,9,4,0.10) 62%)" }} />
      <div style={{ position: "absolute", left: 690, top: 62, width: 590, height: 590, transform: `rotate(${rand(`${seed}r`) > 0.5 ? 6 : -6}deg)` }}>
        <ThingArt thing={thing} size={590} lift={0.35} />
      </div>
      {mark !== "none" ? (
        <svg width={1280} height={720} style={{ position: "absolute", inset: 0 }}>
          {mark === "cross" ? (
            <>
              <Ink make={(g) => g.line(760, 130, 1210, 590, inkOpts(s, { stroke: "#F0501A", strokeWidth: 30, roughness: 2 }))} />
              <Ink make={(g) => g.line(1210, 130, 760, 590, inkOpts(s + 1, { stroke: "#F0501A", strokeWidth: 30, roughness: 2 }))} />
            </>
          ) : (
            <Ink make={(g) => g.ellipse(985, 358, 590, 600, inkOpts(s, { stroke: "#F0501A", strokeWidth: 18, roughness: 1.5 }))} />
          )}
        </svg>
      ) : null}
      <div style={{ position: "absolute", left: 56, top, width: W, fontFamily: serif, fontWeight: 700, letterSpacing: "-0.02em", whiteSpace: "nowrap", textShadow: "0 4px 18px rgba(10,6,2,0.7)" }}>
        {display ? <div style={{ height: 250, display: "flex", alignItems: "center", fontSize: Math.min(270, W / em(display)), lineHeight: 1, color: "#FF9A5C" }}>{display}</div> : null}
        {rows.map((r, i) => (
          <div key={i} style={{ fontSize: size, lineHeight: 1.04, color: "#FFF9EC" }}>{r}</div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/**
 * A real photograph from the film: one subject, everything else in shadow, and few words or none.
 * Dark around one bright thing is what still reads at the size of a stamp.
 */
const PhotoThumb: React.FC<{ image: string; words: string; display: string | null; focus: { x: number; y: number }; mark: "none" | "cross" | "circle"; seed: string }> = ({ image, words, display, focus, mark, seed }) => {
  const type = Boolean(words.trim() || display);
  const left = focus.x >= 0.5; // the type goes where the subject isn't
  // With type beside it, the picture slides over so that the subject sits in the free part.
  const z = type ? 1.3 : 1.12;
  const want = type ? (left ? 0.7 : 0.3) : 0.5;
  const dx = Math.max(-(z - 1) / 2, Math.min((z - 1) / 2, (want - 0.5) - (focus.x - 0.5) * z));
  const dy = Math.max(-(z - 1) / 2, Math.min((z - 1) / 2, -(focus.y - 0.5) * z));
  const sx = 0.5 + (focus.x - 0.5) * z + dx;
  const sy = 0.5 + (focus.y - 0.5) * z + dy;
  const all = words.split(/\s+/).filter(Boolean);
  const W = 560;
  const splits = all.map((_, i) => [all.slice(0, i + 1).join(" "), all.slice(i + 1).join(" ")].filter(Boolean));
  const sizeOf = (rows: string[]) => Math.min(170, W / Math.max(1, ...rows.map(em)));
  const rows = splits.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a), all.length ? [all.join(" ")] : []);
  const size = sizeOf(rows);
  return (
    <AbsoluteFill style={{ background: "#0B0907", overflow: "hidden" }}>
      <style>{WRAP_CSS}</style>
      <Img src={staticFile(image)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", transform: `translate(${dx * 100}%, ${dy * 100}%) scale(${z})`, filter: "contrast(1.16) saturate(1.18)" }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 46% 68% at ${sx * 100}% ${sy * 100}%, transparent 45%, rgba(8,6,4,0.62) 100%)` }} />
      {type ? <AbsoluteFill style={{ background: `linear-gradient(${left ? 90 : 270}deg, rgba(8,6,4,0.94) 0%, rgba(8,6,4,0.8) 34%, transparent 66%)` }} /> : null}
      {mark === "circle" ? (
        <svg width={1280} height={720} style={{ position: "absolute", inset: 0 }}>
          <Ink make={(g) => g.ellipse(Math.max(210, Math.min(1070, sx * 1280)), Math.max(200, Math.min(520, sy * 720)), 380, 340, inkOpts(seedOf(seed), { stroke: "#F0321A", strokeWidth: 17, roughness: 1.6 }))} />
        </svg>
      ) : null}
      {type ? (
        <div style={{ position: "absolute", [left ? "left" : "right"]: 54, top: 0, bottom: 0, width: W, display: "flex", flexDirection: "column", justifyContent: "center", fontFamily: serif, fontWeight: 700, letterSpacing: "-0.02em", whiteSpace: "nowrap", textShadow: "0 4px 22px rgba(0,0,0,0.85)" }}>
          {display ? <div style={{ fontSize: Math.min(230, W / em(display)), lineHeight: 1.06, color: "#FF6A3C" }}>{display}</div> : null}
          {rows.map((r, i) => <div key={i} style={{ fontSize: size, lineHeight: 1.04, color: "#FFF9EC" }}>{r}</div>)}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const Thumbnail: React.FC<ThumbnailProps> = ({ words, display, style, image, seed, tool, thing, mark, focus }) => {
  if (style === "photo" && image) return <PhotoThumb image={image} words={words} display={display} focus={focus ?? { x: 0.5, y: 0.45 }} mark={mark ?? "none"} seed={seed} />;
  if (style === "screen") return <ScreenThumb words={words} image={image} seed={seed} tool={tool ?? ""} />;
  if (style === "object" && thing) return <ObjectThumb words={words} display={display} thing={thing} mark={mark ?? "none"} seed={seed} />;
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
