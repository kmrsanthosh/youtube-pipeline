// Stage 10: automatic QA on the rendered file, then checkpoint C (your final watch). A shot with a
// blocking problem is put right (repair.ts) and the run goes back to draw that part of the film again,
// so what reaches checkpoint C has passed.
import fs from "node:fs";
import path from "node:path";
import { mmss, reviewPicture, type PictureProblem } from "../checks/picture";
import { checkMix, type TimedShot } from "../checks/visual";
import { FIXES, pictureLedger, ShotsFile } from "../core/film";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import type { RenderProps } from "../../render/types";
import { sequenceChecks } from "../sequences";
import { cutReport } from "../cuts";
import { heldTooLong, planSfx } from "../direct";
import { durationMs, frameIssues, loudness, sampleFrames } from "../core/media";
import type { Stage, StageContext } from "../core/runner";
import { onlyShorts, SHORT_NUMBERS, shortDir, shortFile } from "../core/shorts";
import type { VideoStore } from "../core/store";
import type { Sources } from "./assets";
import { PARTS } from "./render";
import { lookAtStills, repairLog, REPAIRS, repairPictures, type Look, type Repair, type RepairLog } from "./repair";
import { LedgerSchema, QaSchema, TimingsSchema, type Qa, type Shot } from "../schemas";

const OPENINGS = ["data", "openings.jsonl"];

type Check = Qa["checks"][number];

