// Animated 3D scenes on a black stage: a dollar as a hundred pennies, amounts as stacks of coins, a
// hundred members, a queue at a gate, a warehouse aisle. Each one explains something the narration
// says; every number on it comes from a claim. Drawn live with three.js, so they are exact at any size.
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import {
  BoxGeometry, Color, Euler, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Quaternion, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
  type BufferGeometry, type Material,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { rand } from "../seed";
import { ease, easeInOut, useShot } from "../stage";
import { sans, serif } from "../theme";
import type { SceneItem, ShotData } from "../types";
import { FLOOR, fit, lines } from "./layout";

type S = Extract<ShotData, { type: "scene" }>;
type V3 = [number, number, number];

export const STAGE = "#0B0A09";
const COPPER = "#E08A4E";
const SILVER = "#C9CCD1";
const DIM = "#2B2825";
const ACCENT = "#FF9A5A";
const WHITE = "#FBF7EF";

const R = 0.5;
const H = 0.115;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A coin with a raised rim, lying flat with its foot at y = 0. */
const coinGeometry = () => {
  const pts = [[0, 0.012], [0.41, 0.012], [0.435, 0], [0.485, 0], [R, 0.014], [R, H - 0.014], [0.485, H], [0.435, H], [0.41, H - 0.014], [0.3, H - 0.014], [0.292, H - 0.008], [0.278, H - 0.008], [0.27, H - 0.014], [0, H - 0.014]];
  return new LatheGeometry(pts.map(([x, y]) => new Vector2(x!, y!)), 72);
};

export interface Item {
  p: V3;
  r?: V3;
  s?: V3 | number;
  c: string;
  /** 0 = its own colour, 1 = gone dark. */
  dim?: number;
}

/** Many copies of one shape. Written during render, so a frame never depends on the one before it. */
const Many: React.FC<{ of: () => BufferGeometry; items: Item[]; max: number; metal?: number; rough?: number }> = ({ of, items, max, metal = 0, rough = 0.7 }) => {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(of(), new MeshStandardMaterial({ metalness: metal, roughness: rough }) as Material, max);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [max, metal, rough]);
  const [m, q, e, c, d] = [new Matrix4(), new Quaternion(), new Euler(), new Color(), new Color(DIM)];
  items.slice(0, max).forEach((x, i) => {
    const s = x.s ?? 1;
    m.compose(new Vector3(...x.p), q.setFromEuler(e.set(...(x.r ?? [0, 0, 0]))), typeof s === "number" ? new Vector3(s, s, s) : new Vector3(...s));
    mesh.setMatrixAt(i, m);
    c.set(x.c);
    if (x.dim) c.lerp(d, x.dim);
    mesh.setColorAt(i, c);
  });
  mesh.count = Math.min(items.length, max);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return <primitive object={mesh} />;
};

const Coins: React.FC<{ items: Item[]; max: number }> = (p) => <Many of={coinGeometry} metal={0.92} rough={0.3} {...p} />;

/** Reflections for the metal, and the camera, both set before the frame is drawn. */
const Rig: React.FC<{ cam: V3; aim: V3; env: number }> = ({ cam, aim, env }) => {
  const { gl, scene, camera } = useThree();
  useMemo(() => {
    const pm = new PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    gl.outputColorSpace = SRGBColorSpace;
  }, [gl, scene]);
  scene.environmentIntensity = env;
  camera.position.set(...cam);
  camera.lookAt(...aim);
  camera.updateMatrixWorld();
  return null;
};

