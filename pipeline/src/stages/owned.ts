// Stage 14: owned outputs. The research is the expensive part, so it also becomes a newsletter
// issue (you edit and send it), a written guide on your own site, and the Facebook caption.
// The newsletter cites claims; code checks its numbers and turns the citations into source links.
import fs from "node:fs";
import path from "node:path";
import { insightClaims } from "../checks/insight";
import { untracedNumbers } from "../checks/numbers";
import { sentences } from "../checks/style";
import { disclosure, disclosureKeys } from "../core/disclosure";
import { log } from "../core/log";
import { durationMs, ffmpeg } from "../core/media";
import { seoHead, writeSitemap, type PageSeo } from "../checks/seo-page";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext } from "../core/runner";
import {
  DossierSchema,
  OutlineSchema,
  OwnedLlm,
  PackageSchema,
  PublishRecordSchema,
  ScriptSchema,
  type Dossier,
  type Outline,
  type Package,
  type Script,
} from "../schemas";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const ownedStage: Stage = {
  name: "owned",
  inputs: () => ["dossier.json", "outline.json", "script.json", "package/package.json"],
  outputs: ["owned/newsletter.md", "owned/facebook.txt", "owned/disclosures.md"],
  prompts: ["owned"],
  configKeys: ["links"],
  run: async (ctx) => {
    const { store, bible } = ctx;
    const dossier = store.read("dossier.json", DossierSchema);
    const outline = store.read("outline.json", OutlineSchema);
    const script = store.read("script.json", ScriptSchema);
    const pkg = store.read("package/package.json", PackageSchema);

    const context = [
      `Title: ${pkg.chosen[0]}`,
      `Thesis: ${outline.angles[outline.chosenAngle]?.thesis ?? ""}`,
      `Computed insight: ${outline.computedInsight.question} = ${outline.computedInsight.result.toFixed(1)} ${outline.computedInsight.resultUnit} (${outline.computedInsight.expression})`,
      `What we cut:\n${script.cutMemo.map((m) => `- ${m.item}: ${m.reason}`).join("\n")}`,
      `Claims (id | kind | text):\n${dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.text}`).join("\n")}`,
    ].join("\n\n");
    const prompt = loadPrompt(ctx.root, "owned", { context });
    const out = await ctx.llm.json({
      role: "repurposer",
      label: "owned",
      system: channelBrief(bible) + "\n\n" + prompt.text,
      input: [{ type: "text", text: "Write the newsletter issue and the caption." }],
      output: { name: "owned", schema: OwnedLlm },
    });

    // Every number in the newsletter must trace to the claims its sentence cites.
    const byId = new Map(dossier.claims.map((c) => [c.id, c]));
    const own = insightClaims(outline.computedInsight);
    const problems: string[] = [];
    for (const s of sentences(out.newsletter.body.replace(/\n+/g, " "))) {
      const ids = [...s.matchAll(/\[([c\d,\s]+)\]/g)].flatMap((m) => m[1]!.split(/[,\s]+/).filter(Boolean));
      const text = s.replace(/\[[c\d,\s]+\]/g, "");
      const missing = untracedNumbers(text, [...ids.map((i) => byId.get(i)).filter((c) => c !== undefined), ...own]);
      if (missing.length) problems.push(`"${text.trim().slice(0, 90)}…": ${missing.join(", ")} not in its cited claims`);
    }
    for (const p of problems) log.warn(`newsletter: ${p}`);

    store.writeText("owned/newsletter.md", newsletterMarkdown(out.newsletter, dossier, disclosure(bible, "newsletter_footer", store.state()), problems));
    store.writeText("owned/facebook.txt", out.facebookCaption.trim() + (bible.disclosure.facebook ? `\n\n${bible.disclosure.facebook}` : "") + "\n");
    store.writeText(
      "owned/disclosures.md",
      ["# AI disclosure lines", "", ...disclosureKeys(bible).map((k) => `- **${k.replace(/_/g, " ")}:** ${disclosure(bible, k, store.state())}`), ""].join("\n"),
    );
    if (bible.kind === "tutorial" && store.has("codified.json")) {
      await writeTutorialGuide(ctx, dossier, script, pkg);
      store.writeText("owned/linkedin.txt", out.facebookCaption.trim().replace(/#\w+\s*/g, "").trim() + (bible.disclosure.linkedin ? `\n\n${bible.disclosure.linkedin}` : "") + "\n");
    } else {
      await writeGuide(ctx, dossier, outline, script, pkg);
    }
    return { status: "done", message: `newsletter "${out.newsletter.subject}"${problems.length ? ` (${problems.length} number warning(s))` : ""}; written guide in site/${store.id}/` };
  },
};

function newsletterMarkdown(n: { subject: string; preview: string; body: string }, d: Dossier, footer: string, problems: string[]): string {
  // [c4, c9] -> numbered footnotes linking the sources, in order of first use.
  const order: string[] = [];
  const body = n.body.replace(/\s*\[([c\d,\s]+)\]/g, (_, ids: string) => {
    const srcs = [...new Set(ids.split(/[,\s]+/).filter(Boolean).map((id) => d.claims.find((c) => c.id === id)?.source).filter((s): s is string => !!s))];
    return srcs
      .map((s) => {
        if (!order.includes(s)) order.push(s);
        return `<sup>[${order.indexOf(s) + 1}]</sup>`;
      })
      .join("");
  });
  const notes = order.map((sid, i) => {
    const s = d.sources.find((x) => x.id === sid)!;
    return `${i + 1}. [${s.title}](${s.url}), ${s.publisher}`;
  });
  return [
    ...(problems.length ? ["<!-- CHECK BEFORE SENDING: numbers the code couldn't trace to a cited claim:", ...problems.map((p) => `  - ${p}`), "-->", ""] : []),
    `**Subject:** ${n.subject}`,
    `**Preview:** ${n.preview}`,
    "",
    "---",
    "",
    body.trim(),
    "",
    "---",
    "",
    "**Sources**",
    "",
    ...notes,
    "",
    `*${footer}*`,
    "",
  ].join("\n");
}

/** A static guide page: the research behind the video, readable and citable without the video. */
async function writeGuide(ctx: StageContext, d: Dossier, o: Outline, s: Script, pkg: Package) {
  const { store } = ctx;
  const dir = path.join(ctx.dataRoot, "site", store.id);
  fs.mkdirSync(dir, { recursive: true });
  // The computed-insight chart, as a still from the video (the first chart or 3D shot).
  let chart = "";
  try {
    const props = store.readJson<{ fps: number; shots: { startFrame: number; durationInFrames: number; data: { type: string } }[] }>("render/props.json");
    const shot = props.shots.find((x) => x.data.type === "chart") ?? props.shots.find((x) => x.data.type === "scene3d");
    if (shot) {
      const at = (shot.startFrame + shot.durationInFrames - 20) / props.fps;
      await ffmpeg(["-ss", at.toFixed(2), "-i", store.path("final.mp4"), "-frames:v", "1", "-c:v", "png", path.join(dir, "chart.png")]);
      chart = "chart.png";
    }
  } catch (e) {
    log.warn(`guide: no chart image (${(e as Error).message})`);
  }
  const pub = store.has("publish.json") ? PublishRecordSchema.parse(store.readJson("publish.json")) : null;
  const used = new Set(s.paragraphs.flatMap((p) => p.claims));
  const keyClaims = d.claims.filter((c) => used.has(c.id));
  const src = (id: string) => d.sources.find((x) => x.id === id);
  const title = pkg.chosen[0] ?? o.workingTitle;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}: sources, timeline and charts</title>
${seoHead(await pageSeo(ctx, title, pkg, chart || null))}
<style>
  body { margin:0; background:#EFE8DB; color:#1C1B19; font:18px/1.6 Georgia, "Newsreader", serif; }
  main { max-width: 760px; margin: 0 auto; padding: 40px 22px 80px; }
  h1 { font-size: 38px; line-height: 1.15; margin: 0 0 12px; }
  h2 { font: 600 14px/1 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color:#615C54; margin: 44px 0 14px; }
  .lede { font-size: 21px; } .meta { font: 14px system-ui, sans-serif; color:#615C54; }
  .video { position: relative; padding-top: 56.25%; margin: 24px 0; background:#E2D8C6; }
  .video iframe { position:absolute; inset:0; width:100%; height:100%; border:0; }
  img { max-width:100%; border-radius:4px; box-shadow: 0 10px 26px rgba(60,45,25,.18); }
  blockquote { margin: 8px 0 20px; padding: 10px 16px; background:#FBF8F2; border-left: 3px solid #C2410C; }
  .cite { font: 14px system-ui, sans-serif; color:#615C54; }
  ol.timeline { padding-left: 20px; } ol.timeline li { margin-bottom: 8px; }
  a { color:#64819A; }
</style></head><body><main>
<p class="meta">A written companion to the video</p>
<h1>${esc(title)}</h1>
<p class="lede">${esc(d.summary)}</p>
${pub ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(pub.videoId)}" title="${esc(title)}" allowfullscreen></iframe></div>` : ""}
<h2>The number at the centre</h2>
<p>${esc(o.computedInsight.question)} <strong>${esc(o.computedInsight.result.toFixed(1))} ${esc(o.computedInsight.resultUnit)}</strong>, worked out as <code>${esc(o.computedInsight.expression)}</code> from: ${o.computedInsight.inputs.map((i) => `${esc(i.name)} = ${i.value}`).join(", ")}.</p>
${chart ? `<p><img src="${chart}" alt="${esc(o.computedInsight.chartIdea)}"></p>` : ""}
<h2>Timeline</h2>
<ol class="timeline">${d.timeline.map((t) => `<li><strong>${esc(t.date)}</strong>: ${esc(t.event)}</li>`).join("")}</ol>
<h2>The evidence</h2>
${keyClaims
  .map((c) => {
    const s = src(c.source);
    return `<p>${esc(c.text)}</p><blockquote>“${esc(c.quote)}”<div class="cite">${s ? `<a href="${esc(s.url)}">${esc(s.title)}</a>, ${esc(s.publisher)}, retrieved ${esc(s.retrieved)}` : ""}</div></blockquote>`;
  })
  .join("\n")}
