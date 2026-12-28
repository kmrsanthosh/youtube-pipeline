// The videos a new one has to beat: real ones from channels like this, with their thumbnails. Taken from the
// topic scout's last look at YouTube; pictures come from YouTube's public image server and are only looked at.
import fs from "node:fs";
import path from "node:path";
import { log } from "../core/log";
import { looksLikeFiction, type Radar, type RadarFilm, type TopicRadar } from "./topic-radar";

export interface Rival {
  title: string;
  /** The thumbnail, as a JPEG file. */
  file: string;
  views: number;
  times: number | null;
}

export interface Rivals {
  /** An even sample, from flops to hits: what a new thumbnail is measured against. */
  ordinary: Rival[];
  /** What far outdid its own channel's usual lately: what the packager learns from. */
  hits: Rival[];
}

const ORDINARY = 24;
const HITS = 10;
/** What people click changes slowly, so a month-old look still serves. */
const FRESH_DAYS = 45;

/** The newest look at YouTube on disk, from the scout or from an earlier packaging. */
export function latestRadar(dataRoot: string): { radar: Radar; day: string } | null {
  const scout = path.join(dataRoot, "scout");
  const own = path.join(dataRoot, "data", "rivals");
  const files = [
    ...(fs.existsSync(scout) ? fs.readdirSync(scout).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).map((d) => ({ day: d, file: path.join(scout, d, "radar.json") })) : []),
    ...(fs.existsSync(own) ? fs.readdirSync(own).flatMap((f) => { const m = /^radar-(\d{4}-\d\d-\d\d)\.json$/.exec(f); return m ? [{ day: m[1]!, file: path.join(own, f) }] : []; }) : []),
  ].filter((x) => fs.existsSync(x.file)).sort((a, b) => b.day.localeCompare(a.day));
  return files[0] ? { radar: JSON.parse(fs.readFileSync(files[0].file, "utf8")) as Radar, day: files[0].day } : null;
}

const even = <T>(xs: T[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor(((i + 0.5) * xs.length) / n)]!));

export async function findRivals(dataRoot: string, radar: TopicRadar | null, opts: { fetcher?: (url: string) => Promise<Buffer | null>; now?: Date } = {}): Promise<Rivals | null> {
  const now = opts.now ?? new Date();
  const dir = path.join(dataRoot, "data", "rivals");
  let seen = latestRadar(dataRoot);
  if (radar && (!seen || now.getTime() - Date.parse(seen.day) > FRESH_DAYS * 86_400_000)) {
    try {
      const fresh = await radar.scan(now);
      if (fresh.ordinary.length) {
        const day = now.toISOString().slice(0, 10);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `radar-${day}.json`), JSON.stringify(fresh, null, 2) + "\n");
        seen = { radar: fresh, day };
      }
    } catch (e) {
      log.warn(`package: YouTube wasn't read (${(e as Error).message.slice(0, 120)})`);
    }
  }
  if (!seen) return null;
  const fetcher = opts.fetcher ?? download;
  const get = async (f: RadarFilm): Promise<Rival[]> => {
    const file = path.join(dir, `${f.id.replace(/[^\w-]/g, "")}.jpg`);
    if (!fs.existsSync(file)) {
      const bytes = (await fetcher(`https://i.ytimg.com/vi/${f.id}/hq720.jpg`)) ?? (await fetcher(`https://i.ytimg.com/vi/${f.id}/mqdefault.jpg`));
      if (!bytes) return [];
      fs.mkdirSync(dir, { recursive: true });
      // Whole or not there: another film may be reading it.
      fs.writeFileSync(`${file}.${process.pid}`, bytes);
      fs.renameSync(`${file}.${process.pid}`, file);
    }
    return [{ title: f.title, file, views: f.views, times: f.times }];
  };
  const all = async (films: RadarFilm[]) => (await Promise.all(films.map(get))).flat();
  const honest = (f: RadarFilm) => !looksLikeFiction(f.title);
  const hits = seen.radar.breakouts.filter(honest).slice(0, HITS);
  const taken = new Set(hits.map((h) => h.id));
  return { ordinary: await all(even(seen.radar.ordinary.filter((f) => honest(f) && !taken.has(f.id)), ORDINARY)), hits: await all(hits) };
}

/** YouTube answers with a small grey picture when there is none of that size. */
async function download(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    return bytes && bytes.length > 2500 && bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
  } catch {
    return null;
  }
}
