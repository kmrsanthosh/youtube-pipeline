# Getting started: your first video

A step-by-step guide from an empty channel to your first finished documentary. Expect about **2–3 hours of your time** spread over a day or two. Most of the waiting is the pipeline working unattended.

## The easy way: the control panel

Double-click **`Start control panel.cmd`** in the `pipeline` folder, or run `npm run ui`. A page opens in your browser at `http://127.0.0.1:4321/` with everything in this guide as buttons:

- **Overview:** what is running and how far along it is, when it needs you next, what is waiting for you, and what goes public when.
- **Videos:** every video with its next step. Open one to act on it (review and edit the script, approve, watch, publish), read its files and log, or change something: redo a step with a note, or re-voice paragraphs.
- **Topics:** find topics, the weekly memo, analytics and the dashboard.
- **Activity:** everything you started, with its log. It stays after you restart the panel.
- **Setup:** keys, the AI model, your narrator, sound and spending, YouTube sign-in, tool sign-in for tutorials, the settings files and the health check.

On every screen, a bar is work the pipeline does by itself and a coin is a point where it stops for you. Times are estimates: they start from two earlier films and get closer as the panel times yours. Turn on **Alert me** for a desktop notification when a video needs you, finishes or fails.

Keep the black window open while you use the panel; closing it stops the panel and anything running. The panel only listens on your own computer.

The steps below give the matching command for each button, in case you prefer the terminal or something needs debugging.

## The terminal way

Run every command in a terminal opened in the `pipeline` folder:

```
cd C:\Users\kmrsa\Desktop\Code\idea-discussion-faceless-channel\pipeline
```

> **This is the first real run.** Until now everything ran on the scripted demo. Expect a few things to break or need tuning: a prompt, a source site the fetcher can't read, a layout that doesn't fit real data. That's normal. Note what happened (`npm run pipe -- status <id>` shows where it stopped) and bring it back to Claude Code to fix.

---

## Step 0. Check the setup (5 minutes)

```
npm run pipe -- doctor
```

You should see `config.yaml OK`, `prompts OK`, and a line starting `Claude Code: 2.x`. If Claude Code isn't found, install it and sign in first. The pipeline runs on your Claude subscription through it.

**Optional: OpenAI's GPT-6.3 Astra.** If you have a ChatGPT plan, the pipeline can use it through the Codex CLI:
1. Run `npm install -g @openai/codex`.
2. Run `codex login` to sign in with your ChatGPT account.
3. Pick **OpenAI** when you start a video. To make it the default for new ones, use **Setup → AI model**.

Whichever you pick makes that whole video, including the fact check. You can start several videos at once, some on Claude and some on OpenAI: they take turns on the graphics card.

Already installed on this PC: Node, the packages, Playwright's browser, Remotion's renderer and Blender. The first real run also downloads whisper.cpp and its model (about 150 MB, once) the first time it needs word alignment.

**Optional:** to get financial charts straight from SEC filings, open `config.yaml` and set `research.secUserAgent` to your name and email, for example `"Jane Doe jane@example.com"`. SEC requires automated tools to identify themselves. Leave it empty to skip EDGAR.

---

## Step 1. Set up your narrator and make two decisions (30–45 minutes)

### 1a. Your narrator: an ElevenLabs voice designed for your channel

The channel's narrator is an **AI voice you design from a description**, using ElevenLabs' Eleven v4. A designed voice is yours alone. That matters: a stock library voice that other channels also use is one of the clearest "mass-produced" signals, and audiences attach to one recognisable narrator.

**1. Create an ElevenLabs account** at elevenlabs.io and choose a paid plan. The Free plan doesn't include a commercial license. Prices checked on 2026-12-20:

| Plan | Price | Credits a month | Enough for |
|---|---|---|---|
| Starter | $6 a month | 30,000 | About 2 documentaries a month (a 15-minute script is about 12,000 characters, at 1 credit each) |
| **Creator** (recommended) | $22 a month | 121,000 | About 8 documentaries a month, with Shorts: the plan's one-a-week pace with room to spare |

