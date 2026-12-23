// Who already holds the first page for a search phrase, so a new channel can aim where it can win.
// Uses the official YouTube Data API, with a free key in YOUTUBE_API_KEY. Without one the pipeline
// works as before, choosing phrases by demand alone. Each phrase costs one search call and two small
// lookups; the default daily quota covers dozens.

export interface PhraseField {
  phrase: string;
  /** Median views and age of the ten results that rank now. */
  medianViews: number;
  medianAgeDays: number;
  /** Results from channels under 100,000 subscribers: proof that a small channel can rank here. */
  smallChannels: number;
  results: number;
  top: { title: string; channel: string; views: number }[];
}

export interface SearchField {
  look(phrase: string): Promise<PhraseField | null>;
}

const API = "https://www.googleapis.com/youtube/v3/";
const SMALL = 100_000;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0;
};

export class YouTubeSearchField implements SearchField {
  constructor(private readonly key: string, private readonly opts: { language?: string; region?: string } = {}, private readonly get: typeof fetch = fetch) {}

  private async call<T>(path: string, params: Record<string, string>): Promise<T> {
    // The key goes in a header, so it never lands in a logged address.
    const res = await this.get(`${API}${path}?${new URLSearchParams(params)}`, { headers: { "X-Goog-Api-Key": this.key }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`YouTube Data API HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  async look(phrase: string): Promise<PhraseField | null> {
    const found = await this.call<{ items?: { id?: { videoId?: string } }[] }>("search", {
      part: "id", type: "video", maxResults: "10", q: phrase, relevanceLanguage: this.opts.language ?? "en", regionCode: (this.opts.region ?? "us").toUpperCase(),
    });
    const ids = (found.items ?? []).flatMap((i) => (i.id?.videoId ? [i.id.videoId] : []));
    if (!ids.length) return null;
    const videos = (await this.call<{ items?: { snippet: { title: string; channelTitle: string; channelId: string; publishedAt: string }; statistics?: { viewCount?: string } }[] }>("videos", { part: "snippet,statistics", id: ids.join(",") })).items ?? [];
    const channels = (await this.call<{ items?: { id: string; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] }>("channels", { part: "statistics", id: [...new Set(videos.map((v) => v.snippet.channelId))].join(",") })).items ?? [];
    const small = new Set(channels.filter((c) => !c.statistics?.hiddenSubscriberCount && Number(c.statistics?.subscriberCount ?? Infinity) < SMALL).map((c) => c.id));
    const views = videos.map((v) => Number(v.statistics?.viewCount ?? 0));
    return {
      phrase,
      medianViews: Math.round(median(views)),
      medianAgeDays: Math.round(median(videos.map((v) => (Date.now() - Date.parse(v.snippet.publishedAt)) / 86_400_000))),
      smallChannels: videos.filter((v) => small.has(v.snippet.channelId)).length,
      results: videos.length,
      top: videos.slice(0, 5).map((v, i) => ({ title: v.snippet.title, channel: v.snippet.channelTitle, views: views[i]! })),
    };
  }
}

/** One line per phrase, easiest first: small channels rank, and what ranks is old. */
export function describeField(fields: PhraseField[]): string {
  const ease = (f: PhraseField) => f.smallChannels / Math.max(1, f.results) + Math.min(1, f.medianAgeDays / 1500) * 0.5;
  return [...fields]
    .sort((a, b) => ease(b) - ease(a))
    .map((f) => `- "${f.phrase}": ${f.smallChannels} of ${f.results} results come from channels under 100,000 subscribers; median ${f.medianViews.toLocaleString("en-US")} views, ${f.medianAgeDays} days old. Now ranking: ${f.top.slice(0, 3).map((t) => `"${t.title}" (${t.channel})`).join("; ")}`)
    .join("\n");
}
