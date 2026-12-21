// Channel history: one row per approved video. Read by the rotation and similarity checks.
import fs from "node:fs";
import path from "node:path";
import type { HistoryRow } from "./runner";

const FILE = ["data", "history.jsonl"];

export function readHistory(root: string): HistoryRow[] {
  const file = path.join(root, ...FILE);
  if (!fs.existsSync(file)) return [];
  const rows = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as HistoryRow);
  // Latest row per video wins (a video re-approved after edits replaces its earlier row).
  const byId = new Map<string, HistoryRow>();
  for (const r of rows) byId.set(r.id, r);
  return [...byId.values()].sort((a, b) => a.approvedAt.localeCompare(b.approvedAt));
}

export function appendHistory(root: string, row: HistoryRow): void {
  const file = path.join(root, ...FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(row) + "\n", "utf8");
}
