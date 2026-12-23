// What the archives hold, found out before the shots are planned. The planner then builds the film
// around pictures that exist, and the assets stage reuses the answers instead of asking twice.
import { z } from "zod";
import { subjects } from "../adapters/search-demand";
import { stopsTheRun } from "../core/llm-call";
import { log } from "../core/log";
import { loadPrompt } from "../core/prompts";
import type { StageContext } from "../core/runner";
import type { VideoStore } from "../core/store";
import { cached } from "../core/util";
import type { FootageCandidate, FootageSearch, ImageCandidate, ImageSearch } from "../ports/assets";
import type { Script } from "../schemas";

export const ARCHIVE_FILE = "assets/archive.json";

interface Holdings {
  photos: Record<string, ImageCandidate[]>;
  films: Record<string, FootageCandidate[]>;
}

const SearchesLlm = z.object({
  collections: z.array(z.string()).describe("Up to 8 collection names, copied exactly from the list, best first; empty if there is no list"),
  photos: z.array(z.string()).describe("3 to 8 photograph searches, 2 to 3 words each, for what the collections don't cover"),
  films: z.array(z.string()).describe("6 to 10 film searches, 1 to 3 words each"),
});

const key = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim();

export function holdings(store: VideoStore): Holdings {
  return store.has(ARCHIVE_FILE) ? store.readJson<{ value: Holdings }>(ARCHIVE_FILE).value : { photos: {}, films: {} };
}

/** Answers from the scouting trip first; only new questions go to the archive. */
export function remembering<T extends { search(q: string): Promise<unknown[]> }>(archive: T | null, known: Record<string, unknown[]>): T | null {
  if (!archive) return null;
  return new Proxy(archive, {
    get: (target, prop) => {
      if (prop === "search") return async (q: string) => known[key(q)] ?? target.search(q);
      const v = Reflect.get(target, prop) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

export async function scoutArchives(ctx: StageContext, script: Script, images: ImageSearch | null, films: FootageSearch | null): Promise<Holdings> {
  if (!images && !films) return { photos: {}, films: {} };
  const prompt = loadPrompt(ctx.root, "archive-scout");
  const text = `Subject: ${ctx.store.state().topic}\n\n${script.paragraphs.map((p) => p.text).join("\n\n")}`;
  // A reworded sentence is no reason to search again; a different subject or different facts are.
  const about = [ctx.store.state().topic, [...new Set(script.paragraphs.flatMap((p) => p.claims))].sort()];
  return cached(ctx.store, ARCHIVE_FILE, [prompt.text, about], async () => {
    const shelves: { name: string; files: number }[] = [];
    for (const s of subjects(ctx.store.state().topic).slice(0, 3)) shelves.push(...((await images?.collections?.(s).catch(() => [])) ?? []));
    const ask = await ctx.llm.json({ role: "visual_planner", effort: "low", label: "visualplan.archives", system: prompt.text, input: [{ type: "text", text }, ...(shelves.length ? [{ type: "text" as const, text: `Collections on Wikimedia Commons (name: number of files):\n${shelves.map((c) => `${c.name}: ${c.files}`).join("\n")}` }] : [])], output: { name: "archive_searches", schema: SearchesLlm } });
    const look = async <T>(kind: string, archive: { search(q: string): Promise<T[]> } | null, queries: string[], most: number) => {
      const out: Record<string, T[]> = {};
      // One at a time: these are free public services.
      let todo = [...new Set(queries.map(key))].slice(0, most);
      for (const again of [true, false]) {
        const failed: string[] = [];
        for (const q of archive ? todo : []) {
          try {
            out[q] = await archive!.search(q);
          } catch (e) {
            if (stopsTheRun(e)) throw e;
            failed.push(q);
            log.warn(`${kind} search "${q}" failed: ${(e as Error).message}`);
          }
        }
        if (!failed.length || !again) break;
        // The archives have busy spells: by the end of the list the first ones may be over.
        todo = failed;
      }
      return out;
    };
    // Names come back with their file count or prefix now and then.
    const known = (said: string) => shelves.find((c) => key(c.name) === key(said.replace(/^category:/i, "").replace(/:\s*\d+( files)?$/i, "")))?.name;
    const wanted = ask.collections.flatMap((c) => known(c) ?? []);
    log.info(`archives: ${wanted.length} of ${shelves.length} collections chosen${ask.collections.length > wanted.length ? ` (${ask.collections.length - wanted.length} names not recognised)` : ""}`);
    const sorted = await look("collection", images?.collection ? { search: (q: string) => images.collection!(shelves.find((c) => key(c.name) === q)!.name) } : null, wanted, 8);
    const [p, f] = await Promise.all([look("photo", images, ask.photos, 12), look("film", films, ask.films, 10)]);
    return { photos: { ...sorted, ...p }, films: f };
  });
}

/** The inventory as the planner reads it. */
export function describeHoldings(h: Holdings): string {
  const lines = (kind: string, all: Record<string, { title: string; width: number; height: number; description?: string | null }[]>) =>
    Object.entries(all)
      .filter(([, list]) => list.length)
      .map(([q, list]) => `${kind} "${q}": ${list.slice(0, 14).map((c) => `${c.title.replace(/\.(jpe?g|png|tiff?|webm|ogv)$/i, "").slice(0, 70)}${c.width / Math.max(1, c.height) < 1.2 ? " (upright)" : ""}`).join("; ")}`);
  return [...lines("photo", h.photos), ...lines("footage", h.films)].join("\n");
}
