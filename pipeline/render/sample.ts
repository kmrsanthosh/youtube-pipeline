// Sample props for previewing the compositions in Remotion Studio (npx remotion studio render/index.ts).
// Invented data about the fictional Northgate Wholesale; no audio.
import type { RenderProps } from "./types";

const fps = 30;
const sec = (s: number) => s * fps;

export const sampleProps: RenderProps = {
  fps,
  width: 1920,
  height: 1080,
  durationInFrames: sec(36),
  style: "paper_desk",
  narration: "",
  music: null,
  musicVolume: 0.12,
  musicDuck: [],
  chapters: [{ title: "Two thirds before you shop", startFrame: 0 }],
  captions: null,
  shots: [
    { id: "v1", startFrame: 0, durationInFrames: sec(6), heading: null, note: null, sourceTag: "Northgate Wholesale (SEC filing) · Form 10-K FY2025", data: { type: "number", display: "$3.3B", label: "Membership fees, fiscal 2025" } },
    { id: "v2", startFrame: sec(6), durationInFrames: sec(6), heading: "Fees against operating income", note: "the actual business", sourceTag: "Northgate Wholesale (SEC filing) · Form 10-K FY2025", data: { type: "chart", kind: "bar", unit: "USD billions", bars: [{ label: "FY2021", value: 2.1, display: "$2.1B", highlight: false }, { label: "FY2025", value: 3.3, display: "$3.3B", highlight: true }, { label: "Op. income FY2025", value: 4.9, display: "$4.9B", highlight: false }] } },
    { id: "v3", startFrame: sec(12), durationInFrames: sec(6), heading: null, note: "the line that matters", sourceTag: "Northgate Wholesale (SEC filing) · Form 10-K FY2025", data: { type: "document", title: "Northgate Wholesale Inc. Annual Report (Form 10-K), fiscal 2025", publisher: "Northgate Wholesale (SEC filing)", before: "…results of operations for the fiscal year. Net sales increased in every region.", quote: "Membership fee income was $3.3 billion in fiscal 2025", after: ", compared with $3.0 billion in fiscal 2024. Operating income was $4.9 billion…" } },
    { id: "v4", startFrame: sec(18), durationInFrames: sec(6), heading: null, note: "said the quiet part", sourceTag: "Northgate Wholesale (company statement) · Investor Day 2025", data: { type: "quote", text: "We are a membership business that happens to sell groceries.", attribution: "Dana Whitfield, chief executive" } },
    { id: "v5", startFrame: sec(24), durationInFrames: sec(6), heading: "Membership, year by year", note: "seven years. seven.", sourceTag: "Retail trade journal (invented)", data: { type: "timeline", items: [{ date: "2017", label: "Last fee rise" }, { date: "2021", label: "Fees reach $2.1B" }, { date: "Sep 2024", label: "Fee rises to $65" }, { date: "2025", label: "Fees reach $3.3B" }], current: 2 } },
    { id: "v6", startFrame: sec(30), durationInFrames: sec(6), heading: "Fees are two thirds of profit", note: null, sourceTag: "Northgate Wholesale (SEC filing) · Form 10-K FY2025", data: { type: "scene3d", unit: "USD billions", bars: [{ label: "Membership fees", value: 3.3, display: "$3.3B", highlight: true }, { label: "Operating income", value: 4.9, display: "$4.9B", highlight: false }], clip: null } },
  ],
};
