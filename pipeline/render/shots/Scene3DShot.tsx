// The 3D bar scene: a Blender render of the data when there is one, else the same scene drawn live
// with three.js. Values are HTML over the picture, pinned to the foot of each bar as the camera
// moves, so the numbers stay crisp and stay with the thing they describe.
import "../three-quiet";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";
import { PerspectiveCamera, Vector3 } from "three";
import { MarginNote, seedOf } from "../hand";
import { PAPERS, PRINT } from "../palette";
import { ON_PAPER, TONES } from "../room";
import { Cam, ease, useShot } from "../stage";
import { C, sans, serif } from "../theme";
import { GROW } from "../timing";
import type { Bar, ShotData } from "../types";
import { WHITE } from "./stage3d";

type S = Extract<ShotData, { type: "scene3d" }>;
const SPACING = 1.75;

const Labels: React.FC<{ bars: Bar[]; at: [number, number][] }> = ({ bars, at }) => {
  const { f, cue } = useShot();
  const gap = at.length > 1 ? Math.abs(at[1]![0] - at[0]![0]) : 520;
  const w = Math.min(460, Math.max(210, gap - 16));
  return (
    <>
      {bars.map((b, i) => {
        const o = ease(f, cue(i) - 2, cue(i) + 6);
        return (
          <div key={i} style={{ position: "absolute", left: at[i]![0] - w / 2, top: Math.min(776, at[i]![1] + 26), width: w, textAlign: "center", opacity: o, transform: `translateY(${(1 - o) * 14}px)` }}>
            {/* A paper tag for both: it reads the same over the clip's light table and over the dark sheet. */}
            <div style={{ display: "inline-block", minWidth: 200, maxWidth: w, ...ON_PAPER, background: PRINT.sheet, boxShadow: "2px 3px 3px rgba(20,10,4,0.4), 10px 16px 24px rgba(20,10,4,0.32)", transform: `rotate(${i % 2 ? 0.8 : -0.9}deg)`, padding: "20px 24px 16px" }}>
              <div style={{ fontFamily: serif, fontWeight: 600, fontSize: Math.min(94, (w - 50) / (b.display.length * 0.52)), lineHeight: 1, color: b.highlight ? C.signal : C.ink, fontVariantNumeric: "tabular-nums" }}>{b.display}</div>
              <div style={{ fontFamily: sans, fontWeight: 500, fontSize: w > 330 ? 42 : 34, lineHeight: 1.1, color: C.ink, marginTop: 6 }}>{b.label}</div>
            </div>
          </div>
        );
      })}
    </>
  );
};

/** Dark ink on the Blender clip's light desk; `light` on our own dark one. */
const Title: React.FC<{ text: string | null; light?: boolean }> = ({ text, light }) => {
  const { f } = useShot();
  return text ? <div style={{ position: "absolute", left: 110, top: 84, width: 1500, fontFamily: serif, fontWeight: 600, fontSize: 72, lineHeight: 1.06, color: light ? WHITE : "#1C1B19", opacity: ease(f, -4, 8) }}>{text}</div> : null;
};

const NoteToValue: React.FC<{ note: string; bars: Bar[]; at: [number, number][] }> = ({ note, bars, at }) => {
  const { id } = useShot();
  const hi = Math.max(0, bars.findIndex((b) => b.highlight));
  const [x, y] = at[hi]!;
  const side = x <= 960 ? -1 : 1;
  return <MarginNote text={note} seed={seedOf(id)} x={Math.max(250, Math.min(1670, x + side * 440))} y={Math.min(830, y + 40)} tx={x + side * 150} ty={Math.min(840, y + 66)} w={330} />;
};

export const Scene3DShot: React.FC<{ data: S; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, pre } = useShot();
  if (!data.clip) return <ThreeScene data={data} heading={heading} note={note} />;
  const n = data.bars.length;
  const frame = Math.max(0, Math.round(f + pre));
  const at = data.bars.map((_, i): [number, number] => {
    const p = data.track?.[Math.min(frame, data.track.length - 1)]?.[i];
    return p ? [p[0] * 1920, p[1] * 1080] : [960 + (i - (n - 1) / 2) * 380, 750];
  });
  return (
    <AbsoluteFill>
      <OffthreadVideo src={staticFile(data.clip)} muted style={{ width: 1920, height: 1080 }} />
      <Title text={heading} />
      <Labels bars={data.bars} at={at} />
      {note ? <NoteToValue note={note} bars={data.bars} at={at} /> : null}
    </AbsoluteFill>
  );
};

const ThreeScene: React.FC<{ data: S; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, dur, cue, tone } = useShot();
  const n = data.bars.length;
  const max = Math.max(...data.bars.map((b) => Math.abs(b.value)), 1e-9);
  const u = f / Math.max(1, dur);
  const angle = -0.42 + 0.34 * u;
  const dist = (7.2 + n * 1.1) * (1 - 0.1 * u);
  const cam: [number, number, number] = [Math.sin(angle) * dist, 3.3, Math.cos(angle) * dist];
  const aim: [number, number, number] = [0, 0.85, 0];
  const xOf = (i: number) => (i - (n - 1) / 2) * SPACING;
  const probe = new PerspectiveCamera(36, 16 / 9, 0.1, 100);
  probe.position.set(...cam);
  probe.lookAt(...aim);
  probe.updateMatrixWorld();
  const at = data.bars.map((_, i): [number, number] => {
    const v = new Vector3(xOf(i), 0, 0.5).project(probe);
    return [(v.x * 0.5 + 0.5) * 1920, (0.5 - v.y * 0.5) * 1080];
  });
  return (
    <Cam push={0.4} plain>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080 }}>
        <ThreeCanvas width={1920} height={1080} camera={{ position: cam, fov: 36 }} shadows="percentage" flat>
          <Aim position={cam} at={aim} />
          <ambientLight intensity={0.34} color="#FFF3E0" />
          <directionalLight position={[6, 4, -7]} intensity={1.7} color={TONES[tone ?? "ember"].fill} />
          <directionalLight position={[-5, 9, 6]} intensity={2.5} color="#FFE7C8" castShadow shadow-mapSize-width={4096} shadow-mapSize-height={4096} shadow-radius={7} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[80, 80]} />
            <shadowMaterial opacity={0.6} />
          </mesh>
          {data.bars.map((b, i) => {
            const h = Math.max(0.02, (Math.abs(b.value) / max) * 2.6 * ease(f, cue(i), cue(i) + GROW + 6));
            return f < cue(i) ? null : (
              <mesh key={i} position={[xOf(i), h / 2, 0]} rotation={[0, ((i % 2 ? 1 : -1) * Math.PI) / 70, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.05, h, 1.05]} />
                <meshStandardMaterial color={b.highlight ? PAPERS.brick : PAPERS.kraft} roughness={0.7} metalness={0} />
              </mesh>
            );
          })}
        </ThreeCanvas>
      </div>
      <Title text={heading} light />
      <Labels bars={data.bars} at={at} />
      {note ? <NoteToValue note={note} bars={data.bars} at={at} /> : null}
    </Cam>
  );
};

/** Re-aims the camera every frame (its position animates with the frame). */
const Aim: React.FC<{ position: [number, number, number]; at: [number, number, number] }> = ({ position, at }) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(...position);
  camera.lookAt(...at);
  return null;
};
