// What people are watching now, in numbers: recent films that far outdid their own channel's usual
// views, and what YouTube holds on a subject. The topic scout uses both, so that it never has to
// guess an audience. Reads public data through the official YouTube Data API, with the channel's own
// sign-in or a key. Listing a channel's films costs 2 of the 10,000 daily units, a search costs 100.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { log } from "../core/log";

export interface RadarFilm {
  id: string;
  title: string;
  channel: string;
  subs: number;
  views: number;
  ageDays: number;
  minutes: number;
  /** Views against the median of the same channel's films; null when it has too few to say. */
  times: number | null;
}

export interface Radar {
  /** Recent films that did many times their channel's usual, best first. */
  breakouts: RadarFilm[];
  /** Films picked blindly from the same channels, whatever they did: what a new title is measured against. */
  ordinary: RadarFilm[];
  /** This channel's own public films. */
  own: RadarFilm[];
}

/** What YouTube holds on one subject, from the last two years. */
export interface SubjectField {
  query: string;
  /** Films whose title names the subject, most watched first. */
  films: RadarFilm[];
}

export interface TopicRadar {
  readonly units: number;
  scan(now: Date): Promise<Radar>;
  look(query: string, names: string[], now: Date): Promise<SubjectField>;
}

export type ApiCall = (path: string, params: Record<string, string>) => Promise<unknown>;

const DAY = 86_400_000;
export const SMALL_CHANNEL = 100_000;
/** Shorter films are another format, and a film this new hasn't found its audience yet. */
const MIN_MINUTES = 4;
const SETTLED_DAYS = 7;
const RECENT_DAYS = 120;
/** A channel needs this many films before "its usual views" means anything. */
const ENOUGH_FILMS = 5;
const MAX_FOUND = 150;

/** Titles of factual films about companies, money and things people buy, as against fiction, music and craft. */
const ON_TOPIC = /compan|brand|business|empire|[$£€]|billion|million|collapse|bankrupt|fraud|scam|stor(e|es)\b|restaurant|price|rent\b|industry|economy|decline|downfall|lost everything|killed|owns?\b|apple|google|microsoft|amazon|nike|walmart|mcdonald|tesla/i;
/** Read-aloud stories of revenge and riches use the same words as business films. */
const FICTION = /\breborn\b|(hours|minutes|days) later|\buntil (he|she|they)\b|\b(my|his|her) (boss|wife|husband|ex|bonus|son|daughter|father|mother|family)\b|\bthe ceo\b|\bbillionaire('s)? (wife|husband|son|daughter|ceo)\b|\b(he|she) (quit|regretted|froze|begged)\b/i;
export const looksLikeFiction = (title: string) => FICTION.test(title);
const latin = (s: string) => (s.match(/[^\u0000-\u024f\u2000-\u20cf\u2100-\u214f]/g) ?? []).length <= 2;

const VideoList = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({ title: z.string(), channelId: z.string(), channelTitle: z.string(), publishedAt: z.string(), defaultAudioLanguage: z.string().optional() }),
    statistics: z.object({ viewCount: z.string().optional() }).default({}),
    contentDetails: z.object({ duration: z.string().optional() }).default({}),
    status: z.object({ privacyStatus: z.string().optional() }).optional(),
  })).default([]),
});
const ChannelList = z.object({ items: z.array(z.object({ id: z.string(), statistics: z.object({ subscriberCount: z.string().optional() }).default({}) })).default([]) });
const PlaylistItems = z.object({ items: z.array(z.object({ contentDetails: z.object({ videoId: z.string() }) })).default([]) });
const SearchList = z.object({ items: z.array(z.object({ id: z.object({ videoId: z.string().optional() }) })).default([]) });
const Known = z.object({ handles: z.record(z.string(), z.string()).default({}), found: z.array(z.string()).default([]) });

