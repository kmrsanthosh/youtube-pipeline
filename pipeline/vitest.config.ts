import { defineConfig } from "vitest/config";

// Only our tests: video folders contain generated Playwright scripts that aren't unit tests.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], setupFiles: ["test/setup.ts"] } });
