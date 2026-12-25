// The film's own subject as a model: a restaurant, a shop, a warehouse or a factory on its plot of land.
// It stands whole, then opens up as the narration names a piece: the roof comes off, the building rises
// from the land, and the piece being spoken about is the only one in colour. No name or logo is on it.
import React, { useMemo } from "react";
import { BoxGeometry, Color } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { rand } from "../seed";
import { ease, easeInOut, useShot } from "../stage";
import { sans, serif } from "../theme";
import type { ModelPiece, ModelSubject } from "../types";
import { fit, lines } from "./layout";
import { ACCENT, lerp, Many, People, project, Set, type Item, type S, type V3, WHITE } from "./stage3d";

const CLAY = "#CBC3B5";
const PALE = "#DDD6C9";
const SOIL = "#4A3C30";
/** The lit piece: deeper than the coins' copper, because clay in this light washes out. */
const HOT = "#CF5F22";

/** How lit a piece is: 1 while it is the one being named, 0 when it is only part of the model. */
type Lit = Record<ModelPiece, number>;

/** The building's outside, in model units: width, depth, wall height. */
const SHELL: Record<ModelSubject, V3> = { restaurant: [4.3, 1.25, 2.9], store: [4.7, 1.5, 3.1], warehouse: [5.4, 1.95, 3.5], factory: [5.2, 1.7, 3.1] };
const PLOT: [number, number] = [8, 6];
const BACK = -0.75; // the building stands towards the back of its plot

const tint = (c: string, hot: number, rest = 0) => {
  const x = new Color(c);
  if (rest) x.lerp(new Color("#5B564E"), rest);
  return x.lerp(new Color(HOT), hot);
};

const Block: React.FC<{ p: V3; s: V3; c?: string; hot?: number; rest?: number; r?: V3; round?: number; opacity?: number }> = ({ p, s, c = CLAY, hot = 0, rest = 0, r, round = 0.025, opacity = 1 }) => {
  const [w, h, d] = s;
  const g = useMemo(() => new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2.1, h / 2.1, d / 2.1)), [w, h, d, round]);
  if (opacity <= 0.01) return null;
  return (
    <mesh position={p} rotation={r} geometry={g} castShadow={opacity > 0.6} receiveShadow>
      <meshStandardMaterial color={tint(c, hot, rest)} roughness={0.72} metalness={0.02} emissive={HOT} emissiveIntensity={hot * 0.14} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
};

const Glass: React.FC<{ p: V3; s: V3; hot: number }> = ({ p, s, hot }) => (
  <mesh position={p}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={tint("#BFD0DA", hot)} roughness={0.08} metalness={0.1} transparent opacity={0.2} depthWrite={false} />
  </mesh>
);

/** The plot: ground on a cut of earth, with a car park, a kerb and a few shrubs. */
const Land: React.FC<{ hot: number; rest: number; id: string }> = ({ hot, rest, id }) => (
  <group>
    <Block p={[0, -0.09, 0]} s={[PLOT[0], 0.18, PLOT[1]]} c="#8C877D" hot={hot} rest={rest} round={0.04} />
    <Block p={[0, -0.46, 0]} s={[PLOT[0] - 0.02, 0.56, PLOT[1] - 0.02]} c={SOIL} hot={hot * 0.7} rest={rest * 0.5} round={0.03} />
    {Array.from({ length: 7 }, (_, i) => <Block key={i} p={[-2.6 + i * 0.86, 0.006, 2.05]} s={[0.035, 0.012, 1.25]} c={WHITE} hot={hot * 0.4} rest={rest} round={0.004} />)}
    {[[-3.55, -2.2], [-3.5, -0.9], [-3.55, 0.35], [3.5, 0.3]].map(([x, z], i) => (
      <mesh key={i} position={[x!, 0.2, z!]} castShadow receiveShadow scale={0.24 + rand(`${id}t${i}`) * 0.09}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial color={tint("#8E9A82", hot * 0.5, rest)} roughness={0.95} flatShading />
      </mesh>
    ))}
  </group>
);