export function minutesOf(iso = ""): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  return m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60 : 0;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0;
};
const chunks = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const plain = (s: string) => ` ${s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

type Raw = z.infer<typeof VideoList>["items"][number];

export class YouTubeRadar implements TopicRadar {
  units = 0;
  private stopped = false;

  constructor(
    private readonly api: ApiCall,
    private readonly opts: {
      /** Handles of channels to follow, without the @. */
      watch: string[];
      /** Searches that find small channels having a hit now. */
      discover: string[];
      maxUnits: number;
      /** Where the channels' ids and the small channels found so far are kept. */
      file: string;
      /** The API was signed in to as the channel, so its own films can be listed. */
      own?: boolean;
    },
  ) {}

  private async call<T>(schema: z.ZodType<T>, what: string, params: Record<string, string>, cost = 1): Promise<T> {
    if (this.stopped || this.units + cost > this.opts.maxUnits) throw new Error("the scout's share of today's YouTube lookups is used up (scout.maxUnits)");
    this.units += cost;
    try {
      return schema.parse(await this.api(what, params));
    } catch (e) {
      // Out of quota: every further call would fail too.
      if (/quota/i.test(String((e as Error).message))) this.stopped = true;
      throw e;
    }
  }

  private async videos(ids: string[]): Promise<Raw[]> {
    const got = await Promise.all(chunks([...new Set(ids)], 50).map((c) => this.call(VideoList, "videos", { part: "snippet,statistics,contentDetails,status", id: c.join(",") })));
    return got.flatMap((g) => g.items);
  }

  private async subscribers(channels: string[]): Promise<Map<string, number>> {
    const got = await Promise.all(chunks([...new Set(channels)], 50).map((c) => this.call(ChannelList, "channels", { part: "statistics", id: c.join(",") })));
    return new Map(got.flatMap((g) => g.items.map((c) => [c.id, Number(c.statistics.subscriberCount ?? 0)] as const)));
  }

  private async search(q: string, params: Record<string, string>): Promise<string[]> {
    const got = await this.call(SearchList, "search", { part: "id", type: "video", q, relevanceLanguage: "en", regionCode: "US", maxResults: "50", ...params }, 100);
    return got.items.flatMap((i) => (i.id.videoId ? [i.id.videoId] : []));
  }

  private film(v: Raw, subs: number, now: Date, times: number | null): RadarFilm {
    return { id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, subs, views: Number(v.statistics.viewCount ?? 0), ageDays: Math.floor((now.getTime() - Date.parse(v.snippet.publishedAt)) / DAY), minutes: Math.round(minutesOf(v.contentDetails.duration)), times };
  }

  private usable = (v: Raw) => (v.status?.privacyStatus ?? "public") === "public" && minutesOf(v.contentDetails.duration) >= MIN_MINUTES && latin(v.snippet.title) && (v.snippet.defaultAudioLanguage ?? "en").startsWith("en");

  /** A channel's newest 50 uploads. Its uploads list has the channel's id with another prefix. */
  private async uploads(channel: string): Promise<Raw[]> {
    const list = await this.call(PlaylistItems, "playlistItems", { part: "contentDetails", playlistId: `UU${channel.slice(2)}`, maxResults: "50" });
    return this.videos(list.items.map((i) => i.contentDetails.videoId));
  }

  async scan(now: Date): Promise<Radar> {
    const known = Known.parse(fs.existsSync(this.opts.file) ? JSON.parse(fs.readFileSync(this.opts.file, "utf8")) : {});
    const quiet = async <T>(what: string, go: () => Promise<T>): Promise<T | null> => {
      try {
        return await go();
      } catch (e) {
        if (!this.stopped) log.info(`topic radar: ${what}: ${(e as Error).message.slice(0, 120)}`);
        return null;
      }
    };
    await each(this.opts.watch.filter((h) => !known.handles[h]), async (h) => {
      const c = await quiet(`@${h}`, () => this.call(ChannelList, "channels", { part: "id", forHandle: h }));
      if (c?.items[0]) known.handles[h] = c.items[0].id;
    });

    // Small channels with a hit now: found by searching, then followed like the others.
    const after = new Date(now.getTime() - RECENT_DAYS * DAY).toISOString();
    const hits: string[] = [];
    await each(this.opts.discover, async (q, i) => {
      hits.push(...((await quiet(`"${q}"`, () => this.search(q, { order: "viewCount", publishedAfter: after, videoDuration: i % 2 ? "medium" : "long" }))) ?? []));
    });
    const seen = ((await quiet("the films found", () => this.videos(hits))) ?? []).filter((v) => this.usable(v) && Number(v.statistics.viewCount ?? 0) >= 50_000 && ON_TOPIC.test(v.snippet.title));
    const followed = new Set(this.opts.watch.flatMap((h) => known.handles[h] ?? []));
    const fresh = [...new Set(seen.map((v) => v.snippet.channelId))].filter((c) => !followed.has(c) && !known.found.includes(c));
    const channels = [...new Set([...followed, ...fresh, ...known.found])].slice(0, followed.size + MAX_FOUND);

    const subs = (await quiet("channel sizes", () => this.subscribers(channels))) ?? new Map<string, number>();
    const films: RadarFilm[] = [];
    const kept: string[] = [];
    await each(channels, async (c) => {
      const all = (await quiet(c, () => this.uploads(c))) ?? [];
      const settled = all.filter((v) => this.usable(v) && now.getTime() - Date.parse(v.snippet.publishedAt) >= SETTLED_DAYS * DAY);
      if (!followed.has(c)) {
        // The search also turns up fiction, music and craft: only channels that mostly make films like ours stay.
        if (settled.length < 3 || settled.filter((v) => ON_TOPIC.test(v.snippet.title)).length < settled.length * 0.4) return;
        if (settled.filter((v) => looksLikeFiction(v.snippet.title)).length > settled.length * 0.15) return;
        kept.push(c);
      }
      const views = (v: Raw) => Number(v.statistics.viewCount ?? 0);
      for (const v of settled) {
        const others = settled.filter((w) => w !== v).map(views);
        films.push(this.film(v, subs.get(c) ?? 0, now, others.length >= ENOUGH_FILMS ? Math.round((views(v) / Math.max(1, median(others))) * 10) / 10 : null));
      }
    });

    let own: RadarFilm[] = [];
    if (this.opts.own) {
      const me = (await quiet("this channel", () => this.call(ChannelList, "channels", { part: "statistics", mine: "true" })))?.items[0];
      if (me) own = ((await quiet("this channel's films", () => this.uploads(me.id))) ?? []).filter(this.usable).map((v) => this.film(v, Number(me.statistics.subscriberCount ?? 0), now, null));
    }

    if (!this.stopped) {
      known.found = kept;
      fs.mkdirSync(path.dirname(this.opts.file), { recursive: true });
      fs.writeFileSync(this.opts.file, JSON.stringify(known, null, 2) + "\n");
    }
    const recent = films.filter((f) => f.ageDays <= RECENT_DAYS);
    return { breakouts: breakoutsOf(recent), ordinary: spread(recent.filter((f) => f.times !== null && ON_TOPIC.test(f.title)), 36), own };
  }

  async look(query: string, names: string[], now: Date): Promise<SubjectField> {
    const ids = await this.search(query, { order: "relevance", publishedAfter: new Date(now.getTime() - 730 * DAY).toISOString() });
    const wanted = names.map(plain).filter((n) => n.trim().length > 1);
    const found = (await this.videos(ids)).filter((v) => this.usable(v) && wanted.some((n) => plain(v.snippet.title).includes(n)));
    const subs = found.length ? await this.subscribers(found.map((v) => v.snippet.channelId)) : new Map<string, number>();
    return { query, films: found.map((v) => this.film(v, subs.get(v.snippet.channelId) ?? 0, now, null)).sort((a, b) => b.views - a.views) };
  }
}

/** A few at a time: quick, without leaning on the service. */
async function each<T>(xs: T[], go: (x: T, i: number) => Promise<void>, atOnce = 8): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(atOnce, xs.length) }, async () => {
    for (let i = next++; i < xs.length; i = next++) await go(xs[i]!, i);
  }));
}

/** Films with a real audience and at least three times their channel's usual, two per channel at most, small channels first among equals. */
export function breakoutsOf(films: RadarFilm[], most = 80): RadarFilm[] {
  const strength = (f: RadarFilm) => Math.log2(f.times ?? 1) + (f.subs < SMALL_CHANNEL ? 1.5 : 0) + Math.log10(f.views) - 5;
  const per = new Map<string, number>();
  return films
    .filter((f) => f.views >= 50_000 && (f.times ?? 0) >= 3)
    .sort((a, b) => strength(b) - strength(a))
    .filter((f) => {
      const n = (per.get(f.channel) ?? 0) + 1;
      per.set(f.channel, n);
      return n <= 2;
    })
    .slice(0, most);
}

/** An even sample from the worst to the best, so that "beats 80% of them" means something. One film per channel first. */
export function spread(films: RadarFilm[], n: number): RadarFilm[] {
  const byId = [...films].sort((a, b) => a.id.localeCompare(b.id));
  const turn = new Map<string, number>();
  const rounds = byId.map((f) => {
    const t = turn.get(f.channel) ?? 0;
    turn.set(f.channel, t + 1);
    return { f, t };
  });
  const pool = rounds.sort((a, b) => a.t - b.t || a.f.id.localeCompare(b.f.id)).slice(0, n * 4).map((x) => x.f).sort((a, b) => (a.times ?? 1) - (b.times ?? 1));
  return pool.length <= n ? pool : Array.from({ length: n }, (_, i) => pool[Math.floor(((i + 0.5) * pool.length) / n)]!);
}

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

export const filmLine = (f: RadarFilm) => `"${f.title}" (${f.channel}, ${short(f.subs)} subscribers): ${short(f.views)} views${f.times ? `, ${f.times}x its usual` : ""}, ${f.ageDays} days old`;
