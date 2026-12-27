// Shots told with things: objects laid on the desk as they are named, and a price that finally moves.
import React from "react";
import { noise2D } from "@remotion/noise";
import { interpolate } from "remotion";
import { Hand, Ink, MarginNote, inkOpts, rand, seedOf } from "../hand";
import { ON_PAPER } from "../room";
import { Cam, Heading, Sheet, ease, easeInOut, settle, useShot, type CamKey } from "../stage";
import { C, sans, serif } from "../theme";
import type { ShotData } from "../types";
import { fit } from "./layout";
import { ThingArt } from "./things";

type Item = Extract<ShotData, { type: "cutout" }>["items"][number];

/** A lot of one thing: rows filling up from the back, each copy set down a moment after the last. */
const Crowd: React.FC<{ item: Item; size: number; at: number; seed: string }> = ({ item, size, at, seed }) => {
  const { f } = useShot();
  const rows = [5, 4, 5, 4];
  let k = 0;
  return (
    <>
      {rows.flatMap((n, row) =>
        Array.from({ length: n }, (_, c) => {
          const i = k++;
          const s = size * (0.36 + row * 0.035);
          const t = settle(f, at + i * 1.7, at + i * 1.7 + 9);
          if (f < at + i * 1.7) return null;
          const x = size / 2 + (c - (n - 1) / 2) * size * 0.27 + (rand(`${seed}x${i}`) - 0.5) * 26 - s / 2;
          const y = size * (0.08 + row * 0.185) + (rand(`${seed}y${i}`) - 0.5) * 18;
          return (
            <div key={i} style={{ position: "absolute", left: x, top: y - (1 - t) * 60, width: s, height: s, transform: `rotate(${(rand(`${seed}r${i}`) - 0.5) * 12}deg)` }}>
              <ThingArt thing={item.thing} size={s} lift={Math.max(0, 1 - t)} />
            </div>
          );
        }),
      )}
    </>
  );
};

export const CutoutShot: React.FC<{ data: Extract<ShotData, { type: "cutout" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cue } = useShot();
  const n = data.items.length;
  const solo = n === 1;
  const beside = solo && data.items[0]!.display !== null; // the figure gets the other half of the frame
  const size = solo ? (data.items[0]!.many ? 780 : 720) : n === 2 ? 600 : 470;
  // The object has the frame to itself until its figure is spoken; then it makes room.
  const aside = beside ? easeInOut(f, cue(0) - 16, cue(0) + 2) : 0;
  const cx = solo ? [960 - 450 * aside] : n === 2 ? [530, 1390] : [350, 960, 1570];
  const cy = solo ? 500 : 450;
  const keys: CamKey[] = [solo ? { at: 0, x: 960, y: 540, z: 1 } : { at: 0, x: 960 + (cx[0]! - 960) * 0.62, y: 520, z: 1.14 }];
  // Close on what has been named; the camera makes room for each new thing as it arrives.
  if (!solo) data.items.forEach((_, i) => i && keys.push({ at: cue(i) - 20, x: i === n - 1 ? 960 : 960 + (cx[i]! - 960) * 0.3, y: 540, z: i === n - 1 ? 1.02 : 1.08, over: 26 }));
  else keys.push({ at: cue(0), x: 960, y: 535, z: beside ? 1.03 : 1.06, over: 60 });
  return (
    <Cam keys={keys}>
      {data.items.map((it, i) => {
        const at = i === 0 ? 0 : Math.max(0, cue(i) - 8); // never an empty desk
        const said = Math.max(at, cue(i) - 8);
        const seed = `${id}o${i}`;
        const t = settle(f, at, at + 12);
        const mark = easeInOut(f, said + 14, said + 28);
        const lift = Math.max(0, 1 - t);
        const s0 = seedOf(seed);
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: cx[i]! - size / 2, top: cy - size / 2, width: size, height: size, opacity: f >= at ? 1 : 0, transform: `translateY(${lift * -70}px) rotate(${(rand(`${seed}t`) - 0.5) * 7 + lift * 7 + noise2D(seed, f / 70, 0) * 1.1}deg) scale(${1 + lift * 0.12})` }}>
              {it.many ? <Crowd item={it} size={size} at={at} seed={seed} /> : <ThingArt thing={it.thing} size={size} lift={lift} />}
            </div>
            {it.mark !== "none" && mark > 0 ? (
              <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
                {it.mark === "cross" ? (
                  <>
                    <Ink make={(g) => g.line(cx[i]! - size * 0.38, cy - size * 0.36, cx[i]! + size * 0.38, cy + size * 0.36, inkOpts(s0, { stroke: C.signal, strokeWidth: 17, roughness: 2.2 }))} progress={Math.min(1, mark * 2)} />
                    {mark > 0.5 ? <Ink make={(g) => g.line(cx[i]! + size * 0.38, cy - size * 0.38, cx[i]! - size * 0.38, cy + size * 0.36, inkOpts(s0 + 1, { stroke: C.signal, strokeWidth: 17, roughness: 2.2 }))} progress={(mark - 0.5) * 2} /> : null}
                  </>
                ) : (
                  <Ink make={(g) => g.ellipse(cx[i]!, cy, size * 1.08, size * 1.0, inkOpts(s0, { stroke: C.signal, strokeWidth: 11, roughness: 1.6 }))} progress={mark} />
                )}
              </svg>
            ) : null}
            {!beside && it.label ? <Tag text={it.label} x={cx[i]!} y={solo ? 905 : 850} at={said + 4} seed={seed} max={solo ? 1200 : n === 2 ? 760 : 540} value={it.display} /> : null}
          </React.Fragment>
        );
      })}
      {beside ? <Beside item={data.items[0]!} at={cue(0)} seed={id} /> : null}
      {note ? <MarginNote text={note} seed={seedOf(id)} x={beside ? 1400 : 1560} y={beside ? 850 : 150} tx={beside ? 1330 : cx[n - 1]! + size * 0.3} ty={beside ? 770 : cy - size * 0.36} w={480} /> : null}
    </Cam>
  );
};

