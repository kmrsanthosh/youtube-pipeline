// Several films at the same time: they take turns where they must, never at the cost of a picture, and
// each keeps its own AI while everything else about them is the same.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFetcher, FakeLlm, FakeTts } from "../src/adapters/fake";
import { aiFor, aiOf, AIS, settingsFor, videoLimit, withAi, type AiChoice } from "../src/core/ai";
import { loadConfig, ROLES, routeFor } from "../src/core/config";
import { inTheWorks } from "../src/core/history";
import { LiveRun, readLive, readTimings } from "../src/core/progress";
import { Pace } from "../src/core/pace";
import { runStages, type StageContext } from "../src/core/runner";
import { VideoStore } from "../src/core/store";
import { inTurn } from "../src/core/turns";
import { buildContext } from "../src/pipeline";
import { takenNow } from "../src/stages/assets";
import { forgetModels } from "../src/stages/staged";
import { track, estimator } from "../src/ui/tracking";

const ROOT = path.resolve(__dirname, "..");
const config = loadConfig(ROOT);
const roots: string[] = [];
let root: string;
beforeEach(() => {
  process.env.PIPELINE_QUIET = "1";
  root = fs.mkdtempSync(path.join(os.tmpdir(), "beside-"));
  roots.push(root);
});
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("turns", () => {
  const taker = (log: string, ms: number, times = 1) => spawn(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), path.join(__dirname, "fixtures", "taker.ts"), log, String(ms), String(times)], { stdio: "ignore", windowsHide: true });
  const over = (c: ChildProcess) => new Promise<void>((r) => c.on("close", () => r()));
  const lines = (log: string) => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n") : []);

  it("lets one process in at a time, and nobody twice while others wait", async () => {
    const log = path.join(root, "log");
    await Promise.all([taker(log, 120, 3), taker(log, 120, 3), taker(log, 120, 3)].map(over));
    const said = lines(log);
    expect(said).toHaveLength(18);
    for (let i = 0; i < said.length; i += 2) {
      expect(said[i]).toMatch(/^in /);
      expect(said[i + 1]).toBe(said[i]!.replace("in", "out"));
    }
    // The first may have been alone while the others were starting; after that they alternate.
    const order = said.filter((l) => l.startsWith("in")).slice(3);
    expect(new Set(order).size).toBeGreaterThan(1);
  }, 30_000);

  it("goes on when the one whose turn it was is killed", async () => {
    const log = path.join(root, "log");
    const stuck = taker(log, 600_000);
    const holder = () => Number(/^in (\d+)/.exec(lines(log)[0] ?? "")?.[1]);
    for (let i = 0; i < 200 && !holder(); i++) await pause(50);
    let mine = false;
    const next = inTurn("card", "the card", async () => void (mine = true));
    await pause(300);
    expect(mine).toBe(false);
    process.kill(holder(), "SIGKILL");
    await next;
    expect(mine).toBe(true);
    stuck.kill();
  }, 30_000);

  it("can be asked for again inside, and leaves other turns free", async () => {
    const order: string[] = [];
    await inTurn("a", null, async () => {
      await inTurn("a", null, async () => void order.push("again"));
      await inTurn("b", null, async () => void order.push("other"));
    });
    expect(order).toEqual(["again", "other"]);
    await expect(inTurn("a", null, async () => { throw new Error("no"); })).rejects.toThrow("no");
    expect(await inTurn("a", null, async () => 1)).toBe(1);
  });

  it("doesn't count waiting as work", async () => {
    const store = VideoStore.create(root, "Waits", null);
    const run = new LiveRun(store);
    run.begin("render");
    let free = () => {};
    const other = inTurn("card", "the card", () => new Promise<void>((r) => (free = r)));
    await pause(50);
    const mine = inTurn("card", "the card", async () => {});
    await pause(1200);
    const live = readLive(store.dir)!;
    expect(live.waiting?.for).toMatch(/waiting for the card, in use by/);
    const t = track({ names: ["render"], state: store.state(), live, timings: [], filmMinutes: 10, estimate: estimator([]), now: Date.now() + 5 * 3_600_000 } as never);
    expect(t.elapsed).toBeLessThan(1);
    expect(t.slow).toBe(false);
    free();
    await Promise.all([other, mine]);
    expect(readLive(store.dir)!.waiting).toBeNull();
    run.finish(true);
    run.close();
    expect(readTimings(store.dir)[0]!.seconds).toBeLessThan(0.7);
  });

  it("keeps two films together under an archive's limit", async () => {
    const service = `t${Date.now()}`;
    const films = [new Pace(service, () => 4), new Pace(service, () => 4)];
    let asked = 0;
    for (let i = 0; i < 3; i++) for (const f of films) void f.run(async () => void asked++).catch(() => undefined);
    await pause(700);
    expect(asked).toBe(4); // not four each
  });
});