/** Walls and windows, with the front mostly glass where customers come in. */
const Walls: React.FC<{ of: ModelSubject; hot: number; rest: number }> = ({ of, hot, rest }) => {
  const [w, h, d] = SHELL[of];
  const T = 0.09;
  const shop = of === "restaurant" || of === "store";
  const bays = 5;
  const y = h / 2 + 0.06;
  return (
    <group>
      <Block p={[0, 0.03, 0]} s={[w + 0.12, 0.06, d + 0.12]} c={PALE} hot={hot} rest={rest} />
      <Block p={[0, y, -d / 2]} s={[w, h, T]} hot={hot} rest={rest} />
      <Block p={[-w / 2, y, 0]} s={[T, h, d]} hot={hot} rest={rest} />
      {shop ? (
        <>
          <Block p={[w / 2, y, -d * 0.24]} s={[T, h, d * 0.52]} hot={hot} rest={rest} />
          <Block p={[w / 2, 0.2, d * 0.26]} s={[T, 0.28, d * 0.48]} hot={hot} rest={rest} />
          <Glass p={[w / 2, y + 0.12, d * 0.26]} s={[0.02, h - 0.28, d * 0.46]} hot={hot} />
          <Block p={[0, h - 0.03, d / 2]} s={[w, 0.18, T]} hot={hot} rest={rest} />
          <Block p={[0, 0.17, d / 2]} s={[w, 0.2, T]} hot={hot} rest={rest} />
          {Array.from({ length: bays + 1 }, (_, i) => <Block key={i} p={[-w / 2 + (i * w) / bays, y, d / 2]} s={[0.07, h, T]} hot={hot} rest={rest} />)}
          {Array.from({ length: bays }, (_, i) => <Glass key={i} p={[-w / 2 + ((i + 0.5) * w) / bays, y, d / 2]} s={[w / bays - 0.07, h - 0.3, 0.02]} hot={hot} />)}
        </>
      ) : (
        <>
          <Block p={[w / 2, y, 0]} s={[T, h, d]} hot={hot} rest={rest} />
          {/* The front is cut low, as in an architect's model, so the inside can be seen. */}
          <Block p={[0, 0.28, d / 2]} s={[w, 0.44, T]} hot={hot} rest={rest} />
          {[-1, 0, 1].map((k) => <Block key={k} p={[k * w * 0.3, 0.32, d / 2 + 0.03]} s={[0.78, 0.4, T]} c="#A9A296" hot={hot} rest={rest} />)}
        </>
      )}
    </group>
  );
};

const Roof: React.FC<{ of: ModelSubject; hot: number; rest: number; up: number; opacity: number }> = ({ of, hot, rest, up, opacity }) => {
  const [w, h, d] = SHELL[of];
  const o = { hot, rest, opacity };
  return (
    <group position={[0, h + 0.1 + up, 0]}>
      <Block p={[0, 0.05, 0]} s={[w + 0.3, 0.12, d + 0.3]} c={PALE} {...o} />
      {of === "factory" ? (
        [-1.5, -0.5, 0.5, 1.5].map((k) => (
          // Sawtooth: a slope, and the upright it leans on.
          <React.Fragment key={k}>
            <Block p={[(k * w) / 4, 0.32, 0]} s={[w / 3.72, 0.06, d + 0.1]} r={[0, 0, 0.36]} {...o} />
            <Block p={[((k + 0.5) * w) / 4 - 0.02, 0.32, 0]} s={[0.05, 0.5, d + 0.08]} c="#AEB6BA" {...o} />
          </React.Fragment>
        ))
      ) : (
        <>
          <Block p={[-w * 0.24, 0.24, -d * 0.18]} s={[0.7, 0.28, 0.55]} c="#B9B2A5" {...o} />
          <Block p={[w * 0.12, 0.2, -d * 0.22]} s={[0.45, 0.2, 0.45]} c="#B9B2A5" {...o} />
        </>
      )}
      {of === "factory" ? <Block p={[w * 0.4, 0.62, -d * 0.36]} s={[0.26, 1.2, 0.26]} c="#B9B2A5" {...o} /> : null}
    </group>
  );
};

const Boxes: React.FC<{ items: Item[]; max: number }> = (p) => <Many of={() => new BoxGeometry(1, 1, 1)} rough={0.75} {...p} />;
const GOODS = ["#C9C1B2", "#B8AF9F", "#DDD6C9", "#A79E8F"];

