// The checkpoint B page: a single self-contained HTML file, no scripts, readable offline.
import type { Dossier, Factcheck, Outline, Script } from "../schemas";
import { formatNumber } from "./outline";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderReviewHtml(d: {
  id: string;
  script: Script;
  factcheck: Factcheck;
  outline: Outline;
  dossier: Dossier;
  costUsd: number;
}): string {
  const { script, factcheck, outline, dossier } = d;
  const claims = new Map(dossier.claims.map((c) => [c.id, c]));
  const sources = new Map(dossier.sources.map((s) => [s.id, s]));
  const verdict = new Map(factcheck.checks.map((c) => [`${c.paragraph}|${c.claim}`, c]));
  const issuesBy = new Map<string, Factcheck["issues"]>();
  for (const i of factcheck.issues) {
    const k = i.paragraph ?? "_";
    issuesBy.set(k, [...(issuesBy.get(k) ?? []), i]);
  }
  const angle = outline.angles[outline.chosenAngle];
  const blocks = factcheck.issues.filter((i) => i.severity === "block");
  const ci = outline.computedInsight;

  const issueRow = (i: Factcheck["issues"][number]) =>
    `<li class="${i.severity}"><b>${esc(i.paragraph ?? "script")}</b> · ${esc(i.type.replace(/_/g, " "))} · ${esc(i.detail)} <span class="src">${i.source}</span></li>`;

  const paragraphs = script.paragraphs
    .map((p) => {
      const cl = p.claims
        .map((cid) => {
          const c = claims.get(cid);
          if (!c) return `<div class="claim bad"><b>${esc(cid)}</b> unknown claim</div>`;
          const s = sources.get(c.source);
          const v = verdict.get(`${p.id}|${cid}`);
          return `<div class="claim ${v ? v.verdict : ""}">
            <div><b>${esc(c.id)}</b> ${esc(c.text)} ${v ? `<span class="verdict">${esc(v.verdict.replace(/_/g, " "))}</span>` : ""}</div>
            <blockquote>${esc(c.quote)}</blockquote>
            <div class="cite">${esc(c.source)} · ${s ? `<a href="${esc(s.url)}">${esc(s.title)}</a> · ${esc(s.publisher)} · ${s.kind}` : ""} · saved copy: ${s ? esc(s.file) : ""}</div>
            ${v && v.verdict !== "supported" ? `<div class="note">${esc(v.note)}</div>` : ""}
          </div>`;
        })
        .join("");
      const iss = issuesBy.get(p.id) ?? [];
      return `<section class="para ${iss.some((i) => i.severity === "block") ? "has-block" : iss.length ? "has-warn" : ""}">
        <div class="pid">${esc(p.id)}<br><span>beat ${p.beat}</span>${p.visualOnly ? "<br><span>visual only</span>" : ""}${p.hold ? "<br><span>silence after</span>" : ""}</div>
        <div class="body">
          <p>${esc(p.text)}</p>
          ${iss.length ? `<ul class="issues">${iss.map(issueRow).join("")}</ul>` : ""}
          <details><summary>${p.claims.length} claim${p.claims.length === 1 ? "" : "s"}: ${esc(p.claims.join(", ") || "none")}</summary>${cl}</details>
        </div>
      </section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Checkpoint B · ${esc(outline.workingTitle)}</title>
<style>
  :root { --paper:#EFE8DB; --sheet:#FBF8F2; --ink:#1C1B19; --graphite:#615C54; --signal:#C2410C; --slate:#64819A; --ok:#3F6B4A; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--paper); color:var(--ink); font:16px/1.55 Georgia, "Newsreader", serif; }
  main { max-width: 980px; margin: 0 auto; padding: 32px 20px 80px; }
  h1 { font-size: 30px; line-height:1.2; margin: 0 0 6px; }
  h2 { font: 600 13px/1 system-ui, sans-serif; letter-spacing:.08em; text-transform:uppercase; color:var(--graphite); margin: 36px 0 12px; }
  .meta, .cite, .src, summary, .pid, .verdict, .stamp { font-family: system-ui, "IBM Plex Sans", sans-serif; }
  .meta { color: var(--graphite); font-size: 14px; }
  .card { background: var(--sheet); border:1px solid #d9cfbd; border-radius:6px; padding:16px 18px; }
  .stamp { display:inline-block; padding:4px 10px; border:2px solid; border-radius:4px; font-weight:700; font-size:13px; letter-spacing:.06em; text-transform:uppercase; }
  .stamp.pass { color: var(--ok); } .stamp.fail { color: var(--signal); }
  ul.issues { list-style:none; padding:0; margin: 10px 0; font: 14px/1.45 system-ui, sans-serif; }
  ul.issues li { padding: 6px 10px; border-left: 3px solid var(--slate); background:#f3eee4; margin-bottom:4px; }
  ul.issues li.block { border-color: var(--signal); background:#fbe9df; }
  .src { color: var(--graphite); font-size: 12px; }
  .para { display:grid; grid-template-columns: 64px 1fr; gap: 14px; background:var(--sheet); border:1px solid #e2d8c6; border-radius:6px; padding:14px 16px; margin-bottom:10px; }
  .para.has-block { border-color: var(--signal); } .para.has-warn { border-color: var(--slate); }
  .pid { font-size: 13px; font-weight:700; color: var(--graphite); } .pid span { font-weight:400; font-size:11px; }
  .body p { margin: 0; font-size: 18px; }
  summary { cursor:pointer; font-size: 13px; color: var(--slate); margin-top: 8px; }
  .claim { border-top: 1px dashed #d9cfbd; padding: 10px 0 4px; font-size: 15px; }
  .claim blockquote { margin: 6px 0; padding: 6px 12px; background: #fff7e8; border-left: 3px solid #F6C7A3; font-style: italic; }
  .claim .cite { font-size: 12px; color: var(--graphite); }
  .claim .note { font: 13px system-ui, sans-serif; color: var(--signal); margin-top: 4px; }
  .verdict { font-size: 11px; padding: 1px 6px; border-radius: 3px; background: #e6efe8; color: var(--ok); text-transform: uppercase; }
  .claim.partly_supported .verdict { background:#eef1f4; color: var(--slate); }
  .claim.unsupported .verdict, .claim.contradicted .verdict, .claim.bad .verdict { background:#fbe9df; color: var(--signal); }
  .insight b { color: var(--signal); font-size: 22px; }
  table { border-collapse: collapse; width:100%; font: 14px/1.4 system-ui, sans-serif; }
  td, th { text-align:left; padding: 6px 8px; border-bottom: 1px solid #e2d8c6; vertical-align: top; }
  code { font-family: "IBM Plex Mono", Consolas, monospace; font-size: 14px; }
  a { color: var(--slate); }
</style></head><body><main>
<div class="meta">Checkpoint B · ${esc(d.id)} · revision ${script.revision} · ${script.wordCount} words (about ${Math.round(script.wordCount / 155)} min) · model cost so far $${d.costUsd.toFixed(2)}</div>
<h1>${esc(outline.workingTitle)}</h1>
<p class="meta">Structure: ${esc(outline.structure)} · Title shape: ${esc(outline.titleShape)}</p>
<p><span class="stamp ${factcheck.passed ? "pass" : "fail"}">${factcheck.passed ? "Checks passed" : `${blocks.length} blocking issue${blocks.length === 1 ? "" : "s"}`}</span>
<span class="meta">&nbsp;after ${factcheck.rounds} repair round(s) · wording overlap with past scripts ${(factcheck.similarity.maxOverlap * 100).toFixed(1)}%</span></p>

<h2>What to check (about 30–45 minutes)</h2>
<div class="card">
  <p><b>Thesis:</b> ${esc(angle?.thesis ?? "")}</p>
  <p><b>Hook:</b> ${esc(angle?.hook ?? "")}</p>
  <p>Spend your time on the thesis, the ending, the cut memo below and the claims the story rests on. Code has already confirmed that every quote exists in its saved source and that every number traces to a claim. Write or approve the thesis and the ending in your own words: edit <code>script.md</code>, then run <code>npm run pipe -- approve ${esc(d.id)}</code>.</p>
</div>

${factcheck.issues.length ? `<h2>Flags</h2><ul class="issues">${[...factcheck.issues].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "block" ? -1 : 1)).map(issueRow).join("")}</ul>` : ""}

<h2>Computed insight</h2>
<div class="card insight">
  <p>${esc(ci.question)}</p>
  <p><code>${esc(ci.expression)}</code> = <b>${esc(formatNumber(ci.result))} ${esc(ci.resultUnit)}</b> <span class="meta">(computed in code)</span></p>
  <p class="meta">${ci.inputs.map((i) => `${esc(i.name)} = ${i.value} (${esc(i.claim ?? i.series ?? "")})`).join(" · ")}</p>
  <p class="meta">Chart: ${esc(ci.chartIdea)}</p>
</div>

<h2>Script</h2>
${paragraphs}

<h2>What we cut</h2>
<div class="card"><ul>${script.cutMemo.map((m) => `<li><b>${esc(m.item)}</b>: ${esc(m.reason)}</li>`).join("")}</ul></div>

<h2>Research</h2>
<div class="card">
  <p>Standard ${dossier.standards.passed ? "met" : "<b>not met</b>: " + esc(dossier.standards.problems.join("; "))}: ${dossier.standards.sources} sources with verified claims, ${dossier.standards.primarySources} primary, largest single-source share ${(dossier.standards.maxShare * 100).toFixed(0)}%. ${dossier.claims.length} claims verified; ${dossier.rejected.length} dropped by the quote and number checks.</p>
  <table><tr><th>ID</th><th>Source</th><th>Kind</th><th>Retrieved</th></tr>
  ${dossier.sources.map((s) => `<tr><td>${s.id}</td><td><a href="${esc(s.url)}">${esc(s.title)}</a><br><span class="src">${esc(s.publisher)}</span></td><td>${s.kind}</td><td>${s.retrieved}</td></tr>`).join("")}
  </table>
</div>
</main></body></html>
`;
}
