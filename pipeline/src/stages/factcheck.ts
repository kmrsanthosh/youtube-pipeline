// Stage 5: fact and policy check (automatic gate). Code checks first, then an independent checker
// that starts with no context from the writer, then a policy review. Flagged paragraphs go back to
// the writer for up to `script.repairRounds` rounds; what still blocks after that is cut, sentence by
// sentence, so the script reaches checkpoint B with nothing to override. If you edited the script
// there, your version is checked as written and never changed for you.
import fs from "node:fs";
import path from "node:path";
import { insightClaims } from "../checks/insight";
import { findPhrases, overlap, wordCount } from "../checks/lint";
import { styleIssues } from "../checks/style";
import { untracedNumbers, findNumbers } from "../checks/numbers";
import { contextAround } from "../checks/quotes";
import { channelBrief, loadPrompt } from "../core/prompts";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import {
  ClaimCheckLlm,
  DossierSchema,
  OutlineSchema,
  PolicyLlm,
  RevisedParagraphsLlm,
  ScriptSchema,
  type Dossier,
  type Factcheck,
  type Issue,
  type Outline,
  type Script,
} from "../schemas";

/** Rounds after the repairs, in which a line that still can't be supported is taken out. */
const CUT_ROUNDS = 3;

export const factcheckStage: Stage = {
  name: "factcheck",
  inputs: (ctx) => ["dossier.json", "outline.json", "script.voiced.json", ...(ctx.store.has("script.edited.json") ? ["script.edited.json"] : [])],
  outputs: ["script.json", "factcheck.json"],
  prompts: ["factcheck-claims", "factcheck-policy", "script-repair"],
  configKeys: ["script", "similarity"],
  run: async (ctx) => {
    const dossier = ctx.store.read("dossier.json", DossierSchema);
    const outline = ctx.store.read("outline.json", OutlineSchema);
    const edited = ctx.store.has("script.edited.json");
    let script = ctx.store.read(edited ? "script.edited.json" : "script.voiced.json", ScriptSchema);
    const maxRounds = edited ? 0 : ctx.config.script.repairRounds;

    type Checked = { script: Script; issues: Issue[]; checks: Factcheck["checks"]; similarity: Factcheck["similarity"] };
    const blocking = (issues: Issue[]) => issues.filter((i) => i.severity === "block");
    // A rewrite can cost more than it brings, so the best version so far is the one that counts.
    const worse = (a: Checked, b: Checked) => blocking(a.issues).length - blocking(b.issues).length || a.issues.length - b.issues.length;
    let round = 0;
    let best: Checked | null = null;
    for (;;) {
      const code = codeChecks(ctx, script, dossier, outline);
      // One checker: the model selected for the fact_checker role (the control panel's AI model).
      const fc = await claimCheck(ctx, script, dossier, `factcheck.claims r${round}`);
      const policy = await policyCheck(ctx, script, `factcheck.policy r${round}`);
      const latest: Checked = { script, issues: [...code.issues, ...fc.issues, ...policy], checks: fc.checks, similarity: code.similarity };
      if (!best || worse(latest, best) <= 0) best = latest;

      if (edited) break;
      const cutting = round >= maxRounds;
      if (cutting && (!blocking(best.issues).length || round >= maxRounds + CUT_ROUNDS)) break;
      const from = cutting ? best : latest;
      const fixable = (cutting ? blocking(from.issues) : from.issues).filter((i) => i.paragraph && i.type !== "word_count" && i.type !== "repeated_opener" && i.type !== "unchecked_claim");
      // A citation the checker said nothing about only needs asking again.
      const unanswered = blocking(from.issues).some((i) => i.type === "unchecked_claim");
      if (!fixable.length && !(cutting && unanswered)) break;
      round++;
      log.info(`factcheck round ${round}: ${cutting ? "taking out what still can't be supported in" : "repairing"} ${new Set(fixable.map((i) => i.paragraph)).size} paragraphs`);
      script = fixable.length ? await repair(ctx, from.script, dossier, fixable, round, cutting) : from.script;
    }
    const { issues, checks, similarity } = best;
    script = best.script;

    const passed = !issues.some((i) => i.severity === "block");
    ctx.store.writeJson("script.json", script);
    const report: Factcheck = { rounds: round, passed, issues, checks, similarity };
    ctx.store.writeJson("factcheck.json", report);
    const blocks = issues.filter((i) => i.severity === "block").length;
    const warns = issues.length - blocks;
    return {
      status: "done",
      message: passed
        ? `passed after ${round} repair round(s)${warns ? `, ${warns} warning(s)` : ""}`
        : `${blocks} blocking issue(s) remain for you to resolve at checkpoint B`,
    };
  },
};