/** What the building is full of. Equipment and stock are lit separately. */
const Inside: React.FC<{ of: ModelSubject; lit: Lit; rest: number; id: string }> = ({ of, lit, rest, id }) => {
  const [w, , d] = SHELL[of];
  const hex = (c: string, hot: number) => `#${tint(c, hot, rest).getHexString()}`;
  const kit = (p: V3, s: V3, c = "#C4C6C6") => ({ p, s, c: hex(c, lit.equipment) });
  const box = (p: V3, s: V3, key: string) => ({ p, s, c: hex(GOODS[Math.floor(rand(`${id}${key}`) * GOODS.length)]!, lit.stock) });
  const frame = (p: V3, s: V3) => ({ p, s, c: hex("#8F897D", lit.stock * 0.6) });
  const out: Item[] = [];
  if (of === "restaurant") {
    // The kitchen along the back wall, the counter in front of it, tables by the window.
    [0.55, 0.4, 0.62, 0.45, 0.55].forEach((h, i) => out.push(kit([-w / 2 + 0.5 + i * 0.72, 0.06 + h / 2, -d / 2 + 0.36], [0.62, h, 0.46])));
    out.push(kit([-0.45, 1.05, -d / 2 + 0.36], [2.9, 0.16, 0.5]));
    out.push(kit([-0.3, 0.3, -0.36], [3.1, 0.48, 0.3], "#D6D3CC"));
    [-1.3, -0.4, 0.5].forEach((x) => out.push(kit([x, 0.63, -0.36], [0.24, 0.2, 0.08], "#9DA3A6")));
    [-1.5, -0.5, 0.5, 1.5].forEach((x) => {
      out.push({ p: [x, 0.36, 0.86], s: [0.46, 0.05, 0.46], c: hex(PALE, 0) }, { p: [x, 0.2, 0.86], s: [0.07, 0.3, 0.07], c: hex("#A9A296", 0) });
      [-0.36, 0.36].forEach((k) => out.push({ p: [x + k, 0.17, 0.86], s: [0.17, 0.22, 0.24], c: hex("#B4AC9E", 0) }));
    });
  } else if (of === "factory") {
    // One line from the machines to finished boxes.
    out.push(kit([0, 0.3, -0.1], [w - 0.7, 0.1, 0.5], "#A9ADAE"));
    for (let i = 0; i < 8; i++) out.push(kit([-w / 2 + 0.6 + i * 0.58, 0.16, -0.1], [0.07, 0.24, 0.4], "#8D9193"));
    [-1.75, -0.55, 0.65].forEach((x, i) => out.push(kit([x, 0.62, -0.1], [0.62, 0.56 + i * 0.09, 0.78])));
    [-1.6, -0.4, 0.8].forEach((x) => out.push(kit([x, 0.42, -1.12], [0.8, 0.72, 0.5])));
    for (let i = 0; i < 4; i++) out.push(box([1.25 + i * 0.36, 0.46, -0.1], [0.24, 0.22, 0.26], `b${i}`));
    for (let i = 0; i < 12; i++) out.push(box([1.15 + (i % 4) * 0.38, 0.22 + Math.floor(i / 4) * 0.31, 0.98], [0.34, 0.29, 0.36], `s${i}`));
  } else {
    // Rows of racks, as high as the building allows.
    const tall = of === "warehouse";
    const rows = tall ? 4 : 4;
    const levels = tall ? 4 : 3;
    const step = tall ? 0.42 : 0.3;
    const run = tall ? w - 1 : w - 1.7;
    for (let r = 0; r < rows; r++) {
      const z = -d / 2 + 0.42 + r * (tall ? 0.78 : 0.58);
      for (let l = 0; l < levels; l++) {
        const y = 0.1 + l * step;
        out.push(frame([tall ? 0 : -0.35, y, z], [run, 0.03, 0.34]));
        const n = tall ? 9 : 13;
        for (let i = 0; i < n; i++) {
          const k = `${r}-${l}-${i}`;
          if (rand(`${id}gap${k}`) < 0.06) continue;
          const h = step * (0.5 + rand(`${id}h${k}`) * 0.34);
          out.push(box([(tall ? 0 : -0.35) - run / 2 + ((i + 0.5) * run) / n, y + 0.02 + h / 2, z], [(run / n) * 0.84, h, 0.28], k));
        }
      }
      for (const e of [-1, 0, 1]) out.push(frame([(tall ? 0 : -0.35) + (e * run) / 2, (levels * step) / 2 + 0.05, z], [0.04, levels * step, 0.36]));
    }
    // The checkouts, for a shop.
    if (!tall) [0.35, 0.95].forEach((z) => out.push({ p: [w / 2 - 0.55, 0.28, z], s: [0.62, 0.42, 0.24], c: hex(PALE, 0) }));
  }
  return <Boxes items={out} max={400} />;
};

