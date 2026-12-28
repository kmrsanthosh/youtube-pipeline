// Stage 9: render. Builds the composition props from the shot list, dossier and word timings,
// refuses to render if any asset lacks a ledger entry, then renders with Remotion.
import { displayDate } from "../../render/shots/dates";
import { renderFilm } from "../core/render-film";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lead, marked, CUT } from "../../render/timing";
import type { RenderProps, RenderShot, ShotData } from "../../render/types";
import { alignSeries, labelledClaims } from "../checks/chart-data";
import { evenCents, formatInsight, formatValue, locateQuote } from "../checks/format";
import { parseUnit, toBase } from "../checks/units";
import { locate } from "../data/gazetteer";
import { planJoins, planMoves, type CutWish } from "../cuts";
import { matchExposure } from "../core/grade";
import { directSequences } from "../sequences";
import { chapterCards, chapterTones, planCues } from "../direct";
import { findNumbers, signed } from "../checks/numbers";
import { timeShots } from "../checks/visual";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { log } from "../core/log";
import { progress } from "../core/progress";
import type { Stage, StageContext } from "../core/runner";
import { replaceFile, sha256 } from "../core/store";
import { DossierSchema, LedgerSchema, OutlineSchema, ScriptSchema, TimingsSchema, type Dossier, type LedgerEntry, type Outline, type Shot } from "../schemas";
import { shareOf, splitParts } from "./visualplan";
import { filmShots, madeScenes, pictureLedger, shotFixes, ShotsFile } from "../core/film";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");
const PUBLIC = "render-public";

/** A source's name, cut at a word: the full title is in the description. */
/** "Acme Inc. Annual Report (Form 10-K), fiscal 2025" is, on a source tag, "Acme 10-K, fiscal 2025". */
export const compactTitle = (t: string) =>
  t
    .replace(/\b(?:annual|quarterly|current)\s+report\s*(?:on\s+)?\(?(?:form\s+)?(10-K|10-Q|8-K|20-F)\)?/i, "$1")
    .replace(/\bform\s+(10-K|10-Q|8-K|20-F)\b/i, "$1")
    .replace(/,?\s+\b(?:Inc|Corp|Ltd|LLC|plc)\b\.?(?=[\s,]|$)/g, "")
    .replace(/\s+[|–—]\s+[^|–—]{2,40}$/, "")
    .replace(/\s+/g, " ")
    .trim();
/** Filings are often saved under a file name ("cost-20260830", "Annual-Report-Final.pdf"): say what it is instead. */
export function sourceName(title: string, publisher: string): string {
  if (/\s/.test(title.trim()) || !/[-_.\d]/.test(title)) return title;
  const day = /(20\d{2})(0[1-9]|1[0-2])([0-2]\d|3[01])(?!\d)/.exec(title);
  const when = day ? displayDate(`${day[1]}-${day[2]}`) : /20\d{2}/.exec(title)?.[0];
  const what = /\(([^)]*\b(?:filing|report)\b[^)]*)\)/i.exec(publisher)?.[1] ?? (/annual[-_. ]*report/i.test(title) ? `${publisher} annual report` : publisher);
  return what ? `${what}${when ? `, ${when}` : ""}` : title;
}

/** Who took the picture and under which licence, short enough to be read whole. The description carries the full credit with its title. */
export function screenCredit(e: Pick<LedgerEntry, "kind" | "author" | "license" | "attribution">): string {
  const via = /, via ([^,]+)$/.exec(e.attribution ?? "")?.[1];
  const by = (e.author ?? "").replace(/\s+/g, " ").trim();
  const name = by.length <= 38 ? by : `${by.slice(0, 38).replace(/\s+\S*$/, "")}…`;
  return [`${e.kind === "photo" ? "Photo" : "Film"}: ${name || via || "archive"}`, e.license, name ? via : null].filter(Boolean).join(" / ");
}

/** A tag is read in passing: the title if it fits, its first clause, or simply who published it. Never half a sentence. */
export function tagFor(title: string, publisher: string, max = 52): string {
  const t = compactTitle(title);
  if (t.length <= max) return t;
  const clause = t.split(/\s*(?:[,;:|]|\s[–—-]\s)\s*/)[0]!;
  if (clause.length >= 12 && clause.length <= max) return clause;
  return publisher && publisher.length <= max ? publisher : shortTitle(t, max);
}
export const shortTitle = (t: string, max = 52) => (t.length <= max ? t : `${t.slice(0, max).replace(/[\s,;:–-]+\S*$/, "")}…`);

function sourceTag(d: Dossier, claimIds: string[], seriesIds: string[]): string | null {
  const s = dossierSourceFor(d, claimIds);
  if (s) return reportedBy(tagFor(sourceName(s.title, s.publisher), s.publisher), s);
  const ds = d.dataSeries.find((x) => seriesIds.includes(x.id));
  return ds ? ds.source.split(",")[0]!.slice(0, 60) : null;
}

/** A news story about a company is not that company's own paper: whoever reported it is named first. */
export function reportedBy(tag: string, s: { publisher: string; kind: string }, max = 62): string {
  const who = s.publisher.replace(/\s*\([^)]*\)/g, "").trim();
  const word = who.split(/\s+/).find((w) => w.length > 3 && !/^the$/i.test(w)) ?? who;
  if (s.kind === "primary" || !who || tag.toLowerCase().includes(word.toLowerCase())) return tag;
  return `${who}: ${tag}`.length <= max ? `${who}: ${tag}` : who.length <= max ? who : tag;
}

/** Figures side by side often come from several filings: all are named if they fit, and never just the first. */
export function sourcesTag(d: Dossier, claimIds: string[], max = 62): string | null {
  const used = [...new Set(claimIds.map((id) => d.claims.find((c) => c.id === id)?.source))].map((id) => d.sources.find((s) => s.id === id)).filter((s) => s !== undefined);
  if (used.length <= 1) return sourceTag(d, claimIds, []);
  const all = [...new Set(used.map((s) => s.publisher.replace(/\s*\([^)]*\)/g, "").replace(/,?\s+(Inc|Corp|Corporation|Ltd|LLC|plc)\b\.?/g, "").trim()))].join(" / ");
  return all.length <= max ? all : `${used.length} sources, listed in the description`;
}

