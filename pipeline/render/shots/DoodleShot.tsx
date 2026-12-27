// The film's one drawn joke: a few pen figures on a sheet of paper and a line under them, the kind of
// thing someone sketches on the back of a report.
import React from "react";
import { Hand, Ink, hand, inkOpts, seedOf } from "../hand";
import { Cam, Sheet, ease, settle, useShot } from "../stage";
import { C } from "../theme";
import type { Pose, ShotData } from "../types";
import { twoLines } from "./ExplainShots";
import { ThingArt } from "./things";

type Doodle = Extract<ShotData, { type: "doodle" }>;
type P = [number, number];

/** Joints of a figure whose feet stand at (0, 0), y upwards negative. `hold` is where the right hand is. */
export function joints(pose: Pose, holding = false): { head: P; neck: P; hip: P; left: P[]; right: P[]; legs: [P[], P[]]; mouth: number } {
  const base = { head: [0, -330] as P, neck: [0, -280] as P, hip: [0, -145] as P, legs: [[[0, -145], [-22, -70], [-42, 0]], [[0, -145], [22, -70], [42, 0]]] as [P[], P[]] };
  const sh: P = [0, -252];
  switch (pose) {
    case "shrug":
      return { ...base, left: [sh, [-66, -205], [-108, -262]], right: [sh, [66, -205], [108, -262]], mouth: -0.15 };
    case "point":
      return { ...base, left: [sh, [-40, -195], [-52, -140]], right: [sh, [70, -246], [140, -262]], mouth: 0.1 };
    case "cheer":
      return { ...base, left: [sh, [-62, -300], [-88, -372]], right: holding ? [sh, [66, -205], [108, -250]] : [sh, [62, -300], [88, -372]], mouth: 1 };
    case "slump":
      return { ...base, head: [34, -292], neck: [16, -250], left: [[12, -232], [-4, -170], [-14, -112]], right: [[12, -232], [42, -170], [48, -112]], mouth: -1 };
    case "run":
      return { ...base, head: [26, -326], neck: [18, -278], left: [[14, -250], [-44, -222], [-66, -262]], right: [[14, -250], [72, -214], [98, -258]], legs: [[[0, -145], [-54, -96], [-108, -112]], [[0, -145], [48, -92], [30, 0]]], mouth: 0.3 };
    default:
      return { ...base, left: [sh, [-44, -195], [-54, -134]], right: [sh, [44, -195], [62, -140]], mouth: 0.05 };
  }
}

const Person: React.FC<{ x: number; y: number; pose: Pose; holding: boolean; seed: number; at: number }> = ({ x, y, pose, holding, seed, at }) => {
  const { f } = useShot();
  const j = joints(pose, holding);
  const on = (p: P): P => [x + p[0], y + p[1]];
  const pen = (i: number, w = 7) => inkOpts(seed + i, { strokeWidth: w, roughness: 1.3, disableMultiStroke: true });
  const part = (k: number) => ease(f, at + k * 3, at + k * 3 + 9);
  const [hx, hy] = on(j.head);
  return (
    <>
      <circle cx={hx} cy={hy} r={46} fill="#FFFDF8" opacity={part(0)} />
      <Ink make={(g) => g.ellipse(hx, hy, 96, 100, pen(0))} progress={part(0)} />
      <Ink make={(g) => g.line(...on(j.neck), ...on(j.hip), pen(1))} progress={part(1)} />
      <Ink make={(g) => g.curve(j.legs[0].map(on), pen(2))} progress={part(2)} />
      <Ink make={(g) => g.curve(j.legs[1].map(on), pen(3))} progress={part(2)} />
      <Ink make={(g) => g.curve(j.left.map(on), pen(4))} progress={part(3)} />
      <Ink make={(g) => g.curve(j.right.map(on), pen(5))} progress={part(3)} />
      <g opacity={part(4)} stroke={C.ink} strokeWidth={5.5} fill="none" strokeLinecap="round">
        <path d={`M${hx - 15} ${hy - 10}v5M${hx + 17} ${hy - 10}v5M${hx - 16} ${hy + 18}q17 ${j.mouth * 16} 34 0`} />
      </g>
    </>
  );
};

const [SX, SY, SW, SH] = [230, 56, 1460, 856];
const GROUND = 606;

