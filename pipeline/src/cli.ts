// Command-line entry point: npm run pipe -- <command> [options]
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { FakeFetcher, FakeLlm, FakeTts } from "./adapters/fake";
import { SapiTts } from "./adapters/sapi-tts";
import { loadBible, loadConfig, pipelineRoot, ROLES, routeFor, type Config } from "./core/config";
import { aiFor, aiOf, AIS, isAiChoice, settingsFor, withAi } from "./core/ai";
import { forgetAnswers } from "./core/answers";
import { loadKeys } from "./core/env";
import { readHistory } from "./core/history";
import { Llm } from "./core/llm-call";
import { log } from "./core/log";
import { slotText, videoSlots } from "./core/schedule";
import { onlyShorts, retireDeleted, SHORT_NUMBERS, shortDir, shortRecord, setShortsOff } from "./core/shorts";
import { demoWouldOverwrite } from "./core/settings";
import { FileCostSink, readCosts } from "./core/runner";
import { readLive } from "./core/progress";
import { VideoStore } from "./core/store";
import { atYouTube } from "./core/turns";
import { PAUSED_EXIT } from "./core/usage-limit";
import { buildContext, documentaryStages, JUST_SHORTS, realAdapters, runVideo, stageNamesOf, STAGE_NAMES, TUTORIAL_STAGE_NAMES, type Adapters } from "./pipeline";
import { DEMO_URL, startDemoApp } from "./tutorial/demo-app";
import { driftCheck } from "./tutorial/drift";
import { addEarthClip, earthTasks, skipEarth } from "./stages/earth";
import { finalFiles } from "./stages/qa";
import { approveScript } from "./stages/review";
import { setHeld } from "./stages/upload";
import { authorize, signedIn } from "./adapters/youtube";
import { appealKit, checkPublished, dashboard, publish, publishShort, pullAnalytics, reschedule, syncPublished, weeklyMemo } from "./ops";
import { goldenAdd, goldenList, runEval } from "./evals";
import { QaSchema } from "./schemas";
import { repairLog, REPAIRS } from "./stages/repair";
import { runScout } from "./stages/scout";

loadKeys();

const HELP = `Faceless pipeline, Phase 1 (script factory)

Usage: npm run pipe -- <command> [options]

  doctor                         Check config, bible, prompts and credentials
  scout [--seed "idea"]...       Build this week's topic slate (checkpoint A) in scout/<date>/
  new "<topic>" [--angle "..."]  Start a documentary from a topic
  new --from-slate <date> --pick <n>
                                 Start one from a slate entry
  new ... --no-shorts            The film alone, without Shorts
  new "<topic>" --shorts-only [--count 1|2|3]
                                 Shorts on this topic and no film (one unless you say more)
  shorts <id> [--again] [--note "..."] [--no-upload]
                                 Make a finished film's Shorts and nothing else: the film stays as it is.
                                 --again writes new ones; those already on YouTube are never touched
  shorts <id> on|off             Switch a film's Shorts on or off, also while it is being made
  run <id> [--until <stage>]     Run or resume a video's stages
  status [id]                    List videos, or show one video's stages
  approve <id> [--override "reason"]
                                 Checkpoint B: save your script.md edits, or approve the script
  hold <id> [--off]              Keep a film back: it is finished but not uploaded (--off lets it go
                                 again; new "<topic>" --no-upload keeps it back from the start)
  rerun <id> --from <stage> [--note "..."]
                                 Re-run from a stage, optionally with a note for it
  costs [id]                     Model spend per video

Phase 4 (tutorial channel: add --tutorial to new, run, approve, rerun, status, publish, dashboard):
  browser-login "<Tool>" <url>   Sign in to a tool once, by hand; the agent reuses the session
  new --tutorial --tool "<Tool>" --task "<what the viewer will do>" [--url <start>] [--docs a.com,b.com]
  approve <id> --tutorial        Approves checkpoint S (the spec), B or C, whichever is waiting
  drift [id] --tutorial          Replay published tutorials; report what broke and what to do

Pictures:
  earth-login                    Sign in to Google Earth Studio once; zooms then render by themselves
  earth <id>                     List the zooms to make in Google Earth Studio, with their steps
  earth <id> <shot> <file|folder>
                                 Use your render (.mp4, or a folder of frames) for that zoom
  earth <id> --skip              Use the free pictures for the zooms still to make
  openverse-register "<app name>" <email>
                                 Free sign-up that lifts Openverse's limit of about 10 searches a day

Phase 3 (publish, own and learn):
  youtube-auth                   One-time sign-in to YouTube (needs data/secrets/youtube-client.json)
  publish <id> --at next|<ISO time> [--thumbnail 1|2|3] [--dry-run]
                                 Upload private, scheduled for --at; thumbnail, captions, playlist
                                 (next = the next free weekly slot, publish.schedule in config.yaml)
  publish <id> --short [2] --at next|<ISO time> [--dry-run]
                                 Upload a YouTube Short (after the long video), linking to it;
                                 --short 2 is the second one
  publish <id> [--short [2]] --move --at next|<ISO time>
                                 Change when an uploaded video goes public
  publish-check [id]             Ask YouTube what became of uploaded videos (dates, public, rejected)
                                 A finished film uploads by itself (publish.auto and
                                 checkpoints.C in config.yaml); hold <id> keeps one back
  voice-design "<description>" [--text "<sample, 100-1000 chars>"]
                                 Generate ElevenLabs narrator voices from a description (previews)
  voice-design --save <n> --name "<name>"
                                 Keep preview n as the channel's narrator (writes config.yaml)
  voice-file <id> <audio>        Use your own recorded narration (voice.provider: recorded)
  retake <id> <p3> [p7 ...]      Re-voice only these paragraphs, then re-render
  analytics [id]                 Pull stats and retention; trace drops to script sentences
  memo                           The weekly analyst memo, in data/memos/
  appeal-kit <id>                Bundle the evidence of human authorship for an appeal
  golden add <id> | golden       Add an approved video to the golden set, or list it
  eval --label <name> [--candidate overrides.yaml] [--prompts <folder>] [id]
                                 Re-run script → editor → fact check on the golden set with the
                                 current setup and the candidate; a blind judge compares them
  dashboard                      Write data/dashboard.html (stages, costs, views, revenue)

Add --demo to new/run/approve/status to use the scripted demo (no API calls, no cost;
fictional company; data kept in demo/).

Stages: ${STAGE_NAMES.join(" → ")}
Checkpoints: B at "review" (the script), C at "final" (the finished video).
`;

