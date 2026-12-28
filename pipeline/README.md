# Faceless video pipeline

> **New here? Start with [GETTING-STARTED.md](GETTING-STARTED.md)**: the steps from an empty channel to your first finished video.
>
> **Prefer buttons to commands?** Double-click `Start control panel.cmd` (or `npm run ui`). The Halfpenny control panel (`src/ui/`) runs the same commands as background jobs, shows each video's next step, and follows runs live, whether the panel or a terminal started them. Its estimates (`src/ui/tracking.ts`) learn from `timings.jsonl`, which each run writes in the video's folder. It listens on 127.0.0.1 only, refuses other host names, needs a per-session token for every action, and never serves `data/secrets/` or browser profiles.

The code for [the pipeline plan](../plans/Automated%20video%20pipeline%20plan.md). **Built so far:**
- **Phase 1, the script factory:** a topic becomes a fact-checked script. One that passes every check approves itself.
- **Phase 2, the video factory:** the script becomes a rendered, QA-checked video. One that passes every check approves itself.

```
research → outline → script → editor → factcheck → review (checkpoint B) → export
  → visualplan → assets → voice → earth (Google Earth zooms, if any) → scenes3d (Blender) → storyboard → sound → render → qa → final (checkpoint C)
  → package → owned → shorts → upload (private, with a publish date)
```
then `analytics`, `memo`, `appeal-kit` and `dashboard` as commands.

You choose what is made (see "With, without or only Shorts"):

```
film and Shorts   everything above
film alone        the same without shorts
Shorts alone      research → shorts → final → upload
```
A finished film that passes every check uploads and is scheduled without waiting for you; `hold <id>` keeps one back.

## Setup

You need Node.js 22 or later.

```
cd pipeline
npm install
npm run pipe -- doctor        # checks config, bible, prompts and credentials
```

### Which Claude account pays

`llm.default.provider` in `config.yaml` sets this:

- **`claude-code` (the default): your Claude subscription.**
  - Each model call runs through Claude Code's headless mode (`claude -p`), so you need Claude Code installed and signed in. No API account is needed.
  - Calls count against your plan's usage limits, and a full research run makes 15–25 of them at Opus effort `high`. On a smaller plan you may hit the limit partway through. That pauses the film; it isn't a failure:
    - **5-hour limit:** the control panel shows when it resets and continues by itself two minutes later. The panel's window has to be running and the computer awake; a film paused while the panel was closed continues when you next open it. A button on the film's page turns this off for that film.
    - **Weekly, per-model and spending limits:** these can take days, so the film waits for you.
    - **What is repeated:** only the call that was cut off. The step's earlier answers are kept in the film's `answers/` folder until the step is over. `rerun`, and trying again after any other failure, always asks the model afresh.
  - The costs shown are what the same tokens would cost on the API. They are an estimate, not a bill, and the per-video budget in `config.yaml` uses them as a usage guard. It is set to $90: a 10 to 14 minute film is expected to use $45 to $75, an estimate scaled up from two short test films. A run that reaches the limit stops, and carries on from there once you raise it (control panel → **Setup**).
  - Limits of this mode: no PDF or image input yet, and web search returns no hit list, so sources come from the model's answer.
- **`anthropic`: the Claude API, billed per token** to a Claude Console account, separate from claude.ai. Sign in with `ant auth login` (or set `ANTHROPIC_API_KEY`). Max, Ultra and Team plans include monthly API credits, which you claim on claude.ai under Settings → Billing. If Claude Code warns that its own `/login` is expiring or has ended, run `/login` before you go on. Otherwise Claude Code can switch to the Console sign-in without asking and bill the conversation so far to that account.

To pull company financials from SEC EDGAR, put your own name and contact address in `research.secUserAgent` in `config.yaml`; SEC requires automated clients to identify themselves. EDGAR is skipped while that field is empty.

## Try it free first

`--demo` runs every stage with a scripted model and invented sources about a fictional company (Northgate Wholesale, from the style mockups). It makes no API calls, costs nothing, and keeps its files in `demo/`.

```
npm run pipe -- new "How does Northgate Wholesale really make money?" --demo
```

Then open `demo/videos/<id>/review.html`, edit `script.md` if you like, and run the `approve` command the pipeline prints. (To see the demo stop here, set `checkpoints.B: manual` first.) The demo plants a wrong quote, which the quote check drops, and an unsupported "80%", which the repair loop removes.

After approval the demo builds a one-minute video:
- It plans 15 shots and narrates with Windows' built-in voice.
- It looks at a still of every shot, composes a score, mixes the sound, renders `final.mp4` in 4K and runs QA. Allow about half an hour; the first run also downloads a 130 MB headless browser.
- It stops at checkpoint C. QA blocks approval because of the scratch voice; to approve the demo anyway, add `--override "demo"`.

## A real documentary

```
npm run pipe -- scout                         # weekly slate in scout/<date>/slate.md (checkpoint A)
npm run pipe -- new --from-slate 2026-12-21 --pick 2
#   or: npm run pipe -- new "Why did X fail?" --angle "optional angle"
```

At **checkpoint B** a script that passes every fact and policy check approves itself, and the run carries on. One that doesn't pass waits for you, and so does every script with `checkpoints.B: manual` (or Setup, YouTube). Then open `videos/<id>/review.html`:
- every paragraph sits beside the exact words of its sources;
- every flag is listed, and the computed insight shows its inputs;
- the "what we cut" memo and the research standard are at the bottom.

Edit `videos/<id>/script.md` in any editor, then:

```
npm run pipe -- approve <id>      # 1st time: saves your edits (edits.jsonl) and fact-checks them again
npm run pipe -- approve <id>      # 2nd time, with no further edits: approves and writes outputs/
```

The script has already been put right when it gets to you: flagged paragraphs are rewritten and checked again (`script.repairRounds`), and a line that still can't be supported is taken out. So there should be nothing blocking. The exception is a script **you** edited: your words are checked but never changed for you. If that check blocks a line, change it, or approve anyway with `--override "reason"`; the reason is recorded.

**If a brand is paying for the video,** save `videos/<id>/sponsor.json` before packaging:

```
{ "name": "Brand", "line": "Try Brand free for 30 days", "url": "https://brand.example/you" }
```

The description then shows the line near the top, marked "(ad)", and the upload carries YouTube's "Includes paid promotion" label. The spoken read isn't written for you: set `checkpoints.B: manual` for this film and add it to the script at checkpoint B, about a third of the way in, and say plainly that it's a sponsor.

After checkpoint B the run carries on by itself:
1. **Visual plan:** the model picks a shot for each beat. Shots point at dossier claims and data series by id, so every number on screen comes from the research, never from the model.
2. **Assets:** each shot gets a license record before anything renders.
3. **Voice:** the narration is synthesized with word-level timings.
4. **Storyboard:** one still of every shot is looked at before the long render, and whatever is wrong is put right: another heading, another picture or another shot altogether, under the same rules as the plan. Each repaired shot is drawn and looked at again, and a repair stays only if it is better than what was there. A shot that still fails after `qa.repairRounds` tries is taken out (the one before runs on) or replaced by the narrator's own words.
5. **Sound:** an original score, desk sounds and the narration are mixed and mastered. `sound/effects-only.mp3` and `sound/music-only.mp3` hold each layer alone: play the effects by themselves, and turn down any that make no sense without the picture.
6. **Render:** Remotion renders `final.mp4`.
7. **QA:** automatic checks run on the finished file. If the picture check still finds a blocking problem, that shot is put right and the run goes back by itself; only the parts of the film that changed are drawn again.

At **checkpoint C** a film that passes every check approves itself and carries on to the upload. Set `checkpoints.C: manual` (or Setup, YouTube) to watch every film first. By then the problems are already fixed; `qa.md` lists what was put right, and the control panel shows the same. What code can't fix still blocks, and says so: a scratch voice, or narration that can't be heard back after several readings. When it waits, watch `videos/<id>/final.mp4` with `qa.md` beside it, then run `npm run pipe -- approve <id>` again. To change something, re-run from a stage with a note, for example `rerun <id> --from visualplan --note "at 1:42 show the 10-K page instead"`.