function dossierSourceFor(d: Dossier, claimIds: string[]) {
  const c = d.claims.find((x) => claimIds.includes(x.id));
  return c ? d.sources.find((s) => s.id === c.source) : undefined;
}

/** Turns a planned shot into fully resolved render data. Throws if the data can't be resolved. */
export function shotData(ctx: Pick<StageContext, "store">, shot: Shot, d: Dossier, ledgerFiles: Map<string, string>, insight?: Outline["computedInsight"], spoken?: { shot: string; paragraph: string }): ShotData {
  const claim = (id: string) => {
    const c = d.claims.find((x) => x.id === id);
    if (!c) throw new Error(`${shot.id}: unknown claim ${id}`);
    return c;
  };
  switch (shot.type) {
    case "chart":
    case "scene3d": {
      if (shot.series.length) {
        const series = shot.series.map((sid) => d.dataSeries.find((x) => x.id === sid)!).filter(Boolean);
        const first = series[0]!;
        const { scale } = parseUnit(first.unit);
        const fmt = (y: number) => formatValue(y / scale, first.unit); // y is in whole units
        const lined = alignSeries(series);
        if (shot.type === "chart" && (series.length > 1 || first.points.length > 8)) {
          return {
            type: "chart",
            kind: "line",
            unit: first.unit,
            xs: lined.xs,
            series: lined.series.map((s) => ({ name: s.name, points: s.points.map((p) => ({ ...p, display: fmt(p.y) })) })),
            highlightX: shot.highlight,
            ticks: axisTicks(lined.series.flatMap((s) => s.points.map((p) => p.y))).map((y) => ({ y, display: fmt(y) })),
          };
        }
        const bars = lined.series[0]!.points.slice(-8).map((p) => ({ label: p.x, value: p.y, display: fmt(p.y), highlight: p.x === shot.highlight }));
        return shot.type === "chart" ? { type: "chart", kind: "bar", unit: first.unit, bars } : { type: "scene3d", unit: first.unit, bars, clip: null };
      }
      const cs = labelledClaims(shot.claims.map(claim), shot.labels);
      const bars = cs.map(({ claim: c, label }) => ({
        label,
        value: toBase(c.value!, c.unit),
        display: formatValue(c.value!, c.unit),
        highlight: shot.highlight === c.id || shot.highlight === label,
      }));
      if (!bars.some((b) => b.highlight) && bars.length) bars[bars.length - 1]!.highlight = true;
      const unit = cs[0]?.claim.unit ?? "";
      return shot.type === "chart" ? { type: "chart", kind: "bar", unit, bars } : { type: "scene3d", unit, bars, clip: null };
    }
    case "document": {
      const c = claim(shot.claims[0]!);
      const src = d.sources.find((s) => s.id === c.source)!;
      const text = ctx.store.readText(src.file).replace(/^URL:[^\n]*\nTitle:[^\n]*\nRetrieved:[^\n]*\n\n/, "");
      const at = locateQuote(text, c.quote);
      if (!at) throw new Error(`${shot.id}: quote for ${c.id} not found in ${src.file}`);
      const clean = (s: string) => s.replace(/\s+/g, " ");
      // Enough context to show it's a real page, short enough to stay on the sheet.
      const before = clean(text.slice(Math.max(0, at.start - 420), at.start));
      const after = clean(text.slice(at.end, at.end + 900));
      return {
        type: "document",
        title: sourceName(src.title, src.publisher),
        publisher: src.publisher,
        before: (at.start > 420 ? "…" : "") + before.replace(/^\S*\s/, ""),
        quote: clean(text.slice(at.start, at.end)),
        after: after.replace(/\s\S*$/, "") + "…",
      };
    }
    case "quote": {
      const c = claim(shot.claims[0]!);
      const src = d.sources.find((s) => s.id === c.source)!;
      const said = spokenWords(c.text, c.quote, src.publisher, { speaker: c.speaker ?? null, document: ctx.store.readText(src.file) });
      return { type: "quote", ...said, emphasis: marked(said.text.split(/\s+/).filter(Boolean), shot.highlight) ? shot.highlight : null };
    }
    case "number": {
      const c = claim(shot.claims[0]!);
      return { type: "number", display: formatValue(c.value!, c.unit).replace(/ bps$/, " basis points"), label: shot.heading ?? c.text };
    }
    case "timeline": {
      const items = shot.timelineItems.map((i) => d.timeline[i]).filter((x) => x !== undefined).map((t) => ({ date: t.date, label: t.event }));
      const cur = Number(shot.highlight);
      return { type: "timeline", items, current: Number.isInteger(cur) ? Math.max(0, Math.min(items.length - 1, shot.timelineItems.indexOf(cur) >= 0 ? shot.timelineItems.indexOf(cur) : cur)) : items.length - 1 };
    }
    case "photo": {
      const assetId = shot.assets[0];
      const file = assetId ? ledgerFiles.get(assetId) : undefined;
      if (!file) throw new Error(`${shot.id}: photo has no licensed asset`);
      return { type: "photo", src: path.basename(file), credit: "", caption: shot.caption ?? null, aspect: shot.aspect, focus: shot.focus, treatment: shot.fillsFrame !== false && (shot.aspect ?? 1.78) >= 1.25 ? "full" : "print" };
    }
    case "footage": {
      const file = shot.assets[0] ? ledgerFiles.get(shot.assets[0]) : undefined;
      if (!file) throw new Error(`${shot.id}: footage has no licensed asset`);
      return { type: "footage", src: path.basename(file), credit: "", caption: shot.caption ?? null };
    }
    case "staged":
      return { type: "staged", src: `${shot.id}.mp4`, label: shot.staged?.people.length ? "Reconstruction" : "3D illustration", credit: "" };
    case "statement":
      return { type: "statement", text: asSaid(shot.text!.trim(), spoken?.paragraph ?? ""), emphasis: shot.emphasis ?? null };
    case "share": {
      const c = shot.claims[0] ? claim(shot.claims[0]) : null;
      if (!c && !insight) throw new Error(`${shot.id}: no computed insight to show`);
      const value = c ? c.value! : insight!.result;
      const unit = c ? c.unit : insight!.resultUnit;
      return { type: "share", value: shareOf(c ? value : value / 100, unit) ?? 0, display: roundShare(c ? formatValue(value, unit) : formatInsight(value, unit!), c !== null), label: shot.caption ?? c?.text ?? "", rest: null };
    }
    case "insight": {
      if (!insight) throw new Error(`${shot.id}: no computed insight to show`);
      const inputUnit = (inp: Outline["computedInsight"]["inputs"][number]) => (inp.claim ? claim(inp.claim).unit : (d.dataSeries.find((s) => s.id === inp.series?.split("@")[0])?.unit ?? null));
      const shown = insight.inputs.map((inp, i) => {
        const x = inp.series?.split("@")[1];
        const unit = inputUnit(inp);
        const name = inp.name.replace(/_/g, " ");
        return { name: inp.name, label: shot.labels.length === insight.inputs.length ? shot.labels[i]! : name.charAt(0).toUpperCase() + name.slice(1) + (x ? `, ${x}` : ""), display: precise(inp.value, unit) };
      });
      const pct = parseUnit(insight.resultUnit).kind === "percent";
      // One amount over another is something to look at, not only to read: the two are drawn to scale.
      const [a, b] = insight.inputs.map((inp) => toBase(inp.value, inputUnit(inp)));
      const over = new RegExp(`^\\(?\\s*${insight.inputs[0]?.name}\\s*/\\s*${insight.inputs[1]?.name}\\s*\\)?(\\s*\\*\\s*100)?$`).test(insight.expression.trim());
      const parts = pct && over && insight.inputs.length === 2 && a! > 0 && b! > a! ? ([a!, b!] as [number, number]) : null;
      return { type: "insight", inputs: shown.map(({ label, display }) => ({ label, display })), working: working(insight.expression, shown, pct), result: roundShare(formatInsight(insight.result, insight.resultUnit), false), label: shot.caption ?? "", parts };
    }
    case "flow":
      return {
        type: "flow",
        nodes: shot.nodes.map((n, i) => ({ label: n.label, display: n.claim ? formatValue(claim(n.claim).value!, claim(n.claim).unit) : null, highlight: shot.highlight === String(i) || (shot.highlight !== null && (shot.highlight === n.label || shot.highlight === n.claim)) })),
        links: shot.links,
      };
    case "map": {
      const places = shot.places.flatMap((p) => {
        const at = locate(p.name, p.region, p.country);
        return at ? [{ name: p.name, label: p.label, lon: at.lon, lat: at.lat, region: at.region, highlight: shot.highlight === p.name, us: at.us }] : [];
      });
      if (!places.length) throw new Error(`${shot.id}: none of its places are on the map`);
      return { type: "map", us: places.every((p) => p.us), places: places.map(({ us: _us, ...p }) => p), route: shot.route };
    }
    case "change": {
      const c = shot.change;
      if (!c) throw new Error(`${shot.id}: nothing changed`);
      const year = (s: string | null) => Number(/\d{4}/.exec(s ?? "")?.[0] ?? NaN);
      const [from, to] = [findNumbers(c.from)[0], findNumbers(c.to)[0]];
      return { type: "change", from: c.from, to: c.to, when: c.when, since: Number.isFinite(year(c.since)) ? year(c.since) : null, until: year(c.when), up: !from || !to || signed(to) >= signed(from) };
    }
    case "scene": {
      const sc = shot.scene;
      if (!sc) throw new Error(`${shot.id}: no scene to draw`);
      const cs = sc.parts.map((p) => claim(p.claim));
      const item = (label: string, value: number, display: string, highlight: boolean) => ({ label, value, display, highlight });
      if (sc.kind === "model") {
        // A piece may be named by a claim without a figure ("McDonald's owns the land"): then its label stands alone.
        const items = sc.parts.map((p, i) => ({ ...item(p.label, cs[i]!.value ?? 0, cs[i]!.kind === "number" && cs[i]!.value !== null ? formatValue(cs[i]!.value!, cs[i]!.unit) : "", false), piece: p.piece!, ...(p.piece === "people" && /\b(one|single|sole|alone|lone)\b/i.test(`${p.label} ${shot.heading ?? ""}`) ? { single: true } : {}) }));
        return { type: "scene", kind: "model", items, rest: null, subject: sc.subject! };
      }
      const rest = sc.rest?.trim() ?? "";
      if (sc.kind === "split") {
        const s = splitParts(sc.parts.map((p, i) => ({ reads: p.reads ?? "takes", share: cs[i]!.value })));
        if (!s) throw new Error(`${shot.id}: these shares can't be taken out of one dollar`);
        const money = coinOf(spoken?.shot ?? "", spoken?.paragraph ?? "");
        const each = tenths([...s.taken, s.rest]);
        const digits = each.every((x) => Number.isInteger(x)) ? 0 : 1;
        const shown = each.map((x) => `${x.toFixed(digits)}${money.unit}`);
        const of = sc.of?.trim();
        return { type: "scene", kind: "split", items: s.taken.map((x, i) => item(sc.parts[i]!.label, x, shown[i]!, false)), rest: item(rest, s.rest, shown.at(-1)!, true), whole: of ? `${money.whole} ${of}` : null };
      }
      const items = sc.parts.map((p, i) => {
        const c = cs[i]!;
        return item(p.label, sc.kind === "crowd" ? c.value! : toBase(c.value!, c.unit), formatValue(c.value!, c.unit), shot.highlight === c.id || shot.highlight === p.label);
      });
      if (!items.some((x) => x.highlight) && items.length) items.at(-1)!.highlight = true;
      if (sc.kind === "subtract") {
        const { scale } = parseUnit(cs[0]!.unit);
        const left = items[0]!.value - items[1]!.value;
        return { type: "scene", kind: "subtract", items, rest: item(rest, left, formatValue(left / scale, cs[0]!.unit), false) };
      }
      return { type: "scene", kind: sc.kind, items, rest: null };
    }
    case "table": {
      const t = shot.table;
      if (!t) throw new Error(`${shot.id}: no table to draw`);
      const columns = t.columns.map((_, k) => evenCents(t.rows.map((r) => formatValue(claim(r.claims[k]!).value!, claim(r.claims[k]!).unit))));
      const rows = t.rows.map((r, i) => ({
        name: r.name,
        cells: r.claims.map((id, k) => ({ display: columns[k]![i]!, value: toBase(claim(id).value!, claim(id).unit) })),
        highlight: shot.highlight === r.name || r.claims.includes(shot.highlight ?? ""),
      }));
      return { type: "table", kind: t.kind, columns: t.columns, rows };
    }
    case "pricetag": {
      const shown = evenCents(shot.tags.map((t) => formatValue(claim(t.claim).value!, claim(t.claim).unit)));
      return { type: "pricetag", tags: shot.tags.map((t, i) => ({ display: shown[i]!, label: t.label })), photo: null };
    }
    case "zoom": {
      const [a, s] = [shot.aerial, shot.site];
      if (!a || !s) throw new Error(`${shot.id}: no pictures from the air`);
      return { type: "zoom", layers: a.layers.map((l, i) => ({ src: `${shot.id}-air${i}.jpg`, width: l.width })), town: a.town, site: a.site, outline: a.outline, close: a.close, clip: null, places: [s.region ? `${s.region}, ${s.country}` : s.country, s.town, s.label], credit: a.credit };
    }
    case "doodle":
      if (!shot.doodle) throw new Error(`${shot.id}: no joke to draw`);
      return { type: "doodle", figures: shot.doodle.figures, caption: shot.doodle.caption };
    case "cutout":
      return { type: "cutout", items: shot.things.map((x) => ({ thing: x.thing, label: x.label, display: x.claim ? formatValue(claim(x.claim).value!, claim(x.claim).unit) : null, many: x.many, mark: x.mark })) };
  }
}

