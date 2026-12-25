// Shots made of words: a quote, and a line of the script set in type as it is spoken.
import React from "react";
import { Img, interpolate, staticFile } from "remotion";
import { Ink, MarginNote, inkOpts, rand, seedOf } from "../hand";
import { Cam, Sheet, ease, settle, useShot } from "../stage";
import { C, mono, sans, serif } from "../theme";
import { marked, statementLines } from "../timing";
import type { ShotData } from "../types";
import { Behind } from "./PictureShots";

/** For each word, the first word of its phrase: a quote arrives as it is spoken, a breath at a time. */
export function phraseStarts(words: string[]): number[] {
  let from = 0;
  return words.map((_, i) => {
    if (i > 0 && (/[.,;:!?…][”"']?$/.test(words[i - 1]!) || i - from >= 7)) from = i;
    return from;
  });
}

/** A real person's words on paper, inked as they are read out, with their portrait clipped beside them when there is one. */
export const QuoteShot: React.FC<{ data: Extract<ShotData, { type: "quote" }>; note: string | null }> = ({ data, note }) => {
  const { f, id, cues } = useShot();
  const words = data.text.split(/\s+/).filter(Boolean);
  const starts = phraseStarts(words);
  const p = data.portrait ?? null;
  const under = marked(words, data.emphasis);
  const w = p ? 1060 : 1480;
  const x = p ? 700 : 220;
  const L = data.text.length;
  const size = (L > 220 ? 50 : L > 140 ? 62 : L > 80 ? 80 : 116) * (p ? 0.84 : 1);
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, { at: 10, x: p ? 975 : 960, y: 540, z: 1.04, over: 120 }]}>
      {p ? (
        <Sheet x={170} y={170} w={490} h={650} stock="card" seed={`${id}p`} tilt={-3.2} fix="tape">
          <div style={{ position: "absolute", left: 24, top: 24, right: 24, bottom: 86, overflow: "hidden", background: C.desk }}>
            <Img src={staticFile(p.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${p.focus.x * 100}% ${p.focus.y * 100}%`, filter: "sepia(0.16) contrast(1.04) saturate(0.9)" }} />
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, bottom: 22, fontFamily: mono, fontSize: 19, lineHeight: 1.2, color: C.graphite, overflow: "hidden", maxHeight: 46 }}>{p.credit}</div>
        </Sheet>
      ) : null}
      <Sheet x={x} y={160} w={w} h={730} seed={id} under={1} fix={p ? null : "clip"}>
        <div style={{ position: "absolute", left: 70, top: 20, fontFamily: serif, fontSize: 260, lineHeight: 1, color: C.signal, opacity: 0.9 }}>“</div>
        {/* Until the first words, who is about to speak. */}
        <div style={{ position: "absolute", left: 96, right: 84, top: 190, bottom: 60, display: "flex", alignItems: "center", fontFamily: serif, fontWeight: 600, fontSize: Math.min(130, (w - 200) / Math.max(1, data.attribution.length * 0.5)), lineHeight: 1.05, color: C.ink, opacity: (cues[0] ?? 8) > 20 ? 1 - ease(f, (cues[0] ?? 8) - 12, (cues[0] ?? 8) - 5) : 0 }}>{data.attribution}</div>
        <div style={{ position: "absolute", left: 96, right: 84, top: 190, bottom: 60, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ fontFamily: serif, fontSize: size, lineHeight: 1.2, color: C.ink }}>
            {words.map((t, i) => {
              const at = cues[starts[i]!] ?? 8;
              return <span key={i} style={{ opacity: ease(f, at - 4, at + 5), ...penUnder(f, cues[words.length], under, i) }}>{t} </span>;
            })}
          </div>
          <div style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 20, fontFamily: sans, fontWeight: 500, fontSize: 36, color: C.graphite, opacity: ease(f, (cues[0] ?? 8) - 4, (cues[0] ?? 8) + 8) }}>
            <span style={{ width: 54, height: 4, background: C.signal }} />
            {data.attribution}
          </div>
        </div>
      </Sheet>
      {note ? <MarginNote text={note} seed={seedOf(id)} x={1500} y={962} tx={1240} ty={870} w={500} /> : null}
    </Cam>
  );
};

/** A pen stroke that runs under a word, one word after the next, wherever the line breaks fall. */
export function penUnder(f: number, at: number | undefined, range: [number, number] | null, i: number): React.CSSProperties {
  if (!range || at === undefined || i < range[0] || i >= range[1]) return {};
  const p = ease(f, at + (i - range[0]) * 7, at + (i - range[0]) * 7 + 9);
  return { backgroundImage: `linear-gradient(${C.signal}, ${C.signal})`, backgroundRepeat: "no-repeat", backgroundPosition: "0 92%", backgroundSize: `${p * 100}% 0.07em` };
}

/** A pen line as wide as the words it sits under. */
const Underline: React.FC<{ seed: number; at: number; top: number }> = ({ seed, at, top }) => {
  const { f } = useShot();
  return (
    <svg viewBox="0 0 1000 30" preserveAspectRatio="none" width="100%" height={30} style={{ position: "absolute", left: 0, top, overflow: "visible" }}>
      <Ink make={(g) => g.curve([[0, 14], [330, 4], [680, 8], [1000, 16]], inkOpts(seed, { stroke: C.signal, strokeWidth: 8, roughness: 1.2 }))} progress={interpolate(f, [at, at + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
    </svg>
  );
};

/** A line worth hearing twice: strips of paper laid down one after another, on the word. */
export const StatementShot: React.FC<{ data: Extract<ShotData, { type: "statement" }> }> = ({ data }) => {
  const { f, id, cues } = useShot();
  const rows = statementLines(data.text);
  const longest = Math.max(...rows.map((r) => r.join(" ").length));
  const size = Math.min(rows.length > 3 ? 96 : 128, 1400 / (longest * 0.49));
  const h = size * 1.42;
  const gap = 20;
  const top = 540 - (rows.length * (h + gap) - gap) / 2;
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}$%]/gu, "");
  const em = (data.emphasis ?? "").split(/\s+/).map(norm).filter(Boolean);
  const all = data.text.split(/\s+/).filter(Boolean).map(norm);
  const s0 = em.length ? all.findIndex((_, i) => em.every((e, k) => all[i + k] === e)) : -1;
  const isEm = (g: number) => s0 >= 0 && g >= s0 && g < s0 + em.length;
  /** A row's words in runs of emphasised and plain ones, as word numbers. */
  const parts = (row: string[], first: number) => {
    const out: number[][] = [];
    row.forEach((_, i) => {
      const last = out.at(-1);
      if (last && isEm(last[0]!) === isEm(first + i)) last.push(first + i);
      else out.push([first + i]);
    });
    return out;
  };
  if (data.backdrop) {
    const said = data.text.split(/\s+/).filter(Boolean);
    const big = data.text.length > 60 ? 92 : data.text.length > 34 ? 116 : 144;
    return (
      <Behind of={data.backdrop}>
        {(side) => (
          <div style={{ position: "absolute", [side]: 120, top: 0, bottom: 0, width: 1060, display: "flex", alignItems: "center" }}>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: big, lineHeight: 1.1, letterSpacing: "-0.015em", color: "#FFFDF7", textShadow: "0 3px 26px rgba(8,6,3,0.75)" }}>
              {said.map((w, g) => <span key={g} style={{ color: isEm(g) ? "#FFA366" : undefined, opacity: ease(f, (cues[g] ?? 0) - 4, (cues[g] ?? 0) + 5) }}>{w} </span>)}
            </div>
          </div>
        )}
      </Behind>
    );
  }
  let k = 0;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, { at: Math.max(0, cues.at(-1)! - 30), x: 960, y: 540, z: 1.06, over: 50 }]} push={1.3}>
      {rows.map((row, r) => {
        const first = k;
        const at = (cues[first] ?? 0) - 7;
        const w = row.join(" ").length * size * 0.49 + 110;
        const p = settle(f, at, at + 11);
        const dir = r % 2 ? 1 : -1;
        const x = 960 - w / 2 + (rand(`${id}o${r}`) - 0.5) * 70;
        const hasEm = row.some((_, i) => s0 >= 0 && first + i >= s0 && first + i < s0 + em.length);
        const out = (
          <div key={r} style={{ position: "absolute", zIndex: rows.length - r, left: x, top: top + r * (h + gap), transform: `translateX(${(1 - p) * dir * 900}px) rotate(${(rand(`${id}r${r}`) - 0.5) * 2.4 + (1 - p) * dir * 5}deg)`, opacity: f >= at ? 1 : 0 }}>
            <Sheet x={0} y={0} w={w} h={h} stock={hasEm ? "plain" : "card"} seed={`${id}s${r}`} tilt={0} land={false}>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: size * 0.24, fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.01em", whiteSpace: "nowrap", color: C.ink }}>
                {parts(row, first).map((part, pi) => (
                  <span key={pi} style={{ position: "relative", display: "flex", gap: size * 0.24 }}>
                    {part.map((g) => (
                      <span key={g} style={{ color: isEm(g) ? C.signal : C.ink, opacity: ease(f, (cues[g] ?? 0) - 4, (cues[g] ?? 0) + 3) }}>{row[g - first]}</span>
                    ))}
                    {isEm(part[0]!) ? <Underline seed={seedOf(`${id}u${r}`)} at={(cues[part.at(-1)!] ?? 20) + 5} top={size * 1.04} /> : null}
                  </span>
                ))}
              </div>
            </Sheet>
          </div>
        );
        k += row.length;
        return out;
      })}
    </Cam>
  );
};