Start on Starter while you test. Move to Creator when you publish weekly.

**2. Create an API key:** in ElevenLabs, open Developers → API keys. Paste it into the control panel under **Setup → Keys**. It is saved in `.env`, a private file that git ignores. The pipeline can't use the free plan.

Check it took: `npm run pipe -- doctor` should show `API key found`.

**3. Design the voice.** Describe the narrator you want: age, accent, tone, pace and character. For example:

```
npm run pipe -- voice-design "Warm, dry, unhurried American male documentary narrator in his late thirties. Curious and lightly amused, like a friend explaining something he just read. Clear diction, low-mid pitch, no announcer voice."
```

It creates a few preview voices reading a sample paragraph and saves them as MP3s. **Listen to each one** with headphones and ask:
- Would I listen to this voice for 15 minutes?
- Does it sound like a person, not an advert?
- Does the dry humour land?

If none is right, change the description and run it again. Each run uses a little of your credit. To hear them read a paragraph from your own script, add `--text "…"` with 100–1,000 characters.

**4. Keep the one you like:**

```
npm run pipe -- voice-design --save 2 --name "My channel narrator"
```

This saves the voice in your ElevenLabs account and writes its id into `config.yaml`. From now on, every video uses it. **Use the same voice for every video.** The audience gets to know one narrator.

<details>
<summary>Optional: delivery tags, after your first video</summary>

Eleven v4 understands delivery tags such as `[dry]`, `[curious]` and `[sighs]`. With `directions: true` under `voice.elevenlabs` in `config.yaml`, a model adds a few tags to each script, and code checks that no word changed. It's off by default: ElevenLabs' docs warn that tags can occasionally be read aloud or misheard as sound effects. Try it on one video, listen, and keep it only if it sounds better. The pipeline's transcribe-back check flags lines the voice garbles.
</details>

<details>
<summary>Other voice options</summary>

- **Record it yourself:** set `provider: recorded` in `config.yaml`, read `outputs\teleprompter.html`, then run `npm run pipe -- voice-file <id> <your file>`.
- **A hired voice actor:** a narrator you hire, with a written license that allows AI cloning and commercial YouTube use. Clone them in ElevenLabs and put that voice id in `config.yaml`.
- **Fish Audio Drama 3:** `provider: fish`, with `FISH_API_KEY` set and `voice.fish.voiceId`.
</details>

### 1b. Your disclosure lines

Open `bible/documentary.yaml` and scroll to `disclosure:` at the bottom. Those lines go into every description and post, so they must be true. They're already set for a designed AI voice ("The narration is an AI voice"). Change them only if you change how the narration is made.

While you're in that file, put a working name in `name:` at the top. You can change it later.

**Sponsor reads,** much later: the plan keeps sponsor reads in a human voice, because sponsors push back on AI-voiced endorsements. When deals arrive, record them yourself or hire a voice actor for those 60 seconds.

### 1c. Your topic

Pick one story you find genuinely interesting. The formats that do best in this genre:

- **How X really makes money:** a company whose real business isn't the obvious one.
- **Why X declined:** a famous consumer brand that faded.
- **What's really going on with X:** a current business story explained.

Write it as a question, for example *"Why did Blockbuster lose to Netflix?"* Prefer **US or UK companies** (they pay the best ad rates and have the best public filings) and stories with **primary sources**: annual reports, court records, official statistics. Avoid anything with active lawsuits against private individuals.

Not sure? Let the scout suggest ten:

```
npm run pipe -- scout
```

Then open `scout\<today's date>\slate.md` and pick one.

---

## Step 2. Start the video (5 minutes, then 20–40 minutes unattended)

```
npm run pipe -- new "Why did Blockbuster lose to Netflix?"
```

Or, from the scout's slate:

```
npm run pipe -- new --from-slate 2026-12-21 --pick 3
```

You choose what is made. In the control panel it's **What to make** in the "New video" window:

