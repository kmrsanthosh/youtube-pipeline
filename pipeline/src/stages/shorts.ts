// Stage 13: Shorts. A different mini-story for each weekly slot (`publish.schedule.shorts`), each in two
// cuts from one composition: 30–60 seconds for YouTube (a longer Short with any Content ID claim is blocked
// worldwide, so it stays under 60, and its music is the pipeline's own), and 61–90 seconds for TikTok and
// Facebook (TikTok pays only from 61 seconds).
// The model writes; code checks the facts, voices it, measures the real durations, and asks for a
// revision until both cuts fit. Then the Short gets pictures of its own, made upright (short-look.ts).
// A project can also be Shorts and nothing else (`new --shorts-only`): then the research is all there is, and no film
// is pointed to. Shorts can be switched off for a film at any time, also while they are being made.
import { renderFilm } from "../core/render-film";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ShortProps } from "../../render/Short";
import { seedOf } from "../../render/seed";
import type { Studio } from "../adapters/scene-studio";
import { readWav, SR, writeWav } from "../audio/dsp";
import { mixdown } from "../audio/mix";
import { arc, composeScore } from "../audio/score";
import { findPhrases } from "../checks/lint";
import { insightClaims } from "../checks/insight";
import { untracedNumbers } from "../checks/numbers";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { sha256 } from "../core/store";
import { log } from "../core/log";
import { progress } from "../core/progress";
import { durationMs } from "../core/media";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import { pendingOf } from "../core/schedule";
import { madeShorts, onlyShorts, SHORT_NUMBERS, shortDir, shortFile, shortRecord, shortsOff, shortsWanted } from "../core/shorts";
import { onTheCard } from "../core/turns";
import type { TtsClient } from "../ports/tts";
import { DossierSchema, OutlineSchema, PackageSchema, ShortLlm, type Issue, type LedgerEntry, type ShortLlmT } from "../schemas";
import { rememberUsed, type Sources } from "./assets";
import { claimCheck, policyCheck } from "./factcheck";
import { studioHash } from "../adapters/scene-studio";
import { makeLook, openingOf, shortProps, shortSfx, type CutName, type Look, type Made, type Spoken } from "./short-look";
import { speechSpans } from "./sound";
import { joinPieces, spokenMs, voicePieces, type VoicePart } from "./voice";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");
const GAP_MS = 300;
const YT = { min: 30_000, max: 58_000 }; // a little under 60, to be safe
const LONG = { min: 61_000, max: 90_000 };
const DRAFTS = 5;
/** The last drafts may keep a wording that the fact checker only finds a little too strong. */
const STRICT = 3;

/** You switched Shorts off while they were being made. */
class SwitchedOff extends Error {}
const OFF_NOTE = "off: no Shorts for this film";

type Segment = ShortLlmT["segments"][number] & { id: string };
type Cuts = Record<CutName, { file: string; seconds: number }>;
interface Written {
  n: number;
  draft: ShortLlmT;
  segments: Segment[];
  parts: VoicePart[];
}

