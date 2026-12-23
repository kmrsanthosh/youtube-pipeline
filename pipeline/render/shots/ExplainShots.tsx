// Shots borrowed from what viewers of explainer channels replay most: brands side by side, the price
// on the product, and the fall from a country to one building.
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useVideoConfig } from "remotion";
import { Ink, inkOpts, rand, seedOf } from "../hand";
import { Cam, Heading, Sheet, ease, easeInOut, settle, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { FLOOR, fit, lines } from "./layout";
import { Credit, GRADE } from "./PictureShots";

type Table = Extract<ShotData, { type: "table" }>;

/** The largest size at which the text takes no more than two lines and fits the height. */
export function twoLines(text: string, max: number, width: number, height: number): number {
  let s = max;
  while (s > 26 && (lines(text, s, width) > 2 || lines(text, s, width) * s * 1.08 > height || Math.max(...text.split(/\s+/).map((w) => w.length)) * s * 0.56 > width)) s -= 1;
  return s;
}

/** Row order of one column, highest first: the same rule the planner's check uses. */
export const orderOf = (d: Table, c: number) => d.rows.map((r, i) => [r.cells[c]!.value, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);

const W = 1640;
export function tableLayout(rows: number, heading: boolean) {
  const top = heading ? 158 : 44;
  const head = 84;
  const rh = Math.min(132, (FLOOR - 60 - top - head - 34) / rows);
  const h = top + head + rh * rows + 34;
  return { top, head, rh, h, y: Math.max(50, (FLOOR - h) / 2 + 14) };
}

export const TableShot: React.FC<{ data: Table; heading: string | null }> = ({ data, heading }) => {
  const { f, id, cue } = useShot();
  const L = tableLayout(data.rows.length, heading !== null);
  const seed = seedOf(id);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }]} push={0.7}>
      <Sheet x={(1920 - W) / 2} y={L.y} w={W} h={L.h} stock="plain" seed={id} under={1} fix="tape" tilt={-0.3}>
        <Heading text={heading} x={80} y={46} w={W - 160} />
        {data.kind === "ranking" ? <Ranking d={data} L={L} seed={seed} /> : <Compare d={data} L={L} f={f} cue={cue} seed={seed} />}
      </Sheet>
    </Cam>
  );
};

const HeadCell: React.FC<{ text: string; x: number; y: number; w: number; h: number; align?: "left" | "right" | "center" }> = ({ text, x, y, w, h, align = "center" }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, display: "flex", alignItems: "center", justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center", textAlign: align, fontFamily: sans, fontWeight: 600, fontSize: twoLines(text, 36, w - 16, h - 8), paddingBottom: 8, boxSizing: "border-box", lineHeight: 1.05, color: C.graphite }}>{text}</div>
);

