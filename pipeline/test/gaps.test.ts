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
import { cutMs, repeats, shortProblems, shortProps, shortRequest } from "../src/stages/shorts";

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
  const seg = (text: string, cut: "both" | "long", claims: string[] = [], shot: string | null = null) => ({ text, cut, claims, shot });
  const good = {
    segments: [seg("Northgate made $3.3 billion before you shop. How?", "both", ["c1"], "v1"), seg("Body.", "both"), seg("Extra detail.", "long"), seg("The full story is linked below.", "both")],
    title: "The fee machine",
    onScreenHook: "Paid before you shop",
    caption: "Short caption #business",
  };
  it("accepts a well-formed draft and rejects broken ones", () => {
    expect(shortProblems(good, claims, new Set(["v1"]), ["delve"], [])).toEqual([]);
    const bad = { ...good, segments: [seg("It made $9 billion.", "long"), seg("Delve in.", "both"), seg("Body.", "both"), seg("See 3 more videos.", "both")] };
    const p = shortProblems(bad, claims, new Set(["v1"]), ["delve"], []).join(" | ");
    expect(p).toMatch(/first segment/);
    expect(p).toMatch(/\$9/);
    expect(p).toMatch(/banned phrase "delve"/);
    expect(p).toMatch(/pointer must not contain numbers/);
  });
  it("tells a second story, not the first one again", () => {
    const first = { n: 1, title: "The fee machine", segments: [seg("Hook.", "both", ["c1"], "v1"), seg("Body.", "both", ["c2", "c3"])] };
    const draft = (title: string, ...segments: ReturnType<typeof seg>[]) => ({ ...good, title, segments });
    expect(repeats(draft("Another one", seg("Hook.", "both", ["c4"], "v2"), seg("Body.", "both", ["c5", "c1"])), [first])).toEqual([]);
    const p = repeats(draft("the fee machine", seg("Hook.", "both", ["c1"], "v1"), seg("Body.", "both", ["c2", "c5"])), [first]).join(" | ");
    expect(p).toMatch(/title is the same/);
    expect(p).toMatch(/same fact as Short 1 \(c1\)/);
    expect(p).toMatch(/same shot as Short 1 \(v1\)/);
    expect(p).toMatch(/2 of its 3 claims are already in Short 1/);
    expect(shortRequest(1, 1, [])).toBe("Write the Short.");
    expect(shortRequest(1, 2, [])).toMatch(/Short 1 of 2 .*most surprising/);
    expect(shortRequest(2, 2, [first])).toMatch(/Short 2 of 2 [\s\S]*different complete story[\s\S]*"The fee machine"[\s\S]*\[c2, c3\]/);
  });
  it("measures cuts with pauses and re-times the long video's shots", () => {
    expect(cutMs([{ durationMs: 10_000 }, { durationMs: 5_000 }])).toBe(15_300);
    const config = loadConfig(path.resolve(__dirname, ".."));
    const shot = (id: string) => ({ id, startFrame: 0, durationInFrames: 100, heading: "h", sourceTag: null, note: "n", data: { type: "number" as const, display: "$3.3B", label: "x" } });
    const props = shortProps(
      { config },
      [{ shot: "v1" }, { shot: null }, { shot: "v2" }],
      [{ text: "Hello", startMs: 0, endMs: 400, paragraph: "s1" }, { text: "there.", startMs: 400, endMs: 900, paragraph: "s1" }],
      [{ id: "s1", startMs: 0, endMs: 2000 }, { id: "s2", startMs: 2300, endMs: 4000 }, { id: "s3", startMs: 4300, endMs: 6000 }],
      6000,
      { shots: [shot("v1"), shot("v2")] } as never,
      "Hook",
      "Long title",
      "short.wav",
    );
    expect(props.shots.map((s) => [s.id, s.startFrame])).toEqual([["v1-0", 0], ["v2-2", 129]]); // v1 carries through the shot-less segment
    expect(props.shots[0]!.durationInFrames).toBe(129);
    expect(props.shots.every((s) => s.heading === null && s.note === null)).toBe(true);
    expect(props.pages[0]!.words.map((w) => w.text)).toEqual(["Hello", "there."]);
    expect(props.pointerFrom).toBe(129);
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
