// The encoder settings every Remotion render shares, chosen for quality first:
// - frames are captured as PNG (lossless) rather than JPEG at quality 80, so text, thin pen lines
//   and the paper grain aren't compressed twice;
// - the file is tagged BT.709 (what YouTube expects for HD) rather than full-range JPEG colour,
//   which YouTube can show washed out or crushed;
// - render.scale 2 renders the 1080p design at 3840x2160. YouTube encodes 4K uploads at a much
//   higher bitrate and with better codecs, and that carries down to viewers watching at 1080p.
import type { Config } from "./config";

export function renderQuality(config: Config, opts: { maxScale?: number } = {}) {
  const r = config.render;
  return {
    codec: "h264" as const,
    crf: r.crf,
    x264Preset: r.x264Preset,
    imageFormat: r.frameFormat,
    ...(r.frameFormat === "jpeg" ? { jpegQuality: 95 } : {}),
    colorSpace: "bt709" as const,
    pixelFormat: "yuv420p" as const,
    scale: Math.min(r.scale, opts.maxScale ?? r.scale),
    audioBitrate: "320k" as const,
    chromiumOptions: { gl: "angle" as const },
  };
}
