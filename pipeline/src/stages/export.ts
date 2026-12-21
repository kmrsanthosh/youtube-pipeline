// After approval: the hand-off files for Phase 1, when you assemble the first videos yourself,
// and the channel history that the rotation and similarity checks read.
import path from "node:path";
import type { Stage } from "../core/runner";
import { DossierSchema, OutlineSchema, ScriptSchema } from "../schemas";
import { APPROVAL_FILES } from "./review";

export const exportStage: Stage = {
  name: "export",
  inputs: () => ["dossier.json", "outline.json", ...APPROVAL_FILES],
  outputs: ["outputs/narration.md", "outputs/narration.txt", "outputs/sources.md"],
  prompts: [],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.B ?? null),
  run: async (ctx) => {
    const { store } = ctx;
    const script = store.read("script.json", ScriptSchema);
    const outline = store.read("outline.json", OutlineSchema);
    const dossier = store.read("dossier.json", DossierSchema);
    const approval = store.state().approvals.B;
    if (!approval) throw new Error("export needs checkpoint B approval");

    // Narration: plain text for the voice step, and a reading copy with beat headings.
    store.writeText("outputs/narration.txt", script.paragraphs.map((p) => p.text).join("\n\n") + "\n");
    const md: string[] = [`# ${outline.workingTitle}`, ""];
    let beat = -1;
    for (const p of script.paragraphs) {
      if (p.beat !== beat) {
        beat = p.beat;
        const b = outline.beats[beat];
        if (b) md.push(`## ${b.title}`, "");
      }
      md.push(p.text, "");
    }
    store.writeText("outputs/narration.md", md.join("\n"));
    store.writeText("outputs/teleprompter.html", teleprompter(outline.workingTitle, script.paragraphs.map((p) => p.text)));

    // Sources actually used by the approved script, ready for the video description.
    const used = new Set(script.paragraphs.flatMap((p) => p.claims));
    const sourceIds = new Set(dossier.claims.filter((c) => used.has(c.id)).map((c) => c.source));
    const sources = dossier.sources.filter((s) => sourceIds.has(s.id));
    const series = dossier.dataSeries;
    const chapters = outline.chapters.map((c) => `- ${c.title}`);
    store.writeText(
      "outputs/sources.md",
      [
        `## Sources`,
        ...sources.map((s) => `- ${s.title}, ${s.publisher}: ${s.url}`),
        ...(series.length ? ["", "## Data", ...series.map((s) => `- ${s.title}: ${s.source}`)] : []),
        "",
        "## Chapters (add timestamps after editing)",
        ...chapters,
        "",
      ].join("\n"),
    );

    const narrationFile = path.join("videos", store.id, "outputs", "narration.txt").replace(/\\/g, "/");
    ctx.appendHistory({
      id: store.id,
      topic: store.state().topic,
      structure: outline.structure,
      titleShape: outline.titleShape,
      title: outline.workingTitle,
      approvedAt: approval.at,
      scriptFile: narrationFile,
    });
    return { status: "done", message: `wrote outputs/ (${sources.length} sources cited)` };
  },
};

/** A large-type page to read from when you record the narration yourself. Space to scroll. */
function teleprompter(title: string, paragraphs: string[]): string {
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Teleprompter: ${esc(title)}</title>
<style>body{margin:0;background:#111;color:#f2efe8;font:52px/1.5 Georgia,serif}main{max-width:1100px;margin:0 auto;padding:40vh 40px}
p{margin:0 0 1.2em}p:nth-child(odd){color:#fff}.hint{position:fixed;top:10px;left:16px;font:16px system-ui;color:#888}</style></head>
<body><div class="hint">Read it in one take; pauses between paragraphs are fine. The audio is used as recorded, so if you fluff a line, trim it out in an audio editor or record that take again. Space or ↓ scrolls.</div>
<main>${paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</main>
<script>addEventListener("keydown",e=>{if(e.key===" "||e.key==="ArrowDown"){e.preventDefault();scrollBy({top:innerHeight*0.35,behavior:"smooth"})}})</script></body></html>`;
}