const FOV = 32;
const Set: React.FC<{ cam: V3; aim: V3; env?: number; fog?: [number, number]; spot?: V3; spotPower?: number; children: React.ReactNode }> = ({ cam, aim, env = 0.42, fog = [11, 21], spot = [-3, 9, 5], spotPower = 420, children }) => (
  <ThreeCanvas width={1920} height={1080} camera={{ position: cam, fov: FOV, near: 0.1, far: 120 }} shadows>
    <color attach="background" args={[STAGE]} />
    <fog attach="fog" args={[STAGE, ...fog]} />
    <Rig cam={cam} aim={aim} env={env} />
    <spotLight position={spot} angle={0.62} penumbra={0.9} intensity={spotPower} color="#FFE9CF" castShadow shadow-mapSize-width={4096} shadow-mapSize-height={4096} shadow-bias={-0.0004} shadow-radius={6} />
    <directionalLight position={[5, 3.2, -8]} intensity={0.55} color="#9DB6D6" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[160, 160]} />
      <meshStandardMaterial color="#141210" roughness={0.78} metalness={0} envMapIntensity={0.25} />
    </mesh>
    {children}
  </ThreeCanvas>
);

/** Where a point of the scene is on screen. */
const project = (cam: V3, aim: V3, p: V3): [number, number] => {
  const c = new PerspectiveCamera(FOV, 16 / 9, 0.1, 120);
  c.position.set(...cam);
  c.lookAt(...aim);
  c.updateMatrixWorld();
  const v = new Vector3(...p).project(c);
  return [(v.x * 0.5 + 0.5) * 1920, (0.5 - v.y * 0.5) * 1080];
};

const Title: React.FC<{ text: string | null; sub?: string | null }> = ({ text, sub }) => {
  const { f } = useShot();
  const head = text ? <div style={{ position: "absolute", left: 100, top: 78, width: 1500, fontFamily: serif, fontWeight: 600, fontSize: text.length > 40 ? 58 : 68, lineHeight: 1.06, color: WHITE, opacity: ease(f, 0, 16) }}>{text}</div> : null;
  return <>{head}{sub ? <div style={{ position: "absolute", left: 102, top: text ? 150 : 84, width: 1500, fontFamily: sans, fontWeight: 500, fontSize: 34, color: "rgba(251,247,239,0.78)", opacity: ease(f, 4, 20) }}>{sub}</div> : null}</>;
};

/** A figure and what it is, centred on a point of the picture. */
const Tag: React.FC<{ at: [number, number]; big: string | null; small: string; on: number; hot?: boolean; size?: number; w?: number; off?: number }> = ({ at, big, small, on, hot, size: most = 92, w = 480, off = 0 }) => {
  const size = big ? fit(big, most, w) : most;
  const label = lines(small, 38, w) > 2 ? 32 : 38;
  // However long the label, it ends above the line the source sits on.
  const h = (big ? size + 8 : 0) + lines(small, label, w) * label * 1.16;
  return (
  <div style={{ position: "absolute", left: Math.max(60, Math.min(1860 - w, at[0] - w / 2)), top: Math.min(at[1], FLOOR - h), width: w, textAlign: "center", opacity: on * (1 - off), transform: `translateY(${(1 - on) * 16}px)`, textShadow: "0 2px 18px rgba(0,0,0,0.85)" }}>
    {big ? <div style={{ fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, color: hot ? ACCENT : WHITE, fontVariantNumeric: "lining-nums tabular-nums" }}>{big}</div> : null}
    <div style={{ fontFamily: sans, fontWeight: 500, fontSize: label, lineHeight: 1.16, color: "rgba(251,247,239,0.92)", marginTop: 8 }}>{small}</div>
  </div>
  );
};

