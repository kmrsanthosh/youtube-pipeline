// The encoder settings every Remotion render shares, chosen for quality first:
// - frames are captured as JPEG at quality 100, not Remotion's 80, so text, thin pen lines and the
//   paper grain survive. PNG is lossless but takes most of a 4K render's time to compress: measured
//   on the finished video, it is no sharper (43.8 dB either way) and half as fast to draw;
// - the file is tagged BT.709 (what YouTube expects for HD) rather than full-range JPEG colour,
//   which YouTube can show washed out or crushed;
// - render.scale 2 renders the 1080p design at 3840x2160. YouTube encodes 4K uploads at a much
//   higher bitrate and with better codecs, and that carries down to viewers watching at 1080p.
import type { Config } from "./config";
import { CHROMIUM_OPTIONS } from "./gpu";

/**
 * Remotion's own hardware encoding takes a bitrate but no quality level, so its x264 arguments are
 * swapped for the card's: its slowest, best preset, aimed at an even quality rather than a size.
 */
export function onTheCard(args: string[], cq: number): string[] {
  const at = args.indexOf("libx264");
  if (at < 0) return args; // the joining step copies the picture as it is
  const out = [...args];
  for (const flag of ["-crf", "-preset"]) {
    const i = out.indexOf(flag);
    if (i >= 0) out.splice(i, 2);
  }
  const nvenc = ["h264_nvenc", "-preset", "p7", "-tune", "hq", "-profile:v", "high", "-rc", "vbr", "-cq", String(cq), "-b:v", "0", "-multipass", "fullres", "-spatial-aq", "1", "-temporal-aq", "1", "-rc-lookahead", "32", "-bf", "3", "-b_ref_mode", "middle"];
  out.splice(out.indexOf("libx264"), 1, ...nvenc);
  return out;
}

export function renderQuality(config: Config, opts: { maxScale?: number } = {}) {
  const r = config.render;
  return {
    codec: "h264" as const,
    crf: r.crf,
    x264Preset: r.x264Preset,
    imageFormat: r.frameFormat,
    ...(r.frameFormat === "jpeg" ? { jpegQuality: 100 } : {}),
    colorSpace: "bt709" as const,
    pixelFormat: "yuv420p" as const,
    scale: Math.min(r.scale, opts.maxScale ?? r.scale),
    audioBitrate: "320k" as const,
    chromiumOptions: CHROMIUM_OPTIONS,
    ...(r.encoder === "nvenc" ? { ffmpegOverride: ({ args }: { args: string[] }) => onTheCard(args, r.cq) } : {}),
  };
}