<h2>What didn't make the video</h2>
<ul>${s.cutMemo.map((m) => `<li><strong>${esc(m.item)}</strong>: ${esc(m.reason)}</li>`).join("")}</ul>
<h2>All sources</h2>
<ul>${d.sources.map((x) => `<li><a href="${esc(x.url)}">${esc(x.title)}</a>, ${esc(x.publisher)} (${x.kind})</li>`).join("")}</ul>
<p class="meta">${esc(disclosure(ctx.bible, "newsletter_footer", ctx.store.state()))}</p>
</main></body></html>
`;
  fs.writeFileSync(path.join(dir, "index.html"), html);
  writeSitemap(path.join(ctx.dataRoot, "site"), ctx.config.links.site);
}

export { writeGuide };

/** The page's search tags; with the video's own details once it's published. */
async function pageSeo(ctx: StageContext, title: string, pkg: Package, image: string | null): Promise<PageSeo> {
  const { store } = ctx;
  const pub = store.has("publish.json") ? PublishRecordSchema.parse(store.readJson("publish.json")) : null;
  const firstLine = pkg.description.split("\n").find((l) => l.trim() && !/affiliate/i.test(l)) ?? title;
  return {
    title,
    description: firstLine,
    site: ctx.config.links.site,
    id: store.id,
    image,
    channel: ctx.bible.name,
    createdAt: store.state().createdAt,
    video: pub ? { videoId: pub.videoId, publishAt: pub.publishAt, title: pub.title, description: pkg.description, durationSec: (await durationMs(store.path("final.mp4"))) / 1000, chapters: pkg.chapters } : null,
  };
}

/**
 * The tutorial's written guide: each step with its screenshot from the recorded run, what failed,
 * and a downloadable prompt pack of everything typed in the run (secrets excluded).
 */
async function writeTutorialGuide(ctx: StageContext, d: Dossier, s: Script, pkg: Package) {
  const { store } = ctx;
  const dir = path.join(ctx.dataRoot, "site", store.id);
  fs.mkdirSync(dir, { recursive: true });
  const codified = store.readJson<{ tool: string; steps: { title: string; actions: { action: string; target: { name: string | null; text: string | null }; value: string | null }[] }[] }>("codified.json");
  const rec = store.has("record/recording.json") ? store.readJson<{ recordedAt: string; steps: { screenshot: string }[] }>("record/recording.json") : null;
  const spec = store.readJson<{ toolVersion: string; prerequisites: string[]; commonMistakes: string[]; expectedResult: string }>("spec.json");
  const typed = codified.steps.flatMap((st) => st.actions.filter((a) => a.action === "fill" && a.value && !a.value.includes("{{secret:")).map((a) => ({ step: st.title, field: a.target.name ?? a.target.text ?? "", value: a.value! })));
  const pack = [`# ${codified.tool}: what we typed`, "", ...typed.map((t) => `## ${t.step}: ${t.field}\n\n\`\`\`\n${t.value}\n\`\`\`\n`)].join("\n");
  fs.writeFileSync(path.join(dir, "prompt-pack.md"), pack);
  store.writeText("owned/prompt-pack.md", pack);
  rec?.steps.forEach((st, i) => fs.copyFileSync(store.path(st.screenshot), path.join(dir, `step-${i + 1}.png`)));
  const pub = store.has("publish.json") ? PublishRecordSchema.parse(store.readJson("publish.json")) : null;
  const run = d.claims.filter((c) => c.source === "RUN");
  const narration = new Map(s.paragraphs.map((p) => [p.beat, p.text]));
  const title = pkg.chosen[0] ?? `${codified.tool} tutorial`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}: step by step</title>