| What you get | In a terminal |
|---|---|
| The film and its two Shorts | `npm run pipe -- new "..."` |
| The film alone | `npm run pipe -- new "..." --no-shorts` |
| Shorts alone, no film | `npm run pipe -- new "..." --shorts-only --count 1` (1, 2 or 3) |

You can change your mind about a film's Shorts while it's being made: press **Turn Shorts off** or **Make Shorts too** on its page.

The pipeline now researches (web search, saving every source), writes the outline, drafts the script, runs the editor pass for voice and humor, then fact-checks. It prints progress as it goes. A script that passes every check approves itself and the film is made; one that doesn't pass **stops at checkpoint B**.

It prints the video's id, something like `2026-12-21-why-did-blockbuster-lose-to-netflix`. You'll use that id in every later command; `npm run pipe -- status` lists them all.

**If it stops early:**

| Message | What to do |
|---|---|
| `research standard not met` | It found fewer than 8 usable sources or 3 primary ones. Add sources you know: `npm run pipe -- rerun <id> --from research --note "use https://..."`. Or pick a better-documented topic. |
| `Budget reached` | The film has used its spending limit. Nothing is lost: raise the limit in the control panel (**Setup**) and run it again, and it carries on from the same step. |
| `Claude's usage limit has run out` | Nothing is lost. After the **5-hour limit** an open control panel continues by itself two minutes after the reset; without the panel, run `npm run pipe -- run <id>` once it has reset. A weekly or spending limit always waits for you. Only the call that was cut off is repeated. |
| `failed at <stage>` | Run `npm run pipe -- status <id>` and bring the message to Claude Code. |

---

## Step 3. Checkpoint B: review the script (30–45 minutes)

**The pipeline doesn't wait for this step** unless a script fails a check. To read every script before it becomes a film, tick "Wait for me to read and approve each script first" in Setup, YouTube. With that and the final check both off, no person sees a film before it is uploaded and scheduled, so watch it in Studio before its publish time.

Open the review page in your browser:

```
videos\<id>\review.html
```

It shows every paragraph beside the exact words of its sources, plus every flag. Code has already confirmed that every quote exists in its saved source and every number traces to the research. **Your job is judgment, not proofreading.** Concentrate on:

1. **The thesis and the hook** at the top. Would *you* click and stay?
2. **The ending.** Does it answer the question? Rewrite it in your own words.
3. **The 5–10 claims the story rests on.** Open them (click "claims") and read the source quotes.
4. **Red flags** (blocking issues). There should be none: the pipeline rewrites or takes out what doesn't pass before you see it. If your own edit raises one, change the line, or approve it deliberately with a reason.
5. **"What we cut"** at the bottom. Did it drop something important?
6. **The voice.** Read a few paragraphs aloud. Does it sound like a person? Are the jokes funny, true and kind?

**To edit,** open `videos\<id>\script.md` in any text editor (Notepad is fine). Each paragraph starts with a marker line:

```
<!-- p3 | beat 2 | claims: c4, c9 -->
```

Keep the markers and change the text. To leave a silence after a line that has to land, add `| hold` to its marker (`<!-- p3 | beat 2 | claims: c4, c9 | hold -->`). Two or three in a film is plenty. If a paragraph now rests on different facts, change its `claims:` list to the matching ids from the review page.

**Then approve.** This takes two runs:

```
npm run pipe -- approve <id>
```

- **First time:** if you edited anything, your edits are saved (as evidence of your authorship) and fact-checked again. Re-read the review page if it flags anything new.
- **Second time,** with no new edits: the script is approved, and the pipeline carries on by itself through visuals, voice, render and QA (Step 4).

**Bigger changes:** if you'd rather the model rewrite with a direction, use a note:

```
npm run pipe -- rerun <id> --from script --note "Lead with the 2004 late-fee decision; cut the CEO biography"
```

---

## Step 4. Voice and render (4–6 hours, unattended)

There's nothing to do here except wait. After approval, the pipeline:

