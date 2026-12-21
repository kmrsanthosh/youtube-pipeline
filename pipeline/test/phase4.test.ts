// Tutorial pieces, several against a real browser and the local demo app.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/core/config";
import { VideoStore } from "../src/core/store";
import { hostAllowed, openBrowser, perform } from "../src/tutorial/browser";
import { DEMO_URL, startDemoApp } from "../src/tutorial/demo-app";
import { driftCheck } from "../src/tutorial/drift";
import { buildTutorialProps } from "../src/tutorial/render";

let server: http.Server;
let tmp: string;
beforeAll(async () => {
  process.env.PIPELINE_QUIET = "1";
  server = await startDemoApp();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tut-test-"));
});
afterAll(() => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const codified = (saveName: string) => ({
  tool: "Notely",
  startUrl: `${DEMO_URL}reset`,
  allowedDomains: ["127.0.0.1"],
  verify: [{ type: "text_visible" as const, value: "Export ready: 1 note" }],
  steps: [
    { title: "Open", actions: [{ action: "click" as const, target: { role: "link", name: "New note", text: null }, value: null }] },
    {
      title: "Write and save",
      actions: [
        { action: "fill" as const, target: { role: "textbox", name: "Title", text: null }, value: "Test" },
        { action: "click" as const, target: { role: "button", name: saveName, text: null }, value: null },
      ],
    },
    {
      title: "Export",
      actions: [
        { action: "click" as const, target: { role: "button", name: "Settings", text: null }, value: null },
        { action: "click" as const, target: { role: "link", name: "Export notes", text: null }, value: null },
      ],
    },
  ],
});

describe("browser guards", () => {
  it("fences navigation to the allowed domains", () => {
    expect(hostAllowed("https://app.notion.so/x", ["notion.so"])).toBe(true);
    expect(hostAllowed("https://notion.so.evil.com/", ["notion.so"])).toBe(false);
    expect(hostAllowed("https://example.com/", ["notion.so"])).toBe(false);
  });

  it("refuses risky buttons and blurs personal data", async () => {
    const { context, page } = await openBrowser({
      profileDir: path.join(tmp, "profile-guard"),
      headless: true,
      allowedDomains: ["127.0.0.1"],
      maskSelectors: [],
      maskPatterns: ["[\\w.+-]+@[\\w-]+\\.[\\w.]+"],
    });
    try {
      await page.goto(DEMO_URL);
      await expect(
        perform(page, { action: "click", target: { role: "button", name: "Delete all notes", text: null }, value: null }, { human: false, riskyPattern: /delete/i, allowedDomains: ["127.0.0.1"] }),
      ).rejects.toThrow(/refused/);
      await expect(
        perform(page, { action: "navigate", target: { role: null, name: null, text: null }, value: "https://example.com/" }, { human: false, riskyPattern: null, allowedDomains: ["127.0.0.1"] }),
      ).rejects.toThrow(/outside the allowed domains/);
      const masked = await page.locator(".__tut_mask").first().innerText();
      expect(masked).toContain("@example.com");
      const blur = await page.locator(".__tut_mask").first().evaluate((el) => getComputedStyle(el).filter);
      expect(blur).toContain("blur");
    } finally {
      await context.close();
    }
  }, 60_000);
});

describe("drift detector", () => {
  const storeWith = (id: string, c: unknown) => {
    const s = VideoStore.create(tmp, id, null);
    s.writeJson("codified.json", c);
    return s;
  };
  it("passes when the tool still works, and names the broken step when it doesn't", async () => {
    const config = loadConfig(path.resolve(__dirname, ".."));
    const ok = await driftCheck(storeWith("works", codified("Save note")), tmp, config);
    expect(ok?.ok).toBe(true);
    const bad = storeWith("broken", codified("Save"));
    const r = await driftCheck(bad, tmp, config);
    expect(r?.ok).toBe(false);
    expect(r?.failedAt).toMatch(/step 2 "Write and save", click button "Save"/);
    expect(bad.readText("drift.md")).toMatch(/Correct the description[\s\S]*Pin a comment[\s\S]*Trim[\s\S]*re-record/);
  }, 90_000);
});

describe("tutorial render timing", () => {
  it("maps each recorded section onto its narration window and keeps clicks in place", () => {
    const s = VideoStore.create(tmp, "render-math", null);
    s.writeJson("request.json", { tool: "Notely", task: "do it", startUrl: null, docsDomains: [] });
    s.writeJson("spec.json", {
      goal: "g", toolVersion: "v1", startUrl: "https://x.test/", allowedDomains: ["x.test"], prerequisites: [],
      steps: [{ title: "Step", instruction: "i", claims: [] }], expectedResult: "Done", verify: [{ type: "url_contains", value: "/" }],
      commonMistakes: [], originalTest: { question: "q", measure: "action_count" }, risky: false,
    });
    s.writeJson("dossier.json", { topic: "", summary: "", timeline: [], entities: [], disputed: [], surprising: [], openQuestions: [], sources: [], claims: [], rejected: [], dataSeries: [], standards: { sources: 0, primarySources: 0, maxShare: 0, maxShareSource: null, passed: true, problems: [] } });
    s.writeJson("voice/timings.json", {
      provider: "x", voice: "x", durationMs: 30_000, audioFile: "voice/narration.wav", words: [],
      paragraphs: [{ id: "p1", startMs: 0, endMs: 9_000 }, { id: "p2", startMs: 10_000, endMs: 19_000 }, { id: "p3", startMs: 20_000, endMs: 30_000 }],
    });
    // Narration time 0 is at 1s in the recording; step 1 started 2s late.
    s.writeJson("record/recording.json", {
      file: "record/recording.webm", width: 1600, height: 900, durationMs: 34_000, recordedAt: "2026-12-20T00:00:00Z",
      offsetMs: 1_000, sectionStartMs: [1_000, 13_000, 23_000],
      steps: [{ index: 0, title: "Step", startMs: 12_000, endMs: 22_000, screenshot: "x.png" }],
      clicks: [{ atMs: 15_000, x: 100, y: 200, step: 0 }], verify: [], finalText: "",
    });
    const config = loadConfig(path.resolve(__dirname, ".."));
    const p = buildTutorialProps({ store: s, config, bible: { name: "TODO" } } as never);
    expect(p.segments.map((x) => x.trimBefore)).toEqual([30, 390, 690]);
    expect(p.segments[0]!.rate).toBeCloseTo(1.2); // 12s of recording squeezed into the 10s intro
    expect(p.segments[1]!.rate).toBeCloseTo(1.0);
    expect(p.clicks[0]!.frame).toBe(Math.round(((10_000 + 2_000) / 1000) * 30)); // 2s into step 1
    expect(p.steps[0]).toMatchObject({ title: "Step", from: 300, duration: 300 });
  });
});