/** Whole pennies for each part of a hundred, adding up to exactly a hundred. */
export function pennies(parts: number[]): number[] {
  const out = parts.map(Math.floor);
  const order = parts.map((p, i) => [p - Math.floor(p), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < 100 - parts.reduce((n, p) => n + Math.floor(p), 0); k++) out[order[k % order.length]![1]]!++;
  return out;
}

const BACK = -3; // the piles taken away
const FRONT = 2.5; // the row that is left
/** A dollar as a hundred pennies. Each cost takes its pile away; what is left stays in the light. */
const Split: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const parts: SceneItem[] = [...d.items, d.rest!];
  const counts = pennies(parts.map((p) => p.value));
  const n = d.items.length;
  const last = ease(f, cue(n) - 4, cue(n) + 26);
  const drift = easeInOut(f, 0, dur) * 0.4;
  const settle = easeInOut(f, cue(0) - 6, cue(0) + 30);
  const cam = mix3([0.8 - drift, 10.6, 14.6], [0.2 - drift * 0.5, 7.2, 12.4], settle);
  const aim = mix3([0, 0, 0.5], [0, 0.1, 0.55], settle);
  // Costs gather in stacks behind, each over its own label; the rest waits in front of the labels.
  const piles = d.items.map((_, g) => {
    const cols = Math.ceil(counts[g]! / 10);
    return { cols, w: Math.max(cols * 1.12, n > 2 ? 3.2 : 3.5) };
  });
  const gap = n > 2 ? 0.3 : Math.max(0.6, 1.8 - Math.max(...piles.map((p) => p.w - 3.5)) * 0.3);
  const across = piles.reduce((x, p) => x + p.w, 0) + gap * (n - 1);
  const homes: V3[] = piles.map((p, g) => [piles.slice(0, g).reduce((x, q) => x + q.w + gap, 0) + p.w / 2 - across / 2, 0, BACK]);
  // Once the first cost has gone, the coins still there gather in front, clear of its label. The later
  // costs lift off the top of them; the ones that stay were underneath all along.
  const stay = counts[n]!;
  const first = stay > 10 ? 100 - stay : 90 + Math.floor((10 - stay) / 2);
  const under = (g: number) => (g === n ? 0 : stay + counts.slice(g + 1, n).reduce((x, y) => x + y, 0));
  const items: Item[] = [];
  let k = 0;
  counts.forEach((c, g) => {
    const cols = piles[g]?.cols ?? 1;
    for (let j = 0; j < c; j++, k++) {
      const slot = g === n ? first + j : k < first ? k : k + stay;
      let p: V3 = [((slot % 10) - 4.5) * 1.06, 0, (Math.floor(slot / 10) - 4.5) * 0.98];
      const spin: V3 = [0, rand(`${id}${k}`) * 6, 0];
      if (g > 0) {
        const m = under(g) + j;
        const t0 = cue(0) - 4 + rand(`${id}m${k}`) * 6;
        const t = easeInOut(f, t0, t0 + 22);
        p = mix3(p, [((m % 10) - 4.5) * 1.06, Math.floor(m / 10) * H, FRONT], t);
        p[1] += Math.sin(Math.PI * t) * 0.35;
      }
      if (g === n) {
        // A handful spreads out along the row; more than that stays stacked.
        if (stay <= 10) p = mix3(p, [(j - (stay - 1) / 2) * 1.2, 0, FRONT], last);
        items.push({ p, r: spin, c: COPPER });
        continue;
      }
      const st = Math.floor(j / 10);
      const home = homes[g]!;
      const to: V3 = [home[0] + (st - (cols - 1) / 2) * 1.12 + (rand(`${id}x${k}`) - 0.5) * 0.05, (j % 10) * H, home[2]];
      const t0 = cue(g) + (j / c) * 16 - 6;
      const t = easeInOut(f, t0, t0 + 24);
      p = mix3(p, to, t);
      p[1] += Math.sin(Math.PI * t) * (1.1 + (j % 10) * 0.05);
      items.push({ p, r: spin, c: COPPER, dim: t * 0.45 });
    }
  });
  return (
    <>
      <Set cam={cam} aim={aim} spot={[lerp(-2, 0, last), 10, lerp(5, 6.4, last)]} spotPower={620} fog={[17, 30]}><Coins items={items} max={100} /></Set>
      {d.items.map((x, i) => {
        const [px, py] = project(cam, aim, [homes[i]![0], 0, BACK + R]);
        const room = project(cam, aim, [homes[i]![0] + piles[i]!.w / 2, 0, BACK + R])[0] - project(cam, aim, [homes[i]![0] - piles[i]!.w / 2, 0, BACK + R])[0];
        return <Tag key={i} at={[px, py + 10]} big={x.display} small={x.label} on={ease(f, cue(i) + 14, cue(i) + 30)} size={70} w={Math.min(520, room)} />;
      })}
      <Tag at={[960, project(cam, aim, [0, 0, FRONT + R])[1] + 14]} big={d.rest!.display} small={d.rest!.label} on={ease(f, cue(n) + 8, cue(n) + 26)} hot size={112} w={820} />
    </>
  );
};

