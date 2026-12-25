// Which graphics card draws the pictures. On a laptop with two, Windows gives a browser the
// power-saving one (Intel) unless told otherwise, and Remotion's own `gl` option only chooses the
// graphics API, not the card. So every browser that draws for a film gets the flag below, and
// before a render the pipeline looks at which card it really got.
import type { Config } from "./config";
import { log } from "./log";

/** Chrome's own switch for "use the fast card". It is spelled with underscores. */
const FAST_CARD = "force_high_performance_gpu";

/** For browsers started through Playwright. */
export const GPU_ARGS = [`--${FAST_CARD}`];

/** For everything Remotion opens: stills and compositions as well as videos. Without `gl`, it draws on the processor. */
export const CHROMIUM_OPTIONS = { gl: "angle" as const, flags: { [FAST_CARD]: true } };

/** Does this card's name satisfy `gpu.require`? Empty accepts any card. */
export const rightCard = (name: string, require: string) => name.toLowerCase().includes(require.trim().toLowerCase());

export const wrongCard = (what: string, name: string, require: string) =>
  `${what} would draw on "${name}", not on the ${require} card. Check that the card is on (nvidia-smi should list it) and its driver works, then run again. To allow any card, set gpu.require to "" in config.yaml`;

/** The card Remotion's browser draws with, asked of the browser itself, started with the flags a render uses. */
export async function browserCard(): Promise<string> {
  const { ensureBrowser } = await import("@remotion/renderer");
  const status = await ensureBrowser();
  if (!("path" in status)) throw new Error("Remotion's browser is missing and could not be downloaded");
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ executablePath: status.path, headless: true, args: [`--use-gl=${CHROMIUM_OPTIONS.gl}`, "--ignore-gpu-blocklist", ...GPU_ARGS] });
  try {
    const page = await browser.newPage();
    return (await page.evaluate(`(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl && gl.getExtension("WEBGL_debug_renderer_info");
      return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "no graphics card";
    })()`)) as string;
  } finally {
    await browser.close();
  }
}

let checked: Promise<string> | null = null;

/** Gets Remotion's browser ready and stops the render if it isn't on the card `gpu.require` names. */
export async function prepareRenderBrowser(config: Config): Promise<void> {
  const first = !checked;
  const card = await (checked ??= browserCard().catch((e) => {
    checked = null; // a failed look is tried again next time
    throw e;
  }));
  if (!rightCard(card, config.gpu.require)) throw new Error(wrongCard("The render", cardName(card), config.gpu.require));
  if (first) log.info(`rendering on ${cardName(card)}`);
}

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028E1) Direct3D11 …)" → "NVIDIA GeForce RTX 4050 Laptop GPU" */
export const cardName = (renderer: string) => /^ANGLE \([^,]+, (.+?) \(0x/.exec(renderer)?.[1] ?? renderer;