export const DoodleShot: React.FC<{ data: Doodle }> = ({ data }) => {
  const { f, id, cue } = useShot();
  const n = data.figures.length;
  const seed = seedOf(id);
  const xs = n === 1 ? [SW / 2] : n === 2 ? [SW * 0.32, SW * 0.68] : [SW * 0.21, SW * 0.5, SW * 0.79];
  const last = cue(n);
  const size = twoLines(data.caption, 78, 1240, 150);
  const speaker = data.figures.findIndex((x) => x.says?.trim());
  return (
    <Cam push={0.6}>
      <Sheet x={SX} y={SY} w={SW} h={SH} stock="plain" real seed={id} under={2} fix="tape" tilt={0.5}>
        <svg width={SW} height={SH} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Ink make={(g) => g.line(110, GROUND, SW - 110, GROUND + 3, inkOpts(seed, { strokeWidth: 4, roughness: 1.8, stroke: "rgba(28,27,25,0.55)" }))} progress={ease(f, -4, 10)} />
          {data.figures.map((x, i) => (x.who === "person" ? <Person key={i} x={xs[i]!} y={GROUND - 4} pose={x.pose} holding={x.holds !== null} seed={seed + 10 * (i + 1)} at={cue(i)} /> : null))}
        </svg>
        {data.figures.map((x, i) => {
          const t = settle(f, cue(i) + 6, cue(i) + 18);
          const o = f >= cue(i) + 6 ? 1 : 0;
          const big = n === 3 ? 290 : 340;
          const right = joints(x.pose, x.holds !== null).right.at(-1)!;
          const art = x.who !== "person" ? { thing: x.who, s: big, left: xs[i]! - big / 2, top: GROUND - big * 0.93 } : x.holds ? { thing: x.holds, s: 150, left: xs[i]! + right[0] - 46, top: GROUND + right[1] - 100 } : null;
          return (
            <React.Fragment key={i}>
              {art ? <div style={{ position: "absolute", left: art.left, top: art.top - (1 - t) * 40, width: art.s, height: art.s, opacity: o }}><ThingArt thing={art.thing} size={art.s} lift={Math.max(0, 1 - t)} /></div> : null}
              {x.label ? <div style={{ position: "absolute", left: xs[i]! - 200, top: GROUND + 10, width: 400, textAlign: "center", fontFamily: hand, fontWeight: 700, fontSize: 46, lineHeight: 1, color: C.graphite, opacity: ease(f, cue(i) + 10, cue(i) + 18) }}>{x.label}</div> : null}
            </React.Fragment>
          );
        })}
        {speaker >= 0 ? <Bubble text={data.figures[speaker]!.says!} x={xs[speaker]!} top={data.figures[speaker]!.who === "person" ? GROUND + joints(data.figures[speaker]!.pose).head[1] - 58 : GROUND - 330} at={last - 22} seed={seed + 77} /> : null}
        <div style={{ position: "absolute", left: 0, top: 0, width: SW }}>
          <Hand text={data.caption} x={SW / 2} y={GROUND + (size * data.caption.length * 0.4 > 1240 ? 116 : 146)} at={last} size={size} w={1260} tilt={-0.8} color={C.signal} />
        </div>
      </Sheet>
    </Cam>
  );
};

const Bubble: React.FC<{ text: string; x: number; top: number; at: number; seed: number }> = ({ text, x, top, at, seed }) => {
  const { f } = useShot();
  const o = ease(f, at, at + 8);
  if (o <= 0) return null;
  const w = Math.min(520, Math.max(230, text.length * 23 + 80));
  const rows = Math.ceil((text.length * 23) / (w - 60));
  const h = rows * 52 + 50;
  const y = Math.max(30, top - h - 34);
  const left = Math.max(40, Math.min(SW - 40 - w, x - w / 2));
  return (
    <div style={{ opacity: o }}>
      <svg width={SW} height={SH} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <path d={`M${x - 18} ${y + h - 6}L${x + 4} ${y + h + 30}L${x + 22} ${y + h - 6}`} fill="#FFFDF8" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        <Ink make={(g) => g.path(`M${left + 30} ${y}H${left + w - 30}Q${left + w} ${y} ${left + w} ${y + 30}V${y + h - 30}Q${left + w} ${y + h} ${left + w - 30} ${y + h}H${left + 30}Q${left} ${y + h} ${left} ${y + h - 30}V${y + 30}Q${left} ${y} ${left + 30} ${y}Z`, inkOpts(seed, { strokeWidth: 5, roughness: 0.9, fill: "#FFFDF8", fillStyle: "solid", disableMultiStroke: true }))} />
        <path d={`M${x - 14} ${y + h - 2}H${x + 18}`} stroke="#FFFDF8" strokeWidth={9} />
      </svg>
      <div style={{ position: "absolute", left: left + 24, top: y, width: w - 48, height: h, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: hand, fontWeight: 700, fontSize: 52, lineHeight: 1, color: C.ink }}>{text}</div>
    </div>
  );
};