/**
 * What goes on a quote card: only words found in the saved source, never the researcher's retelling.
 * The speaker is named when the source names them; otherwise the publisher is credited.
 */
export function spokenWords(text: string, quote: string, publisher: string, from: { speaker: string | null; document: string } | null = null): { text: string; attribution: string } {
  const straight = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  const source = straight(quote);
  const told = /"([^"]+)"/.exec(straight(text))?.[1] ?? /(?:^|[\s:(])'((?:[^']|'(?=\p{L}))+)'(?=$|[\s.,;)])/u.exec(straight(text))?.[1];
  const bare = (s: string) => s.replace(/[.,;:!?]+$/, "");
  // "We moved," she said, "too slowly." is one sentence with a breath in it.
  const spoken: string[] = [];
  for (const m of source.matchAll(/"([^"]+)"/g)) {
    const last = spoken.at(-1);
    if (last && /[,—-]$/.test(last) && /^\p{Ll}/u.test(m[1]!)) spoken[spoken.length - 1] = `${last.replace(/[,—-]$/, "")} … ${m[1]!}`;
    else spoken.push(m[1]!);
  }
  // The researcher's wording only points at a place in the source; what is shown is the whole sentence
  // there, so "unprofitable" can't become "profitable", nor "we were not profitable".
  const hit = told ? new RegExp(`(?<![\\p{L}\\p{N}])${bare(told).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu") : null;
  const passages = spoken.length ? spoken : [source.replace(/^"|"$/g, "")];
  const passage = (hit && passages.find((p) => hit.test(p))) ?? [...passages].sort((a, b) => b.length - a.length)[0]!;
  const at = hit?.exec(passage);
  // Words the passage itself puts in quotation marks, from the opening mark on, are the speaker's own:
  // "He said, 'If you raise ...'" is shown without the "He said".
  const inner = at && told!.split(/\s+/).length >= 4 && passage[at.index - 1] === "'" && /^[.,!?]?\s*('|\.\.\.|…|$)/.test(passage.slice(at.index + at[0].length));
  const words = bare(inner ? at[0] : at ? sentencesAround(passage, at.index, at.index + at[0].length) : passage);
  const who = text.includes(":") ? straight(text).split(":")[0]!.replace(/^(the )?(CEO|chief executive|chairman|founder|president)\s+/i, "").trim() : "";
  const surname = who.split(/\s+/).at(-1)?.toLowerCase() ?? "";
  const named = who.split(/\s+/).length <= 6 && surname.length > 2 && source.toLowerCase().includes(surname);
  // A quotation that starts partway through a sentence says so.
  const start = /^["']?\p{Ll}/u.test(words) ? "…" : "";
  return { text: start + (/[.!?…]$/.test(words) ? words : `${words}.`), attribution: named ? who : ((from && speakerOf(straight(text), source, from)) ?? publisher) };
}

const NAME = "\\p{Lu}[\\p{L}.'-]+(?:\\s\\p{Lu}[\\p{L}.'-]+){1,2}";

/**
 * Who said it, when the source can vouch for the name: the speaker label above the words in a
 * transcript, a speaker the researcher recorded, or the person the claim names, found beside the quote.
 */
function speakerOf(text: string, passage: string, from: { speaker: string | null; document: string }): string | null {
  const doc = from.document.replace(/[‘’]/g, "'");
  const surname = (n: string) => n.split(/\s+/).at(-1)!.toLowerCase();
  const at = locateQuote(from.document, passage)?.start;
  // The nearest "Jane Doe:" at the start of a line above the words is who is talking. The claim has to agree.
  // Transcripts write it as "Jane Doe:" or as "Jane Doe -- Chief Executive Officer" on a line of its own. "Prepared Remarks:" is nobody.
  const labels = at === undefined ? [] : [...doc.slice(0, at).matchAll(new RegExp(`^(${NAME})(?::\\s|\\s+(?:--|[–—])\\s+\\S.{0,90}$)`, "gmu"))].map((m) => m[1]!).filter((n) => !/\b(Remarks|Questions?|Answers?|Session|Participants|Contents|Call|Source|Presentation)\b/.test(n));
  const label = labels.at(-1);
  const agreed = (n: string) => `${text} ${from.speaker ?? ""}`.toLowerCase().includes(surname(n));
  if (label && !agreed(label)) return null; // the transcript says someone else was speaking
  if (from.speaker?.trim()) {
    // The name has to be in the source; the job title may be worded another way there.
    const people = [from.speaker.split(",")[0]!, from.speaker.split(", as told by ")[1] ?? ""].join(" ");
    const names = people.match(/\p{Lu}[\p{L}'-]{2,}/gu) ?? [];
    if (names.length && names.every((n) => doc.includes(n))) return from.speaker.trim();
  }
  if (label) return label;
  const said = new RegExp(`(${NAME}) (?:said|says|called|calls|told|tells|confirmed|wrote|writes|recalled|added|argued|admitted|explained|joked|warned)\\b`, "u").exec(text)?.[1]?.replace(/^(?:\p{Lu}{2,}\s)+/u, "");
  return said && /\s/.test(said) && passage.toLowerCase().includes(surname(said)) ? said : null;
}

/** The whole sentences that contain a span. */
function sentencesAround(s: string, from: number, to: number): string {
  const ends = [...s.matchAll(/(?<!\b(?:[A-Z]|Mr|Ms|Mrs|Dr|Inc|Corp|Co|Ltd|No|St|vs))[.!?]\s+(?=[\p{Lu}\p{N}"'$])/gu)].map((m) => m.index + m[0].length);
  return s.slice(ends.filter((e) => e <= from).at(-1) ?? 0, ends.find((e) => e >= to) ?? s.length).trim();
}

/** A question is shown as a question, whatever mark the planner left off its last word. */
export function asSaid(text: string, paragraph: string): string {
  if (/[.!?…]["”']?$/.test(text)) return text;
  const at = paragraph.toLowerCase().indexOf(text.toLowerCase());
  return at >= 0 && paragraph[at + text.length] === "?" ? `${text}?` : text;
}

/** A computed 67.3% is said, and so shown, as 67%. A source's own decimals stay as published. */
const roundShare = (display: string, published: boolean) => (published || !/^\d{2,}\.\d+%$/.test(display) ? display : `${Math.round(parseFloat(display))}%`);

/** In a worked sum the inputs keep the digits their source gives (11.09%, not 11.1%): a viewer who checks it must get the same answer. */
const precise = (value: number, unit: string | null) => (parseUnit(unit).kind === "percent" && Math.abs(value * 100) < 100 ? `${value < 0 ? "−" : ""}${Number(Math.abs(value * 100).toFixed(2))}%` : formatValue(value, unit));

/** "(fees / operating_income) * 100" as someone would write it by hand: "$3.3B ÷ $4.9B". */
function working(expression: string, inputs: { name: string; display: string }[], percent: boolean): string {
  let s = expression;
  if (percent) s = s.replace(/\s*\*\s*100(\.0+)?\s*$/, "").replace(/^\s*100\s*\*\s*/, "");
  s = s.trim();
  if (/^\([^()]*\)$/.test(s)) s = s.slice(1, -1);
  for (const i of [...inputs].sort((a, b) => b.name.length - a.name.length)) s = s.replace(new RegExp(`\\b${i.name}\\b`, "g"), i.display);
  s = s.replace(/\s*\*\s*/g, " × ").replace(/\s*\/\s*/g, " ÷ ").replace(/\s+-\s+/g, " − ").replace(/\s+/g, " ");
  return s.length <= 34 ? s : "Work it out";
}

/** What a hundred coins are, going by the narration: cents only when it speaks of cents, since the source may not be in dollars. */
export function coinOf(shot: string, paragraph: string): { unit: string; whole: string } {
  const percent = { unit: "%", whole: "Share of" };
  if (/%|\bper ?cent\b/i.test(shot)) return percent;
  if (/\b(pence|every pound|each pound)\b/i.test(paragraph)) return { unit: "p", whole: "Out of every pound of" };
  if (/¢|\bcents?\b|\bpenn(y|ies)\b|\b(every|each) dollar\b/i.test(paragraph)) return { unit: "¢", whole: "Out of every dollar of" };
  return percent;
}

/** Shares of a hundred to one decimal, nudged by a tenth where needed so that the figures shown add up to 100.0. */
export function tenths(parts: number[]): number[] {
  const out = parts.map((p) => Math.floor(p * 10 + 1e-9));
  const order = parts.map((p, i) => [p * 10 - out[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  const short = 1000 - out.reduce((n, x) => n + x, 0);
  for (let k = 0; k < short; k++) out[order[k % order.length]![1]]!++;
  return out.map((x) => x / 10);
}

/** Three to five round values for a chart's axis, starting at zero. */
export function axisTicks(ys: number[]): number[] {
  const hi = Math.max(...ys, 0);
  const lo = Math.min(...ys, 0);
  const raw = (hi - lo) / 4 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}


/** `planned`: the shots as planned, for the steps that come before the storyboard repairs anything. */
export function buildRenderProps(ctx: StageContext, opts: { planned?: boolean } = {}): { props: RenderProps; publicFiles: { from: string; to: string }[] } {
  const { store, config } = ctx;
  const dossier = store.read("dossier.json", DossierSchema);
  const scenes = madeScenes(store);
  // A scene that couldn't be built, with no photograph to stand in for it: the shot before runs on.
  const shots = opts.planned ? store.read("shots.json", ShotsFile).shots : filmShots(store).filter((s) => s.type !== "staged" || scenes[s.id]);
  const outline = store.read("outline.json", OutlineSchema);
  const script = store.read("script.json", ScriptSchema);
  const timings = store.read("voice/timings.json", TimingsSchema);
  const ledger = [
    ...(opts.planned ? store.read("assets/ledger.json", LedgerSchema).entries : pictureLedger(store)),
    ...store.read("voice/ledger.json", LedgerSchema).entries,
    ...(store.has("scenes3d/ledger.json") ? store.read("scenes3d/ledger.json", LedgerSchema).entries : []),
    ...(store.has("earth/ledger.json") ? store.read("earth/ledger.json", LedgerSchema).entries : []),
  ];
  const clips = store.has("scenes3d/index.json") ? store.readJson<Record<string, string>>("scenes3d/index.json") : {};
  const earth = store.has("earth/index.json") ? store.readJson<Record<string, { file: string; seconds: number; ring?: number | null; credit?: string }>>("earth/index.json") : {};
  const ledgerById = new Map(ledger.map((e) => [e.id, e]));

  // License gate: every asset a shot uses, the narration and the music must have a ledger record.
  const missing = shots.flatMap((s) => (s.assets.length ? s.assets : ["(none)"]).filter((a) => !ledgerById.has(a)).map((a) => `${s.id}:${a}`));
  if (!ledgerById.has("voice")) missing.push("narration");
  if (missing.length) throw new Error(`Render blocked: no license record for ${missing.join(", ")}`);

  if (!shots.length) throw new Error("Render blocked: the film has no shots left. Re-run from visualplan, or add pictures it can use.");

  const fps = config.render.fps;
  const toFrame = (ms: number) => Math.round((ms / 1000) * fps);
  const tailMs = 1500;
  const totalMs = timings.durationMs + tailMs;
  const starts = timings.words.map((w) => w.startMs);
  const timed = timeShots(shots, starts, totalMs);
  const ledgerFiles = new Map(ledger.filter((e) => e.file).map((e) => [e.id, e.file!]));
  // The finished mix when the sound stage has made one; the bare narration before that.
  const mixed = store.has("sound/mix.wav");
  const publicFiles: { from: string; to: string }[] = [{ from: store.path(mixed ? "sound/mix.wav" : timings.audioFile), to: "narration.wav" }];
  const credit = screenCredit;

  let renderShots: RenderShot[] = timed.map((t) => {
    const data = shotData(ctx, t.shot, dossier, ledgerFiles, outline.computedInsight, {
      shot: timings.words.filter((w) => w.startMs >= t.startMs && w.startMs < t.endMs).map((w) => w.text).join(" "),
      paragraph: script.paragraphs.find((p) => p.id === t.shot.paragraph)?.text ?? "",
    });
    if (data.type === "scene3d" && clips[t.shot.id] && ledgerById.has(`blender-${t.shot.id}`)) {
      data.clip = `${t.shot.id}.mp4`;
      publicFiles.push({ from: store.path(clips[t.shot.id]!), to: data.clip });
      const track = `scenes3d/${t.shot.id}.track.json`;
      data.track = store.has(track) ? store.readJson<[number, number][][]>(track) : null;
    }
    if (data.type === "staged" && clips[t.shot.id] && scenes[t.shot.id]) {
      const made = scenes[t.shot.id]!;
      publicFiles.push({ from: store.path(clips[t.shot.id]!), to: data.src });
      Object.assign(data, { label: made.label, credit: made.credit });
      // The shot grew after the scene was made (the one after it was dropped): it plays slower rather than stopping.
      const need = toFrame(t.endMs) - toFrame(t.startMs);
      if (made.frames < need) data.rate = Math.max(0.55, made.frames / need);
    }
    const portrait = data.type === "quote" ? t.shot.assets.map((a) => ledgerById.get(a)).find((e) => e?.kind === "photo" && e.file) : undefined;
    if (data.type === "quote" && portrait) {
      data.portrait = { src: path.basename(portrait.file!), credit: credit(portrait), focus: t.shot.focus ?? { x: 0.5, y: 0.35 } };
      publicFiles.push({ from: store.path(portrait.file!), to: data.portrait.src });
    }
    const behind = data.type === "number" || data.type === "statement" ? t.shot.assets.map((a) => ledgerById.get(a)).find((e) => e?.kind === "photo" && e.file) : undefined;
    if ((data.type === "number" || data.type === "statement") && behind) {
      data.backdrop = { src: path.basename(behind.file!), credit: credit(behind), focus: t.shot.focus ?? { x: 0.5, y: 0.45 }, ...(t.shot.aspect ? { aspect: t.shot.aspect } : {}) };
      publicFiles.push({ from: store.path(behind.file!), to: data.backdrop.src });
    }
    const product = data.type === "pricetag" ? t.shot.assets.map((a) => ledgerById.get(a)).find((e) => e?.kind === "photo" && e.file) : undefined;
    if (data.type === "pricetag" && product) {
      const aspect = t.shot.aspect ?? 1.5;
      data.photo = { src: path.basename(product.file!), credit: credit(product), focus: t.shot.focus ?? { x: 0.5, y: 0.45 }, aspect, treatment: t.shot.fillsFrame !== false && aspect >= 1.25 ? "full" : "print" };
      publicFiles.push({ from: store.path(product.file!), to: data.photo.src });
    }
    if (data.type === "zoom") for (const [i, l] of t.shot.aerial!.layers.entries()) publicFiles.push({ from: store.path(l.file), to: data.layers[i]!.src });
    const made = earth[t.shot.id];
    if (data.type === "zoom" && made && store.has(made.file)) {
      data.clip = { src: `${t.shot.id}-earth.mp4`, seconds: made.seconds, ring: made.ring ?? null, credit: made.credit ?? "Imagery: Google Earth" };
      publicFiles.push({ from: store.path(made.file), to: data.clip.src });
    }
    const scan = data.type === "document" && t.shot.page ? t.shot.assets.map((a) => ledgerById.get(a)).find((e) => e?.kind === "page" && e.file) : undefined;
    if (data.type === "document" && scan) {
      data.scan = { src: `page-${path.basename(scan.file!)}`, ...t.shot.page! };
      publicFiles.push({ from: store.path(scan.file!), to: data.scan.src });
    }
    if (data.type === "photo" || data.type === "footage") {
      const e = ledgerById.get(t.shot.assets[0]!)!;
      publicFiles.push({ from: store.path(e.file!), to: data.src });
      data.credit = credit(e);
      // Speech ran longer than planned: the film plays a little slower instead of freezing at its end.
      if (data.type === "footage" && t.shot.clipSeconds) {
        const need = (t.endMs - t.startMs) / 1000 + 1.2;
        data.rate = Math.max(0.55, Math.min(1, t.shot.clipSeconds / need));
        if (t.shot.clipSeconds / need < 0.55) log.warn(`${t.shot.id}: only ${t.shot.clipSeconds}s of film for a ${need.toFixed(1)}s shot; its last frame will hold`);
      }
    }
    return {
      id: t.shot.id,
      direction: t.shot.direction,
      startFrame: toFrame(t.startMs),
      durationInFrames: Math.max(1, toFrame(t.endMs) - toFrame(t.startMs)),
      heading: ["number", "photo", "footage", "statement", "quote", "document", "pricetag", "zoom", "doodle", "staged"].includes(t.shot.type) ? null : t.shot.heading,
      // A note needs a clear margin and time to be read: a photographed page has no margin, a quick shot no time.
      note: (data.type === "document" && data.scan) || ["table", "pricetag", "zoom", "doodle", "staged"].includes(data.type) ? null : toFrame(t.endMs) - toFrame(t.startMs) < fps * 3.5 ? null : (t.shot.note ?? null),
      sourceTag: ["photo", "footage", "statement", "zoom", "doodle", "staged"].includes(t.shot.type) ? null : t.shot.type === "table" || t.shot.type === "pricetag" ? sourcesTag(dossier, t.shot.claims) : sourceTag(dossier, t.shot.type === "insight" || (t.shot.type === "share" && !t.shot.claims.length) ? outline.computedInsight.inputs.flatMap((i) => (i.claim ? [i.claim] : [])) : [...t.shot.claims, ...[...(t.shot.nodes ?? []), ...(t.shot.things ?? [])].flatMap((n) => (n.claim ? [n.claim] : []))], t.shot.series),
      data,
    };
  });

  // Chapter cards sit in the pause the voice stage left for them.
  for (const card of chapterCards(outline.chapters, script.paragraphs)) {
    const at = timings.paragraphs.findIndex((p) => p.id === card.paragraph);
    const prevEnd = timings.words.filter((w) => w.paragraph === timings.paragraphs[at - 1]?.id).at(-1)?.endMs ?? timings.paragraphs[at - 1]?.endMs ?? 0;
    const begin = timings.words.find((w) => w.paragraph === card.paragraph)?.startMs ?? 0;
    if (at < 1 || begin - prevEnd < 1700) continue; // no room (your own recording, say)
    const from = toFrame(prevEnd + 350);
    let to = toFrame(begin - 60);
    const under = renderShots.find((s) => s.startFrame <= from && s.startFrame + s.durationInFrames > from);
    if (!under || from - under.startFrame < 30) continue;
    const following = renderShots[renderShots.indexOf(under) + 1];
    // Preserve the silence between a question and its answer within a sequence.
    if (under.direction && (following?.direction?.sequence === under.direction.sequence || following?.direction?.intent === "transfer")) continue;
    const end = under.startFrame + under.durationInFrames;
    if (end - to <= 10) to = end; // the next shot is due: no sliver of the old one in between
    const chapter: RenderShot = { id: `ch${card.index}`, startFrame: from, durationInFrames: Math.min(to, end) - from, heading: null, note: null, sourceTag: null, data: { type: "chapter", index: card.index, title: card.title } };
    const parts: RenderShot[] = [{ ...under, durationInFrames: from - under.startFrame }, chapter];
    // The shot that was on screen comes back only if it had more to say. For a moment or two, the next one starts early instead.
    const next = renderShots.find((s) => s.startFrame === end);
    if (next && end > to + 1 && end - to <= 90) {
      next.startFrame -= end - to;
      next.durationInFrames += end - to;
    } else if (end > to + 1) parts.push({ ...under, id: `${under.id}b`, startFrame: to, durationInFrames: end - to });
    renderShots = renderShots.flatMap((s) => (s === under ? parts : [s]));
  }

  // A chapter opens on the place it is about to visit: the next photograph, out of focus behind its title.
  renderShots = renderShots.map((s, i) => {
    if (s.data.type !== "chapter") return s;
    const picture = (x: RenderShot) => (x.data.type === "photo" ? { src: x.data.src, credit: x.data.credit, focus: x.data.focus ?? { x: 0.5, y: 0.45 } } : "backdrop" in x.data && x.data.type !== "chapter" ? (x.data.backdrop ?? null) : null);
    const backdrop = [...renderShots.slice(i + 1), ...renderShots.slice(0, i).reverse()].map(picture).find(Boolean);
    return backdrop ? { ...s, data: { ...s.data, backdrop } } : s;
  });

  // The light follows the story: every chapter has its own, and a chapter's title already stands in it.
  const tones = chapterTones(outline.chapters.length);
  const lights = outline.chapters.flatMap((c, i) => {
    const w = script.paragraphs.find((p) => p.beat === c.beatIndex);
    const at = w && timings.paragraphs.find((p) => p.id === w.id);
    return at ? [{ from: toFrame(at.startMs), tone: tones[i]! }] : [];
  });
  renderShots = renderShots.map((s) => {
    const reach = s.startFrame + (s.data.type === "chapter" ? s.durationInFrames + 2 : 2);
    return { ...s, tone: s.direction?.tone ?? lights.filter((l) => l.from <= reach).at(-1)?.tone ?? "ember" };
  });

  // Direction: when each element appears, how each shot arrives, which source is new.
  const beatOf = new Map(script.paragraphs.map((p) => [p.id, p.beat]));
  const cutWords = timings.words.map((w) => ({ start: toFrame(w.startMs), end: toFrame(w.endMs), paragraph: w.paragraph, beat: beatOf.get(w.paragraph) ?? 0 }));
  const wishes: Record<string, CutWish> = Object.fromEntries(shots.map((s) => [s.id, { arrives: s.arrives, returnsTo: s.returnsTo, subject: s.subject ?? null }]));
  const enters = planJoins(renderShots, cutWords, fps, wishes, config.visuals.opening.seconds);
  renderShots = renderShots.map((s, i) => {
    const enter = s.startFrame >= lead(enters[i]) ? enters[i]! : CUT;
    const spoken = timings.words.filter((w) => toFrame(w.startMs) >= s.startFrame - 6 && toFrame(w.startMs) < s.startFrame + s.durationInFrames).map((w) => ({ text: w.text, frame: Math.max(0, toFrame(w.startMs) - s.startFrame) }));
    const sourceNew = s.sourceTag !== null && s.sourceTag !== renderShots[i - 1]?.sourceTag;
    let data = s.data;
    let cues = planCues(data, spoken, s.durationInFrames);
    // No time left to underline the key words after the last one is read: better no line than half of one.
    if (data.type === "quote" && data.emphasis && s.durationInFrames - cues.at(-2)! < 40) {
      data = { ...data, emphasis: null };
      cues = cues.slice(0, -1);
    }
    return { ...s, data, enter, sourceNew, cues };
  });

  // Chapter titles appear at the first word of each chapter's first beat.
  const chapters = outline.chapters.flatMap((c) => {
    const p = script.paragraphs.find((x) => x.beat === c.beatIndex);
    const para = p && timings.paragraphs.find((x) => x.id === p.id);
    return para ? [{ title: c.title, startFrame: toFrame(para.startMs) }] : [];
  });

  // Shots the storyboard threw out: the one before runs on. Done last, so nobody else's timing moves.
  const fixes = opts.planned ? {} : shotFixes(store);
  for (let i = renderShots.length - 1; i > 0; i--) {
    if (!fixes[renderShots[i]!.id]?.drop) continue;
    renderShots[i - 1]!.durationInFrames += renderShots[i]!.durationInFrames;
    renderShots.splice(i, 1);
  }
  // How each shot moves depends on its final length and neighbours, so it is settled last of all.
  renderShots = planMoves(renderShots, fps, wishes, store.id);
  renderShots = directSequences(renderShots, timings.words, fps);

  const captions = config.render.burnSubtitles
    ? chunkCaptions(timings.words).map((c) => ({ startFrame: toFrame(c.startMs), endFrame: toFrame(c.endMs), text: c.text }))
    : null;

  return {
    props: {
      fps,
      width: config.render.width,
      height: config.render.height,
      durationInFrames: toFrame(totalMs),
      style: ctx.bible.visual_style,
      audio: "narration.wav",
      shots: renderShots,
      chapters,
      captions,
    },
    publicFiles,
  };
}

function chunkCaptions(words: { text: string; startMs: number; endMs: number }[]) {
  const out: { startMs: number; endMs: number; text: string }[] = [];
  let cur: typeof words = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 7 || /[.!?]$/.test(w.text)) {
      out.push({ startMs: cur[0]!.startMs, endMs: w.endMs, text: cur.map((x) => x.text).join(" ") });
      cur = [];
    }
  }
  if (cur.length) out.push({ startMs: cur[0]!.startMs, endMs: cur.at(-1)!.endMs, text: cur.map((x) => x.text).join(" ") });
  return out;
}

/** Copies the media, bundles the components and opens the film's composition. The caller deletes `publicDir`. */
export async function openComposition(ctx: StageContext, props: RenderProps, publicFiles: { from: string; to: string }[]) {
  await matchExposure(props.shots, publicFiles);
  const publicDir = ctx.store.path(PUBLIC);
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });
  for (const f of publicFiles) fs.copyFileSync(f.from, path.join(publicDir, f.to));
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  log.info("preparing the browser (downloads once, about 100 MB)");
  await prepareRenderBrowser(ctx.config);
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir });
  const composition = await selectComposition({ serveUrl, id: "Documentary", inputProps: props, chromiumOptions: CHROMIUM_OPTIONS });
  const still = async (frame: number, output: string) => {
    await renderStill({ serveUrl, composition, inputProps: props, frame: Math.max(0, Math.min(composition.durationInFrames - 1, frame)), output, imageFormat: "png", scale: 1600 / props.width, chromiumOptions: CHROMIUM_OPTIONS });
  };
  return { serveUrl, composition, publicDir, still };
}

export const renderStage: Stage = {
  name: "render",
  inputs: () => ["shots.json", "assets/ledger.json", "voice/timings.json", "voice/ledger.json", "dossier.json", "outline.json", "earth/index.json", "scenes3d/index.json", "storyboard/fixes.json", "sound/mix.wav"],
  outputs: ["final.mp4", "render/props.json"],
  prompts: [],
  configKeys: ["render"],
  extraHash: () => renderCodeHash() + directionHash(),
  run: async (ctx) => {
    const { props, publicFiles } = buildRenderProps(ctx);

    const { serveUrl, composition, publicDir: pub } = await openComposition(ctx, props, publicFiles);
    ctx.store.writeJson("render/props.json", props);
    const out = ctx.store.path("final.partial.mp4");
    let lastPct = -10;
    const started = Date.now();
    await renderFilm(ctx.config, {
      serveUrl,
      composition,
      inputProps: { ...props },
      audio: props.audio ? path.join(pub, props.audio) : null,
      output: out,
      // Every finished part is kept until the film is approved: a repair redraws only the parts it touches,
      // and a render that was cut off carries on where it stopped.
      keep: { dir: ctx.store.path(PARTS), key: partKeys(ctx, props, publicFiles) },
      onProgress: (done) => {
        progress(done);
        const pct = Math.floor(done * 100);
        if (pct >= lastPct + 10) {
          lastPct = pct;
          log.info(`render: ${pct}%`);
        }
      },
    });
    replaceFile(out, ctx.store.path("final.mp4"));
    fs.rmSync(pub, { recursive: true, force: true });
    const mins = ((Date.now() - started) / 60000).toFixed(1);
    return { status: "done", message: `final.mp4 (${(props.durationInFrames / props.fps / 60).toFixed(1)} min) rendered in ${mins} min` };
  },
};

export const PARTS = "render/parts";

/**
 * What each stretch of the film is drawn from: the shots on screen in it and their neighbours, the
 * pictures they use, and the code. The same key means the same frames.
 */
export function partKeys(ctx: Pick<StageContext, "config">, props: RenderProps, publicFiles: { from: string; to: string }[]): (from: number, to: number) => string {
  const code = renderCodeHash();
  const files = new Map<string, string>();
  const hashOf = (f: { from: string; to: string }) => files.get(f.to) ?? (files.set(f.to, sha256(fs.readFileSync(f.from))), files.get(f.to)!);
  const { shots, captions, chapters: _chapters, audio: _audio, ...film } = props;
  return (from, to) => {
    const on = shots.flatMap((s, i) => {
      const after = shots[i + 1]?.enter;
      const begins = s.startFrame - lead(s.enter);
      const ends = s.startFrame + s.durationInFrames + (after?.frames ?? 0);
      return begins <= to && ends >= from ? [i] : [];
    });
    const near = shots.slice(Math.max(0, (on[0] ?? 0) - 1), (on.at(-1) ?? -1) + 2);
    const text = JSON.stringify(near);
    const used = publicFiles.filter((f) => f.to !== "narration.wav" && text.includes(JSON.stringify(f.to))).map((f) => `${f.to}:${hashOf(f)}`);
    return sha256(JSON.stringify([code, ctx.config.render, film, from, to, text, used, captions?.filter((c) => c.startFrame <= to && c.endFrame >= from) ?? null]));
  };
}

/** A change to the Remotion components re-renders videos on the next run. */
export function renderCodeHash(): string {
  const dir = path.dirname(ENTRY);
  // Thumbnail, tutorial, Shorts and sample code don't affect the documentary, so changing them never re-renders one.
  const files = fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(tsx?|css|png)$/.test(f) && !/Thumbnail\.tsx$|Tutorial\.tsx$|Short\.tsx$|TallShots\.tsx$|sample\.ts$/.test(f))
    .sort();
  return sha256(files.map((f) => `${f}:${sha256(fs.readFileSync(path.join(dir, f)))}`).join("|"));
}

/** The code that times, cuts and directs shots, which lives outside render/. */
export const directionHash = () => sha256(["direct.ts", "cuts.ts", "sequences.ts", "../render/palette.ts", "core/grade.ts", "core/animatic.ts"].map((f) => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", f), "utf8")).join("|"));