/** `sources`: where a replacement picture may come from; without them (tutorials) nothing is repaired. */
export const makeQaStage = (sources: Sources | null = null, lookWith: (ctx: StageContext) => Look = lookAtStills): Stage => ({
  name: "qa",
  inputs: () => ["final.mp4", "render/props.json", "shots.json", FIXES, "voice/timings.json", "assets/ledger.json", "voice/ledger.json"],
  outputs: ["qa.json", "qa.md"],
  prompts: ["qa-vision"],
  configKeys: ["visuals", "voice", "qa"],
  run: async (ctx) => {
    const { store, config } = ctx;
    const file = store.path("final.mp4");
    const timings = store.read("voice/timings.json", TimingsSchema);
    // Tutorials have no shot list (the picture is the screen recording), so the mix checks skip.
    // The film as cut, not as planned: chapter cards, and shots the storyboard took out, included.
    const cut = store.has("shots.json") && store.has("render/props.json") ? store.readJson<RenderProps>("render/props.json") : null;
    const shots: TimedShot[] | null = cut?.shots?.length
      ? cut.shots.map((s) => ({ shot: { id: s.id, type: s.data.type, photoQuery: ("backdrop" in s.data && s.data.backdrop) || ("portrait" in s.data && s.data.portrait) ? "shown" : null } as unknown as Shot, startMs: (s.startFrame / cut.fps) * 1000, endMs: ((s.startFrame + s.durationInFrames) / cut.fps) * 1000 }))
      : null;
    const ledger = [...pictureLedger(store), ...store.read("voice/ledger.json", LedgerSchema).entries];
    const checks: Check[] = [];
    const add = (name: string, ok: boolean, detail: string, severity: "block" | "warn" = "block") => checks.push({ name, ok, detail, severity });

    // Technical.
    const dur = await durationMs(file);
    const expected = timings.durationMs + 1500;
    add("length", Math.abs(dur - expected) < 1500, `${(dur / 60000).toFixed(2)} min (narration plus tail ${(expected / 60000).toFixed(2)} min)`);
    const minutes = dur / 60000;
    add("mid-roll ads", minutes >= 8, minutes >= 8 ? "8 minutes or longer: mid-roll ads allowed" : "under 8 minutes: no mid-roll ads", "warn");
    const loud = await loudness(file);
    add("loudness", Math.abs(loud.lufs - config.voice.targetLufs) <= 2, `${loud.lufs.toFixed(1)} LUFS (target ${config.voice.targetLufs})`, "warn");
    add("true peak", loud.truePeak <= -1, `${loud.truePeak.toFixed(1)} dBTP (maximum −1)`, "warn");
    const samples = await sampleFrames(file, 2);
    const { black, frozen } = frameIssues(samples, 2);
    if (cut) {
      const review = sequenceChecks(cut.shots, cut.fps, samples);
      const original = store.read("shots.json", ShotsFile);
      for (const s of original.shots) {
        if (!s.direction) continue;
        const now = cut.shots.find(x => x.id === s.id);
        if (s.direction?.intent === "compare" && !now?.comparison) review.blocks.push(s.id+" lost its comparison during repair");
        else if (s.direction?.intent === "transfer" && s.type === "flow" && !now?.transfer) review.blocks.push(s.id+" lost its change of state");
        else if (s.direction?.intent === "prove" && s.type === "document" && now?.data.type !== "document") review.blocks.push(s.id+" lost its source document");
        else if (s.type === "staged" && now?.data.type !== "staged") review.warnings.push(s.id+" lost its staged view");
      }
      add("sequence continuity", !review.blocks.length, review.blocks.join(", ") || "compared subjects keep their position, measure and color");
      add("sequence playback", !review.warnings.length, review.warnings.join(", ") || "no abrupt exposure or reading-time issues found", "warn");
    }
    add("black frames", black.length === 0, black.length ? black.map((b) => `${b.start.toFixed(1)}–${b.end.toFixed(1)}s`).join(", ") : "none");
    add("frozen picture", frozen.length === 0, frozen.length ? frozen.map((b) => `${b.start.toFixed(1)}s for ${(b.end - b.start).toFixed(1)}s`).join(", ") : "none over 10s", "warn");

    if (!shots && store.has("shots.json")) add("pictures", false, "the film has no shots: only a desk and a voice");

    // Visual mix on the real timings.
    if (shots) {
    const mix = checkMix(shots, config.visuals);
    const held = heldTooLong(cut!.shots, cut!.fps);
    add("pictures keep moving", held.length === 0, held.length ? `nothing new for a while in ${held.map((h) => `${h.id} (${h.seconds.toFixed(1)}s at ${mmss(h.atMs)})`).join(", ")}` : "every shot develops or ends", "warn");
    const cuts = cutReport(cut!.shots, cut!.fps);
    // Most cuts belong inside a thought, on the word. A film of dissolves has no rhythm; one of hard cuts has no breath.
    add("cuts", cuts.hard >= 0.4 && cuts.hard <= 0.9, `${(cuts.hard * 100).toFixed(0)}% hard cuts, the rest dissolves (${Object.entries(cuts.joins).map(([why, n]) => `${why} ${n}`).join(", ")})`, "warn");
    add("the eye is carried", cuts.jumps.length <= Math.max(2, cut!.shots.length * 0.05), cuts.jumps.length ? `the eye has to cross the frame into ${cuts.jumps.slice(0, 8).map((j) => `${j.id} (${mmss(j.atMs)})`).join(", ")}` : "each picture starts near where the last one ended", "warn");
    add("pace", cuts.problems.length === 0, cuts.problems.length ? cuts.problems.join("; ") : "the pace changes, and lists end on a hold", "warn");
    const heard = planSfx(cut!.shots, cut!.fps).length / minutes;
    add("effects stay rare", heard <= 5, `${heard.toFixed(1)} a minute; play sound/effects-only.mp3 on its own: each one should still make sense`, "warn");
    add("evidence visuals", mix.evidenceShare >= config.visuals.minEvidenceShare, `${(mix.evidenceShare * 100).toFixed(0)}% of running time (minimum ${(config.visuals.minEvidenceShare * 100).toFixed(0)}%)`);
    add("real pictures", mix.realShare >= config.visuals.minRealShare, `${(mix.realShare * 100).toFixed(0)}% of running time shows a photograph, film or source page (aim for ${(config.visuals.minRealShare * 100).toFixed(0)}%)`, "warn");
    add("AI-generated visuals", mix.aiShare <= config.visuals.maxAiShare, `${(mix.aiShare * 100).toFixed(0)}% (maximum ${(config.visuals.maxAiShare * 100).toFixed(0)}%)`);
    const rhythm = mix.problems.filter((p) => !/^(evidence|real pictures|AI)/.test(p));
    add("shot rhythm", rhythm.length === 0, rhythm.length ? rhythm.join("; ") : "no type repeats or long stretches", "warn");
    if (mix.warnings.length) add("shot lengths", false, mix.warnings.slice(0, 6).join("; ") + (mix.warnings.length > 6 ? ` (+${mix.warnings.length - 6} more)` : ""), "warn");
    }

    // Licenses.
    const notTv = ledger.filter((e) => !e.allowsTvAndLicensing);
    add("licenses travel", notTv.length === 0, notTv.length ? `not cleared for TV or licensing: ${notTv.map((e) => e.id).join(", ")}` : "every asset cleared for TV and licensing", "warn");
    if (store.has("voice/check.json")) {
      const vc = store.readJson<{ coverage: number; gaps: { paragraph: string; text: string }[]; suspects?: { paragraph: string; text: string; heard: string }[] }>("voice/check.json");
      const odd = vc.suspects ?? [];
      add("numbers and negations heard", odd.length === 0, odd.length ? `listen to: ${odd.slice(0, 6).map((s) => `[${s.paragraph}] "${s.text}"${s.heard ? ` (heard "${s.heard}")` : ""}`).join("; ")}` : "every number, \"not\" and \"never\" came back as written", "warn");
      const long = vc.gaps.filter((g) => g.text.split(/\s+/).length >= 6);
      add(
        "narration matches the script",
        vc.coverage >= 0.85 && long.length === 0,
        `${(vc.coverage * 100).toFixed(0)}% of the script heard back` + (vc.gaps.length ? `; unclear or missing: ${vc.gaps.slice(0, 4).map((g) => `[${g.paragraph}] "${g.text}"`).join("; ")}` : ""),
        vc.coverage >= 0.85 && long.length === 0 ? "warn" : "block",
      );
    }
    const voice = ledger.find((e) => e.kind === "voice");
    if (voice && /scratch|testing only/i.test(voice.license)) {
      add("narration", false, "scratch voice (Windows built-in): fine for checking the cut, not for publishing; switch voice.provider to elevenlabs (your designed voice)", "block");
    }

    // Channel sameness: the shot-type sequence of the first 30 seconds against recent videos.
    if (shots) {
    const opening = shots
      .filter((t) => t.startMs < 30000)
      .map((t) => t.shot.type)
      .join(">");
    const same = readOpenings(ctx).filter((o) => o.id !== store.id && o.opening === opening);
    add("opening sameness", same.length === 0, same.length ? `same opening shot sequence as ${same.map((s) => s.id).join(", ")}` : `opening: ${opening}`, "warn");
    recordOpening(ctx, opening);
    }

    // Black where there should be a picture: the shot on screen then is at fault.
    const faults: PictureProblem[] = shots
      ? black.flatMap((b) => {
          const s = shots.findLast((t) => t.startMs <= ((b.start + b.end) / 2) * 1000);
          return s ? [{ shot: s.shot.id, atMs: b.start * 1000, type: s.shot.type, severity: "block" as const, problem: `The picture is black for ${(b.end - b.start).toFixed(1)} seconds.`, frame: "", fix: "none" as const, heading: null }] : [];
        })
      : [];
    // The picture itself: a vision model looks at one frame of every shot.
    if (config.qa.visionCheck && store.has("render/props.json")) {
      const props = store.readJson<{ fps: number; shots: Parameters<typeof reviewPicture>[2] }>("render/props.json");
      if (props.shots?.length) {
        try {
          const pic = await reviewPicture(ctx, file, props.shots, props.fps, timings.words);
          for (const p of pic.problems) add(`picture at ${mmss(p.atMs)}`, false, `${p.type} shot ${p.shot}: ${p.problem} (frame: ${p.frame})`, p.severity);
          faults.push(...pic.problems.filter((p) => p.severity === "block"));
          const blocks = pic.problems.filter((p) => p.severity === "block").length;
          add("picture check", blocks === 0 && !pic.missed.length, `${pic.looked} of ${pic.looked + pic.missed.length} shots looked at: ${pic.missed.length ? `not ${pic.missed.join(", ")}; ` : ""}${pic.problems.length ? `${blocks} to fix, ${pic.problems.length - blocks} worth a look` : "nothing to fix"}; frames in qa/frames/`, "warn");
        } catch (e) {
          if (stopsTheRun(e)) throw e; // resumes from the frames already reviewed
          add("picture check", false, `couldn't run: ${(e as Error).message.slice(0, 300)}`, "warn");
        }
      }
    }

    // Put it right and draw those parts again, instead of asking for an override.
    const done = repairLog(ctx);
    if (sources && faults.length && done.qaRounds < config.qa.repairRounds && store.has(FIXES)) {
      try {
        const { fixed, open } = await repairPictures(ctx, sources, { found: faults, where: "finished film", dir: `qa/repair-${done.qaRounds + 1}`, look: lookWith(ctx), warnings: false });
        store.writeJson(REPAIRS, { qaRounds: done.qaRounds + 1, fixed: [...done.fixed, ...fixed] } satisfies RepairLog);
        if (fixed.length) return { status: "again", from: "sound", message: `${fixed.length} shot(s) put right${open.length ? `, ${open.length} still to do` : ""}; drawing those parts of the film again` };
      } catch (e) {
        if (stopsTheRun(e)) throw e;
        log.warn(`qa: couldn't repair: ${(e as Error).message.slice(0, 300)}`);
      }
    }

    const qa: Qa = { passed: checks.every((c) => c.ok || c.severity === "warn"), checks };
    store.writeJson("qa.json", qa);
    store.writeText("qa.md", qaMarkdown(qa, store.id, repairLog(ctx).fixed));
    const blocks = checks.filter((c) => !c.ok && c.severity === "block").length;
    const warns = checks.filter((c) => !c.ok && c.severity === "warn").length;
    return { status: "done", message: blocks ? `${blocks} blocking issue(s), ${warns} warning(s)` : `passed${warns ? ` with ${warns} warning(s)` : ""}` };
  },
});