Other commands:

| Command | What it does |
|---|---|
| `status [id]` | Lists videos, or shows one video's stages |
| `run <id> [--until outline]` | Runs or resumes a video. Finished stages whose inputs haven't changed are skipped, so re-running is free |
| `rerun <id> --from script --note "Lead with the 2019 recall"` | Re-runs from a stage, giving the model your note |
| `shorts <id> on` / `off` | Makes this film's Shorts, or leaves them out. Works while the film is being made |
| `shorts <id> [--again] [--note "..."] [--no-upload]` | Makes the Shorts of a finished film and nothing else. `--again` writes and draws new ones, following your note |
| `costs [id]` | Model spend per video and per call |

## What each video folder holds

| File | Contents |
|---|---|
| `sources/S*.txt`, `sources.json` | Private text copies of every source, for fact-checking and appeals |
| `dossier.json`, `dossier.md` | Claims with word-for-word quotes, all checked in code; also the timeline, people and companies, and data series |
| `outline.json`, `outline.md` | Angles, structure, the question that carries the film, beats and the computed insight (calculated in code, not by the model). `outline-plans.json` has every plan that competed |
| `script.draft.json` → `script.json` | The writer's draft, then the fact-checked version |
| `factcheck.json` | Every check result and flag |
| `review.html`, `script.md` | Checkpoint B |
| `edits.jsonl` | Your edits, the evidence of human authorship for an appeal |
| `outputs/` | `narration.txt` for the voice, `narration.md`, and `sources.md` for the description |
| `visualplan.json`, `shots.json` | The planned shots, then the shots with their assets attached |
| `direction/animatic.html`, `direction/plan.json` | [Sequence review](VISUAL-DIRECTION.md) with narration, archive previews, staged camera notes and timed comparisons |
| `assets/ledger.json`, `assets/credits.md` | A license record for every visual and music track, plus the credits for the description |
| `voice/narration.wav`, `voice/timings.json`, `voice/captions.srt` | The narration, every word's timing, and a caption file for YouTube |
| `storyboard/` | The still of every shot, and what was repaired (`repairs.json`) |
| `sound/mix.wav`, `sound/report.json` | The finished mix, its loudness and every sound in it |
| `render/props.json`, `final.mp4` | Exactly what was rendered, and the video |
| `qa.json`, `qa.md` | The QA report |
| `costs.jsonl` | Every model call, with its tokens and cost |
| `state.json` | Stage status, notes and approvals |

## How the checks work

- **Quote check** (`src/checks/quotes.ts`): each claim's quote must appear in the saved source, ignoring typography; `...` skips words, but the pieces must appear in order and close together. On screen a quote is credited to the person who spoke only when the source itself names them. Claims that fail are dropped before writing starts.
- **Number checks** (`src/checks/numbers.ts`): a number claim's value must appear in its quote, and every number in the script must trace to a claim the paragraph cites.
- **Independent checker:** a separate call that gets no context from the writer judges each paragraph against the source passage around each quote.
- **Policy check:** flags investment advice, credential claims, unattributed allegations, invented quotes and alarm words.
- **Similarity:** compares five-word sequences with your last 30 approved scripts.
- **Repair loop:** flagged paragraphs go back to the writer for up to two rounds. Your own edits are re-checked but never rewritten automatically.
- **Rotation:** no story structure twice in a row, and none in more than 30% of the last ten videos.

## The human touch

### Writing

`bible/documentary.yaml` gives the narrator a personality and sets the humor rules:
- The narrator is one curious, slightly dry person who has actually read the filings.
- The humor is dry and observational, drawn from the facts. Jokes are never aimed at victims, and serious beats stay serious.
- The file also lists the machine-writing tells to avoid.

The **editor** stage rewrites the researcher's accurate but flat draft in that voice:
- It varies the rhythm, adds contractions, reactions and a callback to the opening.
- A light line stays or goes in only where the facts are absurd by themselves.

**Keeping people watching.** What to aim for was measured on 126 films from 21 documentary channels, each channel's hits against its own flops (`research_notes/YouTube discovery/script_study_2026-12.md`). The hits had one question pulling through the whole film, something definite in somebody's way, stakes that grow, and parts that make the next one necessary. The amount of facts, the jokes and the cutting speed made no clear difference.
- **Plans:** three whole outlines from different ways into the same facts (`script.plans`). A panel reads them blind, in changing order, and picks one; all of them stay in `outline-plans.json`.
- **Drafts:** two whole scripts of that plan, told differently (`script.drafts`), picked the same way.
- **The viewer check** (`src/stages/hold.ts`): after the editor, the script is scored on those qualities and on what it asks of the ear, and the stretches where a viewer would leave are named. The editor cuts and rewrites them. The new version is kept only when it wins five of six blind comparisons with the old one; at most `script.holdRounds` rounds.
- **Openings:** five other openings, each a different way in, compete blind with the one there is.
- **Counted in code** (`src/checks/pace.ts`): figures, dates, caveats and turns per hundred words, against the same films.
- The panel is good at telling a channel's hits from its flops, but much of that is the subject, so its choice between versions of one film is a judgement and not a forecast. `editor-report.json` holds the scores, the reasons and every opening that competed.

Then:
- If the script is over `script.maxWords`, it is trimmed (`prompts/script-trim.md`, at most two rounds). The fact check's corrections are told how many words they have left.
- It can't change facts. A paragraph whose rewrite adds a number no cited claim supports goes back to the draft, and the fact check runs after the editor anyway.

The code linter (`src/checks/style.ts`) flags machine writing as warnings at checkpoint B:
- stock phrases ("here's the thing", "let that sink in");
- the "it's not X, it's Y" construction;
- even sentence rhythm (it measures how much sentence lengths vary);
- too few short sentences;
- dash-heavy or question-heavy prose;
- too many rule-of-three lists;
- uncontracted, stiff grammar;
- repeated paragraph openers.

The policy check also flags risky jokes (`humor_risk`).

### Visuals

