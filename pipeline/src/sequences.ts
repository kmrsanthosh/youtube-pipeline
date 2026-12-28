import type { Comparison, RenderShot } from "../render/types";
import { LANES } from "../render/palette";
import { cuesOf } from "../render/timing";
import type { Direction } from "./schemas";

type Word = { text: string; startMs: number };
const clean = (text: string) => text.trim().toLowerCase();
const idsOf = (d: Direction) => d.entities.map(clean);
const pair = (s: RenderShot) => s.data.type === "chart" && s.data.kind === "bar" ? s.data.bars :
  s.data.type === "scene" && s.data.kind === "stacks" && !s.data.rest ? s.data.items : [];
const numeric = (text: string) => text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)?.[0];
const cut = { kind: "cut", frames: 0, dir: [0, 0], why: "match" } as const;

/** Resolve identities AFTER repairs and real voice timing. Never reorder underlying facts, units or captions. */
export function directSequences(shots: RenderShot[], words: Word[], fps: number): RenderShot[] {
  const order = new Map<string, string[]>();
  const tones = new Map<string, RenderShot["tone"]>();
  const result: RenderShot[] = [];
  for (const original of shots) {
    const d = original.direction;
    if (!d) { result.push(original); continue; }
    const s = { ...original };
    const prev = result.at(-1);
    const connected = prev?.direction?.sequence === d.sequence;
    if (!tones.has(d.sequence)) tones.set(d.sequence, d.tone);
    s.tone = tones.get(d.sequence);
    if (connected && (d.intent === "prove" || d.intent === "transfer" || d.intent === "compare" ||
        (d.set && d.set === prev?.direction?.set && (s.data.type === "staged" || prev?.data.type === "staged")))) {
      s.enter = { ...cut, dir: [0, 0] };
    }
    if (["hold", "prove", "compare", "transfer"].includes(d.intent)) {
      delete s.hold;
      if (s.framing) s.framing = { from: s.framing.from, to: s.framing.from };
    }
    const data = s.data;
    if (d.intent === "transfer" && data.type === "flow" && data.nodes.length === 2 &&
        data.links.length === 1 && data.links[0]?.from === 0 && data.links[0].to === 1) {
      s.transfer = { at: cuesOf(s)[1] ?? Math.round(s.durationInFrames * 0.5) };
    }
    const items = pair(s);
    const ids = idsOf(d);
    if (d.intent === "compare" && ids.length === 2 && ids.every(Boolean) && new Set(ids).size === 2 &&
        items.length === 2 && items.every(x => x.value >= 0 && Number.isFinite(x.value))) {
      const sequence = order.get(d.sequence) ?? ids;
      order.set(d.sequence, sequence);
      if (sequence.every(id => ids.includes(id))) {
        const percent = items.every(x => x.display.includes("%") && x.value <= 1);
        const max = percent ? 1 : Math.max(...items.map(x => x.value)) || 1;
        const earlier = connected ? prev?.comparison : undefined;
        const cues = cuesOf(s);
        const spoken = words.filter(w => w.startMs * fps / 1000 >= s.startFrame - 0.5 && w.startMs * fps / 1000 < s.startFrame + s.durationInFrames);
        const lanes: Comparison["lanes"] = sequence.map((id, lane) => {
          const i = ids.indexOf(id), item = items[i]!;
          const token = numeric(item.display);
          // One word may refer to different magnitudes ($5M and $5B). Leave those to the normal cue planner.
          const exact = token && percent && numeric(items[1-i]!.display) !== token ?
            spoken.find(w => numeric(w.text) === token) : undefined;
          const cue = exact ? Math.round(exact.startMs * fps / 1000) - s.startFrame : cues[i] ?? 0;
          const first = earlier?.lanes[lane];
          return { id, label: item.label, color: LANES[lane]!, fraction: item.value / max,
            display: item.display, context: first?.display, cue: Math.max(0, Math.min(s.durationInFrames-1, cue)) };
        });
        s.comparison = { lanes, linked: !!earlier, continues: false };
        if (earlier) earlier.continues = true;
        s.cues = ids.map(id => lanes.find(l => l.id === id)!.cue);
        s.sourceNew = true;
      }
    }
    result.push(s);
  }
  return result;
}

/** Check the resolved edit, including footage changes that a single preview frame cannot catch. */
export function sequenceChecks(shots: RenderShot[], fps: number, samples: Uint8Array[] = [], hz = 2) {
  const blocks: string[] = [], warnings: string[] = [];
  const identities = new Map<string, string>();
  const mean = (a: Uint8Array) => a.reduce((sum, v) => sum + v, 0) / a.length;
  for (const [i, s] of shots.entries()) {
    const d = s.direction;
    if (!d) continue;
    const prev = shots[i-1];
    const same = prev?.direction?.sequence === d.sequence;
    if (d.intent === "compare" && pair(s).length && !s.comparison) blocks.push(s.id+" has an unresolved two-subject comparison");
    if (s.comparison) {
      const ids = idsOf(d);
      for (const [j, lane] of s.comparison.lanes.entries()) {
        const key = JSON.stringify([d.sequence,lane.id]);
        const signature = j+" "+lane.color;
        if (identities.has(key) && identities.get(key) !== signature) blocks.push(s.id+" swaps position or color for "+lane.id);
        identities.set(key, signature);
        const item = pair(s)[ids.indexOf(lane.id)];
        if (item?.display !== lane.display || item.label !== lane.label) blocks.push(s.id+" no longer matches its claim for "+lane.id);
        if (s.durationInFrames-lane.cue < fps*0.55) warnings.push(s.id+" leaves little reading time for "+lane.label);
      }
      if (s.comparison.linked && (!same || !prev?.comparison || s.enter?.kind !== "cut")) blocks.push(s.id+" breaks a continuous comparison");
    }
    if (same && prev) {
      const index = Math.round(s.startFrame * hz / fps);
      const a = samples[index-1], b = samples[index];
      if (a?.length && b?.length && Math.abs(mean(a)-mean(b)) > 75 && ![prev.data.type,s.data.type].includes("document"))
        warnings.push(s.id+" has a large exposure jump within "+d.sequence);
      if (i>=2 && shots[i-2]?.data.type === s.data.type && prev.data.type === s.data.type &&
          ["statement","flow","number","quote"].includes(s.data.type)) warnings.push(s.id+" repeats the same layout three times");
    }
  }
  return { blocks, warnings };
}
