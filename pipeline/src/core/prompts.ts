// Versioned, provider-neutral prompt templates live in prompts/<name>.md with a "version:" line
// in front matter. {{name}} placeholders are filled from vars; a missing var is an error.
import fs from "node:fs";
import path from "node:path";
import type { Bible } from "./config";

export interface Prompt {
  name: string;
  version: string;
  text: string;
}

export function loadPrompt(root: string, name: string, vars: Record<string, string | number> = {}): Prompt {
  const file = path.join(root, "prompts", `${name}.md`);
  const raw = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  const version = fm?.[1]?.match(/version:\s*(\S+)/)?.[1] ?? "0";
  const body = fm ? raw.slice(fm[0].length) : raw;
  const text = body
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
      if (!(k in vars)) throw new Error(`Prompt ${name} needs "${k}"`);
      return String(vars[k]);
    })
    .trim();
  return { name, version, text };
}

/** The channel brief every writing and checking stage shares. Stable text, so it caches well. */
export function channelBrief(bible: Bible): string {
  return [
    `# The channel`,
    bible.positioning.trim(),
    ``,
    `Audience: ${bible.audience}`,
    `Series: ${bible.series.join("; ")}`,
    ``,
    `## Voice`,
    bible.voice.narrator,
    ...bible.voice.rules.map((r) => `- ${r}`),
    ...(bible.humor.style ? [``, `## Humor`, bible.humor.style.trim(), ...bible.humor.rules.map((r) => `- ${r}`)] : []),
    ``,
    `## Never use these phrases`,
    bible.banned_phrases.map((p) => `"${p}"`).join(", "),
    ``,
    `## Policy rules`,
    ...bible.policy_rules.map((r) => `- ${r}`),
  ].join("\n");
}
