// The two looks of what is built in Blender: every prompt that speaks of scenes can be filled in for both.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lookWords, SCENE_LOOKS } from "../src/checks/look";
import { stageSpec } from "../src/checks/staged";
import { loadConfig } from "../src/core/config";
import { loadPrompt } from "../src/core/prompts";
import { StagedLlm } from "../src/schemas";
import { modelCredits } from "../src/stages/staged";

const ROOT = path.resolve(import.meta.dirname, "..");
const LINE = StagedLlm.parse({ place: "assembly", product: "vacuum", mood: "cold", ground: null, things: [], people: [], camera: { on: "all", to: null, shot: "wide", angle: 25, eye: "eye", move: "push", light: "steady" } });
const OPTS = { frames: 90, fps: 30, width: 1920, height: 1080, seed: 1 };

describe("the look of 3D scenes", () => {
  it.each(SCENE_LOOKS)("fills in the prompts for %s", (look) => {
    const words = lookWords(look);
    for (const name of ["scene-judge", "scene-again", "people-judge"]) expect(loadPrompt(ROOT, name, words).text).not.toMatch(/\{\{/);
    expect(loadPrompt(ROOT, "staged-scenes", { maxScenes: 6, aim: 5, ...words }).text).not.toMatch(/\{\{/);
    expect(Object.keys(words)).toEqual(Object.keys(lookWords("paper")));
  });

  it("speaks of card only when scenes are made of it", () => {
    const text = (look: "paper" | "real") => loadPrompt(ROOT, "staged-scenes", { maxScenes: 6, aim: 5, ...lookWords(look) }).text;
    expect(text("paper")).toMatch(/folded from card/);
    expect(text("paper")).not.toMatch(/lifelike|clay/);
    expect(text("real")).toMatch(/lifelike people/);
    expect(text("real")).not.toMatch(/\bcard\b.*folded|folded from card/);
  });

  it("is paper unless the settings say real", () => {
    expect(loadConfig(ROOT).blender.look).toBe("paper");
    expect(stageSpec(LINE, new Map(), { ...OPTS, look: "paper" })).toMatchObject({ look: "paper" });
    expect(stageSpec(LINE, new Map(), { ...OPTS, look: "real" })).not.toHaveProperty("look");
  });

  it("says in the credit what was changed about somebody's model", () => {
    const used = [{ kind: "model", id: "a", title: "Till", source: "https://example.org/a", authors: ["Ann"], license: "CC BY 4.0", licenseUrl: null }] as unknown as Parameters<typeof modelCredits>[0];
    expect(modelCredits(used, "2026-12-28", "paper")[0]!.attribution).toContain("simplified, covered in paper");
    expect(modelCredits(used, "2026-12-28", "real")[0]!.attribution).not.toContain("paper");
  });
});
