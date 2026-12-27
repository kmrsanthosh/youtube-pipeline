// Sample props for previewing the compositions in Remotion Studio (npx remotion studio render/index.ts)
// and for scripts/render-stills.ts. Invented data about the fictional Northgate Wholesale; no audio.
import type { Enter, RenderProps, RenderShot, ShotData } from "./types";

const fps = 30;
const K = "Northgate Wholesale (SEC filing) · Form 10-K FY2025";
const SECONDS = 6;
type S = { data: ShotData; heading?: string; note?: string; source?: string | null; enter?: Enter; cues?: number[] };

const shots: S[] = [
  { data: { type: "statement", text: "It makes most of its money before you pick up a cart.", emphasis: "before you" }, source: null },
  { data: { type: "number", display: "$3.3B", label: "Membership fees, fiscal 2025" }, note: "just for the card", source: K, enter: { kind: "pan", dir: [1, 0], frames: 18 } },
  { data: { type: "chart", kind: "bar", unit: "USD billions", bars: [{ label: "FY2021", value: 2.1, display: "$2.1B", highlight: false }, { label: "FY2025", value: 3.3, display: "$3.3B", highlight: true }, { label: "Op. income FY2025", value: 4.9, display: "$4.9B", highlight: false }] }, heading: "Fees against operating income", note: "the actual business", source: K, enter: { kind: "slide", dir: [0, 1], frames: 16 } },
  { data: { type: "document", title: "Northgate Wholesale Inc. Annual Report (Form 10-K), fiscal 2025", publisher: "Northgate Wholesale (SEC filing)", before: "…results of operations for the fiscal year. Net sales increased in every region, driven by traffic and by higher volumes in food and sundries. Gross margin was broadly unchanged.", quote: "Membership fee income was $3.3 billion in fiscal 2025, or about two thirds of operating income", after: ", compared with $3.0 billion in fiscal 2024. Operating income was $4.9 billion, and the renewal rate in the United States stayed above ninety percent for the year…" }, note: "there it is", source: K, enter: { kind: "push", dir: [0, 0], frames: 14 } },
  { data: { type: "quote", text: "We are a membership business that happens to sell groceries.", attribution: "Dana Whitfield, chief executive" }, note: "said the quiet part", source: "Northgate Wholesale (company statement) · Investor Day 2025", enter: { kind: "pan", dir: [0, 1], frames: 18 } },
  { data: { type: "timeline", items: [{ date: "2017", label: "Last fee rise" }, { date: "2021", label: "Fees reach $2.1B" }, { date: "2024-09", label: "Fee rises to $65" }, { date: "2025", label: "Fees reach $3.3B" }], current: 2 }, heading: "Seven years without a rise", note: "seven years. seven.", source: "Retail trade journal (invented)", enter: { kind: "pan", dir: [1, 0], frames: 18 } },
  { data: { type: "insight", inputs: [{ label: "Membership fees", display: "$3.3B" }, { label: "Operating income", display: "$4.9B" }], working: "3.3 ÷ 4.9", result: "67%", label: "of operating income is the card, not the cart" }, heading: "The sum that explains the store", source: K, enter: { kind: "slide", dir: [1, 0], frames: 16 } },
  { data: { type: "share", value: 0.67, display: "67%", label: "of operating income comes from membership fees", rest: "Everything on the shelves earns the other 33%" }, heading: "Out of every $100 of profit", source: K, enter: { kind: "cut", dir: [0, 0], frames: 0 } },
  { data: { type: "flow", nodes: [{ label: "Member", display: null, highlight: false }, { label: "Annual fee", display: "$65", highlight: true }, { label: "Low prices", display: null, highlight: false }], links: [{ from: 0, to: 1, label: "pays" }, { from: 1, to: 2, label: "funds" }] }, heading: "How the machine works", source: K, enter: { kind: "pan", dir: [-1, 0], frames: 18 } },
  { data: { type: "map", us: true, route: true, places: [{ name: "Seattle", label: "First warehouse", lon: -122.33, lat: 47.61, region: null, highlight: true }, { name: "Dallas", label: null, lon: -96.8, lat: 32.78, region: null, highlight: false }, { name: "Atlanta", label: null, lon: -84.39, lat: 33.75, region: null, highlight: false }] }, heading: "Across the country", source: K, enter: { kind: "pan", dir: [0, -1], frames: 18 } },
  { data: { type: "chart", kind: "line", unit: "USD billions", series: [{ name: "Membership fees", points: [["2017", 1.9], ["2018", 2.0], ["2019", 2.05], ["2020", 2.08], ["2021", 2.1], ["2022", 2.5], ["2023", 2.8], ["2024", 3.0], ["2025", 3.3]].map(([x, y]) => ({ x: x as string, y: y as number, display: `$${y}B` })) }], highlightX: "2021", ticks: [0, 1, 2, 3].map((y) => ({ y, display: `$${y}B` })) }, heading: "Fee income, by year", note: "no fee rise here", source: K, enter: { kind: "slide", dir: [-1, 0], frames: 16 } },
  { data: { type: "chapter", index: 2, title: "Why the hot dog never went up" }, source: null, enter: { kind: "pan", dir: [1, 0], frames: 18 } },
  { data: { type: "scene3d", unit: "USD billions", bars: [{ label: "Membership fees", value: 3.3, display: "$3.3B", highlight: true }, { label: "Operating income", value: 4.9, display: "$4.9B", highlight: false }], clip: null }, heading: "Fees are two thirds of profit", note: "all margin", source: K, enter: { kind: "push", dir: [0, 0], frames: 14 } },
];

export const sampleProps: RenderProps = {
  fps,
  width: 1920,
  height: 1080,
  durationInFrames: shots.length * SECONDS * fps,
  style: "paper_desk",
  audio: "",
  chapters: [{ title: "Two thirds before you shop", startFrame: 0 }],
  captions: null,
  shots: shots.map((s, i): RenderShot => {
    const src = s.source ?? null;
    const sourceNew = src !== null && src !== shots[i - 1]?.source;
    return { id: `v${i + 1}`, startFrame: i * SECONDS * fps, durationInFrames: SECONDS * fps, heading: s.heading ?? null, note: s.note ?? null, sourceTag: src, sourceNew, enter: s.enter, cues: s.cues, tone: (["ember", "steel", "brass", "verdigris", "oxblood"] as const)[Math.floor(i / 3) % 5], data: s.data };
  }),
};
