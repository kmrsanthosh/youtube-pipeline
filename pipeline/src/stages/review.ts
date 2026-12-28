// Checkpoint B. Writes review.html (each paragraph beside its sources' exact words, with every
// flag) and script.md (the script in an editable form), then waits for `pipe approve <id>`.
// In auto mode it approves itself when every check passed.
import path from "node:path";
import { wordCount } from "../checks/lint";
import type { Stage, StageContext } from "../core/runner";
import { readCosts } from "../core/runner";
import { sha256, type VideoStore } from "../core/store";
import { DossierSchema, FactcheckSchema, OutlineSchema, ScriptSchema, type Paragraph, type Script } from "../schemas";
import { formatNumber } from "./outline";
import { renderReviewHtml } from "./review-html";

export const APPROVAL_FILES = ["script.json", "factcheck.json"];
const SCRIPT_MD = "script.md";
const SCRIPT_MD_HASH = "review/script-md.hash";

export function approvalHash(store: VideoStore): string {
  return store.hashFiles(APPROVAL_FILES);
}

export const reviewStage: Stage = {
  name: "review",
  inputs: () => ["dossier.json", "outline.json", ...APPROVAL_FILES],
  outputs: ["review.html", SCRIPT_MD],
  prompts: [],
  configKeys: ["checkpoints"],
  extraHash: (ctx) => JSON.stringify(ctx.store.state().approvals.B ?? null),
  run: async (ctx) => {
    const { store } = ctx;
    const script = store.read("script.json", ScriptSchema);
    const factcheck = store.read("factcheck.json", FactcheckSchema);
    const outline = store.read("outline.json", OutlineSchema);
    const dossier = store.read("dossier.json", DossierSchema);
    const costUsd = readCosts(store.path("costs.jsonl")).reduce((n, r) => n + r.usd, 0);

    writeScriptMd(store, script, outline.workingTitle);
    store.writeText("review.html", renderReviewHtml({ id: store.id, script, factcheck, outline, dossier, costUsd }));

    const hash = approvalHash(store);
    const approval = store.state().approvals.B;
    if (approval && approval.hash === hash) return { status: "done", message: `approved ${approval.at.slice(0, 16)}` };

    if (ctx.config.checkpoints.B === "auto" && factcheck.passed) {
      store.updateState((s) => {
        s.approvals.B = { at: new Date().toISOString(), mode: "auto", hash, override: null };
      });
      return { status: "done", message: "approved automatically: every check passed" };
    }
    const dir = path.relative(process.cwd(), store.dir) || ".";
    return {
      status: "waiting",
      message:
        `checkpoint B: read ${path.join(dir, "review.html")}, edit ${path.join(dir, SCRIPT_MD)} if you want, ` +
        `then run: npm run pipe -- approve ${store.id}${store.root.endsWith("demo") ? " --demo" : ""}` +
        (factcheck.passed ? "" : ` (${factcheck.issues.filter((i) => i.severity === "block").length} blocking issues to resolve)`),
    };
  },
};

// ---------- script.md: the editable form ----------

const HEADER = `<!--
  Edit the narration freely. Each paragraph starts with a marker line:
    <!-- p3 | beat 2 | claims: c4, c9 -->
  Keep the markers. Change "claims" if a paragraph now rests on different claims.
  Add a paragraph with a marker of the form   <!-- new | beat 2 | claims: c5 -->
  Delete a paragraph by deleting its marker and text.
  Add "| visual-only" to a marker for lines that only make sense with the picture.
  Add "| hold" for a second and a half of silence after the paragraph, so that its last line can land.
  Then run "npm run pipe -- approve <id>": your edits are saved and fact-checked again.
-->`;

export function scriptToMarkdown(script: Script, title: string): string {
  const parts = [`# ${title}`, "", HEADER, ""];
  for (const p of script.paragraphs) {
    parts.push(`<!-- ${p.id} | beat ${p.beat} | claims: ${p.claims.join(", ")}${p.visualOnly ? " | visual-only" : ""}${p.hold ? " | hold" : ""} -->`);
    parts.push(p.text.trim(), "");
  }
  return parts.join("\n");
}

const MARKER = /<!--\s*(p\d+|new)\s*\|\s*beat\s*(\d+)\s*\|\s*claims:\s*([^|>]*?)\s*(\|\s*visual-only\s*)?(\|\s*hold\s*)?-->/g;

