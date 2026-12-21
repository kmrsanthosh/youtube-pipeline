// Tier-1 3D (plan stage 9): matte paper blocks on the desk, rendered with @remotion/three.
// Values are drawn as HTML labels over the canvas so the numbers stay crisp and checkable.
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { MarginNote, seedOf } from "../hand";
import { C, sans, serif } from "../theme";
import type { Bar, ShotData } from "../types";
import { ease } from "./common";

type S = Extract<ShotData, { type: "scene3d" }>;

const SPACING = 1.6;

const Blocks: React.FC<{ bars: Bar[]; grow: number; max: number }> = ({ bars, grow, max }) => {
  const n = bars.length;
  return (
    <group position={[-((n - 1) * SPACING) / 2, 0, 0]}>
      {bars.map((b, i) => {
        const h = Math.max(0.02, (Math.abs(b.value) / max) * 3.2 * ease(grow, i * 0.08, 0.5 + i * 0.08));
        return (
          <mesh key={i} position={[i * SPACING, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1, h, 1]} />
            <meshStandardMaterial color={b.highlight ? C.signal : "#B9B0A2"} roughness={0.95} metalness={0} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Values in a row under the scene, crisp HTML so every number stays checkable. */
const COL = 380;
/** Centre x of label column i, so notes can point at a value. */
const colX = (i: number, n: number) => 960 + (i - (n - 1) / 2) * COL;

const Labels: React.FC<{ bars: Bar[]; top: number }> = ({ bars, top }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center" }}>
      {bars.map((b, i) => (
        <div key={i} style={{ textAlign: "center", width: COL, opacity: ease(f, 20 + i * 4, 32 + i * 4) }}>
          <div style={{ fontFamily: serif, fontWeight: 600, fontSize: b.highlight ? 56 : 44, color: b.highlight ? C.signal : C.ink }}>{b.display}</div>
          <div style={{ fontFamily: sans, fontSize: 30, color: C.graphite }}>{b.label}</div>
        </div>
      ))}
    </div>
  );
};

export const Scene3DShot: React.FC<{ id: string; data: S; duration: number; note: string | null; offsetTop: number }> = ({ id, data, duration, note, offsetTop }) => {
  if (data.clip) {
    // Tier 2: a Blender render of the same data, filling the frame under the heading.
    return (
      <div style={{ position: "absolute", left: 0, top: -offsetTop, width: 1920, height: 1080 }}>
        <OffthreadVideo src={staticFile(data.clip)} muted style={{ width: 1920, height: 1080 }} />
        <Labels bars={data.bars} top={750} />
        {note ? <NoteToValue id={id} note={note} bars={data.bars} labelTop={750} /> : null}
      </div>
    );
  }
  return <ThreeScene id={id} data={data} duration={duration} note={note} />;
};

const ThreeScene: React.FC<{ id: string; data: S; duration: number; note: string | null }> = ({ id, data, duration, note }) => {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const height = 620;
  const grow = interpolate(f, [0, 40], [0, 1], { extrapolateRight: "clamp" });
  const angle = interpolate(f, [0, Math.max(duration, 1)], [-0.55, -0.25]);
  const max = Math.max(...data.bars.map((b) => Math.abs(b.value)), 1e-9);
  const n = data.bars.length;
  const dist = 6.2 + n * 0.9;
  const cam: [number, number, number] = [Math.sin(angle) * dist, 3.4, Math.cos(angle) * dist];
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 900 }}>
      <ThreeCanvas width={width} height={height} camera={{ position: cam, fov: 38 }} shadows>
        <CameraAim position={cam} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[5, 9, 7]} intensity={1.3} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
        {/* Shadows only: the paper desk behind the canvas stays visible. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[80, 80]} />
          <shadowMaterial opacity={0.22} />
        </mesh>
        <Blocks bars={data.bars} grow={grow} max={max} />
      </ThreeCanvas>
      <Labels bars={data.bars} top={640} />
      {note ? <NoteToValue id={id} note={note} bars={data.bars} labelTop={640} /> : null}
    </div>
  );
};

/** A margin note pointing at the highlighted value, written on the emptier side of the frame. */
const NoteToValue: React.FC<{ id: string; note: string; bars: Bar[]; labelTop: number }> = ({ id, note, bars, labelTop }) => {
  const n = bars.length;
  const hi = Math.max(0, bars.findIndex((b) => b.highlight));
  const x = colX(hi, n);
  const side = hi <= (n - 1) / 2 ? -1 : 1;
  return <MarginNote text={note} seed={seedOf(id)} x={Math.max(300, Math.min(1620, x + side * 430))} y={labelTop - 40} tx={x + side * 120} ty={labelTop + 30} delay={40} />;
};

/** Re-aims the camera every frame (the position animates with the frame). */
const CameraAim: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(...position);
  camera.lookAt(0, 1.2, 0);
  return null;
};
