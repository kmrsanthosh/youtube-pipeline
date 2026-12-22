// Stage 4b: the editor pass. Rewrites the accurate-but-flat draft in the narrator's voice, with
// varied rhythm and a little dry humor, and removes machine-writing tells. Facts can't change:
// a paragraph that gains an untraceable number goes back to the draft. The fact check runs after.
import { wordCount } from "../checks/lint";
import { untracedNumbers } from "../checks/numbers";
import { styleIssues, styleReport } from "../checks/style";
import { log } from "../core/log";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage } from "../core/runner";
import { DossierSchema, OutlineSchema, RevisedParagraphsLlm, ScriptSchema, TableReadLlm, type Paragraph, type Script } from "../schemas";

export const editorStage: Stage = {
  name: "editor",
  inputs: () => ["dossier.json", "outline.json", "script.draft.json"],
  outputs: ["script.voiced.json"],
  prompts: ["editor", "table-read"],
  run: async (ctx) => {
    const draft = ctx.store.read("script.draft.json", ScriptSchema);
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const byId = new Map(dossier.claims.map((c) => [c.id, c]));
    const before = styleIssues(draft.paragraphs, ctx.bible.ai_tells.phrases, ctx.bible.ai_tells.notXbutY);
    const minutes = draft.wordCount / 155;

    const prompt = loadPrompt(ctx.root, "editor", {
      jokeCount: Math.max(1, Math.round(minutes / 1.25)),
      styleReport: styleReport(before),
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
              .map((p) => `[${p.id}] beat ${p.beat}\nClaims: ${p.claims.map((c) => `${c}: ${byId.get(c)?.text ?? "?"}`).join(" | ") || "none"}\n${p.text}`)
              .join("\n\n"),
        },
        { type: "text", text: "Rewrite the script." },
      ],
      output: { name: "revised_paragraphs", schema: RevisedParagraphsLlm },
    });

    // Safety net: keep structure from the draft, and refuse any rewrite that adds an untraceable number.
    const extra = [outline.computedInsight.result, Math.round(outline.computedInsight.result), ...outline.computedInsight.inputs.map((i) => i.value)];
    let reverted = 0;
    const accept = (from: Paragraph[], proposed: Paragraph[]): Paragraph[] => {
      const revised = new Map(proposed.map((p) => [p.id, p]));
      return from.map((d) => {
        const r = revised.get(d.id);
        if (!r || !r.text.trim()) return d;
        const claims = r.claims.filter((c) => d.claims.includes(c));
        const cited = claims.map((c) => byId.get(c)).filter((c) => c !== undefined);
        const newMissing = untracedNumbers(r.text, cited, extra);
        const oldMissing = untracedNumbers(d.text, d.claims.map((c) => byId.get(c)).filter((c) => c !== undefined), extra);
        if (newMissing.some((n) => !oldMissing.includes(n))) {
          log.warn(`editor: ${d.id} kept as drafted (the rewrite added ${newMissing.join(", ")}, which no cited claim supports)`);
          reverted++;
          return d;
        }
        return { ...d, text: r.text.trim(), claims, visualOnly: r.visualOnly };
      });
    };
    let paragraphs = accept(draft.paragraphs, out.paragraphs);

    // The table read: the same model, now as a viewer who hasn't seen the research, says where it
    // lost interest; only those paragraphs are revised, under the same safety net.
    let notes: { paragraph: string; problem: string; note: string }[] = [];
    if (ctx.bible.kind === "documentary") {
      const read = await ctx.llm.json({
        role: "editor",
        label: "editor.table-read",
        system: channelBrief(ctx.bible) + "\n\n" + loadPrompt(ctx.root, "table-read").text,
        input: [{ type: "text", text: `Title: ${outline.workingTitle}\n\n${paragraphs.map((p) => `[${p.id}] ${p.text}`).join("\n\n")}` }],
        output: { name: "table_read", schema: TableReadLlm },
      });
      notes = read.notes.filter((n) => paragraphs.some((p) => p.id === n.paragraph)).slice(0, Math.max(2, Math.ceil(paragraphs.length / 3)));
      if (notes.length) {
        const flagged = new Set(notes.map((n) => n.paragraph));
        const fix = await ctx.llm.json({
          role: "editor",
          label: "editor.after-read",
          system,
          input: [
            { type: "text", text: `The script as it stands (each paragraph with the claims it may use):\n\n${paragraphs.map((p) => `[${p.id}] beat ${p.beat}\nClaims: ${p.claims.map((c) => `${c}: ${byId.get(c)?.text ?? "?"}`).join(" | ") || "none"}\n${p.text}`).join("\n\n")}` },
            { type: "text", text: `Notes from the table read:\n${notes.map((n) => `- [${n.paragraph}] ${n.problem}: ${n.note}`).join("\n")}\n\nRevise only the paragraphs named in the notes, and return only those.` },
          ],
          output: { name: "revised_paragraphs", schema: RevisedParagraphsLlm },
        });
        paragraphs = accept(paragraphs, fix.paragraphs.filter((p) => flagged.has(p.id)));
      }
    }

    const voiced: Script = {
      ...draft,
      paragraphs,
      wordCount: wordCount(paragraphs.map((p) => p.text).join(" ")),
      revision: draft.revision + 1,
    };
    const after = styleIssues(paragraphs, ctx.bible.ai_tells.phrases, ctx.bible.ai_tells.notXbutY);
    ctx.store.writeJson("script.voiced.json", voiced);
    ctx.store.writeJson("editor-report.json", { before, after, reverted, tableRead: notes });
    return {
      status: "done",
      message: `machine-writing flags ${before.length} → ${after.length}${notes.length ? `; ${notes.length} table-read note(s) worked in` : ""}${reverted ? `; ${reverted} paragraph(s) kept as drafted` : ""}`,
    };
  },
};