function readOpenings(ctx: StageContext): { id: string; opening: string }[] {
  const f = path.join(ctx.dataRoot, ...OPENINGS);
  if (!fs.existsSync(f)) return [];
  const rows = fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { id: string; opening: string });
  // A film checked again has a later row, and that one counts.
  return [...new Map(rows.map((r) => [r.id, r])).values()].slice(-30);
}

function recordOpening(ctx: StageContext, opening: string) {
  const f = path.join(ctx.dataRoot, ...OPENINGS);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  // Added to, never rewritten: another film may be adding its own.
  fs.appendFileSync(f, JSON.stringify({ id: ctx.store.id, opening }) + "\n");
}

function qaMarkdown(qa: Qa, id: string, fixed: Repair[]): string {
  return [
    `# QA: ${id}`,
    "",
    qa.passed ? "**Passed.**" : "**Blocking issues remain.**",
    "",
    ...qa.checks.map((c) => `- ${c.ok ? "✓" : c.severity === "block" ? "✗" : "!"} **${c.name}:** ${c.detail}`),
    ...(fixed.length ? ["", `## Put right before you saw it (${fixed.length})`, "", ...fixed.map((f) => `- ${mmss(f.atMs)}, shot ${f.shot} (${f.where}): ${f.problem} → ${f.fix}`)] : []),
    "",
  ].join("\n");
}

