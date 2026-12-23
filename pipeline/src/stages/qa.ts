// Stage 10: automatic QA on the rendered file, then checkpoint C (your final watch).
import fs from "node:fs";
import path from "node:path";
import { mmss, reviewPicture } from "../checks/picture";
import { checkMix, type TimedShot } from "../checks/visual";
import { stopsTheRun } from "../core/llm-call";
import type { RenderProps } from "../../render/types";
import { heldTooLong } from "../direct";
import { durationMs, frameIssues, loudness, sampleFrames } from "../core/media";
import type { Stage, StageContext } from "../core/runner";
import { LedgerSchema, QaSchema, TimingsSchema, type Qa, type Shot } from "../schemas";

const OPENINGS = ["data", "openings.jsonl"];

type Check = Qa["checks"][number];

export const qaStage: Stage = {
  name: "qa",
  inputs: () => ["final.mp4", "render/props.json", "shots.json", "voice/timings.json", "assets/ledger.json", "voice/ledger.json"],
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
    const ledger = [...store.read("assets/ledger.json", LedgerSchema).entries, ...store.read("voice/ledger.json", LedgerSchema).entries];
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
    const { black, frozen } = frameIssues(await sampleFrames(file, 2), 2);
    add("black frames", black.length === 0, black.length ? black.map((b) => `${b.start.toFixed(1)}–${b.end.toFixed(1)}s`).join(", ") : "none");
    add("frozen picture", frozen.length === 0, frozen.length ? frozen.map((b) => `${b.start.toFixed(1)}s for ${(b.end - b.start).toFixed(1)}s`).join(", ") : "none over 10s", "warn");

    if (!shots && store.has("shots.json")) add("pictures", false, "the film has no shots: only a desk and a voice");

    // Visual mix on the real timings.
    if (shots) {
    const mix = checkMix(shots, config.visuals);
    const held = heldTooLong(cut!.shots, cut!.fps);
    add("pictures keep moving", held.length === 0, held.length ? `nothing new for a while in ${held.map((h) => `${h.id} (${h.seconds.toFixed(1)}s at ${mmss(h.atMs)})`).join(", ")}` : "every shot develops or ends", "warn");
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

    // The picture itself: a vision model looks at one frame of every shot.
    if (config.qa.visionCheck && store.has("render/props.json")) {
      const props = store.readJson<{ fps: number; shots: Parameters<typeof reviewPicture>[2] }>("render/props.json");
      if (props.shots?.length) {
        try {
          const pic = await reviewPicture(ctx, file, props.shots, props.fps, timings.words);
          for (const p of pic.problems) add(`picture at ${mmss(p.atMs)}`, false, `${p.type} shot ${p.shot}: ${p.problem} (frame: ${p.frame})`, p.severity);
          const blocks = pic.problems.filter((p) => p.severity === "block").length;
          add("picture check", blocks === 0 && !pic.missed.length, `${pic.looked} of ${pic.looked + pic.missed.length} shots looked at: ${pic.missed.length ? `not ${pic.missed.join(", ")}; ` : ""}${pic.problems.length ? `${blocks} to fix, ${pic.problems.length - blocks} worth a look` : "nothing to fix"}; frames in qa/frames/`, "warn");
        } catch (e) {
          if (stopsTheRun(e)) throw e; // resumes from the frames already reviewed
          add("picture check", false, `couldn't run: ${(e as Error).message.slice(0, 300)}`, "warn");
        }
      }
    }

    const qa: Qa = { passed: checks.every((c) => c.ok || c.severity === "warn"), checks };
    store.writeJson("qa.json", qa);
    store.writeText("qa.md", qaMarkdown(qa, store.id));
    const blocks = checks.filter((c) => !c.ok && c.severity === "block").length;
    const warns = checks.filter((c) => !c.ok && c.severity === "warn").length;
    return { status: "done", message: blocks ? `${blocks} blocking issue(s), ${warns} warning(s)` : `passed${warns ? ` with ${warns} warning(s)` : ""}` };
  },
};

function readOpenings(ctx: StageContext): { id: string; opening: string }[] {
  const f = path.join(ctx.dataRoot, ...OPENINGS);
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).slice(-30);
}

function recordOpening(ctx: StageContext, opening: string) {
  const f = path.join(ctx.dataRoot, ...OPENINGS);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const rows = readOpenings(ctx).filter((o) => o.id !== ctx.store.id);
  rows.push({ id: ctx.store.id, opening });
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

function qaMarkdown(qa: Qa, id: string): string {
  return [
    `# QA: ${id}`,
    "",
    qa.passed ? "**Passed.**" : "**Blocking issues remain.**",
    "",
    ...qa.checks.map((c) => `- ${c.ok ? "✓" : c.severity === "block" ? "✗" : "!"} **${c.name}:** ${c.detail}`),
    "",
  ].join("\n");
}

export const FINAL_FILES = ["final.mp4", "qa.json"];

/** Checkpoint C: watch final.mp4, then approve (or rerun a stage with a note). */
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
    if (approval && approval.hash === hash) return { status: "done", message: `approved ${approval.at.slice(0, 16)}` };
    if (ctx.config.checkpoints.C === "auto" && qa.passed) {
      ctx.store.updateState((s) => {
        s.approvals.C = { at: new Date().toISOString(), mode: "auto", hash, override: null };
      });
      return { status: "done", message: "approved automatically: QA passed" };
    }
    const dir = path.relative(process.cwd(), ctx.store.dir) || ".";
    return {
      status: "waiting",
      message:
        `checkpoint C: watch ${path.join(dir, "final.mp4")} (QA report: ${path.join(dir, "qa.md")}), then run: ` +
        `npm run pipe -- approve ${ctx.store.id}${ctx.store.root.endsWith("demo") ? " --demo" : ""}. ` +
        `To fix something: npm run pipe -- rerun ${ctx.store.id} --from visualplan --note "01:42 show the 10-K page instead"`,
    };
  },
};
