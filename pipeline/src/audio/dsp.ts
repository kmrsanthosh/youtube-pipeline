// The audio toolbox: WAV files, filters, dynamics, reverb and loudness (ITU-R BS.1770), written out
// here because Remotion's bundled ffmpeg has no EQ, compressor, limiter or reverb. Everything works on
// Float32Array channels at 48 kHz.
import fs from "node:fs";

export const SR = 48000;
export type Stereo = [Float32Array, Float32Array];

export const db = (x: number) => Math.pow(10, x / 20);
export const toDb = (x: number) => 20 * Math.log10(Math.max(1e-9, x));

/** A small seeded random generator (mulberry32), so the same video always gets the same sound. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const stereo = (samples: number): Stereo => [new Float32Array(samples), new Float32Array(samples)];

// ---------- WAV ----------

/** Reads a PCM WAV (16, 24 or 32-bit integer, or 32-bit float) into channels. */
export function readWav(file: string): { rate: number; channels: Float32Array[] } {
  const b = fs.readFileSync(file);
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") throw new Error(`${file} is not a WAV file`);
  let p = 12;
  let fmt = { tag: 1, channels: 1, rate: SR, bits: 16 };
  while (p + 8 <= b.length) {
    const id = b.toString("latin1", p, p + 4);
    const size = b.readUInt32LE(p + 4);
    const at = p + 8;
    if (id === "fmt ") {
      let tag = b.readUInt16LE(at);
      if (tag === 0xfffe && size >= 26) tag = b.readUInt16LE(at + 24); // WAVE_FORMAT_EXTENSIBLE
      fmt = { tag, channels: b.readUInt16LE(at + 2), rate: b.readUInt32LE(at + 4), bits: b.readUInt16LE(at + 14) };
    } else if (id === "data") {
      const end = Math.min(b.length, at + size);
      const bytes = fmt.bits / 8;
      const n = Math.floor((end - at) / (bytes * fmt.channels));
      const channels = Array.from({ length: fmt.channels }, () => new Float32Array(n));
      let q = at;
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < fmt.channels; c++) {
          channels[c]![i] = fmt.bits === 16 ? b.readInt16LE(q) / 32768 : fmt.bits === 24 ? b.readIntLE(q, 3) / 8388608 : fmt.tag === 3 ? b.readFloatLE(q) : b.readInt32LE(q) / 2147483648;
          q += bytes;
        }
      }
      return { rate: fmt.rate, channels };
    }
    p = at + size + (size % 2);
  }
  throw new Error(`${file} has no audio data`);
}

/** Writes 16-bit PCM with triangular dither, so quiet fades stay smooth. */
export function writeWav(file: string, channels: Float32Array[], rate = SR): void {
  const n = channels[0]!.length;
  const ch = channels.length;
  const data = Buffer.allocUnsafe(n * ch * 2);
  const r = rng(12345);
  let q = 0;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = channels[c]![i]! * 32767 + (r() - r());
      data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), q);
      q += 2;
    }
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(ch, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * ch * 2, 28);
  h.writeUInt16LE(ch * 2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

// ---------- Filters (RBJ audio EQ cookbook) ----------

export interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }

export function design(type: "lowpass" | "highpass" | "bandpass" | "peak" | "lowshelf" | "highshelf", freq: number, q = 0.707, gainDb = 0, rate = SR): Biquad {
  const w = (2 * Math.PI * Math.min(freq, rate * 0.49)) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const A = Math.pow(10, gainDb / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (type) {
    case "lowpass": b1 = 1 - cos; b0 = b2 = b1 / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "highpass": b1 = -(1 + cos); b0 = b2 = (1 + cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "bandpass": b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "peak": b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A; break;
    case "lowshelf": {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 - (A - 1) * cos + s); b1 = 2 * A * (A - 1 - (A + 1) * cos); b2 = A * (A + 1 - (A - 1) * cos - s);
      a0 = A + 1 + (A - 1) * cos + s; a1 = -2 * (A - 1 + (A + 1) * cos); a2 = A + 1 + (A - 1) * cos - s;
      break;
    }
    case "highshelf": {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 + (A - 1) * cos + s); b1 = -2 * A * (A - 1 + (A + 1) * cos); b2 = A * (A + 1 + (A - 1) * cos - s);
      a0 = A + 1 - (A - 1) * cos + s; a1 = 2 * (A - 1 - (A + 1) * cos); a2 = A + 1 - (A - 1) * cos - s;
      break;
    }
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/** Runs filters over a channel in place. */
export function filter(x: Float32Array, ...fs_: Biquad[]): Float32Array {
  for (const f of fs_) {
    let z1 = 0;
    let z2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i]!;
      const y = f.b0 * v + z1;
      z1 = f.b1 * v - f.a1 * y + z2;
      z2 = f.b2 * v - f.a2 * y;
      x[i] = y;
    }
  }
  return x;
}

