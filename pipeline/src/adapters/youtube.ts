// YouTube Data and Analytics APIs. Sign-in is the desktop OAuth flow: you create an OAuth client
// ("Desktop app") in Google Cloud, save its JSON as data/secrets/youtube-client.json, and run
// `pipe youtube-auth` once. Tokens stay in data/secrets/ (git-ignored), never in prompts.
// Note: OAuth apps left in "Testing" status issue refresh tokens that expire after seven days.
import { exec as execCb } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { youtube, type youtube_v3 } from "@googleapis/youtube";
import { youtubeAnalytics } from "@googleapis/youtubeanalytics";
import { OAuth2Client, type Credentials } from "google-auth-library";

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl", // thumbnails, captions, playlists
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
];

export function secretsDir(dataRoot: string): string {
  return path.join(dataRoot, "data", "secrets");
}

function readClient(dataRoot: string): { clientId: string; clientSecret: string } {
  const file = path.join(secretsDir(dataRoot), "youtube-client.json");
  if (!fs.existsSync(file)) {
    throw new Error(
      `No OAuth client at ${file}. In Google Cloud: enable the YouTube Data API v3 and YouTube Analytics API, ` +
        `create an OAuth client of type "Desktop app", download its JSON and save it there.`,
    );
  }
  const j = JSON.parse(fs.readFileSync(file, "utf8")) as { installed?: { client_id: string; client_secret: string } };
  if (!j.installed) throw new Error(`${file} isn't a "Desktop app" OAuth client (no "installed" section)`);
  return { clientId: j.installed.client_id, clientSecret: j.installed.client_secret };
}

/** One-time browser sign-in on a local loopback port. */
export async function authorize(dataRoot: string): Promise<string> {
  const { clientId, clientSecret } = readClient(dataRoot);
  const server = http.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const redirect = `http://127.0.0.1:${port}`;
  const client = new OAuth2Client({ clientId, clientSecret, redirectUri: redirect });
  const url = client.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });
  console.log(`\nOpen this link to sign in with the Google account that owns the channel:\n${url}\n`);
  if (process.platform === "win32") execCb(`start "" "${url}"`);
  const code = await new Promise<string>((resolve, reject) => {
    server.on("request", (req, res) => {
      const u = new URL(req.url ?? "/", redirect);
      const c = u.searchParams.get("code");
      const err = u.searchParams.get("error");
      res.end(c ? "Signed in. You can close this tab." : `Sign-in failed: ${err ?? "no code"}`);
      if (c) resolve(c);
      else if (err) reject(new Error(err));
    });
  });
  server.close();
  const { tokens } = await client.getToken(code);
  saveTokens(dataRoot, tokens);
  return path.join(secretsDir(dataRoot), "youtube-token.json");
}

