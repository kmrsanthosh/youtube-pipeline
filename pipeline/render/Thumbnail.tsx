// Thumbnails: one large subject, a few boxed words, at most one thing pointing at it, readable in a
// sidebar and across a room (research_notes/"YouTube discovery"/title_thumbnail_study_2026-12.md). Static (a Remotion Still), drawn with the same ink as the video.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { loadFont as loadBarlow } from "@remotion/google-fonts/BarlowCondensed";
import { Arrow, Ink, hand, inkOpts, rand, seedOf } from "./hand";
import { Desk, Finish, Sheet, TEX } from "./stage";
import { ThingArt } from "./shots/things";
import { C, serif, WRAP_CSS } from "./theme";
import type { Thing } from "./types";

/** Heavy condensed capitals: the most letters at a size that still reads in a sidebar. */
const caption = loadBarlow("normal", { weights: ["800"], subsets: ["latin"] }).fontFamily;

/** A photograph and where its subject is: centre, height and width, as fractions of the picture. */
export interface ThumbPic {
  src: string;
  width: number;
  height: number;
  focus: { x: number; y: number };
  subject: number;
  wide?: number;
}

export interface ThumbnailProps {
  [key: string]: unknown;
  words: string;
  display: string | null;
  style: "photo" | "split" | "board" | "number" | "quote_scrap" | "object" | "screen";
  pics?: ThumbPic[]; // photo: one; split: two; board: the main one, then up to three smaller ones
  label?: string | null; // photo: a small tag pinned to the subject itself
  labels?: string[]; // split: one per side
  spotlight?: boolean; // photo: everything but the subject goes dark and grey
  tool?: string;
  thing?: Thing | null; // the object the video turns on
  mark?: "none" | "cross" | "circle" | "arrow" | "fall";
  type?: "boxes" | "headline"; // photo and split: words on small cards, or right across the picture
  accent?: string | null; // headline: the one word in orange
  image: string | null; // a still from the video's 3D scene
  seed: string;
}

export const thumbnailSample: ThumbnailProps = { words: "The real business", display: "$3.3B", style: "number", image: null, seed: "t1" };

const W = 1280;
const H = 720;
const ORANGE = "#F07A3A"; // the coin in the logo
const RED = "#F0321A";
const CREAM = "#FFF9EC";
const INK = "#14110D";