// ---------- Loudness (BS.1770-4) ----------

// K-weighting at 48 kHz: the published coefficients.
const K1: Biquad = { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 };
const K2: Biquad = { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 };

/** Integrated loudness in LUFS: 400 ms blocks, 75% overlap, absolute and relative gates. */
export function lufs(channels: Float32Array[]): number {
  const n = channels[0]!.length;
  const hop = SR / 10;
  const hops = Math.floor(n / hop);
  const energy = new Float64Array(hops);
  for (const c of channels) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let h = 0; h < hops; h++) {
      let s = 0;
      for (let i = h * hop; i < (h + 1) * hop; i++) {
        const v = c[i]!;
        const y = K1.b0 * v + a1;
        a1 = K1.b1 * v - K1.a1 * y + a2;
        a2 = K1.b2 * v - K1.a2 * y;
        const w = y + b1;
        b1 = -2 * y - K2.a1 * w + b2;
        b2 = y - K2.a2 * w;
        s += w * w;
      }
      energy[h]! += s / hop;
    }
  }
  const blocks: number[] = [];
  for (let h = 0; h + 4 <= hops; h++) blocks.push((energy[h]! + energy[h + 1]! + energy[h + 2]! + energy[h + 3]!) / 4);
  const L = (e: number) => -0.691 + 10 * Math.log10(Math.max(e, 1e-12));
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const loud = blocks.filter((e) => L(e) > -70);
  if (!loud.length) return -70;
  const gate = L(mean(loud)) - 10;
  return L(mean(loud.filter((e) => L(e) > gate)));
}

/** True peak in dBTP, from 4x interpolation around the loudest samples. */
export function truePeak(channels: Float32Array[]): number {
  let peak = 0;
  for (const c of channels) {
    for (let i = 3; i < c.length - 3; i++) {
      const v = Math.abs(c[i]!);
      if (v > peak) peak = v;
      if (v > peak * 0.7) {
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          let s = 0;
          for (let j = -2; j <= 3; j++) {
            const x = Math.PI * (t - j);
            s += c[i + j]! * (Math.sin(x) / x) * (0.5 + 0.5 * Math.cos(x / 3.5));
          }
          if (Math.abs(s) > peak) peak = Math.abs(s);
        }
      }
    }
  }
  return toDb(peak);
}

// ---------- Dynamics ----------

/** A smooth feed-forward compressor (linked channels), in place. */
export function compress(channels: Float32Array[], o: { thresholdDb: number; ratio: number; attackMs: number; releaseMs: number; kneeDb?: number; makeupDb?: number }): void {
  const n = channels[0]!.length;
  const at = Math.exp(-1 / ((o.attackMs / 1000) * SR));
  const re = Math.exp(-1 / ((o.releaseMs / 1000) * SR));
  const knee = o.kneeDb ?? 6;
  const slope = 1 - 1 / o.ratio;
  const makeup = db(o.makeupDb ?? 0);
  let env = 0; // gain reduction in dB
  let gain = 1;
  for (let i = 0; i < n; i++) {
    let pk = 0;
    for (const c of channels) pk = Math.max(pk, Math.abs(c[i]!));
    const over = toDb(pk) - o.thresholdDb;
    const want = over <= -knee / 2 ? 0 : over >= knee / 2 ? over * slope : (slope * (over + knee / 2) ** 2) / (2 * knee);
    env = want > env ? at * env + (1 - at) * want : re * env + (1 - re) * want;
    if ((i & 7) === 0) gain = Math.pow(10, -env / 20) * makeup;
    for (const c of channels) c[i]! *= gain;
  }
}

