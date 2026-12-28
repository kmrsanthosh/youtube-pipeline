// A drawer of cut-paper objects, for saying with a thing what would otherwise be said with type.
// Each is a few flat shapes on a 400 x 400 grid; the white edge and the shadow come from drawing the
// same shapes again underneath, so dozens can be on screen without a filter.
import React from "react";
import { SHEET_TEX } from "../cut";
import type { Thing } from "../types";

const P = { ink: "#2A2621", paper: "#FBF6EA", shade: "#E4D8C0", kraft: "#CDA873", brown: "#9A6E3C", orange: "#B8381F", peach: "#E2A98C", slate: "#3D7480", deep: "#1B5866", steel: "#A9B3B8", green: "#8E9C7C", gold: "#DFA32F", red: "#8F2A17" };
type Shape = { d: string; f?: string; s?: string; w?: number };

const r = (x: number, y: number, w: number, h: number, f: string, c = 0): Shape => ({ d: c ? `M${x + c} ${y}h${w - 2 * c}a${c} ${c} 0 0 1 ${c} ${c}v${h - 2 * c}a${c} ${c} 0 0 1 ${-c} ${c}h${-(w - 2 * c)}a${c} ${c} 0 0 1 ${-c} ${-c}v${-(h - 2 * c)}a${c} ${c} 0 0 1 ${c} ${-c}z` : `M${x} ${y}h${w}v${h}h${-w}z`, f });
const o = (x: number, y: number, a: number, f: string, b = a): Shape => ({ d: `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0z`, f });
const p = (d: string, f: string): Shape => ({ d, f });
const l = (d: string, s: string = P.ink, w = 8): Shape => ({ d, s, w });
const lines = (x: number, y: number, w: number, n: number, gap: number, s: string = P.steel): Shape[] => Array.from({ length: n }, (_, i) => l(`M${x} ${y + i * gap}h${i === n - 1 ? w * 0.6 : w}`, s, 9));
const windows = (x: number, y: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number, f: string): Shape[] => Array.from({ length: cols * rows }, (_, i) => r(x + (i % cols) * dx, y + Math.floor(i / cols) * dy, w, h, f));
const wheel = (x: number, y: number, a = 30): Shape[] => [o(x, y, a, P.ink), o(x, y, a * 0.45, P.steel)];

/** Capitals cut as strokes, 24 wide and 36 tall before scaling. */
const GLYPH: Record<string, number[][][]> = {
  M: [[[0, 36], [0, 0], [12, 20], [24, 0], [24, 36]]],
  E: [[[22, 0], [0, 0], [0, 36], [22, 36]], [[0, 18], [17, 18]]],
  B: [[[0, 0], [0, 36], [16, 36], [22, 31], [22, 23], [16, 18], [0, 18]], [[0, 0], [14, 0], [20, 5], [20, 13], [14, 18]]],
  R: [[[0, 36], [0, 0], [15, 0], [22, 5], [22, 14], [15, 19], [0, 19]], [[11, 19], [23, 36]]],
};
const letters = (text: string, x: number, y: number, k: number, s: string): Shape[] =>
  [...text].flatMap((c, i) => (GLYPH[c] ?? []).map((line) => l(line.map(([a, b], j) => `${j ? "L" : "M"}${(x + (i * 33 + a!) * k).toFixed(1)} ${(y + b! * k).toFixed(1)}`).join(""), s, 7)));