const STAFF: Record<ModelSubject, [number, number][]> = {
  restaurant: [[-1.3, -0.72], [-0.3, -0.76], [0.6, -0.7], [-1.25, 0.12], [-0.35, 0.16], [0.55, 0.1], [0.95, 0.24]],
  store: [[1.45, 0.62], [1.75, -0.4], [-0.6, 0.98], [0.3, 1.05], [-1.5, 1.0]],
  warehouse: [[-1.9, 1.3], [-0.5, 1.38], [0.7, 1.28], [1.9, 1.36]],
  factory: [[-1.8, 0.52], [-0.6, 0.55], [0.5, 0.52], [-1.1, -0.62], [0.2, -0.62]],
};

/** Where a leader line meets each piece, in the model's own space. */
function anchor(of: ModelSubject, piece: ModelPiece): V3 {
  const [w, h, d] = SHELL[of];
  switch (piece) {
    case "land":
      return [PLOT[0] / 2 - 0.5, 0.02, 2.2];
    case "building":
      return [w / 2, h * 0.72, BACK - d * 0.2];
    case "sign":
      return [3.82, 2.3, -1.7];
    case "equipment":
      return of === "restaurant" ? [1.2, 0.5, BACK - 0.36] : [0.95, 0.95, BACK - 0.1];
    case "stock":
      return of === "factory" ? [2.1, 0.8, BACK + 0.98] : of === "store" ? [1.1, 0.95, BACK - 0.6] : [2.1, 1.65, BACK - 0.4];
    case "people": {
      const [x, z] = STAFF[of].at(of === "warehouse" ? -1 : 0)!;
      return [x, 0.75, BACK + z];
    }
  }
}

const INSIDE: ModelPiece[] = ["equipment", "stock", "people"];

/** Labels in a column: each beside its own piece where it can be, never touching the next, in the pieces' order down the screen. */
export function labelSlots(want: number[], heights: number[], top: number, bottom: number, gap = 34): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a]! - want[b]!);
  const y = want.map((w, i) => w - heights[i]! / 2);
  let at = top;
  for (const i of order) {
    y[i] = Math.max(at, y[i]!);
    at = y[i]! + heights[i]! + gap;
  }
  let foot = bottom;
  for (const i of order.toReversed()) {
    y[i] = Math.min(y[i]!, foot - heights[i]!);
    foot = y[i]! - gap;
  }
  return y;
}