/** Rough width of a line in ems, for fitting big type into the frame. */
const em = (s: string) => [...s].reduce((n, c) => n + (c === " " ? 0.24 : c === "%" ? 0.88 : /[.,'’iljt]/.test(c) ? 0.3 : /[A-Z$]/.test(c) ? 0.66 : 0.53), 0);

/** The same for the boxed capitals. */
const caps = (s: string) => [...s].reduce((n, c) => n + (c === " " ? 0.2 : /[MW%]/.test(c) ? 0.74 : /[I.,'’!:]/.test(c) ? 0.27 : 0.53), 0);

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

/** Boxed capitals: every line its own card, so the words read over any picture. The figure, if there is one, comes first and largest. */
const Tag: React.FC<{ words: string; display?: string | null; max: number; width: number; align?: "left" | "center" | "right" }> = ({ words, display, max, width, align = "left" }) => {
  const all = words.toUpperCase().split(/\s+/).filter(Boolean);
  // The line breaks that let the type be largest, on at most three lines.
  const ways: string[][] = all.length ? [[all.join(" ")]] : [];
  for (let i = 1; i < all.length; i++) {
    ways.push([all.slice(0, i).join(" "), all.slice(i).join(" ")]);
    for (let j = i + 1; j < all.length; j++) ways.push([all.slice(0, i).join(" "), all.slice(i, j).join(" "), all.slice(j).join(" ")]);
  }
  const fit = (rows: string[]) => Math.min(max / (1 + (rows.length - 1) * 0.16), (width - 44) / Math.max(...rows.map(caps)));
  // Fewer lines unless more make the type clearly larger; among equals, the evenest lines.
  const widest = (rows: string[]) => Math.max(...rows.map(caps));
  const rows = ways.length ? ways.reduce((a, b) => (fit(b) > fit(a) * 1.08 || (b.length === a.length && fit(b) >= fit(a) * 0.99 && widest(b) < widest(a)) ? b : a)) : [];
  const size = rows.length ? fit(rows) : 0;
  const big = display ? Math.min(max * 1.45, (width - 44) / caps(display)) : 0;
  const card = (bg: string, color: string, fs: number): React.CSSProperties => ({ background: bg, color, fontFamily: caption, fontWeight: 800, fontSize: fs, lineHeight: 0.98, padding: `${fs * 0.05}px 22px ${fs * 0.09}px`, whiteSpace: "nowrap", boxShadow: "0 8px 26px rgba(0,0,0,0.45)" });
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center", transform: "rotate(-1.6deg)" }}>
      {display ? <div style={card(ORANGE, INK, big)}>{display}</div> : null}
      {rows.map((r, i) => (
        <div key={i} style={{ ...card(CREAM, INK, size), marginTop: i || display ? -2 : 0 }}>{r}</div>
      ))}
    </div>
  );
};

/** One or two lines right across the picture, as large as they go: read before the picture is, even on a phone. */
export function headlineRows(words: string, width = W - 76, most = 250): { rows: string[]; size: number } {
  const all = words.toUpperCase().split(/\s+/).filter(Boolean);
  const ways = all.length ? [[all.join(" ")], ...all.slice(1).map((_, i) => [all.slice(0, i + 1).join(" "), all.slice(i + 1).join(" ")])] : [];
  const size = (rows: string[]) => Math.min(rows.length === 1 ? most : most * 0.56, width / Math.max(...rows.map(caps)));
  // A second line costs picture, so it has to make the type clearly larger.
  const rows = ways.reduce<string[]>((a, b) => (!a.length || size(b) > size(a) * 1.15 || (b.length === a.length && size(b) > size(a)) ? b : a), []);
  return { rows, size: rows.length ? size(rows) : 0 };
}

const Headline: React.FC<{ words: string; display: string | null; accent: string | null; top: boolean }> = ({ words, display, accent, top }) => {
  // The figure is part of the sentence here, and the word in colour unless another was chosen.
  const { rows, size } = headlineRows([display, words].filter(Boolean).join(" "));
  const lit = (accent || display || "").toUpperCase().split(/\s+/).filter(Boolean);
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, [top ? "top" : "bottom"]: 0, height: rows.length * size + 120, background: `linear-gradient(to ${top ? "bottom" : "top"}, rgba(6,5,4,0.82) 0%, rgba(6,5,4,0.5) 55%, transparent 100%)` }} />
      {/* The bottom right corner is YouTube's: the last line stands clear of the length printed there. */}
      <div style={{ position: "absolute", left: 38, right: 38, [top ? "top" : "bottom"]: top ? 26 : 58, display: "flex", flexDirection: "column", alignItems: "center" }}>
        {rows.map((r, i) => (
          <div key={i} style={{ fontFamily: caption, fontWeight: 800, fontSize: size, lineHeight: 0.94, whiteSpace: "pre", color: "#FFFFFF", WebkitTextStroke: `${size * 0.09}px #0A0806`, paintOrder: "stroke fill", textShadow: "0 8px 24px rgba(0,0,0,0.7)" }}>
            {r.split(" ").map((w, k) => <span key={k} style={{ color: lit.includes(w) ? "#FF8A3D" : "#FFFFFF" }}>{k ? ` ${w}` : w}</span>)}
          </div>
        ))}
      </div>
    </>
  );
};

/** A small tag on the thing itself, with a line to it. */
const Callout: React.FC<{ text: string; x: number; y: number; toX: number; toY: number; seed: string }> = ({ text, x, y, toX, toY, seed }) => {
  const size = Math.min(104, 400 / caps(text.toUpperCase()));
  return (
    <>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <Ink make={(g) => g.line(x, y, toX, toY, inkOpts(seedOf(seed), { stroke: ORANGE, strokeWidth: 10, roughness: 0.8 }))} />
        <circle cx={toX} cy={toY} r={14} fill={ORANGE} />
      </svg>
      <div style={{ position: "absolute", left: x, top: y, transform: "translate(-50%, -50%)", background: ORANGE, color: INK, fontFamily: caption, fontWeight: 800, fontSize: size, lineHeight: 1, padding: "4px 18px 8px", whiteSpace: "nowrap", boxShadow: "0 6px 20px rgba(0,0,0,0.5)" }}>{text.toUpperCase()}</div>
    </>
  );
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Places a photograph in a frame so that its subject is `share` of the frame's height (less for a wide
 * one, which has to fit across), with its centre at (atX, atY) as far as the picture's edges allow. Never enlarged past what its pixels can bear.
 */
export function framePicture(pic: Pick<ThumbPic, "width" | "height" | "focus" | "subject" | "wide">, w: number, h: number, share: number, atX: number, atY: number) {
  const cover = Math.max(w / pic.width, h / pic.height);
  const wanted = Math.min((share * h) / (Math.max(0.05, pic.subject) * pic.height), (0.84 * w) / (Math.max(0.05, pic.wide ?? 0.05) * pic.width));
  const scale = clamp(wanted, cover, Math.max(cover, Math.min(cover * 3.2, 1.5)));
  const [pw, ph] = [pic.width * scale, pic.height * scale];
  const left = clamp(atX * w - pic.focus.x * pw, w - pw, 0);
  const top = clamp(atY * h - pic.focus.y * ph, h - ph, 0);
  return { left, top, width: pw, height: ph, cx: left + pic.focus.x * pw, cy: top + pic.focus.y * ph, tall: Math.min(h, pic.subject * ph), wide: Math.min(w, (pic.wide ?? pic.subject * 1.12 * (pic.height / pic.width)) * pw) };
}

/** Where the words go: the corner that hides least of the subject. Never bottom right, where YouTube prints the length. */
export function tagCorner(cx: number, cy: number, wide = 200, tall = 200): "bottom-left" | "top-left" | "top-right" {
  const [tw, th] = [640, 230];
  const spots = [["bottom-left", 38, H - 38 - th], ["top-left", 38, 38], ["top-right", W - 38 - tw, 38]] as const;
  const hides = (x: number, y: number) => Math.max(0, Math.min(x + tw, cx + wide / 2) - Math.max(x, cx - wide / 2)) * Math.max(0, Math.min(y + th, cy + tall / 2) - Math.max(y, cy - tall / 2));
  // Bottom left is where viewers of this genre are used to finding them, so it wins a tie.
  return spots.reduce((a, b) => (hides(b[1], b[2]) < hides(a[1], a[2]) * 0.8 ? b : a))[0];
}

/** A line that steps down and off the picture. For something that really fell: sales, a share price, a chain of shops. */
const Fall: React.FC<{ from: number }> = ({ from }) => {
  // It starts beside the subject, so that it never crosses the name people should read.
  const at = (x: number, y: number) => `${from + (x / 1190) * (1190 - from)} ${y}`;
  const path = `M ${at(0, 70)} L ${at(230, 50)} L ${at(430, 180)} L ${at(610, 150)} L ${at(820, 330)} L ${at(960, 290)} L 1190 540`;
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 10px 14px rgba(0,0,0,0.6))" }}>
      <path d={path} fill="none" stroke="#FFFFFF" strokeWidth={42} strokeLinejoin="round" />
      <path d={path} fill="none" stroke={RED} strokeWidth={28} strokeLinejoin="round" />
      <path d="M 1256 612 L 1112 560 L 1218 462 Z" fill={RED} stroke="#FFFFFF" strokeWidth={8} strokeLinejoin="round" />
    </svg>
  );
};