export function codeChecks(
  ctx: Pick<StageContext, "bible" | "config" | "dataRoot" | "history" | "store">,
  script: Script,
  dossier: Dossier,
  outline: Outline,
): { issues: Issue[]; similarity: Factcheck["similarity"] } {
  const issues: Issue[] = [];
  const byId = new Map(dossier.claims.map((c) => [c.id, c]));
  const insight = outline.computedInsight;
  const own = [...insightClaims(insight), ...insight.inputs.flatMap((i) => (i.claim && byId.has(i.claim) ? [byId.get(i.claim)!] : []))];
  // A paragraph can't cite a data series by id, so its points count as sources of their own.
  const points = dossier.dataSeries.flatMap((s) => s.points.map((p) => ({ text: `${s.title} ${p.x}`, quote: "", value: p.y, unit: s.unit, x: p.x })));

  for (const [at, p] of script.paragraphs.entries()) {
    const unknown = p.claims.filter((c) => !byId.has(c));
    if (unknown.length) {
      issues.push({ paragraph: p.id, source: "code", type: "unknown_claim", detail: `cites claims that don't exist: ${unknown.join(", ")}`, severity: "block" });
    }
    const cited = p.claims.map((c) => byId.get(c)).filter((c) => c !== undefined);
    const missing = untracedNumbers(p.text, [...cited, ...own, ...points]);
    // A series value is only right beside its own date.
    const near = `${script.paragraphs[at - 1]?.text ?? ""} ${p.text}`;
    const dated = points.filter((q) => near.includes(/\d{4}/.exec(q.x)?.[0] ?? q.x));
    const adrift = untracedNumbers(p.text, [...cited, ...own, ...dated]).filter((m) => !missing.includes(m));
    if (adrift.length) {
      issues.push({ paragraph: p.id, source: "code", type: "undated_number", detail: `from a data series, but its date isn't mentioned nearby: ${adrift.join(", ")}`, severity: "warn" });
    }
    const years = new Set(findNumbers(p.text).filter((f) => f.isYear).map((f) => f.raw));
    const hard = missing.filter((m) => !years.has(m));
    const soft = missing.filter((m) => years.has(m));
    if (hard.length) {
      issues.push({ paragraph: p.id, source: "code", type: "untraced_number", detail: `numbers not found in any cited claim: ${hard.join(", ")}`, severity: "block" });
    }
    if (soft.length) {
      issues.push({ paragraph: p.id, source: "code", type: "untraced_year", detail: `years not found in any cited claim: ${soft.join(", ")}`, severity: "warn" });
    }
    for (const h of findPhrases(p.text, ctx.bible.banned_phrases)) {
      issues.push({ paragraph: p.id, source: "code", type: "banned_phrase", detail: `"${h.phrase}" in "…${h.excerpt}…"`, severity: "block" });
    }
    for (const h of findPhrases(p.text, ctx.bible.alarm_words)) {
      issues.push({ paragraph: p.id, source: "code", type: "alarm_word", detail: `"${h.phrase}" in "…${h.excerpt}…"`, severity: "warn" });
    }
  }

  for (const s of styleIssues(script.paragraphs, ctx.bible.ai_tells.phrases, ctx.bible.ai_tells.notXbutY)) {
    issues.push({ paragraph: s.paragraph, source: "code", type: s.type, detail: s.detail, severity: "warn" });
  }

  const words = wordCount(script.paragraphs.map((p) => p.text).join(" "));
  if (words < ctx.config.script.minWords || words > ctx.config.script.maxWords) {
    issues.push({
      paragraph: null,
      source: "code",
      type: "word_count",
      detail: `${words} words; target ${ctx.config.script.minWords}–${ctx.config.script.maxWords}`,
      severity: "warn",
    });
  }

  // Similarity with the channel's recent approved scripts (wording).
  const text = script.paragraphs.map((p) => p.text).join("\n");
  let maxOverlap = 0;
  let against: string | null = null;
  const self = ctx.store.state().id;
  for (const h of ctx.history().filter((h) => h.id !== self).slice(-ctx.config.similarity.window)) {
    const file = path.join(ctx.dataRoot, h.scriptFile);
    if (!fs.existsSync(file)) continue;
    const o = overlap(text, fs.readFileSync(file, "utf8"));
    if (o > maxOverlap) {
      maxOverlap = o;
      against = h.id;
    }
  }
  if (maxOverlap > ctx.config.similarity.maxShingleOverlap) {
    issues.push({
      paragraph: null,
      source: "code",
      type: "similar_to_past_script",
      detail: `${(maxOverlap * 100).toFixed(1)}% of five-word sequences also appear in ${against}`,
      severity: "block",
    });
  }
  return { issues, similarity: { maxOverlap, against } };
}