function fail(msg: string): never {
  log.error(msg);
  process.exit(1);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      demo: { type: "boolean", default: false },
      ai: { type: "string" },
      angle: { type: "string" },
      "from-slate": { type: "string" },
      pick: { type: "string" },
      until: { type: "string" },
      from: { type: "string" },
      note: { type: "string" },
      override: { type: "string" },
      seed: { type: "string", multiple: true },
      at: { type: "string" },
      thumbnail: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      short: { type: "boolean", default: false },
      move: { type: "boolean", default: false },
      "no-upload": { type: "boolean", default: false },
      "no-shorts": { type: "boolean", default: false },
      "shorts-only": { type: "boolean", default: false },
      count: { type: "string" },
      again: { type: "boolean", default: false },
      off: { type: "boolean", default: false },
      skip: { type: "boolean", default: false },
      label: { type: "string" },
      save: { type: "string" },
      name: { type: "string" },
      text: { type: "string" },
      candidate: { type: "string" },
      prompts: { type: "string" },
      tutorial: { type: "boolean", default: false },
      tool: { type: "string" },
      task: { type: "string" },
      url: { type: "string" },
      docs: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, arg] = positionals;
  if (!cmd || values.help) {
    console.log(HELP);
    return;
  }

  const root = pipelineRoot();
  const config = loadConfig(root);
  const demo = values.demo;
  const tutorial = values.tutorial;
  // The tutorial channel keeps its own videos, history and site in tutorials/.
  const dataRoot = path.join(demo ? path.join(root, "demo") : root, tutorial ? "tutorials" : "");
  const ALL: readonly string[] = tutorial ? TUTORIAL_STAGE_NAMES : STAGE_NAMES;
  const namesOf = (store: VideoStore) => stageNamesOf(store, tutorial);
  if (positionals[1] && demoWouldOverwrite(positionals[0] ?? "", demo, readCosts(path.join(dataRoot, "videos", positionals[1], "costs.jsonl"))))
    fail("this sample was made with a real model; demo mode would overwrite it with the made-up company. Start it as a real video instead.");
  const runConfig: Config = demo ? { ...config, script: { ...config.script, minWords: 100 } } : config;
  const wanted = values.ai;
  if (wanted !== undefined && !isAiChoice(wanted)) fail(`--ai must be ${Object.keys(AIS).join(" or ")}`);
  /** A new film's AI: the one asked for, else the default (config.yaml, or Setup in the panel). It keeps it to the end. */
  const chooseAi = (store: VideoStore) => store.updateState((s) => void (s.ai = isAiChoice(wanted) ? aiFor(config, wanted) : { ...config.llm.default }));
  const adapters = (config: Config = runConfig): Adapters =>
    demo
      ? {
          llm: new FakeLlm(),
          fetcher: new FakeFetcher(),
          data: null,
          images: () => null,
          // The demo speaks with Windows' built-in voice where it exists, so you can hear the cut.
          tts: () => (process.platform === "win32" ? new SapiTts(config.voice.sapiVoice) : new FakeTts()),
        }
      : realAdapters(config);
  const openVideo = (id: string | undefined) => {
    if (!id) fail("give a video id (see `status`)");
    const store = new VideoStore(dataRoot, id);
    if (!store.exists()) fail(`no video "${id}" in ${path.join(dataRoot, "videos")}`);
    return store;
  };
  /** Everything a film needs, on its own AI. */
  const contextOf = (store: VideoStore) => {
    const its = settingsFor(store, runConfig);
    return buildContext(root, store, adapters(its), { config: its, tutorial });
  };
  /** What is really on the channel, and when: asked at the start of every run, so nothing rests on what was saved here. */
  const askYouTube = async () => {
    if (demo || !signedIn(dataRoot)) return;
    try {
      const all = await syncPublished(dataRoot);
      const n = (what: (r: (typeof all)[number]["record"]) => boolean | undefined) => all.filter((x) => what(x.record)).length;
      if (all.length) console.log(`On YouTube now: ${n((r) => r.public)} public, ${n((r) => !r.public && !r.problem)} scheduled${n((r) => r.gone) ? `, ${n((r) => r.gone)} deleted` : ""}`);
    } catch (e) {
      log.warn(`YouTube couldn't be asked what is published (${(e as Error).message.split("\n")[0]}); going by what it said last`);
    }
  };
  const run = async (store: VideoStore) => {
    if (wanted !== undefined && cmd !== "new") fail("a film keeps the AI it was started with; --ai goes with new");
    const other = readLive(store.dir);
    if (other) fail(`${store.id} is already being worked on (process ${other.pid}): two runs would overwrite each other. Other videos can run beside it.`);
    const ctx = contextOf(store);
    if (!demo) console.log(`AI: ${ctx.config.llm.default.model} for ${onlyShorts(store) ? "all of it" : "the whole film"}`);
    await askYouTube();
    // The tutorial demo drives a real browser against a small local app.
    const server = demo && tutorial ? await startDemoApp() : null;
    let r;
    try {
      r = await runVideo(ctx, { until: values.until });
    } finally {
      server?.close();
    }
    const spent = readCosts(store.path("costs.jsonl")).reduce((n, c) => n + c.usd, 0);
    console.log(`\n${store.id}: ${r.stopped}${r.stage ? ` at ${r.stage}` : ""} · model cost so far $${spent.toFixed(2)}`);
    if (r.message) console.log(r.message);
    if (r.limit) console.log("Nothing is lost. Run it again once the limit resets; an open control panel does that by itself for the 5-hour limit.");
    if (r.stopped === "complete") console.log(onlyShorts(store) ? `Done: the Shorts are in ${path.join(store.dir, "shorts")}` : `Done: ${path.join(store.dir, "final.mp4")} (narration and sources in ${path.join(store.dir, "outputs")})`);
    if (r.stopped === "failed") process.exitCode = r.limit ? PAUSED_EXIT : 1;
  };

  switch (cmd) {
    case "doctor": {
      const bible = loadBible(root, config.channel);
      console.log(`config.yaml OK · channel "${bible.name}" · ${bible.structures.length} structures`);
      for (const s of documentaryStages(realAdapters(config))) for (const p of s.prompts) {
        if (!fs.existsSync(path.join(root, "prompts", `${p}.md`))) fail(`missing prompt prompts/${p}.md`);
      }
      console.log("prompts OK");
      for (const [choice, { name }] of Object.entries(AIS)) {
        const its = withAi(config, aiFor(config, choice as keyof typeof AIS));
        const usual = its.llm.default.provider === config.llm.default.provider;
        console.log(`Films made with ${name} (--ai ${choice}${usual ? ", the default" : ""}): ${its.llm.default.model}; effort ${ROLES.map((r) => `${r} ${routeFor(its, r).effort}`).join(", ")}`);
      }
      // Both, because each film chooses. The one you don't use may be missing.
      const providers = new Set([...Object.keys(AIS) as (keyof typeof AIS)[]].map((c) => aiFor(config, c).provider));
      if (providers.has("claude-code")) {
        const { spawnSync } = await import("node:child_process");
        const v = spawnSync(process.env.CLAUDE_CODE_BIN ?? "claude", ["--version"], { encoding: "utf8", windowsHide: true });
        console.log(
          v.status === 0
            ? `Claude Code: ${v.stdout.trim()} (calls run on your Claude subscription and count against its usage limits)`
            : "Claude Code: not found. Install it and sign in, or set CLAUDE_CODE_BIN to its path.",
        );
      }
      if (providers.has("codex")) {
        const { spawnSync } = await import("node:child_process");
        const { resolveCodex } = await import("./adapters/codex");
        const bin = resolveCodex(config.llm.codex.command || undefined);
        const v = spawnSync(bin.file, [...bin.pre, "--version"], { encoding: "utf8", windowsHide: true });
        console.log(
          v.status === 0
            ? `Codex CLI: ${v.stdout.trim()} · ${config.llm.codex.model}${config.llm.codex.maxEffort === "max" ? "" : `, effort held at ${config.llm.codex.maxEffort}: below Claude's where a job asks for more`} (calls run on your ChatGPT plan; sign in once with: codex login)`
            : "Codex CLI: not found. Install it with: npm install -g @openai/codex, then sign in with: codex login",
        );
        if (process.env.CODEX_API_KEY) console.log("  CODEX_API_KEY is set: Codex calls are billed to that API key, not your ChatGPT plan.");
      }
      if (providers.has("anthropic")) {
        const hasKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
        console.log(
          hasKey
            ? "Claude API credentials: found in the environment"
            : "Claude API credentials: no key in the environment. If you signed in with `ant auth login`, that works too;\n  otherwise run `ant auth login` (or set ANTHROPIC_API_KEY) before a real run.",
        );
      }
      const { browserCard, cardName, rightCard, wrongCard } = await import("./core/gpu");
      const card = await browserCard().catch((e: Error) => `could not be checked: ${e.message}`);
      console.log(rightCard(card, config.gpu.require) ? `Graphics card: ${cardName(card)}` : `Graphics card: WRONG. ${wrongCard("Renders", cardName(card), config.gpu.require)}`);
      console.log(config.research.secUserAgent ? "EDGAR: enabled" : "EDGAR: off (set research.secUserAgent in config.yaml to enable)");
      const v = config.voice;
      const voiceLine =
        v.provider === "elevenlabs"
          ? `Voice: ElevenLabs ${v.elevenlabs.modelId}; API key ${process.env.ELEVENLABS_API_KEY ? "found" : "MISSING (set ELEVENLABS_API_KEY)"}; voice ${v.elevenlabs.voiceId ? v.elevenlabs.voiceId : 'not designed yet (run: voice-design "description")'}`
          : v.provider === "fish"
            ? `Voice: Fish Audio ${v.fish.model}; API key ${process.env.FISH_API_KEY ? "found" : "MISSING (set FISH_API_KEY)"}; voice ${v.fish.voiceId || "not set"}`
            : `Voice: ${v.provider}${v.provider === "sapi" ? " (scratch voice: QA blocks publishing with it)" : ""}`;
      console.log(voiceLine);
      const stock = [["Pixabay", "PIXABAY_API_KEY"], ["Pexels", "PEXELS_API_KEY"], ["Coverr", "COVERR_API_KEY"]].filter(([, k]) => process.env[k!]).map(([n]) => n);
      console.log(`Stock film: ${stock.length ? `${stock.join(" and ")} (key found)` : "no key, so only old public-domain film (set PIXABAY_API_KEY in .env; it is free)"}`);
      break;
    }

    case "scout": {
      if (demo) fail("scout has no demo mode yet");
      const bible = loadBible(root, config.channel);
      const date = new Date().toISOString().slice(0, 10);
      const costs = new FileCostSink(path.join(root, "scout", date, "costs.jsonl"));
      const real = realAdapters(config);
      const llm = new Llm(real.llm, config, costs, config.budgets.perScoutUsd);
      const r = await runScout({ root, config, bible, llm, history: readHistory(root), seeds: values.seed ?? [], radar: real.radar?.(root) ?? null });
      console.log(`\nSlate of ${r.slate.length} topics: ${path.join(r.dir, "slate.md")} · cost $${costs.totalUsd().toFixed(2)}`);
      r.slate.forEach((t, i) => console.log(`  ${i + 1}. [${t.ev}] ${t.title || t.question}`));
      break;
    }

    case "new": {
      const alone = values["shorts-only"];
      const count = Number(values.count ?? 1);
      if (alone && tutorial) fail("Shorts are made on the documentary channel only");
      if (alone && values["no-shorts"]) fail("--shorts-only and --no-shorts leave nothing to make");
      if (values.count !== undefined && !alone) fail("--count goes with --shorts-only; a film gets one Short for each weekly slot (publish.schedule.shorts in config.yaml)");
      if (!SHORT_NUMBERS.includes(count)) fail(`--count must be 1 to ${SHORT_NUMBERS.length}`);
      if (tutorial) {
        if (!values.tool || !values.task) fail('a tutorial needs --tool "Name" and --task "what the viewer will do"');
        const store = VideoStore.create(dataRoot, `${values.tool}: ${values.task}`, null);
        store.writeJson("request.json", {
          tool: values.tool,
          task: values.task,
          startUrl: values.url ?? (demo ? `${DEMO_URL}reset` : null),
          docsDomains: values.docs ? values.docs.split(",").map((d) => d.trim()).filter(Boolean) : demo ? ["docs.notely.invalid"] : [],
        });
        chooseAi(store);
        if (values["no-upload"]) setHeld(store, true);
        console.log(`Created tutorial ${store.id}${demo ? " (demo)" : ""}`);
        await run(store);
        break;
      }
      let topic = arg;
      let angle = values.angle ?? null;
      if (values["from-slate"]) {
        const file = path.join(root, "scout", values["from-slate"], "slate.json");
        if (!fs.existsSync(file)) fail(`no slate at ${file}`);
        const slate = JSON.parse(fs.readFileSync(file, "utf8")) as { question: string; title?: string; thumbnail?: string; originality: { newAngle: string } }[];
        const n = Number(values.pick);
        const entry = slate[n - 1];
        if (!entry) fail(`--pick must be 1–${slate.length}`);
        topic = entry.question;
        // The scout tested the title against real ones: it goes along, so that the film keeps what people would click.
        angle ??= [entry.originality.newAngle, entry.title && `The title to deliver on, if the research bears it out: "${entry.title}".`, entry.title && entry.thumbnail && `Thumbnail idea: ${entry.thumbnail}`].filter(Boolean).join(" ");
      }
      if (!topic) fail('give a topic: new "Why did X fail?"');
      const store = VideoStore.create(dataRoot, topic, angle);
      if (alone) store.updateState((s) => void (s.shortsOnly = count));
      if (values["no-shorts"]) setShortsOff(store, true);
      chooseAi(store);
      if (values["no-upload"]) setHeld(store, true);
      console.log(`Created ${store.id}${demo ? " (demo)" : ""}`);
      await run(store);
      break;
    }

    case "run":
      await run(openVideo(arg));
      break;

    case "shorts": {
      if (tutorial) fail("Shorts are made on the documentary channel only");
      const store = openVideo(arg);
      const alone = onlyShorts(store);
      const turn = positionals[2];
      if (turn !== undefined) {
        if (turn !== "on" && turn !== "off") fail(`shorts <id> takes on or off, not "${turn}"`);
        if (alone) fail("this one is Shorts and nothing else; there is nothing to switch");
        setShortsOff(store, turn === "off");
        console.log(turn === "off" ? "No Shorts for this film. Any that are on YouTube stay there." : "This film gets its Shorts. If it is finished already, make them with: npm run pipe -- shorts " + store.id);
        break;
      }
      const st = store.state();
      if (!alone && (!store.has("final.mp4") || st.stages.package?.status !== "done" || st.stages.final?.status !== "done")) fail("the film isn't finished yet. Its Shorts are made from its facts and pictures, and come by themselves once it is packaged");
      if (readLive(store.dir)) fail(`${store.id} is being worked on: wait for it to finish`);
      await askYouTube(); // one you deleted there makes room for a new one
      const redo = retireDeleted(store).length > 0 || values.again || values.note !== undefined;
      if (redo) for (const n of SHORT_NUMBERS) if (!store.has(shortRecord(n))) fs.rmSync(store.path(`${shortDir(n)}/draft.json`), { force: true }); // the words it settled on
      setShortsOff(store, false);
      store.updateState((s) => {
        if (redo) {
          delete s.stages.shorts;
          forgetAnswers(store, ["shorts"]);
        }
        if (values.note) (s.notes.shorts ??= []).push(values.note);
        if (!alone) s.justShorts = true;
        // The film is out already, so all this can send is its Shorts. One that isn't out keeps to what you said when you approved it.
        if (!alone && store.has("publish.json") && s.approvals.C) s.approvals.C.upload = config.publish.auto && !values["no-upload"];
      });
      if (values["no-upload"]) setHeld(store, true);
      else if (store.has("publish.json")) setHeld(store, false);
      await run(store);
      break;
    }

    case "hold": {
      const store = openVideo(arg);
      setHeld(store, !values.off);
      console.log(values.off ? "It uploads by itself again once it is finished." : "Kept back: it won't upload by itself.");
      break;
    }

    case "approve": {
      const store = openVideo(arg);
      const st = store.state();
      if (st.stages.specreview?.status === "waiting") {
        // Checkpoint S (tutorials): the spec, before a browser acts in your account.
        store.updateState((s) => {
          s.approvals.S = { at: new Date().toISOString(), mode: "manual", hash: store.hashFiles(["spec.json"]), override: null };
        });
        console.log("Spec approved. Exploring…");
        await run(store);
        break;
      }
      if (st.stages.final?.status === "waiting") {
        // Checkpoint C: the finished video.
        const qa = QaSchema.parse(store.readJson("qa.json"));
        const blocking = qa.checks.filter((c) => !c.ok && c.severity === "block");
        if (blocking.length && !values.override) {
          console.log("Not approved. QA found blocking issues:");
          for (const c of blocking) console.log(`  - ${c.name}: ${c.detail}`);
          console.log(`Fix them (rerun a stage), or approve anyway with --override "your reason".`);
          process.exitCode = 1;
          break;
        }
        store.updateState((s) => {
          s.approvals.C = { at: new Date().toISOString(), mode: "manual", hash: store.hashFiles(finalFiles(store)), override: values.override ?? null, upload: config.publish.auto && !values["no-upload"] };
        });
        console.log(`${onlyShorts(store) ? "Shorts" : "Final cut"} approved${values.override ? ` with override: ${values.override}` : ""}. ${demo ? "" : store.state().approvals.C?.upload ? `Uploading by itself${onlyShorts(store) ? "" : " once it's packaged"}.` : "Nothing uploads by itself."}`);
        await run(store);
        break;
      }
      const r = approveScript({ store }, { override: values.override });
      if (r.kind === "not_ready") fail(r.reason);
      if (r.kind === "refused") {
        console.log("Not approved. Blocking issues remain:");
        for (const x of r.reasons) console.log(`  - ${x}`);
        console.log(`Fix them in script.md and run approve again, or approve anyway with --override "your reason".`);
        process.exitCode = 1;
        break;
      }
      if (r.kind === "edited") console.log(`Saved your edits (${r.changed} paragraph(s), logged in edits.jsonl). Checking them again…`);
      else console.log(`Approved${r.override ? ` with override: ${r.override}` : ""}.`);
      await run(store);
      break;
    }

    case "rerun": {
      const store = openVideo(arg);
      const from = values.from;
      const NAMES = namesOf(store);
      const idx = NAMES.findIndex((s) => s === from);
      if (idx < 0) fail(`--from must be one of ${NAMES.join(", ")}`);
      store.updateState((s) => {
        for (const name of NAMES.slice(idx)) delete s.stages[name];
        // Asked for again: the model answers afresh.
        forgetAnswers(store, NAMES.slice(idx));
        if (values.note) (s.notes[from!] ??= []).push(values.note);
        // Its Shorts again is no reason to go over a finished film; going back further is.
        if (JUST_SHORTS.includes(from!) && !tutorial && !onlyShorts(store) && s.stages.package?.status === "done") s.justShorts = true;
        else delete s.justShorts;
        // Only checkpoints at or after the re-run point need approving again.
        if (NAMES.includes("specreview") && idx <= NAMES.indexOf("specreview")) delete s.approvals.S;
        if (NAMES.includes("review") && idx <= NAMES.indexOf("review")) delete s.approvals.B;
        if (idx <= NAMES.indexOf("final")) delete s.approvals.C;
      });
      // A film sent back by you gets its full number of repair rounds again.
      if (idx <= NAMES.indexOf("qa") && store.has(REPAIRS)) store.writeJson(REPAIRS, { ...repairLog({ store }), qaRounds: 0 });
      // A new draft replaces any edited script from the previous draft.
      if (idx <= NAMES.indexOf("script") && store.has("script.edited.json")) {
        fs.renameSync(store.path("script.edited.json"), store.path(`script.edited.superseded-${Date.now()}.json`));
      }
      await run(store);
      break;
    }

    case "retake": {
      // Re-voice only the named paragraphs (an odd emphasis, a misread name); keeps every other take.
      const store = openVideo(arg);
      const ids = positionals.slice(2);
      if (!ids.length) fail("name the paragraphs to re-voice, e.g. retake <id> p3 p7 (the ids are on the review page and in script.md)");
      const script = JSON.parse(fs.readFileSync(store.path("script.json"), "utf8")) as { paragraphs: { id: string }[] };
      const known = new Set(script.paragraphs.map((p) => p.id));
      const unknown = ids.filter((p) => !known.has(p));
      if (unknown.length) fail(`no paragraph ${unknown.join(", ")} in this script`);
      const file = store.path("voice/retakes.json");
      const takes: Record<string, number> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      for (const p of ids) takes[p] = (takes[p] ?? 0) + 1;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(takes, null, 2));
      const from = ALL.indexOf("voice");
      store.updateState((s) => {
        for (const name of ALL.slice(from)) delete s.stages[name];
        delete s.approvals.C;
        delete s.justShorts;
      });
      console.log(`Re-voicing ${ids.join(", ")}; every other paragraph keeps its take.`);
      await run(store);
      break;
    }

    case "status": {
      if (!arg) {
        const ids = VideoStore.list(dataRoot);
        if (!ids.length) console.log("No videos yet. Start one with: npm run pipe -- new \"<topic>\"");
        for (const id of ids) {
          const st = new VideoStore(dataRoot, id).state();
          const last = namesOf(new VideoStore(dataRoot, id)).map((s) => [s, st.stages[s]] as const).filter(([, v]) => v).at(-1);
          console.log(`${id}  ${last ? `${last[0]}: ${last[1]!.status}` : "not started"}`);
        }
        break;
      }
      const store = openVideo(arg);
      const st = store.state();
      console.log(`${st.id}\nTopic: ${st.topic}${st.angleHint ? `\nAngle: ${st.angleHint}` : ""}\nAI: ${aiOf(store, config).model}`);
      for (const name of namesOf(store)) {
        const v = st.stages[name];
        console.log(`  ${name.padEnd(10)} ${v ? `${v.status.padEnd(8)} ${v.finishedAt.slice(0, 16)}${v.message ? `  ${v.message}` : ""}` : "-"}`);
      }
      break;
    }

    case "costs": {
      const ids = arg ? [openVideo(arg).id] : VideoStore.list(dataRoot);
      let total = 0;
      for (const id of ids) {
        const rows = readCosts(path.join(dataRoot, "videos", id, "costs.jsonl"));
        const usd = rows.reduce((n, r) => n + r.usd, 0);
        total += usd;
        console.log(`${id}  $${usd.toFixed(2)}  (${rows.length} calls)`);
        if (arg) for (const r of rows) console.log(`  ${r.label.padEnd(28)} $${r.usd.toFixed(3)}  in ${r.usage.inputTokens} out ${r.usage.outputTokens} cached ${r.usage.cacheReadTokens} searches ${r.usage.webSearches}${r.effort ? ` effort ${r.effort}` : ""}`);
      }
      if (!arg) console.log(`Total $${total.toFixed(2)}`);
      break;
    }

    case "openverse-register": {
      const email = positionals[2];
      if (!arg || !email?.includes("@")) fail('give a name and your email: openverse-register "my video tool" you@example.com');
      if (process.env.OPENVERSE_CLIENT_ID) fail("already registered: the keys are in .env");
      const { registerOpenverse } = await import("./adapters/openverse");
      const { saveKey } = await import("./core/env");
      const app = await registerOpenverse(arg!, email!);
      saveKey("OPENVERSE_CLIENT_ID", app.id);
      saveKey("OPENVERSE_CLIENT_SECRET", app.secret);
      console.log(`Registered, and the keys are saved in .env. Now click the link Openverse sends to ${email}; until then the old limit applies.`);
      break;
    }

    case "youtube-auth": {
      const file = await authorize(dataRoot);
      console.log(`Signed in. Tokens saved to ${file} (keep this file private).`);
      break;
    }

    case "publish": {
      const publishing = async () => {
        const store = openVideo(arg);
        if (demo && !values["dry-run"]) fail("demo videos are never uploaded; add --dry-run to see the request");
        if (!values.at) fail("give the publish time: --at next (the next free weekly slot) or --at 2027-01-10T15:00:00Z (the video uploads private and goes public then)");
        const slots = values.at === "next" ? videoSlots(dataRoot, store.id, runConfig.publish.schedule) : null;
        const short = values.short ? Number(positionals[2] ?? 1) : null;
        if (short !== null && !SHORT_NUMBERS.includes(short)) fail(`--short takes the Short's number, 1 to ${SHORT_NUMBERS.length}`);
        const at = slots ? (short ? slots.shorts[short - 1] : slots.video) : values.at!;
        if (!at) return fail(`Short ${short} has no weekly slot (publish.schedule.shorts in config.yaml): give the time yourself`);
        if (values.move) {
          if (demo) fail("demo videos are never on YouTube");
          const rec = await reschedule(store, { at, short });
          console.log(`Goes public ${slotText(rec.publishAt)}.`);
          return;
        }
        if (slots) console.log(`Next free slot: ${slotText(at)}`);
        const ctx = contextOf(store);
        if (short) {
          const rec = await publishShort(ctx, short, { at, dryRun: values["dry-run"] });
          if (rec) console.log(`Short ${short} uploaded: ${rec.url} (private, goes public ${slotText(rec.publishAt)}). In Studio, set its Related video to the long video.`);
          return;
        }
        const rec = await publish(ctx, { at, thumbnail: Number(values.thumbnail ?? 1), dryRun: values["dry-run"] });
        if (rec) {
          console.log(`Uploaded: ${rec.url} (private, goes public ${slotText(rec.publishAt)})`);
          console.log(`Thumbnail ${rec.thumbnail ? "set" : "NOT set"} · captions ${rec.captions ? "added" : "NOT added"} · playlist ${rec.playlist ? "added" : "none"}`);
          console.log(`Now the Studio checklist: ${store.path("package/studio-checklist.md")}`);
        }
      };
      // One upload at a time, from choosing the slot to the end: two at once would choose the same Sunday.
      await (values["dry-run"] ? publishing() : atYouTube(publishing));
      break;
    }

    case "publish-check": {
      if (demo) fail("demo videos are never on YouTube");
      const out = arg ? await checkPublished(dataRoot, [openVideo(arg).id]) : await syncPublished(dataRoot);
      if (!out.length) console.log("Nothing is uploaded yet.");
      for (const o of out) console.log(`${o.id}${o.short ? ` (Short ${o.short})` : ""}: ${o.record.problem ?? (o.record.public ? "public" : `private, goes public ${slotText(o.record.publishAt)}`)}  ${o.record.url}`);
      break;
    }

    case "analytics": {
      const ids = arg ? [openVideo(arg).id] : VideoStore.list(dataRoot);
      const out = await pullAnalytics(dataRoot, ids);
      if (!out.length) console.log("No published videos with data yet.");
      for (const o of out) console.log(`
${o.report}`);
      break;
    }

    case "memo": {
      const bible = loadBible(root, config.channel);
      const costs = new FileCostSink(path.join(dataRoot, "data", "costs-memo.jsonl"));
      const llm = new Llm(adapters().llm, config, costs, config.budgets.perScoutUsd);
      const file = await weeklyMemo(llm, { bible, dataRoot }, readHistory(dataRoot));
      console.log(`Memo: ${file}`);
      break;
    }

    case "appeal-kit": {
      const out = appealKit(openVideo(arg));
      console.log(`Appeal kit: ${out}`);
      break;
    }

    case "dashboard": {
      console.log(`Dashboard: ${dashboard(dataRoot, ALL)}`);
      break;
    }

    case "voice-design": {
      // Your channel's narrator: an ElevenLabs voice generated from a description, unique to you.
      const { designVoice, saveDesignedVoice, DEFAULT_PREVIEW_TEXT } = await import("./adapters/elevenlabs");
      const dir = path.join(dataRoot, "data", "voice-design");
      const last = path.join(dir, "last.json");
      if (values.save) {
        if (!fs.existsSync(last)) fail('make previews first: voice-design "description"');
        const prev = JSON.parse(fs.readFileSync(last, "utf8")) as { description: string; previews: { file: string; generatedVoiceId: string }[] };
        const pick = prev.previews[Number(values.save) - 1];
        if (!pick) fail(`--save takes the preview number, 1–${prev.previews.length}`);
        const voiceId = await saveDesignedVoice(pick!.generatedVoiceId, values.name ?? "Channel narrator", prev.description);
        const { setYamlValue } = await import("./core/yaml-edit");
        const cfgFile = path.join(root, "config.yaml");
        let text = fs.readFileSync(cfgFile, "utf8");
        text = setYamlValue(text, ["voice", "elevenlabs", "voiceId"], voiceId);
        text = setYamlValue(text, ["voice", "provider"], "elevenlabs");
        fs.writeFileSync(cfgFile, text);
        console.log(`Saved as "${values.name ?? "Channel narrator"}" (voice id ${voiceId}) and set in config.yaml. It's now the narrator for new videos.`);
        break;
      }
      if (!arg) fail('describe the voice: voice-design "warm, dry, unhurried American male documentary narrator in his late thirties"');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const previews = await designVoice(arg!, values.text ?? DEFAULT_PREVIEW_TEXT, path.join(dir, stamp));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(last, JSON.stringify({ description: arg, previews }, null, 2));
      console.log(`${previews.length} previews of "${arg}":`);
      previews.forEach((p, i) => console.log(`  ${i + 1}. ${p.file}`));
      console.log('\nListen to them. Keep one with: npm run pipe -- voice-design --save <number> --name "Your narrator"');
      console.log("Not right? Run voice-design again with a different description; each run uses a little of your credit.");
      break;
    }

    case "voice-file": {
      // Your own narration: copy the take into the video and re-run from the voice stage.
      const store = openVideo(arg);
      const file = positionals[2];
      if (!file || !fs.existsSync(file)) fail("usage: voice-file <id> <path to your recording (wav, mp3, m4a, flac)>");
      const ext = path.extname(file!).toLowerCase().replace(".", "");
      if (!["wav", "mp3", "m4a", "flac", "ogg", "aac"].includes(ext)) fail("use a wav, mp3, m4a, flac, ogg or aac file");
      fs.mkdirSync(store.path("voice"), { recursive: true });
      for (const f of fs.readdirSync(store.path("voice"))) if (/^recording\./i.test(f)) fs.rmSync(store.path(`voice/${f}`));
      fs.copyFileSync(file!, store.path(`voice/recording.${ext}`));
      if (config.voice.provider !== "recorded") console.log('Note: set voice.provider to "recorded" in config.yaml so the voice stage uses it.');
      store.updateState((s) => {
        for (const name of ALL.slice(ALL.indexOf("voice"))) delete s.stages[name];
        delete s.justShorts;
        delete s.approvals.C;
      });
      console.log(`Saved your recording. Aligning it to the script…`);
      await run(store);
      break;
    }

    case "earth-login": {
      const { signInToEarth } = await import("./adapters/earth-studio");
      const profile = path.join(pipelineRoot(), "data", "browser", "earth-studio");
      console.log("A separate Chrome window is opening. Sign in with the Google account that has Earth Studio, wait for its start screen, then close the window.");
      await signInToEarth(profile);
      console.log("Saved. Zooms now render by themselves.");
      break;
    }

    case "earth": {
      const store = openVideo(arg);
      if (!store.has("shots.json") || !store.has("voice/timings.json")) fail("this video has no pictures or narration yet; run it first");
      const ctx = contextOf(store);
      const tasks = earthTasks(ctx);
      if (!tasks.length) {
        console.log("This video has no zooms.");
        break;
      }
      const [, , shot, ...rest] = positionals;
      if (!shot && !values.skip) {
        for (const t of tasks) console.log(`${t.ready ? "done " : "to do"}  ${t.shot}  ${t.place}  ${t.seconds} s`);
        if (store.has("earth/TO-DO.md")) console.log(`\nSteps: ${store.path("earth/TO-DO.md")}`);
        break;
      }
      if (values.skip) skipEarth(store, tasks);
      else {
        const task = tasks.find((t) => t.shot === shot);
        const source = rest.join(" ").trim();
        if (!task || !source) fail(`usage: earth <id> <${tasks.map((t) => t.shot).join("|")}> <your .mp4, or the folder of frames>`);
        try {
          const v = await addEarthClip(ctx, task!, source);
          console.log(`${task!.shot}: saved, ${v.width} x ${v.height}, ${v.seconds.toFixed(1)} s`);
        } catch (e) {
          fail(`${task!.shot}: ${(e as Error).message}`);
        }
      }
      store.updateState((s) => {
        for (const name of ALL.slice(ALL.indexOf("earth"))) delete s.stages[name];
        delete s.justShorts;
        delete s.approvals.C;
      });
      await run(store);
      break;
    }

    case "golden": {
      if (arg === "add") {
        const list = goldenAdd(dataRoot, positionals[2] ?? fail("usage: golden add <id>"));
        console.log(`Golden set: ${list.length} video(s) (about ten is the target).`);
      } else {
        const list = goldenList(dataRoot);
        console.log(list.length ? list.join("\n") : "The golden set is empty. Add approved videos with: golden add <id>");
      }
      break;
    }

    case "eval": {
      const bible = loadBible(root, tutorial ? "tutorial" : config.channel);
      const r = await runEval({
        root,
        dataRoot,
        baseConfig: runConfig,
        bible,
        adapters,
        label: values.label ?? "candidate",
        candidateConfig: values.candidate,
        candidatePrompts: values.prompts,
        ids: arg ? [arg] : undefined,
      });
      console.log(`\n${r.verdict.adopt ? "ADOPT: the candidate does at least as well." : `KEEP the current setup: ${r.verdict.reasons.join("; ")}.`}\nReport: ${r.file}`);
      break;
    }

    case "browser-login": {
      if (!arg || !positionals[2]) fail('usage: browser-login "Tool name" https://app.tool.com/login');
      const { openBrowser, profileDirFor } = await import("./tutorial/browser");
      const host = new URL(positionals[2]!).hostname.split(".").slice(-2).join(".");
      const { context, page } = await openBrowser({ profileDir: profileDirFor(dataRoot, arg!), headless: false, allowedDomains: [host, "google.com", "microsoft.com", "apple.com", "github.com"], maskSelectors: [], maskPatterns: [] });
      await page.goto(positionals[2]!);
      console.log(`Sign in to ${arg} in the browser window, then close the window. The session is kept in ${profileDirFor(dataRoot, arg!)} (git-ignored).`);
      await new Promise<void>((r) => context.on("close", () => r()));
      console.log("Saved.");
      break;
    }

    case "drift": {
      const ids = arg ? [openVideo(arg).id] : VideoStore.list(dataRoot);
      const server = demo ? await startDemoApp() : null;
      try {
        for (const id of ids) {
          const r = await driftCheck(new VideoStore(dataRoot, id), dataRoot, config);
          if (r) console.log(`${id}: ${r.ok ? "still works" : `BROKEN at ${r.failedAt}`}${r.ok ? "" : ` → ${r.report}`}`);
        }
      } finally {
        server?.close();
      }
      break;
    }

    default:
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
