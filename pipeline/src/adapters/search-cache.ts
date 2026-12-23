// Remembers what the archives answered, across videos and re-runs, so the same question isn't asked
// twice. Only real answers are kept: never an error, never an empty list.
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "../core/store";

export function rememberSearches<C, T extends { readonly name: string; search(q: string): Promise<C[]> }>(archive: T, dir: string, hours: number): T {
  const search = async (query: string): Promise<C[]> => {
    const q = query.toLowerCase().replace(/\s+/g, " ").trim();
    const file = path.join(dir, `${archive.name}-${sha256(q).slice(0, 20)}.json`);
    try {
      const hit = JSON.parse(fs.readFileSync(file, "utf8")) as { at: number; found: C[] };
      if (Date.now() - hit.at < hours * 3_600_000) return hit.found;
    } catch {
      // not asked before, or an unreadable file: ask
    }
    const found = await archive.search(query);
    if (found.length) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ q, at: Date.now(), found }));
    }
    return found;
  };
  return new Proxy(archive, {
    get: (target, prop) => {
      if (prop === "search") return search;
      const v = Reflect.get(target, prop) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
