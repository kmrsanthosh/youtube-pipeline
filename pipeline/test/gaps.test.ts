import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { duckCurve } from "../src/audio/mix";
import { speechSpans } from "../src/stages/sound";
import { stripDirections } from "../src/adapters/fish";
import { alignWords } from "../src/core/align";
import { loadConfig } from "../src/core/config";
import { candidateSetup } from "../src/evals";
import { cutMs, repeats, shortProblems, shortRequest } from "../src/stages/shorts";

describe("music ducking", () => {
  const speech = speechSpans([
    { startMs: 1000, endMs: 1400 },
    { startMs: 1600, endMs: 2000 }, // 200 ms gap: still one span
    { startMs: 6000, endMs: 7000 }, // 4 s pause before this
  ]);
  it("merges short gaps into one speech span", () => {
    expect(speech).toEqual([[1, 2], [6, 7]]);
  });
  it("sits under speech, opens in pauses, and is down again before the next word", () => {
    const d = duckCurve(speech, 10);
    expect(d[150]).toBeGreaterThan(0.95);
    expect(d[450]).toBeLessThan(0.1); // middle of the pause
    expect(d[600]).toBeGreaterThan(0.85); // the fader moved before the word
  });
});

describe("forced alignment", () => {
  const script = "Northgate made $3.3 billion from fees last year, before anyone shopped.".split(" ");
  it("maps heard words onto the script and interpolates the rest", () => {
    // whisper heard "3.3" without the dollar sign, and missed "last year,".
    const heard = ["Northgate", "made", "3.3", "billion", "from", "fees", "before", "anyone", "shopped."].map((t, i) => ({ text: t, startMs: i * 400, endMs: i * 400 + 300 }));
    const a = alignWords(script, heard, 4000);
    expect(a.times[2]!.heard).toBe(true); // "$3.3" matched "3.3"
    expect(a.times[6]!.heard).toBe(false); // "last"
    expect(a.times[6]!.startMs).toBeGreaterThan(a.times[5]!.startMs);
    expect(a.times[7]!.startMs).toBeLessThan(a.times[8]!.startMs);
    expect(a.coverage).toBeCloseTo(9 / 11, 2);
    expect(a.gaps).toEqual([]); // two words missing is not a gap worth flagging
  });
  it("flags a skipped stretch", () => {
    const heard = ["Northgate", "made", "before", "anyone", "shopped."].map((t, i) => ({ text: t, startMs: i * 500, endMs: i * 500 + 400 }));
    const a = alignWords(script, heard, 3000);
    expect(a.gaps.map((g) => g.text)).toEqual(["$3.3 billion from fees last year,"]);
  });
});

describe("Drama 3 directions", () => {
  it("strips bracket directions and scoped tags back to the approved words", () => {
    expect(stripDirections("[dry] Generous. <emphasis>Also</emphasis> convenient. [beat] Really.")).toBe("Generous. Also convenient. Really.");
  });
});

describe("Shorts", () => {
  const claims = new Map([["c1", { text: "Fees were $3.3 billion.", quote: "$3.3 billion", value: 3.3 }]]);
  const seg = (text: string, cut: "both" | "long", claims: string[] = []) => ({ text, cut, claims });
  const good = {
    segments: [seg("Northgate made $3.3 billion before you shop. How?", "both", ["c1"]), seg("Body.", "both"), seg("Extra detail.", "long"), seg("Which is odd, for a shop.", "both")],
    title: "The fee machine",
    caption: "Short caption #business",
  };
  it("accepts a well-formed draft and rejects broken ones", () => {
    expect(shortProblems(good, claims, ["delve"], [])).toEqual([]);
    const bad = { ...good, segments: [seg("It made $9 billion.", "long"), seg("Delve in.", "both"), seg("Body.", "both"), seg("See 3 more in the video linked below.", "both")] };
    const p = shortProblems(bad, claims, ["delve"], []).join(" | ");
    expect(p).toMatch(/first segment/);
    expect(p).toMatch(/\$9/);
    expect(p).toMatch(/banned phrase "delve"/);
    expect(p).toMatch(/last line must not contain numbers/);
    expect(p).toMatch(/must not mention a link/);
  });
  it("tells a second story, not the first one again", () => {
    const first = { n: 1, title: "The fee machine", segments: [seg("Hook.", "both", ["c1"]), seg("Body.", "both", ["c2", "c3"])] };
    const draft = (title: string, ...segments: ReturnType<typeof seg>[]) => ({ ...good, title, segments });
    expect(repeats(draft("Another one", seg("Hook.", "both", ["c4"]), seg("Body.", "both", ["c5", "c1"])), [first])).toEqual([]);
    const p = repeats(draft("the fee machine", seg("Hook.", "both", ["c1"]), seg("Body.", "both", ["c2", "c5"])), [first]).join(" | ");
    expect(p).toMatch(/title is the same/);
    expect(p).toMatch(/same fact as Short 1 \(c1\)/);
    expect(p).toMatch(/2 of its 3 claims are already in Short 1/);
    expect(shortRequest(1, 1, [])).toBe("Write the Short.");
    expect(shortRequest(1, 2, [])).toMatch(/Short 1 of 2 .*most surprising/);
    expect(shortRequest(2, 2, [first])).toMatch(/Short 2 of 2 [\s\S]*different complete story[\s\S]*"The fee machine"[\s\S]*\[c2, c3\]/);
  });
  it("measures cuts with pauses", () => {
    expect(cutMs([{ durationMs: 10_000 }, { durationMs: 5_000 }])).toBe(15_300);
  });
});

describe("golden-set candidates", () => {
  it("lays candidate prompts over a private copy and validates config overrides", () => {
    const root = path.resolve(__dirname, "..");
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "eval-"));
    const prompts = path.join(work, "p");
    fs.mkdirSync(prompts);
    fs.writeFileSync(path.join(prompts, "script.md"), "---\nversion: 99\n---\nCandidate script prompt.");
    const over = path.join(work, "c.yaml");
    fs.writeFileSync(over, "llm:\n  roles:\n    writer: { model: claude-sonnet-5-5, effort: medium }\n");
    const base = loadConfig(root);
    const c = candidateSetup(root, base, { configFile: over, promptsDir: prompts, workDir: work });
    expect(c.config.llm.roles.writer).toMatchObject({ model: "claude-sonnet-5-5", effort: "medium" });
    expect(c.config.llm.roles.researcher).toEqual(base.llm.roles.researcher); // untouched
    expect(fs.readFileSync(path.join(c.root, "prompts", "script.md"), "utf8")).toMatch(/Candidate/);
    expect(fs.readFileSync(path.join(root, "prompts", "script.md"), "utf8")).not.toMatch(/Candidate/); // original intact
    fs.writeFileSync(over, "llm:\n  roles:\n    writer: { effort: loud }\n");
    expect(() => candidateSetup(root, base, { configFile: over, workDir: work })).toThrow(/invalid/);
    fs.rmSync(work, { recursive: true, force: true });
  });
});
