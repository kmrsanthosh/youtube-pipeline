import { sha256, type VideoStore } from "./store";

/** Runs fn over items with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!, i);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Caches a sub-step's result in the video folder, keyed by its inputs, so re-running a stage after
 * a crash or a later-step fix doesn't pay for the expensive steps again.
 */
export async function cached<T>(store: VideoStore, rel: string, keyParts: unknown[], fn: () => Promise<T>): Promise<T> {
  const key = sha256(JSON.stringify(keyParts));
  if (store.has(rel)) {
    const hit = store.readJson<{ key: string; value: T }>(rel);
    if (hit.key === key) return hit.value;
  }
  const value = await fn();
  store.writeJson(rel, { key, value });
  return value;
}

export function extractUrls(text: string): string[] {
  const urls = text.match(/https?:\/\/[^\s<>()"'\]]+/g) ?? [];
  return [...new Set(urls.map((u) => u.replace(/[.,;:!?]+$/, "")))];
}

export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u);
    url.hash = "";
    for (const p of [...url.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(p)) url.searchParams.delete(p);
    return url.toString().replace(/\/$/, "");
  } catch {
    return u;
  }
}
