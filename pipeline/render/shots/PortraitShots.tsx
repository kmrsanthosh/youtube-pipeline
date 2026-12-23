// The long film's shots laid out again for a phone held upright. Shots made of a few big things get
// their own composition here; wide ones (charts, maps, pages) are framed closer by Short.tsx.
// Everything sits inside 1080 x 1150, clear of the buttons and titles the apps draw on top.
import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile } from "remotion";
import { Arrow, Ink, hand, inkOpts, seedOf } from "../hand";
import { Sheet, ease, easeInOut, settle, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import type { Bar, ShotData } from "../types";
import { PaperTag, ZoomShot, orderOf, twoLines } from "./ExplainShots";
import { fit } from "./layout";
import { ThingArt } from "./things";
import { marked } from "../timing";
import { penUnder, phraseStarts } from "./WordShots";

const land = (f: number, at: number) => ({ opacity: f >= at - 2 ? 1 : 0, transform: `scale(${interpolate(f, [at - 2, at + 4, at + 10], [1.28, 0.98, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})` });
const Big: React.FC<{ text: string; top: number; at: number; w?: number; left?: number; max?: number; color?: string }> = ({ text, top, at, w = 900, left = 90, max = 260, color = C.signal }) => {
  const { f } = useShot();
  const size = fit(text, max, w, /%/.test(text) ? 0.72 : 0.58);
  return <div style={{ position: "absolute", left, width: w, top, height: max * 1.1, paddingTop: size * 0.08, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.02em", color, whiteSpace: "nowrap", ...land(f, at) }}>{text}</div>;
};
const Say: React.FC<{ text: string; top: number; at: number; w?: number; left?: number; size?: number }> = ({ text, top, at, w = 840, left = 120, size = 60 }) => {
  const { f } = useShot();
  return <div style={{ position: "absolute", left, width: w, top, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: text.length > 44 ? size * 0.84 : size, lineHeight: 1.14, color: C.ink, opacity: ease(f, at, at + 10) }}>{text}</div>;
};

/** The upright version of a shot, or null when the wide one should be framed closer instead. */
export function portrait(d: ShotData): React.ReactElement | null {
  switch (d.type) {
    case "number":
      return <PNumber d={d} />;
    case "share":
      return <PShare d={d} />;
    case "insight":
      return d.parts ? <PMeasured d={d} parts={d.parts} /> : null;
    case "cutout":
      return <PCutout d={d} />;
    case "change":
      return <PChange d={d} />;
    case "quote":
      return <PQuote d={d} />;
    case "photo":
      return <PPhoto d={d} />;
    case "document":
      return <PPage d={d} />;
    case "flow":
      return d.nodes.length <= 4 && d.links.every((l) => l.to === l.from + 1) ? <PFlow d={d} /> : null;
    case "scene3d":
      return d.bars.length <= 3 ? <PBars bars={d.bars} /> : null;
    case "chart":
      return d.kind === "bar" && d.bars.length <= 4 && d.bars.every((b) => b.value >= 0) ? <PBars bars={d.bars} /> : null;
    case "table":
      return <PTable d={d} />;
    case "pricetag":
      return <PTags d={d} />;
    case "zoom":
      return <ZoomShot data={d} tall />;
    default:
      return null;
  }
}

const PNumber: React.FC<{ d: Extract<ShotData, { type: "number" }> }> = ({ d }) => {
  const { id, cue } = useShot();
  return (
    <Sheet x={60} y={210} w={960} h={720} stock="ruled" seed={id} under={1} fix="pin">
      <Big text={d.display} top={130} at={cue(0)} left={30} max={300} />
      <Say text={d.label} top={490} at={-10} left={60} size={66} />
    </Sheet>
  );
};

const PShare: React.FC<{ d: Extract<ShotData, { type: "share" }> }> = ({ d }) => {
  const { f, id, cue } = useShot();
  const at = Math.max(16, cue(0));
  const filled = interpolate(f, [at - 24, at], [0, Math.round(d.value * 100)], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Sheet x={50} y={30} w={980} h={1090} stock="ledger" seed={id} under={1} fix="tape">
      <Big text={d.display} top={40} at={at} left={40} max={230} />
      <svg width={980} height={1090} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 100 }, (_, i) => (
          <rect key={i} x={206 + (i % 10) * 57} y={310 + (9 - Math.floor(i / 10)) * 57} width={50} height={50} fill={i < filled ? C.signal : "rgba(255,255,255,0.5)"} stroke={i < filled ? C.signal : C.graphite} strokeWidth={2} />
        ))}
      </svg>
      <Say text={d.label} top={912} at={at + 2} left={70} size={62} />
    </Sheet>
  );
};