export const FINAL_FILES = ["final.mp4", "qa.json"];
/** What the final check approves: the film, or the Shorts themselves where there is no film. */
export const finalFiles = (store: VideoStore): string[] => {
  const n = onlyShorts(store);
  return n === null ? FINAL_FILES : ["qa.json", ...SHORT_NUMBERS.slice(0, n).flatMap((k) => [shortFile(k), `${shortDir(k)}/short-youtube.mp4`, `${shortDir(k)}/short-long.mp4`])];
};

/** Checkpoint C where there is no film: the finished Shorts are measured, then approve themselves or wait for you. */
export const shortsFinalStage: Stage = {
  name: "final",
  inputs: ({ store }) => finalFiles(store).filter((f) => f !== "qa.json"),
  outputs: ["qa.json", "qa.md"],
  prompts: [],
  configKeys: ["checkpoints"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.C ?? null),
  run: async (ctx) => {
    const { store, config } = ctx;
    const approval = store.state().approvals.C;
    if (approval && approval.hash === store.hashFiles(finalFiles(store))) return { status: "done", message: `approved ${approval.at.slice(0, 16)}` };
    const checks: Check[] = [];
    for (const n of SHORT_NUMBERS.slice(0, onlyShorts(store) ?? 0)) {
      for (const [cut, least, most] of [["youtube", 25, 60], ["long", 61, 92]] as const) {
        const file = store.path(`${shortDir(n)}/short-${cut}.mp4`);
        const add = (name: string, ok: boolean, detail: string, severity: "block" | "warn" = "block") => checks.push({ name: `Short ${n}, ${cut === "youtube" ? "YouTube" : "TikTok/Facebook"}: ${name}`, ok, detail, severity });
        const seconds = (await durationMs(file)) / 1000;
        add("length", seconds >= least && seconds <= most, `${seconds.toFixed(1)}s (${least} to ${most}s)`);
        const loud = await loudness(file);
        add("loudness", Math.abs(loud.lufs - config.voice.targetLufs) <= 2, `${loud.lufs.toFixed(1)} LUFS (target ${config.voice.targetLufs})`, "warn");
        add("true peak", loud.truePeak <= -1, `${loud.truePeak.toFixed(1)} dBTP (maximum −1)`, "warn");
        const { black, frozen } = frameIssues(await sampleFrames(file, 2), 2);
        const spans = (list: { start: number; end: number }[]) => list.map((b) => `${b.start.toFixed(1)}–${b.end.toFixed(1)}s`).join(", ") || "none";
        add("black frames", black.length === 0, spans(black));
        add("frozen picture", frozen.length === 0, spans(frozen));
      }
    }
    const qa: Qa = { passed: checks.every((c) => c.ok || c.severity === "warn"), checks };
    store.writeJson("qa.json", qa);
    store.writeText("qa.md", qaMarkdown(qa, store.id, []));
    // There is no stop at the script here, so whoever wants to read one gets to see the finished Shorts instead.
    if (config.checkpoints.C === "auto" && config.checkpoints.B === "auto" && qa.passed) {
      store.updateState((s) => {
        s.approvals.C = { at: new Date().toISOString(), mode: "auto", hash: store.hashFiles(finalFiles(store)), override: null, upload: config.publish.auto };
      });
      return { status: "done", message: "approved automatically: every check passed" };
    }
    const open = checks.filter((c) => !c.ok && c.severity === "block").length;
    const demo = store.root.endsWith("demo") ? " --demo" : "";
    return {
      status: "waiting",
      message:
        `${open ? `${open} check(s) failed: see qa.md. ` : "Every check that can block a Short passed. "}checkpoint C: watch the Shorts in ${path.join(path.relative(process.cwd(), store.dir) || ".", "shorts")}, ` +
        `then run: npm run pipe -- approve ${store.id}${demo}. To have them made again: npm run pipe -- shorts ${store.id} --again --note "what to change"${demo}`,
    };
  },
};