/** A real photograph with one large subject, a few boxed words, and at most one thing pointing at it. */
const PhotoThumb: React.FC<{ pic: ThumbPic; words: string; display: string | null; label: string | null; mark: NonNullable<ThumbnailProps["mark"]>; spotlight: boolean; headline: boolean; accent: string | null; seed: string }> = ({ pic, words, display, label, mark, spotlight, headline, accent, seed }) => {
  const type = Boolean(words.trim() || display);
  const across = headline && type;
  // A ring needs air around the subject, and a wide subject has no side to stand on.
  const lines = across ? headlineRows([display, words].filter(Boolean).join(" ")) : null;
  const room = lines ? 1 - (lines.rows.length * lines.size * 0.94 + 70) / H : 1; // what the headline leaves of the height
  const f = across ? framePicture(pic, W, H, Math.max(0.42, (mark === "circle" ? 0.72 : 0.92) * room), 0.5, room * 0.5 + 0.02) : framePicture(pic, W, H, mark === "circle" ? 0.56 : type ? 0.68 : 0.8, type && (pic.wide ?? 0) < 0.6 ? (pic.focus.x < 0.4 ? 0.38 : 0.64) : 0.5, type ? ((pic.wide ?? 0) < 0.6 ? 0.44 : 0.34) : 0.5);
  const corner = tagCorner(f.cx, f.cy, f.wide, f.tall);
  const right = corner === "top-right";
  const s = seedOf(seed);
  const ry = clamp(f.tall * 0.6, 90, Math.max(90, Math.min(320, f.cy - 24, H - 24 - f.cy)));
  const rx = clamp(f.wide * 0.6, 100, 520);
  const img = (filter: string, mask?: string) => <Img src={staticFile(pic.src)} style={{ position: "absolute", left: f.left, top: f.top, width: f.width, height: f.height, maxWidth: "none", filter, ...(mask ? { maskImage: mask, WebkitMaskImage: mask } : {}) }} />;
  // The mask is laid over the picture, so its centre is the subject's place in it.
  const [mx, my] = [f.cx - f.left, f.cy - f.top];
  const lx = clamp(f.cx + (f.cx < W / 2 ? 1 : -1) * (rx + 130), 200, W - 200);
  const ly = clamp(f.cy - ry * 0.95, 60, H - 160);
  return (
    <AbsoluteFill style={{ background: "#0B0907", overflow: "hidden" }}>
      {spotlight ? img("grayscale(0.92) brightness(0.5) contrast(1.1)") : null}
      {spotlight ? img("contrast(1.14) saturate(1.35) brightness(1.08)", `radial-gradient(ellipse ${rx * 1.25}px ${ry * 1.25}px at ${mx}px ${my}px, black 62%, transparent 100%)`) : img("contrast(1.14) saturate(1.3) brightness(1.05)")}
      <AbsoluteFill style={{ boxShadow: `inset 0 0 ${across ? 90 : 170}px rgba(8,6,4,${across ? 0.35 : 0.55})` }} />
      {mark === "fall" ? <Fall from={clamp(f.cx + f.wide / 2 + 24, 24, W - 460)} /> : null}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {mark === "circle" ? <Ink make={(g) => g.ellipse(f.cx, f.cy, rx * 2, ry * 2, inkOpts(s, { stroke: RED, strokeWidth: 18, roughness: 1.6 }))} /> : null}
        {mark === "cross" ? <Ink make={(g) => g.line(f.cx - rx, f.cy - ry, f.cx + rx, f.cy + ry, inkOpts(s, { stroke: RED, strokeWidth: 28, roughness: 1.8 }))} /> : null}
        {mark === "cross" ? <Ink make={(g) => g.line(f.cx + rx, f.cy - ry, f.cx - rx, f.cy + ry, inkOpts(s + 1, { stroke: RED, strokeWidth: 28, roughness: 1.8 }))} /> : null}
        {mark === "arrow" ? <Arrow x1={f.cx + (f.cx < W / 2 ? 400 : -400)} y1={clamp(f.cy - 190, 70, 420)} x2={f.cx + (f.cx < W / 2 ? 1 : -1) * Math.min(rx * 0.75, 190)} y2={f.cy - 20} seed={s} progress={1} bow={f.cx < W / 2 ? 70 : -70} color={RED} width={22} head={74} /> : null}
      </svg>
      {label ? <Callout text={label} x={lx} y={ly} toX={f.cx + (lx - f.cx) * 0.3} toY={f.cy + (ly - f.cy) * 0.3} seed={seed} /> : null}
      {across ? <Headline words={words} display={display} accent={accent} top={false} /> : type ? (
        <div style={{ position: "absolute", [right ? "right" : "left"]: 38, [corner === "bottom-left" ? "bottom" : "top"]: 38 }}>
          <Tag words={words} display={display} max={display ? 140 : 168} width={760} align={right ? "right" : "left"} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/** Two pictures that contradict each other: then and now, what was said and what was so. */
const SplitThumb: React.FC<{ pics: ThumbPic[]; words: string; display: string | null; labels: string[]; headline: boolean; accent: string | null; seed: string }> = ({ pics, words, display, labels, headline, accent }) => (
  <AbsoluteFill style={{ background: "#0B0907", overflow: "hidden" }}>
    {pics.slice(0, 2).map((pic, i) => {
      const f = framePicture(pic, 634, H, 0.62, 0.5, 0.52);
      return (
        <div key={i} style={{ position: "absolute", left: i * 646, top: 0, width: 634, height: H, overflow: "hidden" }}>
          <Img src={staticFile(pic.src)} style={{ position: "absolute", left: f.left, top: f.top, width: f.width, height: f.height, maxWidth: "none", filter: i ? "contrast(1.14) saturate(1.35)" : "contrast(1.12) saturate(0.55) brightness(0.92)" }} />
          {labels[i] ? <div style={{ position: "absolute", left: 0, right: 0, top: 30, display: "flex", justifyContent: "center" }}><Tag words={labels[i]!} max={104} width={580} align="center" /></div> : null}
        </div>
      );
    })}
    <div style={{ position: "absolute", left: 634, top: 0, width: 12, height: H, background: CREAM }} />
    {!(words.trim() || display) ? null : headline ? <Headline words={words} display={display} accent={accent} top={false} /> : <div style={{ position: "absolute", left: 38, bottom: 34 }}><Tag words={words} display={display} max={112} width={660} /></div>}
  </AbsoluteFill>
);

/** The case on the wall: one large print in the middle, the evidence around it, string between them. */
const BoardThumb: React.FC<{ pics: ThumbPic[]; words: string; display: string | null; seed: string }> = ({ pics, words, display, seed }) => {
  const s = seedOf(seed);
  const main = { x: 376, y: 28, w: 540, h: 640 };
  const side = [{ x: 24, y: 34, w: 336, h: 256 }, { x: 934, y: 30, w: 326, h: 250 }, { x: 940, y: 318, w: 316, h: 244 }];
  const small = pics.slice(1, 4);
  const print = (pic: ThumbPic, b: { x: number; y: number; w: number; h: number }, tilt: number, share: number, key: string) => {
    const f = framePicture(pic, b.w - 24, b.h - 24, share, 0.5, 0.5);
    return (
      <div key={key} style={{ position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, background: CREAM, boxShadow: "0 14px 34px rgba(30,16,4,0.6)", transform: `rotate(${tilt}deg)` }}>
        <div style={{ position: "absolute", inset: 12, overflow: "hidden" }}>
          <Img src={staticFile(pic.src)} style={{ position: "absolute", left: f.left, top: f.top, width: f.width, height: f.height, maxWidth: "none", filter: "contrast(1.14) saturate(1.3) brightness(1.05)" }} />
        </div>
      </div>
    );
  };
  const pins = small.map((_, i) => ({ x: side[i]!.x + side[i]!.w / 2, y: side[i]!.y + 14 }));
  const pin = { x: main.x + main.w / 2, y: main.y + 16 };
  return (
    <AbsoluteFill style={{ background: "#B98A54", overflow: "hidden" }}>
      <AbsoluteFill style={{ backgroundImage: TEX.grain, backgroundSize: "512px 512px", opacity: 0.55, mixBlendMode: "multiply" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 70% at 50% 45%, transparent 40%, rgba(40,20,4,0.62) 100%)" }} />
      {small.map((p, i) => print(p, side[i]!, (rand(`${seed}s${i}`) - 0.5) * 9, 0.7, `s${i}`))}
      {print(pics[0]!, main, -1.2, 0.74, "main")}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {pins.map((p, i) => <Ink key={i} make={(g) => g.line(p.x, p.y, pin.x, pin.y, inkOpts(s + i, { stroke: "#C4210F", strokeWidth: 7, roughness: 0.5 }))} />)}
        {[pin, ...pins].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={15} fill="#D92A16" stroke="#7C1408" strokeWidth={3} />)}
      </svg>
      {words.trim() || display ? <div style={{ position: "absolute", left: 30, bottom: 34 }}><Tag words={words} display={display} max={display ? 128 : 150} width={560} /></div> : null}
    </AbsoluteFill>
  );
};

/** One drawn object on the channel's orange, for a story no photograph in the film can carry. */
const ObjectThumb: React.FC<{ words: string; display: string | null; thing: Thing; mark: "none" | "cross" | "circle"; seed: string }> = ({ words, display, thing, mark, seed }) => {
  const s = seedOf(seed);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 60% 80% at 66% 46%, #FFB070 0%, ${ORANGE} 48%, #C9501A 100%)`, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 590, top: -30, width: 680, height: 680, transform: `rotate(${rand(`${seed}r`) > 0.5 ? 6 : -6}deg)` }}>
        <ThingArt thing={thing} size={700} lift={0.35} />
      </div>
      {mark !== "none" ? (
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {mark === "cross" ? (
            <>
              <Ink make={(g) => g.line(700, 80, 1170, 580, inkOpts(s, { stroke: INK, strokeWidth: 34, roughness: 2 }))} />
              <Ink make={(g) => g.line(1170, 80, 700, 580, inkOpts(s + 1, { stroke: INK, strokeWidth: 34, roughness: 2 }))} />
            </>
          ) : (
            <Ink make={(g) => g.ellipse(930, 312, 640, 580, inkOpts(s, { stroke: INK, strokeWidth: 20, roughness: 1.5 }))} />
          )}
        </svg>
      ) : null}
      {words.trim() || display ? <div style={{ position: "absolute", left: 38, bottom: 38 }}><Tag words={words} display={display} max={150} width={680} /></div> : null}
    </AbsoluteFill>
  );
};

export const Thumbnail: React.FC<ThumbnailProps> = ({ words, display, style, image, seed, tool, thing, mark, pics, label, labels, spotlight, type, accent }) => {
  if (style === "photo" && pics?.[0]) return <PhotoThumb pic={pics[0]} words={words} display={display} label={label ?? null} mark={mark ?? "none"} spotlight={spotlight ?? false} headline={type === "headline"} accent={accent ?? null} seed={seed} />;
  if (style === "split" && pics?.[1]) return <SplitThumb pics={pics} words={words} display={display} labels={labels ?? []} headline={type === "headline"} accent={accent ?? null} seed={seed} />;
  if (style === "board" && pics?.[0]) return <BoardThumb pics={pics} words={words} display={display} seed={seed} />;
  if (style === "screen") return <ScreenThumb words={words} image={image} seed={seed} tool={tool ?? ""} />;
  if (style === "object" && thing) return <ObjectThumb words={words} display={display} thing={thing} mark={mark === "cross" || mark === "circle" ? mark : "none"} seed={seed} />;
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
