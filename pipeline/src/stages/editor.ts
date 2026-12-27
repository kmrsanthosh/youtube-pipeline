// Stage 4b: the editor pass. Rewrites the accurate-but-flat draft in the narrator's voice, with
// varied rhythm and a little dry humor, and removes machine-writing tells. Facts can't change:
// a paragraph that gains an untraceable number goes back to the draft. The fact check runs after.
import { insightClaims } from "../checks/insight";
import { wordCount } from "../checks/lint";
import { untracedNumbers } from "../checks/numbers";
import { paceIssues } from "../checks/pace";
import { styleIssues, styleReport } from "../checks/style";
import { log } from "../core/log";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage } from "../core/runner";
import { DossierSchema, OutlineSchema, RevisedParagraphsLlm, ScriptSchema, type Paragraph, type Script } from "../schemas";
import { keepWatching, type HoldReport } from "./hold";

const TRIM_ROUNDS = 2;
const countWords = (ps: { text: string }[]) => wordCount(ps.map((p) => p.text).join(" "));

/** How far a long script must come down, and each paragraph's share. It aims a little under the limit, so a later correction has room. */
export function trimPlan(paragraphs: Pick<Paragraph, "id" | "text">[], maxWords: number) {
  const words = countWords(paragraphs);
  const aim = Math.floor(maxWords * 0.97);
  const shares = paragraphs.map((p) => `- ${p.id}: ${wordCount(p.text)} words now, about ${Math.round((wordCount(p.text) * aim) / words)}`).join("\n");
  return { words, aim, cut: words - aim, shares };
}

