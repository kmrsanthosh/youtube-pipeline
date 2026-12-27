// Stage 4: script. Paragraphs carry claim ids; the "what we cut" memo goes to checkpoint B.
import { wordCount } from "../checks/lint";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage } from "../core/runner";
import { bestOf, storyPanel } from "../core/story-panel";
import { DossierSchema, OutlineSchema, ScriptLlm, type Script } from "../schemas";
import { dossierForPrompt, formatNumber } from "./outline";

const SECOND =
  "Write the script. Another writer is telling the same plan straight. Tell yours as a hunt: the viewer finds things out in the order somebody did, or could have, is wrong for a while for good reasons, and always wants the next piece. Same facts, same rules.";

export const scriptStage: Stage = {
  name: "script",
  inputs: () => ["dossier.json", "outline.json"],
  outputs: ["script.draft.json"],
  prompts: ["script", "story-panel"],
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

    // Two drafts of the same plan, told differently; which one people would stay with is judged blind.
    const drafts = ctx.bible.kind === "documentary" ? ctx.config.script.drafts : 1;
    const write = (i: number) =>
      ctx.llm.json({
        role: "writer",
        label: i ? `script (draft ${i + 1})` : "script",
        system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
        input: [
          { type: "text", text: `Dossier:\n${dossierForPrompt(dossier)}` },
          { type: "text", text: `Outline:\n${JSON.stringify(outline, null, 2)}` },
          { type: "text", text: i ? SECOND : "Write the script." },
        ],
        output: { name: "script", schema: ScriptLlm },
      });
    const all = await Promise.all(Array.from({ length: drafts }, (_, i) => write(i)));
    const places = all.length > 1 ? await storyPanel(ctx.llm, ctx.root, "drafts", all.map((d) => d.paragraphs.map((p) => p.text).join("\n\n")), outline.workingTitle) : [1];
    const out = all[bestOf(places)]!;

    // Paragraph ids are ours, in order, whatever the model numbered.
    const paragraphs = out.paragraphs.map((p, i) => ({ ...p, id: `p${i + 1}` }));
    const script: Script = {
      paragraphs,
      cutMemo: out.cutMemo,
      wordCount: wordCount(paragraphs.map((p) => p.text).join(" ")),
      revision: 0,
    };
    ctx.store.writeJson("script.draft.json", script);
    return { status: "done", message: `${script.wordCount} words, ${paragraphs.length} paragraphs${all.length > 1 ? `; draft ${bestOf(places) + 1} of ${all.length} won blind` : ""}` };
  },
};
