import { describe, expect, it } from "vitest";
import { LANES, NIGHT, PRINT, onPaper } from "../render/palette";

function luminance(hex: string) {
  const linear = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

describe("documentary palette", () => {
  it("keeps text and each comparison readable on their intended surfaces", () => {
    for (const ink of [PRINT.ink, PRINT.graphite, ...LANES]) {
      expect((luminance(PRINT.paper) + 0.05) / (luminance(ink) + 0.05)).toBeGreaterThan(4.5);
    }
    expect((luminance(PRINT.marker) + 0.05) / (luminance(PRINT.ink) + 0.05)).toBeGreaterThan(7);
    for (const light of [NIGHT.type, NIGHT.secondary, NIGHT.signal]) {
      expect((luminance(light) + 0.05) / (luminance(NIGHT.base) + 0.05)).toBeGreaterThan(7);
    }
  });

  it("changes ink when a photograph fills the background", () => {
    const figure = {type:"number", display:"10", label:"units"} as const;
    expect(onPaper(figure)).toBe(true);
    expect(onPaper({...figure, backdrop:{src:"image.jpg",credit:"",focus:{x:0.5,y:0.5}}})).toBe(false);
  });
});