const Compare: React.FC<{ d: Table; L: ReturnType<typeof tableLayout>; f: number; cue: (i: number) => number; seed: number }> = ({ d, L, f, cue, seed }) => {
  const cols = d.columns.length;
  const nameW = cols === 1 ? 860 : cols === 2 ? 620 : 500;
  const colW = (W - 160 - nameW) / cols;
  const nameSize = Math.min(...d.rows.map((r) => twoLines(r.name, 54, nameW - 30, L.rh - 14)));
  const figure = Math.min(...d.rows.flatMap((r) => r.cells.map((c) => fit(c.display, L.rh * 0.62, colW - 50, 0.6))));
  const y0 = L.top + L.head;
  return (
    <>
      {d.columns.map((c, i) => <HeadCell key={i} text={c} x={80 + nameW + i * colW} y={L.top} w={colW} h={L.head} />)}
      {d.rows.map((r, i) => {
        const at = cue(i);
        const on = ease(f, at - 3, at + 8);
        return (
          <React.Fragment key={i}>
            {r.highlight ? <div style={{ position: "absolute", left: 52, top: y0 + i * L.rh + 4, width: W - 104, height: L.rh - 8, background: "rgba(194,65,12,0.13)", opacity: on }} /> : null}
            {/* The names are there from the start, so the sheet is never empty; each row's figures land as it is named. */}
            <div style={{ position: "absolute", left: 80, top: y0 + i * L.rh, width: nameW - 30, height: L.rh, display: "flex", alignItems: "center", fontFamily: sans, fontWeight: r.highlight ? 600 : 500, fontSize: nameSize, lineHeight: 1.06, color: C.ink, opacity: 0.55 + 0.45 * on }}>{r.name}</div>
            {r.cells.map((c, k) => (
              <div key={k} style={{ position: "absolute", left: 80 + nameW + k * colW, top: y0 + i * L.rh, width: colW, height: L.rh, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: figure, lineHeight: 1, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", paddingTop: figure * 0.16, boxSizing: "border-box", color: r.highlight ? C.signal : C.ink, opacity: ease(f, at - 3 + k * 5, at + 5 + k * 5), transform: `translateY(${(1 - ease(f, at - 3 + k * 5, at + 7 + k * 5)) * 14}px)` }}>{c.display}</div>
            ))}
          </React.Fragment>
        );
      })}
      <Rules L={L} n={d.rows.length} seed={seed} />
    </>
  );
};

/** Ruled by hand between the rows. */
const Rules: React.FC<{ L: ReturnType<typeof tableLayout>; n: number; seed: number }> = ({ L, n, seed }) => (
  <svg width={W} height={L.h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
    {Array.from({ length: n }, (_, i) => (
      <Ink key={i} make={(g) => g.line(56, L.top + L.head + i * L.rh, W - 56, L.top + L.head + i * L.rh, inkOpts(seed + i, { stroke: i ? "rgba(97,92,84,0.45)" : C.ink, strokeWidth: i ? 1.8 : 3, roughness: 0.7 }))} />
    ))}
  </svg>
);

const Ranking: React.FC<{ d: Table; L: ReturnType<typeof tableLayout>; seed: number }> = ({ d, L, seed }) => {
  const { f, cue } = useShot();
  const [then, now] = [orderOf(d, 0), orderOf(d, 1)];
  const y0 = L.top + L.head;
  const block = 610;
  const figW = 210;
  const [leftX, rightX] = [80, W - 80 - block];
  const nameSize = Math.min(...d.rows.map((r) => twoLines(r.name, 50, block - figW - 20, L.rh - 14)));
  const figure = Math.min(...d.rows.flatMap((r) => r.cells.map((c) => fit(c.display, L.rh * 0.5, figW - 20, 0.6))));
  const mid = (place: number) => y0 + place * L.rh + L.rh / 2;
  const entry = (i: number, c: 0 | 1, place: number, o: number) => {
    const r = d.rows[i]!;
    const name = <div style={{ width: block - figW - 20, fontFamily: sans, fontWeight: r.highlight ? 600 : 500, fontSize: nameSize, lineHeight: 1.06, color: C.ink, }}>{r.name}</div>;
    const fig = <div style={{ width: figW, textAlign: c ? "left" : "right", fontFamily: serif, fontWeight: 600, fontSize: figure, lineHeight: 1, paddingTop: figure * 0.16, whiteSpace: "nowrap", color: r.highlight ? C.signal : C.ink }}>{r.cells[c]!.display}</div>;
    return (
      <div key={`${i}${c}`} style={{ position: "absolute", left: c ? rightX : leftX, top: y0 + place * L.rh, width: block, height: L.rh, display: "flex", alignItems: "center", gap: 20, opacity: o }}>
        {c ? <>{fig}{name}</> : <>{name}{fig}</>}
      </div>
    );
  };
  return (
    <>
      <HeadCell text={d.columns[0]!} x={leftX} y={L.top} w={block} h={L.head} align="right" />
      <HeadCell text={d.columns[1]!} x={rightX} y={L.top} w={block} h={L.head} align="left" />
      <Rules L={L} n={1} seed={seed} />
      <svg width={W} height={L.h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {d.rows
          .map((r, i) => ({ r, i }))
          .sort((a, b) => Number(a.r.highlight) - Number(b.r.highlight)) // the one that matters is drawn on top
          .map(({ r, i }) => {
            const p = easeInOut(f, cue(i) - 14, cue(i) + 4);
            const [a, b] = [mid(then.indexOf(i)), mid(now.indexOf(i))];
            const [x1, x2] = [leftX + block + 16, rightX - 18];
            return p > 0 ? <Ink key={i} make={(g) => g.curve([[x1, a], [x1 + 60, a + (b - a) * 0.1], [x2 - 60, b - (b - a) * 0.1], [x2, b]], inkOpts(seed + 20 + i, { stroke: r.highlight ? C.signal : "rgba(97,92,84,0.8)", strokeWidth: r.highlight ? 9 : 3.4, roughness: 0.6, disableMultiStroke: true }))} progress={p} /> : null;
          })}
      </svg>
      {d.rows.map((_, i) => entry(i, 0, then.indexOf(i), ease(f, -4 + i * 3, 6 + i * 3)))}
      {d.rows.map((_, i) => entry(i, 1, now.indexOf(i), ease(f, cue(i), cue(i) + 9)))}
    </>
  );
};

type Tags = Extract<ShotData, { type: "pricetag" }>;

/** Where the photograph lies in the frame, with its subject moved clear of the tags, and where the subject then is. */
export function productBox(aspect: number, focus: { x: number; y: number }, side: "left" | "right"): { left: number; top: number; w: number; h: number; x: number; y: number } {
  const zoom = 1.18;
  const w = aspect >= 16 / 9 ? 1080 * zoom * aspect : 1920 * zoom;
  const h = w / aspect;
  const lim = (v: number, lo: number) => Math.max(lo, Math.min(0, v));
  const left = lim((side === "left" ? 1330 : 590) - focus.x * w, 1920 - w);
  const top = lim(520 - focus.y * h, 1080 - h);
  return { left, top, w, h, x: left + focus.x * w, y: top + focus.y * h };
}

export function tagLayout(n: number, side: "left" | "right" | "desk") {
  const k = side === "desk" ? (n === 1 ? 1.7 : 1.25) : n === 1 ? 1.3 : n === 2 ? 1.12 : 1;
  const [w, h] = [640 * k, 196 * k];
  const gap = 44;
  const all = n * h + (n - 1) * gap;
  const y = Math.max(110, 490 - all / 2);
  return Array.from({ length: n }, (_, i) => ({ x: side === "desk" ? 960 - w / 2 : side === "left" ? 96 : 1920 - 96 - w, y: y + i * (h + gap), w, h }));
}

export const PaperTag: React.FC<{ tag: Tags["tags"][number]; box: { x: number; y: number; w: number; h: number }; hole: "left" | "right"; at: number; seed: string; first: boolean }> = ({ tag, box, hole, at, seed, first }) => {
  const { f } = useShot();
  const { x, y, w, h } = box;
  const p = settle(f, at - 8, at + 4);
  const swing = f > at - 8 ? Math.sin((f - at + 8) / 4.4) * 3.4 * Math.exp(-(f - at + 8) / 15) : 0;
  const nose = h * 0.34;
  const inner = w - nose - 84;
  const face = hole === "right" ? `M10 0H${w - nose}L${w} ${h * 0.32}V${h * 0.68}L${w - nose} ${h}H10Q0 ${h} 0 ${h - 10}V10Q0 0 10 0Z` : `M${w - 10} 0H${nose}L0 ${h * 0.32}V${h * 0.68}L${nose} ${h}H${w - 10}Q${w} ${h} ${w} ${h - 10}V10Q${w} 0 ${w - 10} 0Z`;
  return f < at - 8 ? null : (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transformOrigin: hole === "right" ? "100% 50%" : "0% 50%", transform: `rotate(${swing + (rand(seed) - 0.5) * 2.4}deg) translateX(${(1 - p) * (hole === "right" ? -90 : 90)}px)`, filter: "drop-shadow(0 12px 14px rgba(12,8,3,0.45))" }}>
      <svg width={w} height={h} style={{ position: "absolute", overflow: "visible" }}>
        <path d={face} fill="#FFFDF7" stroke={first ? C.signal : "#D8C9A9"} strokeWidth={first ? 5 : 3} />
        <circle cx={hole === "right" ? w - nose * 0.42 : nose * 0.42} cy={h / 2} r={h * 0.05} fill="#3A2C1C" />
      </svg>
      <div style={{ position: "absolute", left: hole === "right" ? 34 : nose + 50, width: inner, top: 0, height: h, display: "flex", flexDirection: "column", justifyContent: "center", gap: h * 0.045 }}>
        <div style={{ fontFamily: serif, fontWeight: 600, fontSize: fit(tag.display, h * 0.5, inner, 0.58), lineHeight: 1, letterSpacing: "-0.02em", color: C.signal, whiteSpace: "nowrap" }}>{tag.display}</div>
        <div style={{ fontFamily: sans, fontWeight: 500, fontSize: twoLines(tag.label, h * 0.2, inner, h * 0.4), lineHeight: 1.08, color: C.ink }}>{tag.label}</div>
      </div>
    </div>
  );
};

/** What it costs and what it is made of, hung on the thing itself. */
export const PriceTagShot: React.FC<{ data: Tags }> = ({ data }) => {
  const { f, id, cue, dur, pre } = useShot();
  const { photo } = data;
  const n = data.tags.length;
  const side = !photo ? "desk" : photo.focus.x >= 0.5 ? "left" : "right";
  const boxes = tagLayout(n, side);
  const hole = side === "right" ? "left" : "right";
  const tags = data.tags.map((t, i) => <PaperTag key={i} tag={t} box={boxes[i]!} hole={hole} at={cue(i)} seed={`${id}t${i}`} first={i === 0} />);
  if (!photo) return <Cam>{tags}</Cam>;
  const print = photo.treatment === "print";
  const ph = Math.min(880, 860 / photo.aspect);
  const pw = ph * photo.aspect;
  const px = side === "left" ? 1920 - 90 - Math.max(pw, 700) / 2 - pw / 2 : 90 + Math.max(pw, 700) / 2 - pw / 2;
  const box = print ? { left: px, top: 500 - ph / 2, w: pw, h: ph, x: px + photo.focus.x * pw, y: 500 - ph / 2 + photo.focus.y * ph } : productBox(photo.aspect, photo.focus, side as "left" | "right");
  const z = 1 + 0.045 * interpolate(f, [-pre, dur], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#14100A", overflow: "hidden" }}>
      {print ? <Img src={staticFile(photo.src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: "blur(38px) brightness(0.45) saturate(0.9)", transform: "scale(1.2)" }} /> : null}
      <Img src={staticFile(photo.src)} style={{ position: "absolute", left: box.left, top: box.top, width: box.w, height: box.h, maxWidth: "none", filter: GRADE, transformOrigin: `${photo.focus.x * 100}% ${photo.focus.y * 100}%`, transform: `scale(${print ? 1 : z})`, ...(print ? { boxShadow: "0 24px 90px rgba(0,0,0,0.6)" } : {}) }} />
      {print ? null : <AbsoluteFill style={{ background: `linear-gradient(${side === "left" ? 90 : 270}deg, rgba(12,9,5,0.72) 0%, rgba(12,9,5,0.4) 36%, rgba(12,9,5,0) 62%)` }} />}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {boxes.map((b, i) => {
          const from: [number, number] = [hole === "right" ? b.x + b.w - b.h * 0.14 : b.x + b.h * 0.14, b.y + b.h / 2];
          // Each cord ends at its own spot on the subject, so two tags don't seem to share one string.
          const to: [number, number] = [box.x + (hole === "right" ? -30 : 30), box.y + (i - (n - 1) / 2) * 46];
          const p = easeInOut(f, cue(i) - 4, cue(i) + 10);
          return p > 0 ? (
            <g key={i}>
              <Ink make={(g) => g.curve([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 26], to], inkOpts(seedOf(id) + i, { stroke: "#FFF7E4", strokeWidth: 4.5, roughness: 0.5, disableMultiStroke: true }))} progress={p} />
              <circle cx={to[0]} cy={to[1]} r={11 * ease(f, cue(i) + 6, cue(i) + 12)} fill={C.signal} stroke="#FFF7E4" strokeWidth={3} />
            </g>
          ) : null;
        })}
      </svg>
      {tags}
      <div style={{ position: "absolute", [side === "left" ? "right" : "left"]: 60, top: 40 }}><Credit text={photo.credit} /></div>
    </AbsoluteFill>
  );
};

type Zoom = Extract<ShotData, { type: "zoom" }>;

/** Metres across the frame at a moment: from the country, a pause over the town, then down to the site. */
export function viewWidth(d: Pick<Zoom, "layers" | "town" | "site">, f: number, town: number, site: number, dur: number): number {
  const wide = d.layers[0]!.width;
  const pause = Math.min(16, (site - town) * 0.25);
  const a = easeInOut(f, Math.min(8, town * 0.2), town);
  const b = easeInOut(f, town + pause, site);
  const w = Math.exp(Math.log(wide) + (Math.log(d.town) - Math.log(wide)) * a + (Math.log(d.site) - Math.log(d.town)) * b);
  // Never quite still, and always inside the picture that has to fill the frame.
  return w * (0.985 - 0.06 * interpolate(f, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
}

/** `tall` is the same fall framed for a phone held upright (1080 x 1150). */
export const ZoomShot: React.FC<{ data: Zoom; tall?: boolean }> = ({ data, tall = false }) =>
  // Upright, a Google Earth clip would lose its credit at the side, so Shorts keep the free pictures.
  data.clip && !tall ? <EarthClip data={data} clip={data.clip} /> : <Fall data={data} tall={tall} />;

/** How fast a clip runs so that it fills its shot, and the dissolve after it, whatever the narration's final length. */
export function clipRate(seconds: number, frames: number, fps: number): number {
  const r = (seconds - 0.1) / (frames / fps);
  // Made to length: shown frame for frame, so nothing is repeated or skipped.
  return r >= 1 && r < 1.03 ? 1 : Math.max(0.5, Math.min(2, r));
}

/** Google Earth Studio's own picture, untouched: no grading, no crop, nothing over the credit at the bottom right. */
const EarthClip: React.FC<{ data: Zoom; clip: NonNullable<Zoom["clip"]> }> = ({ data, clip }) => {
  const { f, id, cue, dur, pre } = useShot();
  const { fps } = useVideoConfig();
  const drawn = easeInOut(f, cue(2) - 2, cue(2) + 20);
  return (
    <AbsoluteFill style={{ background: "#0B1016" }}>
      <OffthreadVideo src={staticFile(clip.src)} muted playbackRate={clipRate(clip.seconds, dur + pre + 16, fps)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 62% 48% at 12% 100%, rgba(8,8,8,0.72) 0%, rgba(8,8,8,0.3) 55%, transparent 100%)" }} />
      {clip.ring && drawn > 0 ? (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <Ink make={(g) => g.ellipse(960, 540, clip.ring!, clip.ring! * 0.74, inkOpts(seedOf(id), { stroke: C.signal, strokeWidth: 9, roughness: 1.3 }))} progress={drawn} />
        </svg>
      ) : null}
      <Places data={data} tall={false} width={1080} />
      <div style={{ position: "absolute", right: 60, top: 966, maxWidth: 700, padding: "4px 10px 5px", background: "rgba(14,10,6,0.62)", fontFamily: sans, fontSize: 19, lineHeight: 1.25, color: "rgba(253,250,244,0.96)", textAlign: "right" }}>{clip.credit}</div>
    </AbsoluteFill>
  );
};

/** Country, town and site, each as it is reached. */
const Places: React.FC<{ data: Zoom; tall: boolean; width: number }> = ({ data, tall, width }) => {
  const { f, cue } = useShot();
  return (
    <div style={{ position: "absolute", left: tall ? 50 : 90, bottom: tall ? 60 : 74, width, color: "#FFFDF7", textShadow: "0 2px 14px rgba(0,0,0,0.7)" }}>
      {data.places.map((p, i) => {
        const o = ease(f, cue(i) - 6, cue(i) + 6);
        const now = i === 2 || f < cue(i + 1) - 6;
        return o > 0 ? <div key={i} style={{ fontFamily: i === 2 ? serif : sans, fontWeight: 600, fontSize: i === 2 ? twoLines(p, 84, width, 190) : 42, lineHeight: 1.12, marginTop: i === 2 ? 8 : 2, opacity: o * (now ? 1 : 0.78) }}>{p}</div> : null;
      })}
    </div>
  );
};

const Fall: React.FC<{ data: Zoom; tall: boolean }> = ({ data, tall }) => {
  const [FW, FH] = tall ? [1080, 1150] : [1920, 1080];
  const S = FH / 1080;
  const [cx, cy] = [FW / 2, FH / 2];
  const { f, id, cue, dur } = useShot();
  const w = viewWidth(data, f, cue(1), cue(2), dur);
  const seed = seedOf(id);
  const px = (1920 * S) / w;
  const near = data.layers.at(-1)!.width;
  const drawn = easeInOut(f, cue(2) - 4, cue(2) + 20);
  const spot = 1 - ease(f, cue(2) - 14, cue(2) - 2);
  const reach = data.outline ? Math.max(...data.outline.flat().map(Math.abs)) * near * px : 0;
  // A layer comes in once it covers the frame, over the one before it, and hides it when it is fully there.
  const shown = data.layers.map((l) => ({ ...l, k: l.width / w }));
  const covered = shown.reduce((n, l, i) => (l.k >= 1.55 ? i : n), 0);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: FW, height: FH, background: "#0B1016", overflow: "hidden" }}>
      {shown.map((l, i) => (i < covered || (i > 0 && l.k < 1) ? null : (
        <Img key={i} src={staticFile(l.src)} style={{ position: "absolute", left: cx - 960 * S, top: 0, width: 1920 * S, height: FH, maxWidth: "none", transform: `scale(${l.k})`, opacity: i === covered ? 1 : interpolate(l.k, [1, 1.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), filter: "contrast(1.05) saturate(0.92)" }} />
      )))}
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(8,8,8,0.78) 0%, rgba(8,8,8,0.32) 26%, transparent 46%), radial-gradient(ellipse 80% 85% at 50% 48%, transparent 58%, rgba(8,8,8,0.4) 100%)" }} />
      <svg width={FW} height={FH} style={{ position: "absolute", inset: 0 }}>
        {spot > 0 ? <circle cx={cx} cy={cy} r={30 + 5 * Math.sin(f / 7)} fill="none" stroke={C.signal} strokeWidth={7} opacity={spot} /> : null}
        {drawn > 0 ? (
          data.outline && data.close ? (
            <>
              <polygon points={data.outline.map(([x, y]) => `${cx + x * near * px},${cy + y * near * px}`).join(" ")} fill={C.signal} opacity={0.22 * drawn} />
              <polygon points={data.outline.map(([x, y]) => `${cx + x * near * px},${cy + y * near * px}`).join(" ")} fill="none" stroke={C.signal} strokeWidth={8} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} />
              {/* A small building is easy to miss among its neighbours. */}
              {reach < 90 ? <Ink make={(g) => g.ellipse(cx, cy, Math.max(240, reach * 3.4), Math.max(210, reach * 3), inkOpts(seed, { stroke: C.signal, strokeWidth: 8, roughness: 1.3 }))} progress={drawn} /> : null}
            </>
          ) : (
            <Ink make={(g) => g.ellipse(cx, cy, data.close ? 420 : 250, data.close ? 340 : 215, inkOpts(seed, { stroke: C.signal, strokeWidth: 9, roughness: 1.4 }))} progress={drawn} />
          )
        ) : null}
      </svg>
      <Places data={data} tall={tall} width={tall ? 980 : 1380} />
      <div style={{ position: "absolute", right: tall ? 30 : 60, top: tall ? 24 : 40 }}><Credit text={data.credit} /></div>
    </div>
  );
};
