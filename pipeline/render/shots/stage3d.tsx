// The stage the 3D scenes share, a dark sheet of the chapter's paper: its light, its floor and camera, coins and people, and the type
// set over it. Drawn live with three.js, so everything is exact at any size.
import "../three-quiet";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import {
  Color, Euler, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Quaternion, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
  type BufferGeometry, type Material,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { NIGHT } from "../palette";
import { TONES } from "../room";
import { ease, useShot } from "../stage";
import { sans, serif } from "../theme";
import type { ShotData } from "../types";
import { FLOOR, fit, lines } from "./layout";

export type S = Extract<ShotData, { type: "scene" }>;
export type V3 = [number, number, number];

export const STAGE = NIGHT.base;
export const COPPER = "#E08A4E";
export const SILVER = "#C9CCD1";
export const DIM = "#33241C";
export const ACCENT = NIGHT.signal;
export const WHITE = NIGHT.type;

export const R = 0.5;
export const H = 0.115;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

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
export const Many: React.FC<{ of: () => BufferGeometry; items: Item[]; max: number; metal?: number; rough?: number }> = ({ of, items, max, metal = 0, rough = 0.7 }) => {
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

export const Coins: React.FC<{ items: Item[]; max: number }> = (p) => <Many of={coinGeometry} metal={0.92} rough={0.3} {...p} />;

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
export const Set: React.FC<{ cam: V3; aim: V3; env?: number; fog?: [number, number]; spot?: V3; spotPower?: number; children: React.ReactNode }> = ({ cam, aim, env = 0.42, fog = [11, 21], spot = [-3, 9, 5], spotPower = 420, children }) => {
  const { tone } = useShot();
  const ground = `#${new Color(TONES[tone ?? "ember"].paper).multiplyScalar(0.52).getHexString()}`; // the lamp brings it back up to the paper's own colour
  return (
  <ThreeCanvas width={1920} height={1080} camera={{ position: cam, fov: FOV, near: 0.1, far: 120 }} shadows="percentage">
    <color attach="background" args={[ground]} />
    <fog attach="fog" args={[ground, ...fog]} />
    <Rig cam={cam} aim={aim} env={env} />
    <spotLight position={spot} angle={0.62} penumbra={0.9} intensity={spotPower} color="#FFE9CF" castShadow shadow-mapSize-width={4096} shadow-mapSize-height={4096} shadow-bias={-0.0004} shadow-radius={6} />
    <directionalLight position={[5, 3.2, -8]} intensity={1.1} color="#FFE9CF" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[160, 160]} />
      <meshStandardMaterial color={ground} roughness={0.96} metalness={0} envMapIntensity={0.5} />
    </mesh>
    {children}
  </ThreeCanvas>
  );
};

/** Where a point of the scene is on screen. */
export const project = (cam: V3, aim: V3, p: V3): [number, number] => {
  const c = new PerspectiveCamera(FOV, 16 / 9, 0.1, 120);
  c.position.set(...cam);
  c.lookAt(...aim);
  c.updateMatrixWorld();
  const v = new Vector3(...p).project(c);
  return [(v.x * 0.5 + 0.5) * 1920, (0.5 - v.y * 0.5) * 1080];
};

export const Title: React.FC<{ text: string | null; sub?: string | null }> = ({ text, sub }) => {
  const { f } = useShot();
  const head = text ? <div style={{ position: "absolute", left: 100, top: 78, width: 1500, fontFamily: serif, fontWeight: 600, fontSize: text.length > 40 ? 58 : 68, lineHeight: 1.06, color: WHITE, opacity: ease(f, 0, 16) }}>{text}</div> : null;
  return <>{head}{sub ? <div style={{ position: "absolute", left: 102, top: text ? 150 : 84, width: 1500, fontFamily: sans, fontWeight: 500, fontSize: 34, color: "rgba(251,247,239,0.78)", opacity: ease(f, 4, 20) }}>{sub}</div> : null}</>;
};

/** A figure and what it is, centred on a point of the picture. */
export const Tag: React.FC<{ at: [number, number]; big: string | null; small: string; on: number; hot?: boolean; size?: number; w?: number; off?: number }> = ({ at, big, small, on, hot, size: most = 92, w = 480, off = 0 }) => {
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

const pawn = () => new LatheGeometry([[0, 0], [0.27, 0], [0.28, 0.05], [0.25, 0.1], [0.19, 0.2], [0.15, 0.45], [0.125, 0.72], [0.12, 0.82], [0.17, 0.86], [0.17, 0.9], [0.09, 0.93], [0, 0.93]].map(([x, y]) => new Vector2(x!, y!)), 32);

const warm = (c: string, hot = 0) => (hot ? `#${new Color(c).lerp(new Color(COPPER), hot).getHexString()}` : c);

/** Small turned figures: a body and a head. */
export const People: React.FC<{ at: { p: V3; lit: number; turn?: number; lean?: number; hot?: number }[]; max: number }> = ({ at, max }) => (
  <>
    <Many of={() => pawn()} max={max} rough={0.55} metal={0.05} items={at.map((a) => ({ p: [a.p[0], a.p[1], a.p[2]], r: [a.lean ?? 0, a.turn ?? 0, 0], c: warm("#E9DFCF", a.hot), dim: 1 - a.lit }))} />
    <Many of={() => new SphereGeometry(0.165, 28, 20)} max={max} rough={0.5} metal={0.05} items={at.map((a) => ({ p: [a.p[0], a.p[1] + 1.05, a.p[2]], c: warm("#F3EBDD", a.hot), dim: 1 - a.lit }))} />
  </>
);