export function markdownToParagraphs(md: string): Paragraph[] {
  const text = md.replace(/\r\n/g, "\n");
  const body = text.replace(/<!--\n[\s\S]*?\n-->/, ""); // drop the instructions block
  const markers = [...body.matchAll(MARKER)];
  const out: Paragraph[] = [];
  for (const [i, m] of markers.entries()) {
    const start = (m.index ?? 0) + m[0].length;
    const end = markers[i + 1]?.index ?? body.length;
    const para = body.slice(start, end).trim().replace(/\n{2,}/g, "\n");
    if (!para) continue;
    out.push({
      id: m[1] === "new" ? "new" : m[1]!,
      beat: Number(m[2]),
      claims: (m[3] ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      text: para,
      visualOnly: Boolean(m[4]),
      ...(m[5] ? { hold: true } : {}),
    });
  }
  // Renumber so ids stay p1..pN in reading order.
  return out.map((p, i) => ({ ...p, id: `p${i + 1}` }));
}

function writeScriptMd(store: VideoStore, script: Script, title: string): void {
  const md = scriptToMarkdown(script, title);
  if (store.has(SCRIPT_MD) && store.has(SCRIPT_MD_HASH)) {
    const current = store.readText(SCRIPT_MD);
    // Never overwrite edits you haven't submitted yet.
    if (sha256(current) !== store.readText(SCRIPT_MD_HASH).trim() && current !== md) return;
  }
  store.writeText(SCRIPT_MD, md);
  store.writeText(SCRIPT_MD_HASH, sha256(md));
}

function sameParagraphs(a: Paragraph[], b: Paragraph[]): boolean {
  const key = (ps: Paragraph[]) =>
    JSON.stringify(ps.map((p) => [p.text.replace(/\s+/g, " ").trim(), [...p.claims].sort(), p.beat, p.visualOnly, p.hold === true]));
  return key(a) === key(b);
}

export type ApproveResult =
  | { kind: "edited"; changed: number }
  | { kind: "approved"; override: string | null }
  | { kind: "refused"; reasons: string[] }
  | { kind: "not_ready"; reason: string };

/**
 * `pipe approve`. If script.md differs from the checked script, the edits are saved (and logged in
 * edits.jsonl as evidence of your authorship) and the fact check must run again. Otherwise the
 * script is approved, unless blocking issues remain and no override reason is given.
 */
export function approveScript(ctx: Pick<StageContext, "store">, opts: { override?: string } = {}): ApproveResult {
  const { store } = ctx;
  const stage = store.state().stages.review;
  if (!store.has("script.json") || !store.has(SCRIPT_MD) || !stage) {
    return { kind: "not_ready", reason: "the script hasn't reached checkpoint B yet; run the pipeline first" };
  }
  const script = store.read("script.json", ScriptSchema);
  const edited = markdownToParagraphs(store.readText(SCRIPT_MD));
  if (edited.length === 0) return { kind: "refused", reasons: ["script.md has no paragraphs; check the marker lines"] };

  if (!sameParagraphs(script.paragraphs, edited)) {
    const at = new Date().toISOString();
    const before = new Map(script.paragraphs.map((p) => [p.id, p]));
    let changed = 0;
    for (const p of edited) {
      const old = before.get(p.id);
      if (old?.text === p.text && old.claims.join() === p.claims.join() && old.picture) p.picture = old.picture;
      if (!old || old.text !== p.text || old.claims.join() !== p.claims.join()) {
        changed++;
        store.appendJsonl("edits.jsonl", { at, paragraph: p.id, before: old?.text ?? null, after: p.text, claims: p.claims });
      }
    }
    for (const id of before.keys()) {
      if (!edited.some((p) => p.id === id)) store.appendJsonl("edits.jsonl", { at, paragraph: id, before: before.get(id)!.text, after: null });
    }
    const next: Script = {
      ...script,
      paragraphs: edited,
      wordCount: wordCount(edited.map((p) => p.text).join(" ")),
      revision: script.revision + 1,
    };
    store.writeJson("script.edited.json", next);
    // The file now matches what was submitted, so the review stage may regenerate it.
    store.writeText(SCRIPT_MD_HASH, sha256(store.readText(SCRIPT_MD)));
    return { kind: "edited", changed: Math.max(changed, 1) };
  }

  if (stage.status !== "waiting" && stage.status !== "done") {
    return { kind: "not_ready", reason: `the review stage is ${stage.status}; run the pipeline first` };
  }
  const factcheck = store.read("factcheck.json", FactcheckSchema);
  const blocking = factcheck.issues.filter((i) => i.severity === "block");
  if (blocking.length && !opts.override) {
    return {
      kind: "refused",
      reasons: blocking.map((i) => `${i.paragraph ?? "script"} · ${i.type}: ${i.detail}`),
    };
  }
  const hash = approvalHash(store);
  store.updateState((s) => {
    s.approvals.B = { at: new Date().toISOString(), mode: "manual", hash, override: opts.override ?? null };
  });
  return { kind: "approved", override: opts.override ?? null };
}

export { formatNumber };
