# Automated faceless video pipeline: end-to-end plan

*Plan date: December 14, 2026; revised December 19 and December 20, 2026. Builds on [AI faceless channel monetization](../reports/AI%20faceless%20channel%20monetization.md), [Best faceless AI video genres](../reports/Best%20faceless%20AI%20video%20genres.md) and [Faceless channel playbooks across platforms](../reports/Faceless%20channel%20playbooks%20across%20platforms.md). Policy, pay-rate and sponsor figures come from those reports; API and pricing facts were re-checked on December 13–14, 2026.*

**What the December 19 revision changed**, based on the playbooks report:
- Cut the volume target to one documentary and one tutorial a week, with two of each as the ceiling.
- Made a clone of your own voice the default narrator, and put every sponsor read in your real voice. *(Changed on December 20: the default narrator is now an ElevenLabs voice designed for the channel; see section 8.)*
- Added newsletter, written-guide and podcast outputs (new stage 14).
- Lowered Shorts to 1–2 a week, each linked to its long video, with separate cuts for YouTube and for TikTok and Facebook.
- Made Facebook the main mirror and LinkedIn the tutorial mirror, and set out the TikTok posting routes.
- Added an originality ledger, a computed insight in every documentary and an original test in every tutorial.
- Added title-pattern checks, AI disclosure on every platform, an appeal kit, and a first decision about where you live and bank.

**What the December 20 revision changed:**
- Added 3D visuals in two tiers: 3D scenes inside Remotion (`@remotion/three`) from Phase 2, and a small library of Blender templates for signature shots from Phase 5 (stages 6, 7 and 9).
- 3D scenes built from the dossier's data count as evidence visuals. They are your own work, so they carry no third-party license and can go to TV and licensing buyers.
- Once the Blender templates exist, they should replace much of the AI-generated video, the largest variable cost per documentary.
- Mocked up two candidate house styles, Paper desk and Drafting table, and recommended Paper desk for the documentaries (stage 6).

## What the pipeline does

One pipeline produces the three formats chosen in the genre report:

- **Primary: English business and technology story documentaries**, 10–20 minutes long with the length set by the story, aimed at US, UK, Canadian and Australian viewers.
- **Secondary: AI-tool and software tutorials**, recorded from a real screen, on a separate channel, earning affiliate commissions from the first video. Each one carries an original test result.
- **Support: Shorts**, 1–2 a week cut from the long videos, each linked to its source video.
- **Owned outputs:** each documentary's research also becomes a newsletter issue, a written guide on your own site and, once the format is stable, a podcast episode. Each tutorial gets a written guide with a downloadable template.

It runs every production step by itself:

1. Finding topics.
2. Researching.
3. Writing.
4. Fact-checking.
5. Planning visuals.
6. Generating and licensing images and clips.
7. Narrating.
8. Editing.
9. Quality checks.
10. Titles and thumbnails.
11. Uploading.
12. Shorts, dubbing and posting to other platforms.
13. Newsletter issues, written guides and podcast episodes.
14. Analytics.

Claude Opus 5.5 handles every writing, reasoning and image-checking task by default. Every model and vendor sits behind an adapter, so swapping out Claude, or the voice, image, video or stock-footage provider, is a config change checked by an evaluation suite, not a rewrite.

Eight design decisions shape everything below:

1. **Automate the work, keep three short checkpoints.** You approve topics weekly, approve each script and watch each final cut. Once the pipeline is tuned that is about 1.25–1.5 hours of your time per documentary; the genre report estimated 12–20 hours to make one by hand. Each checkpoint can be switched to automatic.
2. **Build originality into the structure.** Each video starts from primary-source research and an original thesis, rotates through a library of story structures, and is illustrated mostly with charts, documents and maps drawn from its own research. A similarity check compares every video with the channel's recent uploads.
3. **Check every fact in code before you see the script.** Every factual sentence carries a word-for-word quote from a saved copy of its source, and code confirms the quote is really there.
4. **Track the license of every asset.** Rendering stops if any image, clip or music track lacks a license record, and the description's credits are generated from the same record.
5. **Write it all in TypeScript.** Remotion (programmatic video rendering) and Playwright (browser automation, for tutorials) are both TypeScript-first, so one language covers every stage. The one exception is Blender, which is scripted in Python; it runs as a separate render step that reads one settings file per shot (stage 9).
6. **Learn from retention sentence by sentence.** The narration's timing is known to the word, so YouTube's audience-retention curve can be traced to the exact sentences where viewers left. That feeds the next scripts.
7. **Get more out of each story, not more stories.**
   - The research packet is the expensive input, so it feeds several outputs: the documentary, its Shorts, a newsletter issue, a written guide and later a podcast episode.
   - Upload volume is held at one documentary and one tutorial a week, with two of each as the ceiling.
   - The channels that publish most in this genre are flat or shrinking. Repeated patterns across a channel's uploads are also what YouTube's 2026 enforcement targets.
8. **One narrator of your own, not a stock voice.** Narration defaults to an AI voice designed for this channel (ElevenLabs Voice Design), which no other channel uses. A human voice reads every sponsor read: yours or a hired narrator's. Audiences in this genre attach to one narrator, and sponsors push back on AI-voiced endorsements.

Automation changes one conclusion of the genre report. There, a 5-hour week made tutorials the better primary format, because a documentary took 12–20 hours. At about 1.25–1.5 hours of your time per documentary, documentaries can stay primary at any of your time budgets.

Nobody has yet shown that an AI-narrated business documentary channel can hold viewers at scale; the playbooks report found none. The first 20 videos are partly an experiment, measured in stage 15.

## Why the pipeline keeps three human checkpoints

YouTube's monetization rules don't ban AI, and they don't name a human requirement. But they target what unattended pipelines tend to produce:

- "AI-generated content made with generic or unoriginal templates giving the impression of mass production"
- "image slideshows, templated storylines"
- "content that exclusively features readings of other materials you did not originally create"

The same policy allows AI that helps deliver "a unique, well-researched, or creative narrative" ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)).

Enforcement acts on whole channels. In 2026, YouTube cut off all ad income for channels earning $7,500 and $30,000 a month, and appeals must be filed within 21 days (see the monetization report). Documentaries about real companies add a second risk: one wrong number or unattributed allegation can become a defamation problem, not just an embarrassment.

