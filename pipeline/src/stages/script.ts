// Stage 4: script. Paragraphs carry claim ids; the "what we cut" memo goes to checkpoint B.
import { wordCount } from "../checks/lint";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage } from "../core/runner";
import { DossierSchema, OutlineSchema, ScriptLlm, type Script } from "../schemas";
import { dossierForPrompt, formatNumber } from "./outline";

export const scriptStage: Stage = {
  name: "script",
  inputs: () => ["dossier.json", "outline.json"],
  outputs: ["script.draft.json"],
  prompts: ["script"],
  configKeys: ["script"],
  run: async (ctx) => {
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const notes = ctx.notesFor("script");
    const prompt = loadPrompt(ctx.root, "script", {
      minWords: ctx.config.script.minWords,
      maxWords: ctx.config.script.maxWords,
      insightResult: formatNumber(outline.computedInsight.result),
      insightUnit: outline.computedInsight.resultUnit,
      notes: notes.length ? `Editor's notes on the last draft:\n${notes.map((n) => `- ${n}`).join("\n")}` : "",
    });

    const out = await ctx.llm.json({
      role: "writer",
      label: "script",
      system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
      input: [
        { type: "text", text: `Dossier:\n${dossierForPrompt(dossier)}` },
        { type: "text", text: `Outline:\n${JSON.stringify(outline, null, 2)}` },
        { type: "text", text: "Write the script." },
      ],
      output: { name: "script", schema: ScriptLlm },
    });

    // Paragraph ids are ours, in order, whatever the model numbered.
    const paragraphs = out.paragraphs.map((p, i) => ({ ...p, id: `p${i + 1}` }));
    const script: Script = {
      paragraphs,
      cutMemo: out.cutMemo,
      wordCount: wordCount(paragraphs.map((p) => p.text).join(" ")),
      revision: 0,
    };
    ctx.store.writeJson("script.draft.json", script);
    return { status: "done", message: `${script.wordCount} words, ${paragraphs.length} paragraphs` };
  },
};