function saveTokens(dataRoot: string, tokens: Credentials) {
  const file = path.join(secretsDir(dataRoot), "youtube-token.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const prev = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Credentials) : {};
  fs.writeFileSync(file, JSON.stringify({ ...prev, ...tokens }, null, 2), { mode: 0o600 });
}

export function authedClient(dataRoot: string): OAuth2Client {
  const { clientId, clientSecret } = readClient(dataRoot);
  const file = path.join(secretsDir(dataRoot), "youtube-token.json");
  if (!fs.existsSync(file)) throw new Error("Not signed in to YouTube: run `npm run pipe -- youtube-auth` first");
  const client = new OAuth2Client({ clientId, clientSecret });
  client.setCredentials(JSON.parse(fs.readFileSync(file, "utf8")) as Credentials);
  client.on("tokens", (t) => saveTokens(dataRoot, t));
  return client;
}

export interface UploadRequest {
  file: string;
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  language: string;
  publishAt: string;
  notifySubscribers: boolean;
  containsSyntheticMedia: boolean;
  hasPaidProductPlacement: boolean;
  /** Translated title and description per language code. */
  localizations?: Record<string, { title: string; description: string }>;
}

/** The exact videos.insert parameters (also what --dry-run prints). */
export function insertParams(r: UploadRequest): youtube_v3.Params$Resource$Videos$Insert {
  return {
    part: ["snippet", "status", "paidProductPlacementDetails", ...(r.localizations && Object.keys(r.localizations).length ? ["localizations"] : [])],
    notifySubscribers: r.notifySubscribers,
    requestBody: {
      snippet: {
        title: r.title,
        description: r.description,
        tags: r.tags,
        categoryId: r.categoryId,
        defaultLanguage: r.language,
        defaultAudioLanguage: r.language,
      },
      status: {
        // Always private with a scheduled time: the API makes an upload public if no privacy is set.
        privacyStatus: "private",
        publishAt: r.publishAt,
        selfDeclaredMadeForKids: false,
        containsSyntheticMedia: r.containsSyntheticMedia,
        embeddable: true,
      },
      // No default since November 16, 2026: "no sponsor" must be sent as false.
      paidProductPlacementDetails: { hasPaidProductPlacement: r.hasPaidProductPlacement },
      ...(r.localizations && Object.keys(r.localizations).length ? { localizations: r.localizations } : {}),
    },
  };
}

export class YouTubePublisher {
  private readonly yt: youtube_v3.Youtube;
  constructor(auth: OAuth2Client) {
    this.yt = youtube({ version: "v3", auth });
  }

  async upload(r: UploadRequest, onProgress?: (pct: number) => void): Promise<string> {
    const size = fs.statSync(r.file).size;
    const res = await this.yt.videos.insert(
      { ...insertParams(r), media: { body: fs.createReadStream(r.file) } },
      { onUploadProgress: (e: { bytesRead: number }) => onProgress?.(Math.round((e.bytesRead / size) * 100)) },
    );
    if (!res.data.id) throw new Error("YouTube returned no video id");
    return res.data.id;
  }

  async setThumbnail(videoId: string, png: string) {
    await this.yt.thumbnails.set({ videoId, media: { mimeType: "image/png", body: fs.createReadStream(png) } });
  }

  async addCaptions(videoId: string, srt: string, language: string) {
    await this.yt.captions.insert({
      part: ["snippet"],
      requestBody: { snippet: { videoId, language, name: "English", isDraft: false } },
      media: { mimeType: "application/x-subrip", body: fs.createReadStream(srt) },
    });
  }

  async addToPlaylist(videoId: string, playlistId: string) {
    await this.yt.playlistItems.insert({ part: ["snippet"], requestBody: { snippet: { playlistId, resourceId: { kind: "youtube#video", videoId } } } });
  }
}

export interface VideoStats {
  views: number;
  minutesWatched: number;
  averageViewPercentage: number;
  averageViewDurationSec: number;
  subscribersGained: number;
  estimatedRevenue: number | null;
}

export class YouTubeAnalytics {
  private readonly ya;
  constructor(auth: OAuth2Client) {
    this.ya = youtubeAnalytics({ version: "v2", auth });
  }

  async stats(videoId: string, startDate: string, endDate: string): Promise<VideoStats> {
    const base = { ids: "channel==MINE", startDate, endDate, filters: `video==${videoId}` };
    const r = await this.ya.reports.query({ ...base, metrics: "views,estimatedMinutesWatched,averageViewPercentage,averageViewDuration,subscribersGained" });
    const row = (r.data.rows?.[0] ?? []) as number[];
    let revenue: number | null = null;
    try {
      const m = await this.ya.reports.query({ ...base, metrics: "estimatedRevenue" });
      revenue = Number((m.data.rows?.[0] as number[] | undefined)?.[0] ?? 0);
    } catch {
      // needs the monetary scope and a monetized channel
    }
    return {
      views: Number(row[0] ?? 0),
      minutesWatched: Number(row[1] ?? 0),
      averageViewPercentage: Number(row[2] ?? 0),
      averageViewDurationSec: Number(row[3] ?? 0),
      subscribersGained: Number(row[4] ?? 0),
      estimatedRevenue: revenue,
    };
  }

  /** What people had typed when they found the video in YouTube search, most views first. */
  async searchTerms(videoId: string, startDate: string, endDate: string): Promise<{ term: string; views: number }[]> {
    const r = await this.ya.reports.query({
      ids: "channel==MINE",
      startDate,
      endDate,
      metrics: "views",
      dimensions: "insightTrafficSourceDetail",
      filters: `video==${videoId};insightTrafficSourceType==YT_SEARCH`,
      sort: "-views",
      maxResults: 25,
    });
    return ((r.data.rows ?? []) as [string, number][]).map(([term, views]) => ({ term, views: Number(views) }));
  }

  /** Audience retention: share of viewers still watching at each 1% of the video. */
  async retention(videoId: string, startDate: string, endDate: string): Promise<{ ratio: number; watch: number }[]> {
    const r = await this.ya.reports.query({
      ids: "channel==MINE",
      startDate,
      endDate,
      metrics: "audienceWatchRatio",
      dimensions: "elapsedVideoTimeRatio",
      filters: `video==${videoId};audienceType==ORGANIC`,
    });
    return ((r.data.rows ?? []) as number[][]).map((row) => ({ ratio: Number(row[0]), watch: Number(row[1]) }));
  }
}