export const Model: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const of = d.subject ?? "store";
  const [w, h] = SHELL[of];
  const pieces = d.items.map((x) => x.piece ?? "building");
  // Each piece is lit from the word that names it until the next one is named.
  const on = pieces.map((_, i) => ease(f, cue(i) - 4, cue(i) + 14));
  const lit: Lit = { land: 0, building: 0, equipment: 0, stock: 0, sign: 0, people: 0 };
  pieces.forEach((p, i) => (lit[p] = on[i]! * (1 - (on[i + 1] ?? 0))));
  // The one the label points at, when the story is about one person.
  const one = d.items.some((x) => x.single) ? (of === "warehouse" ? STAFF[of].length - 1 : 0) : -1;
  const any = Math.max(...Object.values(lit), 0);
  const rest = any * 0.42;
  // The roof is off from the first time the inside is named; the building is off the ground while the land is.
  const first = pieces.findIndex((p) => INSIDE.includes(p));
  const open = first < 0 ? 0 : easeInOut(f, cue(first) - 16, cue(first) + 16);
  const land = pieces.indexOf("land");
  const rise = land < 0 ? 0 : easeInOut(f, cue(land) - 8, cue(land) + 24) * (1 - (land + 1 < pieces.length ? easeInOut(f, cue(land + 1) - 14, cue(land + 1) + 12) : 0));
  // A tall building, or one with its roof still on, rises less, so it stays under the heading.
  const lift = rise * (0.95 - (h - 1.25) * 0.55) * lerp(0.62, 1, open);

  const u = easeInOut(f, -20, dur + 20);
  const aim: V3 = [2.25, 1.15 + (h - 1.25) * 0.75, 0];
  const orbit = (t: number): V3 => {
    const [turn, high, far] = [lerp(0.62, 0.34, t), lerp(0.5, 0.56, t), lerp(16.6, 15.3, t)];
    return [aim[0] + Math.sin(turn) * Math.cos(high) * far, aim[1] + Math.sin(high) * far, aim[2] + Math.cos(turn) * Math.cos(high) * far];
  };
  const cam = orbit(u);

  const LEFT = 1300;
  const W = 520;
  const sizes = d.items.map((x) => ({ big: x.display ? fit(x.display, 88, W) : 0, small: x.display ? 36 : 44 }));
  const heights = d.items.map((x, i) => (sizes[i]!.big ? sizes[i]!.big + 8 : 0) + lines(x.label, sizes[i]!.small, W) * sizes[i]!.small * 1.18);
  // Slots are worked out for the settled camera, so labels hold still while the model turns.
  const spots = pieces.map((p) => anchor(of, p));
  const still = labelSlots(spots.map((p) => project(orbit(0.5), aim, p)[1]), heights, 215, 915);

  return (
    <>
      <Set cam={cam} aim={aim} env={0.34} spot={[-5, 11, 7]} spotPower={760} fog={[20, 38]}>
        <group position={[0, 0.76, 0]}>
          <Land hot={lit.land} rest={rest * (1 - lit.land)} id={id} />
          <group position={[0, lift, 0]}>
            <group position={[0, 0, BACK]}>
              <Walls of={of} hot={lit.building} rest={rest * (1 - lit.building)} />
              <Roof of={of} hot={lit.building} rest={rest * (1 - lit.building)} up={open * 1.5} opacity={1 - easeInOut(open, 0.25, 1)} />
              <Inside of={of} lit={lit} rest={rest * 0.8} id={id} />
              <group scale={0.5} position={[0, 0.06, 0]}>
                <People max={8} at={STAFF[of].map(([x, z], i) => {
                  const hot = one < 0 || i === one ? lit.people : 0;
                  return { p: [x * 2, 0, z * 2] as V3, lit: 1 - rest * 0.8 * (1 - hot), hot };
                })} />
              </group>
              <pointLight position={[0, h + (of === "restaurant" ? -0.25 : 0.5), 0.6]} intensity={of === "restaurant" ? 6 : 3.5} distance={5} decay={1.6} color="#FFD9A8" />
              <pointLight position={[-w * 0.3, h + (of === "restaurant" ? -0.25 : 0.5), 0.6]} intensity={of === "restaurant" ? 3 : 1.5} distance={4} decay={1.6} color="#FFD9A8" />
            </group>
          </group>
          {of === "restaurant" || of === "store" ? (
            <group position={[3.35, 0, -1.7]}>
              <Block p={[0, 1.02, 0]} s={[0.12, 2.04, 0.12]} c="#A9A296" hot={lit.sign} rest={rest * (1 - lit.sign)} />
              <Block p={[0, 2.36, 0]} s={[1.05, 0.72, 0.16]} c={PALE} hot={lit.sign} rest={rest * (1 - lit.sign)} round={0.06} />
            </group>
          ) : null}
        </group>
      </Set>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {d.items.map((_, i) => {
          const [ax, ay, az] = spots[i]!;
          const raised = pieces[i] === "land" || pieces[i] === "sign" ? 0 : lift;
          const [x, y] = project(cam, aim, [ax, ay + 0.76 + raised, az]);
          const t = on[i]!;
          const now = 1 - (on[i + 1] ?? 0);
          const c = now > 0.5 ? ACCENT : "rgba(251,247,239,0.5)";
          const ty = still[i]! + (sizes[i]!.big ? sizes[i]!.big * 0.52 : sizes[i]!.small * 0.6);
          return (
            <g key={i} opacity={t}>
              <path d={`M ${x} ${y} L ${lerp(x, LEFT - 70, t)} ${lerp(y, ty, t)} L ${lerp(x, LEFT - 24, t)} ${lerp(y, ty, t)}`} fill="none" stroke={c} strokeWidth={3} />
              <circle cx={x} cy={y} r={8} fill={c} stroke="rgba(11,10,9,0.8)" strokeWidth={3} />
            </g>
          );
        })}
      </svg>
      {d.items.map((x, i) => {
        const now = 1 - (on[i + 1] ?? 0);
        return (
          <div key={i} style={{ position: "absolute", left: LEFT, top: still[i], width: W, opacity: on[i], textShadow: "0 2px 18px rgba(0,0,0,0.85)" }}>
            {x.display ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: sizes[i]!.big, lineHeight: 1, color: now > 0.5 ? ACCENT : WHITE, fontVariantNumeric: "lining-nums tabular-nums" }}>{x.display}</div> : null}
            <div style={{ fontFamily: sans, fontWeight: 500, fontSize: sizes[i]!.small, lineHeight: 1.18, color: x.display || now <= 0.5 ? "rgba(251,247,239,0.92)" : ACCENT, marginTop: x.display ? 8 : 0 }}>{x.label}</div>
          </div>
        );
      })}
    </>
  );
};