${seoHead(await pageSeo(ctx, title, pkg, rec?.steps.length ? `step-${rec.steps.length}.png` : null))}
<style>
  body { margin:0; background:#F4F1EA; color:#0A1E33; font:17px/1.6 system-ui, sans-serif; }
  main { max-width: 820px; margin: 0 auto; padding: 40px 22px 80px; }
  h1 { font: 700 40px/1.1 "Barlow Condensed", system-ui, sans-serif; text-transform: uppercase; margin: 0 0 10px; }
  h2 { font: 700 26px/1.2 "Barlow Condensed", system-ui, sans-serif; text-transform: uppercase; margin: 40px 0 10px; color:#0F2A44; }
  .meta { font: 14px ui-monospace, monospace; color:#3b5670; letter-spacing:.04em; }
  .video { position: relative; padding-top: 56.25%; margin: 24px 0; background:#0F2A44; }
  .video iframe { position:absolute; inset:0; width:100%; height:100%; border:0; }
  img { width:100%; border: 3px solid #0F2A44; }
  .run { background:#0F2A44; color:#E8EEF2; padding: 16px 20px; } .run li { margin-bottom: 6px; }
  a { color:#B7791F; }
</style></head><body><main>
<p class="meta">TESTED ${esc((rec?.recordedAt ?? "").slice(0, 10))} · ${esc(spec.toolVersion)} · A REAL ACCOUNT</p>
<h1>${esc(title)}</h1>
<p>${esc(narration.get(0) ?? "")}</p>
${pub ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(pub.videoId)}" title="${esc(title)}" allowfullscreen></iframe></div>` : ""}
${spec.prerequisites.length ? `<h2>Before you start</h2><ul>${spec.prerequisites.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${codified.steps.map((st, i) => `<h2>${i + 1}. ${esc(st.title)}</h2><p>${esc(narration.get(i + 1) ?? "")}</p>${rec?.steps[i] ? `<img src="step-${i + 1}.png" alt="${esc(st.title)}">` : ""}`).join("\n")}
<h2>What the run showed</h2>
<div class="run"><ul>${run.map((c) => `<li>${esc(c.text)}</li>`).join("")}</ul></div>
${spec.commonMistakes.length ? `<h2>Common mistakes</h2><ul>${spec.commonMistakes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${typed.length ? `<h2>Download</h2><p><a href="prompt-pack.md" download>Everything we typed, as a file</a></p>` : ""}
<h2>Sources</h2><ul>${d.sources.filter((x) => x.id !== "RUN").map((x) => `<li><a href="${esc(x.url)}">${esc(x.title)}</a>, ${esc(x.publisher)}</li>`).join("")}</ul>
<p class="meta">${esc(disclosure(ctx.bible, "newsletter_footer", ctx.store.state()))}</p>
</main></body></html>
`;
  fs.writeFileSync(path.join(dir, "index.html"), html);
  writeSitemap(path.join(ctx.dataRoot, "site"), ctx.config.links.site);
}