const PMeasured: React.FC<{ d: Extract<ShotData, { type: "insight" }>; parts: [number, number] }> = ({ d, parts }) => {
  const { f, id, cue } = useShot();
  const seed = seedOf(id);
  const res = cue(2);
  const foot = 760;
  const tall = 560;
  const h = [tall * (parts[0] / parts[1]), tall];
  const guide = easeInOut(f, res - 20, res - 4);
  return (
    <Sheet x={40} y={20} w={1000} h={1110} stock="ledger" seed={id} under={1} fix="tape">
      <svg width={1000} height={1110} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {[0, 1].map((i) => {
          const g = ease(f, cue(i) - 2, cue(i) + 20);
          return g > 0 ? <Ink key={i} make={(r) => r.rectangle(110 + i * 300, foot - h[i]! * g, 230, Math.max(2, h[i]! * g), inkOpts(seed + i * 7, { fill: i ? "#7F8E9A" : C.signal, fillStyle: i ? "hachure" : "solid", hachureGap: 10, fillWeight: 2.8, strokeWidth: 3.4 }))} /> : null;
        })}
        <line x1={110} x2={110 + 560 * guide} y1={foot - h[0]!} y2={foot - h[0]!} stroke={C.ink} strokeWidth={5} strokeDasharray="4 12" strokeLinecap="round" opacity={guide > 0 ? 1 : 0} />
      </svg>
      {[0, 1].map((i) => (
        <React.Fragment key={i}>
          <Big text={d.inputs[i]!.display} top={foot - h[i]! - 104} at={cue(i)} left={95 + i * 300} w={260} max={100} color={i ? C.ink : C.signal} />
          <Say text={d.inputs[i]!.label} top={foot + 16} at={cue(i)} left={90 + i * 300} w={270} size={40} />
        </React.Fragment>
      ))}
      <Big text={d.result} top={foot - h[0]! + 20} at={res} left={690} w={290} max={210} />
      <Say text={d.label} top={900} at={res + 6} left={60} w={880} size={56} />
    </Sheet>
  );
};