The November–December 2026 demonetization wave points the same way. An AI-video vendor, BuildTuber, tallied creators who complained publicly ([BuildTuber](https://buildtuber.com/blog/youtube-demonetization-study-265-channels)). Its sample is small and biased, but the pattern is clear:
- 76% of the matched channels were faceless, and 68% used a repeated title template.
- Narrated history documentaries, the closest group to this plan's main format, were the largest single group (16%).
- Channels described as partly AI won 9 of 17 appeals, against 8 of 26 for fully AI channels.

Visible human authorship is the defence.

So each checkpoint has an `autonomy` setting:
- **`manual` (recommended):** you approve.
- **`auto`:** the checkpoint approves itself when every automated check passes.

In either mode, a failed check holds the video for you.

| Checkpoint | When | What you do | Your time |
|---|---|---|---|
| A. Topic slate | Weekly | Pick 1–2 documentary topics from about ten ranked, pre-researched ones, and check each pick's originality ledger | 10–15 min a week, plus 10–15 min per topic picked |
| B. Script | Each video | Read the script beside its claim table, concentrating on the thesis and the 5–10 claims the story rests on. Check the "what we cut" memo. Edit, and write or approve the thesis and the ending in your own words | 30–45 min |
| C. Final cut | Each video | Watch at 1.25–1.5× speed, then approve or mark timestamps to fix | 15–20 min |
| Studio checklist | Each video | The few settings that have no API, including each Short's link to its long video (stage 12) | About 5–7 min |
| Sponsor read | Each sponsored video | Record the read in your own voice | 10–20 min |
| Newsletter | Weekly | Edit and send the issue drafted from the week's research | 30–60 min a week |

For every video, the pipeline saves your edits, your approvals, its sources and its asset licenses. That record is your evidence of human creative input if you ever have to appeal a demonetization, and the pipeline packages it as a ready-made appeal kit (see Compliance).

## Architecture at a glance

```
 Channel bible: voice, brand, series, story structures, title shapes, banned phrases, policy rules
        │  (read by every stage)
        ▼
 ┌─► 1 Scout ─► [A] ─► 2 Research ─► 3 Angle + outline ─► 4 Script ─► 5 Fact + policy check ─► [B]
 │                                                                                             │
 │   ┌─────────────────────────────────────────────────────────────────────────────────────────┘
 │   ▼
 │   6 Visual plan ─► 7 Assets + license ledger ─► 8 Voice + timing ─► 9 Render ─► 10 Auto-QA ─► [C]
 │                                                                                             │
 │   ┌─────────────────────────────────────────────────────────────────────────────────────────┘
 │   ▼
 │   11 Package ─► 12 Publish ─► 13 Shorts, dubbing, other platforms ─► 14 Newsletter, guide, podcast
 │                                                                                             │
 │   ┌─────────────────────────────────────────────────────────────────────────────────────────┘
 │   ▼
 │   15 Analytics + learning ─► topic scores, playbook and prompt proposals ─┐
 │                                                                           │
 └───────────────────────────────────────────────────────────────────────────┘

 Tutorial branch:
 T1 Tool scout ─► [A] ─► T2 Demo spec + original test ─► T3 Explore ─► T4 Codify + record ─► T5 Verify ─► then 4, 8–15
```

Each video is a folder of artifacts plus a record of its state. Every stage can safely be re-run, and the pipeline resumes where it stopped: a failure or a requested fix re-runs only the stages after the change. Every model call is logged with its cost, so the dashboard can show cost per video next to revenue per video.

## The swappable model layer

### One interface for every language model

Stages never import a vendor's SDK directly. They call one interface, and an adapter per provider translates it.

```ts
// ports/llm.ts: the only language-model surface a stage may use
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface LlmCapabilities {
  serverWebSearch: boolean;   // provider runs searches inside the request
  serverWebFetch: boolean;
  citations: boolean;         // provider returns quote-level citations
  structuredOutput: boolean;  // provider enforces a JSON schema
  vision: boolean;
  pdfInput: boolean;
  batch: boolean;             // discounted asynchronous batches
  promptCaching: boolean;
  samplingParams: boolean;    // temperature and similar; Claude Opus 5.5 rejects them
  forcedToolChoice: boolean;  // Claude Opus 5.5 rejects it
}

export interface LlmRequest {
  role: Role;                         // config maps it to provider, model and effort
  system: string;                     // stable text first, so the provider can cache it
  input: ContentPart[];               // text, images, PDFs, saved source documents
  tools?: ToolSpec[];                 // provider-neutral JSON-schema tools
  output?: { name: string; schema: JsonSchema };  // validated again by our own code
  wantCitations?: boolean;            // falls back to quote-and-verify when unsupported
  effort?: Effort;
  maxCostUsd?: number;
}

export interface LlmClient {
  readonly capabilities: LlmCapabilities;
  run<T>(req: LlmRequest): Promise<LlmResult<T>>;         // streaming, retries and refusals handled inside
  submitBatch?(reqs: LlmRequest[]): Promise<BatchHandle>;  // results keyed by id, in any order
}
```

Our own schema validator (zod) checks every structured output, whatever the provider promises. A failed validation gets one repair attempt before the stage fails. Prompts are versioned, provider-neutral templates stored in the repository.

### Roles and default routing

Claude Opus 5.5 is the default for every role, and each role's effort level does most of the cost tuning. Anthropic's guidance is to try one capable model at lower effort before building a mix of models.

```yaml
llm:
  default: { provider: anthropic, model: claude-opus-5-5 }
  roles:
    scout:          { effort: low,    batch: true }
    researcher:     { effort: high }
    writer:         { effort: high }
    fact_checker:   { effort: high }    # can point at a second provider for an independent check
    policy_linter:  { effort: medium }
    visual_planner: { effort: medium }
    qa_vision:      { effort: low }
    packager:       { effort: medium, batch: true }
    repurposer:     { effort: medium, batch: true }   # newsletter, written guide, podcast edit, captions for other platforms
    analyst:        { effort: high,   batch: true }
```

If cost matters more later, you can move the high-volume roles (scout, visual planner, QA, packaging) to Claude Sonnet 5.5 with a one-line change each. Sonnet 5.5 costs $2 per million input tokens and $10 per million output tokens, against $4 and $20 for Opus 5.5. Run the evaluation suite before switching.

### What the Claude adapter has to handle (API as of December 2026)

- **Search and reading.**
  - Research uses Claude's server-side web search tool (`web_search_20260318`), which costs $10 per 1,000 searches plus tokens, and its web fetch tool (`web_fetch_20260318`), which costs tokens only ([Claude pricing](https://docs.claude.com/en/docs/about-claude/pricing)).
  - Web fetch only opens URLs already in the conversation, so search results or our own connectors supply them.
  - A long turn using these tools can pause and has to be continued.
  - Lists of allowed and blocked domains keep research on primary sources.
- **Citations and structured output.** Claude can't return source citations and an enforced JSON format in the same request. The adapter therefore makes two calls: one pulls cited claims out of the source documents, the next converts them into the dossier format.
- **Effort, not temperature.**
  - Opus 5.5 always thinks before answering (this can't be turned off), and its default effort is `medium`, so the adapter sets effort explicitly for each role.
  - It rejects temperature and other sampling settings. Variety between videos therefore comes from explicit choices of structure and hook in the prompt, not from randomness.
- **No forced tool calls and no pre-filled answers.** On Opus 5.5, forcing a tool call (`tool_choice` set to `any` or `tool`) and pre-filling the start of the model's reply both return errors. The adapter uses `auto` with strict tool schemas, or structured outputs instead.
- **Refusals.** A response can end with a `refusal` stop reason. The adapter turns on Anthropic's server-side fallback (`fallbacks: "default"`) and checks the stop reason before reading any content.
- **Cost controls.**
  - The channel bible and each dossier are reused across many calls, so they go first in the prompt where they can be cached. On Opus 5.5, reading cached input costs $0.20 per million tokens, against $4 for new input.
  - Work that isn't urgent (topic scoring, packaging variants, the weekly analysis) goes through the Message Batches API at half price.
  - Long outputs are streamed.
- **Documents and images.** SEC filings go in as PDFs (up to 600 pages and 32 MB per request), or through the Files API so a 10-K is uploaded once and reused. QA and thumbnail checks use image input.
- **Sign-in.** On your own machine, sign in with `ant auth login` (a Claude Console account, separate from claude.ai), or set `ANTHROPIC_API_KEY`. If Claude Code warns that its own `/login` is expiring or has ended, run `/login` before going on. Otherwise Claude Code can switch to the Console sign-in without asking, which sends the conversation so far to the Console organization and bills it.

### When a swapped-in provider lacks a feature

| Feature | With Claude | Fallback in the pipeline |
|---|---|---|
| Web search | Server-side search tool | A search port (Brave, Tavily or Exa API) plus our own fetcher and text extractor |
| Citations | Built-in citations | The model returns a quote and source ID, and code checks that the quote exists in the saved source |
| Structured output | Enforced schema | JSON mode or prompt instructions, our validator, and one repair call |
| Batches | Batch API at 50% off | Run live, or use that provider's batch endpoint |
| Caching | Cached prompt prefixes | Run uncached, at higher cost |
| Image input | Built in | Send image-checking roles to a provider that supports it |

The quote check is our own code in every case, so the quality of fact-checking doesn't depend on which model wrote the claim.

### Model swaps are tested first

Keep a "golden set" of about ten past topics with approved dossiers and scripts. Before any swap, run the candidate model on them and compare:

- How often it makes a claim its sources don't support.
- How often its output fails the schema.
- A blind rubric score for script quality against the current model.
- Cost and time per video.

Switch only if the candidate does at least as well. The same suite tests any prompt change the learning loop proposes.

### The two open-ended stages run on our own loop

Research and tutorial exploration let the model choose its own next action. Both run on a small loop we host, so any model that can call tools can drive them. Anthropic's Managed Agents can host these loops and a sandbox for you instead. It's in beta, bills for session runtime on top of tokens, and keeps session history until it's deleted. But it ties those two stages to Claude, so this plan runs them on your own machine using the standard Messages API.

### Every vendor sits behind a port, not just the language model

Vendors in this space keep disappearing:
- OpenAI closed the Sora app in April 2026 and its API in September 2026.
- PlayHT shut down in 2025.
- Google's video-model names keep changing.

| Port | Default | Alternatives |
|---|---|---|
| Language and image understanding | Claude Opus 5.5 | Any tool-calling model, through an adapter |
| Voice | ElevenLabs Eleven v4 with a narrator designed for the channel, with character-level timestamps ([docs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)) | Your own recorded voice, aligned automatically; Fish Audio Drama 3; a licensed clone of a hired narrator; Sarvam Bulbul v3 for Indian-language dubs |
| Images | Gemini Flash Image (about $0.03–0.04 an image) | OpenAI image models; FLUX via fal or Replicate |
| Generated video | Veo 3.1 Lite or Fast ($0.05–0.12 a second in 2026; check model names when you build) | Kling, Runway, Hailuo, Seedance |
| 3D scenes | `@remotion/three` (React Three Fiber inside Remotion) | Blender templates rendered from the command line, for signature shots (stage 9) |
| Stock footage | Pexels and Pixabay APIs (free licenses) | Storyblocks |
| Archival images | Wikimedia Commons, Library of Congress | Flickr Commons |
| Data | SEC EDGAR, FRED, Wikipedia pageviews | Market-data APIs |
| Music | A local library of licensed tracks | Paid music-library APIs |
| Rendering | Remotion | An FFmpeg-based renderer; cloud rendering APIs |
| Publishing | YouTube Data API | Uploading in Studio by hand |
| Other platforms | Meta Graph API (Facebook Page, Instagram); LinkedIn Videos API | TikTok through an audited scheduler or by hand (stage 13) |
| Newsletter | beehiiv | Substack |
| Written guides | A static companion site built from the repository | Any hosted site builder |
| Podcast | A podcast host that publishes an RSS feed to Spotify and Apple Podcasts | A YouTube podcast playlist alone |
| Analytics | YouTube Analytics and Reporting APIs, plus each platform's own statistics | None |

## Documentary pipeline, stage by stage

### 1. Scout (weekly)

- **Watch competitors.** The pipeline follows 50–150 competing and neighbouring channels through their upload playlists and `videos.batchGetStats`, at 1 quota unit per call. It scores each new video against its channel's median views at the same age, the outlier method from the genre report.
- **Add demand signals:**
  - spikes in Wikipedia pageviews for companies and technologies;
  - SEC EDGAR events (bankruptcies, IPOs, notable annual-report changes);
  - Hacker News and news feeds;
  - the Google Trends API, if you're accepted into its limited test program ([apply here](https://developers.google.com/search/apis/trends));
  - your own analytics.

  YouTube Studio's Research tab, which shows other channels' breakout videos, serves as a manual cross-check.
- **Favour the proven topic engines.** The breakout videos in this genre repeat three kinds of story, and scoring weights them up:
  - famous consumer brands in decline;
  - frauds with a dollar figure;
  - news-pegged "what's really going on" explainers.

  "Hidden mechanism" stories ("How airlines quietly became banks") and tech-company histories are smaller but loyal lanes. Aim for mostly evergreen rise-and-fall and business-model stories, with about one news-pegged explainer for every two or three evergreen ones. News spikes fade fast; evergreen catalogs keep earning.
- **Generate and score.** The model writes 30–50 candidate topics framed as story questions ("Why did X fail?", "How does X really make money?"). Each gets an expected-value score built from:
  - evidence of demand;
  - competition;
  - how strongly it will draw Tier-1 viewers (US and UK companies, markets and history);
  - how well it suits sponsors;
  - whether it will stay relevant;
  - whether primary sources exist;
  - legal risk, such as active lawsuits or private individuals;
  - production cost.
- **Keep exploring.** About one slot in five goes to an untested group of topics, so the scoring keeps learning.
- **Originality ledger.** For each topic on the slate, the model drafts a short ledger:
  - the top existing videos on the topic, from the competitor data;
  - the primary sources they didn't use;
  - the angle nobody has taken.

  A topic with no new source and no new angle drops off the slate. Being second or fourth to a story is normal in this genre; what counts is bringing something the others lack.
- **Output.** A ranked slate of about ten topics, each with a one-paragraph pitch, the evidence behind its score and its originality ledger. This is checkpoint A.
- **Fast lane, about once a month.** When a big company story breaks, the pipeline builds a 24-hour research pack and asks you for a same-day go or no-go. The weekly slate can't turn a news peg around in two or three days. The cap is there because fast turns cost the most of your attention.

### 2. Research

- **Sources.** A model-driven loop searches and reads the web. Code connectors fetch directly from:
  - SEC EDGAR filings and their machine-readable financial data;
  - FRED economic data;
  - company investor-relations pages;
  - court records (CourtListener);
  - Wikimedia;
  - Wayback Machine copies of old web pages.

  Wikipedia is used to find sources, never as a source itself.
- **Minimum standard.** At least 8 sources, at least 3 of them primary (filings, official statistics, court documents, company statements), and no single source supplying more than 30% of the claims. That keeps every video a synthesis rather than a retelling of one article, which is what YouTube's reused-content rule requires.
- **Snapshots.** A private text copy of every source is saved, for fact-checking and for appeals.
- **Output: a dossier.** It contains a timeline, the people and companies involved, disputed points, surprising facts, data series for charts (taken straight from EDGAR or FRED as CSV) and a list of claims. Each claim carries a word-for-word quote:

  ```json
  { "id": "c17", "text": "Revenue fell 38% between fiscal 2011 and 2013.",
    "kind": "number", "value": -0.38,
    "source": "S4", "quote": "Total revenue ... decreased 38%",
    "url": "https://www.sec.gov/...", "retrieved": "2026-12-14" }
  ```

- **Code check.** Code confirms that each quote exists in its saved source and that each number matches it. Claims that fail are dropped before writing begins.
- **Reuse.** The dossier is also the raw material for the newsletter issue and the written guide (stage 14). Its verified quotes, source links and timeline are something few faceless rivals could show their audience.

### 3. Angle and outline

- **Angles.** The model proposes three angles, each with a one-sentence thesis, and picks a story structure from a library:
  - rise and fall
  - mystery-led opening
  - follow the money
  - three decisions that changed everything
  - myth versus reality
  - what if
  - anatomy of a business model
- **Rotation rule.** Never the same structure twice in a row, and no structure in more than 30% of the last ten videos.
- **One computed insight.** Every documentary carries at least one original calculation from the dossier's data, drawn as a chart. Examples are a margin, unit economics, cash burn or a shift in market share. Restating what's already public isn't enough; original analysis is what the solo winners in this genre, such as Modern MBA, are known for.
- **Retention design:**
  - the payoff of the title and thumbnail's promise within the first 5–10 seconds, with no logo or slow intro ([YouTube's guide](https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/));
  - the central question and what's at stake within the first 30 seconds;
  - a new beat or unresolved question about every two minutes;
  - an ending that answers the thesis;
  - no padded "like and subscribe" ending.
- **Written for TV too.** YouTube took 15.8% of all US TV viewing in August 2026, and TV viewers pay less attention than phone viewers. The outline uses spoken signposts and chapters, so someone half-watching can follow.
- **Series.** Organise the channel into two or three named series, such as "How X Makes Money", "Business Autopsy" and "The History of…". A consistent promise builds the brand, while the rotating structures stop it from becoming a template. Series identity lives in playlists and thumbnail design, never in identical title strings.

### 4. Script

- **Length.** About 1,500–3,000 words, which runs 10–20 minutes at 150–160 words a minute. The story sets the length; nothing is padded for watch time. That clears the 8-minute minimum YouTube requires for mid-video ads. Very long videos are no safe bet: one studio found that a January 2025 algorithm change cut viewing of videos over two hours by more than 90%.
- **Facts.**
  - Every factual sentence carries claim IDs, and numbers come only from the dossier.
  - No invented quotes.
  - Opinions and allegations are attributed, for example "according to the SEC complaint".
- **Voice rules** from the channel bible:
  - varied sentence length;
  - concrete cues for the visuals;
  - a banned list of stock AI phrasing ("delve", "let's dive in", "in today's fast-paced world", "a testament to").
- **Sponsor slot.** When a sponsor is booked, a marker places a 60–90-second sponsor module within the first 30% of the video. It's a separate module that you record in your own voice (stage 8), so it can be swapped, dropped from the podcast edition or left out of a licensing version.
- **Visual-only lines.** Lines that only make sense with the picture ("as you can see here") are tagged, so the podcast edition can replace them (stage 14).
- **"What we cut" memo.** The writer lists what it left out and why, for you to check at checkpoint B. Scope discipline is what separates the best writers in this genre.

### 5. Fact and policy check (automatic gate)

- **Claim check.** A separate checker, starting with no context from the writer, judges each claim against its saved source as supported, partly supported, unsupported or contradicted. Code compares the numbers. The checker can be a different provider from the writer, for an independent second opinion.
- **Policy check.** A checker flags:
  - similarity to the channel's last 30 scripts in wording, structure and opening;
  - heavy overlap with any single source;
  - any claim of credentials, any AI persona presented as a human expert, or any investment advice (YouTube's July 2026 clarification makes AI personas posing as human experts on financial topics non-monetizable);
  - content advertisers avoid (profanity, graphic violence, sensitive events);
  - allegations against named people without a source attributed;
  - if you're based in India, SEBI and ASCI rules.
- **Repair loop.** The writer fixes flagged lines (up to two rounds), and then everything is checked again. Anything still unsupported or contradicted stops the video until you deal with it.
- **Checkpoint B.** You review the script with each sentence's source quote beside it and any remaining flags highlighted. Spend your time on the thesis, the "what we cut" memo and the 5–10 claims the story rests on; the code has already checked the rest. Your edits are saved.

### 6. Visual plan

- **Shot list.** The script becomes a shot list: one shot per beat, each 3–8 seconds long.
- **Visual types:**
  - animated chart
  - highlighted page from a filing
  - map
  - timeline
  - 3D scene (a chart, globe, map, product or place, built from a template; see stage 9)
  - animated text (verified quotes and numbers only)
  - archival photo
  - stock clip
  - AI-generated clip
  - AI-generated still image
  - product or logo shot
  - screen capture
- **Mix rules:**
  - at least 40% "evidence visuals" (charts, documents, maps, timelines and 3D scenes built from the dossier);
  - at most 25% AI-generated;
  - at most 3–6 Blender shots per video, saved for the moments that carry the thesis;
  - no visual type on screen for more than 20 seconds at a stretch;
  - never the same layout twice in a row;
  - no realistic AI images of real people;
  - no AI-generated footage presented as a real event.
- **Readable on a TV.** Chart labels, on-screen text and thumbnails are sized to be read from across a room.
- **House style.** The channel bible sets a visual style of its own. Never imitate a rival's look; the genre's one documented copyright fight was between look-alike channels. Two candidate styles were mocked up on December 20, 2026, seven frames each: a style sheet, title card, 3D scene, chart, filing, thumbnail and Short ([style frames](https://claude.ai/artifact/MNb3CVek2eLnGHUhV1bwz2)). The frames use an invented company, Northgate Wholesale, so they make no factual claims. Pick one in Phase 0 and write it into the channel bible:

  | | A. Paper desk (recommended for documentaries) | B. Drafting table |
  |---|---|---|
  | Look | Every story happens on one warm off-white tabletop: matte low-poly paper models, ink-drawn charts, and real filings lying on the desk with the quoted line highlighted | Every scene is a technical drawing: chalk-white line art on a blueprint grid, dimension lines for the numbers, and filings pinned to the board |
  | Colours | Paper #EFE8DB, desk #E2D8C6, sheet #FBF8F2, ink #1C1B19, graphite #615C54, signal orange #C2410C, slate #64819A for comparison series | Drafting blue #0F2A44, deep #0A1E33, chalk #E8EEF2, pencil #8FA8BD, signal amber #F2B134, sheet #F4F1EA for documents |
  | Type | Newsreader for headlines, IBM Plex Sans for labels and numbers, IBM Plex Mono for source stamps | Barlow Condensed in capitals for headlines, IBM Plex Sans for labels, IBM Plex Mono for dimensions and the title block |
  | Signature | A stamped source tag; the camera moves across the desk like a tabletop rig, with a slight tilt-shift blur | An engineering title block in the corner of every frame, naming the source |
  | 3D production | Harder: soft light, matte materials and shadows need tuning in Blender's EEVEE engine | Easier: flat-shaded models with Blender's Line Art or Freestyle outlines, or edge lines in Remotion 3D. Fast to render and hard to get wrong |
  | Best fit | Company stories, rise and fall, business models | Technology histories, "how it works" |
  | Thumbnails | Light: very readable on a TV, but less contrast against YouTube's light theme | Dark: stands out against YouTube's light theme |
  | Distinctiveness | Rare in this genre | Blueprint looks are more common; the title block helps |

  Rules for either style:
  - one accent colour per frame, used only on the number, line or object that proves the point;
  - models are stylized, never photoreal, and never show people;
  - on-screen labels are at least 28 px tall at 1080p, so they read on a TV;
  - AI-generated stills and clips are prompted in the house style only, with fixed reference images, so they match the rendered scenes;
  - thumbnails use one model, one large number in the accent colour and two to four words.

  **Recommendation:** Paper desk for the documentary channel, because it is more distinctive and suits business stories. If the 3D work proves too slow in Phase 5, Drafting table is the cheaper fallback. Drafting table also suits the tutorial channel as a frame around screen recordings, which keeps the two channels visibly different (see Tutorial pipeline).
- **Why these rules.** They keep videos away from the policy's examples of "image slideshows" and stitched-together AI clips, and they put the research visibly on screen. Data journalism (self-built charts, highlighted filings, maps and timelines) is the defensible visual position. Stylized and chart visuals also need no AI disclosure on YouTube.

### 7. Assets and license ledger

- **Evidence visuals.** Charts, maps and timelines are drawn by code at render time from the dossier's data. That makes them original, accurate and nearly free.
- **3D scenes.** Scenes are built from your own templates and the dossier's data, so the ledger records them as your own work. Any 3D model placed in a scene gets its own ledger entry:
  - Poly Haven models, materials and environment maps are CC0: usable commercially, with no credit required ([Poly Haven](https://polyhaven.com/license));
  - BlenderKit and Sketchfab models are checked one by one, because their licenses vary;
  - models from AI 3D generators (Meshy, Tripo, Hunyuan3D) are logged as AI-generated.

  Real companies' products and logos appear only to identify the subject, never in a way that suggests the company endorses the video.
- **Document highlights.** The pipeline downloads the filing from EDGAR, finds the quoted passage on the page, and builds a highlight-and-zoom animation around it.
- **Other sources:**
  - **Maps** from open map data.
  - **Archival images** from Wikimedia Commons, limited to public-domain and Creative Commons licenses, with the attribution captured.
  - **Stock footage** from Pexels and Pixabay.
- **AI-generated clips and stills.** For each shot, the model writes a prompt in the channel's visual style and two candidates are generated. An image check picks the better one and rejects garbled text, warped hands and stray logos.
- **License ledger.** Every asset gets a record of its source, license, author, attribution text, date and file fingerprint. Rendering is blocked if any asset lacks one, and the description's credits are generated from the ledger.
- **No repeated stock clips.** A stock clip already used in an earlier video isn't used again; the ledger's file fingerprints make this a lookup.
- **Licenses that travel.** The ledger records whether each license allows TV, streaming and third-party distribution, and asset selection prefers those that do. Licensing the back catalog later (see Revenue levers) needs proof of rights.
- **Music.** The pipeline picks tracks by mood tag from a local library of music you've licensed, or from YouTube Audio Library tracks downloaded once.

### 8. Voice and timing

- **Default.** ElevenLabs' speech-with-timestamps endpoint returns the timing of every character, which syncs scenes and captions. A pronunciation list covers the names of companies and people.
- **Voice options** *(revised December 20, 2026: you chose not to narrate in your own voice)*:
  1. **Default: a designed narrator.** ElevenLabs Voice Design generates candidate voices from a written description; you keep one and it narrates every video. Model: Eleven v4 (`eleven_v4`). It's built: `voice-design` creates and saves the voice, and `retake` re-voices single paragraphs.
  2. **A hired narrator's licensed clone,** if the designed voice doesn't hold viewers. Pay a voice actor for a recording session under a written licence that covers AI cloning and commercial YouTube use.
  3. **Record it yourself.** The pipeline gives you a teleprompter script and lines up your recording automatically. It's built (`voice-file`) and stays available.

  Shared library voices are dropped. Audiences in this genre attach to one narrator: when a writer voiced How Money Works' sister channel, viewers pushed back until the original narrator returned. Keep the same designed voice on every video. Every description and post says the narration is an AI voice (see Compliance).
- **Delivery.** Eleven v4 reads audio tags such as `[dry]` and `[curious]`. The pipeline can add them with a check that no word changes. It's off until a listening test shows it helps.
- **Sponsor reads, always in your real voice.** You record each read (10–20 minutes) and the pipeline drops it into the sponsor module. The sponsorship agency ADOPTER Media writes limits on AI voice clones in host-read ads into its contracts, and Google's guidance to advertisers credits a human voice with a 12% higher conversion rate.
- **Check.** The narration is transcribed back to text and compared with the script, to catch skipped words and mispronunciations.
- **Cost.** A 2,000-word script is about 12,000 characters. On a subscription plan Eleven v4 uses 1 credit per character: Starter ($6 a month, 30,000 credits) covers about two videos, and Creator ($22 a month, 121,000 credits) about eight. On pay-as-you-go API pricing it's $0.08 per 1,000 characters, about $1 a video (checked December 20, 2026). A 3,000-word script costs about half as much again.

### 9. Render

- **Remotion components**, assembled from the shot list and lined up with the narration's word timings:
  - chart
  - document highlight
  - map
  - timeline
  - animated quote
  - photo with a slow pan
  - stock clip
  - AI-generated clip
  - lower-third caption
  - chapter card
  - on-screen source tag
  - subtitles
  - 3D scene
- **3D scenes, in two tiers.**
  1. **Inside Remotion (from Phase 2).** The `@remotion/three` package puts React Three Fiber scenes in the same compositions as everything else ([Remotion](https://www.remotion.dev/docs/three)). Use it for rotating globes with routes, 3D bar and stack charts, camera moves over a map and simple product models. It needs no second render system. Three.js scenes need Remotion's ANGLE OpenGL setting (`chromiumOptions: { gl: "angle" }` when rendering through the API).
  2. **Blender (from Phase 5).** For the shots that carry a video: realistic lighting, factories and machines, cities, exploded product views, fly-throughs. Blender runs from the command line without its interface: it opens a template scene, runs a Python script and renders frames. Remotion then places the result like any other clip, with `<Video>` from `@remotion/media` or `<OffthreadVideo>` ([Remotion](https://www.remotion.dev/docs/offthreadvideo)).
- **Templates, not free-form code.** Claude never writes a Blender script from scratch for each shot; scripts written that way break and drift from the house style. You build 6–10 templates once, in the channel's house style:
  - 3D bar or stack chart
  - globe with routes
  - isometric company or supply-chain map
  - product exploded view
  - timeline corridor
  - stack of money or units
  - terrain map from open elevation data (for example with the BlenderGIS add-on)

  For each 3D shot, the visual planner (stage 6) writes a small JSON settings file: the template, the data, colors, labels, camera path and duration. One Python script loads it into the template and renders. The output is predictable, matches the house style and stays accurate to the dossier. The settings files are kept in each video's folder.
- **Render settings and time.** Use Blender's EEVEE engine rather than Cycles, at 1080p, and 4K only for flagship shots. Very roughly, a 10-second shot takes 5–25 minutes on a mid-range graphics card; measure it on your own PC before relying on it. Renders are cached by a fingerprint of their settings file and template version, so a fix re-renders only the shots it touched. With the cap of 3–6 Blender shots, a documentary's 3D work is an hour or two of machine time, run overnight.
- **Fallback.** If a Blender render fails or overruns its time budget, the shot drops to a Remotion 3D or 2D version of the same data. It never holds up the video.
- **Audio.** Narration over a music bed that dips under the voice, normalized to about −14 LUFS.
- **Shorts.** The same components re-arrange to a vertical 9:16 frame. Each Short renders in two cuts from one composition (stage 13): 30–60 seconds for YouTube, and 61–90 seconds for TikTok and Facebook.
- **Facebook master.** The full 16:9 documentary also renders without the YouTube-specific end-screen space, for native upload to Facebook.
- **Clean versions on request.** Versions without the sponsor module or calls to action, textless versions and caption files can be rendered automatically. These are what a licensing buyer asks for.
- **License.** Remotion is free for individuals and companies of up to three people; bigger teams need a company license. Remotion says its license will change in version 5, so check it when you build ([Remotion license](https://www.remotion.dev/docs/license)). Blender is free and open source, and its license page states that what you make with it is yours, including for commercial use ([Blender license](https://www.blender.org/about/license/)).

### 10. Automatic QA

- **Technical checks:** the length is in range, there are no black or frozen frames, the loudness and peaks are right, and the subtitles are in sync.
- **Content checks:**
  - About one frame every five seconds is compared, by image analysis, with the line being spoken.
  - On-screen numbers are checked against the dossier, including labels rendered inside 3D scenes, which are read back from sample frames.
  - AI-generated images are checked for garbled text and realistic-looking people.
- **Channel-level sameness.** The first 30 seconds, the story structure, the title pattern and the thumbnail (by image fingerprint) are compared with the last 30 uploads. The 30-upload window follows press reports of how YouTube's enforcement works; YouTube hasn't confirmed it.
- **TV check.** Sample frames are scaled down to TV viewing distance to confirm that chart labels and on-screen text stay readable.
- **Failures** go back to the stage that caused them. A clean result goes to checkpoint C, your final watch.

### 11. Package

- **Titles.** The model writes ten candidates and scores them against your past click-through and watch-time data. The best three go into YouTube's built-in A/B test, which tests up to three titles and thumbnails on long videos and is set up in Studio ([YouTube Help](https://support.google.com/youtube/answer/16391400)). The test picks its winner by watch time, not click-through, so a title the video doesn't pay off loses.
- **Title shapes rotate.** The channel bible lists the proven shapes: decline plus a question, fraud plus a number, hidden mechanism, and hunt or heist. The same shape is never used twice in a row. A title-pattern check against the last 30 titles rejects near-repeats, because 68% of the channels in the vendor tally of demonetizations used a repeated title template.
- **Title linter.** Rejects alarm words ("terrifying", "freak", "insane") on routine news and updates.
- **Thumbnails.** The renderer composes three versions (background image, 2–4 words of large text, brand style). Each is checked for legibility at phone and TV sizes and for misleading imagery.
- **Description:**
  - an opening paragraph that hooks the viewer;
  - chapters from the outline;
  - a source list from the dossier;
  - asset credits from the ledger;
  - links to the written guide and the newsletter sign-up (stage 14);
  - affiliate links with disclosure;
  - a "not financial advice" line on finance topics.
- **Captions** are made from the script and the word timings, which is more accurate than YouTube's automatic captions.
- **Flags set explicitly on every upload** ([video resource reference](https://developers.google.com/youtube/v3/docs/videos)):
  - `containsSyntheticMedia`: true whenever a realistic AI-generated visual is used.
  - `selfDeclaredMadeForKids`: false.
  - `paidProductPlacementDetails.hasPaidProductPlacement`: this field has had no default since November 16, 2026, so "no sponsor" must be sent as `false`. Sponsored videos also get the `brandPartner` field.

### 12. Publish

- **Upload.** `videos.insert` uploads the video as private with a scheduled `publishAt` time. The API makes an upload public if no privacy setting is given, so the pipeline always sets one. Since June 2026, uploads have had their own quota of 100 a day, far more than this plan needs ([quota table](https://developers.google.com/youtube/v3/determine_quota_cost)).
- **No audit needed.** Since November 2, 2026, uploads from unverified API projects are no longer forced to private, so older guides saying you must pass Google's audit first are out of date ([API revision history](https://developers.google.com/youtube/v3/revision_history)).
- **Then:** the custom thumbnail (`thumbnails.set`, which needs a phone-verified channel), the captions (`captions.insert`) and playlist placement.
- **Studio checklist** (I found no API for these). About 5–7 minutes:
  - the end screen (Studio can copy one from a previous video);
  - the title and thumbnail A/B test;
  - the ad-suitability questionnaire, if your channel is shown it;
  - auto-dubbing settings;
  - each Short's **Related video** link to its long video, about a minute per Short. Shorts cut outside Studio don't get the link automatically.
- **Keep Studio manual.** Some open-source tools drive YouTube Studio with a browser script, and the pipeline's Playwright setup could too. Whether that's allowed under YouTube's terms is unverified, and saving a few minutes isn't worth risking the channel.

### 13. Shorts, dubbing and other platforms

- **Shorts are for discovery, not income.** From February 1, 2027, a channel earns nothing from the Shorts revenue pool in any month when its Shorts drew fewer than 10 million views over the previous 90 days. Third-party earnings estimates suggest long videos earn roughly 60–85 times more per view than Shorts.
- **How many.** One or two a week on the documentary channel, and fewer on the tutorial channel. In Metricool's study of about 800,000 videos, channels posting about five Shorts a month saw long-video views 46% above average. Channels posting 35 or more saw no lift. The study shows correlation, not cause.
- **How they're built.** Each Short is a stand-alone mini-story taken from a script:
  - the question in the first second;
  - one complete payoff, ending on an open question that the long video answers;
  - a spoken and on-screen pointer to the long video in the last five seconds.

  The linked long video must address the Short's topic within its first 5–10 seconds. Custom Shorts thumbnails can be set through the API since November 2026.
- **No retention tricks.** No cutting off mid-sentence to force replays, deliberate mistakes or rage-bait. They don't fit a brand that sells credibility.
- **Two cuts, because the rules differ by platform:**
  - **YouTube: 30–60 seconds.** A Short over one minute with any Content ID claim is blocked worldwide until the claim is resolved ([YouTube Help](https://support.google.com/youtube/answer/15424877?hl=en)). Licensed music or stock footage registered in Content ID can quietly kill a 75-second Short. Go up to three minutes only when every asset is your own or from YouTube's Audio Library.
  - **TikTok and Facebook: 61–90 seconds.** TikTok's Creator Rewards pays only for videos of a minute or more. Meta discourages very short videos.
- **Dubbing.** Turn on YouTube's auto-dubbing, which translates English into Hindi, Tamil, Telugu, Bengali, Malayalam, Punjabi and other languages. It reaches Indian viewers at no production cost. Where its quality is weak, the pipeline can make a dubbed track with the voice provider for you to upload in Studio.
- **Facebook, the main mirror for documentaries.**
  - Facebook is the one large platform that both accepts long horizontal video and pays for it. Since June 2025 every Facebook video is a Reel, with no length limit.
  - Upload each full 16:9 documentary natively, plus two or three vertical teasers.
  - Publishing goes through the Graph API. An app that serves only your own Page needs no App Review. The limit is 30 Reels a day per Page.
  - Captions carry no links and at most five hashtags.
  - Register interest in Content Monetization, which is invite-only ([Meta for Creators](https://creators.facebook.com/introducing-facebook-content-monetization)).
  - Once the YouTube channel passes 100,000 subscribers, apply to Creator Fast Track. It pays $1,000 a month for three months at 100,000 followers elsewhere, and $3,000 a month at a million ([Meta Newsroom](https://about.fb.com/news/2026/03/creator-fast-track-grow-your-audience-earn-money-on-facebook/)).
- **LinkedIn, the mirror for tutorials.** 3–10-minute tutorial and business-lesson cuts go out through LinkedIn's Videos API, which accepts videos from three seconds to 30 minutes long. LinkedIn shares ad revenue only with creators it selects, so this is for reach and sponsor leads.
- **TikTok: choose a route before relying on it.** Posts from apps that haven't passed TikTok's audit are "restricted to private viewing," and such apps can post for at most five users a day ([TikTok developer docs](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post)). The three routes are:
  1. pass the audit, which has no published timeline;
  2. pay for a scheduler that has already passed it;
  3. upload by hand.

  Creator Rewards pays only creators living in the US, UK, Germany, France, Japan, South Korea, Brazil or Mexico, and only from 10,000 followers. It excludes Canada, Australia and India. Use 61–90-second "one tool, one trick" cuts.
- **Instagram and X (optional).**
  - The 61–90-second teasers can go to Instagram through the same Graph API.
  - X charges $0.015 per post through its API but $0.20 if the post contains a link, so links go in the profile.
- **Review after 90 days.** Each mirror is judged against its revenue and the traffic it sends back. Drop any that doesn't repay the time; occasional mirroring without a platform-specific plan gains little.
- **Clean files only.** Post your own clean renders, never a file carrying another platform's watermark. Meta, Instagram and TikTok all penalize unoriginal content across a whole account. Your self-built charts, documents and screen recordings fit Meta's definition of original content. Montages of stock footage narrated by an AI voice sit closest to the line, so keep them a minority of any Short.

### 14. Newsletter, written guide and podcast edition

The research packet is the expensive part of each video, so this stage turns it into three more outputs. A newsletter or podcast keeps earning if YouTube demonetizes the channel, and it is what buyers of media businesses look for.

- **Newsletter (from launch).**
  - The repurposer drafts one weekly issue from the week's dossier: the verified quotes and sources, the timeline, the computed-insight chart, and what didn't make the video. You edit and send it (30–60 minutes a week).
  - **Platform:** beehiiv. Its Ad Network is open to any publisher on a paid plan and pays per unique open or click through Stripe Express, with no stated subscriber minimum ([beehiiv FAQ](https://www.beehiiv.com/support/article/17507491038231-Ad-Network-FAQ)). Its paid recommendations pay about $1–2.40 per referred subscriber, and it takes nothing from paid subscriptions. Check whether its API can create posts on your plan; otherwise paste the draft in.
  - **Cost:** $49–59 a month below 1,000 subscribers and $119–139 at 5,000.
  - **Income:** small at first. By the playbooks report's arithmetic, a 5,000-subscriber list earns roughly $45–180 a month from ads, about the plan's cost. The value is a second sponsor slot to bundle with YouTube reads, and an audience no algorithm can take away.
  - **Precedent:** AI Central runs an AI-assisted pipeline on Claude Code, Notion and n8n, and reports more than $150,000 from beehiiv's Ad Network. The figure is self-reported.
- **Written guide (from launch).**
  - Every video gets a page on your own site: the sources, timeline and charts for a documentary; the steps, prompts and test conditions for a tutorial.
  - Each tutorial guide offers a downloadable template, such as an n8n workflow file, a Make blueprint or a prompt pack, in exchange for an email sign-up.
  - YouTube is the most-cited domain in Google's AI answers, and a text version gives search engines and AI assistants something to cite. No channel has published how much traffic such pages bring, so treat this as a cheap bet.
  - Don't publish on Medium for income: its Partner Program bars AI-written work from the paywall.
- **Podcast edition (after about 20 videos, once the format holds up).**
  - The documentary's narration already exists. The repurposer swaps the lines tagged as visual-only, adds a short spoken intro and outro, and drops the YouTube calls to action. You spend 15–30 minutes checking each episode.
  - Publish through a podcast host to Spotify and Apple Podcasts, and as a podcast playlist on YouTube.
  - **Spotify's Partner Program** is the only podcast program that shares platform revenue: 50% of the ads Spotify sells against the show. A show qualifies with 3 episodes, 1,000 engaged listeners and 2,000 hours listened in 30 days ([Spotify](https://newsroom.spotify.com/2026-01-07/spotify-partner-program-updates)). It runs in 56 markets, including the US, UK, Canada and Australia but not India, and needs a legal address in one of them.
  - **Apple Podcasts** requires synthetic voices to be disclosed prominently in each episode's audio and metadata ([Apple](https://podcasters.apple.com/support/891-content-and-subscription-guidelines)).
  - Tutorials depend on the screen and don't suit audio.

### 15. Analytics and learning

- **Daily data pull:**
  - views, watch time, average percentage viewed and the retention curve (YouTube Analytics API);
  - the same split by device, to see how the channel does on TV screens;
  - estimated revenue and RPM by country (this needs the revenue-reporting permission);
  - traffic sources, including how many viewers reach each long video from its Shorts;
  - thumbnail impressions and click-through rate (Reporting API reach reports, if YouTube still offers them);
  - newsletter opens, clicks and sign-ups, and each mirror platform's views and referral traffic.
- **Judge Shorts on engaged views and click-throughs.** Since March 31, 2025, YouTube counts every start and replay of a Short as a view, so raw Shorts views overstate attention.
- **The open question: does the AI narration hold viewers?** Nobody has published this. Over the first 20 videos, track three signals: retention traced to sentences, returning viewers, and how sponsors respond. If they fall short, switch narration to your own recorded voice.
- **Monthly export.** Revenue, traffic and audience data are exported each month. That feeds the appeal kit and keeps records ready in case you ever sell the channel.
- **Retention traced to script lines.** Each point on the retention curve becomes a timestamp, and the word timings turn that into the sentence playing at that moment. The weekly analysis lists the lines where viewers left and the hooks that kept them.
- **Weekly memo,** run as a batch at half price. It reports:
  - what made outlier videos succeed;
  - which structures and series hold viewers best;
  - which groups of topics earn the highest RPM.

  It proposes changes to topic scoring and the playbook. Each change is tested against the golden set and waits for your approval.
- **Refresh.** After 30 days, videos below the channel's median click-through rate get new title and thumbnail candidates, but never during an active A/B test.
- **Money view.** Revenue per video is shown beside cost per video from the cost log, plus sponsor, affiliate, newsletter and other-platform income.

## Tutorial pipeline

Tutorials share stages 4 and 8–15 with the documentaries, but replace research and visuals with real screen recordings.

Faceless AI-tool tutorial leaders are rare: the leading Notion, Canva, Midjourney and n8n tutorial channels all show a presenter. Faceless tech channels succeed where what's on screen is the product, and generic tool tutorials are saturating. YouTube said in July 2026 that tutorials that "reproduce content already common on the platform" can count as generic. So this branch competes on tested, original results, not on speed or volume.

1. **Tool scout.** Ranks AI and business-software tools by:
   - search demand: competitors' tutorial outliers and YouTube search;
   - affiliate value: programs on PartnerStack, Impact and the vendors' own pages. Recurring terms are best on automation platforms: n8n pays 30% of cloud revenue for 12 months, and Make pays 35% for 12 months. Notion's program is closed to new affiliates;
   - how new they are: launches and changelogs;
   - whether the task can be shown in a web browser.

   This is checkpoint A.
   - **Numbered series.** Each chosen tool gets a numbered series ("[Tool] #1: Setup", "#2…"). Once it has 5–10 episodes, the pipeline stitches them into a chaptered "complete course" upload with a new intro. Net Ninja's most-viewed video is episode 1 of such a series, and Simon Sez IT's multi-hour courses have 1.6–2.2 million views each.
   - **Launch comparisons, 1–2 a month at most.** When a major tool launches, the same scripted task runs in two tools and the outputs are shown side by side, published within 24–72 hours. A pipeline with human checkpoints can't win the first-hours race against daily channels, so the aim is second but best. The durable, search-titled series follows weeks later, once the tool shows staying power.
2. **Demo spec and original test.** The model writes the goal, prerequisites, steps, expected result and common mistakes from the tool's official documentation, so the steps aren't invented. Every tutorial must also add one original result, such as:
   - a benchmark on a real task;
   - a cost or time comparison;
   - a failure the docs don't mention;
   - a working workflow nobody else has published.

   The tool version, test date and exact prompt are shown on screen, with real outputs including failures. Without a face, that visible evidence is what makes viewers trust the claims.
3. **Explore.** A browser agent completes the task in a test account you created, logging every action. It runs on our own loop driving Playwright to navigate, click, type, read the page and take screenshots. Claude's computer-use tools are an optional adapter.
4. **Codify and record.**
   - The action log becomes a fixed Playwright script with explicit waits.
   - It's replayed at human speed with a visible cursor and click highlights.
   - Personal data (emails, API keys, billing details) is masked on the page before recording.
   - Playwright's built-in recording is fine for drafts. For publish quality, test OBS (controlled through obs-websocket) or Chrome's screencast at 1080p or higher.
   - The recorded click positions and timestamps drive automatic zooming.
5. **Verify.** Code checks that the task ended in the expected state, and an image check reviews the final screenshot. A failed run comes to you.
6. **Narrate and finish.**
   - The narration is written to fit the recorded steps' timestamps.
   - It's then voiced and rendered with zooms, callouts and a chapter per step.
   - If the documentary channel uses Paper desk, the tutorial channel can frame its screen recordings in the Drafting table look: the grid, a drawing border, and a title block showing the tool version and test date. The two channels then share no templates (stage 6, House style).
   - A booked sponsor appears as a step in the workflow where it fits, such as the hosting step of a site build, read in your own voice.
   - It goes through QA and is packaged with affiliate links and disclosures. The title linter rejects alarm words, and a year goes in the title only when the content was tested that year.
   - It's published to the tutorial channel, with its written guide and downloadable template (stage 14) and a LinkedIn cut (stage 13).
7. **Drift detector.** Each published tutorial's script re-runs weekly. Tools changing constantly is this format's weakness; here it becomes a source of new videos. No channel was found doing this. When a re-run breaks, the pipeline follows a fixed order:
   1. correct the description;
   2. pin a comment explaining what changed;
   3. trim the outdated section in Studio, which keeps the URL, views and comments ([YouTube Help](https://support.google.com/youtube/answer/9057455?hl=en));
   4. only then re-record, with the version or year in the title, linking the old and new videos both ways.

   Unlist a video only if it actively misleads. A title's year changes only after a re-run passes.

Check each tool's terms on automated access before recording it; you create and own the accounts. Passwords and keys stay in your system's keychain, never in prompts or in the repository.

## Revenue levers built into the pipeline

| Lever | What the pipeline does | Why it pays |
|---|---|---|
| Viewer location | Topic scoring favours US and UK companies, markets and history | A US viewer earns about 20× an Indian viewer from long-video ads |
| Mid-video ads | Scripts run 10–20 minutes, as long as the story needs | Mid-video ads need 8+ minutes |
| TV viewing | Spoken signposts, chapters, chart labels and thumbnails readable on a TV; analytics split by device | YouTube took 15.8% of US TV viewing in August 2026, and TV screens drove more than a third of its third-quarter ad revenue |
| Retention | A hook library, and retention traced to individual sentences | Watch time drives reach and ad impressions |
| Click-through | Three title and thumbnail versions in YouTube's A/B test, which picks by watch time; refresh after 30 days | Turns impressions into views that last |
| Steady rhythm, not volume | One documentary and one tutorial a week, two at most, with a buffer of 2–3 finished documentaries | One a week already meets the 52-a-year mark: channels that uploaded 52+ videos in a year reached 1,000 subscribers 30.8% of the time, against 1.52% of all small channels. Going dark is costly: one channel's monthly views fell 91% within 19 months of its last upload |
| Sponsorships | A separate sponsor module read in your own voice; from about 10K subscribers, a prospect list built from competitors' video descriptions, a media kit from your analytics, and a newsletter slot to bundle | Sponsors appear on about 85% of uploads at the genre's leaders; about $40 per 1,000 average views per video, against $3–8 per 1,000 views from ads |
| Affiliate links | A tutorial channel with tracked links from the first video; templates that carry the affiliate ID | Earns before the Partner Program |
| Newsletter | A weekly issue from the research packet, from launch | Survives a demonetization; a second sponsor slot; the asset media buyers acquire |
| Written guides and templates | A page per video; a downloadable template per tutorial | Search and AI-answer traffic; email sign-ups |
| Podcast edition | The documentary narration, re-edited for audio, after about 20 videos | Spotify's Partner Program shares ad revenue once a show qualifies |
| Facebook mirror | Full documentaries plus teasers, uploaded natively | The one other large platform that pays for long horizontal video; Fast Track at 100K subscribers |
| Dubbing | YouTube auto-dubbing into Indian languages | Extra views at no production cost |
| Shorts | 1–2 a week, each linked to its long video | Brings viewers to the long videos |
| Back-catalog licensing | After 40–60 documentaries, pitch aggregators such as Little Dot Studios, Tubi for Creators and Boclips, with clean versions and proof of rights | Little Dot ordered 60 documentaries from one biography channel. Limit any deal by time window or to FAST channels, so the films don't compete with yours on YouTube |
| Risk control | The compliance layer below | Demonetization hits the whole channel at once |

## Compliance built into the pipeline

| Rule or risk | Where it's enforced | How |
|---|---|---|
| YouTube's inauthentic, mass-produced content rules | Scout, outline, script, visual plan, package, QA | Story structures and title shapes rotate; a similarity check against the last 30 uploads covering openings, structures, titles and thumbnails; mix rules for visuals; a cap of two long videos a week per channel |
| Reused content ("readings of other materials") | Scout, research, script | The originality ledger; at least 8 sources, at least 3 primary; a limit on overlap with any one source; one computed insight per documentary; one original test per tutorial |
| AI presented as a human expert | Policy check | No claims of credentials, no AI persona presented as an expert, no investment advice, educational framing |
| Accuracy and defamation | Fact check, checkpoint B | Word-for-word quote checks, number checks, attribution of allegations |
| Disclosing AI-generated media on YouTube | Package and publish | `containsSyntheticMedia` set to true for any realistic AI-generated visual; no realistic AI images of real people |
| Disclosing AI on other platforms | Disclosure module, stages 13–14 | TikTok's `is_aigc` flag; Meta's AI label; the AI-voice disclosure Apple Podcasts requires in each episode's audio and metadata; a standing "narration is AI-voiced" line on every profile. Since December 2, 2026, Instagram has removed unlabeled realistic AI content from recommendations. Remotion re-renders every frame, which strips the C2PA provenance data from Veo or Gemini assets, so platforms' automatic labels will rarely fire and the module sets labels itself. Never strip provenance on purpose |
| Paid promotion | Package and publish | `hasPaidProductPlacement` always set; `brandPartner` when sponsored; disclosure text as the FTC requires; sponsor reads only in a human voice (yours or a hired narrator's) |
| Content made for kids | Publish | `selfDeclaredMadeForKids` always set explicitly to false |
| Copyright | Assets | The license ledger, rendering blocked on any unlicensed asset, licensed music only, no stock clip reused across videos |
| Content ID on Shorts | Render, stage 13 | YouTube Shorts kept to 60 seconds or less unless every asset is your own or from the Audio Library; any claim blocks a longer Short worldwide |
| Unoriginal content on Meta and TikTok | Stage 13 | Your own clean renders only, never another app's watermark; stock-footage montages kept a minority of any Short |
| Studio automation | Publish | Studio-only settings stay manual; no browser scripts in YouTube Studio |
| Appeal readiness | Every stage, stage 15 | The appeal kit: your edits and approvals, the dossier and source copies, the license ledger and the monthly data exports. If a review starts, appeal within the 21 days with that kit. Don't delete videos, re-export them to disguise them or open a new channel to get around it |
| Advertiser-friendly content | Policy check, QA | Flags for profanity, violence and sensitive topics |
| India, if you're based there | Policy check, package | SEBI: no stock tips. ASCI: an AI label on sponsor reads voiced by AI, from about January 2027 |
| Publishing too early by accident | Publish | Privacy always set to private with a scheduled publish time |

## Your time, throughput and cost

### Your time per video once the pipeline is tuned

| Format | Checkpoints and checklist | Total |
|---|---|---|
| Documentary | A (share of the weekly slate) 5–10 min plus the originality ledger 10–15 min, B 30–45 min, C 15–20 min, Studio checklist with Shorts links 5–7 min | About 1.25–1.5 hours |
| Tutorial | A 3 min, checking the demo spec and the original test 10–15 min, C 15 min, Studio checklist 5 min, plus 15 min for each new tool account | About 35–50 minutes |

**Weekly, on top of the videos:**
- the learning memo, 20–30 minutes;
- the newsletter, 30–60 minutes;
- the Facebook and LinkedIn mirrors, 30–60 minutes.

**Later:**
- 15–30 minutes per podcast episode, after about 20 videos;
- 10–20 minutes per sponsor read, once deals arrive;
- the fast-lane story, about once a month.

These additions cost roughly 2–3 hours a week, paid for by not scaling to three documentaries a week. Expect 2–3 hours per video for the first ten, while the prompts and rules are being tuned.

### How much the pipeline can produce

| Your hours a week | Documentaries a week | Tutorials a week | Where the rest of your time goes |
|---|---|---|---|
| About 5 | 1 | 1 | The learning memo, the newsletter and the Facebook mirror |
| About 10 | 1 | 1 | Everything above, plus the LinkedIn mirror, the podcast edition and the monthly fast-lane story, plus building a buffer of 2–3 finished documentaries |
| About 15 | Up to 2 | Up to 2 | Sponsor reads, course and TV compilations, preparing the back catalog for licensing |

Two long videos a week per channel is the ceiling, whatever your hours; beyond that, sameness and errors creep in, and repeated patterns are what enforcement targets. Extra hours go into owned outputs and quality, not more videos. One a week already meets the 52-videos-a-year mark the upload statistics reward. Keep a buffer of 2–3 finished documentaries, because going quiet is what hurts: one channel in this genre lost 91% of its monthly views within 19 months of its last upload.

### Cost

| Item | Per documentary | Per tutorial |
|---|---|---|
| Claude (Opus 5.5 for every role, including the originality ledger and the newsletter, guide and podcast drafts) | About $7–14 | About $2.50–6 |
| Web searches | About $0.20–0.40 | About $0.10 |
| Voice (10–20-minute scripts) | About $0.50–1.80 | About $0.40–0.80 |
| AI-generated video (40–60 seconds, two candidates per shot) | About $4–15 | None |
| AI-generated images | About $1–3 | About $0–1 |
| Stock footage, archival images and data | $0 (free APIs) | $0 |
| 3D scenes (Remotion, and Blender from Phase 5) | $0, rendered on your own PC | $0 |
| Rendering | $0 on your own PC | $0 |
| **Total** | **About $13–34** | **About $3–8** |

- **One documentary and one tutorial a week:** about $70–180 a month.
- **Two of each a week:** about $140–360 a month.
- **On top:**
  - beehiiv, $49–59 a month below 1,000 subscribers and $119–139 at 5,000;
  - a podcast host, once you add the audio edition;
  - a TikTok scheduler, if you choose that route;
  - any subscriptions you choose, such as a voice plan, a stock library or a music library.

  Remotion and Blender are free at your size.

Once the Blender templates exist, 3D shots should take over much of the AI-generated video line, which is the largest variable cost per documentary.

At a $5 RPM from Tier-1 viewers, $250 a month of costs needs about 50,000 views a month to break even. A new channel won't have that for months, so keep the volume modest until it's monetized. These estimates are my arithmetic from December 2026 list prices.

## Tech stack and repository layout

```
pipeline/
  packages/
    core/        stage runner, state machine, artifact store, cost ledger, config
    ports/       interfaces: llm, search, tts, image, video, scene3d, stock, music, render, publish,
                 social, newsletter, podcast, site, analytics
    adapters/    anthropic, openai, gemini, elevenlabs, sarvam, veo, remotion-three, blender, pexels,
                 wikimedia, edgar, youtube, meta, linkedin, beehiiv, ...
    stages/      scout, research, outline, script, factcheck, visualplan, assets, voice, render, qa,
                 package, publish, shorts, mirrors, newsletter, guide, podcast, analytics
    tutorials/   explore, codify, record, verify, original test, compilations (Playwright)
    render/      Remotion compositions and components, including the sponsor module, Short cuts and
                 the 3D scene component
  scenes3d/      Blender templates (.blend files), the Python loader script and the render cache
    disclosure/  per-platform AI labels and profile lines
    dashboard/   approval web app and notifications
  prompts/       versioned, provider-neutral prompt templates
  bible/         one per channel: voice, series, structures, title shapes, banned phrases,
                 house visual style, disclosure lines, policy rules
  evals/         golden topics, rubrics, evaluation runner
  site/          companion pages for written guides, and template downloads
  videos/<id>/   per-video files: state, originality ledger, dossier, script, cut memo, shots,
                 assets, ledger, outputs
  appeal/        monthly data exports and the appeal-kit builder
  config.yaml    roles mapped to provider, model and effort; budgets; checkpoint modes; upload cadence
```

- **Language and storage.** Node.js and TypeScript in a pnpm workspace. SQLite holds job states, and artifacts sit on disk, named by content fingerprint.
- **SDKs.** Each vendor's official SDK: Anthropic's TypeScript SDK for Claude, Google's `googleapis` package for YouTube.
- **Where it runs.** On your Windows PC with Task Scheduler, or on a small always-on cloud server. Rendering runs on your PC.
- **3D.** Blender is installed on the rendering PC, and the TypeScript render stage calls it as a separate process; its Python script reads the shot's settings file and nothing else. Blender rendering needs a capable graphics card, so check yours before Phase 5.
- **Approvals.** A local web dashboard, with phone notifications (a Telegram bot or ntfy) that link to the script or preview.
- **Monitoring.** Structured logs, a cost record for every call, and failure alerts.

## Build roadmap

| Phase | Weeks (rough, building part-time with Claude Code) | What you get |
|---|---|---|
| 0. Setup | 1 | The decision on where you live and bank, accounts and keys, Brand Accounts, your designed narrator voice, the channel bible, a seed list of competitor channels |
| 1. Script factory | 1–3 | Scout with the originality ledger, research, outline with the computed insight, script with the "what we cut" memo, fact and policy check, checkpoint B. You assemble the first videos by hand from these scripts. |
| 2. Video factory | 3–6 | Visual plan, assets and license ledger with the stock-reuse check, voice and the sponsor module, Remotion components including 3D scenes in Remotion, the two Short cuts, rendering, QA with the TV check, checkpoint C |
| 3. Publish, own and learn | 6–8 | Packaging with the title-pattern check and title linter, upload, the Studio checklist with Shorts links, the disclosure module, the Facebook mirror, the newsletter and written guides, analytics, the weekly memo, the appeal kit and monthly exports, a cost dashboard |
| 4. Tutorial factory | 8–11 | Explore, codify, record, verify, the original test, masking, automatic zoom, affiliate links, templates, numbered series, the drift detector's fixed response order, the LinkedIn mirror |
| 5. Extend | After about 20 videos, once retention and fact checks hold up | The podcast edition, TV and course compilations, launch comparisons, the fast lane, a TikTok route, learned topic selection, a playbook from retention data, refreshes, trials of other models, dubbing, Blender templates for signature shots (chosen from retention data; about 15–30 hours to learn Blender and build the first templates if you're new to it, with Claude Code writing most of the Python and you judging the look) |
| 6. Traction | Roughly 50,000–100,000 subscribers | Regular sponsorships read in your own voice, a membership with useful extras (source packs, early audio, project files), Facebook Creator Fast Track, a licensing pitch once 40–60 documentaries exist |

**Phase 0 checklist:**

- **Decide first: where you legally live and bank.** It decides which payouts you can receive:
  - TikTok's Creator Rewards pays only residents of the US, UK, Germany, France, Japan, South Korea, Brazil and Mexico;
  - Spotify's Partner Program needs a legal address in one of its 56 markets, which exclude India;
  - beehiiv's Ad Network pays through Stripe Express, and Stripe's self-serve cross-border payouts cover only the US, UK, EEA, Canada and Switzerland ([Stripe](https://docs.stripe.com/connect/cross-border-payouts)).

  Check each before building the parts that depend on it.
- **YouTube.**
  - Create the documentary and tutorial channels and phone-verify both (needed for custom thumbnails).
  - Link both channels to Brand Accounts. Only a Brand Account channel can ever change owner ([YouTube Help](https://support.google.com/youtube/answer/4628007?hl=en)), which matters if you later sell or bring in a partner.
  - In Google Cloud, enable the YouTube Data API v3, YouTube Analytics API and YouTube Reporting API.
  - Create a desktop-app OAuth client with permissions for uploading, managing the channel, analytics and revenue analytics.
  - Google OAuth apps left in "Testing" status issue sign-in tokens that expire after seven days. Either set the consent screen to production (you can accept the "unverified app" warning for your own account) or expect to sign in again weekly.
- **Claude.** Sign in with `ant auth login`, or set an API key. See the sign-in note under the Claude adapter for the Claude Code `/login` warning.
- **Voice.** Set up the ElevenLabs account (Starter or Creator), then design and save the channel's narrator with `voice-design`.
- **Channel bible.** Write down:
  - positioning and series;
  - voice and a house visual style that imitates no rival (Paper desk or Drafting table; see stage 6);
  - the story-structure library;
  - the title shapes to rotate;
  - banned phrases and alarm words;
  - the AI disclosure lines for each platform's profile;
  - policy rules.
- **Owned and other platforms.** Create the beehiiv publication, the companion site, a Facebook Page with a Meta developer app, and a LinkedIn page. Register interest in Facebook's Content Monetization.
- **Competitors.** A seed list of 50–150 channels.

Building takes your hours too. Phase 1 produces publishable scripts by about week 3, so the channel can start while the rest is built.

## Risks and what stays manual

| Risk | How the plan handles it |
|---|---|
| YouTube tightens its rules or flags the channel | Checkpoints, rotating structures and title shapes, the similarity check, the originality ledger, a cap of two long videos a week, the appeal kit, and a second channel plus affiliate and newsletter income so one channel isn't everything |
| Payments held during a review | YouTube can hold payments for up to 90 days during a review, and one creator lost $7,636.82 of earnings even after winning an appeal. Plan cash on the assumption that ad income can freeze for a quarter; newsletter, affiliate and sponsor income keep flowing |
| AI narration doesn't hold viewers | Nobody has shown it can at scale in this genre. Measure over the first 20 videos (stage 15); the fallback is recording the narration yourself |
| A factual or defamation error | Word-for-word quote checks, number checks, attribution rules, checkpoint B |
| A copyright claim | The license ledger, licensed music only, no third-party footage without a license, YouTube Shorts kept to 60 seconds or less unless every asset is claim-free |
| Where you live blocks a payout | Decided in Phase 0 before building the TikTok, podcast or newsletter-ad parts |
| A platform's API posts privately or not at all | TikTok: an audited scheduler or uploading by hand. Every mirror is reviewed after 90 days and can be dropped |
| A vendor shuts down or raises prices | Ports with fallback adapters; model swaps tested on the golden set |
| YouTube changes its API | All YouTube calls in one adapter, with uploading in Studio as the manual fallback |
| Costs run away | Per-stage and monthly budgets, batching and caching, a cost dashboard |
| Looking like a network of copycat channels | Two distinct channels that share no templates, not dozens of similar ones from one setup. Google research describes finding channel clusters through shared templates and infrastructure. In the vendor tally of demonetization appeals, those citing "related channels" won once and lost four times |
| Someone copies your narrator | It happens to known narrators: ColdFusion's creator got 12 videos narrated with an AI copy of his voice taken down. Search for your channel's name and narration from time to time. Keep the `voice-design` records (`data/voice-design/`) and ElevenLabs account history as proof the voice is yours |
| Leaking passwords or keys in tutorials | Keychain storage, and masking the page before recording |
| 3D renders are slow or too heavy for your PC | The faster EEVEE engine, a cap of 3–6 Blender shots per video, cached renders, overnight runs, and a fallback to the Remotion 3D or 2D version of each shot |
| 3D shots become a recognizable template | A template is a style, not a shot: the data, camera path and framing change every time, and the sameness check (stage 10) covers the openings, where signature shots tend to cluster |

**What stays manual:**
- the settings that only exist in Studio, including each Short's link to its long video;
- recording sponsor reads, and negotiating and signing sponsor deals;
- editing and sending the newsletter;
- TikTok uploads, if you choose that route;
- creating accounts and accepting terms of service;
- final responsibility for accuracy.

## What the plan leaves out on purpose

| Left out | Why |
|---|---|
| Scaling to three or more documentaries a week | High-volume channels in this genre are flat or shrinking, and repeated patterns are what enforcement targets |
| A shared stock voice, AI-voiced sponsor reads, an AI "expert" persona | Audiences attach to one narrator; sponsors and YouTube's 2026 rules push back on all three |
| Retention tricks in Shorts, alarm-word titles on routine news, undisclosed affiliate "tests" | They cost credibility, which is what a faceless channel sells |
| Photoreal AI reenactments of real people or events | Disclosure duties and misinformation risk |
| Copying a rival's look; reusing the same popular stock clips | Look-alike channels are where this genre's copyright fights happen |
| Watermarked cross-posts; narration over other people's footage | Penalized as unoriginal on every short-form platform |
| Automating YouTube Studio with a browser script | Unverified under YouTube's terms; not worth risking the channel |
| Medium's paywall | Bars AI-written work |
| Nebula | Admits creators only when it approaches them, and its roster is established educational creators |
| Licensing videos for AI training; stock marketplaces | Buyers want owned real-world footage; Shutterstock rejects AI-generated content |
| A FAST channel of your own | Needs 100+ hours of programming, about 300–400 documentaries |
| Automated Reddit posting | Self-service API access closed in November 2025, and communities favour human posting |
| Buying a monetized channel to skip the 2027 threshold | The buyer inherits the channel's history, may face re-verification and loses weeks of AdSense in the transfer |
| A network of many channels | Correlated risk: enforcement can extend to all of a creator's channels |

## Sources

- [YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history), covering the upload quota change, the end of forced-private uploads, `batchGetStats`, `brandPartner`, Shorts thumbnails and the paid-placement default
- [YouTube Data API quota table](https://developers.google.com/youtube/v3/determine_quota_cost) and [video resource reference](https://developers.google.com/youtube/v3/docs/videos)
- [YouTube Reporting API metrics](https://developers.google.com/youtube/reporting/v1/reports/metrics), for thumbnail impressions and click-through rate
- [YouTube Help: title and thumbnail A/B tests](https://support.google.com/youtube/answer/16391400) and [disclosing altered or synthetic content](https://support.google.com/youtube/answer/14328491)
- [YouTube Help: monetization policies, including inauthentic content](https://support.google.com/youtube/answer/1311392?hl=en)
- [Claude pricing: web search and web fetch](https://docs.claude.com/en/docs/about-claude/pricing)
- [ElevenLabs: speech with timestamps](https://elevenlabs.io/docs/api-reference/text-to-speech-with-timestamps) and [API pricing](https://elevenlabs.io/pricing/api)
- [Remotion license](https://www.remotion.dev/docs/license)
- [Remotion: @remotion/three](https://www.remotion.dev/docs/three) and [`<OffthreadVideo>`](https://www.remotion.dev/docs/offthreadvideo), checked December 20, 2026
- [Poly Haven license](https://polyhaven.com/license) (CC0), checked December 20, 2026
- [Blender license](https://www.blender.org/about/license/); the page refused an automated re-check on December 20, 2026, so confirm it when you build
- [AI video model pricing, August 2026 (InVideo)](https://invideo.io/blog/ai-video-model-pricing), a third-party roundup of Veo rates
- [Google Trends API test program](https://developers.google.com/search/apis/trends)
- [YouTube Help: Shorts over one minute and Content ID](https://support.google.com/youtube/answer/15424877?hl=en), [trimming a published video](https://support.google.com/youtube/answer/9057455?hl=en) and [Brand Accounts and channel ownership](https://support.google.com/youtube/answer/4628007?hl=en)
- [YouTube's guide to related-video traffic from Shorts](https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/)
- [TikTok Content Posting API: direct post](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post), for the audit restriction
- [Facebook Reels publishing API](https://developers.facebook.com/documentation/video-api/guides/reels-publishing), [Facebook Content Monetization](https://creators.facebook.com/introducing-facebook-content-monetization) and [Creator Fast Track](https://about.fb.com/news/2026/03/creator-fast-track-grow-your-audience-earn-money-on-facebook/)
- [LinkedIn Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api) and [X API pricing](https://docs.x.com/x-api/getting-started/pricing)
- [beehiiv Ad Network FAQ](https://www.beehiiv.com/support/article/17507491038231-Ad-Network-FAQ) and [Stripe cross-border payouts](https://docs.stripe.com/connect/cross-border-payouts)
- [Spotify Partner Program update, January 2026](https://newsroom.spotify.com/2026-01-07/spotify-partner-program-updates) and [Apple Podcasts content guidelines](https://podcasters.apple.com/support/891-content-and-subscription-guidelines)
- [BuildTuber's tally of the November–December 2026 demonetizations](https://buildtuber.com/blog/youtube-demonetization-study-265-channels), a vendor sample of public complaints
- The three earlier reports in this folder, for policy enforcement, RPM, sponsor rates, upload-volume statistics, competitor channel case studies, Shorts studies and platform payout rules
