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
import { pipelineRoot } from "../core/config";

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
  // The tutorial channel signs in on its own, but may share the documentary channel's Google app.
  const file = [dataRoot, pipelineRoot()].map((r) => path.join(secretsDir(r), "youtube-client.json")).find((f) => fs.existsSync(f)) ?? path.join(secretsDir(dataRoot), "youtube-client.json");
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

/** What YouTube says about an uploaded video. */
export interface RemoteStatus {
  privacy: string;
  /** When it goes public; for a public one, when it did (you can publish a scheduled video early in Studio). */
  publishAt: string | null;
  /** uploaded, processed, failed, rejected or deleted, with YouTube's reason when it gives one. */
  upload: string;
  reason: string | null;
}

/** The YouTube calls publishing needs; tests use a stand-in. */
export interface Publisher {
  upload(r: UploadRequest, onProgress?: (pct: number) => void): Promise<string>;
  setThumbnail(videoId: string, png: string): Promise<void>;
  addCaptions(videoId: string, srt: string, language: string): Promise<void>;
  addToPlaylist(videoId: string, playlistId: string): Promise<void>;
  /** What reached the channel last, private videos included, newest first. */
  latest(): Promise<{ videoId: string; title: string; uploadedAt: string }[]>;
  /** A video with exactly this title that reached the channel at or after `since`. */
  findRecent(title: string, since: string): Promise<string | null>;
  status(videoIds: string[]): Promise<Map<string, RemoteStatus>>;
  /** Changes when a video that isn't public yet goes public. */
  move(videoId: string, publishAt: string): Promise<void>;
}

export const signedIn = (dataRoot: string) => fs.existsSync(path.join(secretsDir(dataRoot), "youtube-token.json"));

/** Public data (views, titles, channels), asked for with the channel's own sign-in. */
export function signedInApi(dataRoot: string): (what: string, params: Record<string, string>) => Promise<unknown> {
  const client = authedClient(dataRoot);
  return async (what, params) => (await client.request({ url: `https://www.googleapis.com/youtube/v3/${what}?${new URLSearchParams(params)}`, timeout: 20_000 })).data;
}

/** The same with a free API key, which goes in a header so that it never lands in a logged address. */
export function keyedApi(key: string): (what: string, params: Record<string, string>) => Promise<unknown> {
  return async (what, params) => {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/${what}?${new URLSearchParams(params)}`, { headers: { "X-Goog-Api-Key": key }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`YouTube Data API HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  };
}

type ApiError = Error & { status?: number; code?: number | string; errors?: { reason?: string }[]; response?: { status?: number; data?: { error?: unknown } } };

/** YouTube answered and said no, so nothing was uploaded. Anything else (a dropped connection) leaves that open. */
export function refusedByYouTube(e: unknown): boolean {
  const s = Number((e as ApiError).response?.status ?? (e as ApiError).status);
  return s >= 400 && s < 500;
}

/** True when the saved sign-in no longer works. */
export const signInExpired = (e: unknown) => /invalid_grant|invalid_token|unauthorized_client|Not signed in to YouTube/i.test((e as Error).message) || (e as ApiError).response?.data?.error === "invalid_grant" || Number((e as ApiError).response?.status) === 401;

/** The usual refusals in plain words. */
export function plainError(e: unknown): Error {
  const err = e as ApiError;
  const inside = err.response?.data?.error as { errors?: { reason?: string }[] } | undefined;
  const reason = err.errors?.[0]?.reason ?? inside?.errors?.[0]?.reason ?? "";
  const say: Record<string, string> = {
    quotaExceeded: "Google's daily limit for this app is used up. It resets at midnight Pacific time; run it again after that",
    uploadLimitExceeded: "YouTube's daily upload limit for this channel is reached. Run it again tomorrow",
    youtubeSignupRequired: "the signed-in Google account has no YouTube channel. Sign in again with the account that owns it",
    invalidPublishAt: "YouTube refused the publish time",
    invalidDescription: "YouTube refused the description (too long, or it holds < or >)",
    invalidTitle: "YouTube refused the title (100 characters at most, no < or >)",
    invalidTags: "YouTube refused the tags",
  };
  return say[reason] ? new Error(`${say[reason]}.`, { cause: e }) : err;
}

export class YouTubePublisher implements Publisher {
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

  async latest() {
    const mine = await this.yt.channels.list({ part: ["contentDetails"], mine: true });
    const uploads = mine.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) return [];
    const list = await this.yt.playlistItems.list({ part: ["snippet"], playlistId: uploads, maxResults: 50 });
    return (list.data.items ?? []).flatMap(({ snippet: s }) => (s?.resourceId?.videoId ? [{ videoId: s.resourceId.videoId, title: s.title ?? "", uploadedAt: s.publishedAt ?? "" }] : []));
  }

  async findRecent(title: string, since: string): Promise<string | null> {
    // A minute's grace: this computer's clock and YouTube's differ a little.
    const from = Date.parse(since) - 60_000;
    return (await this.latest()).find((v) => v.title === title && Date.parse(v.uploadedAt) >= from)?.videoId ?? null;
  }

  async status(videoIds: string[]): Promise<Map<string, RemoteStatus>> {
    const out = new Map<string, RemoteStatus>();
    for (let i = 0; i < videoIds.length; i += 50) {
      const r = await this.yt.videos.list({ part: ["status", "snippet"], id: videoIds.slice(i, i + 50) });
      for (const v of r.data.items ?? []) if (v.id) out.set(v.id, { privacy: v.status?.privacyStatus ?? "", publishAt: (v.status?.privacyStatus === "public" ? v.snippet?.publishedAt : v.status?.publishAt) ?? null, upload: v.status?.uploadStatus ?? "", reason: v.status?.rejectionReason ?? v.status?.failureReason ?? null });
    }
    return out;
  }

  async move(videoId: string, publishAt: string) {
    const now = (await this.yt.videos.list({ part: ["status"], id: [videoId] })).data.items?.[0]?.status;
    if (!now) throw new Error("that video isn't on YouTube any more");
    if (now.privacyStatus !== "private") throw new Error(`that video is already ${now.privacyStatus}; YouTube can only schedule a private one`);
    // An update replaces the whole status, so everything else goes back as it was.
    const { selfDeclaredMadeForKids, containsSyntheticMedia, embeddable, license, publicStatsViewable } = now;
    await this.yt.videos.update({ part: ["status"], requestBody: { id: videoId, status: { privacyStatus: "private", publishAt, selfDeclaredMadeForKids, containsSyntheticMedia, embeddable, license, publicStatsViewable } } });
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
