// Renders a composition to final video as fast as this machine can at full quality.
//
// One browser draws everything through a single graphics process, which holds the 4050 back however
// many tabs it has. So the film is cut into parts, and `gpu.browsers` browsers work through them
// side by side. Each part is encoded with the film's own settings and starts on a key frame, so the
// parts are joined without encoding them again. The sound goes on once, whole, at the end: no joins.
import fs from "node:fs";
import path from "node:path";
import type { VideoConfig } from "remotion";
import type { Config } from "./config";
import { ffmpeg } from "./media";
import { renderQuality } from "./render-quality";

export interface FilmJob {
  serveUrl: string;
  composition: VideoConfig;
  inputProps: Record<string, unknown>;
  /** The film's only sound, from its first frame. Clips inside the composition are muted. */
  audio: string | null;
  output: string;
  maxScale?: number;
  onProgress?: (fraction: number) => void;
}

/**
 * Even parts of at most `longest` frames, the same number for each browser. Short enough that both
 * browsers finish together when one half of the film is slower to draw; long enough that starting
 * a part (a few seconds) doesn't count.
 */
export function filmParts(frames: number, browsers: number, longest = 1200): [number, number][] {
  const count = Math.min(frames, browsers * Math.ceil(frames / longest / browsers));
  return Array.from({ length: count }, (_, i) => [Math.round((i * frames) / count), Math.round(((i + 1) * frames) / count) - 1]);
}

export async function renderFilm(config: Config, job: FilmJob): Promise<void> {
  const { makeCancelSignal, renderMedia } = await import("@remotion/renderer");
  const total = job.composition.durationInFrames;
  const parts = filmParts(total, config.gpu.browsers);
  const dir = `${job.output}.parts`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const { audioBitrate, ...quality } = renderQuality(config, { maxScale: job.maxScale });
  const { cancelSignal, cancel } = makeCancelSignal();
  const files = parts.map((_, i) => path.join(dir, `${String(i).padStart(4, "0")}.ts`));
  const drawn = parts.map(() => 0);
  let next = 0;
  let failed = false;
  const work = async () => {
    while (next < parts.length && !failed) {
      const i = next++;
      await renderMedia({
        serveUrl: job.serveUrl,
        composition: job.composition,
        inputProps: job.inputProps,
        ...quality,
        codec: "h264-ts", // the same H.264, in a wrapper that can be joined end to end
        muted: true,
        concurrency: config.gpu.tabs,
        frameRange: parts[i]!,
        outputLocation: files[i]!,
        cancelSignal,
        onProgress: ({ progress }) => {
          drawn[i] = progress * (parts[i]![1] - parts[i]![0] + 1);
          job.onProgress?.(drawn.reduce((a, b) => a + b, 0) / total);
        },
      });
    }
  };
  try {
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(config.gpu.browsers, parts.length) }, () =>
        work().catch((e) => {
          // The first failure stops the other browser; its own "cancelled" error is not the news.
          if (failed) return;
          failed = true;
          cancel();
          throw e;
        }),
      ),
    );
    for (const r of results) if (r.status === "rejected") throw r.reason;
    const fps = job.composition.fps;
    await ffmpeg([
      "-i", `concat:${files.join("|")}`,
      ...(job.audio ? ["-i", job.audio, "-map", "0:v:0", "-map", "1:a:0", "-c:a", "libfdk_aac", "-b:a", audioBitrate, "-ar", "48000", "-ac", "2"] : ["-map", "0:v:0"]),
      "-c:v", "copy", "-r", String(fps), "-video_track_timescale", "90000",
      "-t", (total / fps).toFixed(4), "-movflags", "+faststart", "-f", "mp4", job.output,
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