const TALL = 30;
/** A stack drawn exactly to scale: whole coins, the last one as thick as what is left over. */
function stack(units: number, x: number, z: number, seed: string, c: string, drop: (k: number) => number, base = 0): Item[] {
  const n = Math.max(1, Math.ceil(units - 1e-6));
  return Array.from({ length: n }, (_, k) => {
    const thick = Math.max(0.12, Math.min(1, units - k));
    const t = drop(k);
    return { p: [x + (rand(`${seed}x${k}`) - 0.5) * 0.07, (base + k) * H + (1 - t) * 1.1, z + (rand(`${seed}z${k}`) - 0.5) * 0.07] as V3, r: [0, rand(`${seed}r${k}`) * 6, 0] as V3, s: t <= 0.001 ? 0.0001 : ([1, thick, 1] as V3), c };
  });
}

/** Amounts side by side as stacks of coins, to scale. */
const Stacks: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const n = d.items.length;
  const max = Math.max(...d.items.map((x) => x.value));
  const gap = n === 2 ? 3.6 : n === 3 ? 3.1 : 2.6;
  const u = easeInOut(f, -10, dur + 10);
  const cam: V3 = [lerp(-2.6, 1.4, u), 3.7, lerp(14.4, 13, u)];
  const aim: V3 = [0, 1.12, 0];
  const x = (i: number) => (i - (n - 1) / 2) * gap;
  // The labels share one line, and each keeps to its own stack.
  const feet = d.items.map((_, i) => project(cam, aim, [x(i), 0, 0.6]));
  const base = Math.max(...feet.map((p) => p[1])) + 20;
  const apart = Math.min(...feet.slice(1).map((p, i) => p[0] - feet[i]![0]));
  const items = d.items.flatMap((it, i) => {
    const units = (it.value / max) * TALL;
    return stack(units, x(i), 0, `${id}${i}`, it.highlight ? COPPER : SILVER, (k) => ease(f, cue(i) + (k / Math.max(units, 8)) * 20 - 4, cue(i) + (k / Math.max(units, 8)) * 20 + 5));
  });
  return (
    <>
      <Set cam={cam} aim={aim}><Coins items={items} max={TALL * n + n} /></Set>
      {d.items.map((it, i) => <Tag key={i} at={[feet[i]![0], base]} big={it.display} small={it.label} on={ease(f, cue(i) - 2, cue(i) + 12)} hot={it.highlight} size={n > 3 ? 74 : 92} w={Math.min(480, apart - 24)} />)}
    </>
  );
};

