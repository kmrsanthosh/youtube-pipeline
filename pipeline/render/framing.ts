// How a picture sits in the frame, and how it moves. Plain arithmetic, shared by the planner (which
// decides where a picture starts so the eye doesn't have to look for it) and the shots that draw it.
import type { Framing, View } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
interface Point {
  x: number;
  y: number;
}

/** The picture's size when it just covers the frame. */
export function cover(aspect: number, W = 1920, H = 1080): { w: number; h: number } {
  const w = Math.max(W, H * aspect);
  return { w, h: w / aspect };
}

/** Where the picture's top left corner goes to put its subject at `v`, without ever uncovering the frame. */
export function place(aspect: number, focus: Point, v: View, W = 1920, H = 1080): { left: number; top: number; z: number } {
  const c = cover(aspect, W, H);
  const z = Math.max(1, v.z);
  return { left: clamp(v.x * W - focus.x * c.w * z, W - c.w * z, 0), top: clamp(v.y * H - focus.y * c.h * z, H - c.h * z, 0), z };
}

/** Where on screen (0..1) the subject really ends up. */
export function seen(aspect: number, focus: Point, v: View, W = 1920, H = 1080): Point {
  const c = cover(aspect, W, H);
  const p = place(aspect, focus, v, W, H);
  return { x: (p.left + focus.x * c.w * p.z) / W, y: (p.top + focus.y * c.h * p.z) / H };
}

/** How far in the picture must be for its subject to reach a point on screen with the frame still covered. */
export function zoomFor(aspect: number, focus: Point, at: Point, W = 1920, H = 1080): number {
  const c = cover(aspect, W, H);
  const need = (a: number, f: number, full: number, side: number) => (Math.max(a / Math.max(0.02, f), (1 - a) / Math.max(0.02, 1 - f)) * full) / side;
  return Math.max(1, need(at.x, focus.x, W, c.w), need(at.y, focus.y, H, c.h));
}

/**
 * The picture `u` of the way through its shot (0..1). Both ends cover the frame, so everything between
 * them does too. A `rush` picks up the speed of a camera that was already falling and lets it run out.
 */
export function framed(aspect: number, focus: Point, fr: Framing, u: number, frames: number): { left: number; top: number; z: number; w: number; h: number } {
  const a = place(aspect, focus, fr.from);
  const b = place(aspect, focus, fr.to);
  const t = clamp(u, 0, 1);
  const k = fr.rush ? clamp((u * frames) / 26, 0, 1) : 1;
  const e = fr.rush ? t * 0.55 + 0.45 * (1 - (1 - k) ** 3) : t;
  const mix = (p: number, q: number) => p + (q - p) * e;
  return { left: mix(a.left, b.left), top: mix(a.top, b.top), z: mix(a.z, b.z), ...cover(aspect) };
}