/** Checkpoint C: a film that passes every check approves itself, or you watch it and approve (`checkpoints.C`). */
export const finalStage: Stage = {
  name: "final",
  inputs: () => FINAL_FILES,
  outputs: [],
  prompts: [],
  configKeys: ["checkpoints"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.C ?? null),
  run: async (ctx) => {
    const qa = ctx.store.read("qa.json", QaSchema);
    const hash = ctx.store.hashFiles(FINAL_FILES);
    const approval = ctx.store.state().approvals.C;
    if (approval && approval.hash === hash) {
      fs.rmSync(ctx.store.path(PARTS), { recursive: true, force: true }); // as large as the film, and only there for repairs
      return { status: "done", message: `approved ${approval.at.slice(0, 16)}` };
    }
    if (ctx.config.checkpoints.C === "auto" && qa.passed) {
      ctx.store.updateState((s) => {
        s.approvals.C = { at: new Date().toISOString(), mode: "auto", hash, override: null, upload: ctx.config.publish.auto };
      });
      return { status: "done", message: "approved automatically: QA passed" };
    }
    const dir = path.relative(process.cwd(), ctx.store.dir) || ".";
    const { fixed } = repairLog(ctx);
    const open = qa.checks.filter((c) => !c.ok && c.severity === "block").length;
    return {
      status: "waiting",
      message:
        `${fixed.length ? `${fixed.length} problem(s) were put right. ` : ""}${open ? `${open} could not be, and need you: see qa.md. ` : "Every check that can block a film passed. "}` +
        `checkpoint C: watch ${path.join(dir, "final.mp4")} (QA report: ${path.join(dir, "qa.md")}), then run: ` +
        `npm run pipe -- approve ${ctx.store.id}${ctx.store.root.endsWith("demo") ? " --demo" : ""}. ` +
        `To fix something: npm run pipe -- rerun ${ctx.store.id} --from visualplan --note "01:42 show the 10-K page instead"`,
    };
  },
};