/** One amount taken out of another: the coins are lifted off, and both halves stand side by side. */
const Subtract: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const [all, part] = [d.items[0]!, d.items[1]!];
  const total = TALL;
  const cut = (part.value / all.value) * total;
  const stay = total - cut;
  const u = easeInOut(f, -10, dur + 10);
  const cam: V3 = [lerp(1.8, -1.2, u), lerp(4.1, 3.2, u), lerp(13.6, 12, u)];
  const aim: V3 = [0, 0.95, 0];
  const t = easeInOut(f, cue(1) - 4, cue(1) + 44);
  const sx = lerp(0, -1.75, t);
  const items = [
    ...stack(stay, sx, 0, `${id}a`, SILVER, (k) => (f < 0 ? 1 : ease(f, cue(0) + k * 0.6 - 10, cue(0) + k * 0.6))),
    ...stack(cut, 0, 0, `${id}b`, COPPER, (k) => ease(f, cue(0) + (stay + k) * 0.6 - 10, cue(0) + (stay + k) * 0.6)).map((c, k): Item => {
      const s = easeInOut(f, cue(1) - 4 + (cut - k) * 0.35, cue(1) + 34 + (cut - k) * 0.35);
      return { ...c, p: [lerp(c.p[0], 1.75 + c.p[0], s), c.p[1] + lerp(stay * H, 0, s) + Math.sin(Math.PI * s) * 0.75, c.p[2]] };
    }),
  ];
  const base = Math.max(...[-1.75, 0, 1.75].map((x) => project(cam, aim, [x, 0, 0.6])[1])) + 20;
  const foot = (x: number): [number, number] => [project(cam, aim, [x, 0, 0.6])[0], base];
  return (
    <>
      <Set cam={cam} aim={aim}><Coins items={items} max={TALL * 2 + 4} /></Set>
      <Tag at={foot(0)} big={all.display} small={all.label} on={ease(f, cue(0), cue(0) + 14)} off={ease(f, cue(1) - 6, cue(1) + 6)} />
      <Tag at={foot(1.75)} big={part.display} small={part.label} on={ease(f, cue(1) + 26, cue(1) + 40)} hot />
      <Tag at={foot(-1.75)} big={d.rest!.display} small={d.rest!.label} on={ease(f, Math.max(cue(2) - 2, cue(1) + 30), Math.max(cue(2) - 2, cue(1) + 30) + 14)} />
    </>
  );
};

const pawn = () => new LatheGeometry([[0, 0], [0.27, 0], [0.28, 0.05], [0.25, 0.1], [0.19, 0.2], [0.15, 0.45], [0.125, 0.72], [0.12, 0.82], [0.17, 0.86], [0.17, 0.9], [0.09, 0.93], [0, 0.93]].map(([x, y]) => new Vector2(x!, y!)), 32);

/** Small turned figures: a body and a head. */
const People: React.FC<{ at: { p: V3; lit: number; turn?: number; lean?: number }[]; max: number }> = ({ at, max }) => (
  <>
    <Many of={() => pawn()} max={max} rough={0.55} metal={0.05} items={at.map((a) => ({ p: [a.p[0], a.p[1], a.p[2]], r: [a.lean ?? 0, a.turn ?? 0, 0], c: "#E9DFCF", dim: 1 - a.lit }))} />
    <Many of={() => new SphereGeometry(0.165, 28, 20)} max={max} rough={0.5} metal={0.05} items={at.map((a) => ({ p: [a.p[0], a.p[1] + 1.05, a.p[2]], c: "#F3EBDD", dim: 1 - a.lit }))} />
  </>
);

/** A share of people, as a hundred of them: the rest step back out of the light. */
const Crowd: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const it = d.items[0]!;
  const stay = Math.round(it.value * 100);
  const u = easeInOut(f, -10, dur + 10);
  const cam: V3 = [lerp(4.4, 3.4, u), lerp(9.6, 8.6, u), lerp(14.9, 14.2, u)];
  const aim: V3 = [2.6, 0.2, 0];
  const order = Array.from({ length: 100 }, (_, i) => i).sort((a, b) => rand(`${id}o${a}`) - rand(`${id}o${b}`));
  const leave = new globalThis.Set(order.slice(0, 100 - stay));
  const at = Array.from({ length: 100 }, (_, i) => {
    const [cx, cz] = [i % 10, Math.floor(i / 10)];
    const inn = ease(f, -8 + (cx + cz) * 1.1, 6 + (cx + cz) * 1.1);
    const t = leave.has(i) ? easeInOut(f, cue(0) - 4 + rand(`${id}t${i}`) * 14, cue(0) + 26 + rand(`${id}t${i}`) * 14) : 0;
    const p: V3 = [(cx - 4.5) * 0.74 + (rand(`${id}x${i}`) - 0.5) * 0.16, (1 - inn) * -1.4, (cz - 4.5) * 0.74 + (rand(`${id}z${i}`) - 0.5) * 0.16];
    return { p, lit: inn * (1 - t) };
  });
  return (
    <>
      <Set cam={cam} aim={aim} spot={[-2, 10, 5]} spotPower={620} fog={[15, 27]}><People at={at} max={100} /></Set>
      <div style={{ position: "absolute", right: 110, top: 380, width: 640, opacity: ease(f, cue(0) - 4, cue(0) + 12), textShadow: "0 2px 18px rgba(0,0,0,0.85)" }}>
        <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 190, lineHeight: 1, color: ACCENT }}>{it.display}</div>
        <div style={{ fontFamily: sans, fontWeight: 500, fontSize: 44, lineHeight: 1.18, color: WHITE, marginTop: 16 }}>{it.label}</div>
      </div>
    </>
  );
};