/** Turns harsh "s" sounds down only while they happen. */
export function deEss(x: Float32Array, thresholdDb = -30, maxCutDb = 7): void {
  const band = filter(x.slice(), design("highpass", 5200), design("lowpass", 10500));
  const at = Math.exp(-1 / (0.001 * SR));
  const re = Math.exp(-1 / (0.05 * SR));
  let env = 0;
  for (let i = 0; i < x.length; i++) {
    const v = Math.abs(band[i]!);
    env = v > env ? at * env + (1 - at) * v : re * env + (1 - re) * v;
    const over = toDb(env) - thresholdDb;
    if (over > 0) x[i]! -= band[i]! * (1 - db(-Math.min(maxCutDb, over * 0.7)));
  }
}

/** A look-ahead peak limiter (linked channels), in place. */
export function limit(channels: Float32Array[], ceilingDb: number): void {
  const n = channels[0]!.length;
  const look = Math.round(0.004 * SR);
  const ceil = db(ceilingDb);
  const need = new Float32Array(n).fill(1);
  for (const c of channels) for (let i = 0; i < n; i++) {
    const v = Math.abs(c[i]!);
    if (v > ceil) need[i] = Math.min(need[i]!, ceil / v);
  }
  // The smallest gain needed over the next `look` samples (a monotonic queue), then smoothed.
  const q = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const hold = new Float32Array(n);
  for (let i = n - 1; i >= 0; i--) {
    while (tail > head && need[q[tail - 1]!]! >= need[i]!) tail--;
    q[tail++] = i;
    while (q[head]! > i + look) head++;
    hold[i] = need[q[head]!]!;
  }
  const re = Math.exp(-1 / (0.09 * SR));
  let g = 1;
  let sum = look;
  const ring = new Float32Array(look).fill(1);
  for (let i = 0; i < n; i++) {
    const want = hold[i]!;
    g = want < g ? want : re * g + (1 - re) * want;
    sum += g - ring[i % look]!;
    ring[i % look] = g;
    const s = Math.min(sum / look, need[i]! < 1 ? need[i]! : 1);
    for (const c of channels) c[i]! *= s;
  }
}

// ---------- Space ----------

/** An 8-line feedback delay network: a smooth, dark room or hall. Returns the wet signal only. */
export function reverb(input: Stereo, o: { seconds: number; damp?: number; preDelayMs?: number; size?: number }): Stereo {
  const n = input[0].length;
  const out = stereo(n);
  const lens = [1423, 1637, 1867, 2053, 2311, 2557, 2801, 3089].map((l) => Math.round(l * (o.size ?? 1)));
  const lines = lens.map((l) => new Float32Array(l));
  const gains = lens.map((l) => Math.pow(10, (-3 * l) / (o.seconds * SR)));
  const lp = new Float32Array(8);
  const idx = new Int32Array(8);
  const damp = o.damp ?? 0.45;
  const pre = Math.round(((o.preDelayMs ?? 18) / 1000) * SR);
  const v = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    const l = i >= pre ? input[0][i - pre]! : 0;
    const r = i >= pre ? input[1][i - pre]! : 0;
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const s = lines[k]![idx[k]!]!;
      lp[k] = s * (1 - damp) + lp[k]! * damp;
      v[k] = lp[k]! * gains[k]!;
      sum += v[k]!;
    }
    sum *= 0.25; // Householder feedback
    for (let k = 0; k < 8; k++) {
      lines[k]![idx[k]!] = v[k]! - sum + (k & 1 ? r : l) * 0.35;
      idx[k] = idx[k]! + 1 === lens[k] ? 0 : idx[k]! + 1;
    }
    out[0][i] = v[0]! - v[2]! + v[4]! - v[6]!;
    out[1][i] = v[1]! - v[3]! + v[5]! - v[7]!;
  }
  return out;
}

/** Adds `src` into `dst` at a sample position with a gain and a pan (-1 left … 1 right). */
export function mixInto(dst: Stereo, src: Float32Array | Stereo, at: number, gain = 1, pan = 0): void {
  const L = Array.isArray(src) ? src[0] : src;
  const R = Array.isArray(src) ? src[1] : src;
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const from = Math.max(0, -at);
  const to = Math.min(L.length, dst[0].length - at);
  for (let i = from; i < to; i++) {
    dst[0][at + i]! += L[i]! * gl;
    dst[1][at + i]! += R[i]! * gr;
  }
}
