// Channel history: one row per approved video. Read by the rotation and similarity checks.
import fs from "node:fs";
import path from "node:path";
import { OutlineSchema } from "../schemas";
import type { HistoryRow } from "./runner";
import { VideoStore } from "./store";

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

const DAY = 86_400_000;

/** Films with an outline and no approved script yet, begun in the last month: two made at the same time should differ too. */
export function inTheWorks(root: string, except: string, now = Date.now()): Pick<HistoryRow, "structure" | "titleShape">[] {
  const known = new Set([except, ...readHistory(root).map((r) => r.id)]);
  return VideoStore.list(root).flatMap((id) => {
    if (known.has(id)) return [];
    const store = new VideoStore(root, id);
    if (!store.has("outline.json")) return [];
    const outline = OutlineSchema.safeParse(store.readJson("outline.json"));
    return outline.success && now - Date.parse(store.state().createdAt) < 30 * DAY ? [{ structure: outline.data.structure, titleShape: outline.data.titleShape }] : [];
  });
}

export function appendHistory(root: string, row: HistoryRow): void {
  const file = path.join(root, ...FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(row) + "\n", "utf8");
}