const GAP = 0.98;
const SMALL = 0.58;

/** People file through a gate; each one leaves a coin, and the pile beside it grows. */
const Gate: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const it = d.items[0];
  const u = easeInOut(f, -10, dur + 10);
  const cam: V3 = [lerp(-4.6, -1.4, u), lerp(2.3, 2.9, u), lerp(8.4, 9.2, u)];
  const aim: V3 = [0.9, 0.95, 0.2];
  const every = 12; // frames between one person and the next
  const speed = GAP / every;
  const time = f + 120; // the queue was moving before the shot began
  const people = Array.from({ length: 24 }, (_, i) => {
    const x = -11 + ((time * speed + i * GAP) % (24 * GAP));
    return { p: [x, Math.abs(Math.sin((time + i * 5) * 0.21)) * 0.05, -0.5] as V3, lit: 1, turn: 0, lean: 0 };
  });
  const coins: Item[] = [];
  const paid = Math.floor((time * speed) / GAP);
  for (let k = Math.max(0, paid - 70); k <= paid; k++) {
    const n = k - Math.max(0, paid - 70);
    const born = k * every;
    const t = Math.min(1, (time - born) / 16);
    if (t < 0) continue;
    // Five stacks beside the gate, filled in turn.
    const s = k % 5;
    const at = [[1.5, 1.05], [2.14, 1.3], [1.86, 1.86], [2.78, 1.0], [2.52, 1.95]][s]!;
    const home: V3 = [at[0]! + (rand(`${id}h${k}`) - 0.5) * 0.03, Math.floor(k / 5) * H * SMALL, at[1]!];
    const p = mix3([0.2, 1.0, -0.2], home, t);
    p[1] += Math.sin(Math.PI * t) * 0.9;
    coins.push({ p, r: [t < 1 ? (1 - t) * 7 : 0, rand(`${id}c${n}`) * 6, 0], c: COPPER, s: SMALL });
  }
  return (
    <>
      <Set cam={cam} aim={aim} spot={[-1, 8.5, 6]} spotPower={430}>
        <People at={people} max={24} />
        <Coins items={coins} max={80} />
        {[-1.15, 0.15].map((z) => (
          <mesh key={z} position={[0.2, 0.62, z]} castShadow receiveShadow>
            <boxGeometry args={[0.5, 1.24, 0.16]} />
            <meshStandardMaterial color="#8B9096" metalness={0.85} roughness={0.35} />
          </mesh>
        ))}
        {[-1.15, 0.15].map((z) => (
          <mesh key={`l${z}`} position={[0.2, 1.26, z]}>
            <boxGeometry args={[0.52, 0.035, 0.18]} />
            <meshBasicMaterial color={ACCENT} toneMapped={false} />
          </mesh>
        ))}
      </Set>
      {it ? <Tag at={[1480, 170]} big={it.display || null} small={it.label} on={ease(f, cue(0) - 4, cue(0) + 12)} hot size={170} w={760} /> : null}
    </>
  );
};