const PCutout: React.FC<{ d: Extract<ShotData, { type: "cutout" }> }> = ({ d }) => {
  const { f, id, cue } = useShot();
  const n = d.items.length;
  const solo = n === 1;
  const size = solo ? (d.items[0]!.display ? 620 : 800) : n === 2 ? 500 : 350;
  return (
    <>
      {d.items.map((it, i) => {
        const at = i === 0 ? (cue(0) < 0 ? -60 : 0) : Math.max(0, cue(i) - 8); // an opening is complete in its first frame
        const t = settle(f, at, at + 12);
        const y = solo ? (it.display ? 0 : 60) : n === 2 ? 30 + i * 550 : 15 + i * 375;
        const x = solo ? 540 - size / 2 : i % 2 ? 1000 - size : 60;
        const textX = i % 2 ? 40 : size + 70;
        const textW = 1080 - size - 110;
        const mark = easeInOut(f, cue(i) + 6, cue(i) + 20);
        if (f < at) return null;
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: x, top: y - (1 - t) * 60, width: size, height: size, transform: `rotate(${(1 - t) * 7 + (i % 2 ? 2 : -2)}deg)` }}>
              {it.many ? Array.from({ length: 9 }, (_, k) => <div key={k} style={{ position: "absolute", left: (k % 3) * size * 0.3, top: Math.floor(k / 3) * size * 0.3, width: size * 0.42, height: size * 0.42, opacity: f >= at + k * 2 ? 1 : 0 }}><ThingArt thing={it.thing} size={size * 0.42} /></div>) : <ThingArt thing={it.thing} size={size} lift={Math.max(0, 1 - t)} />}
            </div>
            {it.mark !== "none" && mark > 0 ? (
              <svg width={1080} height={1150} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
                {it.mark === "cross" ? <Ink make={(g) => g.line(x + size * 0.1, y + size * 0.12, x + size * 0.9, y + size * 0.88, inkOpts(seedOf(id) + i, { stroke: C.signal, strokeWidth: 18, roughness: 2 }))} progress={mark} /> : <Ink make={(g) => g.ellipse(x + size / 2, y + size / 2, size * 1.04, size, inkOpts(seedOf(id) + i, { stroke: C.signal, strokeWidth: 12, roughness: 1.6 }))} progress={mark} />}
              </svg>
            ) : null}
            {solo && it.display ? (
              <Sheet x={90} y={620} w={900} h={450} stock="card" seed={`${id}c`} fix="tape" at={cue(0) < 0 ? -30 : Math.max(1, cue(0) - 12)}>
                <Big text={it.display} top={30} at={cue(0)} left={20} w={860} max={250} />
                {it.label ? <Say text={it.label} top={300} at={cue(0) - 4} left={50} w={800} size={62} /> : null}
              </Sheet>
            ) : it.label ? (
              <Sheet x={solo ? 190 : textX} y={solo ? 900 : y + size / 2 - 80} w={solo ? 700 : textW} h={it.display ? 250 : 160} stock="card" seed={`${id}l${i}`} at={cue(i) - 2}>
                {it.display ? <Big text={it.display} top={14} at={cue(i)} left={10} w={(solo ? 700 : textW) - 20} max={130} /> : null}
                <div style={{ position: "absolute", left: 16, right: 16, bottom: 0, height: it.display ? 100 : 160, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: serif, fontWeight: 600, fontSize: Math.min(62, ((solo ? 660 : textW) * 1.6) / Math.max(10, it.label.length)), lineHeight: 1.05, color: C.ink }}>{it.label}</div>
              </Sheet>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
};

const PChange: React.FC<{ d: Extract<ShotData, { type: "change" }> }> = ({ d }) => {
  const { f, id, cue } = useShot();
  const years = d.since === null ? 0 : d.until - d.since;
  const go = easeInOut(f, cue(1) - 10, cue(1) + 2);
  return (
    <Sheet x={50} y={60} w={980} h={1010} stock="ledger" seed={id} under={1} fix="tape">
      <Big text={d.from} top={90} at={cue(0)} left={60} w={400} max={200} color={C.graphite} />
      <Big text={d.to} top={90} at={cue(1)} left={520} w={400} max={240} />
      <svg width={980} height={1010} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <Ink make={(g) => g.linearPath([[90, 640], [610, 640], [614, d.up ? 520 : 760], [890, d.up ? 520 : 760]], inkOpts(seedOf(id), { stroke: C.signal, strokeWidth: 13, roughness: 0.8, disableMultiStroke: true }))} progress={0.6 * ease(f, 0, 20) + 0.4 * go} />
      </svg>
      <Say text={d.when} top={390} at={cue(1)} left={470} w={480} size={56} />
      {years > 1 ? <Say text={`${years} years`} top={690} at={cue(3)} left={90} w={500} size={92} /> : null}
    </Sheet>
  );
};

const PQuote: React.FC<{ d: Extract<ShotData, { type: "quote" }> }> = ({ d }) => {
  const { f, id, cues } = useShot();
  const words = d.text.split(/\s+/).filter(Boolean);
  const starts = phraseStarts(words);
  const L = d.text.length;
  const under = marked(words, d.emphasis);
  return (
    <Sheet x={50} y={90} w={980} h={960} seed={id} under={1} fix="clip">
      <div style={{ position: "absolute", left: 60, top: 10, fontFamily: serif, fontSize: 260, lineHeight: 1, color: C.signal }}>“</div>
      <div style={{ position: "absolute", left: 80, right: 70, top: 200, bottom: 150, display: "flex", alignItems: "center", fontFamily: serif, fontWeight: 600, fontSize: Math.min(130, 800 / Math.max(6, d.attribution.length * 0.5)), lineHeight: 1.05, color: C.ink, opacity: (cues[0] ?? 8) > 20 ? 1 - ease(f, (cues[0] ?? 8) - 12, (cues[0] ?? 8) - 5) : 0 }}>{d.attribution}</div>
      <div style={{ position: "absolute", left: 80, right: 70, top: 200, bottom: 150, display: "flex", alignItems: "center" }}>
        <div style={{ fontFamily: serif, fontSize: L > 180 ? 60 : L > 100 ? 78 : 108, lineHeight: 1.14, color: C.ink }}>{words.map((t, i) => <span key={i} style={{ opacity: ease(f, (cues[starts[i]!] ?? 8) - 4, (cues[starts[i]!] ?? 8) + 5), ...penUnder(f, cues[words.length], under, i) }}>{t} </span>)}</div>
      </div>
      <div style={{ position: "absolute", left: 80, bottom: 62, fontFamily: sans, fontWeight: 500, fontSize: 46, color: C.graphite, opacity: ease(f, (cues[0] ?? 8) - 4, (cues[0] ?? 8) + 8) }}>{d.attribution}</div>
    </Sheet>
  );
};

/** The passage itself, large enough to read, under the name of the page it comes from. */
const PPage: React.FC<{ d: Extract<ShotData, { type: "document" }> }> = ({ d }) => {
  const { f, id, cue, dur } = useShot();
  const start = Math.min(cue(0), Math.max(12, dur * 0.4));
  const sweep = easeInOut(f, start, start + 34);
  const L = d.quote.length;
  const size = L > 220 ? 46 : L > 120 ? 58 : 74;
  const tail = (s: string, n: number) => s.split(/\s+/).slice(-n).join(" ");
  const head = (s: string, n: number) => s.split(/\s+/).slice(0, n).join(" ");
  return (
    <Sheet x={50} y={20} w={980} h={1100} seed={id} under={2} fix="clip">
      <div style={{ position: "absolute", left: 70, right: 70, top: 60, fontFamily: serif, fontWeight: 600, fontSize: d.title.length > 60 ? 44 : 54, lineHeight: 1.1, color: C.ink, borderBottom: `4px solid ${C.ink}`, paddingBottom: 26 }}>{d.title}</div>
      <div className="prose" style={{ position: "absolute", left: 70, right: 70, top: 260, bottom: 40, overflow: "hidden", fontFamily: serif, fontSize: size, lineHeight: 1.42, color: "#8A8478", display: "flex", alignItems: "center" }}>
        <div>
          …{tail(d.before, 9)}{" "}
          <span style={{ backgroundImage: "linear-gradient(177deg, transparent 8%, rgba(255,176,92,0.95) 13%, rgba(255,160,70,0.88) 84%, transparent 92%)", backgroundRepeat: "no-repeat", backgroundSize: `${sweep * 100}% 100%`, fontWeight: 600, color: C.ink, padding: "2px 4px" }}>{d.quote}</span>
          {/^[.,;:!?)\]]/.test(d.after) ? "" : " "}{head(d.after, 9)}…
        </div>
      </div>
    </Sheet>
  );
};

/** One step under the next. */
const PFlow: React.FC<{ d: Extract<ShotData, { type: "flow" }> }> = ({ d }) => {
  const { f, id, cue } = useShot();
  const n = d.nodes.length;
  const h = n <= 3 ? 250 : 200;
  const step = (1130 - h) / Math.max(1, n - 1);
  return (
    <>
      {d.nodes.map((nd, i) => (
        <Sheet key={i} x={190} y={10 + i * step} w={700} h={h} stock="card" seed={`${id}n${i}`} at={i === 0 ? 0 : cue(i) - 5} fix={nd.highlight ? "pin" : null}>
          <div style={{ position: "absolute", inset: 14, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            {nd.display ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 130, lineHeight: 1, color: nd.highlight ? C.signal : C.ink }}>{nd.display}</div> : null}
            <div style={{ fontFamily: nd.display ? sans : serif, fontWeight: 600, fontSize: nd.display ? 52 : nd.label.length > 18 ? 66 : 84, lineHeight: 1.08, color: C.ink }}>{nd.label}</div>
          </div>
        </Sheet>
      ))}
      <svg width={1080} height={1150} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {d.links.map((l, i) => {
          const p = interpolate(f, [cue(l.to) + 2, cue(l.to) + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return p > 0 ? <Arrow key={i} x1={540} y1={10 + l.from * step + h + 18} x2={540} y2={10 + l.to * step - 18} seed={seedOf(id) + i} progress={p} bow={16} width={9} head={38} color={C.ink} /> : null;
        })}
      </svg>
      {d.links.map((l, i) => (l.label ? <div key={i} style={{ position: "absolute", left: 590, width: 420, top: 10 + l.from * step + h + (step - h) / 2 - 34, fontFamily: hand, fontWeight: 700, fontSize: 68, lineHeight: 1, color: C.signal, opacity: ease(f, cue(l.to) + 6, cue(l.to) + 16) }}>{l.label}</div> : null))}
    </>
  );
};

const PBars: React.FC<{ bars: Bar[] }> = ({ bars }) => {
  const { f, id, cue } = useShot();
  const n = bars.length;
  const top = Math.max(...bars.map((b) => b.value), 1e-9);
  const slot = 900 / n;
  const bw = Math.min(280, slot * 0.72);
  const foot = 900;
  return (
    <Sheet x={40} y={20} w={1000} h={1110} stock="ledger" seed={id} under={1} fix="tape">
      <svg width={1000} height={1110} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {bars.map((b, i) => {
          const h = Math.max(2, (b.value / top) * 690 * ease(f, cue(i) - 2, cue(i) + 20));
          return f >= cue(i) - 2 ? <Ink key={i} make={(r) => r.rectangle(50 + i * slot + (slot - bw) / 2, foot - h, bw, h, inkOpts(seedOf(id) + i * 7, { fill: b.highlight ? C.signal : "#7F8E9A", fillStyle: b.highlight ? "solid" : "hachure", hachureGap: 10, fillWeight: 2.8, strokeWidth: 3.4 }))} /> : null;
        })}
        <Ink make={(g) => g.line(40, foot, 960, foot + 3, inkOpts(seedOf(id), { strokeWidth: 5 }))} />
      </svg>
      {bars.map((b, i) => (
        <React.Fragment key={i}>
          <Big text={b.display} top={foot - (b.value / top) * 690 - 146} at={cue(i)} left={50 + i * slot} w={slot} max={130} color={b.highlight ? C.signal : C.ink} />
          <Say text={b.label} top={foot + 26} at={cue(i)} left={54 + i * slot} w={slot - 8} size={n <= 2 ? 58 : 44} />
        </React.Fragment>
      ))}
    </Sheet>
  );
};

const PPhoto: React.FC<{ d: Extract<ShotData, { type: "photo" }> }> = ({ d }) => {
  const { f, dur } = useShot();
  const at = d.focus ?? { x: 0.5, y: 0.45 };
  return (
    <AbsoluteFill style={{ height: 1150, overflow: "hidden", background: "#1B150D" }}>
      <Img src={staticFile(d.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${at.x * 100}% ${at.y * 100}%`, filter: "sepia(0.14) contrast(1.06) saturate(0.88)", transform: `scale(${1.03 + 0.1 * (f / Math.max(1, dur))})` }} />
      <div style={{ position: "absolute", left: 40, right: 200, bottom: 26, fontFamily: sans, fontSize: 24, color: "#FDFAF4", textShadow: "0 1px 5px rgba(0,0,0,0.9)" }}>{d.credit}</div>
    </AbsoluteFill>
  );
};

/** Each row's name above its figures, so both can be read on a phone. */
const PTable: React.FC<{ d: Extract<ShotData, { type: "table" }> }> = ({ d }) => {
  const { f, id, cue } = useShot();
  const ranking = d.kind === "ranking";
  const n = d.rows.length;
  const head = 110;
  const rh = Math.min(200, (1090 - head - 30) / n);
  const h = head + rh * n + 30;
  const cols = d.columns.length;
  const colW = ranking ? 370 : 900 / cols;
  const colX = (k: number) => (ranking ? (k ? 580 : 50) : 50 + k * colW);
  const order = d.columns.map((_, k) => (ranking ? orderOf(d, k) : d.rows.map((_, i) => i)));
  const nameSize = Math.min(...d.rows.map((r) => twoLines(r.name, ranking ? 38 : 48, ranking ? colW : 900, ranking ? rh * 0.5 : 56)));
  const figure = Math.min(...d.rows.flatMap((r) => r.cells.map((c) => fit(c.display, rh * (ranking ? 0.42 : 0.5), colW - 30, 0.6))));
  const y = (k: number, i: number) => head + order[k]!.indexOf(i) * rh;
  return (
    <Sheet x={40} y={(1150 - h) / 2} w={1000} h={h} stock="plain" seed={id} under={1} fix="tape">
      {d.columns.map((c, k) => (
        <div key={k} style={{ position: "absolute", left: colX(k), width: colW - 16, top: 14, height: head - 26, display: "flex", alignItems: "center", fontFamily: sans, fontWeight: 600, fontSize: twoLines(c, 40, colW - 16, head - 26), lineHeight: 1.05, color: C.graphite }}>{c}</div>
      ))}
      {ranking ? null : d.rows.map((r, i) => (r.highlight ? <div key={i} style={{ position: "absolute", left: 26, width: 948, top: head + i * rh + 3, height: rh - 6, background: "rgba(194,65,12,0.13)", opacity: ease(f, cue(i) - 3, cue(i) + 8) }} /> : null))}
      <svg width={1000} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {Array.from({ length: ranking ? 1 : n }, (_, i) => (
          <Ink key={i} make={(g) => g.line(30, head + i * rh, 970, head + i * rh, inkOpts(seedOf(id) + i, { stroke: i ? "rgba(97,92,84,0.45)" : C.ink, strokeWidth: i ? 2 : 3.5, roughness: 0.7 }))} />
        ))}
        {ranking ? [...d.rows.keys()].sort((a, b) => Number(d.rows[a]!.highlight) - Number(d.rows[b]!.highlight)).map((i) => {
          const p = easeInOut(f, cue(i) - 14, cue(i) + 4);
          const [a, b] = [y(0, i) + rh / 2, y(1, i) + rh / 2];
          const on = d.rows[i]!.highlight;
          return p > 0 ? <Ink key={`l${i}`} make={(g) => g.curve([[400, a], [440, a + (b - a) * 0.1], [520, b - (b - a) * 0.1], [560, b]], inkOpts(seedOf(id) + 20 + i, { stroke: on ? C.signal : "rgba(97,92,84,0.8)", strokeWidth: on ? 9 : 3.6, roughness: 0.6, disableMultiStroke: true }))} progress={p} /> : null;
        }) : null}
      </svg>
      {d.rows.map((r, i) => (
        <React.Fragment key={i}>
          {(ranking ? [0, 1] : [0]).map((k) => (
            <div key={k} style={{ position: "absolute", left: colX(k), width: ranking ? colW - 20 : 900, top: y(k, i), height: ranking ? rh * 0.55 : rh * 0.42, display: "flex", alignItems: "flex-end", fontFamily: sans, fontWeight: r.highlight ? 600 : 500, fontSize: nameSize, lineHeight: 1.02, color: C.ink, opacity: k ? ease(f, cue(i), cue(i) + 9) : ranking ? 1 : 0.55 + 0.45 * ease(f, cue(i) - 3, cue(i) + 8) }}>{r.name}</div>
          ))}
          {r.cells.map((c, k) => (
            <div key={k} style={{ position: "absolute", left: colX(k), top: y(k, i) + rh * (ranking ? 0.55 : 0.44), height: rh * (ranking ? 0.42 : 0.5), paddingTop: figure * 0.06, fontFamily: serif, fontWeight: 600, fontSize: figure, lineHeight: 1, letterSpacing: "-0.01em", whiteSpace: "nowrap", color: r.highlight ? C.signal : C.ink, opacity: ranking && k === 0 ? 1 : ease(f, cue(i) - 3, cue(i) + 7) }}>{c.display}</div>
          ))}
        </React.Fragment>
      ))}
    </Sheet>
  );
};

/** The product above, its price tags stacked under it, the first one overlapping the picture. */
const PTags: React.FC<{ d: Extract<ShotData, { type: "pricetag" }> }> = ({ d }) => {
  const { f, id, cue, dur } = useShot();
  const n = d.tags.length;
  const h = d.photo ? [230, 215, 190][n - 1]! : [290, 270, 250][n - 1]!;
  const w = Math.min(960, h * 3.9);
  const all = n * h + (n - 1) * 26;
  const top = d.photo ? 1130 - all : (1150 - all) / 2;
  return (
    <>
      {d.photo ? (
        <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: top + h * 0.45, overflow: "hidden", background: "#1B150D" }}>
          <Img src={staticFile(d.photo.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${d.photo.focus.x * 100}% ${d.photo.focus.y * 100}%`, filter: "sepia(0.14) contrast(1.06) saturate(0.88)", transform: `scale(${1.02 + 0.06 * (f / Math.max(1, dur))})`, transformOrigin: `${d.photo.focus.x * 100}% ${d.photo.focus.y * 100}%` }} />
          <div style={{ position: "absolute", left: 30, right: 200, top: 20, fontFamily: sans, fontSize: 24, color: "#FDFAF4", textShadow: "0 1px 5px rgba(0,0,0,0.9)" }}>{d.photo.credit}</div>
        </div>
      ) : null}
      {d.tags.map((t, i) => <PaperTag key={i} tag={t} box={{ x: (1080 - w) / 2, y: top + i * (h + 26), w, h }} hole="right" at={cue(i)} seed={`${id}t${i}`} first={i === 0} />)}
    </>
  );
};