/** What the checkers need of a text: a film's paragraphs, or a Short's segments. */
type Told = { paragraphs: { id: string; text: string; claims: string[] }[] };

export async function claimCheck(ctx: StageContext, script: Told, dossier: Dossier, name: string) {
  const byId = new Map(dossier.claims.map((c) => [c.id, c]));
  const sourceText = new Map<string, string>();
  const textOf = (sid: string) => {
    if (!sourceText.has(sid)) {
      const s = dossier.sources.find((x) => x.id === sid);
      sourceText.set(sid, s && ctx.store.has(s.file) ? ctx.store.readText(s.file) : "");
    }
    return sourceText.get(sid)!;
  };

  const items = script.paragraphs
    .map((p) => {
      const claimBlocks = p.claims
        .map((cid) => byId.get(cid))
        .filter((c) => c !== undefined)
        .map((c) => {
          const context = contextAround(textOf(c.source), c.quote) ?? c.quote;
          return `  Claim ${c.id} (source ${c.source}, ${c.url}): ${c.text}\n  Source context: ${context}`;
        });
      return `## Paragraph ${p.id}\n${p.text}\n\nCited claims:\n${claimBlocks.length ? claimBlocks.join("\n\n") : "  (none)"}`;
    })
    .join("\n\n");

  const prompt = loadPrompt(ctx.root, "factcheck-claims", { items });
  // No channel brief and no writer context: the checker starts fresh.
  const ask = (label: string, text: string) =>
    ctx.llm.json({ role: "fact_checker", label, system: prompt.text, input: [{ type: "text", text }], output: { name: "claim_checks", schema: ClaimCheckLlm } });
  const out = await ask(name, "Check every paragraph.");

  // Silence is not approval: every citation needs a verdict of its own.
  const id = (s: string) => /[a-z]+\d+/i.exec(s)?.[0] ?? s;
  const pairs = script.paragraphs.flatMap((p) => p.claims.filter((c) => byId.has(c)).map((c) => `${p.id} ${c}`));
  const unanswered = () => {
    const have = new Set(out.checks.map((c) => `${id(c.paragraph)} ${id(c.claim)}`));
    return [...new Set(pairs)].filter((x) => !have.has(x));
  };
  let left = unanswered();
  if (left.length) {
    log.warn(`${name}: ${left.length} of ${pairs.length} citations got no verdict; asking again`);
    const more = await ask(`${name} (missed)`, `Give one verdict for each of these paragraph and claim pairs, and nothing else: ${left.join("; ")}.`);
    out.checks.push(...more.checks);
    left = unanswered();
  }

  const issues: Issue[] = left.map((x) => ({ paragraph: x.split(" ")[0]!, source: "code" as const, type: "unchecked_claim", detail: `the fact checker gave no verdict on ${x.split(" ")[1]}`, severity: "block" as const }));
  for (const c of out.checks) {
    if (c.verdict === "supported") continue;
    issues.push({
      paragraph: c.paragraph,
      source: "fact_checker",
      type: c.verdict,
      detail: `${c.claim}: ${c.note}`,
      severity: c.verdict === "partly_supported" ? "warn" : "block",
    });
  }
  for (const u of out.uncitedFacts) {
    issues.push({ paragraph: u.paragraph, source: "fact_checker", type: "uncited_fact", detail: u.sentence, severity: "block" });
  }
  return { checks: out.checks, issues };
}