const BOXES = ["#B98B57", "#A87B4B", "#C79C68", "#8F9AA3", "#D8D2C6", "#6E7F8C", "#9C6E42", "#C96B3A"];
/** Down the aisle of a warehouse store: steel racks, goods on pallets, strip lights overhead. */
const Aisle: React.FC<{ d: S }> = ({ d }) => {
  const { f, dur, cue, id } = useShot();
  const it = d.items[0];
  const z0 = 7 - ((f + 20) / Math.max(1, dur + 40)) * 5.5;
  const cam: V3 = [Math.sin(f / 90) * 0.12, 1.75, z0];
  const aim: V3 = [0, 1.85, z0 - 10];
  const { boxes, steel } = useMemo(() => {
    const boxes: Item[] = [];
    const steel: Item[] = [];
    for (const side of [-1, 1]) {
      for (let bay = 0; bay < 12; bay++) {
        const z = 5 - bay * 2.7;
        for (const dx of [0, 1.3]) steel.push({ p: [side * (2.35 + dx), 2.6, z + 1.35], s: [0.1, 5.2, 0.1], c: "#C2551E" });
        for (let lv = 0; lv < 4; lv++) {
          const y = lv * 1.36;
          if (lv) steel.push({ p: [side * 3, y - 0.06, z], s: [1.45, 0.09, 2.7], c: "#C2551E" });
          const across = 2 + Math.floor(rand(`${id}${side}${bay}${lv}n`) * 2);
          for (let j = 0; j < across; j++) {
            const k = `${id}${side}${bay}${lv}${j}`;
            const w = 2.5 / across;
            const h = 0.55 + rand(`${k}h`) * 0.55;
            const c = BOXES[Math.floor(rand(`${id}${side}${bay}${lv}c`) * BOXES.length)]!;
            const rows = 1 + Math.floor(rand(`${k}r`) * 2.4);
            for (let q = 0; q < rows; q++) boxes.push({ p: [side * (3 + (rand(`${k}x`) - 0.5) * 0.1), y + (h / rows) * (q + 0.5), z - 1.25 + w * (j + 0.5)], s: [1.15, (h / rows) * 0.97, w * 0.92], r: [0, (rand(`${k}q${q}`) - 0.5) * 0.05, 0], c });
          }
        }
      }
    }
    return { boxes, steel };
  }, [id]);
  return (
    <>
      <Set cam={cam} aim={aim} env={0.32} fog={[7, 30]} spot={[0, 7, z0 + 1]} spotPower={170}>
        <Many of={() => new BoxGeometry(1, 1, 1)} items={boxes} max={700} rough={0.82} />
        <Many of={() => new BoxGeometry(1, 1, 1)} items={steel} max={140} rough={0.5} metal={0.3} />
        {Array.from({ length: 6 }, (_, i) => (
          <React.Fragment key={i}>
            <mesh position={[0, 6.1, 3 - i * 5]}><boxGeometry args={[0.35, 0.06, 2.6]} /><meshBasicMaterial color="#FFF6E6" fog={false} toneMapped={false} /></mesh>
            <pointLight position={[0, 5.4, 3 - i * 5]} intensity={34} distance={12} color="#FFE8CC" />
          </React.Fragment>
        ))}
      </Set>
      {it ? <><AbsoluteFill style={{ background: "radial-gradient(ellipse 46% 40% at 50% 52%, rgba(8,7,6,0.72), rgba(8,7,6,0) 100%)", opacity: ease(f, cue(0) - 8, cue(0) + 8) }} /><Tag at={[960, 430]} big={it.display || null} small={it.label} on={ease(f, cue(0) - 4, cue(0) + 12)} hot size={190} w={1100} /></> : null}
    </>
  );
};

export const SceneShot: React.FC<{ data: S; heading: string | null }> = ({ data, heading }) => (
  <AbsoluteFill style={{ background: STAGE }}>
    {data.kind === "split" ? <Split d={data} /> : data.kind === "stacks" ? <Stacks d={data} /> : data.kind === "subtract" ? <Subtract d={data} /> : data.kind === "crowd" ? <Crowd d={data} /> : data.kind === "gate" ? <Gate d={data} /> : <Aisle d={data} />}
    <Title text={heading} sub={data.whole} />
  </AbsoluteFill>
);
