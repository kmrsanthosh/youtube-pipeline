// The pictures of a Short. Each one fills the whole phone: there is no frame, no box and no empty ground.
// Flat pictures are cut to their subject and the camera moves over them; a map is a fall from space; a
// pages and comparison bars use the same paper and ink as the long-form film.
import { geoMercator, geoPath, type GeoPermissibleObjects } from "d3-geo";
import React, { useMemo } from "react";
import { AbsoluteFill, Freeze, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from "remotion";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import usAtlas from "us-atlas/states-10m.json";
import worldAtlas from "world-atlas/countries-50m.json";
import { cover, place } from "../framing";
import { Cut } from "../cut";
import { MARKER_STROKE, PAPERS, PRINT, NIGHT } from "../palette";
import { Graded, ON_PAPER, Room, TONES, alpha, type Tone } from "../room";
import { PaperField, TEX, ease, easeInOut, sway } from "../stage";
import { sans, serif } from "../theme";
import { fit } from "./layout";
import { GRADE } from "./PictureShots";

export const TALL = { w: 1080, h: 1920 };
/** What the apps lay over the picture: their own bar above, the title and account below, buttons down the right side. Words stay clear of all three. */
export const SAFE = { top: 236, bottom: 1540, side: 70 };
/** The middle of the caption line, about three quarters of the way down. */
export const CAPTION_Y = 1420;
export const LIGHT = NIGHT.type;
export const ACCENT = NIGHT.signal;

export type TallMove = "in" | "out" | "left" | "right" | "up" | "down";
export interface TallPlace {
  name: string;
  label: string | null;
  lon: number;
  lat: number;
  highlight: boolean;
  /** A country or state: its outline marks it, and it needs no pin. */
  area?: boolean;
}
export type TallPicture =
  /** A 3D scene, rendered upright. `frames`: how many there are. */
  | { kind: "scene"; src: string; frames: number }
  | { kind: "photo"; src: string; aspect: number; focus: { x: number; y: number } }
  /** `start`: the frame of the file it begins on. `frames`: how many can be used from there. */
  | { kind: "footage"; src: string; aspect: number; focus: { x: number; y: number }; frames: number; start?: number }
  /** Widths in metres on the map (Mercator). `shape`: the country or state that is lit, by its name in the atlas. */
  | { kind: "map"; layers: { src: string; width: number }[]; centre: { lon: number; lat: number }; from: number; to: number; places: TallPlace[]; shape: { atlas: "world" | "us"; name: string } | null }
  | { kind: "paper"; title: string; before: string; words: string; after: string }
  | { kind: "compare"; bars: { display: string; label: string; value: number }[] }
  /** Nothing could be found: the dark room, behind a figure or a name. */
  | { kind: "room" };

interface Info {
  id: string;
  /** Frames it is on screen. */
  dur: number;
  move: TallMove;
  tone: Tone;
  /** When each part is spoken, in frames from its start. */
  cues: number[];
  /** Played towards its first frame: the opening, coming back at the end. */
  back?: boolean;
  /** The frame a figure lands on it: from then on the picture is held down, not before. */
  dimFrom?: number | null;
}

const t01 = (f: number, dur: number) => Math.max(0, Math.min(1, f / Math.max(1, dur)));

/** The way of the camera over a flat picture: it is moving when the shot begins and when it ends. */
function flat(move: TallMove, t: number, secs: number): { z: number; dx: number; dy: number } {
  const far = Math.min(1, 0.35 + secs * 0.2);
  const u = t - 0.5;
  const pan = 0.15 * far * u;
  switch (move) {
    case "in":
      return { z: 1.05 + 0.15 * far * t, dx: 0, dy: 0 };
    case "out":
      return { z: 1.20 - 0.14 * far * t, dx: 0, dy: 0 };
    case "left":
      return { z: 1.1 + 0.04 * t, dx: pan, dy: 0 };
    case "right":
      return { z: 1.1 + 0.04 * t, dx: -pan, dy: 0 };
    case "up":
      return { z: 1.12 + 0.03 * t, dx: 0, dy: pan * 0.8 };
    case "down":
      return { z: 1.12 + 0.03 * t, dx: 0, dy: -pan * 0.8 };
  }
}

/** How far the picture is held down for its figure, 0 to 1. */
const heldBy = (info: Info, f: number) => (info.dimFrom == null ? 0 : interpolate(f, [info.dimFrom - 7, info.dimFrom + 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
const heldDown = (k: number, to: number) => (k ? `saturate(${(1 - 0.35 * k).toFixed(3)}) brightness(${(1 - (1 - to) * k).toFixed(3)})` : "");

const Flat: React.FC<{ info: Info; aspect: number; focus: { x: number; y: number }; children: (style: React.CSSProperties) => React.ReactNode }> = ({ info, aspect, focus, children }) => {
  const f = useCurrentFrame();
  const t = info.back ? 1 - t01(f, info.dur) : t01(f, info.dur);
  const m = flat(info.move, t, info.dur / 30);
  const c = cover(aspect, TALL.w, TALL.h);
  const k = heldBy(info, f);
  // The subject stands in the upper middle, clear of the caption.
  const p = place(aspect, focus, { x: 0.5 + m.dx, y: 0.44 + m.dy, z: m.z }, TALL.w, TALL.h);
  return (
    <AbsoluteFill style={{ background: PRINT.ink, overflow: "hidden" }}>
      {children({ position: "absolute", left: 0, top: 0, width: c.w, height: c.h, maxWidth: "none", objectFit: "cover", filter: `${GRADE} ${heldDown(k, 0.46)}`.trim(), transformOrigin: "0 0", transform: `translate(${p.left}px, ${p.top}px) scale(${p.z})` })}
      <Graded tone={info.tone} strength={1 + 0.2 * k} />
    </AbsoluteFill>
  );
};

/** A clip, played at the speed that makes it last. `back`: to its first frame. In a held moment nothing moves but the camera, so backwards is as true as forwards. */
const Clip: React.FC<{ src: string; frames: number; dur: number; start?: number; back?: boolean; style?: React.CSSProperties }> = ({ src, frames, dur, start = 0, back, style }) => {
  const f = useCurrentFrame();
  const rate = Math.min(1, (frames - 1) / Math.max(1, dur));
  const video = <OffthreadVideo src={staticFile(src)} muted trimBefore={start || undefined} playbackRate={back ? 1 : rate} style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />;
  return back ? <Freeze frame={Math.max(0, Math.min(frames - 1, Math.round((dur - 1 - f) * rate)))}>{video}</Freeze> : video;
};

export const Tall: React.FC<{ picture: TallPicture; info: Info }> = ({ picture: p, info }) => {
  const f = useCurrentFrame();
  switch (p.kind) {
    case "scene":
      return (
        <AbsoluteFill style={{ background: PRINT.ink, overflow: "hidden" }}>
          <Clip src={p.src} frames={p.frames} dur={info.dur} back={info.back} style={{ filter: heldDown(heldBy(info, f), 0.55) || undefined }} />
        </AbsoluteFill>
      );
    case "photo":
      return <Flat info={info} aspect={p.aspect} focus={p.focus}>{(style) => <Img src={staticFile(p.src)} style={style} />}</Flat>;
    case "footage":
      return <Flat info={info} aspect={p.aspect} focus={p.focus}>{(style) => <Clip src={p.src} frames={p.frames} dur={info.dur} start={p.start} style={style} />}</Flat>;
    case "map":
      return <FallMap d={p} info={info} />;
    case "paper":
      return <ClosePaper d={p} info={info} />;
    case "compare":
      return <Columns d={p} info={info} />;
    case "room":
      return <Room tone={info.tone} seed={info.id} width={TALL.w} height={TALL.h} />;
  }
};

// ---- from space ----------------------------------------------------------------------------------
type Topo = Topology<Record<string, GeometryCollection<{ name: string }>>>;
const countries = feature(worldAtlas as unknown as Topo, (worldAtlas as unknown as Topo).objects.countries!).features;
const states = feature(usAtlas as unknown as Topo, (usAtlas as unknown as Topo).objects.states!).features;
const R = 6378137;
const metres = (lon: number, lat: number): [number, number] => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
/** Across this many units of the drawing lies the widest view. */
const UNIT = 1080;

const FallMap: React.FC<{ d: Extract<TallPicture, { kind: "map" }>; info: Info }> = ({ d, info }) => {
  const f = useCurrentFrame();
  const { dur, cues, tone } = info;
  const spot = Math.max(0, d.places.findIndex((p) => p.highlight));
  const many = d.places.length > 1;
  const down = easeInOut(f, -8, Math.max(26, Math.min(dur * 0.72, 62)));
  // Even to the eye: every moment brings it closer by the same share. It never quite stops.
  const wide = Math.exp(Math.log(d.from) + (Math.log(d.to) - Math.log(d.from)) * down) * (1 - 0.05 * sway(f, 0, dur));
  const [cx, cy] = metres(d.centre.lon, d.centre.lat);
  const px = (m: number) => (m / wide) * TALL.w;
  const at = (lon: number, lat: number): [number, number] => {
    const [x, y] = metres(lon, lat);
    return [TALL.w / 2 + px(x - cx), MID - px(y - cy)];
  };
  const { land, lit } = useMemo(() => {
    const k = UNIT / d.from;
    const proj = geoMercator().scale(R * k).translate([-cx * k, cy * k]).clipExtent([[-3000, -4500], [3000, 4500]]);
    const path = geoPath(proj);
    const pool = d.shape?.atlas === "us" ? states : countries;
    const found = d.shape ? pool.find((c) => c.properties.name === d.shape!.name) : undefined;
    return { land: d.layers.length ? "" : countries.map((c) => path(c as GeoPermissibleObjects) ?? "").join(" "), lit: found ? (path(found as GeoPermissibleObjects) ?? "") : "" };
  }, [d, cx, cy]);
  const k = (d.from / wide) * (TALL.w / UNIT);
  const tilt = 30 - 22 * down;
  const lights = ease(f, 2, 20);
  const pts = d.places.map((p) => at(p.lon, p.lat));
  const key = TONES[tone].key;
  // Seen from space it is a photograph; without one it is the film's own map, cut from paper.
  const drawn = !d.layers.length;
  const dot = drawn ? PRINT.red : ACCENT;
  return (
    <AbsoluteFill style={{ background: drawn ? PRINT.paper : "#100B08", overflow: "hidden", perspective: 1700 }}>
      {drawn ? <PaperField /> : null}
      <AbsoluteFill style={{ transform: `rotateX(${tilt}deg) scale(${1.32 - 0.24 * down}) rotateZ(${(1 - down) * (info.move === "left" ? -5 : 5)}deg)`, transformOrigin: `50% ${(MID / TALL.h) * 100}%` }}>
        <AbsoluteFill style={{ filter: "contrast(1.2) saturate(0.58) brightness(0.74)" }}>
          {d.layers.map((l, i) => {
            const w = px(l.width);
            const h = (w * 16) / 9;
            // Each closer picture comes up as soon as it is large enough to be seen, its edge melting into the one below.
            const seen = i === 0 ? 1 : interpolate(w, [TALL.w * 0.35, TALL.w * 0.75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            const next = d.layers[i + 1];
            if (seen <= 0 || (next && px(next.width) > TALL.w * 2.2)) return null;
            const soft = i === 0 ? undefined : "radial-gradient(ellipse 50% 50% at 50% 50%, #000 62%, transparent 100%)";
            return <Img key={i} src={staticFile(l.src)} style={{ position: "absolute", left: TALL.w / 2 - w / 2, top: MID - h / 2, width: w, height: h, maxWidth: "none", opacity: seen, maskImage: soft, WebkitMaskImage: soft }} />;
          })}
        </AbsoluteFill>
        <svg width={TALL.w} height={TALL.h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <g transform={`translate(${TALL.w / 2} ${MID}) scale(${k})`}>
            {land ? (
              <>
                <path d={land} transform="translate(5 8)" fill="rgba(70,44,18,0.30)" />
                <path d={land} fill="none" stroke="#FFFDF6" strokeWidth={13} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <path d={land} fill="#DDC08C" stroke={PRINT.ink} strokeWidth={2.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </>
            ) : null}
            {lit && drawn ? (
              <g opacity={lights}>
                <path d={lit} transform="translate(7 12)" fill="rgba(60,34,12,0.42)" />
                <path d={lit} fill={PAPERS.brick} stroke="#FFFDF6" strokeWidth={9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            ) : lit ? (
              <>
                {/* Everything else goes dark, and the country's edge glows. */}
                <path d={`M-9000 -9000H9000V9000H-9000Z ${lit}`} fillRule="evenodd" fill="rgba(16,10,6,0.56)" opacity={lights} />
                <path d={lit} fill={alpha(NIGHT.signal, 0.10)} stroke="none" opacity={lights} />
                {[[30, 0.10], [15, 0.20], [4.5, 1]].map(([w, o]) => <path key={w} d={lit} fill="none" stroke={ACCENT} strokeWidth={w} strokeLinejoin="round" opacity={o! * lights} vectorEffect="non-scaling-stroke" />)}
              </>
            ) : null}
          </g>
          {pts.slice(1).map((b, i) => {
            const a = pts[i]!;
            const go = easeInOut(f, (cues[i + 1] ?? 20) - 20, (cues[i + 1] ?? 20) + 4);
            const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.24];
            const line = `M${a[0]} ${a[1]} Q${mx} ${my} ${b[0]} ${b[1]}`;
            return go > 0 ? [[22, 0.22], [7, 1]].map(([w, o]) => <path key={`${i}${w}`} d={line} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - go} fill="none" stroke={dot} strokeWidth={w} strokeLinecap="round" opacity={o} />) : null;
          })}
          {pts.map(([x, y], i) => {
            const on = ease(f, (cues[i] ?? 8) - 5, (cues[i] ?? 8) + 7);
            if (on <= 0 || (lit && d.places[i]!.area)) return null;
            const ring = ((f - (cues[i] ?? 8)) % 46) / 46;
            return (
              <g key={i} opacity={on}>
                <circle cx={x} cy={y} r={22 + 92 * Math.max(0, ring)} fill="none" stroke={dot} strokeWidth={4} opacity={0.75 * (1 - Math.max(0, ring))} />
                <circle cx={x} cy={y} r={46} fill={alpha(dot, 0.28)} />
                <circle cx={x} cy={y} r={17} fill={dot} stroke="#FFE9D6" strokeWidth={5} />
              </g>
            );
          })}
        </svg>
      </AbsoluteFill>
      {drawn ? null : <AbsoluteFill style={{ background: `radial-gradient(ellipse 78% 58% at 50% ${(MID / TALL.h) * 100}%, transparent 38%, rgba(16,10,6,0.42) 74%, rgba(16,10,6,0.8) 100%)` }} />}
      <AbsoluteFill style={{ mixBlendMode: "soft-light", opacity: drawn ? 0 : 0.35, background: `linear-gradient(168deg, ${key}, ${TONES[tone].fill})` }} />
      {/* The names stand upright before the map, however it is tilted. */}
      {d.places.map((p, i) => {
        const on = ease(f, (cues[i] ?? 8) - 3, (cues[i] ?? 8) + 9);
        const size = fit(p.name, many ? 92 : 148, many ? 560 : 900, 0.54);
        const tagW = Math.min(many ? 560 : 940, Math.max(p.name.length * size * 0.54, (p.label?.length ?? 0) * (many ? 22 : 27)) + 90);
        // Alone it stands large above its spot; two or three stand beside theirs.
        const [x, y] = pts[i]!;
        const left = many ? Math.max(SAFE.side, Math.min(TALL.w - SAFE.side - 560, x - 280)) : 90;
        const above = many ? (i === spot ? y < 760 : y < 960) : true;
        const top = many ? Math.max(SAFE.top, Math.min(SAFE.bottom - 330, above ? y - 210 : y + 74)) : SAFE.top + 70;
        return on > 0 ? (
          <div key={i} style={{ position: "absolute", left, width: many ? 560 : 900, top, textAlign: "center", opacity: on, transform: `translateY(${(1 - on) * 22}px)`, color: drawn ? PRINT.ink : LIGHT, textShadow: drawn ? undefined : SHADOW }}>
            {drawn ? <Cut x={(many ? 280 : 450) - tagW / 2} y={-30} w={tagW} h={size + 58 + (p.label ? 70 : 0)} seed={`${info.id}n${i}`} level={2} tilt={i % 2 ? 1 : -1.2} /> : null}
            <div style={{ position: "relative", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.01em" }}>{p.name}</div>
            {p.label ? <div style={{ fontFamily: sans, fontWeight: 500, fontSize: many ? 40 : 50, lineHeight: 1.15, marginTop: 12, position: "relative", color: drawn ? PRINT.graphite : "#F1DEC4" }}>{p.label}</div> : null}
          </div>
        ) : null;
      })}
    </AbsoluteFill>
  );
};
const MID = 880;
export const SHADOW = "0 2px 5px rgba(0,0,0,0.75), 0 0 34px rgba(0,0,0,0.75)";

// ---- a page under the lamp -----------------------------------------------------------------------
const ClosePaper: React.FC<{ d: Extract<TallPicture, { kind: "paper" }>; info: Info }> = ({ d, info }) => {
  const f = useCurrentFrame();
  const at = Math.min(info.cues[0] ?? 8, Math.max(6, info.dur * 0.35));
  const sweep = easeInOut(f, at, at + 24);
  const t = t01(f, info.dur);
  const L = d.words.length;
  const size = L > 70 ? 82 : L > 40 ? 98 : 116;
  const side = info.move === "left" ? -1 : 1;
  return (
    <AbsoluteFill style={{ background: PRINT.desk, overflow: "hidden", perspective: 1500 }}>
      <div style={{ ...ON_PAPER, position: "absolute", left: -190, top: -260, width: 1460, height: 2440, transformOrigin: "50% 46%", transform: `rotateX(${20 - 11 * t}deg) rotateZ(${side * (-5.5 + 2 * t)}deg) scale(${1 + 0.11 * t}) translateY(${24 - 48 * t}px)`, backgroundColor: PRINT.sheet, backgroundImage: TEX.paper, backgroundSize: "900px 900px", backgroundBlendMode: "multiply" }}>
        <div style={{ position: "absolute", left: 290, width: 900, top: 520, fontFamily: sans, fontWeight: 600, fontSize: 36, lineHeight: 1.2, letterSpacing: "0.02em", color: PRINT.graphite, borderBottom: "3px solid #A08C6E", paddingBottom: 18 }}>{d.title}</div>
        <div className="prose" style={{ position: "absolute", left: 290, width: 900, top: 660, height: 860, display: "flex", alignItems: "center", fontFamily: serif, fontSize: size, lineHeight: 1.24, color: PRINT.graphite }}>
          <div>
            {d.before ? `…${d.before} ` : ""}
            <span style={{ backgroundImage: MARKER_STROKE, backgroundRepeat: "no-repeat", backgroundSize: `${sweep * 100}% 100%`, fontWeight: 600, color: PRINT.ink, padding: "2px 6px", margin: "0 -6px" }}>{d.words}</span>
            {/^[.,;:!?)\]]/.test(d.after) ? "" : " "}{d.after ? `${d.after}…` : ""}
          </div>
        </div>
      </div>
      {/* The lamp on it, and the far and the near edge out of focus. */}
      <AbsoluteFill style={{ mixBlendMode: "multiply", background: "radial-gradient(ellipse 74% 46% at 50% 46%, #FFFFFF 0%, #FFFFFF 40%, #F6EBD8 70%, #C9B08C 100%)" }} />
      {["bottom", "top"].map((to) => <AbsoluteFill key={to} style={{ backdropFilter: "blur(8px)", maskImage: `linear-gradient(to ${to}, #000 4%, transparent 22%)`, WebkitMaskImage: `linear-gradient(to ${to}, #000 4%, transparent 22%)` }} />)}
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(8,6,4,0.86) 12%, rgba(8,6,4,0.5) 27%, transparent 40%)" }} />
    </AbsoluteFill>
  );
};

// ---- amounts on paper -----------------------------------------------------------------
const Columns: React.FC<{ d: Extract<TallPicture, { kind: "compare" }>; info: Info }> = ({ d, info }) => {
  const f = useCurrentFrame();
  const n = d.bars.length;
  const top = Math.max(...d.bars.map((b) => b.value), 1e-9);
  const foot = 1180;
  const tall = 720;
  const side = 84;
  const slot = (TALL.w - side * 2) / n;
  const wide = Math.min(330, slot * 0.72);
  const best = d.bars.findIndex((b) => b.value === top);
  const t = t01(f, info.dur);
  return (
    <AbsoluteFill style={{ overflow: "hidden", perspective: 1500 }}>
      <PaperField />
      <AbsoluteFill style={{ transform: `rotateY(${(0.5 - t) * 13}deg) scale(${1 + 0.07 * t})`, transformOrigin: "50% 50%" }}>
        {d.bars.map((b, i) => {
          const at = info.cues[i] ?? 8;
          const up = ease(f, at - 3, at + 19);
          const h = Math.max(6, (b.value / top) * tall) * up;
          const hot = i === (n === 2 ? n - 1 : best);
          const x = side + slot * i + (slot - wide) / 2;
          const color = hot ? PRINT.red : PRINT.blue;
          const size = Math.min(150, fit(b.display, 150, slot - 24, 0.56));
          return (
            <React.Fragment key={i}>
              <Cut x={x} y={foot - h} w={wide} h={h} seed={`${info.id}b${i}`} color={color} level={2} crease={0.5} />
              <div style={{ position: "absolute", left: side + slot * i, width: slot, top: foot - h - 40 - size, textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.02em", color, opacity: ease(f, at - 2, at + 6), whiteSpace: "nowrap" }}>{b.display}</div>
              <div style={{ position: "absolute", left: side + slot * i + 8, width: slot - 16, top: foot + 26, textAlign: "center", fontFamily: sans, fontWeight: 600, fontSize: n === 2 ? 50 : 40, lineHeight: 1.12, color: PRINT.ink, opacity: ease(f, at - 2, at + 8) }}>{b.label}</div>
            </React.Fragment>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
