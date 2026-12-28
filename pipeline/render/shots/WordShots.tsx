// Shots made of words: a quote, and a line of the script set in type as it is spoken.
import React from "react";
import { Img, staticFile, useDelayRender } from "remotion";
import { MarginNote, seedOf } from "../hand";
import { Cam, Sheet, ease, settle, useShot } from "../stage";
import { Cut, Tape, held } from "../cut";
import { NIGHT, PAPERS } from "../palette";
import { C, fontsLoaded, mono, sans, serif } from "../theme";
import { marked, statementLines } from "../timing";
import type { ShotData } from "../types";
import { Behind, GRADE } from "./PictureShots";

/** For each word, the first word of its phrase: a quote arrives as it is spoken, a breath at a time. */
export function phraseStarts(words: string[]): number[] {
  let from = 0;
  return words.map((_, i) => {
    if (i > 0 && (/[.,;:!?…][”"']?$/.test(words[i - 1]!) || i - from >= 7)) from = i;
    return from;
  });
}

/** A real person's words, coming up as they are read out, beside their portrait when there is one. */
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
        <>
          <Cut x={118} y={196} w={560} h={640} seed={`${id}pk`} color={PAPERS.ochre} level={1} tilt={3.4} edges={{ l: "torn", b: "torn" }} />
          <Cut x={150} y={150} w={510} h={650} seed={`${id}p`} color="#FFFDF6" level={3} tilt={-1.8} crease={0}>
            <div style={{ position: "absolute", left: 20, top: 20, right: 20, bottom: 66, overflow: "hidden" }}>
              <Img src={staticFile(p.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${p.focus.x * 100}% ${p.focus.y * 100}%`, filter: GRADE }} />
            </div>
            <div style={{ position: "absolute", left: 22, right: 22, bottom: 12, fontFamily: mono, fontSize: 18, lineHeight: 1.2, color: C.graphite, overflow: "hidden", maxHeight: 44 }}>{p.credit}</div>
            <Tape x={176} y={-20} w={160} tilt={-4} seed={`${id}pt`} />
          </Cut>
        </>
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

/** A torn strip of red paper under the words that matter, laid down as the first of them is said. As wide as they are. */
const Strip: React.FC<{ seed: string; at: number; size: number }> = ({ seed, at, size }) => {
  const { f } = useShot();
  const ref = React.useRef<HTMLSpanElement>(null);
  const [w, setW] = React.useState(0);
  // The words change their width when their font arrives: no frame is taken before that.
  const { delayRender, continueRender } = useDelayRender();
  const [hold] = React.useState(() => delayRender("fonts for the strip"));
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    void fontsLoaded.then(() => setReady(true));
  }, []);
  React.useLayoutEffect(() => {
    if (ready) continueRender(hold);
  }, [ready, hold, continueRender]);
  React.useLayoutEffect(() => {
    const now = ref.current?.offsetWidth ?? 0;
    if (Math.abs(now - w) > 1) setW(now);
  });
  const p = settle(held(f), at, at + 10);
  const pad = size * 0.2;
  return (
    <span ref={ref} style={{ position: "absolute", inset: 0 }}>
      {w > 0 && held(f) >= at ? (
        <span style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 50%", transform: `translateX(${(1 - p) * -60}px) rotate(${((1 - p) * -4).toFixed(2)}deg)` }}>
          <Cut x={-pad} y={-size * 0.13} w={w + pad * 2} h={size * 1.24} seed={seed} color={PAPERS.brick} level={2} tilt={-0.7 + 1.4 * (seedOf(seed) % 2)} edges={{ l: "torn", r: "torn" }} crease={0.6} />
        </span>
      ) : null}
    </span>
  );
};

/** A line worth hearing twice: set large on paper, each word lighting up as it is said. */
export const StatementShot: React.FC<{ data: Extract<ShotData, { type: "statement" }> }> = ({ data }) => {
  const { f, id, cues } = useShot();
  const rows = statementLines(data.text);
  const longest = Math.max(...rows.map((r) => r.join(" ").length));
  const size = Math.min(rows.length > 3 ? 118 : 158, 1560 / (longest * 0.49));
  const h = size * 1.28;
  const top = 510 - (rows.length * h) / 2;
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
      <Behind of={data.backdrop} w={960}>
        {() => (
          <div style={{ position: "absolute", left: 100, right: 110, top: 0, bottom: 0, display: "flex", alignItems: "center" }}>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: big * 0.86, lineHeight: 1.12, letterSpacing: "-0.015em", color: C.ink }}>
              {said.map((w, g) => <span key={g} style={{ color: isEm(g) ? C.signal : undefined, opacity: ease(f, (cues[g] ?? 0) - 4, (cues[g] ?? 0) + 5) }}>{w} </span>)}
            </div>
          </div>
        )}
      </Behind>
    );
  }
  let k = 0;
  return (
    <Cam keys={[{ at: 0, x: 960, y: 540, z: 1 }, { at: Math.max(0, cues.at(-1)! - 30), x: 960, y: 540, z: 1.05, over: 50 }]} push={1.3}>
      {rows.map((row, r) => {
        const first = k;
        k += row.length;
        return (
          <div key={r} style={{ position: "absolute", left: 0, width: 1920, top: top + r * h, height: h, display: "flex", alignItems: "center", justifyContent: "center", gap: size * 0.25, fontFamily: serif, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: "-0.018em", whiteSpace: "nowrap" }}>
            {parts(row, first).map((part, pi) => (
              <span key={pi} style={{ position: "relative", display: "flex", gap: size * 0.25 }}>
                {isEm(part[0]!) ? <Strip seed={`${id}s${r}`} at={(cues[part[0]!] ?? 0) - 5} size={size} /> : null}
                {part.map((g) => {
                  // Each word comes up out of the dark as it is said.
                  const p = ease(f, (cues[g] ?? 0) - 5, (cues[g] ?? 0) + 7);
                  return <span key={g} style={{ position: "relative", color: isEm(g) ? NIGHT.type : C.ink, opacity: p, transform: `translateY(${(1 - p) * size * 0.16}px)` }}>{row[g - first]}</span>;
                })}
              </span>
            ))}
          </div>
        );
      })}
    </Cam>
  );
};
