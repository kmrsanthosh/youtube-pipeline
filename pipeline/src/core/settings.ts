// What the control panel may change in config.yaml, and to what. Everything else is edited in the file.
import { DAYS } from "./schedule";
import { SHORT_NUMBERS } from "./shorts";
import { getYamlValue, setYamlValue } from "./yaml-edit";

const day = (v: unknown) => (DAYS as readonly unknown[]).includes(v);
const check = (v: unknown) => v === "manual" || v === "auto";
const time = (v: unknown) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export const SETTINGS: Record<string, { path: string[]; ok: (v: unknown) => boolean }> = {
  music: { path: ["sound", "music"], ok: (v) => ["auto", "library", "generated", "none"].includes(v as string) },
  musicWhere: { path: ["sound", "musicWhere"], ok: (v) => ["moments", "throughout"].includes(v as string) },
  musicUnderLu: { path: ["sound", "musicUnderLu"], ok: (v) => typeof v === "number" && v >= -40 && v <= -15 },
  sfx: { path: ["sound", "sfx"], ok: (v) => typeof v === "boolean" },
  scriptCheck: { path: ["checkpoints", "B"], ok: check },
  finalCheck: { path: ["checkpoints", "C"], ok: check },
  autoUpload: { path: ["publish", "auto"], ok: (v) => typeof v === "boolean" },
  videoDay: { path: ["publish", "schedule", "video", "day"], ok: day },
  videoTime: { path: ["publish", "schedule", "video", "time"], ok: time },
  ...Object.fromEntries(
    SHORT_NUMBERS.flatMap((n) => [
      [`short${n}Day`, { path: ["publish", "schedule", "shorts", String(n - 1), "day"], ok: day }],
      [`short${n}Time`, { path: ["publish", "schedule", "shorts", String(n - 1), "time"], ok: time }],
    ]),
  ),
  perVideoUsd: { path: ["budgets", "perVideoUsd"], ok: (v) => typeof v === "number" && v >= 1 && v <= 200 },
};

/** The name of the first setting that isn't allowed, or null. */
export const badSetting = (changes: Record<string, unknown>): string | null => Object.entries(changes).find(([k, v]) => !Object.hasOwn(SETTINGS, k) || !SETTINGS[k]!.ok(v))?.[0] ?? null;

/** The config text with those values changed and every other byte left alone. */
export function applySettings(text: string, changes: Record<string, unknown>): string {
  const bad = badSetting(changes);
  if (bad) throw new Error(`that value isn't allowed for ${bad}`);
  for (const [k, v] of Object.entries(changes)) if (getYamlValue(text, SETTINGS[k]!.path) !== v) text = setYamlValue(text, SETTINGS[k]!.path, v as string | number | boolean);
  return text;
}

/** A demo copy made with a real model holds real work: the scripted demo would write over it. */
export const demoWouldOverwrite = (command: string, demo: boolean, costs: { usd: number }[]): boolean => demo && ["run", "approve", "rerun", "retake", "voice-file"].includes(command) && costs.some((c) => c.usd > 0);