1. **Plans the visuals** and gathers photos and film clips (public domain or Creative Commons, with their licences recorded). The model looks at the candidates and picks one, or none.
2. **Voices the script** with your designed narrator, one paragraph at a time. Each paragraph is sent with its neighbours so the delivery flows. A 15-minute script uses about 12,000 credits.
3. **Transcribes the narration back** and compares it with the script, to catch skipped or garbled lines. A paragraph with a doubtful word is re-voiced once by itself, and one with a missing line up to three times.
4. **Checks the storyboard:** it looks at a still of every shot and puts right what is wrong before the long render: another heading, another picture or another shot. Each repair is looked at again. The stills are in `storyboard\frames\`, so you can look too.
5. **Mixes the sound:** an original score composed for this video, a few quiet desk sounds timed to the picture, and your narrator on top.
6. **Builds the 3D scenes** in Blender (before the storyboard) and **renders** the video in 4K. The pipeline is set for quality first, so this is the long part:
   - each 3D chart takes about 18 minutes, and each scene built in Blender 6 to 40 minutes (indoor scenes are the slow ones);
   - the render takes about 3 to 3½ minutes per minute of video on the RTX 4050, so under an hour for a 15-minute documentary. The file is about 6 GB, so allow for the upload.

   For a quick draft, set `render.scale: 1` in `config.yaml`: faster still, at lower quality.
7. **Runs QA,** including a **picture check**: a vision model looks at one frame of every shot, with the narration heard over it, and lists what a picture editor would fix: wrong numbers on screen, cut-off or overlapping text, a chart that doesn't match what's being said. A shot with a blocking problem is put right and only that part of the film is rendered again. Then checkpoint C: a film that passes every check carries on to the upload by itself, and one that doesn't waits for you.

**If the voice stage fails:** this is the first live call to ElevenLabs from the pipeline. Check `npm run pipe -- doctor` first: you need `API key found` and a voice id. Then run `npm run pipe -- status <id>` and bring the error to Claude Code.

**If one paragraph sounds wrong,** for example an odd emphasis or a mispronounced name:

- **Retry the delivery:** run `npm run pipe -- retake <id> p7`, using the paragraph number from the review page or `script.md`. You can list several: `retake <id> p7 p12`. Only those paragraphs are voiced again, and the video is re-rendered.
- **Change the words:** for a name it keeps mispronouncing, edit `script.md` to spell it phonetically and approve again.

---

## Step 5. Checkpoint C: watch the video (20 minutes)

**The pipeline doesn't wait for this step.** A film that passes every quality check is uploaded as private and scheduled (Step 8), so watch it before its publish time and move or stop it in Studio if something is wrong. The checks can't hear a flat joke or judge a weak story. For your first films, keep the upload back until you've watched: tick "Wait for me to watch and approve each finished film first" in Setup, YouTube.

```
videos\<id>\final.mp4
videos\<id>\qa.md
```

Watch it once at normal speed, **listening**, since it's the first video with your narrator:

- Does the voice stay the same person from start to finish?
- Are numbers and names said correctly? "$3.3 billion" should be "three point three billion dollars".
- Do the dry lines land?

Then watch again at 1.25× speed and note the timestamps of anything wrong:

- **Picture and words:** does each shot match what's being said?
- **Numbers:** are they right and readable? Imagine watching on a TV across the room.
- **Visuals:** do the charts make their point? Do the handwritten margin notes land?
- **Cuts:** does each new picture arrive with the word it belongs to? `qa.md` lists places where the eye has to jump, and stretches cut at one pace.
- **Effects alone:** play `sound/effects-only.mp3` by itself. Anything that sounds pointless there is probably pointless in the film.
- **Sound:** is it even, and is the music not too loud? The levels were set by measurement, not by ear, so trust yours. In `config.yaml`, under `sound`: a lower `musicUnderLu` (say -23) makes the music quieter under the voice, `sfxGainDb: -4` softens the desk sounds, and `music: none` or `sfx: false` turns either off.

**When a film does wait here,** approving it also uploads it, as private with a publish date (Step 8). Untick the box on the final check if you don't want that yet.

Read `qa.md`. Items marked ✗ block approval. Lines starting "picture at 3:40" come from the picture check; the frame it looked at is in `qa\frames\`, so you can see exactly what it means.

**To fix something**, re-run from the stage that made it, with a note:

```
npm run pipe -- rerun <id> --from visualplan --note "At 3:40 show the 10-K page instead of the number card"
```

Use `--from visualplan` for visuals, `--from voice` for the narration, `--from sound` for music and effects, `--from render` for layout problems.

**When it waits and it's right:**

```
npm run pipe -- approve <id>
```

The pipeline then packages the video, builds the newsletter draft and the written guide, and renders the Shorts:

| Where | What |
|---|---|
| `package\` | Titles, three thumbnails, description, captions, `studio-checklist.md` |
| `owned\` | `newsletter.md` (edit and send it yourself), `facebook.txt`, `linkedin.txt` |
| `site\<id>\index.html` | The written guide page |
| `shorts\`, `shorts\2\` | Two different Shorts, each as a YouTube cut and a TikTok/Facebook cut, plus `posting.md` |

> The Shorts are voiced by the same narrator, so they cost a few thousand more credits.
> 
> Each Short gets its own full-screen pictures, made for an upright phone, with up to six 3D scenes. That makes this the longest step of all: about three hours for each Short on an RTX 4050 laptop, measured on one with five scenes, most of it filming them. `blender.shortScenes` in `config.yaml` sets how many it may have (0 for none).

**Shorts for a film that's already finished:** open it in the control panel and press **Make the Shorts**, or run `npm run pipe -- shorts <id>`. The film stays as it is.

**Congratulations: that's your first video.**

---

## Step 6. Before publishing anything

**Make 2–3 videos before you publish the first.** The plan's advice: a buffer of finished videos keeps the channel steady, and going quiet is what hurts channels. The second and third videos will also go faster.

After each approved video, add it to the golden set. Later model or prompt changes get tested against these:

```
npm run pipe -- golden add <id>
```

---

## Step 7. Set up YouTube (once, about 20 minutes)

Do this when your first videos are ready.

1. Create the channel and **phone-verify** it; custom thumbnails need that. Link it to a **Brand Account**, so ownership can change later.
2. In **Google Cloud Console**:
   - Create a project.
   - Enable **YouTube Data API v3** and **YouTube Analytics API**.
   - Create an **OAuth client** of type **Desktop app**.
   - Download its JSON and save it as `pipeline\data\secrets\youtube-client.json`.
3. On the **OAuth consent screen**, set the app to **In production**. You'll see an "unverified app" warning for your own account; accept it. In "Testing" status, the sign-in expires every 7 days.
4. Sign in:

   ```
   npm run pipe -- youtube-auth
   ```

---

## Step 8. Publish

You don't have to do anything: **a finished film that passes every quality check uploads by itself**, and then its two Shorts. All go up **private** and turn public by themselves:

- the film in your next free weekly slot, Sunday at 10 a.m. in New York (8:30 p.m. in India, 7:30 p.m. during US summer time);
- its Shorts on the Tuesday and Friday after, at 4 p.m. in New York (2:30 a.m. the next day in India, 1:30 a.m. during US summer time).

Nothing waits for your approval here. You have until the publish time, at least six hours and usually days, to watch the film in Studio and change or stop it. A film that fails a check waits for you instead. Films finished early queue up one Sunday after another.

- **To keep a film back,** such as a test, untick "Upload and schedule it when it's finished" when you start it, or press "Keep this one back" on its page (`hold <id>` in a terminal). Upload it later from its page.
- **To watch every film before it uploads,** tick "Wait for me to watch and approve each finished film first" in Setup, YouTube.
- **To change the days or times, or turn this off,** open Setup, YouTube. Dates already set don't move.
- **To move one video,** open it and use "Change the time".
- **What YouTube says counts.** The pipeline asks it when it starts, and the control panel every half hour as well: dates you changed in Studio, videos you published early or deleted, films you uploaded by hand. A video you delete there is never uploaded again by itself. "Check with YouTube" asks at once.
- The thumbnail, captions and playlist are set automatically.

By hand, in a terminal, starting with a dry run that sends nothing:

```
npm run pipe -- publish <id> --at next --dry-run
npm run pipe -- publish <id> --at next --thumbnail 2
npm run pipe -- publish <id> --short --at next
npm run pipe -- publish <id> --short 2 --at next
```

The upload also sends the title and description translated into Spanish, Portuguese, French, German and Hindi, so viewers searching in those languages find the video. YouTube's auto-dubbing provides the audio. To change the languages, edit `publish.localizations` in `config.yaml`.

Then open `package\studio-checklist.md` and do the 5–7 minutes of settings YouTube has no API for, including **pinning the suggested comment** once the video is public:

- the title and thumbnail A/B test (the three best titles are listed);
- the end screen;
- the ad-suitability questionnaire;
- the auto-dubbing check.

In Studio, set each Short's **Related video** to the long video.

Send the newsletter from `owned\newsletter.md` and post the Facebook cut with `owned\facebook.txt`.

---

## Step 9. After publishing

A few days after the video goes up:

```
npm run pipe -- analytics <id>
```

This shows where viewers left, traced to the exact sentence playing at that moment. Read `videos\<id>\analytics\latest.md`.

| When | Command | What it does |
|---|---|---|
| Weekly | `npm run pipe -- memo` | What held viewers, and three changes to try next |
| Any time | `npm run pipe -- dashboard` | Every video's status, cost, views and revenue (`data\dashboard.html`) |
| If a monetization review ever starts | `npm run pipe -- appeal-kit <id>` | Zips the evidence of your authorship. Appeal within 21 days. |

---

## Your first tutorial (when you're ready)

For a tool you already use and have an account for:

```
npm run pipe -- browser-login "Notion" https://www.notion.so/login
npm run pipe -- new --tutorial --tool "Notion" --task "build a habit tracker" --docs notion.so,notion.com
```

1. **`browser-login`** opens a browser. Sign in by hand, then close it; the session is kept, so the agent never sees your password.
2. **`new --tutorial`** stops at **checkpoint S**. Read `tutorials\videos\<id>\spec.md` before approving: the next step drives a browser in your account.
3. **Approve** at each checkpoint with `npm run pipe -- approve <id> --tutorial`.

Watch the free demo first to see what to expect:

```
npm run pipe -- new --tutorial --tool Notely --task "create a tagged note and export it" --demo
```

---

## Quick reference

| I want to… | Command |
|---|---|
| See all videos and where each stopped | `npm run pipe -- status` |
| See one video's stages | `npm run pipe -- status <id>` |
| Continue after a stop or a usage limit | `npm run pipe -- run <id>` |
| Approve whatever is waiting (B, C, or S for tutorials) | `npm run pipe -- approve <id>` |
| Redo from a stage with directions | `npm run pipe -- rerun <id> --from <stage> --note "..."` |
| Make Shorts for a finished film | `npm run pipe -- shorts <id>` |
| Make its Shorts again, with directions | `npm run pipe -- shorts <id> --again --note "..."` |
| Switch a film's Shorts off or on | `npm run pipe -- shorts <id> off` (or `on`) |
| Shorts on a topic of their own | `npm run pipe -- new "..." --shorts-only` |
| Re-voice a few paragraphs | `npm run pipe -- retake <id> p7 p12` |
| Try new narrator voices | `npm run pipe -- voice-design "description"` |
| Keep one as the narrator | `npm run pipe -- voice-design --save <n> --name "Name"` |
| Use my own recording instead | `npm run pipe -- voice-file <id> <file>` (with `provider: recorded`) |
| See costs (API-rate estimates on a subscription) | `npm run pipe -- costs <id>` |
| Try everything free on fictional data | add `--demo` to `new`, `run`, `approve`, `status` |

**Stages, in order:**

```
research → outline → script → editor → factcheck → review (B) → export → visualplan → assets
  → voice → scenes3d → storyboard → sound → render → qa → final (C) → package → owned → shorts
```

**Where things are:** every video lives in `videos\<id>\`. The README explains every file and setting.
