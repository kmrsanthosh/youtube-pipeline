// Private keys live in pipeline/.env, which git ignores. A key already set in the terminal wins.
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { pipelineRoot } from "./config";

export const KEY_NAMES = ["ELEVENLABS_API_KEY", "PIXABAY_API_KEY", "PEXELS_API_KEY", "COVERR_API_KEY", "EUROPEANA_API_KEY", "SMITHSONIAN_API_KEY", "DVIDS_API_KEY", "YOUTUBE_API_KEY", "OPENVERSE_CLIENT_ID", "OPENVERSE_CLIENT_SECRET"] as const;
export type KeyName = (typeof KEY_NAMES)[number];

const keysFile = () => process.env.PIPELINE_KEYS_FILE ?? path.join(pipelineRoot(), ".env");

export function loadKeys(file = keysFile()): void {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

/** Which keys exist, never what they are. Reads the file each time, so a new key counts at once. */
export function keyStatus(file = keysFile()): Record<KeyName, boolean> {
  const saved = fs.existsSync(file) ? parseEnv(fs.readFileSync(file, "utf8")) : {};
  return Object.fromEntries(KEY_NAMES.map((k) => [k, Boolean((process.env[k] ?? saved[k])?.trim())])) as Record<KeyName, boolean>;
}

/** Saves one key, leaving every other line of the file as it is. */
export function saveKey(name: string, value: string, file = keysFile()): void {
  if (!(KEY_NAMES as readonly string[]).includes(name)) throw new Error("unknown key");
  const v = value.trim();
  if (!/^[\w.-]{8,300}$/.test(v)) throw new Error("That doesn't look like a key: letters, numbers, dots, dashes and underscores only, with no spaces");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r?\n$/, "").split(/\r?\n/) : ["# Private keys. Git ignores this file: never commit it or share it."];
  const at = lines.findIndex((l) => l.startsWith(`${name}=`));
  if (at >= 0) lines[at] = `${name}=${v}`;
  else lines.push(`${name}=${v}`);
  fs.writeFileSync(file, lines.join("\n") + "\n", { mode: 0o600 });
}
