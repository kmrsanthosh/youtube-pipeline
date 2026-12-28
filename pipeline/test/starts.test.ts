// The test runner reads pictures and styles that Node itself can't: a stage that pulls in a drawing file passes every
// other test and stops the program from starting. So it is started here for real.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const load = (file: string) => spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `await import(${JSON.stringify(`./${file}`)}); process.exit(0)`], { cwd: ROOT, encoding: "utf8", timeout: 60_000 });

describe("outside the test runner", () => {
  it("loads every stage of the pipeline", () => {
    const r = load("src/pipeline.ts");
    expect(r.stderr).not.toMatch(/ERR_|Error:/);
    expect(r.status).toBe(0);
  }, 60_000);
});