- **Ink:** charts, timelines and underlines are drawn with rough.js ink. Each stroke uses a fixed seed, so it stays the same from frame to frame instead of shimmering. The key value gets circled by hand.
- **Margin notes:** the visual planner adds a handwritten note in Caveat to about one shot in four. Notes are 7 words at most, carry no new facts, and any number in them is checked against the shot's claims.
- **Direction** (`src/direct.ts`): one place decides when each thing appears (on the word that names it), how one shot becomes the next, and what is heard at that moment. Picture and sound read the same decisions.
- **Cut paper:** explanations lie on cream paper: cut cards, torn strips, craft-paper maps, ink and red pen. Chapters, small photographs and drawn 3D scenes lie on dark coloured paper, one colour a chapter. One lamp at the upper left throws every shadow. Paper moves in 12 poses a second, the camera on every frame. The kit is `render/cut.tsx`; the colours and rules are in [the palette guide](VISUAL-DIRECTION.md#cut-paper).
- **Sources** are named at the lower left in small quiet type for five seconds, and not again while the shots after it use the same one. The description lists them all.
- **Chapter colours** (`chapterTones` in `src/direct.ts`): amber, steel, brass, verdigris and dark red take turns, and the last chapter comes back to the amber of the first.
- **Cuts** (`src/cuts.ts`): each cut has a reason, and the reason decides how it is made. The study behind it is in `../research_notes/editing-craft-study.md`.
  - Inside a thought: a hard cut on the word, the picture 2 to 6 frames ahead of the voice.
  - Where the narration breathes: a dissolve. Where a thought ends, and on both sides of a chapter card: a new sheet with a torn front is drawn across the frame. Never more than a quarter of the shorter shot, and none in the opening half minute.
  - Between two shots of type: the first fades away before the second comes, so words never lie over words.
  - Between a dark shot and a pale page: six frames of dissolve, so it doesn't flash.
  - A list of quick pictures cuts hard at an even beat; the planner is asked to let the last one hold.
  - The planner may ask for a `match` (two subjects in the same place at the same size), one `flash`, or a return to an earlier photograph, which starts as close as it was left and pulls out.
  - Photographs are framed so the subject starts near where the eye already is, and all move at one speed and in one direction until the story breathes. When a shot has said everything it has to say, the camera leans in slowly instead of stopping.
- **Chapters** get a card in a longer pause: a torn picture printed in one ink on the next chapter's coloured paper.

### Scenes built in Blender

- **Any scene:** a shot of type `staged` describes one moment held still: a place, the things and people in it, the light, and a camera that moves through it. Nothing in the scene itself moves. `scenes3d/` builds it. How to describe one, and how the engine works: [scenes3d/README.md](scenes3d/README.md).
- **Look:** `blender.look: paper` makes every scene a diorama of cut and folded paper, like the rest of the film; `real` is the lifelike look. A film keeps the scenes it has: the setting counts when its 3D stage runs.
- **People and rooms:** made new for each film from the planner's description, checked in test pictures, and kept the same to the end of the film. When one doesn't come out well, a ready-made person or place takes over.
- **Models:** looked for online as they are needed (CC BY and CC0 only, no account), pictured from four sides, chosen by the model that writes the film, and deleted again when the film's scenes are done. Whoever made them is credited on screen and in the description.
- **Judged before it is rendered:** three quick pictures of every scene are scored on eight points plus the engine's own technical checks (`src/checks/staged.ts`: light 20, modelling, materials, camera and storytelling 14 each, environment 10, rendering 7, compositing 5, technical 2). Below `goodScore` the description is improved, up to `reviewRounds` times. A scene that stays below `leastScore` gets one more try with another idea altogether (`prompts/scene-again.md`); if that fails too, it is not used, and the photograph found in case takes its place. The scores are a language model's judgement, not a measurement: look at the storyboard yourself.
- **Labelled:** every scene carries "Reconstruction" (people in it) or "3D illustration" on screen. A film with a scene that has people in it, or is set anywhere but the bare studio or the white scale model, is uploaded with YouTube's altered-content label, because the scene looks real and didn't happen in front of a camera. `publish.containsSyntheticMedia` overrides it.
- **Thumbnails:** up to `blender.maxThumbnails` of the ten ideas can be a scene of their own (style `render`).
- **Time:** at 1080p `standard` on the RTX 4050, 2 to 4 seconds a frame outdoors, about 9 with people on the dark stage (the mist is half of it), about 12 indoors: a 6-second shot takes 6 to 40 minutes. Frames are kept, so an interrupted scene carries on.
- **How many, and where:** `maxScenes` is for a film of 15 minutes; other lengths get their share, 3 at least and one and a half times the number at most. The planner is told to aim for five in six of them (about 15 of 18), because some don't pass the check: an unbroken way in at the start and one or two short ones after it, one at each turn, one or two at the end, in three or four places that come back. `spreadProblems` in `src/checks/staged.ts` asks for a better plan when they are few, late, bunched or scattered over too many places; it never refuses one. Each takes about a quarter of an hour, so 15 are about four hours.
- **Kept once made:** the picture check may take a finished scene out only for something that misleads or is broken, never because it could be better.
- **Settings:** `maxScenes`, `sceneProfile`, `sceneHeight`, `sceneTimeoutMinutes`, `goodScore`, `leastScore`, `reviewRounds`, `newPeople`, `maxThumbnails`, `look` under `blender:` in `config.yaml`.

### Blender charts (tier-2 3D)

- **Templates:** `scenes3d/render_shot.py` builds each scene from data. `paper_stacks` stacks paper sheets, one pile per value, and is used for money; `desk_bars` uses matte paper blocks. Both render in EEVEE with soft window light, shallow focus and a slow camera move.
- **Values:** the numbers are drawn on top by Remotion, so they stay crisp and checkable.
- **Speed and limits:** about 0.8 seconds a frame at 1080p on an RTX 4050, so a 6-second shot takes about 2.5 minutes. Up to `blender.maxShots` shots per video.
- **Cache and fallback:** finished renders are cached in `data/blender-cache/`. A failure or a timeout falls back to the Remotion 3D version of the shot.
- **Finding Blender:** `blender.command: auto` finds a normal install, `BLENDER_BIN`, or the Microsoft Store launcher. The Store version can only be started through its launcher, so the pipeline waits for the `done.json` file the script writes at the end.

## Phase 4: the tutorial channel

A separate channel, with its own data in `tutorials/`, its own bible (`bible/tutorial.yaml`, in the Drafting table style) and its own history. It shares the editor, fact check, checkpoints, voice, QA, packaging and owned outputs with the documentaries. Add `--tutorial` to any command.

```
docs → spec → specreview (checkpoint S) → explore → codify → script → editor → factcheck → review (checkpoint B)
  → export → voice → record → verify → render → qa → final (checkpoint C) → package → owned
```

```
npm run pipe -- browser-login "Notion" https://www.notion.so/login     # once per tool: you sign in by hand
npm run pipe -- new --tutorial --tool "Notion" --task "build a habit tracker database" --docs notion.so,notion.com
```

What each stage does:
- **docs**: the research stage, fenced to the tool's official documentation domains. Every claim is quote-checked.
- **spec** writes the demo spec from the docs: goal, steps citing the docs, the domains the browser may visit, code-checkable end-state checks, common mistakes, and the **original test** (how many actions the task really takes, where the docs and the app disagree, or what the tool actually produced).
- **Checkpoint S**: you approve the spec, because the next stage acts in your account.
- **explore**: a browser agent (Playwright) does the task. Each turn the model sees the page's accessibility tree and returns one action, so it works through your subscription. Every action, including failures, is logged. Code enforces three guards:
  - navigation is fenced to the spec's domains;
  - buttons that look like delete, buy, pay, send, invite, publish or upgrade are refused unless the spec is marked risky;
  - passwords go in as `{{secret:NAME}}` from your environment, never through the model.
- **codify** turns the successful path into a fixed script (`codified.json`, plus a readable `codified.spec.ts`) and replays it from scratch to prove it works. The run log becomes `sources/RUN.txt`, so the original test's facts pass the same quote check as everything else.
- **script → review**: narration, one section per step. The same editor, fact check and checkpoint B run as for documentaries.
- **record** replays the script at human speed, **paced to the narration**, with:
  - a visible cursor and click ripples;
  - personal data blurred (`tutorial.maskSelectors` and `maskPatterns`: emails, keys, card numbers);
  - a screenshot per step.
- **verify** runs the end-state checks in code, then an image check on each step's screenshot looks for readable personal data and confirms the final result. Image input works on the subscription too: pictures are sent inside the message.
- **render** uses the Drafting table frame:
  - the real recording on a blueprint grid, zooming toward each click;
  - a step list, and a title block with the tool, version, test date and current step;
  - an outro card with what the run showed.

  Slow page loads are absorbed by retiming each section.
- **package / owned** do the same as for documentaries, plus:
  - numbered series titles ("Notion #3: …");
  - affiliate disclosure at the top of the description (`tutorial.affiliates` in `config.yaml`);
  - a "tested with version, on date" line;
  - screenshot thumbnails;
  - a guide page with each step's screenshot and a downloadable prompt pack of everything typed;
  - a LinkedIn post.
- **drift**: `npm run pipe -- drift --tutorial` replays every tutorial's script. If the tool changed, it writes `drift.md` naming the broken step and the plan's fixed response order: correct the description, pin a comment, trim in Studio, and only then re-record. Run it weekly with Windows Task Scheduler.

The free demo uses Notely, an invented notes app served locally, so a real browser explores, records and verifies with no account:

```
npm run pipe -- new --tutorial --tool Notely --task "create a tagged note and export it" --demo
```

The demo docs say "Save" but the app's button is "Save note". The explorer hits that mismatch for real, and it becomes the video's original test.

## Phase 3: publish, own and learn

### After checkpoint C, the rest runs by itself

**package** writes everything the upload needs into `package/`:
- **Titles:** twenty candidates, checked in code, then ranked blind among real titles. A title is rejected for:
  - a repeated template (one of the last 30 titles with only the names swapped);
  - the same opening words as a recent title;
  - the same title shape as the last video;
  - alarm words, shouting capitals or exclamation marks;
  - any number that isn't in the research.

  The best twelve clean titles go to the contest below.
- **Thumbnails:** ten ideas are drawn from the film's own photographs (`package/thumbnail-ideas/`), then (`src/stages/contest.ts`):
  - a judge (`prompts/thumbnail-judge.md`, same model) sees them at sidebar size before it learns what the film is about, may ask for corrections, and names every picture and title that misleads: those can't win;
  - each picture is paired with a title or two, and the pairs are ranked blind among 24 real videos from channels like this one, four times in different company;
  - the packager sees its best, its worst and the real videos that beat them, and tries once more;
  - the finalists are ranked again in new company, because the best of many is partly the luckiest;
  - the best three pairs that are different ideas are kept. `thumbnail-1.png` always belongs to the first title, which is the one uploaded. All results are in `package/contest.json`.
- **Real videos** come from the scout's newest look at YouTube (or a new look, about 1,400 lookups, when there is none from the last 45 days). Their thumbnails are kept in `data/rivals/`, only to be looked at. Without any, the pairs are ranked against each other.
- **Description:** a hook, chapters timed from the narration (they follow YouTube's rules: first at 0:00, at least three, 10 seconds apart), sources, credits from the license ledger, links, the AI disclosure line, and "not financial advice" on finance topics.
- **Also:** tags, the caption file, the upload flags, and `studio-checklist.md` for the settings that have no API.

**owned** writes the outputs you own:
- `owned/newsletter.md`: an issue in the narrator's voice. Each fact cites a claim; code checks the numbers, and the citations become numbered source footnotes. You edit it and send it.
- `site/<id>/index.html`: the written guide, with the computed insight and its chart, the timeline, each key fact beside its source quote, what didn't make the video, and all sources. The video is embedded once it's published.
- `owned/facebook.txt`: a caption with no links and at most five hashtags, plus the disclosure line.
- `owned/disclosures.md`: the AI disclosure lines for each platform, which you set in the channel bible.

**upload** sends the film to YouTube, then its Shorts. All go up **private**, each with a publish time in its next free slot (see "When to publish"), so you still have hours or days to look at them there.
- It doesn't wait for an approval: the film goes up once it has passed every quality check. One that fails a check stops and waits for you, with a tick box for the upload.
- To keep a film back, a test for example, untick the upload box when you start it, press **Keep this one back** on its page, or use `new "<topic>" --no-upload` or `hold <id>` (`hold <id> --off` lets it go again).
- With `checkpoints.C: manual` it waits until you have watched and approved the film. A film approved before this step existed never uploads by itself.
- The disclosure line in the description says what really happened: that a person approved the film, or only its script, or that nobody did (`disclosure` in the channel bible).
- `publish.auto: false` in `config.yaml` (or Setup, YouTube) turns it off for every film.
- It never uploads twice. If the connection drops, it first looks for the video on your channel. Once a film is up, packaging keeps its title and description.
- Without a sign-in it waits and says so. Demo videos are never sent.

**YouTube has the last word on what is published.** The `publish.json` files only remember its last answer. The pipeline asks again at the start of every run and before it picks a publish time, and the panel asks when it opens and every half hour:
- A date you changed in Studio, a film made public early, a rejection: taken over.
- A video you deleted: marked as gone. It frees its weekly slot and is never uploaded again by itself. `publish <id>` still sends it if you ask. For a deleted Short the film's page offers **Make the Shorts** once more, or run `shorts <id>`: new ones take its place, and the old files keep their record as `publish.deleted.json`.
- A finished film you uploaded by hand: found among the channel's last 50 uploads by its exact title, and linked instead of sent twice.
- When YouTube can't be reached, the last answer stands, and the panel and the log say how old it is.

### Commands

| Command | What it does |
|---|---|
| `youtube-auth` | Signs you in to YouTube once (details below) |
| `publish <id> --at next [--thumbnail 2] [--dry-run]` | Uploads the video **private**, scheduled for the next free weekly slot (see "When to publish"; `--at 2027-01-10T15:00:00Z` picks an exact time), then sets the thumbnail, captions and playlist. `--dry-run` prints the exact request and sends nothing. It refuses to upload a video twice. |
| `publish <id> --short --at next` | The same for its first Short, once the film is up. `--short 2` is the second |
| `publish <id> [--short [2]] --move --at <time>` | Changes when an uploaded video goes public |
| `publish-check [id]` | Asks YouTube about uploaded videos and saves the answer: a date changed in Studio, public, rejected, deleted. The pipeline does this by itself when it starts |
| `analytics [id]` | Pulls views, watch time, average percentage viewed, revenue (if monetized) and the retention curve. Every drop is traced to the sentence playing at that moment and written to `analytics/latest.md` |
| `memo` | The weekly analyst memo (`data/memos/<date>.md`): what held viewers, where they left, and three testable changes |
| `appeal-kit <id>` | Zips the evidence of human authorship (your approvals and edits, the drafts, sources, licenses, QA, costs) with a cover note. Use it if a monetization review starts; appeals are due within 21 days |
| `dashboard` | Writes `data/dashboard.html`: every video's stage, QA, publish date, views, cost and revenue |

### When to publish

The slots are `publish.schedule` in `config.yaml`, and in the panel under Setup, YouTube: long videos on **Sunday at 10 a.m. New York time**, its two Shorts on the following **Tuesday and Friday at 4 p.m.** One film a week: if a week (Monday to Sunday, New York time) already has a film, on any day, the new one goes to the next free week, at least six hours away. Each Short has a weekly slot of its own and follows the same rule in it. One Short is made for each line in `publish.schedule.shorts` (one to three), from the next film on. A date you pick yourself is always kept. The panel shows and takes every time in Indian time (IST); the slots themselves stay on New York's clock, so they come an hour earlier in India during US summer time.

Timing is a small lever. YouTube's own help page says publish time "is not known to impact a video's long-term performance". What was checked on 2026-12-25:

**Long videos**
- **vidIQ (40.2 million US uploads, views after 30 days against the channel's own average):** Sunday +3.5%, Saturday +2.2%, Wednesday -2.2%. The best and worst hours end within a few percent of each other.
- **Buffer (1.8 million videos, by engagement):** Sunday 10 a.m. is the best slot of the week, then Sunday 9 a.m.
- **SocialPilot (301,000 videos, by engagement):** Sunday morning is the best single slot, though it prefers 2 to 4 p.m. on weekdays.
- **Our own measurement:** 2,657 long videos from 23 comparable channels, each against its neighbours on the same channel. Weekends +6% (95% range -1% to +11%); weekend uploads from 9 to 11 a.m. +7% (-5% to +23%); Tuesday -6% (-10% to -2%).

**Shorts**
- **Why two a week:** nothing found shows that Shorts add views to the films or take them away. They go with faster subscriber growth, and strangers find them more easily on a new channel. No study tests one film plus a set number of Shorts, so two is a judgement: each needs a story of its own, and one film may not hold three or four. The full study is `research_notes/YouTube discovery/posting_pattern_study_2026-12.md`.
- **Day:** nothing dependable. Buffer and SocialPilot rank Friday first, and our count of 750 Shorts from ten channels had it at +7% (+3% to +30%), but our later count over 84 channels had it at -16% (-23% to -4%). Days between Shorts made no visible difference either, so the two are simply spread over the week.
- **Hour:** the studies that compare views within one channel disagree. PostEverywhere (6,500 Shorts) has Friday 4 to 7 p.m. at +12%, and evenings below average. FeedHive (8,000) has 8 a.m. to noon at +18% and 2 to 4 p.m. at +24%. PostFast (5,900) has 3 p.m. and 6 p.m. below normal. Our own data shows no best hour. 4 p.m. is a fair choice, not a proven one.
- **Review after eight films:** in Studio, look at the subscribers and film views the Shorts brought. Add a third if they bring either; go back to one if they bring neither.
- **Not at the same time as the long video:** vidIQ advises four hours apart. Which goes first makes no measurable difference (OverseerOS, 3,953 long videos).

**Holidays:** long videos published from December 24 to January 2 did 11% worse in our data, but the range (-36% to +15%) is too wide to act on.

These are correlations: channels may save stronger videos for weekends. Your own viewers beat any study. After about ten videos, open Studio's Audience tab, "When your viewers are on YouTube", and set the slot about two hours before the busiest part. YouTube's API doesn't offer that chart or any figure by the hour, so the pipeline can't do this step. It doesn't try to learn the best time from your own views either: at one film a week, a gap of a few percent would take years to show.

### YouTube setup (once)

1. In Google Cloud, enable the **YouTube Data API v3** and the **YouTube Analytics API**.
2. Create an **OAuth client** of type "Desktop app" and download its JSON to `data/secrets/youtube-client.json`.
3. Set the OAuth consent screen to production, accepting the "unverified app" warning for your own account. In Testing status, sign-ins expire after seven days.
4. Run `npm run pipe -- youtube-auth` and sign in with the account that owns the channel.

Tokens stay in `data/secrets/`, which git ignores. Custom thumbnails need a phone-verified channel.

## Phase 2 in detail

- **Shot types:**
  - scene: animated 3D on the chapter's dark paper, drawn from claims (`render/shots/SceneShots.tsx`): a dollar split into a hundred pennies, stacks of coins to scale, one amount lifted out of another, a crowd of a hundred, people paying at a gate, a warehouse aisle, and a model of the business itself (`ModelScene.tsx`: a restaurant, store, warehouse or factory on its land) that opens up and lights each piece as it is named, up to three times in a film;
  - proof: chart, document, insight (the film's own sum; one amount over another is drawn to scale with the answer marked on it), share (a hundred squares), change (a price or rate that stood still, then moved), timeline (spaced by real dates), 3D scene, number;
  - things: cutout, one to three objects that light up as they are named, crossed out or circled when the story calls for it (38 objects in `render/shots/things.tsx`);
  - side by side: table, two to six companies with up to three figures each, or a ranking then and now with a line from each old place to the new one. A claim that names another row's company is refused in that row;
  - price tag: one to three figures hung by cords from a photograph of the product (on their own when no photograph fits);
  - place and people: photo, footage, map, zoom (from the country to the town to one site, from the air; two per film at most), quote (with a portrait of a well-known speaker when a verified one is found);
  - doodle: one pen drawing with a dry line under it, once per film at most and often not at all. Never in the opening or as the last image, and never naming a real person;
  - built in 3D: staged, any place, thing, machine or moment, built in Blender from a description (`blender.maxScenes` in a 15-minute film, in proportion for other lengths);
  - explanation and emphasis: flow, statement (a line of the script set in type as it is spoken).
  - AI-generated clips aren't built.
  - The look lives in `render/palette.ts`, `render/theme.ts`, `render/room.tsx`, `render/stage.tsx` and `render/shots/`.
  - `npm run studio` previews the shots in Remotion Studio, and `npm run stills -- <folder>` renders sample frames.
- **Mix rules, checked in code at plan time and again on the real timings:**
  - at least 40% animated visuals (scenes, charts, maps, diagrams), and at most 25% still photographs filling the frame;
  - at least 40% evidence visuals (charts, documents, insights, shares, timelines and 3D scenes);
  - at most 25% AI-generated;
  - never the same shot type twice in a row (cutouts excepted);
  - at most one statement per 45 seconds or so;
  - no mixed units on one axis, and no 3D for losses, several series or more than six values;
  - nothing on screen for more than 20 seconds of the same type.
- **Pacing, checked in code:** no shot longer than about 10 seconds, at least 4 shots in the first 30 seconds, and a QA warning for any shot where nothing new happens for more than about 4 seconds. The later middle chapters are told by lamplight, on a dark desk. A plan with problems goes back for up to two revisions, and the better plan is kept.
- **Photos and film:** Wikimedia Commons, Openverse (Flickr and museums) and ISO Republic (CC0), with no key needed, plus stock photographs from Pexels and Pixabay when their keys are set.
  - **Limits:** Wikimedia allows 10 searches a minute, or 200 when `assets.wikimediaUserAgent` in `config.yaml` includes a contact (a web address or email). The pipeline paces itself to whichever applies.
  - Openverse allows about 10 searches a day. `npm run pipe -- openverse-register "my video tool" you@example.com` signs up for free and lifts that; then click the link they email you.
  - With a free `EUROPEANA_API_KEY`, photographs from European museums and archives are searched too: strong on history, thin on the present. A free `SMITHSONIAN_API_KEY` (from [api.data.gov](https://api.data.gov/signup/)) does the same for American history, with objects as well as photographs, all CC0.
  - **Your own:** photographs in `library/photos/`, named for what they show (`macys-store-front.jpg`), are looked at first. Burst, StockSnap and Mixkit forbid robots in their terms, Adobe Stock closes its downloads to them, and picjumbo asks people to download from its own pages, so the pipeline never visits those. Instead, the film's page in the panel lists each picture no library had, with buttons that open the right search there and a place to add what you found (also in `assets/wanted.md`). StockSnap's photographs also come through Openverse, 960 pixels wide, when it is registered. The credit reads "Supplied by the channel" unless `library/photos/index.json` gives the author and license.
  - Answers are kept in `data/archive-searches/` (a week for archives, a day for stock), so re-runs don't ask again. If a large picture is refused, a smaller size is used.
  - Only public-domain, CC0, CC BY and CC BY-SA files are accepted; NC, ND and fair-use files never are. A picture used in an earlier video isn't used again.
  - The model looks at the candidates and picks one, or none (`assets.pickByEye`). If nothing fits, the shot switches to the source document. A shot that found nothing while an archive wasn't answering is tried once more at the end.
  - A picture of at least 1800 pixels fills the frame; a smaller one is shown as a print taped to the chapter's dark paper.
- **Film:** the plan asks for film before photographs. Sources, all searched together:
  - Wikimedia Commons and the Prelinger collection (old public-domain film), with no key;
  - [Pixabay](https://pixabay.com/api/docs/), [Coverr](https://coverr.co/developers) and [Pexels](https://www.pexels.com/api/) for modern stock clips, with a free key in `PIXABAY_API_KEY`, `COVERR_API_KEY` or `PEXELS_API_KEY` (put keys in `.env`, copied from `.env.example`; git ignores it);
  - your own clips in `library/footage/`, named for what they show (`shoppers-pushing-carts.mp4`). An optional `index.json` lists `file`, `title`, `author`, `license`, `licenseUrl` and `url`.
  - With a free `DVIDS_API_KEY`, HD footage from US civilian agencies (customs, ports, parcels) is searched too; the description then says it implies no endorsement.
  - Coverr's premium (watermarked) and AI-made clips are left out, and the description gets the "Videos by Coverr" line its free keys ask for. A free key allows 50 searches an hour.
  - Stock clips are generic, so the picker is told not to use one where the narration names a company.
- **Maps:** coordinates come from Natural Earth tables (public domain), never from the model.
- **Zooms in Google Earth Studio** (`assets.earthStudio`): the best-looking zooms, in 3D and 4K, made by themselves once you have signed in.
  - Run `npm run pipe -- earth-login` once: a separate Chrome window opens, you sign in with a Google account that has Earth Studio, and close the window when you see the globe. The sign-in stays in `data/browser/earth-studio` on this computer, which git ignores; treat that folder like a password.
  - After the narration, each zoom is worked out frame by frame so the camera lands on the words that name the place, then rendered in that Chrome window, about 1.5 seconds a frame (6 to 8 minutes a zoom). You can cover the window, but don't close or minimise it. A plan has two zooms at most.
  - A zoom is made again only if the narration around it moves. The ground's height, which keeps the building centred, comes from [Open Topo Data](https://www.opentopodata.org/).
  - If you aren't signed in, or Google changes its site, the video waits and `earth/TO-DO.md` gives the exact place, length and settings to make it by hand. `npm run pipe -- earth <id> <shot> "<.mp4 or folder of frames>"` checks your render and carries on; `earth <id> --skip` uses the free pictures below. The control panel has all of these.
  - Google allows this in monetized entertainment and educational videos without asking, as long as its on-screen credit stays. It is not allowed in adverts or in a film that promotes a business, so skip it there. The licence also doesn't cover distribution in China, Cuba, Iran, North Korea, Syria, Vietnam or occupied parts of Ukraine; a zoom to one of those countries uses the free pictures ([rules](https://about.google/brand-resource-center/products-and-services/geo-guidelines/)).
  - Shorts use the free pictures, because an upright crop would cut Google's credit off.
- **Free zooms from the air** (`assets.aerial`, no key needed), used when you skip Google Earth:
  - The site is looked up in OpenStreetMap from its name or street address. If two places match, if it's a home, or if it isn't near the named town, the shot becomes a printed map instead.
  - In the US the pictures come from USGS and reach a single building. Elsewhere they come from NASA and stop above the town, at about 24 km across; they date from 2000. Both are public domain. Sharper free pictures outside the US are licensed for non-commercial use only, so they aren't used.
  - The pictures show the place as it was when photographed, so check a zoom of anything that has moved or been demolished.
- **Sound** (`src/audio/`, stage `sound`):
  - **Score:** composed in code for each film from its own seed, a low, slow chord with no tune and no beat. It plays only under the opening, the chapter turns, the film's own answer and the ending (`sound.musicWhere: moments`); the narrator is alone the rest of the time. It is your own work, so there is nothing to license or claim. `sound.music: library` uses tracks from `library/music/` instead; they need an `index.json` listing `file`, `title`, `mood`, `source`, `license`, `attribution` and `allowsTvAndLicensing` for each. `auto` prefers the library when it has tracks, and `none` turns music off.
  - **Desk sounds:** a highlighter on a document, a page for a new chapter, air as an aerial zoom falls (loudest where it falls fastest), and small taps under a list. Before the film's own answer, a riser climbs, everything stops for half a second, and the answer lands on one low thump. Ordinary cuts are silent.
  - **Silence:** a paragraph marked `hold` in `script.md` is followed by 1.5 seconds with no voice and no music (`voice.holdGapMs`; the first four count).
  - To turn the desk sounds off: `sound.sfx: false`.
  - **Mix:** the music sits about 25 LU under the voice and rises a little in the pauses. The master is −14 LUFS with true peak under −1.5 dBTP.
- **Voice:** set `voice.provider` in `config.yaml` to one of:
  - `elevenlabs` (**the default**): ElevenLabs **Eleven v4** (`eleven_v4`) with a narrator **designed for this channel** from a written description, so no other channel has the same voice.
    - **Create the narrator:** set `ELEVENLABS_API_KEY`, then:
      - `npm run pipe -- voice-design "description"` makes previews in `data/voice-design/`;
      - `voice-design --save <n> --name "..."` saves one to your account and writes its id into `config.yaml`.
    - **How it's voiced:** each paragraph is sent with the text before and after it, so the delivery carries across. Word timings come back with the audio.
    - **Cost:** 1 credit per character, about 12,000 credits for a 15-minute script. Starter ($6 a month) covers about two videos; Creator ($22 a month) about eight. Paid plans include the commercial licence.
    - **`stability`:** `null` uses ElevenLabs' default. Lower is more expressive, higher is more even.
    - **`directions: true`:** adds audio tags (`[dry]`, `[curious]`), checked not to change a word. Off by default until tested, because tags can occasionally be spoken or misread.
    - **Not yet called live;** it needs your key.
  - `sapi`: Windows' built-in voice. Free and robotic, for checking timing and the cut; QA blocks publishing with it.
  - `fish`: Fish Audio **Drama 3**. Set `FISH_API_KEY` and `voice.fish.voiceId`. $50 per million characters. Not yet called live.
  - `recorded`: **your own voice.** Read `outputs/teleprompter.html` in one take, then run `npm run pipe -- voice-file <id> <audio file>`. The recording is normalized and aligned word by word to the script. If it matches less than 90% of the script, the stage stops and lists what's missing or changed.
- **Word timing:** each paragraph is voiced separately and cached, so editing one paragraph re-voices only that one. `retake <id> p7 p12` gives named paragraphs a fresh reading and keeps every other one. Voices that return no timestamps (Fish Audio, your recording) are timed with **whisper.cpp**, which runs locally and installs on first use (about 150 MB), plus a sequence alignment against the script. The narration is normalized to −14 LUFS.
- **Transcribe-back check:** synthetic narration is transcribed and compared with the script. QA blocks the video if less than 85% was heard or a stretch of six or more words is missing (`voice/check.json`). A missing "not" or a number heard differently gets a retake, then a QA warning that quotes the words to listen for.
- **With, without or only Shorts:** the panel asks when you start a video; in a terminal it is `new "<topic>"`, with `--no-shorts`, or with `--shorts-only [--count 1|2|3]`.
  - While a film is being made its page has a switch, **Turn Shorts off** and **Make Shorts too**. Switched off half way through a Short, the step stops at the next safe point and keeps what is written.
  - A finished film's page offers **Make the Shorts**. The film itself is left alone, even if prompts or code have changed since.
  - Shorts only, on a new topic, are written straight from the research: no outline, script, film, website or newsletter. They skip checkpoint B; a check of the finished files (length, loudness, black or frozen pictures) stands in for the film's QA, and they stop for you at checkpoint C if it fails, or if you set B or C to `manual`. They take the first weekly Short slots that are free.
  - Every Short, with a film or without, has its draft checked against the sources before it is voiced: facts by the fact checker, wording by the policy check. What was found is in `shorts/facts.json`.
- **Shorts** (stage `shorts`, after packaging) are a different mini-story for each weekly slot, two by default, each in two cuts from one composition:
  - **YouTube, 30–60 seconds**, because a Content ID claim on a Short over 60 seconds blocks it worldwide. The music is composed by the pipeline itself, so there is nothing to claim.
  - **TikTok and Facebook, 61–90 seconds**, since TikTok pays only from 61 seconds.

  How they're made:
  - The model writes a first line that is already the story, a body, extra segments for the long cut, and a last line that runs back into the first: a Short starts again by itself.
  - The second is written knowing the first. Code sends it back if it opens on the same fact, or if more than half its claims are in the first.
  - Code checks every number against the claims, voices it, measures the real lengths, and asks for a revision until both cuts fit.
  - It gets pictures of its own, made for an upright phone (`src/stages/short-look.ts`), not the long film's wide ones. A second prompt plans them: a new picture about every two to three seconds, on the word that names it. Code checks the timing, the claims and the marked words of a source (`src/checks/short-look.ts`).
    - **3D scenes** filmed upright, up to `blender.shortScenes` (6) per Short, 1.5 to 5 seconds each, with the film's own people and rooms and closer cameras. They pass the same test pictures and review as the film's. Lifelike people that fill the picture take 5 to 22 seconds a frame on an RTX 4050 laptop, so a Short with five scenes took about three hours.
    - Photographs and clips: upright stock first, then archive pictures large enough for a strip of them to stay sharp, or one of the film's own.
    - A fall from space onto a place (on the film's paper map where there is no aerial picture), the source page under a lamp, amounts as columns, and single figures as large as the phone allows.
  - One frame of every shot is looked at in order, together with what is heard over it. A wrong picture is replaced, moved or taken out before the scenes are filmed.
  - The opening picture comes back over the last words and is played to its first frame, so the end runs into the beginning (`render/Short.tsx`). There is no title card and no end card.
  - Pictures and 3D models that ask for credit are named in the Short's own description (`shorts/ledger.json`), and a Short with lifelike 3D people is marked as altered content.
  - The study behind it: [shorts-study.md](../research_notes/shorts-study.md).

  Files are in `shorts/`, the second Short's in `shorts/2/`. The upload step sends the YouTube cuts after the long video; then set each one's Related video in Studio. A Short already on YouTube is never made again.
- **License gate:** rendering stops if any shot's asset or the narration lacks a ledger record.
- **QA checks:**
  - length;
  - the 8-minute mid-roll threshold;
  - loudness and true peak;
  - black and frozen picture (measured on sampled frames, because Remotion's bundled ffmpeg leaves out those filters);
  - the mix rules;
  - licenses that travel to TV and licensing deals;
  - the voice;
  - whether the first 30 seconds' shot sequence repeats a recent video.

## Quality and discovery settings

The pipeline is tuned for the best video, not the fastest.

**Picture**
- **Rendering:** 4K (3840×2160), rendered from the 1080p design with `render.scale: 2`. YouTube encodes 4K uploads at a much higher bitrate, so the video looks sharper even to people watching in 1080p.
- **Encoding:**
  - frames are captured as JPEG at quality 100. PNG (`render.frameFormat: png`) is lossless and half as fast, and the finished video measures the same;
  - colour is tagged BT.709, the HD standard YouTube expects;
  - the RTX 4050's own encoder (`render.encoder: nvenc`) at its best preset and `render.cq: 21`, with 320 kbps audio. On a test shot it stayed closer to the original than x264 `slow` at CRF 16, in a file about 1.5 times the size.
- **Graphics card:** everything is drawn on the RTX 4050, never the Intel one (`src/core/gpu.ts`).
  - Before each render, the pipeline asks its browser which card it got, and stops if it isn't the one `gpu.require` names. Blender is checked the same way. `doctor` shows the card.
  - Each film is drawn in parts by `gpu.browsers` browsers side by side, joined without encoding again; the sound goes on whole at the end (`src/core/render-film.ts`).
  - A part can start anywhere, so a shot must look right in the first frame a browser draws. After adding or changing a shot that measures text or loads something, run `npx tsx scripts/check-first-frames.ts`.
- **3D shots:** Blender renders at full 4K, with a 60-minute limit per shot.
- **Cost:** about 3 to 3.5 minutes of rendering per minute of video and about 50 Mbps (some 6 GB for 15 minutes; `cq: 23` makes smaller files), plus about 18 minutes per 3D shot. For drafts, set `scale: 1`.
- **Picture check (QA):** a vision model looks at one frame of every shot, given the shot's data and the narration heard over it.
  - It blocks wrong numbers on screen, cut-off or overlapping text, broken charts and unrelated photos.
  - It warns about faint text, awkward line breaks and marks that collide with text.
  - The frames are kept in `qa/frames/`. In the first real test it found a circle crossing a date, a chart that didn't match its narration, faint text and stranded words. The last two are now fixed in the design for every video.
- **Typography:** labels and headings break into balanced lines, so no word sits alone. Timeline dates read as "Sep 2024", not "2024-09".

**Sound**
- The narrator gets a channel strip (rumble out, presence up, harsh "s" tamed, levels evened) before the mix.
- `voice.pace` plays the finished reading a little quicker at the same pitch (Eleven v4 has no speed setting of its own). Changing it never pays for a new reading.
- A new paragraph gets a short pause and a new chapter a longer one (`voice.beatGapMs`, `voice.chapterGapMs`). A paragraph that fails the transcribe-back check is re-voiced once by itself (`voice.autoRetakes`).
- ElevenLabs narration is requested at 192 kbps (Creator plan), falling back to 128 kbps on Starter. `pcm_44100` (Pro) is uncompressed.

- **Pace:** the first 30 seconds are cut fast (at least nine shots), then the film settles into longer ones (`visuals.opening`, `visuals.shotSeconds`).

**Choosing topics (scout)**
The goal is views. The method and its limits are in [the study behind it](../research_notes/YouTube%20discovery/topic_scout_study_2026-12.md) (about 13,500 films).

- **What people watch now:** the scout reads real view counts for the channels in `scout.watch`, and finds small channels having a hit with the searches in `scout.discover`. It uses the channel's own YouTube sign-in, or `YOUTUBE_API_KEY`. Without either it still works, and the slate says that nothing was measured.
- **Thirty stories, three titles each** (`scout.candidates`): it takes the wish behind a hit, never its subject, because a subject that was just a hit elsewhere did no better than others on small channels.
- **A blind panel:** all titles are ranked among real ones from the same kind of channel, three times in different company. The slate shows how many real titles each one beats.
- **A counted audience:** the best 16 are looked up on YouTube, and the slate links the most watched films on each.
- **The score:** clicks first, then whether something big falls, the story and the counted audience. A subject YouTube limits ads on, or one that invites a lawsuit, can't score well whatever its audience.
- **What to expect:** it is good at leaving out weak ideas and poor at telling a hit in advance. Tune the weights in `src/stages/scout.ts` from your own analytics after ten or so films.
- **Lookups:** YouTube gives 10,000 free units a day, shared with uploads. A scout may use `scout.maxUnits` of them, and a second scout on the same day reuses the first one's counts.

**Writing and accuracy**
- The thinking roles run at `high` effort: researcher, writer, editor, fact checker, visual planning, picture check, packaging, and the Shorts and newsletter writer. The topic scout does too, and its title panel runs at `medium`.

**Discovery (packaging)**
The rules follow [the research note](../research_notes/YouTube%20discovery/how_videos_get_found_2026.md): YouTube's own help pages, and titles and views from 20 large channels. Nothing can guarantee first place; these raise the odds.

- **Search demand:** before the outline, the pipeline reads YouTube's own search suggestions for the topic, i.e. what people actually type (`package/search-demand.json`). The film answers one of those questions, and the packager targets the same one.
- **Who ranks now (optional):** with a free YouTube Data API key in `YOUTUBE_API_KEY`, the pipeline also reads the first page for the six best phrases (views, age, and how many small channels rank), and prefers phrases a new channel can win.
- **The promise:** each title must point to the exact words in the opening that start to keep it. Titles that can't are ranked lower.
- **Thumbnails:** one large, real subject and at most five words, as a headline across the picture or on small cards. Layouts: photo (with a spotlight, ring, arrow, tag or falling line), split, board, object. In [our study of 816 thumbnails and 13,000 titles](../research_notes/YouTube%20discovery/click_study_2026-12.md) no design feature separated hits from flops, but a blind judge did better than chance, so the pipeline makes many and lets them compete.
- **Packaged first:** the scout gives every topic a title tested against real ones and a thumbnail idea, which go along with `--from-slate`; the outline settles both before the story is planned, and the visual plan fetches the photographs for them.
- **Title tests:** three titles that differ in idea, each paired with its own thumbnail. YouTube picks the winner by watch time, once the video is public.
- **After publishing:** `analytics` lists the searches that brought viewers, and which of their words the description never uses.
- **Titles:** 70 characters at most, ideally 30 to 60. At least half the candidates use the search phrase's words early. Titles that name the subject rank higher among those that pass the checks.
- **Trouble and figures:** a title says plainly when something is in trouble, if the film shows it, and may use a figure when the figure is the surprise. "X vs. Y" is only for films that give both sides real time.
- **Description:** it opens with a plain summary line containing the search phrase (search results show the first ~150 characters), then the narrator's hook, the chapters and the sources. Three specific hashtags go at the end.
- **Tags:** the search phrase, its variants and the names involved, kept under YouTube's 500-character limit.
- **Translations:** the title and description are uploaded translated (`publish.localizations`, default `es, pt, fr, de, hi`). Names, numbers, sources and disclosures stay as written.
- **Pinned comment:** a suggested question to pin, in the Studio checklist.
- **Guide pages:** each one has a canonical address, a search description, link-preview tags and structured data. Once the video is published, the data includes the video with its chapters as clips, which Google can show as "key moments". `site/sitemap.xml` and `robots.txt` list every guide page. Set `links.site` to your site's address.
- **Shorts:** titles name the subject early, and topic hashtags stay in the description.

## Several films at once

Start as many as you like, from the panel or in terminals, each on Claude or OpenAI. The AI is the only difference between them: prompts, effort, checks, voice, 3D and rendering are the same. Each film is a process of its own, with its own folder.

- **At the same time:** research, writing, fact checks, planning, pictures, narration, thumbnails and packaging.
- **In turns** (`src/core/turns.ts`): Blender, Earth Studio and full renders, because the graphics card's 6 GB holds only one of them. Also planning the story, so two films don't get the same structure, and uploading, so they don't get the same slot. A film says when it's waiting, and waiting never counts towards a time limit. If a run is stopped or crashes, its turn is free at once.
- **Kept apart:** pictures (a film skips what another one is picking), borrowed 3D models, and the requests per minute that archives allow, which the films share.
- **Time:** the 3D scenes and renders are about half of a film's time, so two films together take less than one after the other, but far more than one alone.
- **Limits:** two films on the same AI use up its plan's limit twice as fast. One on each uses both plans.
- **One run per film:** a second `run` of a film that is being worked on is refused.

## Changing models and prompts

- **Models:** every role's model and effort live in `config.yaml`. Stages call `src/ports/llm.ts`, never a vendor SDK. Three providers:
  - `claude-code` (the default): Claude Code's headless mode on your Claude subscription (`src/adapters/claude-code.ts`).
  - `codex`: OpenAI's **GPT-6.3 Astra** through the Codex CLI's headless mode (`codex exec`) on your ChatGPT plan (`src/adapters/codex.ts`).
    - **Setup:** run `npm install -g @openai/codex`, then `codex login` once.
    - **Use it:** for one film, pick OpenAI when you start it, or `new "<topic>" --ai codex`. For every new film, change the default in the panel, or `default: { provider: codex, model: gpt-6.3-astra }`.
    - **Effort:** the same setting per job as Claude. If your plan refuses one, the run stops and says so instead of going on with less. `llm.codex.maxEffort` can hold it lower, which saves usage and weakens the film.
    - **How calls run:** read-only sandbox, no saved sessions, without your own Codex settings, plugins or tools, live web search only on calls that ask for it, structured answers through `--output-schema`, and images through `-i`. Costs are logged at API rates as estimates.
    - **When OpenAI is busy** a call is tried again up to four times. At the five-hour limit the run waits and goes on by itself, as with Claude.
  - `anthropic`: the Claude API with API credits (`src/adapters/anthropic.ts`).

  **One AI makes a whole film**, fact check included. It's chosen when the film is started and written to its `state.json`, so a film keeps it when it's resumed or the default changes (`src/core/ai.ts`). The control panel's **Setup → AI model** sets the default for new films and for finding topics. The switch edits only those lines of `config.yaml`. **Setup** also saves your keys to `.env` (never shown again), and changes the music, the sound effects and each video's spending limit.
- **Prompts:** `prompts/*.md` are plain-text templates. Editing one makes the stages that use it re-run on the next `run`.
- **Channel bible:** `bible/documentary.yaml` holds the voice rules, banned phrases, structures, title shapes and policy rules. Fill in the TODO fields in Phase 0.

## Testing changes on the golden set

Before switching a model, an effort level or a prompt, test it on the golden set: approved past videos, ideally about ten.

```
npm run pipe -- golden add <id>                                    # after a video's script is approved
npm run pipe -- eval --label sonnet-writer --candidate cand.yaml   # cand.yaml: config overrides, e.g.
                                                                   #   llm: { roles: { writer: { model: claude-sonnet-5-5 } } }
npm run pipe -- eval --label new-script-prompt --prompts my-prompts/   # a folder of replacement prompt files
```

How it works:
- **Sandboxes:** each golden video's research and outline are copied into two sandboxes, so the real videos are never touched. One runs script → editor → fact check with the current setup, the other with the candidate.
- **Comparison:** unsupported or contradicted claims, uncited facts, blocking issues, machine-writing flags, schema repairs, word count, cost and time.
- **Blind judge:** sees "Script A" and "Script B" in random order and scores accuracy, clarity, voice, hook and pacing.
- **Rule:** the verdict says adopt only if the candidate has no more unsupported claims, blocking issues, schema repairs or failures, and the judge doesn't prefer the current setup.
- **Report:** in `evals/<date>-<label>/report.md`.
- **Cost:** each eval runs real model calls, two full scripts per golden video.

## Tests

```
npm test            # 533 tests: checks, timing, direction, sound, formatting, licenses, alignment, ducking, Shorts, the browser and an end-to-end run
npm run typecheck
```

## Where this differs from the plan

- **The model runs on your Claude subscription by default**, through Claude Code's headless mode (`src/adapters/claude-code.ts`). The plan assumed the Claude API. The API adapter (`src/adapters/anthropic.ts`) is still there: switch `provider` to `anthropic` once you have API access. Batch discounts and the server-side refusal fallback only apply on the API.

- **One npm package instead of a pnpm workspace.** The folders follow the plan's layout under `src/` (core, ports, adapters, stages, checks); it can be split into packages later.
- **Plain files instead of SQLite.** Job state is `state.json` in each video's folder and costs are in `costs.jsonl`. Every artifact can be opened and read; SQLite can come with the dashboard in Phase 3.
- **The scout can't promise views.** Its title panel was tested on other channels' films, not on this one's.
- **Not built yet from Phase 2:**
  - AI image and video adapters;
  - map shots;
  - the spoken sponsor read (the description line and the paid-promotion label are done);
  - clean versions (no sponsor, textless) and a Facebook master;
  - checking sampled frames by image analysis against the narration.
- **PDFs** are read with pdf.js, with page markers, and the original file is kept beside the text copy. Scanned PDFs without a text layer are skipped (they'd need OCR).
- **Shorts in your own recorded voice** aren't supported yet; the shorts stage skips them when `voice.provider` is `recorded`.
- **Claude's built-in citations aren't used yet.** Claims come back as structured output with a quote, and our code checks the quote. This is the plan's provider-neutral fallback path.

## Next (Phase 5: extend)

The plan's Phase 5 adds:
- the podcast edition;
- TV and course compilations, including stitching a tool's numbered tutorials into one course;
- launch comparisons;
- the fast lane;
- a TikTok route;
- learned topic selection;
- refreshes;
- dubbing;
- turning wheels and propellers on downloaded models.

Still open from earlier phases:
- more demand signals for the scout (Wikipedia pageviews, EDGAR events);
- a tool scout for the tutorial channel (pick tools by hand with `--tool` for now);
- the sponsor module and `brandPartner`;
- scheduling (weekly scout, daily analytics, weekly drift), an approvals web app and phone notifications;
- the Facebook and LinkedIn uploads (for now, upload by hand with `owned/facebook.txt` and `owned/linkedin.txt`);
- map, stock and AI clip shots;
- checking sampled frames by image analysis;
- the monthly data export for the appeal kit, and income entry for the money view.