export const THINGS: Record<Thing, Shape[]> = {
  card: [r(30, 95, 340, 214, P.orange, 22), r(30, 138, 340, 40, P.ink), r(58, 208, 62, 46, P.gold, 8), l("M150 224h120M150 254h84", P.peach, 11), o(318, 262, 24, P.peach), o(290, 262, 24, P.paper)],
  // A club's own card: its building, its word, a barcode for the door. Nothing on it says bank.
  member_card: [
    r(30, 90, 340, 224, P.orange, 22), p("M58 172V138l34-20 34 20v34z", P.paper), r(74, 146, 36, 26, P.orange), l("M74 155h36", P.paper, 4),
    ...letters("MEMBER", 150, 130, 0.98, P.paper), l("M58 200h176", P.peach, 9), r(30, 226, 340, 62, P.paper),
    ...[0, 9, 15, 27, 33, 45, 57, 62, 74, 83, 89, 101, 110, 122, 128, 137, 149, 158, 164, 176, 185, 197, 203, 212].map((x, i) => r(80 + x * 1.1, 236, [5, 3, 7, 3, 6, 4][i % 6]!, 42, P.ink)),
  ],
  cart: [l("M28 84h52l54 176h178", P.ink, 16), p("M88 112h282l-36 126h-206z", P.slate), l("M112 154h244M120 196h226M176 112l14 126M242 112v126M306 112l-14 126", P.paper, 7), ...wheel(160, 312, 27), ...wheel(292, 312, 27), l("M134 260l-12 32h200", P.ink, 14)],
  receipt: [p("M108 34h184v322l-23-18-23 18-23-18-23 18-23-18-23 18-23-18-23 18z", P.paper), l("M138 82h124", P.ink, 14), ...lines(138, 126, 80, 4, 36), l("M240 126h24M240 162h24M240 198h24", P.steel, 9), l("M138 286h124", P.orange, 15)],
  price_tag: [p("M44 200l104-104h208v208h-208z", P.kraft), o(136, 200, 19, P.paper), l("M126 192C70 120 40 110 26 60", P.ink, 6), l("M196 164h124M196 204h124M196 244h78", P.brown, 13)],
  store: [r(56, 158, 288, 180, P.paper), p("M40 158l28-88h264l28 88z", P.orange), p("M94 158l12-88h46l-6 88zM202 158v-88h46l10 88z", P.paper), r(84, 200, 118, 86, P.slate), r(236, 200, 74, 138, P.deep), o(296, 274, 6, P.gold), r(40, 338, 320, 18, P.brown)],
  warehouse: [p("M22 164l178-90 178 90v180h-356z", P.steel), p("M22 164l178-90 178 90v26l-178-86-178 86z", P.deep), r(92, 214, 216, 130, P.ink), l("M92 240h216M92 268h216M92 296h216", P.deep, 6), r(116, 284, 62, 60, P.kraft), r(184, 298, 46, 46, P.brown), r(238, 270, 56, 74, P.kraft)],
  box: [p("M52 146l148-62 148 62v160l-148 62-148-62z", P.kraft), p("M200 208l148-62v160l-148 62z", P.brown), p("M52 146l148-62 148 62-148 62z", "#E2C08F"), p("M112 121l148 62v44l-26-12v-22l-148-62z", P.paper)],
  truck: [r(22, 112, 224, 168, P.paper, 6), r(22, 176, 224, 34, P.orange), p("M256 158h66l52 62v60h-118z", P.deep), p("M276 176h38l34 42h-72z", P.peach), r(22, 280, 352, 14, P.ink), ...wheel(92, 300, 34), ...wheel(310, 300, 34)],
  ship: [p("M24 244h352l-46 90h-262z", P.deep), r(70, 188, 56, 56, P.orange), r(132, 188, 56, 56, P.slate), r(194, 188, 56, 56, P.gold), r(100, 128, 56, 56, P.steel), r(162, 128, 56, 56, P.orange), r(270, 122, 62, 122, P.paper), r(284, 140, 34, 20, P.slate), l("M20 352q30-22 60 0t60 0 60 0 60 0 60 0 60 0", P.slate, 11)],
  plane: [p("M30 214q8-26 60-28l196-6q70 2 88 30-10 28-88 30h-196q-52-2-60-26z", P.paper), p("M160 214h86l-52 124h-42z", P.slate), p("M170 184h72l-46-94h-38z", P.steel), p("M40 196l-14-84h40l44 78z", P.orange), l("M130 206h146", P.deep, 10), p("M316 190q28 2 40 18h-46z", P.deep)],
  car: [p("M24 232q4-42 60-48l46-62q8-10 24-10h104q16 0 26 12l44 62q48 6 50 46v46h-354z", P.orange), p("M146 184l32-46h32v46zM224 138h34l34 46h-68z", P.peach), r(24, 262, 354, 16, P.red), ...wheel(106, 282, 36), ...wheel(298, 282, 36)],
  factory: [p("M36 344v-150l92 48v-48l92 48v-48l92 48v102z", P.slate), r(306, 92, 52, 252, P.deep), r(306, 112, 52, 20, P.orange), p("M330 84q-28-38 6-56 34 14 56-6-2 40-32 40 0 22-30 22z", P.shade), ...windows(66, 276, 4, 1, 62, 0, 34, 34, P.peach)],
  office: [r(96, 36, 208, 316, P.deep), ...windows(122, 64, 4, 6, 42, 40, 26, 24, P.peach), r(176, 304, 48, 48, P.paper), r(64, 350, 272, 14, P.ink)],
  bank: [p("M34 138l166-92 166 92z", P.paper), o(200, 106, 17, P.gold), r(48, 138, 304, 22, P.steel), ...[70, 140, 210, 280].map((x) => r(x, 166, 48, 142, P.paper)), ...[86, 156, 226, 296].map((x) => l(`M${x} 172v130`, P.shade, 8)), r(48, 312, 304, 20, P.steel), r(28, 334, 344, 22, P.slate)],
  house: [r(76, 178, 248, 170, P.paper), p("M40 190l160-136 160 136z", P.orange), r(172, 246, 60, 102, P.brown), r(100, 212, 48, 48, P.slate), r(254, 212, 48, 48, P.slate), o(220, 300, 5, P.gold)],
  coins: [...[320, 288, 256, 224].flatMap((y) => [o(140, y + 14, 92, P.brown, 27), o(140, y, 92, P.gold, 27)]), ...[320, 288].flatMap((y) => [o(280, y + 14, 84, P.brown, 25), o(280, y, 84, P.gold, 25)]), o(256, 146, 74, P.gold), o(256, 146, 54, P.peach), l("M256 110v72M274 126q-36-16-36 6t36 20-36 24", P.brown, 9)],
  banknote: [p("M36 132l322-20 10 178-322 20z", P.green), p("M58 150l280-17 8 138-280 17z", "#C9D5B8"), o(202, 211, 48, P.green), l("M202 180v62M218 194q-32-12-32 5t32 18-32 20", P.paper, 8), o(98, 218, 13, P.green), o(306, 204, 13, P.green)],
  phone: [r(114, 28, 172, 344, P.ink, 28), r(128, 62, 144, 262, P.paper, 4), r(146, 84, 108, 74, P.orange, 6), ...lines(146, 188, 106, 4, 30), o(200, 348, 11, P.steel)],
  laptop: [r(74, 84, 252, 176, P.ink, 12), r(90, 100, 220, 144, P.paper), l("M112 214l46-46 38 26 70-66", P.orange, 12), p("M32 264h336l-22 50h-292z", P.steel), r(164, 270, 72, 13, P.slate, 4)],
  server: [...[52, 144, 236].flatMap((y) => [r(76, y, 248, 82, P.deep, 8), l(`M102 ${y + 30}h110M102 ${y + 52}h110`, P.steel, 8), o(256, y + 41, 10, P.orange), o(288, y + 41, 10, P.green)]), r(96, 318, 208, 24, P.ink)],
  calendar: [r(58, 70, 284, 278, P.paper, 12), p("M58 142v-60q0-12 12-12h260q12 0 12 12v60z", P.orange), l("M122 48v48M278 48v48", P.ink, 16), ...windows(86, 168, 5, 4, 48, 42, 32, 28, P.shade), r(230, 252, 32, 28, P.orange)],
  clock: [o(200, 200, 162, P.ink), o(200, 200, 140, P.paper), l("M200 78v24M200 298v24M78 200h24M298 200h24", P.steel, 12), l("M200 200v-86", P.ink, 16), l("M200 200l64 40", P.orange, 13), o(200, 200, 13, P.ink)],
  door: [r(82, 34, 236, 326, P.brown), r(102, 54, 196, 306, P.ink), p("M102 54l132 34v250l-132 22z", P.orange), p("M124 88l84 20v84l-84-2zM124 218l84-2v96l-84 14z", P.red), o(216, 214, 9, P.gold), p("M234 340l64 20h-196z", P.peach)],
  key: [o(116, 200, 82, P.gold), o(98, 200, 32, P.ink), r(188, 182, 184, 36, P.gold), r(292, 214, 28, 52, P.gold), r(338, 214, 28, 40, P.gold), l("M210 196h150", P.brown, 6)],
  padlock: [l("M128 190v-50a72 72 0 0 1 144 0v50", P.steel, 34), r(82, 178, 236, 178, P.gold, 18), o(200, 250, 23, P.ink), p("M190 256h20l10 54h-40z", P.ink)],
  document: [p("M86 30h166l62 62v278h-228z", P.paper), p("M252 30l62 62h-62z", P.shade), l("M118 118h108", P.ink, 14), ...lines(118, 166, 162, 5, 32), l("M118 334h70", P.orange, 12)],
  gavel: [p("M92 128l84-84 108 108-84 84z", P.brown), p("M76 144l24-24 108 108-24 24zM168 52l24-24 108 108-24 24z", P.kraft), p("M224 190l22-22 128 128-24 24z", P.kraft), r(40, 324, 210, 34, P.brown, 8)],
  person: [o(200, 112, 66, P.peach), p("M134 104q4-70 72-66 62 4 60 66-34-8-52-32-22 30-80 32z", P.ink), p("M74 362q0-160 126-160t126 160z", P.slate), p("M172 204l28 56 28-56-28-10z", P.paper)],
  chair: [p("M116 40h28l12 160h-28z", P.brown), p("M256 40h28l-12 160h-28z", P.brown), r(124, 60, 152, 88, P.orange, 10), r(100, 192, 200, 44, P.red, 10), l("M118 236l-14 124M282 236l14 124M146 236v88M254 236v88", P.brown, 17)],
  barrel: [p("M104 48h192q34 152 0 304h-192q-34-152 0-304z", P.deep), l("M90 118h220M84 200h232M90 282h220", P.ink, 14), o(200, 48, 96, P.slate, 18), p("M200 144q44 60 0 84-44-24 0-84z", P.orange)],
  pill: [p("M62 256a56 56 0 0 1 0-80l72-72a57 57 0 0 1 80 0l46 46-152 152z", P.orange), p("M108 302l152-152 46 46a57 57 0 0 1 0 80l-72 72a57 57 0 0 1-80 0z", P.paper), l("M92 190l58-58", P.peach, 15)],
  burger: [p("M60 180q8-104 140-104t140 104z", P.kraft), l("M140 122h10M196 104h10M250 126h10M170 146h10M226 144h10", P.paper, 11), p("M46 184h308l-28 34-34-18-36 20-40-20-42 20-44-18-36 16z", P.green), r(60, 222, 280, 44, P.brown, 20), p("M60 218h280l-60 30z", P.gold), p("M62 276h276q0 58-52 58h-172q-52 0-52-58z", P.kraft)],
  shirt: [p("M136 62l-98 60 38 74 40-20v174h168v-174l40 20 38-74-98-60q-64 50-128 0z", P.slate), l("M140 66q60 54 120 0", P.paper, 13), r(224, 158, 38, 42, P.deep)],
  film: [o(200, 200, 160, P.ink), ...[0, 1, 2, 3, 4].map((i) => o(200 + 88 * Math.sin((i * 2 * Math.PI) / 5), 200 - 88 * Math.cos((i * 2 * Math.PI) / 5), 39, P.paper)), o(200, 200, 19, P.orange), p("M200 360q90 0 176-26v30q-86 24-176 24z", P.ink)],
  disc: [o(200, 200, 162, P.steel), p("M200 200L92 80a162 162 0 0 1 108-42zM200 200l108 120a162 162 0 0 1-108 42z", P.peach), o(200, 200, 54, P.paper), o(200, 200, 21, P.ink)],
  lightbulb: [p("M200 40a112 112 0 0 1 70 200q-16 16-18 42h-104q-2-26-18-42a112 112 0 0 1 70-200z", P.gold), l("M166 178l22 26 12-24 12 24 22-26M188 204v74M212 204v74", P.paper, 9), r(148, 286, 104, 26, P.steel, 6), r(156, 314, 88, 24, P.slate, 6), r(176, 340, 48, 20, P.ink, 6)],
  scales: [r(190, 62, 20, 272, P.brown), r(122, 330, 156, 24, P.brown, 8), l("M66 104h268", P.brown, 17), o(200, 72, 21, P.gold), l("M76 108l-46 112M76 108l46 112M324 108l-46 112M324 108l46 112", P.ink, 6), p("M18 220h116q-8 52-58 52t-58-52z", P.gold), p("M266 220h116q-8 52-58 52t-58-52z", P.gold)],
  bag: [p("M84 126h232l22 234h-276z", P.kraft), l("M146 126v-22a54 54 0 0 1 108 0v22", P.brown, 14), p("M84 126h232l3 30h-238z", P.brown), o(200, 252, 45, P.orange)],
};