describe("what films must not share", () => {
  it("gives the same topic, started twice, two folders", () => {
    const now = new Date();
    const ids = [1, 2, 3].map(() => VideoStore.create(root, "Why?", null, now).id);
    expect(new Set(ids).size).toBe(3);
  });
  it("knows the pictures another film is picking, but only while it is being made", () => {
    const [a, b] = [VideoStore.create(root, "A", null), VideoStore.create(root, "B", null)];
    a.appendJsonl("assets/picked-now.jsonl", "commons:1");
    expect(takenNow(root, b.id)).toEqual([]);
    const run = new LiveRun(a);
    expect(takenNow(root, b.id)).toEqual(["commons:1"]);
    expect(takenNow(root, a.id)).toEqual([]);
    run.close();
  });
  it("throws away its own borrowed models only", () => {
    const [a, b] = [VideoStore.create(root, "A", null), VideoStore.create(root, "B", null)];
    const before = vi.spyOn(fs, "rmSync");
    forgetModels(a);
    forgetModels(b);
    const [one, two] = before.mock.calls.map((c) => String(c[0]));
    before.mockRestore();
    expect(one).not.toBe(two);
    for (const d of [one, two]) expect(path.basename(path.dirname(d!))).toBe("scene-studio-models");
  });
  it("tells a second film what kind of story the first one is telling", async () => {
    const film = (topic: string) => {
      const store = VideoStore.create(root, topic, null);
      return { store, ctx: buildContext(ROOT, store, { llm: new FakeLlm(), fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts() }, { config }) };
    };
    const [a, b] = [film("First"), film("Second")];
    await runStages(a.ctx, a.ctx.stages, { until: "outline" });
    expect(a.store.has("outline.json")).toBe(true);
    expect(inTheWorks(root, a.store.id)).toEqual([]);
    expect(inTheWorks(root, b.store.id)).toMatchObject([{ structure: a.store.readJson<{ structure: string }>("outline.json").structure }]);
  });
});

describe("each film's own AI", () => {
  const as = (choice: AiChoice) => withAi(config, aiFor(config, choice));
  it("is the only thing that differs", () => {
    const [claude, codex] = [as("claude"), as("codex")];
    for (const r of ROLES) {
      expect(routeFor(claude, r).provider).toBe("claude-code");
      expect(routeFor(codex, r)).toEqual({ ...routeFor(claude, r), provider: "codex", model: "gpt-6.3-astra" });
    }
    expect({ ...claude, llm: null }).toEqual({ ...codex, llm: null });
    expect(config.llm.codex.maxEffort).toBe("max"); // nothing is held back on one side
  });
  it("does every job in the film, whatever config.yaml says about one role", () => {
    const mixed = { ...config, llm: { ...config.llm, roles: { ...config.llm.roles, fact_checker: { provider: "claude-code", model: "claude-sonnet-5-5", effort: "high" as const } } } };
    expect(routeFor(withAi(mixed, aiFor(mixed, "codex")), "fact_checker")).toEqual({ provider: "codex", model: "gpt-6.3-astra", effort: "high" });
  });
  it("stays when the default changes", () => {
    const store = VideoStore.create(root, "Mine", null);
    expect(settingsFor(store, as("codex")).llm.default.provider).toBe("codex");
    expect(settingsFor(store, as("claude")).llm.default.provider).toBe("codex");
    expect(store.state().ai).toEqual({ provider: "codex", model: "gpt-6.3-astra" });
  });
  it("is worked out for a film from before, from who worked on it", () => {
    const store = VideoStore.create(root, "Old", null);
    expect(aiOf(store, as("codex")).provider).toBe("codex"); // nothing done yet: the default
    store.appendJsonl("costs.jsonl", { model: "claude-opus-5-5", usd: 1 });
    expect(aiOf(store, as("codex"))).toEqual({ provider: AIS.claude.provider, model: "claude-opus-5-5" });
  });
  it("gets the same amount of work before the limit, not the same sum", () => {
    const key = process.env.CODEX_API_KEY;
    delete process.env.CODEX_API_KEY;
    expect(videoLimit(as("claude"))).toBe(config.budgets.perVideoUsd);
    expect(videoLimit(as("codex"))).toBe(config.budgets.perVideoUsd * 2);
    process.env.CODEX_API_KEY = "paid"; // then it is real money
    expect(videoLimit(as("codex"))).toBe(config.budgets.perVideoUsd);
    if (key === undefined) delete process.env.CODEX_API_KEY;
    else process.env.CODEX_API_KEY = key;
  });
  it("reaches every call of the film", async () => {
    const seen = new Set<string>();
    const run = async (choice: AiChoice) => {
      const store = VideoStore.create(root, choice, null);
      const its = settingsFor(store, as(choice));
      const llm = new FakeLlm();
      const real = llm.run.bind(llm);
      llm.run = ((req: never, route: { provider: string; model: string }) => (seen.add(`${choice} ${route.provider}`), real(req, route as never))) as typeof llm.run;
      const ctx: StageContext & { stages: never } = buildContext(ROOT, store, { llm, fetcher: new FakeFetcher(), data: null, images: () => null, tts: () => new FakeTts() }, { config: its }) as never;
      await runStages(ctx, ctx.stages, { until: "factcheck" });
    };
    await Promise.all([run("claude"), run("codex")]);
    expect([...seen].sort()).toEqual(["claude claude-code", "codex codex"]);
  });
});