export const editorStage: Stage = {
  name: "editor",
  inputs: () => ["dossier.json", "outline.json", "script.draft.json"],
  outputs: ["script.voiced.json"],
  prompts: ["editor", "viewer-check", "hold-fix", "openings", "story-panel", "script-trim"],
  configKeys: ["script"],
  run: async (ctx) => {
    const draft = ctx.store.read("script.draft.json", ScriptSchema);
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const byId = new Map(dossier.claims.map((c) => [c.id, c]));
    const { maxWords } = ctx.config.script;
    const before = styleIssues(draft.paragraphs, ctx.bible.ai_tells.phrases, ctx.bible.ai_tells.notXbutY);

    const prompt = loadPrompt(ctx.root, "editor", {
      styleReport: styleReport([...before, ...paceIssues(draft.paragraphs)]),
      words: countWords(draft.paragraphs),
      maxWords,
    });
    const humor = ctx.bible.humor;
    const system =
        channelBrief(ctx.bible) +
        (humor.style ? `\n\n## Humor\n${humor.style}\n${humor.frequency}\n${humor.rules.map((r) => `- ${r}`).join("\n")}\n\nExamples of the tone (not to reuse):\n${humor.examples.map((e) => `- ${e}`).join("\n")}` : "") +
        `\n\n## Machine-writing tells to remove\n${ctx.bible.ai_tells.phrases.map((p) => `"${p}"`).join(", ")}; the "it's not X, it's Y" construction; rule-of-three lists; even sentence lengths; dashes everywhere; rhetorical questions; tidy summary sentences.` +
        "\n\n" +
        prompt.text;
    const out = await ctx.llm.json({
      role: "editor",
      label: "editor",
      system,
      input: [
        { type: "text", text: `Thesis: ${outline.angles[outline.chosenAngle]?.thesis ?? ""}\nHook: ${outline.angles[outline.chosenAngle]?.hook ?? ""}` },
        {
          type: "text",
          text:
            "Draft (each paragraph with the claims it may use):\n\n" +
            draft.paragraphs
              .map((p) => `[${p.id}] beat ${p.beat}${p.hold ? " (hold: silence after it)" : ""}\nClaims: ${p.claims.map((c) => `${c}: ${byId.get(c)?.text ?? "?"}`).join(" | ") || "none"}\n${p.text}`)
              .join("\n\n"),
        },
        { type: "text", text: "Rewrite the script." },
      ],
      output: { name: "revised_paragraphs", schema: RevisedParagraphsLlm },
    });

    // Safety net: keep structure from the draft, and refuse any rewrite that adds an untraceable number.
    const ci = outline.computedInsight;
    const points = dossier.dataSeries.flatMap((s) => s.points.map((p) => ({ text: `${s.title} ${p.x}`, quote: "", value: p.y, unit: s.unit })));
    const own = [...insightClaims(ci), ...ci.inputs.flatMap((i) => (i.claim && byId.has(i.claim) ? [byId.get(i.claim)!] : [])), ...(ci.inputs.some((i) => i.series) ? points : [])];
    let reverted = 0;
    const accept = (from: Paragraph[], proposed: Paragraph[]): Paragraph[] => {
      const revised = new Map(proposed.map((p) => [p.id, p]));
      return from.map((d) => {
        const r = revised.get(d.id);
        if (!r || !r.text.trim()) return d;
        const claims = r.claims.filter((c) => d.claims.includes(c));
        const cited = claims.map((c) => byId.get(c)).filter((c) => c !== undefined);
        const newMissing = untracedNumbers(r.text, [...cited, ...own]);
        const oldMissing = untracedNumbers(d.text, [...d.claims.map((c) => byId.get(c)).filter((c) => c !== undefined), ...own]);
        if (newMissing.some((n) => !oldMissing.includes(n))) {
          log.warn(`editor: ${d.id} kept as drafted (the rewrite added ${newMissing.join(", ")}, which no cited claim supports)`);
          reverted++;
          return d;
        }
        return { ...d, text: r.text.trim(), claims, visualOnly: r.visualOnly, hold: r.hold === true };
      });
    };
    let paragraphs = accept(draft.paragraphs, out.paragraphs);

    // Would people stay? Scored as a viewer, rewritten where it sags, and kept only when it wins blind (stages/hold.ts).
    let hold: HoldReport | null = null;
    if (ctx.bible.kind === "documentary" && ctx.config.script.holdRounds > 0) {
      const sound = (p: Paragraph) => untracedNumbers(p.text, [...p.claims.map((c) => byId.get(c)).filter((c) => c !== undefined), ...own]).length === 0;
      ({ paragraphs, report: hold } = await keepWatching(ctx, paragraphs, { title: outline.workingTitle, system, claims: dossier.claims, sound }));
    }

    // Clearer usually means longer, so the limit is enforced here and not left to the prompt.
    const long = countWords(paragraphs);
    for (let round = 1; round <= TRIM_ROUNDS && countWords(paragraphs) > maxWords; round++) {
      const plan = trimPlan(paragraphs, maxWords);
      log.info(`editor: ${plan.words} words, over the limit of ${maxWords}; trimming (${round} of ${TRIM_ROUNDS})`);
      const trim = await ctx.llm.json({
        role: "editor",
        label: `editor.trim r${round}`,
        system: channelBrief(ctx.bible) + "\n\n" + loadPrompt(ctx.root, "script-trim", { ...plan, maxWords }).text,
        input: [
          { type: "text", text: paragraphs.map((p) => `[${p.id}] beat ${p.beat}\nClaims: ${p.claims.map((c) => `${c}: ${byId.get(c)?.text ?? "?"}`).join(" | ") || "none"}\n${p.text}`).join("\n\n") },
          { type: "text", text: "Trim the script." },
        ],
        output: { name: "revised_paragraphs", schema: RevisedParagraphsLlm },
      });
      const now = new Map(paragraphs.map((p) => [p.id, wordCount(p.text)]));
      paragraphs = accept(paragraphs, trim.paragraphs.filter((p) => wordCount(p.text) < (now.get(p.id) ?? 0)));
    }
    const finalWords = countWords(paragraphs);
    if (finalWords > maxWords) log.warn(`editor: still ${finalWords} words after trimming (limit ${maxWords}); shorten it at checkpoint B`);

    // An opening from the contest may have more or fewer paragraphs than the one it replaced.
    if (paragraphs.some((p) => p.id.startsWith("o"))) paragraphs = paragraphs.map((p, i) => ({ ...p, id: `p${i + 1}` }));
    const voiced: Script = {
      ...draft,
      paragraphs,
      wordCount: finalWords,
      revision: draft.revision + 1,
    };
    const after = styleIssues(paragraphs, ctx.bible.ai_tells.phrases, ctx.bible.ai_tells.notXbutY);
    ctx.store.writeJson("script.voiced.json", voiced);
    ctx.store.writeJson("editor-report.json", { before, after, reverted, hold });
    return {
      status: "done",
      message: `${finalWords} words${finalWords < long ? ` (trimmed from ${long})` : ""}; machine-writing flags ${before.length} → ${after.length}${hold ? `; ${hold.rounds.filter((r) => r.kept).length} rewrite(s) won blind; opening: ${hold.opening}` : ""}${reverted ? `; ${reverted} paragraph(s) kept as drafted` : ""}`,
    };
  },
};