const Shapes: React.FC<{ shapes: Shape[]; edge?: number; color?: string }> = ({ shapes, edge, color }) => (
  <>
    {shapes.map((s, i) =>
      edge !== undefined ? (
        <path key={i} d={s.d} fill={s.f ? color : "none"} stroke={color} strokeWidth={(s.w ?? 0) + edge} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path key={i} d={s.d} fill={s.f ?? "none"} stroke={s.s ?? "none"} strokeWidth={s.w ?? 0} strokeLinecap="round" strokeLinejoin="round" />
      ),
    )}
  </>
);

/** One object, cut out with a white edge and lying on the desk. */
export const ThingArt: React.FC<{ thing: Thing; size: number; lift?: number }> = ({ thing, size, lift = 0 }) => {
  const shapes = THINGS[thing];
  const id = `craft${React.useId().replace(/\W/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="-20 -20 440 440" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <g transform={`translate(${5 + lift * 16}, ${9 + lift * 30})`} opacity={0.12}><Shapes shapes={shapes} edge={34} color="#3A2A14" /></g>
      <g transform={`translate(${3 + lift * 12}, ${6 + lift * 22})`} opacity={0.26}><Shapes shapes={shapes} edge={22} color="#3A2A14" /></g>
      <Shapes shapes={shapes} edge={19} color="#FFFDF7" />
      <Shapes shapes={shapes} />
      {/* The same craft stock as every other piece of paper. */}
      <defs><pattern id={id} width={300} height={300} patternUnits="userSpaceOnUse"><image href={SHEET_TEX.craft.slice(4, -1)} width={300} height={300} /></pattern></defs>
      <g style={{ mixBlendMode: "soft-light" }}><Shapes shapes={shapes} edge={0} color={`url(#${id})`} /></g>
    </svg>
  );
};
