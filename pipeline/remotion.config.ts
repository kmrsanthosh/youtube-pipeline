// Settings for Remotion's own commands (`npm run studio` and `npx remotion render`). The pipeline
// doesn't read this file: its renders get the same options from src/core/gpu.ts.
import { Config } from "@remotion/cli/config";
import { CHROMIUM_OPTIONS } from "./src/core/gpu";

Config.setChromiumOpenGlRenderer(CHROMIUM_OPTIONS.gl);
Config.setChromiumFlags(CHROMIUM_OPTIONS.flags);