/** A label on its own slip of paper. */
const Tag: React.FC<{ text: string; x: number; y: number; at: number; seed: string; max: number; value: string | null }> = ({ text, x, y, at, seed, max, value }) => {
  const size = Math.min(64, (max - 70) / (text.length * 0.5));
  const w = Math.max(text.length * size * 0.5 + 76, value ? value.length * 62 + 80 : 0);
  const h = value ? 190 : 104;
  return (
    <Sheet x={x - w / 2} y={y - 52} w={w} h={h} stock="card" seed={`${seed}l`} at={at}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap" }}>
        {value ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 100, lineHeight: 1, color: C.signal }}>{value}</div> : null}
        <div style={{ fontFamily: value ? sans : serif, fontWeight: value ? 500 : 600, fontSize: value ? Math.min(42, size) : size, lineHeight: 1.1, color: C.ink }}>{text}</div>
      </div>
    </Sheet>
  );
};

const Beside: React.FC<{ item: Item; at: number; seed: string }> = ({ item, at, seed }) => {
  const { f } = useShot();
  const size = fit(item.display!, 280, 700, 0.62);
  const hit = interpolate(f, [at - 3, at + 4, at + 10], [1.3, 0.98, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      <Sheet x={1010} y={290} w={790} h={490} stock="card" seed={`${seed}b`} at={Math.max(2, at - 12)} fix="tape">
        <div style={{ position: "absolute", left: 0, right: 0, top: 84, height: 270, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.02em", color: C.signal, whiteSpace: "nowrap", opacity: f >= at - 3 ? 1 : 0, transform: `scale(${hit})` }}>{item.display}</div>
        <div style={{ position: "absolute", left: 40, right: 40, top: 376, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: 50, lineHeight: 1.12, color: C.ink, opacity: ease(f, at - 4, at + 8) }}>{item.label}</div>
      </Sheet>
    </>
  );
};

const Price: React.FC<{ text: string; x: number; y: number; at: number; seed: string; now: boolean }> = ({ text, x, y, at, seed, now }) => {
  const { f } = useShot();
  const size = fit(text, now ? 170 : 128, 420, 0.56);
  const w = Math.max(250, text.length * size * 0.56 + 130);
  const h = size * 1.42;
  const p = settle(f, at, at + 11);
  // Swings on its string, then hangs still.
  const swing = f > at ? Math.sin((f - at) / 4.2) * 7 * Math.exp(-(f - at) / 13) : 0;
  return f < at ? null : (
    <div style={{ ...ON_PAPER, position: "absolute", left: x - w / 2, top: y - h - 58, width: w, height: h, transformOrigin: `50% ${h + 58}px`, transform: `translateY(${(1 - p) * -60}px) rotate(${swing + (rand(seed) - 0.5) * 3}deg)`, filter: "drop-shadow(0 9px 9px rgba(58,42,20,0.32))" }}>
      <svg width={w} height={h + 58} style={{ position: "absolute", overflow: "visible" }}>
        <path d={`M${w / 2} ${h - 16}V${h + 54}`} stroke={C.ink} strokeWidth={5} fill="none" />
        <path d={`M10 0H${w - 10}Q${w} 0 ${w} 10V${h - 38}L${w - 44} ${h}H44L0 ${h - 38}V10Q0 0 10 0Z`} fill={now ? "#FFFDF7" : "#DDBF8F"} stroke={now ? C.signal : "none"} strokeWidth={6} />
        <circle cx={w / 2} cy={h - 18} r={9} fill={C.ink} />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: size * 0.09, height: h - 26, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, color: now ? C.signal : C.ink, whiteSpace: "nowrap" }}>{text}</div>
    </div>
  );
};

/** A value that sat still for years and then moved: the wait is drawn as long as it was. */
export const ChangeShot: React.FC<{ data: Extract<ShotData, { type: "change" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const years = data.since !== null ? data.until - data.since : 0;
  const long = years > 0;
  const x0 = long ? 330 : 520;
  const x1 = 1220;
  const x2 = 1640;
  const y = data.up ? 640 : 540;
  const y2 = data.up ? 520 : 680;
  const wait = long ? cue(2) : 0;
  const back = long ? easeInOut(f, wait - 6, wait + 40) : 1;
  const jump = easeInOut(f, cue(1) - 10, cue(1) + 4);
  const near = long ? x1 - 330 : x0; // until the wait is mentioned, only the recent past is drawn
  const left = near + (x0 - near) * back;
  const every = Math.max(1, Math.ceil(years / 10));
  const px = (i: number) => x0 + ((x1 - x0) * i) / Math.max(1, years);
  const bracket = easeInOut(f, cue(3), cue(3) + 22);
  return (
    <Cam keys={[{ at: 0, x: 1040, y: 540, z: 1.06 }, ...(long ? [{ at: wait - 6, x: 940, y: 550, z: 1.0, over: 44 }] : [{ at: cue(1), x: 1010, y: 540, z: 1.08, over: 50 }])]}>
      <Sheet x={150} y={96} w={1620} h={870} stock="ledger" seed={id} under={2} fix="tape">
        <Heading text={heading} />
      </Sheet>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <line x1={left} x2={x1} y1={y} y2={y} stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
        {jump > 0 ? <Ink make={(g) => g.linearPath([[x1, y], [x1 + 3, y2], [x2, y2 - 2]], inkOpts(seed, { stroke: C.signal, strokeWidth: 12, roughness: 0.8, disableMultiStroke: true }))} progress={jump} /> : null}
        {long
          ? Array.from({ length: years + 1 }, (_, i) => {
              const o = left <= px(i) + 2 ? ease(f, wait - 6, wait + 4) : 0;
              return o > 0 ? (
                <g key={i} opacity={i === years ? 1 : o}>
                  <line x1={px(i)} x2={px(i)} y1={y - 15} y2={y + 15} stroke={C.ink} strokeWidth={5} />
                  {i % every === 0 && years - i >= every * 0.7 ? <text x={px(i)} y={y + 62} textAnchor="middle" fontFamily={sans} fontWeight={500} fontSize={38} fill={C.ink}>{data.since! + i}</text> : null}
                </g>
              ) : null;
            })
          : null}
        {long && bracket > 0 ? <Ink make={(g) => g.curve([[x0, y + 88], [x0 + 12, y + 122], [(x0 + x1) / 2 - 20, y + 122], [(x0 + x1) / 2, y + 148], [(x0 + x1) / 2 + 20, y + 122], [x1 - 24, y + 122], [x1 - 10, y + 88]], inkOpts(seed + 3, { stroke: C.signal, strokeWidth: 6 }))} progress={bracket} /> : null}
      </svg>
      <Price text={data.from} x={long ? near + (x0 + (x1 - x0) * 0.42 - near) * back : 800} y={y} at={0} seed={`${id}a`} now={false} />
      <Price text={data.to} x={1440} y={y2} at={cue(1) - 2} seed={`${id}b`} now />
      <div style={{ position: "absolute", left: x1 - 20, top: y + 24 + (data.up ? 0 : 160), width: 460, textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: data.when.length > 10 ? 46 : 58, color: C.ink, opacity: ease(f, cue(1) - 14, cue(1)) }}>{data.when}</div>
      {long && years > 1 ? <Hand text={`${years} years`} x={(x0 + x1) / 2} y={y + 196} at={cue(3) + 14} size={82} /> : null}
      {note ? <MarginNote text={note} seed={seed + 8} x={1440} y={data.up ? 850 : 260} tx={1500} ty={data.up ? y2 + 30 : y2 - 190} w={440} /> : null}
    </Cam>
  );
};