export function shortProblems(draft: ShortLlmT, claims: Map<string, { text: string; quote: string; value: number | null; unit?: string | null }>, banned: string[], own: ReturnType<typeof insightClaims>): string[] {
  const p: string[] = [];
  const segs = draft.segments;
  if (segs.length < 4) p.push("too few segments: first line, body, extra and last line are all needed");
  if (segs[0]?.cut !== "both") p.push("the first segment (the first line) must be in both cuts");
  if (segs.at(-1)?.cut !== "both") p.push("the last segment (the last line) must be in both cuts");
  if (!segs.some((s) => s.cut === "long")) p.push("no extra segments for the 61–90 second cut");
  const words = (t: string | undefined) => (t ?? "").trim().split(/\s+/).length;
  if (/\d/.test(segs.at(-1)?.text ?? "")) p.push("the last line must not contain numbers");
  if (/\b(link(ed)?|video|channel|subscribe|full (story|film)|description)\b/i.test(segs.at(-1)?.text ?? "")) p.push("the last line must not mention a link, a video, a channel or a full story: it runs back into the first line");
  if (words(segs.at(-1)?.text) > 20) p.push(`the last line has ${words(segs.at(-1)?.text)} words (max 16)`);
  if (words(segs[0]?.text) > 20) p.push(`the first line has ${words(segs[0]?.text)} words (max 16): one sentence that is already the story`);
  segs.forEach((s, i) => {
    const unknown = s.claims.filter((c) => !claims.has(c));
    if (unknown.length) p.push(`segment ${i + 1} cites unknown claims ${unknown.join(", ")}`);
    const cited = s.claims.map((c) => claims.get(c)).filter((c) => c !== undefined);
    const missing = untracedNumbers(s.text, [...cited, ...own]);
    if (missing.length) p.push(`segment ${i + 1}: ${missing.join(", ")} not in its cited claims`);
    for (const h of findPhrases(s.text, banned)) p.push(`segment ${i + 1}: banned phrase "${h.phrase}"`);
  });
  const loose = untracedNumbers(`${draft.title} \n ${draft.caption}`, [...claims.values(), ...own]);
  if (loose.length) p.push(`the title or caption has numbers from no claim: ${loose.join(", ")}`);
  if (draft.title.length > 60) p.push(`title is ${draft.title.length} characters (max 60)`);
  if ((draft.caption.match(/#\w+/g) ?? []).length > 5) p.push("caption has more than five hashtags");
  return p;
}

/** Spoken length of a cut: its segments plus the pauses between them. */
export const cutMs = (parts: { durationMs: number }[]) => parts.reduce((n, p) => n + p.durationMs, 0) + GAP_MS * Math.max(0, parts.length - 1);

/** An earlier Short from the same film: what the next one must not repeat. */
export interface Earlier {
  n: number;
  title: string;
  segments: { text: string; claims: string[] }[];
  /** What its first picture shows. */
  opening?: string;
}

/** Two Shorts from one film must be two stories: another opening, mostly other facts. */
export function repeats(draft: ShortLlmT, earlier: Earlier[]): string[] {
  const p: string[] = [];
  const own = new Set(draft.segments.flatMap((s) => s.claims));
  const first = draft.segments[0];
  for (const e of earlier) {
    const theirs = new Set(e.segments.flatMap((s) => s.claims));
    const shared = [...own].filter((c) => theirs.has(c));
    if (e.title.trim().toLowerCase() === draft.title.trim().toLowerCase()) p.push(`the title is the same as Short ${e.n}'s`);
    const hook = first?.claims.filter((c) => e.segments[0]?.claims.includes(c)) ?? [];
    if (hook.length) p.push(`the hook opens on the same fact as Short ${e.n} (${hook.join(", ")}): open on another one`);
    if (shared.length * 2 > own.size) p.push(`${shared.length} of its ${own.size} claims are already in Short ${e.n} (${shared.join(", ")}): tell a different story from the film`);
  }
  return p;
}

/** What to write this time: which Short it is, and what the others already tell. */
export function shortRequest(n: number, count: number, earlier: Earlier[], film = true): string {
  if (count === 1 && !earlier.length) return "Write the Short.";
  const ask = `Write Short ${n} of ${count} ${film ? "from this film" : "on this topic"}.`;
  if (!earlier.length) return `${ask} Take ${film ? "the film's" : "its"} single most surprising moment; the others will tell different stories.`;
  const told = earlier.map((e) => `Short ${e.n}, "${e.title}" :\n${e.segments.map((s) => `- ${s.text}${s.claims.length ? ` [${s.claims.join(", ")}]` : ""}`).join("\n")}`);
  return `${ask} Tell a different complete story: another question, another payoff, and mostly other claims. Someone who saw the others should learn something new. Open on another fact, and on something else to see.\n\nAlready told:\n\n${told.join("\n\n")}`;
}

/** Changes when the way a Short's pictures are drawn does. */
function drawingHash(): string {
  const dir = path.dirname(ENTRY);
  return sha256(["Short.tsx", "shots/TallShots.tsx"].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("|"));
}

/** `sources`: where its pictures come from, upright ones first. `studio`: how scenes are built; tests give one that draws nothing. */
export function makeShortsStage(tts: () => TtsClient, sources: Sources, studio: Studio | null = null): Stage {
  return {
    name: "shorts",
    inputs: ({ store }) => (onlyShorts(store) ? ["dossier.json"] : ["script.json", "dossier.json", "shots.json", "package/package.json", "render/props.json"]),
    outputs: ["shorts/shorts.json"],
    prompts: ["shorts", "shorts-pictures", "shorts-judge", "staged-scenes", "factcheck-claims", "factcheck-policy"],
    configKeys: ["voice"],
    extraHash: ({ store }) => drawingHash() + studioHash() + (onlyShorts(store) ?? (shortsOff(store) ? "off" : "")),
    run: async (ctx) => {
      const { store, config } = ctx;
      const alone = onlyShorts(store) !== null;
      const stopIfOff = () => {
        if (!alone && shortsOff(store)) throw new SwitchedOff();
      };
      try {
        stopIfOff();
        return await make(ctx, alone, stopIfOff);
      } catch (e) {
        if (e instanceof SwitchedOff) return { status: "done", message: OFF_NOTE };
        throw e;
      }
    },
  };

  async function make(ctx: StageContext, alone: boolean, stopIfOff: () => void): Promise<StageOutcome> {
    const { store, config } = ctx;
    if (config.voice.provider === "recorded") {
      return { status: "done", message: "skipped: Shorts in your own recorded voice aren't supported yet (they'd need a second recording session)" };
    }
    const count = shortsWanted(store, config);
    // One already sent to YouTube stays as it is; the others are written around it.
    const sent = (n: number) => store.has(shortFile(n)) && (store.has(shortRecord(n)) || store.has(pendingOf(shortRecord(n))));
    const kept = SHORT_NUMBERS.filter(sent).map((n) => ({ n, ...store.readJson<Omit<Earlier, "n">>(shortFile(n)) }));
    const todo = SHORT_NUMBERS.filter((n) => n <= count && !sent(n));
    if (!todo.length) return { status: "done", message: "kept: already on YouTube" };

    const dossier = store.read("dossier.json", DossierSchema);
    const outline = alone ? null : store.read("outline.json", OutlineSchema);
    const topic = store.state();
    const claims = new Map(dossier.claims.map((c) => [c.id, c]));
    const own = outline ? insightClaims(outline.computedInsight) : [];
    const wps = 155 / 60;
    const system = channelBrief(ctx.bible) + "\n\n" + loadPrompt(ctx.root, "shorts", {
      coreWords: Math.round(45 * wps),
      coreSeconds: 45,
      extraWords: Math.round(24 * wps),
      claims: dossier.claims.map((c) => `${c.id} | ${c.text}`).join("\n"),
      about: outline
        ? `Long video title: ${store.read("package/package.json", PackageSchema).chosen[0] ?? outline.workingTitle}`
        : `There is no long film this time: the Short is the whole piece, made from the research itself. Where these instructions speak of the film, take the topic instead, and let the last line leave open a question that is worth thinking about, not one that is answered elsewhere.\n\nTopic: ${topic.topic}${topic.angleHint ? `\nAngle: ${topic.angleHint}` : ""}`,
    }).text;
    const client = tts();

    const notes = ctx.notesFor("shorts");

    /** The same independent check a film's script gets: every sentence against the source it cites, then the policy rules. */
    const check = async (segments: Segment[], name: string) => {
      const told = { paragraphs: segments.map(({ id, text, claims }) => ({ id, text, claims })) };
      const [facts, policy] = [await claimCheck(ctx, told, dossier, `${name}: facts`), await policyCheck(ctx, told, `${name}: policy`)];
      const issues: Issue[] = [...facts.issues, ...policy];
      return { checks: facts.checks, issues, hard: issues.filter((i) => i.severity === "block"), soft: facts.issues.filter((i) => i.severity === "warn") };
    };

    /** Writes and voices one Short until both cuts fit; a string says why it couldn't. */
    const write = async (n: number, earlier: Earlier[]): Promise<Written | string> => {
      const dir = store.path(shortDir(n));
      fs.mkdirSync(dir, { recursive: true });
      const request = shortRequest(n, count, earlier, !alone) + (notes.length ? `\n\nThe producer asks:\n${notes.map((x) => `- ${x}`).join("\n")}` : "");
      const name = `shorts${n > 1 ? ` ${n}` : ""}`;
      // The words that were settled on are kept: a run that was cut off later goes on with the same story.
      const file = `${shortDir(n)}/draft.json`;
      const key = sha256(JSON.stringify([system, request]));
      const saved = store.has(file) ? store.readJson<{ key: string; draft: ShortLlmT }>(file) : null;
      const numbered = (draft: ShortLlmT): Segment[] => draft.segments.map((s, i) => ({ ...s, id: `s${i + 1}` }));
      const voiced = async (draft: ShortLlmT) => {
        const segments = numbered(draft);
        const parts = await voicePieces(ctx, client, segments.map((s) => ({ id: s.id, text: s.text })), dir);
        const lengths = parts.map((p) => ({ durationMs: spokenMs(p.file48k) }));
        const yt = cutMs(lengths.filter((_, i) => segments[i]!.cut === "both"));
        const long = cutMs(lengths);
        return { segments, parts, lengths, yt, long, fits: yt >= YT.min && yt <= YT.max && long >= LONG.min && long <= LONG.max };
      };
      let draft: ShortLlmT | null = saved?.key === key ? saved.draft : null;
      if (draft) {
        const v = await voiced(draft);
        if (v.fits) return { n, draft, segments: v.segments, parts: v.parts };
      }
      let feedback = "";
      for (let attempt = 1; attempt <= DRAFTS; attempt++) {
        stopIfOff();
        draft = await ctx.llm.json({
          role: "repurposer",
          label: `${name}${attempt > 1 ? ` (revision ${attempt - 1})` : ""}`,
          system,
          input: [{ type: "text", text: feedback ? `${request}\n\nYour previous draft:\n${JSON.stringify(draft)}\n\nFix this:\n${feedback}` : request }],
          output: { name: "short", schema: ShortLlm },
        });
        const problems = [...shortProblems(draft, claims, ctx.bible.banned_phrases, own), ...repeats(draft, earlier)];
        if (problems.length) {
          feedback = problems.map((x) => `- ${x}`).join("\n");
          log.warn(`${name}: draft ${attempt} has ${problems.length} problem(s): ${problems.join("; ").slice(0, 300)}`);
          continue;
        }
        const checked = await check(numbered(draft), name);
        const wrong = [...checked.hard, ...(attempt <= STRICT ? checked.soft : [])];
        if (wrong.length) {
          feedback = wrong.map((i) => `- ${i.paragraph ? `segment ${i.paragraph.replace(/\D/g, "")}: ` : ""}${i.type.replace(/_/g, " ")}: ${i.detail}`).join("\n");
          log.warn(`${name}: draft ${attempt}: the fact check found ${wrong.length} problem(s): ${feedback.replace(/\n/g, " ").slice(0, 300)}`);
          continue;
        }
        const { segments, parts, lengths, yt, long, fits } = await voiced(draft);
        log.info(`${name}: YouTube cut ${(yt / 1000).toFixed(1)}s, long cut ${(long / 1000).toFixed(1)}s${fits ? "" : " (outside the limits)"}`);
        if (fits) {
          store.writeJson(file, { key, draft });
          store.writeJson(`${shortDir(n)}/facts.json`, { checks: checked.checks, issues: checked.issues });
          return { n, draft, segments, parts };
        }
        feedback =
          `Measured after voicing: the YouTube cut (segments marked both) is ${(yt / 1000).toFixed(1)}s and must be ${YT.min / 1000}–${YT.max / 1000}s; ` +
          `the long cut (all segments) is ${(long / 1000).toFixed(1)}s and must be ${LONG.min / 1000}–${LONG.max / 1000}s. ` +
          `Segment lengths: ${segments.map((s, i) => `${s.id} ${(lengths[i]!.durationMs / 1000).toFixed(1)}s (${s.cut})`).join(", ")}. Add or cut words accordingly.`;
      }
      return `couldn't get Short ${n} right after ${DRAFTS} drafts: ${feedback.slice(0, 300)}`;
    };

    // All the writing and voicing first, so nothing is built for a set that can't be finished.
    const written: Written[] = [];
    for (const n of todo) {
      const w = await write(n, [...kept, ...written.map((x) => ({ n: x.n, title: x.draft.title, segments: x.segments }))]);
      if (typeof w === "string") return { status: "blocked", message: w };
      written.push(w);
    }

    const pub = store.path("render-public");
    const clean = () => fs.rmSync(pub, { recursive: true, force: true });
    const out = new Map<number, { cuts: Cuts; look: Look }>();
    const openings = kept.flatMap((k) => (k.opening ? [k.opening] : []));
    const taken: LedgerEntry[] = [];
    try {
      for (const [i, w] of written.entries()) {
        const part = (share: number) => progress((i + share) / written.length);
        const dir = shortDir(w.n);
        const cuts: (Spoken & { file: string })[] = [];
        for (const name of ["youtube", "long"] as const) {
          const file = store.path(`${dir}/voice-${name}.wav`);
          const { words, totalMs } = await joinPieces(ctx, w.parts.filter((_, k) => name === "long" || w.segments[k]!.cut === "both"), GAP_MS, file);
          cuts.push({ name, words, totalMs, file });
        }
        const props = (l: Pick<Look, "shots" | "made">, c: Spoken) => shortProps(ctx, w.n, c, l, dossier, `short-${w.n}-${c.name}.wav`, !alone);
        const stage = async (l: Pick<Look, "shots" | "made">) => {
          clean();
          fs.mkdirSync(pub, { recursive: true });
          for (const m of l.made.values()) for (const f of (m as Made).files) fs.copyFileSync(f.from, path.join(pub, f.to));
          const { bundle } = await import("@remotion/bundler");
          await prepareRenderBrowser(config);
          return bundle({ entryPoint: ENTRY, publicDir: pub });
        };
        const { renderStill, selectComposition } = await import("@remotion/renderer");
        const long = cuts[1]!;
        // One frame of each shot, for whoever looks at the whole.
        const still = async (l: Pick<Look, "shots" | "made">, ids: string[]) => {
          const p = { ...props(l, long), narration: "" };
          const serveUrl = await stage(l);
          const composition = await selectComposition({ serveUrl, id: "Short", inputProps: p, chromiumOptions: CHROMIUM_OPTIONS });
          const files = new Map<string, string>();
          fs.mkdirSync(store.path(`${dir}/look`), { recursive: true });
          for (const s of p.shots.filter((x) => ids.includes(x.id))) {
            const file = store.path(`${dir}/look/${s.id}.png`);
            await onTheCard(() => renderStill({ serveUrl, composition, inputProps: p, frame: s.startFrame + Math.round(s.durationInFrames * 0.72), output: file, imageFormat: "png", scale: 0.5, chromiumOptions: CHROMIUM_OPTIONS }));
            files.set(s.id, file);
          }
          return files;
        };
        const look = await makeLook(ctx, { n: w.n, dir, segments: w.segments, cuts, own, openings }, sources, studio, taken, still, (x) => (stopIfOff(), part(x * 0.8)));
        openings.push(openingOf(look.shots));
        const entries = [...new Map([...look.made.values()].flatMap((m) => m.entries).map((e) => [e.id, e])).values()];
        taken.push(...entries);

        const made: Partial<Cuts> = {};
        const serveUrl = await stage(look);
        for (const [k, c] of cuts.entries()) {
          stopIfOff();
          const p = props(look, c);
          const audio = path.join(pub, p.narration);
          soundtrack(ctx, w.n, c, p, audio);
          const inputProps = { ...p, narration: "" }; // the finished track is laid under the pictures once they are drawn
          const composition = await selectComposition({ serveUrl, id: "Short", inputProps, chromiumOptions: CHROMIUM_OPTIONS });
          const file = `${dir}/short-${c.name}.mp4`;
          await renderFilm(config, { serveUrl, composition, inputProps, audio, output: store.path(file), maxScale: 1, onProgress: (x) => part(0.8 + (0.2 * (k + x)) / cuts.length) });
          made[c.name] = { file, seconds: (await durationMs(store.path(file))) / 1000 };
          store.writeJson(`${dir}/props-${c.name}.json`, p);
        }
        store.writeJson(`${dir}/ledger.json`, { entries });
        rememberUsed(ctx, look.fingerprints);
        out.set(w.n, { cuts: made as Cuts, look });
      }
    } finally {
      clean();
    }
    for (const w of written) {
      const { youtube, long } = out.get(w.n)!.cuts;
      if (youtube.seconds > 60) return { status: "blocked", message: `the YouTube cut of Short ${w.n} is ${youtube.seconds.toFixed(1)}s; it must stay at 60s or less` };
      if (long.seconds < 61 || long.seconds > 92) return { status: "blocked", message: `the long cut of Short ${w.n} is ${long.seconds.toFixed(1)}s; TikTok and Facebook need 61–90s` };
    }
    // One left over from an earlier run with more weekly slots tells a story from an older script.
    for (const n of SHORT_NUMBERS) if (n > count && !sent(n)) fs.rmSync(store.path(shortDir(n)), { recursive: true, force: true });
    for (const w of written) {
      const { cuts, look } = out.get(w.n)!;
      store.writeJson(shortFile(w.n), { title: w.draft.title, caption: w.draft.caption, segments: w.segments, opening: openingOf(look.shots), lifelike: [...look.made.values()].some((m) => m.lifelike), cuts });
    }
    store.writeText("shorts/posting.md", postingNotes(madeShorts(store).map((n) => ({ n, ...store.readJson<ShortNotes>(shortFile(n)) })), !alone));
    return { status: "done", message: written.map((w) => {
      const { cuts, look } = out.get(w.n)!;
      const scenes = [...look.made.values()].filter((m) => m.picture.kind === "scene").length;
      return `Short ${w.n}: "${w.draft.title}" (${cuts.youtube.seconds.toFixed(0)}s for YouTube, ${cuts.long.seconds.toFixed(0)}s for TikTok/Facebook; ${look.shots.length} pictures, ${scenes} built in 3D)`;
    }).join("; ") };
  }
}

/** The voice, a quiet score of the pipeline's own under it, and the sounds of the pictures. */
function soundtrack(ctx: StageContext, n: number, cut: Spoken & { file: string }, p: ShortProps, out: string): void {
  const sc = ctx.config.sound;
  const totalSec = p.durationInFrames / p.fps;
  const seed = seedOf(`${ctx.store.id} short ${n}`);
  const wav = readWav(cut.file);
  const voice = new Float32Array(Math.ceil(totalSec * SR));
  voice.set(wav.channels[0]!.subarray(0, voice.length));
  // Bought or free tracks can be registered by somebody; what is composed here can't.
  const music = sc.music === "none" ? null : composeScore(arc([0, totalSec * 0.3, totalSec * 0.68], totalSec), totalSec, seed);
  const { audio } = mixdown({ voice, music, speech: speechSpans(cut.words), sfx: sc.sfx ? shortSfx(p) : [], totalSec, targetLufs: ctx.config.voice.targetLufs, musicUnderLu: sc.musicUnderLu + 2, musicOpenLu: sc.musicOpenLu, sfxGainDb: sc.sfxGainDb, seed });
  writeWav(out, audio);
}

interface ShortNotes {
  title: string;
  caption: string;
  cuts: Cuts;
}

function postingNotes(shorts: (ShortNotes & { n: number })[], film: boolean): string {
  return [
    "# Shorts",
    "",
    ...shorts.flatMap(({ n, title, caption, cuts: { youtube, long } }) => [
      `## Short ${n}: ${title}`,
      "",
      `- **YouTube** (${youtube.seconds.toFixed(0)}s): ${youtube.file}. It uploads ${film ? "after the long video, " : ""}by itself or with \`npm run pipe -- publish <id> --short ${n} --at next\`${film ? "; then in Studio set its **Related video** to the long video" : ""}.`,
      `- **TikTok and Facebook** (${long.seconds.toFixed(0)}s): ${long.file}. Caption: ${caption}`,
      "",
    ]),
    "The music is composed by the pipeline itself, so no one can claim it: a Content ID claim on a Short over 60 seconds would block it worldwide.",
    "",
  ].join("\n");
}