export async function policyCheck(ctx: StageContext, script: Told, name: string): Promise<Issue[]> {
  const prompt = loadPrompt(ctx.root, "factcheck-policy", {
    alarmWords: ctx.bible.alarm_words.join(", "),
    script: script.paragraphs.map((p) => `[${p.id}] ${p.text}`).join("\n\n"),
  });
  const out = await ctx.llm.json({
    role: "policy_linter",
    label: name,
    system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
    input: [{ type: "text", text: "Review the script." }],
    output: { name: "policy_flags", schema: PolicyLlm },
  });
  return out.flags.map((f) => ({ paragraph: f.paragraph, source: "policy" as const, type: f.type, detail: f.detail, severity: f.severity }));
}

async function repair(ctx: StageContext, script: Script, dossier: Dossier, issues: Issue[], round: number, cut = false): Promise<Script> {
  const ids = new Set(issues.map((i) => i.paragraph!));
  const targets = script.paragraphs.filter((p) => ids.has(p.id));
  const prompt = loadPrompt(ctx.root, "script-repair", {
    problems: issues.map((i) => `- [${i.paragraph}] ${i.type}: ${i.detail}`).join("\n"),
    paragraphs: JSON.stringify(targets, null, 2),
    // What these paragraphs hold now, plus whatever the script still has free under its limit.
    room: wordCount(targets.map((p) => p.text).join(" ")) + Math.max(0, ctx.config.script.maxWords - wordCount(script.paragraphs.map((p) => p.text).join(" "))),
  });
  const claimList = dossier.claims.map((c) => `${c.id} | ${c.kind} | ${c.value ?? ""} | ${c.text}`).join("\n");
  const out = await ctx.llm.json({
    role: "writer",
    label: `factcheck.repair r${round}`,
    system: channelBrief(ctx.bible) + "\n\n" + prompt.text,
    input: [
      { type: "text", text: `Verified claims you may cite:\n${claimList}` },
      { type: "text", text: cut ? "These lines were rewritten before and still fail the check. Don't rewrite them again: take each flagged sentence or clause out, change only what is needed for the sentences around it to follow on, and leave everything else word for word as it is." : "Rewrite the flagged paragraphs." },
    ],
    output: { name: "revised_paragraphs", schema: RevisedParagraphsLlm },
  });
  const revised = new Map(out.paragraphs.filter((p) => ids.has(p.id)).map((p) => [p.id, p]));
  const paragraphs = script.paragraphs.map((p) => (revised.has(p.id) ? { ...revised.get(p.id)!, text: revised.get(p.id)!.text.replace(/\s+/g, " ").trim(), hold: p.hold } : p)); // where the silences fall is the editor's business
  return {
    ...script,
    paragraphs,
    wordCount: wordCount(paragraphs.map((p) => p.text).join(" ")),
    revision: script.revision + 1,
  };
}
