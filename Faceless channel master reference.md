# Faceless AI channel: master reference

*Compiled December 19, 2026; updated December 20, 2026 to add 3D visuals with Remotion and Blender, and two candidate house styles, to the pipeline (Part 5). This is the single document to refer to for the faceless-channel project. It brings together everything researched and planned so far: how AI faceless channels make money and how much, which genres earn the most, how other faceless channels and platforms operate, and the automated production pipeline, with all their figures and sources.*

## How to use this document

- **Part 1 is new.** It is the synthesis: the decision on one page, every key number in one place, a combined earnings forecast, how the conclusions changed along the way, a directory of every channel studied, every platform in one table, key dates, an action plan, how far to trust the numbers, open questions and a glossary.
- **Parts 2–5 are the four project documents in full,** in the order they were written, so no figure or source is lost. Short "Update (December 19, 2026)" notes mark the passages that later work changed.
- **Where the parts disagree, Part 1 and Part 5 are current.** Section 1.5 lists every change.
- **Part 6 indexes the 16 raw research notes** behind the reports, with links.
- The original files stay in `reports/`, `plans/` and `research_notes/`. This document is a compiled copy: if you change an original later, this document won't change with it.

| Part | What it covers | Source | Size |
|---|---|---|---|
| [Part 1](#part-1-the-whole-picture) | Synthesis of everything below, plus combined tables | New | 11,230 words |
| [Part 2](#part-2-monetization-and-earnings-report) | How faceless AI channels earn: YouTube rules, RPM by country and niche, short-form platforms, sponsors, affiliates, earnings evidence, enforcement | `reports/AI faceless channel monetization.md` | 5,193 words |
| [Part 3](#part-3-genre-analysis-report) | Which genre earns the most for this creator: per-view value, small-channel odds, policy risk, language, stage-by-stage income forecasts | `reports/Best faceless AI video genres.md` | 5,274 words |
| [Part 4](#part-4-how-other-faceless-channels-and-platforms-work) | How other faceless channels and platforms work: documentary, tutorial and short-form case studies, other platforms, owned channels, enforcement, and what to adopt | `reports/Faceless channel playbooks across platforms.md` | 10,761 words |
| [Part 5](#part-5-the-automated-pipeline-plan-revised-december-19-2026) | The end-to-end automated pipeline: architecture, swappable models, 15 stages, tutorials, revenue levers, compliance, time and cost, build roadmap, risks | `plans/Automated video pipeline plan.md` | 12,175 words |
| [Part 6](#part-6-index-of-the-research-notes) | Index of the raw research notes, with links | `research_notes/` | 16 notes |

## Contents

- [Part 1. The whole picture](#part-1-the-whole-picture)
  - [1.1 The decision on one page](#11-the-decision-on-one-page)
  - [1.2 How the research was built, in four steps](#12-how-the-research-was-built-in-four-steps)
  - [1.3 Key numbers at a glance](#13-key-numbers-at-a-glance)
  - [1.4 What you can expect to earn: the combined forecast](#14-what-you-can-expect-to-earn-the-combined-forecast)
  - [1.5 How the conclusions changed along the way](#15-how-the-conclusions-changed-along-the-way)
  - [1.6 Who's who: every channel and operator studied](#16-whos-who-every-channel-and-operator-studied)
  - [1.7 Twenty lessons, distilled](#17-twenty-lessons-distilled)
  - [1.8 Every platform and income channel in one table](#18-every-platform-and-income-channel-in-one-table)
  - [1.9 Key dates](#19-key-dates)
  - [1.10 What to do, in order](#110-what-to-do-in-order)
  - [1.11 How much to trust each number](#111-how-much-to-trust-each-number)
  - [1.12 Open questions the first 20 videos must answer](#112-open-questions-the-first-20-videos-must-answer)
  - [1.13 Glossary](#113-glossary)
- [Part 2. Monetization and earnings report](#part-2-monetization-and-earnings-report)
  - [Production now costs dollars per video, but the human hours have not gone away](#production-now-costs-dollars-per-video-but-the-human-hours-have-not-gone-away)
  - [YouTube long-form pays dollars per thousand views; every short-form feed pays cents](#youtube-long-form-pays-dollars-per-thousand-views-every-short-form-feed-pays-cents)
  - [A US viewer is worth roughly 20 Indian viewers on long-form and 40 on Shorts](#a-us-viewer-is-worth-roughly-20-indian-viewers-on-long-form-and-40-on-shorts)
  - [Zero is the typical first-year result; about $60,000 a month is the verified ceiling](#zero-is-the-typical-first-year-result-about-60000-a-month-is-the-verified-ceiling)
  - [Sponsorships and affiliates pay far more per view than ads, when they materialize](#sponsorships-and-affiliates-pay-far-more-per-view-than-ads-when-they-materialize)
  - [Templated sameness, not AI use, is what gets a channel demonetized](#templated-sameness-not-ai-use-is-what-gets-a-channel-demonetized)
  - [Conclusion](#conclusion)
- [Part 3. Genre analysis report](#part-3-genre-analysis-report)
  - [Software, finance and AI tools earn the most per view, but sponsor sales set the total](#software-finance-and-ai-tools-earn-the-most-per-view-but-sponsor-sales-set-the-total)
  - [History and story formats still break out; finance and AI news rarely do](#history-and-story-formats-still-break-out-finance-and-ai-news-rarely-do)
  - [The pick: business and technology histories for Tier-1 viewers](#the-pick-business-and-technology-histories-for-tier-1-viewers)
  - [Expect nothing for a year, then $60 to $38,000 a month](#expect-nothing-for-a-year-then-60-to-38000-a-month)
  - [Conclusion](#conclusion-1)
- [Part 4. How other faceless channels and platforms work](#part-4-how-other-faceless-channels-and-platforms-work)
  - [Documentary leaders run on research hours, not upload volume](#documentary-leaders-run-on-research-hours-not-upload-volume)
  - [Three topic engines and TV-ready packaging produce the breakouts](#three-topic-engines-and-tv-ready-packaging-produce-the-breakouts)
  - [Faceless tutorial channels survive only where the screen is the product](#faceless-tutorial-channels-survive-only-where-the-screen-is-the-product)
  - [Shorts are a funnel the biggest accounts buy with human labor](#shorts-are-a-funnel-the-biggest-accounts-buy-with-human-labor)
  - [Other platforms pay established creators, so mirror selectively](#other-platforms-pay-established-creators-so-mirror-selectively)
  - [Owned email, audio and licensing outlast any one algorithm](#owned-email-audio-and-licensing-outlast-any-one-algorithm)
  - [Enforcement now lands first on templated faceless narration](#enforcement-now-lands-first-on-templated-faceless-narration)
  - [The plan already covers YouTube's basics; the gaps are trust, ownership and dose](#the-plan-already-covers-youtubes-basics-the-gaps-are-trust-ownership-and-dose)
  - [Conclusion](#conclusion-2)
- [Part 5. The automated pipeline plan (revised December 19, 2026)](#part-5-the-automated-pipeline-plan-revised-december-19-2026)
  - [What the pipeline does](#what-the-pipeline-does)
  - [Why the pipeline keeps three human checkpoints](#why-the-pipeline-keeps-three-human-checkpoints)
  - [Architecture at a glance](#architecture-at-a-glance)
  - [The swappable model layer](#the-swappable-model-layer)
  - [Documentary pipeline, stage by stage](#documentary-pipeline-stage-by-stage)
  - [Tutorial pipeline](#tutorial-pipeline)
  - [Revenue levers built into the pipeline](#revenue-levers-built-into-the-pipeline)
  - [Compliance built into the pipeline](#compliance-built-into-the-pipeline)
  - [Your time, throughput and cost](#your-time-throughput-and-cost)
  - [Tech stack and repository layout](#tech-stack-and-repository-layout)
  - [Build roadmap](#build-roadmap)
  - [Risks and what stays manual](#risks-and-what-stays-manual)
  - [What the plan leaves out on purpose](#what-the-plan-leaves-out-on-purpose)
  - [Sources](#sources)
- [Part 6. Index of the research notes](#part-6-index-of-the-research-notes)
  - [AI faceless channel monetization](#ai-faceless-channel-monetization)
  - [Best faceless AI video genres](#best-faceless-ai-video-genres)
  - [Faceless channel playbooks across platforms](#faceless-channel-playbooks-across-platforms)

## Part 1. The whole picture

This part is new. It pulls together the three research reports and the pipeline plan (Parts 2–5), sets out where later work changed earlier conclusions, and adds combined tables that none of the individual documents has. Every figure here appears, with its source link, in Parts 2–5; figures marked "my arithmetic" are calculations from those figures, not measurements.

### 1.1 The decision on one page

The project's conclusion, after four rounds of work, is to build **one well-researched story at a time and get several outputs from each**, not to run a high-volume AI channel farm.

| Element | Decision | Main reason | Detail |
|---|---|---|---|
| Main format | English business and technology story documentaries ("how X makes money", rise and fall, history of a technology), 10–20 minutes, length set by the story | About $15–34 per 1,000 Tier-1 views at maturity once sponsors are sold; history and documentary videos from small channels break out often (22.5% beat 3× their channel median); business sponsors pay about $46.69 per 1,000 average views; low policy risk when research is visible | Parts 3, 4 |
| Second format | AI-tool and software tutorials recorded from a real screen, on a separate channel, each with an original test result | Affiliate income from the first video; the deepest sponsor pool (technology brands bought 26% of tracked YouTube deals); about $17–55 per 1,000 views at maturity | Parts 3, 4 |
| Cadence | One documentary and one tutorial a week; two of each is the ceiling | The highest-volume channels in the genre are flat or shrinking; repeated patterns are what YouTube's 2026 enforcement targets; one a week already meets the 52-videos-a-year mark | Parts 4, 5 |
| Shorts | 1–2 a week, each linked to its long video; YouTube cut 30–60 seconds, TikTok and Facebook cut 61–90 seconds | Shorts pay cents per 1,000 views and are for discovery only; about five Shorts a month correlates with a lift in long-form views, 35+ with none | Parts 2, 4 |
| Audience | US, UK, Canada and Australia; English; YouTube auto-dubbing into Indian languages for free extra reach | A US viewer is worth about 20× an Indian viewer on long-form ads and about 40× on Shorts | Parts 2, 3 |
| Narration | A clone of your own voice by default; your own recording as the fallback; every sponsor read in your real voice | Audiences attach to one narrator; a sponsorship agency limits AI-voiced reads; Google credits a human voice with 12% higher conversion | Part 4 |
| Owned audience | Newsletter from launch, a written guide per video, a podcast edition after about 20 videos | Owned channels survive a demonetization, add a second sponsor slot, and are what buyers of media businesses acquire | Part 4 |
| Other platforms | Facebook as the main mirror for documentaries, LinkedIn for tutorials, TikTok only after choosing a posting route; each mirror reviewed after 90 days | Facebook is the only other large platform that accepts and pays for long horizontal video; TikTok's API posts privately until an app passes its audit | Part 4 |
| Production | An automated, 15-stage TypeScript pipeline with Claude Opus 5.5 as the default model behind swappable adapters, and three human checkpoints | Every fact is quote-checked in code; every asset is license-checked; the record of your edits doubles as appeal evidence | Part 5 |
| Visuals | Mostly evidence visuals drawn from the research (charts, filings, maps, timelines), with 3D scenes inside Remotion from the start and a small library of Blender templates for signature shots after about 20 videos; AI-generated footage capped at 25%. House style: Paper desk (recommended) or Drafting table, both mocked up | Accurate, owned outright (so they can go to TV and licensing buyers), need no AI label, give the channel a recognizable look, and cost nothing to render on your PC | Part 5 |
| Your time | About 1.25–1.5 hours per documentary and 35–50 minutes per tutorial once tuned, plus 2–3 hours a week for the newsletter, mirrors and memo | The pipeline does the research and assembly; you own the thesis, the ending and the final watch | Part 5 |
| Running cost | About $70–180 a month at one of each a week, plus beehiiv at $49–59 a month to start | My arithmetic from December 2026 list prices | Part 5 |
| First decision | Where you legally live and bank | It decides whether TikTok, Spotify's podcast program and the Stripe-paid newsletter ad network can pay you | Part 5 |
| Expectation | $0 for most of year one; the first monetized months most likely in the second half of 2027 | Only 1.52% of small channels reach 1,000 subscribers in a year; the watch-hour bar doubles on February 1, 2027 | Parts 2, 3 |

**What the plan deliberately avoids:** a farm of near-identical channels; a shared stock voice; AI-voiced endorsements; an AI "expert" persona; investment advice; Reddit-story narration; AI sleep-history at volume; AI music; AI kids' content; Shorts-first character and quote channels; AI news roundups; alarm-word titles; retention tricks; photoreal AI reenactments of real people; watermarked cross-posts; automating YouTube Studio with a browser; Medium's paywall; Nebula; AI-training licensing; stock marketplaces; a FAST channel of your own; automated Reddit posting; buying a monetized channel. The reasons are in Part 5, "What the plan leaves out on purpose".

### 1.2 How the research was built, in four steps

| Step | Question asked | Headline answer | Where |
|---|---|---|---|
| 1. Monetization | How do AI-generated faceless channels make money, and how much per month? | Almost all income is YouTube long-form ads from Tier-1 viewers. Year one is usually $0; a newly monetized channel earns about $50–300 a month (typical first month $88); an established one about $2,000–10,000; the only journalist-verified top operation about $40,000–60,000 across five channels on ~60M views a month. Short-form pays cents. Enforcement since July 2025 targets templated sameness. | Part 2 |
| 2. Genres | Which faceless genre earns the most for this creator (5–15 hours a week, open to any audience, interest in history/science, finance/business and tech/AI)? | English business and technology story documentaries for Tier-1 viewers as the primary format, AI-tool and software tutorials as the secondary, Shorts as a funnel. Finance pays most per view but has the worst small-channel odds (8.7% breakout rate, 1,200 median views). | Part 3 |
| 3. Pipeline | How can Claude (swappable) automate everything from topic to upload while keeping videos monetizable and maximizing income? | A 14-stage (now 15-stage) TypeScript pipeline: quote-verified research, rotating story structures, evidence visuals drawn from the research data, a license ledger, a similarity check, explicit disclosure flags, retention traced to sentences, three human checkpoints. | Part 5 |
| 4. Playbooks | How do other faceless channels and other platforms work, and what can we use? | Winners compound research depth, a recognizable voice and owned audiences, not volume. The plan already covered YouTube's basics; it lacked owned audiences, human-read sponsor segments, Shorts linking and dosing, several platform rules, and a lower volume target. All of these were added on December 19. | Part 4, and the revised Part 5 |

### 1.3 Key numbers at a glance

**Evidence types used below:** *Official* = the platform's own documentation or announcement. *Measured* = panel or large-sample data. *Tracker* = third-party models of channel revenue (vidIQ, OutlierKit, Social Blade), which can disagree by up to 7×. *Estimate* = vendor or blog figures. *Self-reported* = the operator's own claim. *My arithmetic* = calculated in these reports.

#### YouTube rules and dates

| Item | Figure | Type |
|---|---|---|
| Partner Program entry until January 31, 2027 | 1,000 subscribers plus 4,000 long-form watch hours in 12 months, or 10M Shorts views in 90 days; then a manual review of about a month | Official |
| Entry for new applicants from February 1, 2027 | 1,000 subscribers plus **8,000 watch hours**, or 20M Shorts views | Official |
| Shorts revenue pool from February 1, 2027 | Nothing in any month when the channel's trailing-90-day Shorts views are under 10M | Official |
| Activity rule from February 1, 2027 | Stay "active", for example two long-form or five Shorts uploads every 90 days | Official |
| Existing partners | Keep their status; must accept updated terms in Studio by January 31, 2027 | Official |
| Lower tier (unchanged) | 500 subscribers plus 3,000 watch hours or 3M Shorts views: memberships, Super Thanks and Shopping, no ad revenue | Official |
| Creator share | 55% of long-form ad revenue; 45% of the allocated share of the Shorts pool | Official |
| Mid-video ads | Videos of 8 minutes or more | Official |
| Demonetization | Appeal within 21 days; reapply after 30 days; payments can be held up to 90 days during a review | Official |
| Monetization policy | "Inauthentic content" since July 15, 2025; reworded into three categories on July 13, 2026 (generic or repetitive; unsatisfying or off-putting; AI personas presented as human experts) | Official |
| AI disclosure | Disclosure alone doesn't reduce reach or monetization; realistic synthetic media must be flagged; cloning your own voice needs no disclosure; charts and stylized images are exempt | Official |
| Data API | Uploads have their own quota of 100 a day (June 2026); unverified API projects no longer forced private (November 2, 2026); `hasPaidProductPlacement` has no default (November 16, 2026); custom Shorts thumbnails via API (November 2026) | Official |
| Test & Compare | Up to three titles, thumbnails or combinations on long videos; the winner is chosen by watch time, not click-through | Official |
| Shorts length and Content ID | Vertical videos up to 3 minutes count as Shorts; a Short over 1 minute with any active Content ID claim is blocked worldwide | Official |
| Studio-only settings (no API found) | End screens, A/B tests, the ad-suitability questionnaire, auto-dubbing settings, each Short's Related video link | Official / our check |
| Auto-dubbing | Open to all creators since February 4, 2026 in 27 languages; dubs English into Hindi, Tamil, Telugu, Bengali, Malayalam and Punjabi (not Marathi, Kannada or Gujarati) | Official |
| Watch-hour math for this plan | 8,000 hours = 480,000 minutes. At about 5 minutes watched per documentary view, that is ~96,000 views a year: about 3,200–3,800 views per video at 25–30 videos a year, or about **1,850 per video at 52 a year** (one a week). Small-channel medians: history and documentary 6,300, business 2,200 | My arithmetic |

#### What a view earns from ads

| Item | Figure | Type |
|---|---|---|
| Median long-form RPM, all niches | $2.30 (AIR, 300 monetized channels, May 2025–May 2026) | Measured |
| RPM by category (AIR medians) | Education & Science $10.22 (middle half $2.31–19.50); Entertainment $2.43; Gadgets & Tech $2.33; Music $2.28; Business & Finance $2.01 (only 3 channels); Health & Sport $1.23; Kids & Teens $0.33 | Measured |
| Share of views with ads | 53% overall; 34% in Gadgets & Tech; 32% in kids' content | Measured |
| Advertiser CPM by country, long-form | US $14.67; Australia $13.30; Canada $9.93; UK $8.91; India $0.74 | Measured |
| Creator RPM by country, blended | Australia $5.60; Canada $4.24; US $4.12; UK $2.31; Philippines $0.59; India ~$0.20–0.50 (estimated) | Measured / estimate |
| Shorts RPM by country | US $0.328; Australia $0.193; UK $0.166; Canada $0.165; Philippines $0.023; India $0.008 | Measured |
| Shorts RPM by niche | Mostly $0.07–0.20; 11,000–26,000 Shorts views (up to 34,000 in some niches) earn what 1,000 long-form views do; Shorts were under 2% of revenue for most channels | Measured |
| Planning bands, Tier-1 English audience | Finance explainers $5–12; business and history documentaries $3–8; consumer AI and tech $2–6; tutorial channels by tracker models only about $1–3 | Estimate / tracker |
| Blog "benchmarks" (inflated) | Personal finance $10–25; AI/tech $4–11; history and true crime $3–7; entertainment $1–3 | Estimate |
| Language | English CPMs run 3–5× Hindi in the same niche; a Hindi moral-story channel earned ~$0.39 per 1,000 views against $5.10 for an English world-affairs explainer | Estimate |
| Indian agency ranges | Long-form ₹25–150 per 1,000 views ($0.27–1.62); Shorts ₹5–30; finance ₹100–150; business and finance content ₹60–250 | Estimate |
| Seasonality | Pooled RPM $2.35 in November, $1.56 in January (about a third lower); Business & Finance +60% in Q4 | Measured |
| Concentration | Top 10% of monetized channels earned 58% of ad revenue; bottom half 4%; typical first full month under 10,000 subscribers $88 | Measured |

#### Sponsorships

| Item | Figure | Type |
|---|---|---|
| Planning rate | About **$40 per 1,000 average views per video** (Kolect: $39.59 by average views; $74.24 "realized" over the first 30 days, a different denominator) | Measured (creator-led US/EU sample) |
| By channel size | $105–114 per 1,000 average views under 10,000 subscribers (deals rare); about $31–36 above 500,000 | Measured |
| By niche | Business $46.69; tech $45.27; education $36.96; finance $28.14; entertainment $22.29 | Measured |
| Value of one integration | ~$470 at 10,000 average views; ~$1,400 at 30,000; ~$3,900 at 100,000 | Measured |
| Who sells sponsors | 1.3% of channels with 1,000–10,000 subscribers and 7.1% with 10,000–100,000 sold any sponsor in a year; channels above 100,000 took 98% of tracked deals | Measured |
| Who buys | Technology brands 26% of 659,423 tracked deals; finance and business 11%; education 3%. 31.3% of Science & Technology channels sold a sponsorship in a year vs 15.4% of Education | Measured |
| AI niche | 36% of videos on 18 large AI channels were sponsored | Measured |
| Genre leaders | Sponsors on ~85% of uploads at How Money Works and Wendover, ~83% at Fern, about half at ColdFusion and Economics Explained, almost none at Asianometry | Tracker (SponsorRadar) |
| How the best sell | How Money Works: a 60–90-second integration within the first 30% of the video plus a newsletter ad; claims 1.3M views per video; ~54% Tier-1 audience | Self-reported (media kit) |
| Buyers in this genre | Software, AI-tool, privacy, fintech and learning brands: Brilliant, Odoo, Incogni, Ground News, Monarch, Boot.dev, Wispr Flow, Lovable, Gamma. Tutorials: Hostinger, Canva, Figma, Vercel | Tracker |
| Human voice | Google credits a human voice with 12% higher conversion; ADOPTER Media writes limits on AI voice clones into host-read ad contracts | Official / agency |
| India | 3.7% of India-based channels had a sponsor in a year (US 17.8%, UK 26%); a 0.4× rate multiplier for Indian audiences; median fee per collaboration $500 US vs $300 India; ₹30,000–80,000 per integration at ~50,000 subscribers | Measured / estimate |

#### Affiliate programs

| Program | Terms | Type |
|---|---|---|
| n8n | 30% of cloud revenue for 12 months; templates in its gallery can carry the affiliate ID | Official |
| Make | 35% for 12 months | Official |
| Notion | Closed to new affiliates | Official |
| HubSpot | 30% for up to 12 months | Estimate |
| Semrush | $200 per sale | Estimate |
| ElevenLabs | About 22% of payments for 12 months | Estimate |
| InVideo | 50% of the first billing cycle | Estimate |
| US brokerages | About $15–75 per funded account | Estimate |
| Amazon US | Mostly 3–4.5%; nothing on sales referred through paid ads since April 14, 2026 | Official |
| Amazon India | 2.24% electronics; 1% mobile phones; 0% iPhones; 5% other categories | Official |
| YouTube Shopping | Retailer-set; reported median about 15%; strongest India-specific stream (Flipkart, Myntra; payouts up 160%+); commissions arrive 60–120 days after purchase | Estimate / official |
| TikTok Shop | Open collaborations typically 10–15% | Estimate |
| Yield | About 0.1–0.9 sales per 1,000 views on review and tutorial content; affiliates are 7% of tracked YouTube placements against 93% paid deals | Estimate / measured |
| Anchor case | A 38,000-subscriber faceless AI-tools channel: $9,400 affiliates, $5,600 ads and $2,000 sponsors in one period | Unverified |

#### Production costs and time

| Item | Figure | Type |
|---|---|---|
| Claude Opus 5.5 (pipeline default) | $4 / $20 per million input / output tokens; cached input $0.20; web search $10 per 1,000 searches; Batch API at half price | Official |
| Claude Sonnet 5.5 (cheaper swap) | $2 / $10 per million tokens | Official |
| Voice | ElevenLabs $6 for ~30 minutes, $22 for ~121 minutes (Creator); Sarvam Bulbul v3 ₹30 per 10,000 characters for Indian languages | Official |
| Generated video | Veo 3.1 Lite $0.05/second; Fast $0.10–0.12; Standard $0.40. Ten minutes of Veo Fast ≈ $72; a fully generated 10-minute video with retries ≈ $150–700 | Official / my arithmetic |
| Generated images | About $0.03–0.04 each (Gemini Flash Image) | Official |
| Other tools | Kling Pro ~$32.56/month; InVideo Pro $30; CapCut Pro $19.99 (~$6–8 in India); Midjourney $10–60; Storyblocks $24; ChatGPT Go ₹399 in India | Official |
| Manual tool budgets | 30 Shorts a month: ~$35 low tier (~$6–10 in India), ~$95–125 mid, ~$200–460 high. 8–12 ten-minute videos a month: ~$40–55 low, ~$150–180 mid, ~$510–790 high | My arithmetic |
| Pipeline cost per video | Documentary about $13–34 (Claude $7–14, AI video $4–15, images $1–3, voice $0.50–1.80, searches $0.20–0.40); tutorial about $3–8 | My arithmetic |
| Pipeline monthly | About $70–180 at one of each a week; $140–360 at two of each; plus beehiiv $49–59 (under 1,000 subscribers) rising to $119–139 (5,000) | My arithmetic |
| Break-even | At a $5 Tier-1 RPM, $250 a month of costs needs about 50,000 long-form views a month | My arithmetic |
| Human time, manual | Documentary 12–20 hours with AI help (16–28 hours by OutlierKit's estimate; 5–7 working days at a studio); tutorial 4–9 hours; templated vendor workflows claim 2–3 hours but skip research | Estimate |
| Human time, with the pipeline | About 1.25–1.5 hours per documentary, 35–50 minutes per tutorial, plus 2–3 hours a week for the newsletter, mirrors and memo; 2–3 hours per video for the first ten | My estimate |
| Fern, for contrast | 500–1,000 labor hours per film | Secondary (AI summary) |

#### Odds and performance benchmarks

| Item | Figure | Type |
|---|---|---|
| Reaching 1,000 subscribers in a year | 1.52% of 32.9M small channels; 83% uploaded nothing new; 30.8% of channels that uploaded 52+ videos made it | Measured |
| Ever reaching milestones | 40.6% of 61M+ channels reach 1,000 subscribers; 7.9% reach 10,000; 1.3% reach 100,000 | Measured |
| Small-channel breakouts (3× own median) | Fitness 27.1% (median 2,400 views); history and documentary 22.5% (6,300); true crime 17.7% (17,100); science and education 15.4% (2,600); tech and AI 13.6% (1,800); business 10.4% (2,200); finance 8.7% (1,200) | Measured (sample size undisclosed) |
| Breakouts beat subscriber counts | 89.7% of breakout videos from channels under 100,000 subscribers drew more views than the channel had subscribers | Measured |
| Creator incomes (US survey) | 48.7% earn under $10,000 a year; 5.7% over $100,000 | Measured |
| Retention targets | About 30% average percentage viewed for 6–9-minute education videos; at least 60% still watching at 30 seconds | Estimate (vidIQ) |
| Shorts dose | About five Shorts a month → long-form views 46% above average; 35+ a month → no lift (Metricool, ~800,000 videos). Mixed channels lead long-only ones in median subscribers in education (+37%) and business (+39%); AIR suggests Shorts at 25–40% of uploads | Measured, correlational |
| Shorts vs long-form per view | Long-form channels earn roughly 60–85× more per view on tracker models (Zack D. Films ~$64,000 on 1.87B views vs Fireship ~$75,000 on 26M and Kurzgesagt ~$89,000 on 45M, over four weeks) | Tracker / my arithmetic |
| TV viewing | YouTube took 15.8% of all US TV viewing in August 2026; living-room screens drove over a third of its Q3 2026 ad revenue; TVs are 45% of UK in-home YouTube viewing; 72% of creator-TV viewers watch 3+ episodes per session; ~40% of views come from videos older than 30 days; attention-to-duration 17.6% vs 26.2% for premium streaming | Measured |
| Video length | A January 2025 algorithm change cut viewing of videos over two hours by more than 90% (Little Dot); a Wendover interview summary puts the sweet spot at 15–20 minutes | Measured / secondary |
| AI answers | YouTube is the most-cited domain in Google's AI Overviews and AI Mode; 69% of cited long-form videos had under 10,000 views; median cited length 8.7 minutes; title lifts: ranked lists 2.49×, a year 1.76×, comparisons 1.71×, plain how-to 1.02× | Measured, correlational |
| Saturation signals | 2,435 "AI Coding" channels indexed by one tracker; RealLifeLore and CaspianReport flat; rSlash −10,000 subscribers in 28 days | Tracker |
| Audience sentiment | 26% of consumers prefer AI creator content (60% in 2023); 74% of US adults say AI use must be disclosed; undisclosed AI (43%) now beats disguised sponsorship (37%) as a reason to distrust a brand | Measured |

#### Enforcement record

| Event | Figure | Type |
|---|---|---|
| January 2026 sweep | 16 AI channels with 35M subscribers and 4.7B views removed (~$10M a year combined) | Press |
| Google research paper | A system that terminated 130,000 synthetic spam channels in 50,000 clusters over six months (platform unnamed; deployment unconfirmed) | Research |
| 2026 casualties | AI Bible-story channel (588,000 subscribers) ~$30,000/month → $0; faceless real-estate exam-prep channel lost $7,500/month; one operator lost 7 of 12 channels in a single review window | Press |
| November–December 2026 wave (BuildTuber tally, Nov 20–Dec 11) | 182 matched channels: **76% faceless, 68% repeated title template**; narrated history documentaries the largest group (16%), fact and list explainers 12%; ~219 of 265 policy replies upheld the decision; 28 of 70 appeals regained monetization; partly-AI channels won 9 of 17 appeals vs 8 of 26 for fully AI; "related channels" appeals won 1, lost 4 | Vendor, biased sample |
| Earlier tally (Cliptude, Nov 16–23) | About 65 public support replies, 33 citing "generic or repetitive" content | Vendor |
| Money lost after appeals | One creator's appeal won in two days but $7,636.82 of finalized earnings stayed removed; another lost $18,277.04 of October earnings | Vendor-compiled |
| Recoveries | Explore With Us (true crime) reinstated within two days; a creator with ALS narrating with an AI recreation of his own voice reinstated in a day | Press / secondary |
| Misfires | Kurzgesagt (human-made, 25.9M subscribers) wrongly flagged as AI slop; one video became its worst performer since 2013 until staff intervened | Press |

### 1.4 What you can expect to earn: the combined forecast

The genre report (Part 3) forecast each channel separately. The table below puts them side by side and adds the newer income lines from the playbooks research (Part 4) and the running costs from the plan (Part 5). It assumes a **Tier-1-heavy English audience** (60%+ US, UK, Canada and Australia). All figures are monthly, before tax; midpoints in brackets.

| Stage and rough timing | Documentary channel | Tutorial channel | Newsletter and other lines | Running costs | Combined income at midpoints |
|---|---|---|---|---|---|
| Build, months 0–9+ (before the Partner Program) | $0 | $10–300 [~$75], affiliate links only | ~$0; beehiiv's median newsletter earns its first dollar after 66 days | ~$120–240 (pipeline $70–180 plus beehiiv $49–59) | ~$75 against ~$180 of costs: **a net cost of roughly $100 a month** |
| Newly monetized, roughly months 9–18 (~1,000–10,000 subscribers) | $60–800 [~$250] | $120–6,000 [~$1,150] (the genre report's "monetized and growing" band) | Newsletter ads: tens of dollars | ~$120–310 | **~$1,400** |
| Growing, year 2 onward (~10,000–100,000 subscribers) | $300–8,000 [~$2,250] | $120–6,000 [~$1,150] | Newsletter: ~$45–180 from ads at 5,000 subscribers, plus sponsor slots bundled with YouTube reads; Boosts $1–2.40 per referred subscriber; podcast and Facebook income unknown | ~$190–320+ | **~$3,500** |
| Established, years 2–4, a small minority (100,000+ subscribers) | $5,000–38,000 [~$14,500] | $6,500–50,000 [~$15,000] | Facebook Creator Fast Track $1,000 a month for 3 months (100,000+ followers elsewhere; $3,000 at 1M); memberships (genre leaders earn low thousands a month on Patreon); licensing deals (terms unpublished) | Small relative to income | **~$29,500+** |

*My arithmetic from Parts 3–5. Assumptions as in Part 3: documentary ads at a $3–8 Tier-1 RPM; sponsors at Kolect's $33–41 per 1,000 average views (tutorials $45.27), zero to two deals a month while growing; tutorial affiliates at $2–15 per 1,000 views (unmeasured conversion). Newsletter: 5,000 subscribers × 45% opens × 4 sends ≈ 9,000 unique opens at an assumed $5–20 per 1,000.*

How to read it:
- **The likely path is the first two rows.** The established row describes outcomes reached by roughly one channel in 77, and only with Tier-1 audiences, fourth-quarter timing and steady sponsor sales at once. At the all-niche median RPM of $2.30, an established documentary channel's ad income would be $2,300–6,900, not the table's top end.
- **Both channels won't progress together.** The tutorial channel earns before monetization through affiliates; the documentary channel usually reaches the Partner Program first because its videos draw more views. Each channel must clear the 8,000-hour bar on its own.
- **The tutorial figures may be optimistic on ads.** Tracker models of tutorial channels imply ad RPMs of only about $1–3, below the $2–6 used in Part 3; affiliate conversion for faceless tutorials has never been disclosed.
- **India-heavy audiences earn roughly one-fifth to one-tenth** of each figure: about $10–150 newly monetized, $50–1,500 growing and $1,000–7,500 established for the documentary channel.
- **Timing works against a December launch:** January RPMs run about a third below November's, and the first monetized months will likely fall in the second half of 2027.
- **Every line can fall to zero overnight** if the channel is demonetized, and payments can be held for up to 90 days during a review. The newsletter, affiliate and sponsor lines keep flowing when ads stop.
- **Selling later:** YouTube channels listed at 1.0–2.3× annual net profit on Empire Flippers (November 2026); Flippa reports a realized 2026 average of 1.26× annual profit (about 15× monthly), so a channel netting $2,000 a month would sell for about $30,000. Ownership can change only on Brand Account channels, AdSense doesn't transfer, and Tubefilter considers channel sales a breach of YouTube's terms.

**For comparison, the general faceless market (Part 2):** year one $0 for most; newly monetized $50–300 (first month typically $88); established $2,000–10,000 on 1–3M long-form views; top verified portfolio $40,000–60,000 on ~60M views across five channels. Per million monthly views: YouTube long-form ~$2,000–6,000 Tier-1 (~$150–500 India-heavy); Shorts ~$50–330 (~$8–30); TikTok ~$400–1,000 (not available to India-based creators); Facebook Reels ~$20–200, highly uncertain.

### 1.5 How the conclusions changed along the way

Later work refined or overturned some earlier conclusions. Where the documents in Parts 2–5 disagree, the right-hand column is the current position; Parts 2–4 carry short update notes at the affected passages.

| Topic | Earlier position | Current position | What changed it |
|---|---|---|---|
| Upload volume | Genre report: two documentaries a month at 15 hours a week. Plan (December 14): 2–3 documentaries a week at 10 hours; three a week as the ceiling; volume listed as a revenue lever | One documentary and one tutorial a week; two of each is the ceiling; volume treated as a risk | Playbooks: high-volume channels flat or shrinking (Logically Answered, Wall Street Millennial); 68% of demonetized channels in the vendor tally used repeated title templates; Metricool finds no Shorts lift at 35+ a month |
| Primary format at 5 hours a week | Genre report: make tutorials primary and documentaries a monthly experiment | Documentaries stay primary at any budget | The pipeline cuts your time per documentary from 12–20 hours to about 1.25–1.5 |
| Documentary length | Genre report: 10–15 minutes. Plan (December 14): 10–14 minutes | 10–20 minutes, set by the story; never padded | TV viewing data; a 15–20-minute sweet spot in one interview summary; Little Dot's finding that very long videos lost over 90% of viewing |
| Shorts | Genre report: two or three 60–90-second clips per documentary. Plan (December 14): 2–3 Shorts of 45–90 seconds per long video | 1–2 a week, linked to the long video; YouTube cut 30–60 seconds; TikTok/Facebook cut 61–90 seconds | Metricool's dose data; YouTube's Related-video guidance; the Content ID block on Shorts over a minute; TikTok pays only for videos of a minute or more |
| Narration | Genre report: your own voice, a clone of it, or a disclosed licensed AI voice. Plan (December 14): three options including one stock voice | A clone of your own voice by default; your recording as fallback; the stock voice dropped; sponsor reads always in your real voice | Audience attachment to one narrator; ADOPTER's contract limits on AI voices; Google's 12% conversion figure; the ALS reinstatement case |
| Your time per documentary | Genre report: 12–20 hours by hand. Plan (December 14): 1–1.25 hours | About 1.25–1.5 hours, plus 2–3 hours a week of newsletter, mirrors and memo | Originality ledger, "what we cut" memo, Shorts links and the owned outputs added on December 19 |
| Cost | Plan (December 14): $12–30 per documentary; $65–160 a month | $13–34 per documentary; $70–180 a month plus $49–59 for beehiiv | Longer scripts, more drafting work, the newsletter platform |
| Non-ad income | Monetization report: fan funding weak, digital products only for skill channels, newsletters not covered | Newsletter from launch, written guides with templates, podcast after ~20 videos, membership and licensing at traction | Playbooks: every faceless leader is adding an email list; beehiiv's ad network has no subscriber minimum; Spotify's Partner Program; Little Dot's licensing deal |
| Cross-posting | Monetization report: cross-posting your own clean files is allowed. Plan (December 14): optional Facebook and TikTok via API | Facebook is the main long-form mirror; LinkedIn for tutorials; TikTok needs an audit, an audited scheduler or manual uploads; review every mirror after 90 days | Playbooks: Facebook pays for long horizontal video; TikTok's unaudited apps post privately and for at most five users a day; Two Minute Papers' mirroring gained nothing |
| AI disclosure | Plan (December 14): YouTube's synthetic-media flag only | A disclosure module for every platform: YouTube flag, TikTok `is_aigc`, Meta's AI label, Apple Podcasts' AI-voice disclosure, a profile line | Instagram's December 2, 2026 enforcement; Apple's podcast rules; Remotion re-renders stripping C2PA data |
| Tutorial strategy | Genre report: secondary format with affiliates; drift detector in the plan | Faceless AI-tool tutorial leaders are rare; every tutorial needs an original test; numbered series and course compilations; capped launch comparisons; a fixed response when a tutorial goes out of date | Playbooks: the Notion, Canva, Midjourney and n8n leaders all show a presenter; YouTube's July 2026 remarks on generic tutorials |
| Titles | Plan (December 14): ten candidates scored on click-through; three in the A/B test | Rotating title shapes, a title-pattern check against the last 30 titles, an alarm-word linter; scored on watch time too | Test & Compare picks winners by watch time; the vendor tally's 68% repeated-template finding |
| November 2026 demonetization wave | Genre report: about 65 public replies (Cliptude), unconfirmed by major outlets | A larger vendor tally (BuildTuber, 182 channels); still not acknowledged by YouTube; no business or tech documentary channel publicly hit, but narrated history documentaries were the largest group | Playbooks research |
| Shorts vs long-form pay | Monetization report: 11,000–26,000 Shorts views equal 1,000 long-form views (Shorts at 3–14% of long-form RPM) | Same direction, larger gap on tracker models: long-form channels earn roughly 60–85× more per view | Different methods: panel RPMs vs tracker revenue models of whole channels. Either way, Shorts are not income |
| Channel resale | Monetization report: Flippa realized 1.26× annual profit | Also Empire Flippers listings at 1.0–2.3×; a Brand Account is required for any transfer | Playbooks research |
| Sora shutdown dates | Plan: app closed April 2026, API September 2026. Playbooks: "discontinued in March 2026" | Announced March 24, 2026; app closed April 26; API closed September 24 | The sources describe different steps of the same shutdown |
| Facebook pay estimates | Monetization report: Reels $0.02–0.20 up to $1–3 per 1,000 views | Long-form estimates $0.50–8 per 1,000; all too wide to plan on | Different formats and sources |
| 3D visuals | Plan (December 19): 2D Remotion components, stock footage and AI-generated clips only | 3D scenes in Remotion from Phase 2; Blender templates for 3–6 signature shots per video from Phase 5, fed by a settings file per shot; AI-generated video expected to shrink as 3D replaces it | December 20 discussion: owned, data-accurate visuals are cheaper than AI video and harder to confuse with templated channels. Fern's studio-scale 3D remains out of reach; this is a template library, not bespoke animation |
| House visual style | Plan: "a visual style of its own", not specified | Two mocked-up candidates: Paper desk (warm tabletop of paper models; recommended for documentaries) and Drafting table (blueprint line art; cheaper 3D, and a possible frame for tutorials). Either way: one accent colour per frame, stylized models only, TV-readable labels | December 20 style mockups (seven frames per style, invented company) |

### 1.6 Who's who: every channel and operator studied

Figures are as of mid-December 2026 and mostly tracker models; see section 1.11 for how far to trust them.

#### Business and technology documentaries (the main format's competitors)

| Channel | How it's made | Key figures | What it teaches |
|---|---|---|---|
| Fern | ~60 employees and freelancers; ~30 projects in parallel; 2–4 months of animation and sound per film; editor-in-chief and fact-checking team; relaunched July 2023 | 2.3M subscribers (March 2025) → 5.77M (December 2026); +70,000 subscribers and 40.3M views in the 28 days to December 14; 4 uploads in 28 days; 500–1,000 labor hours per film; sponsors on ~83% of uploads; "Mapping the Trump Shooting" 22M+ views; launching a newsletter; kept its original narrator | The genre's one clear post-2023 breakout is a studio. Its 3D look is out of reach for a solo operator and is now sold as "Fern-style" AI workflows |
| Modern MBA | One person; "2–4 week process that takes hundreds of hours"; works from financial statements | ~859,000 subscribers; ~794,000 average views across 85 videos; +13,000 subscribers on 1 upload in 28 days; tracker $4,500–17,000 a month; "Fried Chicken Wars: The Fall of KFC in America" 3.53M; optional Patreon; calls ad revenue "poor" | Original analysis from primary documents → the plan's "one computed insight" rule |
| Asianometry | Solo; reads the biggest textbook on a topic and ~30 papers; scripts everything; builds charts while writing | Nearly 1M subscribers; 7 uploads in 28 days; monthly views +84% in a year; "Why the Soviet Computer Failed" 4.17M; "The Tragedy of Compaq" 1.61M; Patreon ~$3,464 a month (older figure); almost no sponsors; audio and transcripts inside Stratechery Plus | Depth compounds; sponsorship has to be sold, it doesn't arrive with size |
| How Money Works | Former investment banker narrates; editing outsourced; wrote in "protected hours" while banking | Flat subscribers on 6.4M views in 28 days; sponsors on ~85% of uploads; daily newsletter *Compounded Daily*; media kit claims 1.3M views per video, ~54% Tier-1; turns down crypto sponsors at 2–3× his rate; viewer pushback when a writer voiced the sister channel; "It Turns Out Layoffs Have Consequences" 2.35M in ~2.4 days | Narrator attachment; sponsor slot in the first 30%; a newsletter "could be easier to sell than a YouTube channel" |
| Wendover Productions | Writing team; biweekly for ~11 years | Flat subscribers on 4.4M views in 28 days; sponsors on ~85%; creator part-owns Nebula; "How Airlines Quietly Became Banks" 7.37M; says his predictions are right only "about 70%" of the time | Hidden-mechanism stories travel; even experts miss often, so test |
| Company Man | Stock photos and simple logo animations | Flat subscribers on 2.5–6.4M views (same window as peers); "The Decline of Pizza Hut...What Happened?" 4.42M; KFC sequel 3.94M | Visual novelty isn't what drives views; the decline engine works, but a repeated title template is an enforcement risk |
| ColdFusion | Tech and business documentaries | "How to Lie Your Way to $34 Billion [Nikola Motors Fraud]" 6.4M; "Volkswagen is in Serious Crisis" 1.49M in ~13 days; sponsors on about half; got a channel to remove 12 videos narrated with an AI copy of his voice | Fraud-with-a-number and news-pegged engines; voice theft is real |
| Economics Explained | Explainer channel | Sponsors on about half of uploads; Patreon ~$1,589 a month (older figure) | Patreon is a top-up |
| Logically Answered | High-volume stock-footage narration | 16 uploads in 28 days; monthly subscriber gains fell from 15,000–35,000 (mid-2025) to almost nothing; monthly views 1.58M and falling; trackers disagree: $1,470 vs $11,000 a month | Volume doesn't compound; tracker estimates are unreliable |
| Wall Street Millennial | ~150 videos a year; charts and filings | 988 videos since 2020; 366,000–373,000 subscribers all year; +1,000 in 28 days | Volume without breakout stays flat |
| MagnatesMedia | Dormant since early 2025 | Monthly views fell from 5.08M to 458,000 (−91%) within 19 months of the last tracked upload; creator now sells a YouTube course; said Business Casual filed three copyright strikes over "a couple of seconds of similar footage" (secondhand) | Going dark is expensive; look-alike channels fight |
| PolyMatter | Explainers | Monthly views 580,000 (May 2026) → 111,000 (November), four months after its last upload | News-heavy catalogs decay fast |
| Business Casual | ~90% evergreen; average length near 11 minutes | ~1.1M views per video across 91 videos | Evergreen catalogs keep earning |
| Aperture | 12 uploads a month | Most-viewed video is an "(Extended)" cut with 7.22M views | Longer cuts can work, especially on TV |
| Moon, ColdFusion, Economics Explained, How Money Works, Aperture | The "next tier" of momentum behind Fern among 17 channels checked | — | The field is concentrated |
| AI-native news and futurism channels | Narration methods unconfirmed | 150,000–560,000 subscribers | No AI-narrated business documentary channel launched since 2023 was verified at scale: the slot is open but unproven |
| Genre leaders (Company Man, Modern MBA, How Money Works) | — | Average roughly 650,000–900,000 views per video; being "second or fourth to a story is normal" | Business stories tolerate lateness |

#### History, geography and story channels

| Channel | Format | Key figures | What it teaches |
|---|---|---|---|
| LEMMiNO | Solo, meticulous documentaries | 1.2–2.7M views a month without a single 2026 upload; a ~50,000-word first draft on the JFK assassination narrowed to one building; 1,331 paying patrons | Scope discipline → the "what we cut" memo; evergreen catalogs |
| Kings and Generals | History | Tracker ~$25,000 a month in ads; Patreon $3,000–16,000; implied RPM ~$2.20–3.80 | The biggest faceless incomes took 5–10 years |
| RealLifeLore, CaspianReport | Geography and geopolitics | Zero net subscribers in the 28 days to December 13, 2026 | Incumbents in these niches are flat |
| rSlash | Reddit-story narration | Lost 10,000 subscribers in 28 days | Reddit narration is declining and hits the reused-content rule |
| Mr. Nightmare | Horror narration | $25,000–91,000 a month depending on the tracker | Trackers disagree widely |
| The People Profiles | Biographical documentaries | Little Dot Studios placed an "initial order of 60 feature documentaries" | Licensing is a year-two route |
| Kurzgesagt | Human-made animation | 25.9M subscribers; vidIQ models ~$89,000 on 45M views in four weeks; wrongly flagged as AI slop | Classifiers misfire; small channels have no direct line to YouTube |
| Explore With Us | True-crime network | Demonetized under repetitive-content rules, reinstated within two days | Clearly authored channels recover |
| Creator with ALS | Narrates with an AI recreation of his own voice | Removed from the Partner Program, reinstated a day later with an apology (secondary source) | A clone of your own voice isn't the problem |
| Doctor NOS | 1.7M subscribers | "The people who do the same content as me without their face in it, most of them are getting demonetised" | Pattern detection catches human faceless creators too |
| Hindi moral-story channel | 89% Indian audience | ~$0.39 per 1,000 views; about $36 in a month despite a 650,000-view video | Indian-language story channels barely earn |
| India-run English explainers | ~40% US viewers | $2.63–5.10 per 1,000 views | Tier-1 targeting works from India |

#### AI-volume operators and enforcement casualties

| Operator or channel | Format | Key figures | What it teaches |
|---|---|---|---|
| Adavia Davis (Boring History and four other channels) | Six-hour AI-narrated "history to sleep to"; Claude for scripts and visuals, ElevenLabs voice, his partner's TubeGen pipeline | ~2M views a day (~60M a month); says $40,000–60,000 a month; Fortune estimated ~$700,000 a year gross from payout records, against ~$6,500 a month in costs; as little as $60 per video; blended RPM ~$0.65–1.00; copycats arrived within days; predicts media companies will push individuals out of AI long-form by about 2027 | The verified ceiling runs on volume at low rates, and the format is now crowded |
| Sleepless Historian | AI sleep history | 720,000 subscribers; shown as "Not monetized" on vidIQ on December 13, 2026 (reason unknown) | The crowded AI format is fragile |
| Bandar Apna Dost | Indian realistic-monkey melodramas | 2.07B views, the most of any AI-slop channel; Kapwing estimated $4.25M a year (₹38 crore); if mostly Indian Shorts views, closer to ~$17,000 | Headline estimates are ceilings, not facts |
| FUNTASTIC YT | AI kittens, run by a Filipino student | ~600,000 subscribers; "good money" per NPR; a $9,000 month claimed elsewhere is not in NPR's text | Treat viral earnings claims with care |
| AI Bible-story channel | AI religious stories | 588,000 subscribers; ~$30,000 a month before the whole channel was demonetized in 2026 | Enforcement takes the whole channel |
| Faceless real-estate exam-prep channel | Exam prep | Lost $7,500 a month in the same sweep | Even useful niches are hit when templated |
| Operator with 12 AI-assisted channels | Portfolio | 7 lost monetization in one review window | Multi-channel risk is correlated |
| Screen Culture and KH Studio | Fake AI movie trailers | 1B+ views; terminated December 2025 | Fan-IP and misleading metadata get terminated |
| True Crime Case Files | Fabricated true crime | Terminated in 2025 | Fabrication ends channels |
| Practitioner's fully automated Shorts channel | AI Shorts | 42 Shorts → 1,609 views, 5 subscribers, $0 (source page unconfirmed) | Automation alone doesn't produce reach |

#### Short-form

| Channel | Format | Key figures | What it teaches |
|---|---|---|---|
| Zack D. Films | 3D-animated fact Shorts | ~30M subscribers, 85B views; 136 videos in 28 days; pays contract animators $1,000 per 20–45-second clip, 40 a week (~$40,000 a week); vidIQ models ~$64,000 on 1.87B views in four weeks; "How Stitches Work" (31 seconds) ~253M views; "Toyota's $2,300,000,000 Mistake" 10.69M; "The Pepsi Contest That Killed 5 People" 12.62M | Short-form scale is bought with human labor; business-disaster stories work as Shorts; Shorts pay little per view |

#### Tech education and tutorials (the second format's competitors)

| Channel | Format | Key figures | What it teaches |
|---|---|---|---|
| Fireship | Mostly long-form, faceless | vidIQ models ~$75,000 on 26M views in four weeks; Fireship Pro $495 a year; promotes the Bytes newsletter (200,000+ developers) | Long-form value per view; products and newsletters |
| ByteByteGo | Animated system diagrams | ~399,000 average views per video; newsletter 1.35M subscribers, 35%+ open rate, 75% sponsor renewal | When the visuals are the product, faceless works; the newsletter is the business |
| Core Dumped | Animated computer science | 518,000 subscribers from 54 videos since December 2023 | Quality beats volume |
| AI Explained | Long-form analysis with papers and system cards on screen | 462,000 subscribers from 166 videos; median length ~31 minutes; mirrors videos as an audio podcast | Podcast mirror precedent |
| Two Minute Papers | Research explainers | Covers research slowly on purpose; occasional Instagram posts gained no followers in 90 days | Mirroring without a plan gains nothing |
| bycloud | AI explainers | Confirmed faceless | — |
| Net Ninja | Course library, numbered series | Top video "Claude Code Tutorial #1 - Introduction & Setup" 1.59M; Net Ninja Pro $9 a month or $79 a year for early access to every free course | Numbered series; an early-access membership |
| Simon Sez IT | Course library; expert title cards | 3.5-, 5- and 12-hour "complete course" uploads with 1.6–2.16M views each; $30 a month or $240 a year, plus team plans | Complete-course compilations |
| ExcelIsFun | Records the software itself | — | The screen is the product |
| WorldofAI | AI news at volume | 1,308 videos at ~31,000 views each; none above 404,000 | Volume has a ceiling |
| TheAIGRID | Daily AI news, alarm titles | A launch-day Gemini breakdown was a 75× outlier; titles such as "Just Crossed a TERRIFYING Line" | Speed pays only with a daily cadence and hype |
| AI Search | AI news | 703,000 subscribers; a launch roundup drew 280,900 views in 20 hours; tracker ads $3,000–11,000 a month | — |
| "GPT-6.3 Astra" launch pile-up | — | WorldofAI posted December 11, TheAIGRID December 12, AI Search December 13, Fireship December 14 | A pipeline with checkpoints can't win the first hours; aim to be second but best |
| Skill Leap AI, Teacher's Tech, Code With Antonio | Presenter-led tutorials | +0.9%, +0.6% ("decelerating") and −0.1% in 30 days | Generic tool tutorials are saturating |
| Howfinity | Now presenter-led; HubSpot Media branding | A written guide for every video, 82 so far | Written guide per video |
| Nate Herk | Presenter-led n8n tutorials | Free community of 491,000 members with 100+ downloadable templates | Templates as lead magnets |
| Leon van Zyl, Future Tech Pilot, Tao Prompts | Presenter-led | — | Faceless AI-tool tutorial leaders are rare |
| Teacher's Tech sponsor integration | Hostinger as the "live site" step of a Claude Code build | — | Make the sponsor a step in the workflow |
| Higgsfield demos (August 2026) | Near-simultaneous, uniformly positive, unlabeled demos by several filmmaking YouTubers | Viewers read it as a coordinated paid push | Disclose, and show failures |
| 38,000-subscriber AI-tools channel | Faceless | $9,400 affiliates, $5,600 ads, $2,000 sponsors in one period (unverified vendor case) | Affiliates can outearn ads on tool content |

#### Owned media, buyers and exits

| Business | What it is | Key figures | What it teaches |
|---|---|---|---|
| AI Central | Newsletter run on a "six-stage, AI-assisted pipeline" (Claude Code, Notion, n8n) with human editors | Reports $150,000+ from beehiiv's Ad Network (self-reported case study) | The closest precedent for this pipeline's newsletter |
| Futurepedia | Tool directory, newsletter, YouTube channels and courses | Joined HubSpot Media in April 2026 | Buyers acquire multi-asset brands |
| Mindstream | AI newsletter | Acquired by HubSpot Media | Newsletters are saleable assets |
| Little Dot Studios | Aggregator | 135+ digital channels; licenses 27,000+ hours | Licensing buyer for the back catalog |
| Nebula | Creator-owned streamer | 50/50 profit split by watch time; admits creators only when it approaches them | Unrealistic for a new AI-narrated channel |

### 1.7 Twenty lessons, distilled

1. **Depth beats volume.** The one big breakout is a studio spending 500–1,000 hours per film; the high-volume channels are flat.
2. **Going quiet is what really costs.** MagnatesMedia lost 91% of monthly views within 19 months; keep a buffer of 2–3 finished videos.
3. **Audiences attach to one narrator.** Use your own voice or a clone of it, consistently.
4. **Sponsors, not AdSense, pay the genre's leaders,** and they must be sold: Asianometry has almost none at nearly 1M subscribers.
5. **Three topic engines produce the breakouts:** brands in decline, frauds with a dollar figure, and news-pegged explainers. Mostly evergreen, with about one news peg per two or three evergreen stories.
6. **Packaging must be honest:** Test & Compare picks by watch time, and the thumbnail's promise must be paid off in the first 5–10 seconds.
7. **Rotate title shapes;** a repeated template was common to 68% of channels in the vendor tally of demonetizations.
8. **Write for the TV:** spoken signposts, chapters, large chart labels. YouTube is 15.8% of US TV viewing.
9. **Data journalism is the defensible look:** self-built charts, highlighted filings, maps and timelines, with no photoreal AI people.
10. **Faceless tutorials work only where the screen is the product,** and every one needs an original result.
11. **Numbered series and complete courses compound;** launch-speed races don't, unless you post daily with hype.
12. **Keep tutorials current in a fixed order:** fix the description, pin a comment, trim in Studio, and only then re-record.
13. **Shorts are a funnel:** few, linked, under a minute on YouTube, a minute or more on TikTok.
14. **Mirror selectively:** Facebook for long video, LinkedIn for tutorials; drop what doesn't pay back in 90 days.
15. **Your country of residence decides which payouts you can receive,** more than your audience's country does.
16. **Disclose AI everywhere;** unlabeled realistic AI loses reach on Instagram, and Apple requires podcast disclosure.
17. **Own an email list from the start;** every faceless leader is adding one.
18. **The narration already exists, so a podcast edition is nearly free.**
19. **Prevention beats appeals:** a small channel has no direct line to YouTube, and won appeals don't always return the money.
20. **What sells is a multi-asset brand,** not a lone channel.

### 1.8 Every platform and income channel in one table

| Channel | What pays (December 2026) | Gate | Rate or terms | India-based creator? | Automation | Our use |
|---|---|---|---|---|---|---|
| YouTube long-form | Ads; sponsors; affiliates; memberships | Partner Program (8,000 hours for new applicants from February 1, 2027) | ~$2.30 median RPM; $3–8 planning band for Tier-1 documentaries | Yes | Data API (uploads, thumbnails, captions); some settings Studio-only | Core |
| YouTube Shorts | Revenue pool | 10M Shorts views in trailing 90 days from February 2027 | ~$0.03–0.33 per 1,000 | Yes | Data API | Funnel, 1–2 a week |
| YouTube Shopping | Retailer commissions | 500 subscribers (India program) | ~15% median; paid 60–120 days later | Yes, with Flipkart and Myntra | — | Optional |
| Facebook | Content Monetization (Reels, longer videos, photo and text posts); Creator Fast Track | Invite-only (register interest); Fast Track from 100,000 followers elsewhere | Unpublished; estimates $0.02–3 (Reels) and $0.50–8 (long-form) per 1,000; Fast Track $1,000/month for 3 months ($3,000 at 1M); Meta paid ~$3B to creators in 2025 | Reportedly yes (~70 countries); India-audience rates ~₹0.50–3 per 1,000 | Graph API without App Review for your own Page; 30 Reels a day | Main mirror for documentaries |
| Instagram | Invite-only Reels bonuses (US, Japan, South Korea); "Features" deals of $50,000–500,000 for selected creators | Selection | ~$0 for nearly all accounts | Effectively no | Graph API, 100 posts a day | Optional teasers |
| TikTok | Creator Rewards | 10,000 followers; 100,000 views in 30 days; videos of 1 minute+; 18+; creator living in the US, UK, Germany, France, Japan, South Korea, Brazil or Mexico | ~$0.40–1.00 per 1,000 qualified views | No (and TikTok is blocked in India) | Unaudited apps post privately, for at most 5 users a day | Only after choosing a route |
| X | Original Content Rewards | Premium; 500 verified followers; 500,000 verified impressions in 90 days | ~$1.23 per 1,000 verified impressions (one disclosure) to $8–12 per million (estimate); paid biweekly, $30 minimum | Unconfirmed | $0.015 per API post; $0.20 with a link | Optional, links in profile |
| LinkedIn | BrandLink ad share for selected creators | Invite or sales-led | Undisclosed; video watch time +36% in early 2026 | — | Videos API, 3 seconds to 30 minutes | Tutorial mirror |
| Snapchat | Ads in Spotlight videos over 1 minute | Invite from 50,000 followers, 25+ posts a month, 1M Spotlight views in 28 days | Unpublished | Unconfirmed | Through vendors | Later, if ever |
| Rumble | Up to 90% of eligible ads (from November 1, 2026) | Invite; 10 Rumble Studio uploads every 30 days | — | — | No public upload API found | Only if invited |
| Pinterest, Threads, Reddit | No per-view pay | — | $0 | — | Pinterest trial Pins private; Threads 250 posts a day; Reddit self-service API closed November 11, 2025 | Skip automated Reddit |
| beehiiv newsletter | Ad Network per unique open or click; Boosts; paid subscriptions | Any paid plan | Boosts ~$1–2.40 per referred subscriber (SparkLoop $1–5); 0% fee on paid subscriptions; network pays $1M+ a month in total | Needs Stripe Express payouts in your country | Check whether the API can create posts on your plan | From launch |
| Substack | Paid subscriptions | — | 10% fee; ~3% median free-to-paid conversion | — | — | Alternative |
| Spotify Partner Program | 50% of Spotify-sold ads plus a share of Premium video viewing | 3 episodes; 1,000 engaged listeners; 2,000 hours in 30 days (from January 7, 2026); legal address in one of 56 markets | No per-play rate published | No (India not among the markets) | Through a podcast host | After ~20 videos |
| Apple Podcasts | Your own ads; subscriptions | AI voices must be disclosed in each episode's audio and metadata | Subscriptions pay 70%, then 85%; can't charge for content free elsewhere at the same time | — | Through a podcast host | Distribute, with disclosure |
| Patreon or memberships | Fan payments | — | 0.005–2.5% of an outside audience converts; Patreon takes 10% from new creators; YouTube memberships pay 70% | Yes | — | Useful extras only, at 20,000–50,000+ subscribers |
| Medium | Paying members' reading time | AI-written work barred from the paywall | — | — | — | Skip for income |
| Nebula | 50/50 profit split | Invitation | — | — | — | Unrealistic |
| Little Dot, Tubi for Creators, Boclips | Acquisition, revenue share or non-exclusive licence | Library size; proof of rights | Unpublished; Boclips pays quarterly royalties | — | Clean versions rendered by the pipeline | Pitch after 40–60 documentaries |
| Own FAST channel | 35–50% of its ad revenue | 100+ hours of programming | — | — | — | Skip |
| AI-training licensing | ~$33–95 per hour through brokers; one creator got $33,000 for ~1,000 hours | Owned, real-world footage | — | — | — | Skip |
| Stock marketplaces | Royalties; Shutterstock's standard royalty drops to 15% in 2027 | AI content rejected | — | — | — | Skip |
| Kindle Direct Publishing | Ebook royalties; Virtual Voice audiobooks 40% (US beta) | Disclose AI-generated text to Amazon | — | — | — | Optional casebooks |
| Moj, ShareChat | Gifts and creator funds | — | Blog estimates ₹5,000–50,000 a month for active creators | Yes | — | Not part of this plan |

### 1.9 Key dates

| Date | Event |
|---|---|
| 2020 | India bans TikTok, erasing creators' main income overnight (still blocked; confirmed February 2, 2026) |
| July 15, 2025 | YouTube's "repetitious content" rule becomes "inauthentic content"; Meta strips monetization from repeat reposters days earlier |
| November 11, 2025 | Reddit closes self-service API access |
| December 2025 | Screen Culture and KH Studio terminated; more than 1M channels a day use YouTube's AI creation tools |
| January 2026 | 16 AI channels (35M subscribers, 4.7B views) removed; January 7, Spotify's new Partner Program thresholds; January 16, relaxed ad rules for non-graphic discussion of sensitive topics; January 22, a new US joint venture takes over TikTok |
| February 4, 2026 | YouTube auto-dubbing opens to all creators in 27 languages |
| March 2026 | March 2, US Supreme Court declines *Thaler v. Perlmutter* (raw AI output not copyrightable); Meta tightens originality rules and launches Creator Fast Track; YouTube tests an "AI slop" viewer pop-up; March 24, OpenAI announces the end of Sora |
| April 2026 | April 7, Veo 3.1 Lite launches at $0.05/second; April 14, Amazon US stops paying on paid-ad referrals; April 26, Sora app closes; April 30, Instagram applies its original-content test to recommendations; 200+ organizations ask YouTube to bar AI from YouTube Kids; Futurepedia joins HubSpot Media |
| May 2026 | YouTube likeness detection opens to all creators 18+ |
| June 2026 | YouTube uploads get their own API quota of 100 a day; the NO FAKES Act passes the Senate Judiciary Committee (stalled in October) |
| July 13 and 20, 2026 | YouTube rewords the inauthentic-content policy into three categories; its trust and safety head says generic tutorials can count as generic |
| August 2026 | August 2, EU AI Act transparency duties take effect; YouTube reaches 15.8% of US TV viewing; public views now counted the moment a video starts; Higgsfield sponsorship backlash |
| September 2026 | September 24, Sora API closes; September 29, India's ASCI publishes final AI-labelling guidelines (effective about three months later); X launches Original Content Rewards |
| October 2026 | October 1, Shorts recommendations shift toward original content; October 8, SEBI's Common Advertisement Code (creators over 500,000 followers count as "celebrities"; AI avatars covered) |
| November 2026 | November 1, Rumble raises its partner share to 90%; November 2, unverified API projects' uploads no longer forced private; November 16, `hasPaidProductPlacement` loses its default and the demonetization wave begins; November 25, an AI music channel demonetized for "off-putting content" |
| December 2026 | December 2, Instagram removes unlabeled realistic AI content from recommendations; December 4, YouTube excludes fully AI music from Premium and Music payouts; December 9, Tidal bans fully AI recordings; December 19, this plan revised; December 20, 3D visuals with Remotion and Blender added to the plan and two house styles mocked up |
| About January 2027 | ASCI's AI labels on AI-voiced or virtual-presenter ads take effect in India |
| January 31, 2027 | Existing Partner Program members must accept updated terms in Studio |
| February 1, 2027 | New applicants need 8,000 watch hours or 20M Shorts views; Shorts pool floor of 10M views in 90 days; activity rule begins |
| 2027 | Shutterstock's standard contributor royalty falls to 15% |

### 1.10 What to do, in order

**Before launch (Phase 0, about a week)**
1. Decide where you legally live and bank, and check TikTok, Spotify and Stripe eligibility against it.
2. Create the documentary and tutorial channels, phone-verify both and put both under Brand Accounts.
3. Set up the Google Cloud project and OAuth client, Claude access (`ant auth login` or an API key), and ElevenLabs.
4. Record the session for your voice clone.
5. Write the channel bible: positioning and series, house visual style (Paper desk or Drafting table; see Part 5, stage 6), story structures, title shapes, banned phrases and alarm words, disclosure lines, policy rules.
6. Seed 50–150 competitor channels; list 50+ video ideas and confirm with an outlier tool that small channels in the format repeatedly beat their own medians; note recurring sponsors in competitors' descriptions.
7. Create the beehiiv publication, companion site, Facebook Page with a Meta developer app, and a LinkedIn page; register interest in Facebook's Content Monetization.

**Build (weeks 1–11, part-time with Claude Code)**
- Weeks 1–3: the script factory. Publish the first documentaries, assembled by hand from its scripts.
- Weeks 3–6: the video factory (visuals including 3D scenes in Remotion, license ledger, voice, rendering, QA).
- Weeks 6–8: publishing, Shorts linking, disclosure, the Facebook mirror, newsletter, written guides, analytics, appeal kit.
- Weeks 8–11: the tutorial factory with original tests, templates and the LinkedIn mirror.

**Test (the first 12–20 videos, about three to five months)**
- Judge on click-through rate, average view duration and whether any video reaches 3× your own median, not on subscribers.
- Measure the AI narration: retention traced to sentences, returning viewers, sponsor response.
- Pivot within the niche (angle, format, sub-topic) before abandoning it; no study shows switching niches beats persisting.

**Decision gate after about 20 videos**
- If retention and fact checks hold: add the podcast edition, TV and course compilations, launch comparisons, the monthly fast lane, a TikTok route and Blender templates for signature shots.
- If the clone loses viewers: record the narration yourself.
- Review each mirror at 90 days and drop any that doesn't pay back.

**Milestones**
- February 1, 2027: the 8,000-hour bar applies to any channel not yet in the Partner Program.
- About 10,000 subscribers: build a sponsor prospect list from competitors' descriptions and a media kit from your analytics.
- About 50,000–100,000 subscribers: regular sponsorships read in your own voice; a membership with useful extras.
- 100,000 YouTube subscribers: apply to Facebook Creator Fast Track.
- 40–60 documentaries: pitch aggregators for licensing, limited by time window or to FAST channels.

### 1.11 How much to trust each number

- **Official platform rules** (thresholds, API behavior, policy wording) are the most reliable, but they change often; several changed during this research. Re-check before building.
- **Measured panels** are real but narrow. AIR's niche RPMs come from 300 channels, and its finance median rests on only three. Returbe didn't disclose its sample size or category definitions. Metricool and AIR's Shorts studies are correlational.
- **Tracker models** (vidIQ channel pages, OutlierKit, Social Blade) are estimates that can disagree by up to 7× on the same channel. Most channel revenue figures in this document are tracker models. Treat them as orders of magnitude.
- **Vendor and self-reported figures** need discounting. BuildTuber sells AI video tools, and its tally counts only creators who complained publicly. Kolect's sponsor sample is creator-led US and European channels, so faceless and India-audience channels should expect the bottom of its ranges. Kapwing sells AI video tools. AI Central's $150,000 is a self-reported case study. Most "$5,000–10,000 a month faceless" claims come from tool or course sellers.
- **Secondhand and AI-summary sources** were used in a few places and are labeled where they appear: Fern's production details, the Wendover interview, the "Fern-style" tutorial, the ALS reinstatement case and MagnatesMedia's copyright strikes.
- **My arithmetic** (total revenue per 1,000 views, stage forecasts, watch-hour math, newsletter income, the 60–85× Shorts ratio, pipeline costs and time) is only as good as its stated assumptions.
- **Research limits.** Usage limits and a shared web-search budget cut parts of the fourth research round short. In two notes, small source-attribution fixes were left unfinished (section 2 of the platforms note, and a few claims in the short-form note), and the final verification pass of the operations note was interrupted. The reports flag the affected claims.
- **Dates.** Everything reflects December 13–19, 2026.

### 1.12 Open questions the first 20 videos must answer

1. Can an AI-narrated business documentary hold viewers the way human narrators do? Nobody has published this.
2. Does framing business subjects as history combine history's breakout odds with business sponsors' budgets? No dataset tests it.
3. How do faceless tutorials convert on affiliate links? No faceless tutorial channel has disclosed its affiliate earnings.
4. How often do Shorts viewers go on to watch the long video? AIR concedes nobody has measured it.
5. What does Facebook actually pay a faceless long-form page? Rates are private and estimates span 16×.
6. How much search and AI-answer traffic do written guide pages bring? No channel has reported it.
7. What will a podcast edition earn once it qualifies? Spotify publishes no per-play rate.
8. Will business and tech documentaries be swept up in future enforcement waves? None has been reported so far, but narrated history documentaries were the largest group in the latest tally.
9. How long does TikTok's API audit take? No timeline is published.
10. What RPM does this channel's actual audience mix produce? Measure it rather than assume it.

### 1.13 Glossary

| Term | Meaning |
|---|---|
| A/B test, Test & Compare | YouTube's built-in test of up to three titles and thumbnails; picks the winner by watch time |
| Appeal kit | The pipeline's package of your edits, approvals, sources, license records and monthly data exports, for demonetization appeals |
| Auto-dubbing | YouTube's automatic translation of a video's audio into other languages |
| beehiiv Ad Network, Boosts | beehiiv's newsletter ad marketplace (pays per open or click) and its paid subscriber-referral program |
| Brand Account | A Google account type that lets a YouTube channel have several managers and change owner |
| C2PA | An embedded provenance record ("content credentials") that some platforms read to label AI media automatically |
| Channel bible | The pipeline's per-channel rules: voice, series, structures, title shapes, banned phrases, visual style, policy |
| Checkpoints A, B, C | Your three approvals in the pipeline: the weekly topic slate, each script, each final cut |
| Computed insight | An original calculation (margin, unit economics, cash burn, market-share shift) that every documentary must include |
| Content ID | YouTube's automated copyright-matching system; a claim on a Short over a minute blocks it worldwide |
| `containsSyntheticMedia` | The YouTube API flag that discloses realistic AI-generated or altered content |
| CPM | What advertisers pay per 1,000 ad impressions |
| Creator Fast Track | Facebook's program paying established creators from other platforms $1,000–3,000 a month for three months |
| Creator Rewards | TikTok's per-view payout program for videos of a minute or more |
| Dossier | The research stage's output: timeline, people, data series and claims, each with a word-for-word source quote |
| Drift detector | The pipeline's weekly re-run of each published tutorial's script to catch interface or pricing changes |
| Evidence visuals | Charts, highlighted filings, maps and timelines drawn from the research data |
| FAST | Free ad-supported streaming TV channels on smart TVs |
| Golden set | About ten past topics with approved outputs, used to test any model or prompt change |
| Inauthentic content | YouTube's policy against mass-produced, repetitive or templated content |
| `is_aigc` | TikTok's API flag marking content as AI-generated |
| License ledger | The pipeline's record of every asset's source, license and attribution; rendering stops without it |
| Originality ledger | A per-topic note of the top existing videos, the primary sources they didn't use and the angle nobody has taken |
| Outlier | A video that beats its channel's median views (usually by 3×) |
| Related video link | The Studio setting that links a Short to a long video |
| RPM | What the creator keeps per 1,000 views, after YouTube's share and views without ads |
| Tier-1 viewers | Viewers in the US, UK, Canada and Australia, who command the highest ad rates |
| Tracker model | A third-party estimate of a channel's revenue from its public views |
| YPP | The YouTube Partner Program |

## Part 2. Monetization and earnings report

*Source file: `reports/AI faceless channel monetization.md` (December 14, 2026). Report title: "AI Faceless Channels Reward Research, Punish Templates". Question it answers: How do faceless channels with AI-generated videos make money, and how much can they earn per month across social media platforms? Included in full, with its headings moved one level down. Notes marked "Update (December 19, 2026)" show where later work changed a conclusion.*

Faceless AI channels still make money in December 2026. These are accounts that publish narrated video with no on-camera host, built from LLM-written scripts, synthetic voices and AI-generated or stock visuals. Nearly all of their income comes from one source: **YouTube long-form ads shown to Tier-1 viewers** (US, UK, Canada, Australia). Most attempts earn nothing. Realistic monthly income looks like this:

- **Year one: $0** for the large majority of channels.
- **Newly monetized small channel: about $50–300.** The typical first full month pays $88.
- **Established channel: about $2,000–10,000.** That assumes 1–3 million long-form views a month from US, UK or Australian audiences.
- **Top: about $40,000–60,000.** The only journalist-verified top operation needs around 60 million views a month across five channels to earn this.

Where the audience lives changes these figures by 10–40x. Advertisers pay about $14.67 per thousand US long-form ad impressions but $0.74 for India, so an established India-audience channel earns closer to $150–1,500 a month. Short-form feeds pay cents:

- **YouTube Shorts:** about $0.03–0.33 per thousand views.
- **TikTok Creator Rewards:** about $0.40–1.00 per thousand, and closed to India-based creators.
- **Facebook:** an unpublished, invite-only rate.
- **Instagram, Snapchat, X and Pinterest:** little or nothing for a new faceless account.

That makes short-form a way to attract viewers, not a source of income. Off-platform, sponsorships and affiliate commissions can match or beat ad income. Tools cost $15–800 a month and are no longer the limiting factor; human hours and policy risk are.

YouTube's July 2025 "inauthentic content" rule changed the risk picture. Since then, enforcement has removed AI channels with billions of views and cut off ad income for whole channels earning $7,500–30,000 a month. On **February 1, 2027, the watch-hour bar for new YouTube applicants doubles to 8,000 hours**.

### Production now costs dollars per video, but the human hours have not gone away

A faceless AI channel is less a genre than a production method. A language model drafts the script, a synthetic voice narrates it, and the picture comes from AI clips and stills, stock footage or motion graphics, with no presenter on camera.

The best-documented operator is 22-year-old Adavia Davis. He runs **five channels averaging about 2 million views a day**, using Claude for scripts and visuals, ElevenLabs for voice and a pipeline his partner built called TubeGen. His top channel, "Boring History," publishes six-hour "history to sleep to" documentaries narrated by an AI voice, at a cost of **as little as $60 per video**. Fortune reviewed his AdSense payout records and estimated **about $700,000 a year in gross revenue against about $6,500 a month in costs**, mostly small salaried teams ([Fortune](https://fortune.com/2025/12/30/ai-slop-faceless-youtube-accounts-adavia-davis-user-generated-content/)). The method is now mass-market: according to CEO Neal Mohan, more than **1 million channels a day** used YouTube's own AI creation tools in December 2025 ([Tubefilter](https://www.tubefilter.com/2026/01/21/neal-mohans-2026-letter-to-creators-a-lot-of-ai-a-tiktok-shop-competitor-and-beautifully-produced-tv-to-compete-with-netflix/amp/)).

Every stage of the stack got cheaper in 2026:

- **Scripts** run on an $8–20 chat subscription. In India, ChatGPT Go costs ₹399 a month, and eligible Jio users get 18 months of Google AI Pro free ([eChai Ventures](https://echai.ventures/how-founders-use-ai/choosing-an-assistant/what-do-these-ai-plans-cost-in-india-and-are-the-free-jio-and-airtel-offers-still-running)).
- **Voice:** ElevenLabs charges $6 for about 30 minutes of narration and $22 for about 121 minutes on its Creator plan; commercial use starts at the $6 tier ([ElevenLabs](https://elevenlabs.io/pricing)). For Indian languages, Sarvam's Bulbul v3 voices Hindi, Tamil, Telugu and Bengali at **₹30 per 10,000 characters**, about ₹25–30 for a ten-minute script ([Sarvam](https://sarvam.ai/api-pricing)).
- **Generated video** fell furthest. Google launched Veo 3.1 Lite at **$0.05 per second** and cut Veo 3.1 Fast to $0.10–0.12 per second on April 7, 2026. Veo 3.1 Standard costs $0.40 per second ([The Decoder](https://the-decoder.com/googles-veo-3-1-lite-cuts-video-generation-costs-by-more-than-half/)).

The vendor landscape is unstable. OpenAI closed the Sora app on April 26, 2026 and its API on September 24 ([OpenAI Help Center](https://help.openai.com/en/articles/20001152-what-to-know-about-the-sora-discontinuation)), about a year after the PlayHT voice service shut down ([TextToLab](https://texttolab.com/blog/play-ht-shutdown-alternatives)). A pipeline built around one vendor's proprietary voice or visual style can break overnight.

Other common components are Kling Pro at about $32.56 a month ([Magic Hour](https://magichour.ai/blog/kling-ai-pricing)), InVideo Pro at $30 ([InVideo](https://invideo.io/pricing)), CapCut Pro at $19.99, or about $6–8 in India ([eesel](https://eesel.ai/blog/capcut-pricing)), Midjourney at $10–60 ([Midjourney](https://docs.midjourney.com/docs/plans)) and Storyblocks at $24 ([Storyblocks](https://www.storyblocks.com/pricing)). Built from those list prices, monthly tool budgets look like this:

| Budget tier | 30 Shorts a month | 8–12 ten-minute videos a month |
|---|---|---|
| Low | ~$6–10 in India (ChatGPT Go, Sarvam voice, Jio-bundled Google AI Pro, free CapCut/Canva); ~$35 elsewhere | ~$40–55 (₹1,000–2,500 in India); ~$4–5.50 per video |
| Mid | ~$95–125 (LLM $20, ElevenLabs Creator $22, Kling or InVideo ~$30, CapCut Pro $20) | ~$150–180 (adds Midjourney, Storyblocks, Canva Pro, stock music); ~$15–18 per video |
| High (mostly generated footage) | ~$200–460 | ~$510–790 before any freelancers; ~$50–80 per video |

*Modeled from late-2026 list prices; excludes paid labor.*

Generated video is still too expensive to fill a long video:

- **Continuous footage is costly.** Ten minutes of Veo 3.1 Fast at 1080p costs about **$72**, and Veo Standard about **$240**, before counting discarded generations.
- **Retries multiply that.** If it takes two to three generations to get each usable clip, a fully generated ten-minute video costs $150–700.
- **So most faceless long-form mixes sources.** It typically combines stills with slow pans, stock footage and a handful of AI "hero" shots.

The real cost is human time. An experienced, repeatable workflow takes **about 2–3 hours per ten-minute video**, and a first video takes 6–12 hours ([GoFaceless](https://www.gofaceless.ai/en/blog/time-to-create-faceless-youtube-video)). Vendors advertise 20–30 minutes, but those figures leave out research and fact-checking, which are exactly the inputs YouTube's originality rules now reward.

Revenue caps what production is worth. A mid-tier stack at about $165 a month breaks even at roughly **33,000–83,000 long-form views** at a $2–5 RPM (revenue per 1,000 views). A $35 Shorts stack needs 0.5–1.2 million Shorts views just to cover its tools. For Indian operators, tools are nearly free; the constraint is the price advertisers pay per view.

### YouTube long-form pays dollars per thousand views; every short-form feed pays cents

The YouTube Partner Program (YPP) is still the only large, open program that pays per view and rewards faceless content at scale.

**Current rules (until January 31, 2027).** A channel qualifies for ad revenue with **1,000 subscribers plus either 4,000 long-form watch hours in 12 months or 10 million Shorts views in 90 days**. It must then pass a manual review that takes about a month ([YouTube Help](https://support.google.com/youtube/answer/72851?hl=en)). Creators keep **55% of long-form ad revenue and 45% of their allocated share of the Shorts revenue pool** ([YouTube Official Blog](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/)).

**From February 1, 2027:**

- New applicants need **8,000 watch hours or 20 million Shorts views**.
- A monetized channel earns nothing from the Shorts pool in any month when its trailing 90-day Shorts views fall below **10 million**.
- Channels must stay "active", for example with two long-form or five Shorts uploads every 90 days ([YouTube Help: Changes to YPP](https://support.google.com/youtube/answer/12843009?hl=en); [YouTube Help: Shorts monetization](https://support.google.com/youtube/answer/12504220?hl=en)).
- Existing partners keep their status but must accept updated terms in YouTube Studio by January 31.

A lower tier is unchanged. At 500 subscribers plus 3,000 watch hours or 3 million Shorts views, a channel gets memberships, Super Thanks and Shopping, but no ad revenue.

What a view earns depends on whether the figure comes from a marketing blog or measured data:

- **Niche guides** cite US "planning benchmarks" of $10–25 RPM for personal finance, $4–11 for AI and tech, $3–7 for history and true crime, and $1–3 for entertainment ([OutlierKit](https://outlierkit.com/resources/youtube-niches-guide/)).
- **Measured data is far lower.** AIR Media-Tech pulls figures from the YouTube Analytics API for 300 monetized channels (May 2025–May 2026). It finds a **median long-form RPM of $2.30**: Education & Science $10.22, Business & Finance just $2.01, Kids & Teens $0.33 ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-monetization-statistics-2026)).

The finance gap, $10–25 in blogs against a measured $2.01, shows that a niche's "high CPM" only shows up when its viewers live in high-CPM countries. The next section covers this.

Shorts pay roughly ten times less. AIR's 274-channel study finds median Shorts RPMs of **$0.07–0.20** in most niches, which is 3–14% of long-form ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-shorts-rpm-vs-long-form-how-much-do-shorts-earn-in-2026)):

- It takes **11,000–26,000 Shorts views to earn what 1,000 long-form views earn**.
- Shorts made up **under 2% of total revenue for most channels** ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-monetization-statistics-2026)).
- In the same Entertainment channels, long-form RPM was $4.58 in months without Shorts and $1.84 in months with them.

> **Update (December 19, 2026):** The plan now posts 1–2 Shorts a week, each linked to its long video in Studio. Metricool's study of about 800,000 videos found long-form views 46% above average at about five Shorts a month and no lift at 35 or more. A YouTube Short over one minute with any Content ID claim is blocked worldwide, so YouTube cuts stay at 60 seconds or less (Part 4, Shorts section; Part 5, stage 13).

Outside YouTube, platforms differ less on whether they allow AI than on whom they pay and which formats they exclude.

| Platform and program | Entry bar (Dec 2026) | Pay per 1,000 views | Open to India-based creators? |
|---|---|---|---|
| YouTube long-form ads | 1K subs + 4K watch hours (8K for new applicants from Feb 1, 2027) | ~$2.30 median; ~$1–30 range | Yes |
| YouTube Shorts pool | 1K subs + 10M Shorts views/90 days (20M from Feb 2027) | ~$0.03–0.33 | Yes |
| TikTok Creator Rewards | 10K followers, 100K views/30 days, original videos ≥1 min, creator in 8 countries | ~$0.40–1.00 (some guides $0.20–0.40) | No |
| Facebook Content Monetization | Invite-only; Fast Track guarantees $1K–3K/month to creators with 100K+/1M+ followers elsewhere | Unpublished; estimates $0.02–0.20 up to $1–3 | Reportedly yes |
| Instagram | Reels bonuses are invite-only tests in US, Japan, South Korea | ~$0 for nearly all accounts | Effectively no |
| Snapchat | Invite after 50K followers, 25+ posts/month, 1M Spotlight views/28 days | Unpublished | Unconfirmed |
| X Original Content Rewards | Premium subscription + verified-user impressions (third-party: 500 verified followers, 500K impressions/90 days) | ~$0.01–1.23 per 1,000 verified impressions | Unconfirmed |
| Pinterest | No per-view program | $0 | Inclusion Fund only |

**TikTok.** The Creator Rewards Program is the clearest alternative to YouTube. It requires 10,000 followers, 100,000 views in 30 days, age 18+ and original videos of at least one minute. The creator must be based in the US, UK, Germany, France, Japan, South Korea, Brazil or Mexico, and only For You feed views longer than five seconds count ([Aurelia Talent](https://www.aureliatalent.com/insights/tiktok-creator-rewards-program)).

Its originality exclusions remove the cheapest faceless formats whether or not AI was used: reposts, compilations, and **looping, photo-only or text-only videos**. In November 2025, TikTok also gave users a slider to see less AI content and started invisibly watermarking AI video ([TikTok Newsroom](https://newsroom.tiktok.com/more-ways-to-spot-shape-and-understand-ai-content?lang=en)).

Payout rates are unofficial and disputed. Creators reported drops after a new US joint venture took control of TikTok on January 22, 2026 ([Wikipedia](https://en.wikipedia.org/wiki/TikTok_USDS)), but that evidence is anecdotal ([EURweb](https://eurweb.com/tiktok-payout-drop/)).

> **Update (December 19, 2026):** Later research found two more limits. TikTok's Content Posting API publishes only privately, and for at most five users a day, until an app passes TikTok's audit, so automated posting needs an audit, an audited scheduler or manual uploads. Creator Rewards also excludes creators living in Canada and Australia as well as India. The plan treats TikTok as optional (Part 5, stage 13).

**Facebook** is the biggest direct payer to short-form creators after YouTube. It paid creators **nearly $3 billion in 2025**, up 35%, with 60% going to Reels ([Meta Newsroom](https://about.fb.com/news/2026/03/creator-fast-track-grow-your-audience-earn-money-on-facebook/)). Its Content Monetization program is invite-only, and each creator sees a private "Earnings Rate" rather than a published rate. Third-party estimates run from $0.02–0.20 per thousand views ([PostPlanify](https://postplanify.com/blog/how-much-does-facebook-reels-pay-per-1000-views)) to $1–3 ([Creator Revenue Calculator](https://creatorrevenuecalculator.com/blog/how-much-does-facebook-reels-pay-per-1000-views/)), too wide a spread to plan on.

Facebook was also the original source of easy money for low-quality AI content ("AI slop"). In 2024, 404 Media documented creators in India, the Philippines and Vietnam collecting bonus payouts for AI image spam ([404 Media](https://404media.co/where-facebooks-ai-slop-comes-from)). Its March 2026 originality rules now count simply "narrating what's already on screen" without adding meaning as unoriginal. Accounts that mostly post unoriginal content can be made non-recommendable and lose monetization ([Meta Newsroom](https://about.fb.com/news/2026/03/rewarding-original-creators-on-facebook/)).

> **Update (December 19, 2026):** Facebook is now the plan's main mirror for full documentaries. Since June 2025 every Facebook video is a Reel with no length limit, and Content Monetization pays for longer videos; third-party estimates for long-form run $0.50–8 per 1,000 views. Creator Fast Track pays $1,000 a month for three months from 100,000 followers elsewhere ($3,000 at 1M). Publishing to your own Page through the Graph API needs no App Review. See Part 4, "Other platforms pay established creators", and Part 5, stage 13.

**The other platforms** pay faceless newcomers little:

- **Instagram:** remaining Reels bonuses are invite-only tests in three countries ([Gemlist](https://www.gemlist.io/blog/instagram-creator-monetization-requirements)). Since 2024 it has stopped recommending accounts that post unoriginal content 10 or more times in 30 days ([TechCrunch](https://techcrunch.com/2024/04/30/instagram-is-updating-its-ranking-systems-to-surface-more-content-from-smaller-original-creators)). That rule was reportedly extended platform-wide in April 2026 ([PetaPixel](https://petapixel.com/2026/04/30/new-instagram-policies-target-reposted-content/)).
- **Snapchat** inserts ads only into Spotlight videos longer than one minute, and only for invited creators ([Snap Newsroom](https://newsroom.snap.com/snapchat-new-creator-monetization)).
- **X** replaced revenue sharing with "Original Content Rewards" in September 2026, paid every two weeks with a $30 minimum ([X Help Center](https://help.x.com/en/using-x/original-content-rewards)). Reported rates span two orders of magnitude ([XPayoutCalculator](https://www.xpayoutcalculator.com/updates/x-creator-payout-rates-per-million-impressions-2026/); [Gemlist](https://www.gemlist.io/blog/how-much-does-x-twitter-pay-creators)).
- **Pinterest** discontinued Creator Rewards ([Pinterest Community](https://community.pinterest.biz/t/help-enable-creator-reward-button-earn-by-using-this-platform/42428/2.md)).

No policy found prohibits cross-posting your own clean, watermark-free videos, and Meta's Fast Track actively recruits creators to do it. Reposting other people's clips or watermarked TikToks is what triggers suppression.

### A US viewer is worth roughly 20 Indian viewers on long-form and 40 on Shorts

The country of the viewer sets the price of a view; the creator's country does not. AIR Media-Tech's study of 3,000+ channels found that advertisers pay **$14.67 per thousand impressions in the US versus $0.74 in India**, a 20x gap ([AIR Media-Tech](https://air.io/en/monetization/how-much-can-creators-make-with-adsense)). On Shorts the gap widens to about 40x ([AIR Media-Tech](https://air.io/en/monetization/what-rpm-can-you-expect-from-shorts-in-2026)).

| Viewer market | Advertiser CPM, long-form (2025) | Creator RPM, long-form and Shorts blended (Dec 2025–Dec 2026) | Shorts RPM (2026) |
|---|---|---|---|
| United States | $14.67 | $4.12 | $0.328 |
| Australia | $13.30 | $5.60 | $0.193 |
| Canada | $9.93 | $4.24 | $0.165 |
| United Kingdom | $8.91 | $2.31 | $0.166 |
| Philippines | — | $0.59 | $0.023 |
| India | $0.74 | Not published (~$0.20–0.50 estimated) | $0.008 |

*Sources: CPM from [AIR Media-Tech](https://air.io/en/monetization/how-much-can-creators-make-with-adsense); blended RPM from [Dynamoi](https://dynamoi.com/data/youtube-adsense-rpm.html); Shorts RPM from [AIR Media-Tech](https://air.io/en/monetization/what-rpm-can-you-expect-from-shorts-in-2026). Dynamoi did not publish India because its sample was too small.*

Other datasets agree on the size of the gap. Lenostube's April 2026 averages put RPM at $10.81 for the US, $7.12 for the UK and $0.46 for India, a 15–23x spread ([upGrowth](https://upgrowth.in/youtube-cpm-in-india-complete-guide/)).

The India figure in the table can be estimated a second way. Multiply India's $0.74 CPM by the creator's 55% share and by the roughly 53% of views that carry ads, and you get about **$0.20 RPM**. The same formula gives about $4.00 for the US, close to Dynamoi's measured $4.12.

Indian agency estimates put long-form RPM at **₹25–150 ($0.27–1.62)** and Shorts at ₹5–30 per thousand views. By niche, finance runs ₹100–150 and comedy or memes ₹30–60 ([upGrowth](https://upgrowth.in/youtube-cpm-in-india-complete-guide/)).

Language matters almost as much as country. English CPMs run **3–5x Hindi CPMs** in the same niche ([upGrowth](https://upgrowth.in/youtube-cpm-india/)). In one worked example:

- A Hindi finance video at ₹100 RPM earns ₹5,000 per 50,000 views.
- An English finance video with 30% US viewers blends to about ₹265 RPM and earns ₹13,250 on the same views.
- Volume can still win: 500,000 Hindi views at ₹100 RPM (₹50,000) beat 50,000 English views ([upGrowth](https://upgrowth.in/youtube-cpm-in-india-complete-guide/)).

India's most famous AI channel shows how audience geography inflates headline figures. Bandar Apna Dost posts realistic-monkey melodramas. It drew **2.07 billion views**, more than any other AI-slop channel worldwide. Kapwing estimated its income at **$4.25 million a year** ([Kapwing](https://www.kapwing.com/blog/ai-slop-report-the-global-rise-of-low-quality-ai-videos/)), which Indian media converted to ₹38 crore ([Business Standard](https://www.business-standard.com/technology/tech-news/india-youtube-bandar-apna-dost-channel-global-ai-video-charts-slop-content-125123100396_1.html)).

That estimate implies about a $2 RPM, which Indian audiences do not pay. If most of those views were Indian Shorts views at $0.008, the real figure would be closer to **$17,000**. Kapwing itself says its numbers hold only if views are fully monetized, and Kapwing sells AI video tools ([Boing Boing](https://boingboing.net/2026/01/28/slop.html)). Read it as a ceiling, not a disclosure.

Where the creator lives also decides which programs they can join:

- **TikTok:** still blocked in India. On February 2, 2026 the government confirmed it had issued no unblocking order ([Patrika](https://www.patrika.com/en/national-news/tiktok-ban-in-india-not-lifted-says-modi-government-19886142)). Creator Rewards eligibility depends on the creator's country, so an India-based operator targeting US viewers still cannot join.
- **Instagram:** its bonus tests exclude India.
- **Facebook:** Content Monetization reportedly covers about 70 countries, including India ([WhatToUpload](https://www.whattoupload.com/blog/facebook-reels-monetization)). India-audience rates are estimated at only ₹0.50–3 per thousand views ([Fluxnote](https://fluxnote.io/guides/facebook-reels-monetization-india-2026)).
- **YouTube Shopping:** the strongest India-specific stream. It launched in October 2024 with Flipkart and Myntra ([TechCrunch](https://techcrunch.com/2024/10/24/youtube-brings-its-affilate-program-to-india-partners-with-walmart-owned-flipkart)), opened to 500-subscriber channels ([Deccan Herald](https://www.deccanherald.com/technology/youtube-shopping-affiliate-programme-expands-to-creators-with-500-subscribers-3950747)), and reported Indian creator payouts up more than 160% ([Tribune India](https://www.tribuneindia.com/news/business/youtube-shopping-expands-merchant-ecosystem-in-india-as-creator-payouts-surge-over-160)).
- **Domestic apps such as Moj and ShareChat:** they pay through gifts and creator funds, with blog estimates of ₹5,000–50,000 a month for active creators ([IdentityKit](https://www.identitykit.in/blog/sharechat-moj-josh-chingari-creators-india-2026)).

The broader Indian picture matches. BCG finds that **only 8–10% of Indian creators monetize effectively, versus over 40% in the US**, and that most earn under ₹18,000 (about $210) a month, mainly from brand deals ([BCG](https://www.bcg.com/publications/2025/india-from-content-to-commerce-mapping-indias-creator-economy)). Over 15% of watch time on Indian channels already comes from abroad ([Business Today](https://www.businesstoday.in/jobs/story/youtubes-india-creator-ecosystem-generates-9-6-lakh-jobs-rs18000-crore-economic-value-report-558620-2026-09-29)), which points to the main strategy for India-based operators: English, or dubbed, long-form aimed at Tier-1 viewers. A Hindi or regional channel needs roughly **10–20x the views** of a US-audience channel for the same ad income, so brand deals and affiliate income matter more to it.

### Zero is the typical first-year result; about $60,000 a month is the verified ceiling

Most new channels never get close to monetizing. vidIQ tracked 32.9 million channels under 1,000 subscribers for a year ([vidIQ](https://vidiq.com/research/youtube-uploads-1000-subscribers/)):

- **Only 1.52% crossed 1,000 subscribers.**
- **83% uploaded nothing new** during the year.
- Of channels that uploaded 52 or more videos, **30.8%** made it.

Reaching 1,000 subscribers is only one requirement. A channel still needs 4,000 watch hours (8,000 for new applicants from February 2027) and must pass the inauthentic-content review, so the real chance of being monetized within a year is well below 30% even for a weekly uploader.

Income is extremely concentrated even among monetized channels. In AIR's panel, the **top 10% of channels earned 58% of ad revenue and the bottom half earned 4%**, and the typical first full month after monetization for a channel under 10,000 subscribers paid **$88** ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-monetization-statistics-2026)).

| Stage | Monthly views | Tier-1 audience | India-heavy audience | Evidence anchor |
|---|---|---|---|---|
| Year one (most channels) | Below YPP thresholds | $0 | ₹0 | 1.52% of small channels reach 1K subs in a year |
| Newly monetized | Tens of thousands | ~$50–300 (typical first month $88) | ~₹0–5,000 | AIR panel data |
| Established | 1–3M long-form | ~$2,000–10,000 | ~$150–1,500 (₹12,000–1.25 lakh) | $7,500/month exam-prep channel; BCG median under ₹18,000 |
| Top portfolio | Tens of millions across several channels | ~$20,000–60,000 | No verified case | Davis $40–60K; Bible channel $30K |

*Ad and platform payouts only, before tool costs. Built from the measured RPMs above.*

The documented cases show the ceiling and how fragile it is:

- **Davis** is the only operation with journalist-verified revenue. He says the network earns **$40,000–60,000 a month on about 60 million views**, a blended RPM of only about **$0.65–1.00**, because his portfolio mixes sleep-history long-form with low-value kids', Bollywood and compilation content ([Fortune](https://fortune.com/2025/12/30/ai-slop-faceless-youtube-accounts-adavia-davis-user-generated-content/)). Top-tier AI income comes from huge volume, not high rates. Copycats entered his niche after he promoted his tool, and he predicts media companies will push individual creators out of AI long-form by about 2027.
- **Two 2026 casualties:** an AI Bible-story channel with 588,000 subscribers earned about **$30,000 a month before YouTube demonetized the whole channel**, and a faceless real-estate exam-prep channel lost **$7,500 a month** in the same sweep ([TechTimes](https://www.techtimes.com/articles/320629/20260715/youtube-wiped-35m-subscribers-over-ai-slop-now-its-judging-your-taste.htm)).
- **One operator running 12 AI-assisted channels** saw seven lose monetization in a single review window.
- **FUNTASTIC YT**, a Filipino student's AI-kitten channel with nearly 600,000 subscribers, earns "good money" per NPR ([NPR](https://www.npr.org/2025/08/28/nx-s1-5493485/ai-slop-videos-youtube-tiktok)). A secondary outlet's figure of $9,000 in one month does not appear in NPR's text ([Unilad Tech](https://www.uniladtech.com/social-media/youtube/youtuber-money-made-from-posting-ai-daily-videos-461809-20250902)).

Most widely shared "$5,000–10,000 a month faceless" claims come from tool vendors or course sellers ([Fawna.ai](https://fawna.ai/blog/faceless-channel-case-study/)). Kapwing's estimate that 278 slop-only channels earn about $117 million a year rests on Social Blade midpoints with an undisclosed RPM ([Kapwing](https://www.kapwing.com/blog/ai-slop-report-the-global-rise-of-low-quality-ai-videos/)).

Creator surveys point the same way. Among 1,000 US creators, **48.7% earn under $10,000 a year and 5.7% earn over $100,000** ([Marketing Dive](https://www.marketingdive.com/press-release/20260223-the-influencer-marketing-factory-releases-2026-creator-economy-report-highl/)). The share of AI faceless channels that reach full-time income is probably smaller still, though no survey isolates them.

Per million monthly views, the cited rates translate into these platform payouts:

| Platform | Tier-1 audience | India-heavy audience |
|---|---|---|
| YouTube long-form | ~$2,000–6,000 | ~$150–500 |
| YouTube Shorts | ~$50–330 | ~$8–30 |
| TikTok | ~$400–1,000 | Not available |
| Facebook Reels | ~$20–200, highly uncertain | Lower |

Every figure needs discounting for a real but unquantified chance that income drops to zero overnight.

### Sponsorships and affiliates pay far more per view than ads, when they materialize

Sponsorships pay much more per view than ads. Kolect analyzed brand deals from August 2025 to October 2026 ([Kolect](https://www.kolect.ai/reports/influencer-cpm-benchmarks-2026)).

**Fee per 1,000 views the sponsored post collected in its first 30 days (median):**

| Platform | Median fee per 1,000 views |
|---|---|
| YouTube | **$74.24** |
| Instagram | $17.96 |
| TikTok | $6.73 |

**YouTube fee per 1,000 average views, by channel size:** from $105 for the smallest channels down to about $31 for channels over a million subscribers.

**What one integration is worth:**

| Channel's average views per video | Approximate fee |
|---|---|
| 10,000 | ~$470 |
| 30,000 | ~$1,400 |
| 100,000 | ~$3,900 |

By comparison, the median AdSense payout is $2.30 per 1,000 views. Kolect's sample is creator-led channels in the US and Europe, mostly in consumer tech and lifestyle, so faceless and India-audience channels should expect to land toward the bottom of these ranges. Kolect's median fee per collaboration was **$500 in the US versus $300 in India**.

Brands do sponsor faceless AI-niche channels: 36% of videos on 18 large AI-focused YouTube channels carried a paid sponsorship ([Babbl Labs](https://www.babbl-labs.com/blog/brands-sponsoring-ai-youtubers-2026)). No study measures a "faceless discount." The risk lies on the AI side:

- **Audiences punish hidden AI.** 74% of US adults say brands and creators must disclose AI use, and undisclosed AI (43%) now beats disguised sponsorship (37%) as a reason to distrust a brand ([O'Dwyer's](https://www.odwyerpr.com/story/public/25671/2026-11-25/undisclosed-ai-is-new-disguised-sponsorship.html)).
- **US law covers AI narrators.** The FTC's Endorsement Guides have explicitly covered virtual influencers since 2023, so an AI narrator endorsing a product is treated like a human one ([Federal Register](https://www.govinfo.gov/content/pkg/FR-2023-07-26/html/2023-14795.htm)).
- **India adds an AI label.** The advertising regulator ASCI released final AI-labelling guidelines on September 29, 2026. They take effect three months later, around the end of December 2026, and require AI labels on top of paid-partnership labels for virtual or synthetic presenters ([afaqs](https://www.afaqs.com/news/advertising/asci-releases-guidelines-for-responsible-labelling-of-ai-generated-ad-content-12589347)).

Affiliate commissions range from thin to generous, depending on what is sold:

- **Amazon US** mostly pays **3–4.5%**. Since April 14, 2026 it pays nothing on sales referred through paid ads ([AmaWP](https://amawp.com/amazon-associates-commission-rates/)).
- **Amazon India** is worse for gadget channels: **2.24% on electronics**, 1% on mobile phones and 0% on all iPhones, with 5% for "all other categories" ([Amazon.in Associates](https://affiliate-program.amazon.in/help/node/topic/GRXPHT8U84RAYDXZ)).
- **YouTube Shopping** commissions are set by retailers, with a reported median of about 15% ([Fluxnote](https://fluxnote.io/guides/youtube-shopping-affiliate-program-2026)).
- **TikTok Shop** open collaborations typically pay 10–15% ([Kolect](https://www.kolect.ai/guides/tiktok-shop-affiliate-commission)).
- **AI software programs** pay the most: ElevenLabs about **22% of payments for 12 months** ([OutlierKit](https://outlierkit.com/resources/best-ai-tools-affiliate-programs/)) and InVideo 50% of the first billing cycle ([FindAffiliates](https://www.findaffiliates.online/blog/best-ai-video-affiliate-programs-2026)).

That is why AI-tool channels lean on affiliate income. One unverified case, an AI-tools faceless channel with 38,000 subscribers, reported **$9,400 from affiliates against $5,600 from ads** in one period ([FacelessIndex](https://facelessindex.com/case-studies)).

A rough yield synthesis is **0.1–0.9 sales per 1,000 views** on review and tutorial content. At that rate, 500,000 monthly views selling $40 products at 15% would earn $300–2,700. For story, horror or compilation channels, affiliate income is close to zero.

The remaining streams are weak or risky for faceless channels:

- **Fan funding** depends on a personal relationship with a host. YouTube memberships and Super Thanks reportedly pay creators 70% ([Air.io](https://air.io/en/youtube-glossary/what-are-youtube-channel-memberships)), and Patreon takes 10% from new creators ([Patreon](https://support.patreon.com/hc/en-us/articles/36426991446797)). Both are top-ups at best.
- **Digital products** work only where a channel teaches a skill. A modeled median for Gumroad sellers is just $72 a month, and the publisher concedes that number is weak ([InsightRaider](https://insightraider.com/en/state-of-gumroad-2026)).
- **Selling the channel** earns less than brokers suggest. Flippa advertises 12–36x monthly profit but reports a realized 2026 average of **1.26x annual profit, about 15x monthly**, down from 1.65x in 2024 ([Flippa](https://flippa.com/sell/youtube)). At that multiple, a channel netting $2,000 a month sells for about $30,000. Tubefilter considers channel sales a violation of YouTube's terms ([Tubefilter](https://www.tubefilter.com/?p=187603)), and AdSense accounts do not transfer.
- **Selling courses** is the steadiest money in the faceless economy. The people selling the dream do better than the channels themselves. Commentary on a 2026 exposé of these gurus says they earn mainly from courses and that most newly monetized faceless channels make about $50–500 a month ([Income Reality Check](https://income-reality-check.pages.dev/a/the-weird-deceitful-world-of-youtube-gurus-its-all-ai-and-th/)). The FTC has shut down several "AI-powered passive income" schemes that used the same pitch: Ascend Ecom ($25M+ in losses), FBA Machine ($15.9M+) ([FTC](https://www.ftc.gov/news-events/news/press-releases/2024/09/ftc-announces-crackdown-deceptive-ai-claims-schemes)) and Click Profit ($14M+, permanent bans in 2025) ([FTC](https://www.ftc.gov/legal-library/browse/cases-proceedings/click-profit-llc)). None yet targets YouTube-channel automation sellers specifically.

> **Update (December 19, 2026):** The playbooks research (Part 4) found owned channels worth more than this section suggests. Every faceless leader is adding an email list (How Money Works, Fern, ByteByteGo at 1.35M subscribers); beehiiv's ad network has no subscriber minimum; Spotify's Partner Program shares ad revenue with qualifying podcasts. The plan now runs a newsletter from launch, a written guide per video and a podcast edition after about 20 videos. Patreon at the documentary leaders brings in low thousands of dollars a month (Asianometry ~$3,464, Economics Explained ~$1,589; LEMMiNO has 1,331 patrons). On resale, Empire Flippers listed YouTube channels at 1.0–2.3× annual net profit in November 2026, and ownership can change only on Brand Account channels.

### Templated sameness, not AI use, is what gets a channel demonetized

YouTube's monetization policy does not ban AI. It bans sameness. Since July 15, 2025, the "inauthentic content" rule has listed these as non-monetizable ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)):

- "AI-generated content made with generic or unoriginal templates giving the impression of mass production"
- "Image slideshows, templated storylines, or scrolling text with minimal or no narrative"
- "Videos where characters are put in the same situation over and over again with the same outcome"

The same page explicitly allows "using AI to edit your video scripts or generate a unique background visual." Three further rules hit common faceless formats:

- **AI experts:** channels presenting AI personas as human experts on health, legal, financial or political topics "will not be allowed to monetize."
- **Reused content:** this covers "Content that exclusively features readings of other materials you did not originally create," which includes Reddit-story narration. The rule applies "even if you have permission" and "to your channel as a whole."
- **Unsatisfying content:** a July 2026 rewording grouped the rules into three categories and added "unsatisfying or off-putting" content such as manipulative animal-distress loops and fake disaster visuals ([Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/amp/)).

Labels are not the problem. YouTube states that "Disclosing AI content alone won't limit a video's audience or impact its eligibility to earn money" ([YouTube Help](https://support.google.com/youtube/answer/14328491?hl=en)).

| Date | Enforcement event |
|---|---|
| Jul 15, 2025 | YouTube renames "repetitious" to "inauthentic content" ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)); Meta strips monetization from repeat reposters days earlier ([TechCrunch](https://techcrunch.com/2025/07/14/following-youtube-meta-announces-crackdown-on-unoriginal-facebook-content)) |
| Dec 2025 | Fake AI movie-trailer channels Screen Culture and KH Studio (1B+ views) terminated ([TheWrap](https://www.thewrap.com/industry-news/tech/youtube-terminates-screen-culture-kh-studio-over-ai-fake-movie-trailers/)) |
| Jan 2026 | **16 AI channels with 35M subscribers and 4.7B views removed**, estimated $10M/year in combined revenue ([TNW](https://thenextweb.com/news/youtube-ai-slop-crackdown-faceless-creators-collateral-damage); [Tubefilter](https://tubefilter.com/2026/01/29/youtube-ai-slop-channel-crackdown-bans/)) |
| Mar 2026 | YouTube tests a viewer pop-up rating whether a video "feels like AI slop"; Meta's originality rules tighten ([Meta Newsroom](https://about.fb.com/news/2026/03/rewarding-original-creators-on-facebook/)) |
| Apr 2026 | 200+ child-advocacy groups demand AI slop be banned from YouTube Kids ([Fortune](https://fortune.com/2026/04/01/ai-slop-200-organizations-letter-youtube-google/)) |
| May 2026 | Likeness detection for deepfakes opens to all creators 18+ ([PetaPixel](https://petapixel.com/2026/05/18/youtube-will-help-you-find-videos-featuring-your-ai-clone/)) |
| Jul 2026 | Policy reworded into three categories; a Google paper describes automated termination of **130,000 channels in 50,000 clusters over six months**, deployment unconfirmed ([Fstoppers](https://fstoppers.com/artificial-intelligence/how-google-machine-terminated-130000-ai-slop-youtube-channels-six-months-903645)) |
| Aug 2, 2026 | EU AI Act transparency duties take effect ([Miles Insights](https://milesinsights.com/youtube-inauthentic-content-policy/)) |
| Oct 1, 2026 | Shorts recommendations shift to favor original content over re-uploads ([Miles Insights](https://milesinsights.com/youtube-inauthentic-content-policy/)) |
| Feb 1, 2027 | YPP bar doubles for new applicants; 10M-view Shorts pool floor begins ([YouTube Help](https://support.google.com/youtube/answer/12843009?hl=en)) |

The decisive feature of this regime is that enforcement acts on the whole channel:

- **Income stops while views continue.** Demonetization takes the full channel from $30,000 a month to zero even as viewers keep watching. Appeals must be filed within 21 days, and reapplication waits 30 days, so even a successful challenge costs one to two months of income ([Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/amp/)).
- **Pattern detection catches human faceless creators too.** Doctor NOS (1.7 million subscribers) said "the people who do the same content as me without their face in it, most of them are getting demonetised." The Next Web reports that patterns across a channel's last 30 uploads can trigger action, though official policy text does not confirm that ([TNW](https://thenextweb.com/news/youtube-ai-slop-crackdown-faceless-creators-collateral-damage)).
- **Multi-channel setups are exposed.** Running many near-identical channels from one setup risks termination, not just demonetization, because Google's research system detects clusters through shared templates and infrastructure.

> **Update (December 19, 2026):** A vendor tally of the wave that began on November 16, 2026 (BuildTuber, 182 matched channels, a biased sample of public complaints) found 76% faceless and 68% using a repeated title template; narrated history documentaries were the largest group (16%). Partly-AI channels won 9 of 17 appeals against 8 of 26 for fully AI channels, and appeals citing "related channels" won once and lost four times. YouTube has not acknowledged the wave. See Part 4, "Enforcement now lands first on templated faceless narration".

Several niches are specifically dangerous:

- **AI kids' content** earns a $0.33 median RPM and faces advocacy pressure.
- **Fake trailers and fan-IP content** draw copyright action and misleading-metadata strikes.
- **Fabricated true crime** led to the termination of "True Crime Case Files" in 2025 ([Tubefilter](https://www.tubefilter.com/2025/02/14/youtube-true-crime-case-files-ai-crime-channel-terminated/)).
- **AI "doctors" and "financial advisors"** are explicitly barred from monetizing.
- **Religious and animal "brainrot" Shorts** were 2025's top earners and 2026's main purge targets.

Audiences are also cooling: only 26% of consumers now prefer AI creator content, down from 60% in 2023 ([TechTimes](https://www.techtimes.com/articles/320629/20260715/youtube-wiped-35m-subscribers-over-ai-slop-now-its-judging-your-taste.htm)).

Legal exposure sits underneath the platform rules:

- **No copyright in raw AI output.** The US Supreme Court declined *Thaler v. Perlmutter* on March 2, 2026, leaving purely AI-generated output uncopyrightable ([IPWatchdog](https://ipwatchdog.com/2026/03/02/supreme-court-denies-thalers-latest-attempt-register-copyright-ai-generated-image/)). Competitors can copy a channel's AI visuals freely; only human-written scripts, edits and arrangement are protectable.
- **Cloning someone else's voice is risky.** The NO FAKES Act, a proposed federal right over digital replicas of voice and likeness, passed the Senate Judiciary Committee in June 2026 ([Holland & Knight](https://hklaw.com/en/insights/publications/2026/06/senate-judiciary-committee-advances-legislation-to-protect-name)) but reportedly stalled in October ([Daily Journal](https://www.dailyjournal.com/article/395055-no-fakes-act-dead-for-now-as-cruz-objects-to-unanimous-consent-request)). Combined with YouTube's likeness detection, that makes cloning any voice other than your own or a contracted actor's a growing liability.
- **Music licences have limits.** Free-tier Suno songs cannot be used commercially ([Music in Africa](https://www.musicinafrica.net/magazine/suno-adjusts-ai-music-ownership-terms-after-warner-music-partnership)), and Epidemic Sound licenses are per channel ([Epidemic Sound](https://www.epidemicsound.com/pricing/?plans=creators)).
- **Bought views are illegal in the US.** Since 2024, the FTC has banned buying fake followers or views for commercial purposes ([FTC](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials)).
- **Whole platforms can disappear.** India's 2020 TikTok ban erased creators' main income overnight ([Al Jazeera](https://www.aljazeera.com/economy/2020/07/01/indias-tiktok-ban-hurts-content-creators-earnings-prospects/)).

> **Update (December 19, 2026):** The plan clones only your own voice, which YouTube doesn't require you to disclose. Voice theft does happen: ColdFusion's creator got a channel to remove 12 videos narrated with an AI copy of his voice. Keep your recording-session files as proof.

### Conclusion

AI has turned the faceless-channel business inside out. A narrated video now costs a few dollars in tools, so cheap production gives no edge: everyone has the same stack, and the platforms now treat the output of that stack as the thing to filter. Value has moved to three things AI cannot produce cheaply:

- **Access to Tier-1 viewers**, which sets the price of every view.
- **Defensible originality.** Human research and scripting are what YouTube's review rewards and the only part of the work copyright protects.
- **Audience trust**, which sponsorships and affiliate links turn into income worth many times AdSense.

Even the verified winner earns about $1 or less per thousand views, making his money from sheer volume across five channels, and he expects media companies to take over his format. The realistic opportunity in December 2026 is fewer, researched, long-form videos with diversified income, not a farm of automated channels.

For an India-based operator, the lesson is to compete on audience, not tooling. English long-form aimed at US, UK and Australian viewers can earn 10–20x more per view than Hindi content. Facebook and YouTube Shopping are the accessible add-ons, and TikTok's payouts stay closed regardless of where the viewers are. Timing matters too:

- A channel started now will almost certainly face the **8,000-hour bar from February 2027**.
- **Shorts-first strategies weaken** further under the 10-million-view pool floor.

Every earnings projection should be discounted by an unquantified chance of channel-wide demonetization. Non-ad income both cushions that risk and raises the price a buyer will pay for the channel.

The surest profits in the space still go to the people selling faceless-channel courses and services, which is the pattern behind the FTC actions against "AI-powered passive income" schemes.

## Part 3. Genre analysis report

*Source file: `reports/Best faceless AI video genres.md` (December 14, 2026). Report title: "Researched Business Stories Outearn Faceless AI Shortcuts". Question it answers: Which genre or type of faceless video can earn this creator the most? (Answers given: audience open to whatever earns most; 5–15 hours a week; interests in history and science, finance and business, and tech, software and AI.) Included in full, with its headings moved one level down. Notes marked "Update (December 19, 2026)" show where later work changed a conclusion.*

For this creator, the best faceless AI-assisted genre in December 2026 is **English-language, research-driven business and technology story documentaries**: how a company makes money, a company's rise and fall, or the history of a technology, aimed at viewers in the US, UK, Canada and Australia. The supporting format is a **screen-recorded AI-tool and software tutorial series**, which earns more per view through affiliate commissions and sponsorships. No genre wins on every measure. Software, personal finance and AI-tool content earn the most per view, roughly **$17–70 per 1,000 Tier-1 views** once ads, sponsors and affiliate income are added together. But finance is the hardest niche for a new channel to break into: only **8.7%** of small-channel finance videos beat three times their channel's median views, against **22.5%** in history and documentary. Documentary formats also draw far more views per video, and they don't penalize retelling a story someone else has already covered. Realistic income for the recommended documentary channel is $0 for roughly the first 9–12 months, then about **$60–800 a month** once newly monetized, **$300–8,000** while growing toward 100,000 subscribers, and **$5,000–38,000** (midpoint about $14,500) for the small minority that reach 1–3 million monthly views. An India-heavy audience earns roughly one-fifth to one-tenth of each figure. The formats to avoid are the cheap ones: Reddit narration, AI sleep-history at volume, AI music, AI kids' animation, Shorts-first character, animal and quote content, AI news roundups, health explainers and Hindi story channels. These have the lowest measured pay, and YouTube's July 2026 policy clarification, its December 2026 cut to AI-music payouts and 2026 enforcement all target them. Every genre figure below comes from vendor panels or modeled estimates; only one 300-channel panel measures RPM (revenue per 1,000 views) by niche. Treat the ranges as planning bands, and test with 12–20 videos before committing.

### Software, finance and AI tools earn the most per view, but sponsor sales set the total

Monthly income depends on two numbers, and they point to different winners. The first is what a genre earns per 1,000 views once ads, sponsorships and affiliate commissions are added together. The second is how many views a new solo channel in that genre can realistically reach. This section ranks genres on the first; the next section ranks them on the second.

**Ads.** The only measured RPM data split by genre comes from AIR Media-Tech's panel of 300 monetized channels: 3,595 channel-months from May 2025 to May 2026, pulled from YouTube Analytics. Its medians are:

- **Education & Science: $10.22** (middle half $2.31–19.50)
- Gadgets & Tech: $2.33
- Business & Finance: $2.01
- Entertainment: $2.43
- Music: $2.28
- Health & Sport: $1.23
- Kids & Teens: $0.33

The all-niche median is about $2.30 ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-monetization-statistics-2026)). These figures collide with the blog "planning benchmarks" that dominate niche advice, such as vidIQ's $5–17 RPM for personal finance ([vidIQ](https://www.vidiq.com/blog/post/most-profitable-youtube-niches)) and OutlierKit's $10–25 ([OutlierKit](https://outlierkit.com/resources/youtube-niches-guide/)). The conflict is mostly about definitions:

- **The blog ranges** are built from advertiser CPM (cost per 1,000 ad impressions) for US-targeted keywords.
- **AIR measures what creators actually keep**, after YouTube's 45% share and after views that showed no ad, across channels with mixed audience geography.
- **AIR's finance median rests on only three channels**, and AIR itself says to "read it as a signal".

The finance premium is real, but it comes from Tier-1 viewers: advertisers pay a $14.67 CPM in the US against $0.74 in India (same source).

For an English channel whose viewers are mostly in the US, UK, Canada and Australia, defensible planning bands are:

- **Finance explainers: $5–12.**
- **Business and history documentaries: $3–8.** This sits below AIR's education median because tracker models of the largest faceless history and geography channels imply only about $2.20–3.80 per 1,000 views ([vidIQ: Kings and Generals](https://vidiq.com/youtube-stats/channel/UCMmaBzfCCwZ2KqaBJjkj0fw); [vidIQ: RealLifeLore](https://vidiq.com/youtube-stats/channel/@reallifelore/)). India-run English explainers with about 40% US viewers report $2.63–5.10 ([Tribune/ANI advertorial](https://www.tribuneindia.com/news/business/indian-faceless-youtube-channels-show-wide-earnings-gap-ahead-of-new-monetization-rules/)).
- **Consumer AI and tech: $2–6.** AIR found ads on only **34% of Gadgets & Tech views**, against 53% across all niches ([AIR Media-Tech](https://air.io/en/air-data-findings/how-much-does-youtube-really-pay-in-2026-real-rpm-data-from-300-channels)).

Seasonality matters for a December launch. Pooled RPM peaked at $2.35 in November and fell about a third, to $1.56, in January. Business & Finance showed the largest fourth-quarter lift, +60%, though on a small sample (same source).

**Sponsors.** Sponsorships pay far more per view than ads, but the most-quoted benchmark needs untangling. Kolect publishes two YouTube figures that look contradictory:

- **$74.24** is Kolect's median "realized CPM": the creator's fee divided by the views the sponsored video collected in roughly its first 30 days ([Kolect benchmarks](https://www.kolect.ai/reports/influencer-cpm-benchmarks-2026)).
- **$39.59** comes from its November 2026 YouTube pricing guide: the fee divided by the trimmed mean views of the channel's last 12 videos ([Kolect guide](https://www.kolect.ai/guides/youtube-sponsorship-cost)). The benchmark report's equivalent figure per 1,000 average views is $44.54.

The two figures use different denominators rather than disagreeing. A YouTube video keeps gathering views after its first month, so a 30-day denominator is small and the per-view price looks high. The average-views measure is how brands actually price a deal in advance. **For income planning, multiply a channel's typical views per video by about $40 per 1,000.** That rate is higher under 10,000 subscribers, where the median is $105–114 but deals are rare, and about $31–36 above 500,000.

By creator niche, Kolect's median deal prices per 1,000 average views are business $46.69, tech $45.27, education $36.96, finance $28.14 and entertainment $22.29 ([Kolect](https://www.kolect.ai/guides/youtube-sponsorship-cost)). That contradicts vendor tables that put finance sponsorships at $40–100 or more ([YTCalculators](https://ytcalculators.com/youtube-sponsorship-benchmarks/)). Finance does command the highest absolute fee in Kolect's data, a $1,000 median. Its low per-view price most likely reflects finance channels' larger audiences, plus a Kolect brand mix that leans toward consumer tech and home goods. This report therefore treats finance sponsorship as $28–45 per 1,000 average views.

Sponsor demand is deepest in tech:

- Technology brands bought **26% of 659,423 tracked paid YouTube deals** (4,470 brands) from November 2025 to October 2026, against 11% for finance and business and 3% for education ([GetSponsored](https://getsponsored.io/youtube-sponsorship-statistics)).
- **31.3% of Science & Technology channels** sold at least one sponsorship in a year, against 15.4% of Education channels ([Virev](https://virev.ai/blog/youtube-sponsorship-rates)).
- In the AI niche, **36% of videos** on 18 large AI channels carried a paid sponsor ([Babbl Labs](https://www.babbl-labs.com/blog/brands-sponsoring-ai-youtubers-2026)).

**Affiliates.** Affiliate links are a minor channel overall: 7% of tracked YouTube placements, against 93% for paid deals ([GetSponsored](https://getsponsored.io/youtube-sponsorship-statistics)). They are concentrated where the product is software or a financial account:

- **SaaS programs pay recurring commissions.** HubSpot pays 30% for up to 12 months and Semrush $200 per sale ([Supademo](https://supademo.com/blog/saas-affiliate-programs)).
- **AI tools pay 20–50%.** ElevenLabs pays 22% for 12 months, and InVideo 50% of the first billing cycle ([OutlierKit](https://outlierkit.com/resources/best-ai-tools-affiliate-programs/)).
- **US brokerages pay roughly $15–75 per funded account** ([MoneyMatchUp](https://www.moneymatchup.com/blog/brokerage-account-affiliate-cpa-rates-creators-2026)).

One unverified vendor case study describes a 38,000-subscriber faceless AI-tools channel earning **$9,400 from affiliates, $5,600 from ads and $2,000 from sponsors** in a single period ([FacelessIndex](https://facelessindex.com/case-studies)). History, science and story channels have almost no affiliate fit beyond low-ticket books and courses.

| Genre (English, Tier-1-heavy, long-form) | Ads RPM | + Sponsors (sold on 25–50% of videos) | + Affiliates | **≈ Total per 1,000 views at maturity** |
|---|---|---|---|---|
| Software/SaaS and B2B walkthroughs | $5–15 | $5–15 | $10–40 | **$20–70** |
| Personal finance and investing | $5–12 | $7–25 | $5–25 | **$17–60** |
| AI-tool tutorials and reviews | $2–6 | $11–23 | $5–30 | **$17–55** |
| Business and technology story documentaries | $3–8 | $12–23 | $0–3 | **$15–34** |
| History and science documentaries | $3–8 | $9–18 | ~$0–1 (plus Patreon) | **$12–27** |
| Careers and productivity | $3–8 | $5–12 | $2–10 | **$10–30** |
| Real estate, insurance, legal explainers | $5–17 | low–moderate | lead-gen, unmeasured | **$8–25** |
| Geography and geopolitics | $2.60–3.80 | $5–15 | ~$0 | **$8–20** |
| Psychology and philosophy | $2.20–2.60 | $5–12 | small | **$7–15** |
| True crime (real, sourced cases) | $1.50–4 | $5–11 | small | **$6–15** |
| Health and fitness | $1–4 | limited by policy | $1–5 | **$5–15** |
| Horror and Reddit-story narration | $1.60–5 | low | ~$0 | **$2–8** |
| Sleep, ambient, lofi, AI music | $0.40–2.30 | weak | ~$0 | **$1–3** |
| AI kids' animation | $0.33 | ~$0 | ~$0 | **under $1** |
| Shorts-first facts, quotes, AI animals, brainrot | $0.07–0.20 | ~$0 | ~$0 | **under $1** |

*Composite of AIR measured medians, vidIQ and OutlierKit planning ranges, tracker-implied RPMs and Kolect niche sponsor prices. Totals are my arithmetic, not measured figures; sponsor columns assume a mature channel.*

The table hides the most important point: **sponsor sell-through, not CPM, separates the genres.** Small channels sell almost no sponsorships. Only 1.3% of channels with 1,000–10,000 subscribers, and 7.1% of those with 10,000–100,000, sold any sponsor in a year ([Virev](https://virev.ai/blog/youtube-sponsorship-rates)). So a small channel's total revenue is roughly its ad RPM, and education formats lead.

Once a channel sells a sponsor on every second video, sponsor money adds $11–25 per 1,000 views and most niches converge on about $14–29 (my arithmetic from Kolect's niche prices and AIR's medians). Sponsorship is effectively a 100,000-subscriber business: channels above that size took **98% of tracked paid deals** ([GetSponsored](https://getsponsored.io/youtube-sponsorship-statistics)). The real genre decision is therefore less about which niche has the highest CPM and more about which one can carry a part-time solo creator to 100,000 subscribers with low policy risk.

The ceiling shows the same pattern. The largest faceless incomes come from mass-audience story channels built over five to ten years, not from the niches with the highest RPM. Tracker models put Kings and Generals at about $25,000 a month in ads ([vidIQ](https://vidiq.com/youtube-stats/channel/UCMmaBzfCCwZ2KqaBJjkj0fw)), plus an estimated $3,000–16,000 on Patreon ([Graphtreon](https://graphtreon.com/creator/kingsandgenerals)). Horror narrator Mr. Nightmare comes in at $25,000–91,000 depending on the tracker ([vidIQ](https://vidiq.com/youtube-stats/channel/@mrnightmare/); [OutlierKit](https://outlierkit.com/channel/mrnightmare)). The faceless business documentary channel Modern MBA (about 859,000 subscribers) is modeled at $4,500–17,000 a month ([vidIQ](https://vidiq.com/youtube-stats/channel/@modernmba/); [OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)). Trackers disagree by up to seven times on the same channel, for example $1,470 against $11,000 a month for Logically Answered ([vidIQ](https://vidiq.com/youtube-stats/channel/UCZRoNJu1OszFqABP8AuJIuw/); [youtubers.me](https://us.youtubers.me/logically-answered/youtube-estimated-earnings)). Treat every channel-level income figure as an order of magnitude.

### History and story formats still break out; finance and AI news rarely do

The best measurable signal of opportunity is how often small channels beat their own baseline. Returbe sampled recent long-form videos from English-language channels with 1,000–100,000 subscribers. It counted the share that reached three times the channel's median views, without disclosing its total sample size ([Returbe](https://returbe.com/blog/how-to-get-your-first-1000-subscribers-on-youtube)). Multiplying its median views by the Tier-1 ad bands above gives a rough ad value for a typical small-channel video.

| Niche (Returbe) | Small-channel videos hitting 3× median | Median views | Ad revenue per median video at Tier-1 RPM (my arithmetic) |
|---|---|---|---|
| Fitness and health | 27.1% | 2,400 | $3–10 |
| History and documentary | **22.5%** | **6,300** | **$19–50** |
| True crime | 17.7% | **17,100** | $26–68 |
| Science and education | 15.4% | 2,600 | $8–21 |
| Tech and AI | 13.6% | 1,800 | $4–11, plus $4–27 in affiliates |
| Business and e-commerce | 10.4% | 2,200 | $7–18 |
| Finance and investing | **8.7%** | **1,200** | $6–14, plus $6–30 in affiliates |

These numbers reverse the per-view ranking. Finance has the best revenue per view and the worst small-channel odds. History and true crime have middling RPMs but the most reach, so a typical small history video earns several times what a typical small finance video does. Breakouts by small channels are real: in an August 2026 study of 2,996 breakout videos, 89.7% of those from channels under 100,000 subscribers drew more views than the channel had subscribers ([OverseerOS](https://www.overseeros.com/blog/can-small-youtube-channels-go-viral)).

Two conflicts need flagging. First, vidIQ calls fitness "saturated", yet Returbe shows it as the most open niche ([vidIQ](https://vidiq.com/blog/post/best-youtube-niches/)). The two fit together once you see fitness's median of only 2,400 views and its $1.23 measured RPM: the opening is real, but it monetizes poorly. Second, Returbe does not define its categories. Whether "history and documentary" includes faceless business documentaries is unknown.

Saturation is worst in the AI-native versions of these genres, not in the topics themselves:

- **AI news roundups.** "Dozens of channels cover the same launches within hours" of each other ([OutlierKit](https://outlierkit.com/resources/faceless-ai-news-youtube-channels/)).
- **Sleep history.** By September 2025, AI "boring history" channels were flooding YouTube with near-identical videos over three hours long ([404 Media](https://www.404media.co/ai-generated-boring-history-videos-are-flooding-youtube-and-drowning-out-real-history/)). The best-known operator, Adavia Davis, said copycats appeared within days of his promoting his tool ([Fortune](https://fortune.com/2025/12/30/ai-slop-faceless-youtube-accounts-adavia-davis-user-generated-content/)).
- **Geopolitics.** DFRLab found 26 AI-generated war-coverage channels with roughly 1.8–2 billion views, mixing real news with invented events ([DFRLab](https://dfrlab.org/2026/03/23/ai-generated-youtube-channels-co-opt-war-coverage-to-farm-nearly-two-billion-views/)).

Several established leaders are no longer growing. RealLifeLore and CaspianReport added zero net subscribers in the 28 days to December 13, 2026, and rSlash lost 10,000 ([vidIQ](https://vidiq.com/youtube-stats/channel/@reallifelore/); [vidIQ](https://vidiq.com/youtube-stats/channel/@caspianreport/); [vidIQ](https://vidiq.com/youtube-stats/channel/@rslash/)). New channels in those formats must win share from incumbents rather than ride a growing audience.

Business documentaries behave differently from news. Being "second or fourth to a story is normal", because audiences rewatch the same collapses told differently ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)). That suits a slow, research-heavy creator. The format's leaders average roughly 650,000–900,000 views per video: Company Man, Modern MBA and How Money Works (same source).

Policy risk follows production cheapness almost exactly. YouTube's July 13, 2026 clarification grouped non-monetizable "inauthentic" content into three categories ([Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/)):

1. **Generic or repetitive content:** templates, image slideshows, "characters put in the same situation over and over again".
2. **Unsatisfying or off-putting content:** shock formulas, animals in "exaggerated distress or peril", stitched AI clips with no narrative arc.
3. **AI personas presented as human experts** giving health, legal, financial or political advice.

The reused-content rules separately exclude "content that exclusively features readings of other materials you did not originally create". The same policy page explicitly allows AI tools that help deliver "a unique, well-researched, or creative narrative" ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)). Health adds a removal risk on top of demonetization under the medical misinformation policy ([YouTube Help](https://support.google.com/youtube/answer/13813322?hl=en-GB)). Fabricated true crime gets channels terminated, as it did "True Crime Case Files" ([Tubefilter](https://www.tubefilter.com/2025/02/14/youtube-true-crime-case-files-ai-crime-channel-terminated/)). On the other side, January 2026 rule changes made non-graphic discussion of suicide, self-harm, abortion and domestic or sexual abuse eligible for full ads; child abuse remains ineligible ([TechCrunch](https://techcrunch.com/2026/01/16/youtube-relaxes-monetization-guidelines-for-some-controversial-topics/)).

Enforcement in 2026 landed where the policy wording points:

- Five AI kids' channels were suspended from monetization after a February New York Times investigation ([Dexerto](https://www.dexerto.com/youtube/youtube-strikes-down-channels-after-investigation-into-bizarre-ai-content-for-kids-3326231/)).
- An AI music channel was demonetized for "off-putting content" on November 25 ([AI Musicpreneur](https://www.aimusicpreneur.com/ai-music-news/youtube-off-putting-content-policy-ai-music-channel-demonetized-2026/)).
- Creators reported a wave of "repetitive" and "inauthentic" demonetizations between November 16 and 23. One blog tallied about 65 public replies from YouTube's support team, 33 of which cited "generic or repetitive" content ([Cliptude](https://cliptude.com/learn/youtube-demonetized/)). Major outlets have not confirmed that wave, and no named faceless finance or AI-news channel has been reported among its casualties.

> **Update (December 19, 2026):** A larger vendor tally (BuildTuber, 182 matched channels) is covered in Part 4: 76% faceless, 68% with a repeated title template, and narrated history documentaries the largest group. No business or tech documentary channel was found to have publicly lost monetization.

| Overall rank | Genre | ≈ Total per 1,000 views (Tier-1, mature) | Small-channel opening | Policy risk | Est. hours per 10-min video | Verdict |
|---|---|---|---|---|---|---|
| 1 | Business and technology story documentaries | $15–34 | Medium–high; leaders average 650K–900K views per video | Low | 12–20 | **Primary pick** |
| 2 | AI-tool and software tutorials | $17–55 (B2B SaaS up to $70) | Medium (13.6%, median 1,800) | Low–medium | 4–9 | **Secondary pick** |
| 3 | Researched history and science documentaries | $12–27 | Best (22.5% / 15.4%) | Medium (templating, accuracy) | 10–20 | Strong alternative |
| 4 | Personal finance explainers | $17–60 | Worst (8.7%, median 1,200) | Medium (no AI "adviser"; SEBI in India) | 8–14 | High ceiling, hard entry |
| 5 | True crime, real cases only | $6–15 | Good (17.7%, median 17,100) | High if fabricated or graphic | 15–30 | Viable with care; weak profile fit |
| 6 | Geography and geopolitics | $8–20 | Weak (flat incumbents, AI war channels) | Medium–high | 12–25 | Middling |
| 7 | Psychology and philosophy | $7–15 | Weak in English, better in other languages | Medium | 6–12 | Middling |
| 8 | Careers, real estate, insurance, legal | $8–30 | Thin data | Medium–high for legal | 6–16 | Only with credentials |

*Rank combines earning potential and opportunity for a new solo channel. Hours are my estimates, extrapolated from OutlierKit's 16–28-hour planning estimate for an 11-minute business documentary ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)).*

#### Cheap formats are where pay and policy both collapse

Each avoid-list format fails on at least two counts: low pay, crowding, or direct policy exposure.

**Reddit-story narration** is the clearest case. It matches the reused-content rule's example of readings of material the creator did not write, and earns only about $2 per 1,000 views at scale. **Horror narration of other writers' stories** adds copyright exposure. The r/nosleep community went dark in 2020 to protest unpermitted monetization of its stories ([Tubefilter](https://www.tubefilter.com/2020/02/26/horror-subreddit-r-nosleep-goes-dark-to-protest-youtubers-stealing-their-stories/)). Original horror fiction is permitted, but pays near the bottom of the table.

**AI sleep-history at volume** is the most crowded AI format. Davis's network reportedly makes $40,000–60,000 a month on about 2 million views a day ([Fortune](https://fortune.com/2025/12/30/ai-slop-faceless-youtube-accounts-adavia-davis-user-generated-content/)). That works out to only about $0.67–1.00 per 1,000 views across a network that also runs kids', prank and gossip channels. Sleepless Historian, the best-documented AI sleep-history channel, showed as "Not monetized" on vidIQ on December 13, 2026 despite 720,000 subscribers; the reason is unknown ([vidIQ](https://vidiq.com/youtube-stats/channel/@sleeplesshistorian/)).

**AI music, lofi and ambient** lost a revenue leg this month. On December 4, 2026, YouTube began excluding "fully AI" tracks from YouTube Premium and YouTube Music subscription payouts and reducing their spread ([YouTube Blog](https://blog.youtube/news-and-events/youtube-ai-music-artist-protections/)). Tidal banned fully AI recordings from December 9 ([Engadget](https://www.engadget.com/2326812/tidal-is-banning-ai-generated-music/)). Sleep-channel guides say YouTube Premium earns several times ad revenue per view in this format ([FluxNote](https://fluxnote.io/guides/how-much-sleep-sounds-channel-makes)), so the payout exclusion cuts into the income these channels most depend on.

**AI kids' animation** has the lowest measured RPM, $0.33, with only 32% of views monetized ([AIR Media-Tech](https://air.io/en/air-data-findings/which-youtube-niche-makes-the-most-money-in-2026-ranked-by-real-rpm-and-cpm)). It also faces an advocacy campaign: in April 2026, more than 200 experts and organizations signed an open letter asking YouTube to bar AI content from YouTube Kids ([Tubefilter](https://www.tubefilter.com/2026/04/01/youtube-fairplay-kids-ai-open-letter/)).

**Shorts-first character, animal, quote and compilation channels** fail twice:

- **They pay almost nothing.** Most Shorts niches earn $0.07–0.20 per 1,000 views, and 11,000–34,000 Shorts views earn what 1,000 long-form views do ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-shorts-rpm-vs-long-form-how-much-do-shorts-earn-in-2026)).
- **They are the formats the July 2026 examples describe.**

India's most famous AI channel, the monkey-character channel Bandar Apna Dost, carries a headline estimate of $4.25 million a year. That is a Social Blade midpoint that cannot see audience geography or monetization status ([Kapwing](https://www.kapwing.com/blog/ai-slop-report-the-global-rise-of-low-quality-ai-videos/)), so it is a ceiling, not a template.

**AI news roundups** demand publication within four to six hours of a launch ([OutlierKit](https://outlierkit.com/resources/faceless-ai-news-youtube-channels/)), which a 5–15-hour week cannot support. **Health and medical explainers** combine the lowest adult-niche RPM with removal risk. **Hindi story channels** (mythology, horror, moral tales) earn so little that one with an 89% Indian audience made about $36 in a month despite a 650,000-view video ([Tribune/ANI advertorial](https://www.tribuneindia.com/news/business/indian-faceless-youtube-channels-show-wide-earnings-gap-ahead-of-new-monetization-rules/)). **Stock-tip finance** content runs into both YouTube's AI-adviser rule and India's SEBI regime.

### The pick: business and technology histories for Tier-1 viewers

#### Primary genre: documentaries about how companies, money and technology work

The recommended primary format is the 10–15-minute narrative documentary about a company, a business model, a financial episode or a technology's history. It uses all three of the creator's interest areas: tech and AI for the subjects, finance and business for the analysis, and history and science for the narrative form. It rewards exactly what the creator offers, a willingness to research from scratch. The format has proven faceless exemplars: Modern MBA averages about **794,000 views across 85 videos** ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)).

> **Update (December 19, 2026):** Length is now 10–20 minutes, set by the story and never padded. TV screens drive a growing share of long-form viewing, and an interview summary puts the genre's sweet spot at 15–20 minutes, while videos over two hours lost more than 90% of their viewing after a January 2025 algorithm change. Cadence is one documentary a week, two at most (Part 5).

Its sponsor economics are the strongest of the story formats. Business ranks third among Kolect's niches at $46.69 per 1,000 average views, behind home and lifestyle but above tech, education and finance ([Kolect](https://www.kolect.ai/guides/youtube-sponsorship-cost)). Finance and business brands such as Monarch, Klover and Shopify are among YouTube's most frequent sponsors ([Virev](https://virev.ai/blog/youtube-sponsorship-rates); [GetSponsored](https://getsponsored.io/youtube-sponsorship-statistics)). The niche also picks up the largest fourth-quarter ad lift. Policy risk is the lowest among the high-value genres, because a sourced narrative with a thesis is what YouTube's "well-researched" carve-out describes.

The strategic idea is to **frame business subjects as history**. That could mean a company's rise and fall, the business model behind a familiar product, or the history of a technology such as GPUs or credit cards. The aim is to borrow history and documentary's 22.5% breakout rate and 6,300-view medians while attracting business-grade sponsors. No dataset tests that combination, so the first 12–20 videos serve as the test.

Topics tied to US companies, US markets and US financial history should also tilt the audience toward the highest-paying viewers. This is reasoning, not measured data: no source publishes viewer-country share by niche.

The cost is time:

- **Planning estimate.** OutlierKit puts a solo 11-minute business documentary at **16–28 hours**: 4–8 hours of research and 6–10 of visual assembly ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)).
- **Agency estimate.** A documentary studio quotes five to seven working days per episode after the script is finished ([Creatune](https://www.creatuneagency.com/en/blog/how-a-youtube-documentary-episode-is-made/)).
- **With AI help.** Using AI for research summaries, first drafts, voice and map or chart generation, while a human owns the thesis, the sourcing and the visual curation, a realistic figure is 12–20 hours.

Vendor claims of 2–3 hours per 10-minute video ([GoFaceless](https://www.gofaceless.ai/en/blog/time-to-create-faceless-youtube-video)) describe templated workflows without research, which is the content July 2026 enforcement targets.

At 15 hours a week, the creator can make two documentaries a month. A policy-safe version has these features:

- An original thesis in each video.
- Sources shown on screen or in the description.
- A consistent narration voice: the creator's own, a cloned copy of their own, or a disclosed licensed AI voice.
- Varied visuals: maps, charts, annotated filings, archival material.
- A structure that changes from video to video.
- No AI "analyst" persona and no investment advice.

> **Update (December 19, 2026):** Automation changes the time budget. With the pipeline, a documentary takes about 1.25–1.5 hours of your time instead of 12–20, so cadence is limited by quality and policy rather than hours: one a week, two at most. The voice options are narrowed to your own voice or a clone of it (the licensed stock voice was dropped), and every sponsor read is in your real voice. The plan also adds an originality ledger per topic, one computed insight per documentary and a "what we cut" memo (Part 5, stages 1–4).

#### Secondary format: AI-tool and software workflow tutorials

The supporting format is screen-recorded tutorials. The best targets are AI and software tools for business, finance and research work rather than consumer gadgets. vidIQ puts enterprise and developer content CPMs at $20–30 against $5–12 for consumer tech ([vidIQ](https://www.vidiq.com/blog/post/most-profitable-youtube-niches)), and B2B buyers convert on recurring SaaS commissions.

This track compensates for the documentary channel's weaknesses:

- **It is fast to make.** A tutorial takes 4–9 hours, against 12–20 for a documentary.
- **It earns before monetization.** Affiliate links pay from the first video, before the channel qualifies for YouTube ads.
- **It has the deepest sponsor pool**, as shown in the first section.
- **Its policy risk is low.** A screen recording shows human input.

Its weaknesses are a low ad RPM, fast decay as tools change, and a middling 13.6% breakout rate.

> **Update (December 19, 2026):** The playbooks research (Part 4) found faceless AI-tool tutorial leaders rare: the leading Notion, Canva, Midjourney and n8n tutorial channels all show a presenter, and tracker models put tutorial ad RPMs at only about $1–3. Faceless tech channels succeed where the screen is the product. The plan now requires an original test result in every tutorial, numbered series that become complete courses, at most one or two launch comparisons a month, a written guide with a downloadable template, and a fixed response order when a tutorial goes out of date. Recurring affiliate terms: n8n 30% for 12 months, Make 35% for 12 months; Notion's program is closed.

It belongs on a separate channel or a clearly separate series, because YouTube judges a channel as a set of videos and search-driven tutorials draw a different audience from browse-driven documentaries.

**How to split the time depends on the hours available:**

- **About 15 hours a week:** two documentaries and two tutorials a month.
- **About 10 hours:** one or two documentaries and two tutorials.
- **Closer to 5 hours:** reverse the order. A documentary every three or four weeks is too slow to finish a 12–20-video test within a year, so make weekly tutorials the primary format and a monthly documentary the experiment.

> **Update (December 19, 2026):** Superseded. Because the pipeline cuts documentary time to about 1.25–1.5 hours, documentaries stay primary at any budget: one documentary and one tutorial a week, two of each at most. Extra hours go into owned outputs and quality, not more videos (Part 5, "How much the pipeline can produce").

Each documentary script should also yield two or three 60–90-second narrative clips. These serve as Shorts and as a funnel to long-form, not as a source of income. From February 1, 2027, a channel needs 10 million Shorts views in the trailing 90 days to earn anything from the Shorts revenue pool ([YouTube Help](https://support.google.com/youtube/answer/12843009?hl=en)).

> **Update (December 19, 2026):** Revised to 1–2 Shorts a week in total, not 2–3 per documentary, each linked to its long video. YouTube cuts run 30–60 seconds, because a Short over a minute with any Content ID claim is blocked worldwide; TikTok and Facebook cuts run 61–90 seconds, because TikTok pays only for videos of a minute or more. See Part 4 and Part 5, stage 13.

#### Language: English for Tier-1 viewers, with free dubs into Indian languages

On total income, English aimed at Tier-1 viewers beats Indian languages in this genre. The gap varies a great deal by genre:

- **Finance (vendor estimates).** A Hindi finance video earns about ₹100 per 1,000 views; an English one with 30% US viewers blends to about ₹265 ([upGrowth](https://upgrowth.in/youtube-cpm-india-guide/)). Hindi needs about **2.7 times the views** to match on ads.
- **Story genres.** A Hindi moral-story channel earned about $0.39 per 1,000 views, against $5.10 for an English world-affairs explainer ([Tribune/ANI advertorial](https://www.tribuneindia.com/news/business/indian-faceless-youtube-channels-show-wide-earnings-gap-ahead-of-new-monetization-rules/)). That gap is about **13 times**.

That likely explains the apparent conflict between a 20-times US–India CPM gap and vidIQ's claim that US viewers are worth 3–5 times more. The first compares ad prices by country; the second most plausibly reflects channels whose audiences already mix both, although vidIQ does not say how it calculated the figure. One vendor claims Hindi finance draws 8–12 times the views of English ([Fluxnote](https://fluxnote.io/guides/youtube-finance-channel-india-2026)). If that holds, Hinglish finance could win on ads alone.

Sponsorship tips the balance back to English:

- **Fewer Indian creators sell sponsorships.** 3.7% of India-based channels had any sponsor in a year, against 17.8% in the US and 26% in the UK ([Virev](https://virev.ai/blog/youtube-sponsorship-rates)).
- **Indian audiences are priced lower.** One sponsorship-rate report applies a 0.4× multiplier to Indian audiences ([YTCalculators](https://ytcalculators.com/youtube-sponsorship-rates-report-2026/)).
- **SEBI restricts finance deals.** SEBI's 2024–2025 circulars bar regulated brokers and fund houses from associating with unregistered creators who give advice or claim returns ([YourStory](https://yourstory.com/2025/01/sebi-tightens-grip-on-unregistered-financial-advisors)). Its Common Advertisement Code, notified on October 8, 2026, classes creators with more than 500,000 followers as "celebrities" and explicitly covers AI avatars ([KS&K](https://ksandk.com/capital-markets/sebi-common-advertisement-code-2026/)).
- **AI-voiced sponsor reads need labels.** India's advertising regulator ASCI will require labels on AI-voiced or virtual-presenter ads from about January 2027 ([afaqs](https://www.afaqs.com/news/advertising/asci-releases-guidelines-for-responsible-labelling-of-ai-generated-ad-content-12589347)).

YouTube's auto-dubbing makes English-first the dominant setup. Since February 4, 2026 it has been open to all creators in 27 languages ([YouTube Blog](https://blog.youtube/news-and-events/youtube-auto-dubbing-expressive-speech/)). It dubs from English into Hindi, Tamil, Telugu, Bengali, Malayalam and Punjabi; Marathi, Kannada and Gujarati are not listed ([YouTube Help](https://support.google.com/youtube/answer/15569972?hl=en)). One English script can therefore reach Indian viewers at no extra production cost. YouTube has published no revenue data for dubbed tracks.

If the creator would rather build in an Indian language, the best options are Hinglish business-history and AI-tool explainers, which vendor estimates put at roughly ₹50–200 per 1,000 views ([IdentityKit](https://www.identitykit.in/blog/youtube-rpm-india-niche-2026)). Stock tips and story channels are not worth it.

### Expect nothing for a year, then $60 to $38,000 a month

Base rates set expectations before any genre choice. vidIQ's July 2026 analysis of more than 61 million channels found that 40.6% ever reached 1,000 subscribers, **7.9% reached 10,000 and 1.3% reached 100,000** ([vidIQ](https://vidiq.com/blog/post/best-youtube-niches/)). Among channels that uploaded 52 or more videos in a year, 30.8% crossed 1,000 subscribers within that year ([vidIQ](https://vidiq.com/research/youtube-uploads-1000-subscribers/)). After monetization, income stays concentrated. In AIR's panel, the top 10% of channels earned 58% of ad revenue, and the typical first full month for a newly monetized channel under 10,000 subscribers paid **$88** ([AIR Media-Tech](https://air.io/en/air-data-findings/youtube-monetization-statistics-2026)).

The monetization bar also rises soon. From February 1, 2027, new applicants need 1,000 subscribers plus **8,000 watch hours in 12 months** ([YouTube Help](https://support.google.com/youtube/answer/12843009?hl=en)). That is 480,000 minutes. If viewers watch about five minutes of a 12-minute documentary (my assumption), the channel needs roughly 96,000 views in a year. At 25–30 videos a year, that is about 3,200–3,800 views per video. That average sits above the small-channel medians for business (2,200) and science (2,600), but below history and documentary (6,300). The history framing therefore matters for qualifying in the first place, not just for growth.

**Documentary channel (primary), estimated monthly earnings by stage**

| Stage | Typical timing | Monthly long-form views | Tier-1-heavy English (60%+ US/UK/CA/AU) | India-heavy (80%+ India) |
|---|---|---|---|---|
| Build, before monetization | Months 0–9+ | Under ~30K | $0 | $0 |
| Newly monetized (~1K–10K subscribers) | Roughly months 9–18 | 20K–100K | $60–800; midpoint ~$250 | $10–150; midpoint ~$40 |
| Growing (~10K–100K subscribers) | Year 2 onward | 100K–500K | $300–8,000; midpoint ~$2,250 | $50–1,500; midpoint ~$400 |
| Established (~100K–500K+ subscribers) | Years 2–4, a small minority | 1M–3M | $5,000–38,000; midpoint ~$14,500 | $1,000–7,500; midpoint ~$2,200 |

*My arithmetic. Assumptions:*

- *Ads: Tier-1 RPM $3–8 (midpoint $5). India-heavy $0.50–1.50 (midpoint $0.80), from Indian agency estimates of ₹60–250 per 1,000 views for business and finance content ([IdentityKit](https://www.identitykit.in/blog/youtube-rpm-india-niche-2026); [New Money Matrix](https://newmoneymatrix.org/youtube-rpm-in-india-by-niche-2026-which-niches-pay-the-most-and-the-least/)).*
- *Sponsors: priced at Kolect's $33–41 per 1,000 average views. Zero to two deals a month while growing; one or two when established.*
- *Indian deals: ₹30,000–80,000 per integration for a ~50,000-subscriber channel ([Zappler](https://zapplrmedia.com/blog/indian-creator-pricing-benchmark-2026)).*
- *Affiliate income ignored. Figures are before tool costs and tax.*

**Tutorial track (secondary), estimated monthly earnings by stage**

| Stage | Monthly views | Tier-1-heavy English | India-heavy |
|---|---|---|---|
| Before monetization (affiliate links work from day one) | 5K–30K | $10–300; midpoint ~$75 | $0–50 |
| Monetized and growing (~1K–50K subscribers) | 30K–200K | $120–6,000; midpoint ~$1,150 | $20–500; midpoint ~$100 |
| Established (~100K+ subscribers) | 500K–1.5M | $6,500–50,000; midpoint ~$15,000 | $500–4,000; midpoint ~$1,200 |

*My arithmetic. Assumptions:*

- *Ads: Tier-1 RPM $2–6. India-heavy RPM of ₹50–140 per 1,000 views for AI-tool content ([IdentityKit](https://www.identitykit.in/blog/youtube-rpm-india-niche-2026)).*
- *Affiliates: $2–15 per 1,000 views, assuming 0.5–2% link click-through and 1–3% paid conversion, neither measured on YouTube. Indian buyers convert into USD software subscriptions less often, and Amazon India pays only about 2–3% on electronics.*
- *Sponsors: Kolect's tech rate of $45.27 per 1,000 average views.*
- *Anchors: the unverified 38,000-subscriber case above totaled $17,000 in one period. Trackers model AI Search, with 703,000 subscribers, at $3,000–11,000 a month in ads ([OutlierKit](https://outlierkit.com/resources/faceless-ai-news-youtube-channels/)).*

Three cautions apply to both tables:

1. **The established rows describe outcomes reached by roughly one channel in 77.** Their top ends need Tier-1-heavy audiences, fourth-quarter timing and steady sponsor sales at once. Assuming the all-niche $2.30 median RPM instead would put an established documentary channel's ad income at $2,300–6,900.
2. **Timing works against a December launch.** January RPMs run about a third below November's, and the first monetized months will likely fall in the second half of 2027.
3. **Every figure carries an unquantified risk of falling to zero overnight**, because demonetization applies to the whole channel.

> **Update (December 19, 2026):** Section 1.4 of Part 1 combines these two tables with the newsletter, Facebook and other income lines and the pipeline's running costs.

The test should come before that commitment. Start by listing 50 or more video ideas. Then use an outlier tool on faceless channels within about ten times your size to confirm that several small channels in the format repeatedly beat their own medians. Check competitors' descriptions for recurring sponsors. Publish 12–20 videos over three to five months, and judge on click-through rate, average view duration and whether any video reaches three times your own median, not on subscriber count ([OutlierKit](https://outlierkit.com/resources/youtube-growth-strategy-small-channels/)). Pivot within the niche, by changing the angle, format or sub-topic, before abandoning it. No study shows that switching niches beats persisting.

### Conclusion

The most useful correction is that "high-RPM niche" is a property of the viewer and the sponsor, not the topic. Finance's famous premium nearly disappears with non-Tier-1 viewers and comes with the worst small-channel odds. Once sponsorship sells, most genres converge in the same $14–29 band per 1,000 views. That turns the real question into which genre can carry one part-time person to 100,000 subscribers without tripping policy. In December 2026 the evidence favors formats where research is visible on screen.

Cheapness has inverted. Every format AI made nearly free is now what the July 2026 rules, the December 2026 music-payout cut and platform demotion target. The creator's willingness to research from scratch is therefore the moat, not a cost to minimize. The recommended combination of business subjects told as history is a reasoned bet that pairs history's breakout odds with business sponsors' budgets, but no dataset tests it directly, so the first 20 videos are the experiment. Davis's prediction that well-funded media companies will dominate AI long-form after 2027 threatens volume plays far more than a single creator with a distinct thesis and a consistent voice.

## Part 4. How other faceless channels and platforms work

*Source file: `reports/Faceless channel playbooks across platforms.md` (December 15, 2026). Report title: "Faceless Leaders Compound Depth, Not Volume". Question it answers: How do other faceless channels and other social media platforms work, and is there anything we could use? Included in full, with its headings moved one level down. Notes marked "Update (December 19, 2026)" show where later work changed a conclusion.*

The faceless channels still compounding in December 2026 win on research depth, a recognizable voice or visual system, and audiences they own. Output volume does not separate them, and the highest-volume operations either stagnate or run on paid human labor. In business and tech documentaries, the one clear post-2023 breakout, Fern, is a studio of about 60 people spending **500–1,000 labor hours per film**. The solo winners, Modern MBA and Asianometry, spend weeks per video reading primary documents. The highest-volume channels, Logically Answered at 16 uploads a month and Wall Street Millennial at about 150 a year, are flat or shrinking. Faceless AI-tool tutorial leaders turned out to be rare: the leading channels checked for Notion, Canva, Midjourney and n8n tutorials all show a presenter. Faceless tech education survives where the visuals are the product, meaning diagrams or the software itself, and it earns from products, sponsors and newsletters more than from ads. Short-form scale is bought: Zack D. Films pays **$1,000 per human-animated clip, 40 clips a week**, and earns a small fraction per view of long-form channels. Shorts are therefore a funnel, and they work best as fewer, linked cuts. Off YouTube, platforms pay creators who are already established to cross-post, while email, podcasts and licensing reward owned, sourced libraries. Measured against the [pipeline plan](#part-5-the-automated-pipeline-plan-revised-december-19-2026), most YouTube-side defenses already exist: quote-verified scripts, evidence visuals, a license ledger, rotating story structures, native A/B tests and a Playwright drift detector. The real gaps are an owned-audience layer (newsletter, written guides, podcast edition) and human-read sponsor segments with an own-voice default. The plan also needs Shorts linking and a lower Shorts dose, and it misses a few platform rules (TikTok's API audit, the Content ID block on Shorts over 60 seconds). Above all, it should treat volume as a risk rather than a revenue lever. The evidence is uneven. Most channel revenue figures are tracker models, and no AI-narrated business documentary channel has been verified at scale, so this plan would be partly pioneering.

> **Update (December 19, 2026):** "The pipeline plan" in this report means the December 14 version. All of the report's recommendations were added to the plan on December 19; Part 5 is the revised plan.

### Documentary leaders run on research hours, not upload volume

Momentum in faceless business and tech documentaries is concentrated in a few channels. Of 17 candidates checked in December 2026, **Fern added 70,000 subscribers and 40.3 million views in 28 days**, far ahead of the next tier of Moon, ColdFusion, Economics Explained, How Money Works and Aperture ([vidIQ](https://vidiq.com/youtube-stats/channel/@fern-tv/)). Many of the genre's best-known names are flat on subscribers even while views hold. Wendover, How Money Works and Company Man all showed zero net change on 2.5–6.4 million views in the same window ([vidIQ: Wendover](https://vidiq.com/youtube-stats/channel/@wendoverproductions/); [vidIQ: How Money Works](https://vidiq.com/youtube-stats/channel/@howmoneyworks/); [vidIQ: Company Man](https://vidiq.com/youtube-stats/channel/@companyman114/)). Fern relaunched in July 2023 and grew from 2.3 million subscribers in March 2025 to 5.77 million by December 2026 ([Business of TV](https://businessoftv.substack.com/p/youtube-documentary-channels-tv-producers); [vidIQ](https://vidiq.com/youtube-stats/channel/@fern-tv/)). It is not an AI pipeline. It runs on **about 60 employees and freelancers**, roughly 30 projects in parallel, two to four months of animation and sound per film, and script reviews by an editor-in-chief and a fact-checking team ([AI summary of Fern's origin video](https://gist.ly/youtube-summarizer/the-origin-story-of-fern-behind-the-scenes)). No AI-narrated business documentary channel launched since 2023 could be verified at scale. The AI-native channels that turned up are news and futurism roundups with 150,000–560,000 subscribers, and their narration methods are unconfirmed ([OutlierKit](https://outlierkit.com/resources/faceless-youtube-channels/)). The slot is open, but no one has yet shown that an AI-narrated channel can win it.

The solo winners show where a pipeline's leverage lies. Modern MBA describes itself as "one person" running a "2–4 week process that takes hundreds of hours." It works from financial statements and says all of its analysis is original, built on "10+ years of professional experience in corporate America" ([Modern MBA on Patreon](https://www.patreon.com/c/modernmba)). Asianometry's creator reads the biggest available textbook on a topic, preferring older ones. For one video he read about 30 papers and three textbooks in a weekend. He scripts every part ("the more you script it, the less editing you have to do") and **builds the charts while he writes** ([Hear This Idea](https://hearthisidea.com/episodes/asianometry)). LEMMiNO's first draft on the JFK assassination ran about 50,000 words before he narrowed it to the Book Depository alone ([LEMMiNO Q&A](https://rosetta.to/u/lemmino/5-000-000-q-a)). How Money Works' Darin Soat, a former investment banker, wrote in "protected hours" while still banking and outsourced the editing ([Rational Reminder](https://rationalreminder.ca/podcast/276)). In every case the moat is primary documents read through a professional lens. Claude can do the reading of filings, transcripts and papers at scale. Choosing the thesis, deciding what matters and deciding what to cut are the parts nobody in this genre has automated. Even Wendover's Sam Denby, after 11 years of biweekly uploads with a writing team, says his predictions of what will work are right only "about 70%" of the time ([AI summary of his Oxford Union interview](https://summify.io/discover/wendover-productions-sam-denby-interview-at-the-oxford-union-_q8k3q)).

Upload frequency does not separate winners from losers. Fern grows at four uploads a month, Asianometry at seven and Aperture at twelve. Logically Answered posted **16 videos in 28 days**, yet its monthly subscriber gains fell from 15,000–35,000 in mid-2025 to almost nothing, and its monthly views fell to 1.58 million ([vidIQ](https://vidiq.com/youtube-stats/channel/@logicallyanswered/)). Wall Street Millennial has posted 988 videos since 2020 and stayed at 366,000–373,000 subscribers all year ([vidIQ](https://vidiq.com/youtube-stats/channel/@wallstreetmillennial/)). Volume is not fatal, but it does not compound on its own. Going dark, by contrast, is reliably expensive. MagnatesMedia's monthly views fell from 5.08 million to 458,000, **about 91%**, within 19 months of its last tracked upload, and its creator now sells a YouTube course ([vidIQ](https://vidiq.com/youtube-stats/channel/@magnatesmedia/); [Whop](https://whop.com/magnates/magnatesmedia-youtube-course/)). PolyMatter's monthly views fell from 580,000 in May 2026 to 111,000 in November, four months after its last upload ([vidIQ](https://vidiq.com/youtube-stats/channel/@polymatter/)). Evergreen catalogs decay more slowly: LEMMiNO still draws 1.2–2.7 million views a month without a single 2026 upload ([vidIQ](https://vidiq.com/youtube-stats/channel/@lemmino/)).

| Channel | How it is made | Uploads, 28 days to Dec 14, 2026 | Recent trajectory | Money beyond ads |
|---|---|---|---|---|
| Fern | ~60-person studio; 500–1,000 labor hours per film; fact-check team | 4 | +70K subscribers, 40.3M views | Sponsors on ~83% of uploads; launching a newsletter |
| Modern MBA | One person; 2–4 weeks and "hundreds of hours" per video | 1 | +13K subscribers | Optional Patreon; calls ad revenue "poor" |
| Asianometry | Solo; textbooks and papers; charts built while scripting | 7 | Monthly views +84% in a year | Audio and transcripts in Stratechery Plus; almost no sponsors |
| How Money Works | Ex-banker narrates; editing outsourced | 4 | Flat subscribers, 6.4M views | Sponsors on ~85% of uploads; daily newsletter |
| Wendover | Writing team; biweekly for ~11 years | 2 | Flat subscribers, 4.4M views | Creator part-owns Nebula; sponsors on ~85% of uploads |
| Logically Answered | High-volume stock-footage narration | 16 | Gains near zero; views falling | — |
| Wall Street Millennial | ~150 videos a year; charts and filings | 6 | +1K subscribers | — |
| MagnatesMedia | Dormant since early 2025 | 0 | Monthly views −91% | Sells a YouTube course |

*Sources: vidIQ channel pages linked above and for [Modern MBA](https://vidiq.com/youtube-stats/channel/@modernmba/) and [Asianometry](https://vidiq.com/youtube-stats/channel/@asianometry/); production details from the creator sources cited in the text; sponsor shares from SponsorRadar for [Fern](https://sponsorradar.com/channels/fern-tv), [How Money Works](https://sponsorradar.com/channels/howmoneyworks), [Wendover](https://sponsorradar.com/channels/wendoverproductions) and [Asianometry](https://sponsorradar.com/channels/asianometry); [Stratechery](https://stratechery.com/2025/an-interview-with-jon-yu-about-youtube-and-making-semiconductors/). Tracker figures are modelled, and subscriber counts are rounded.*

Audiences in this genre attach to one narrator. When a writer voiced How Money Works' sister channel, viewer pushback sent Darin back to the microphone ([Rational Reminder](https://rationalreminder.ca/podcast/276)). Fern kept its original narrator even after he stepped back from the core team ([AI summary of Fern's origin video](https://gist.ly/youtube-summarizer/the-origin-story-of-fern-behind-the-scenes)). No brand was found refusing AI-narrated channels, but the friction around AI voices is specific and documented. The sponsorship agency ADOPTER Media writes limits on AI voice-cloning for host-read ads into its insertion orders and calls AI-read "personal" endorsements "disingenuous and unethical" ([ADOPTER](https://adopter.media/?p=724)). Google's guidance to advertisers credits a human voice with a **12% higher conversion rate** ([Tubefilter](https://www.tubefilter.com/2026/08/31/google-youtube-guidelines-for-advertisers-human-voices/amp/)). YouTube's July 2026 clarification makes "AI personas presented as human experts" on financial topics non-monetizable ([Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/)). Voices are also being stolen: ColdFusion's creator got a channel to remove 12 videos narrated with an AI copy of his voice ([ColdFusion on X](https://x.com/ColdFusion_TV/status/1993579023835054469)). YouTube requires no disclosure for "cloning one's own voice to create voice overs or dubs" ([YouTube Help](https://support.google.com/youtube/answer/14328491)). The setup this evidence supports is a clone of the creator's own voice for narration, with every sponsor read recorded in the creator's real voice.

Sponsorship, not AdSense, is the genre's main income beyond ads. SponsorRadar detects sponsors on about 85% of uploads at How Money Works and Wendover, 83% at Fern, and about half at ColdFusion and Economics Explained. Asianometry, with nearly a million subscribers, has had almost none ([SponsorRadar: How Money Works](https://sponsorradar.com/channels/howmoneyworks); [SponsorRadar: ColdFusion](https://sponsorradar.com/channels/coldfusion); [SponsorRadar: Asianometry](https://sponsorradar.com/channels/asianometry)). Asianometry's case shows that sponsorship takes deliberate selling rather than arriving automatically with size. The buyers are overwhelmingly software, AI-tool, privacy, fintech and learning brands such as Brilliant, Odoo, Incogni, Ground News, Monarch, Boot.dev, Wispr Flow, Lovable and Gamma. They are the same kinds of products the tutorial channel would cover. How Money Works' media kit sells a 60–90-second integration "within the first 30% of the video" plus a newsletter ad. It claims 1.3 million views per video, and by my arithmetic about 54% of its audience is in the US, Canada, the UK and Australia ([Passionfroot](https://passionfroot.me/how-money-works)). Darin turns down crypto sponsors offering two to three times his usual rate ([Rational Reminder](https://rationalreminder.ca/podcast/276)). Patreon brings in low thousands of dollars a month at around a million subscribers. LEMMiNO has 1,331 paying patrons, and older figures put Asianometry at about $3,464 a month and Economics Explained at about $1,589 ([Graphtreon: LEMMiNO](https://graphtreon.com/creator/lemmino); [Graphtreon: Asianometry](https://graphtreon.com/creator/asianometry); [Graphtreon: Economics Explained](https://graphtreon.com/creator/economicsexplained)). Creators are adding owned channels as a hedge. Darin argues a newsletter "could be easier to sell than a YouTube channel" and calls channels "pretty bad businesses" because of key-person and algorithm risk ([Rational Reminder](https://rationalreminder.ca/podcast/276)). Fern is starting a newsletter as its third pillar.

For the pipeline, the lesson is that its roughly one hour of human time per documentary replaces research labor, not the lens. The plan's script checkpoint already asks the creator to write or approve the thesis and ending. Two additions are new. The first is a **"what we cut" memo** at the script checkpoint, borrowed from LEMMiNO's scope discipline. The second is a rule that **every documentary carries one computed insight**, such as a margin, unit economics, cash burn or a market-share shift, drawn as a chart. That rule follows Modern MBA's practice of original analysis over restating Wikipedia. A finished-video buffer of two or three episodes guards against MagnatesMedia-style decay in busy weeks.

### Three topic engines and TV-ready packaging produce the breakouts

The top-five lists of these channels repeat three topic engines. The first is **famous consumer brands in decline**. Company Man's "The Decline of Pizza Hut...What Happened?" has 4.42 million views and its KFC sequel 3.94 million, and Modern MBA's "Fried Chicken Wars: The Fall of KFC in America" has 3.53 million ([vidIQ: Company Man](https://vidiq.com/youtube-stats/channel/@companyman114/); [vidIQ: Modern MBA](https://vidiq.com/youtube-stats/channel/@modernmba/)). The second is **frauds with a dollar figure**, led by ColdFusion's "How to Lie Your Way to $34 Billion [Nikola Motors Fraud]" at 6.4 million ([vidIQ](https://vidiq.com/youtube-stats/channel/@coldfusion/)). The third is **news-pegged "what's really going on" explainers**. ColdFusion's "Volkswagen is in Serious Crisis" reached 1.49 million views in about 13 days, How Money Works' "It Turns Out Layoffs Have Consequences" drew 2.35 million in about 2.4 days, and Fern's news-pegged reconstruction "Mapping the Trump Shooting" passed 22 million ([vidIQ: ColdFusion](https://vidiq.com/youtube-stats/channel/@coldfusion/); [vidIQ: How Money Works](https://vidiq.com/youtube-stats/channel/@howmoneyworks/); [vidIQ: Fern](https://vidiq.com/youtube-stats/channel/@fern-tv/)). "Hidden mechanism" stories also travel well, such as Wendover's "How Airlines Quietly Became Banks" at 7.37 million ([vidIQ](https://vidiq.com/youtube-stats/channel/@wendoverproductions/)). Tech-company histories are a smaller but loyal lane, shown by Asianometry's "Why the Soviet Computer Failed" (4.17 million) and "The Tragedy of Compaq" (1.61 million) ([vidIQ](https://vidiq.com/youtube-stats/channel/@asianometry/)).

The two speeds pay differently. News pegs create spikes but decay fast once a channel stops, as PolyMatter showed. Evergreen biographies keep earning: Business Casual's catalog, about 90% evergreen with an average length near 11 minutes, averaged roughly **1.1 million views per video across 91 videos** ([OutlierKit](https://outlierkit.com/channel/businesscasual)). Business stories also tolerate lateness. A teardown of the genre notes that being "second or fourth to a story is normal" because audiences rewatch the same collapses told differently ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)). The slate that fits a part-time operator is mostly evergreen rise-and-fall and business-model stories, with about one news-pegged crisis explainer for every two or three evergreen episodes. The plan's weekly topic checkpoint cannot turn a news peg around in two or three days. It needs a **fast lane**: a 24-hour research pack on a breaking story with a same-day go or no-go, capped at about once a month because fast turns are the most expensive in human attention. Topic discovery itself is now partly native to YouTube. Studio's Research tab replaced the Trends tab on desktop and surfaces other channels' breakout videos ([Uppbeat](https://uppbeat.io/blog/creator-news/youtube-studios-new-insights-and-research-tabs-explain-your-analytics-and-help-you-find-your-next-video-idea)), and Spotter shut its public ideation suite in October 2025, partly because platforms were building the feature in ([Tubefilter](https://www.tubefilter.com/2025/10/22/spotter-studio-shutdown-layoffs/)). That supports the plan's in-house outlier scoring through the Data API, with the Research tab as a manual cross-check.

Packaging rules have shifted toward honesty, because YouTube's native Test & Compare tool tests up to three titles, thumbnails or combinations and **picks the winner by watch time, not click-through rate** ([YouTube Help](https://support.google.com/youtube/answer/16391400?hl=en)). A curiosity gap that the video does not pay off loses the test. Published results are single anecdotes, such as a 54% to 46% watch-time split ([vidIQ](https://vidiq.com/blog/post/youtube-launches-new-thumbnail-testing-tool/)), so the lift is unknown. YouTube's own guidance is that "the thumbnail makes a promise that the intro has to fulfill," within the first 5–10 seconds and without logos or slow intros ([YouTube Blog](https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/)). Realistic retention targets come from vidIQ: about **30% average percentage viewed** for 6–9-minute education videos, and at least 60% of viewers still watching at 30 seconds ([vidIQ](https://vidiq.com/blog/post/increase-audience-retention-youtube/)). No rigorous study ties open loops or re-hooks to watch time. The proven title shapes include decline plus a question, fraud plus a number, hidden mechanism, and hunt, heist or infiltration. They create a tension, though. Company Man's "Decline of…" cluster works, but 68% of the demonetized channels matched in a vendor's tally of the November–December 2026 wave used a repeated title template ([BuildTuber](https://buildtuber.com/blog/youtube-demonetization-study-265-channels)). The resolution is to rotate among several proven shapes and carry series identity in playlists and thumbnail design rather than in identical title strings.

The television set is now where long-form watch time and ad money concentrate for Tier-1 viewers. YouTube took a record **15.8% of all US TV viewing time** in August 2026, about twice Netflix's share ([Tubefilter](https://www.tubefilter.com/2026/10/22/nielsen-the-gauge-youtube-record-watch-time-share-us-tv/)). Living-room screens drove more than a third of YouTube's third-quarter 2026 ad revenue, and TV sets account for 45% of in-home YouTube viewing in the UK ([OutlierKit compilation](https://outlierkit.com/resources/youtube-tv-viewers-creator-strategy/)). Spotter and Agentio data reported by Digiday say 72% of creator-TV viewers watch more than three episodes per session and about 40% of views come from videos more than 30 days old ([Digiday](https://digiday.com/future-of-tv/long-form-creators-eye-taking-over-tvs-and-chasing-bigger-brand-budgets/)). TV viewers also pay less attention: in a TVision panel of 5,000 US homes, YouTube's primetime attention-to-duration ratio was 17.6%, against 26.2% for premium streaming apps ([Tubefilter](https://www.tubefilter.com/2026/02/12/youtube-netflix-tv-screen-attention-report-tvision/)). That argues for narration that still makes sense to someone half-watching: spoken signposts, chapters, large chart labels and poster-like thumbnails. Length is not a safe lever. Little Dot Studios found that a January 2025 algorithm update cut viewing of videos over two hours by **more than 90%** within three months ([Tubefilter](https://tubefilter.com/2026/02/12/little-dot-youtube-video-length-whitepaper-viewer-habits-2026)). An AI summary of a Denby interview puts the sweet spot at 15–20 minutes ([Summify](https://summify.io/discover/wendover-productions-sam-denby-interview-at-the-oxford-union-_q8k3q)). Aperture's most-viewed video is an "(Extended)" cut with 7.22 million views ([vidIQ](https://vidiq.com/youtube-stats/channel/@aperturethinking/)). The evidence supports 10–20-minute episodes whose length follows the story. It also supports occasional 45–90-minute "full story" compilations of related episodes for TV sessions, provided they carry new bridging narration so they do not read as reused content. No source publishes documentary RPM by length or by device.

Visual novelty is not what drives views in this genre. Company Man reaches millions with stock photos and simple logo animations, and Wall Street Millennial uses charts, filings and screen-recorded data ([OutlierKit](https://outlierkit.com/resources/faceless-business-documentary-channels/)). How Money Works already used Storyblocks footage and AI-generated background graphics in 2023 ([Rational Reminder](https://rationalreminder.ca/podcast/276)). The genre's one documented copyright fight was between look-alikes: MagnatesMedia's creator said Business Casual filed **three copyright strikes** against him over "a couple of seconds of similar footage." That account comes from a secondhand summary ([Glasp summary](https://glasp.co/youtube/aJLdLb9dwAY)). At the high end, Fern's 3D look is unreachable for a solo operator. At the low end it is now commoditized: tutorials sell "Fern-style" AI documentary workflows built on Claude, Higgsfield and Seedance ([AI summary of a tutorial](https://gist.ly/youtube-summarizer/how-to-create-viral-ai-documentaries-like-fern)). YouTube requires disclosure only for realistic synthetic depictions. Charts, illustrations and stylized imagery are exempt ([YouTube Help](https://support.google.com/youtube/answer/14328491)). The defensible visual position is data journalism: self-built charts, highlighted filings, maps and timelines. AI reenactments of real people or events would add disclosure duties and misinformation risk. The plan's mix rules (at least 40% evidence visuals, at most 25% AI-generated, no realistic AI images of real people) already encode this position. Two small additions would help. One is a check that stops the same popular stock clip from recurring across videos. The other is a deliberate house style that does not imitate any rival's look.

### Faceless tutorial channels survive only where the screen is the product

The tutorial side holds the biggest surprise: **faceless AI-tool tutorial leaders are rare**. A December 2026 check of frames sampled from recent uploads of eight candidate channels confirmed Fireship, ByteByteGo, AI Explained, Two Minute Papers and bycloud as faceless. Howfinity and Teacher's Tech, often listed as faceless, now show presenters on camera, and Howfinity's thumbnails carry HubSpot Media branding ([Howfinity feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCrSvDunJEc1CME4-KvhW_3Q); [Teacher's Tech feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCO66zvpQorlNfs_7hFCfmaw)). The visible leaders for Notion, Canva, Midjourney and n8n-style automation tutorials, including Skill Leap AI, Future Tech Pilot, Tao Prompts, Leon van Zyl and Nate Herk, are all presenter-led ([Skill Leap AI feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCwSozl89jl2zUDzQ4jGJD3g); [Leon van Zyl feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCtevzRsHEKhs-RK8pAqwSyQ)). Faceless channels thrive where the visuals are the product. ByteByteGo builds animated system diagrams and averages about 399,000 views per video. Core Dumped reached **518,000 subscribers from just 54 animated computer-science videos** since December 2023 ([vidIQ: ByteByteGo](https://vidiq.com/youtube-stats/channel/@ByteByteGo/); [vidIQ: Core Dumped](https://vidiq.com/youtube-stats/channel/@coredumpped/)). Course libraries such as Net Ninja, Simon Sez IT and ExcelIsFun record the software itself. Long-form analysts such as AI Explained (462,000 subscribers from 166 videos, with a median length of about 31 minutes) put papers and system cards on screen ([latent.space](https://latent.space/best/youtube/)). The volume model sits at the other extreme. WorldofAI has posted 1,308 videos at about 31,000 views each, and none has passed 404,000 ([vidIQ](https://vidiq.com/youtube-stats/channel/@intheworldofai/)).

Generic tool tutorials are saturating. One tracker indexes **2,435 "AI Coding" channels**. Late-2026 momentum among established tutorial channels is weak: Skill Leap AI grew 0.9% in 30 days with "view momentum slowing," Teacher's Tech grew 0.6% and is "decelerating," and Code With Antonio shrank 0.1% ([developereducators: Skill Leap AI](https://developereducators.com/channel/skillleapai/); [Teacher's Tech](https://developereducators.com/channel/teacherstech/); [Code With Antonio](https://developereducators.com/channel/codewithantonio/)). YouTube's July 2026 clarification adds policy risk. It says tutorials that "reproduce content already common on the platform, rather than offering original material" can fall into the generic category ([TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)). The plan writes each tutorial's demo spec from the tool's official documentation, so the steps are accurate. That same choice drifts toward re-explaining what the docs and incumbents already show. The fix is to require an **original result in every tutorial**: a benchmark on the creator's own task, a cost or time comparison, a failure the docs don't mention, or a reproducible workflow nobody else has published.

Formats that compound are structured and searchable. Net Ninja's all-time top video is "Claude Code Tutorial #1 - Introduction & Setup," the first episode of a numbered series, with **1.59 million views** ([vidIQ](https://vidiq.com/youtube-stats/channel/@netninja/)). Simon Sez IT's 3.5-, 5- and 12-hour "complete course" uploads have 1.6–2.16 million views each ([vidIQ](https://vidiq.com/youtube-stats/channel/@simonsezit/)). Mid-roll ads require videos of eight minutes or longer and serve best at natural breakpoints ([YouTube Help](https://support.google.com/youtube/answer/6175006?hl=en)). Search has also widened beyond YouTube. A Profound study of AI answer engines found YouTube is the **most-cited domain in Google's AI Overviews and AI Mode**. In that study, 69% of the cited long-form videos had under 10,000 views and the median cited video ran 8.7 minutes. Title patterns were associated with citation lifts: 2.49× for ranked lists, 1.76× for a year in the title and 1.71× for comparisons, against 1.02× for plain how-to titles ([Profound](https://www.tryprofound.com/blog/youtube-is-the-most-cited-domain-in-google-ai-overviews-and-ai-mode)). These are associations, not causes, but they mean a small channel's well-titled, chaptered tutorial can surface in AI answers early. Two structural moves follow. Each tool gets a numbered series ("Tool #1 Setup", "#2…"), stitched into a chaptered "complete course" upload with a new intro once five to ten episodes exist. Launch weeks get **comparisons**: the same scripted task run in two tools with the outputs shown side by side, which suits Playwright directly.

Speed is a crowded game. Publish timestamps for one December 2026 model launch, "GPT-6.3 Astra," show the pile-up: WorldofAI posted on December 11, TheAIGRID on December 12, AI Search on December 13 and Fireship on December 14 ([WorldofAI feed](https://www.youtube.com/feeds/videos.xml?channel_id=UC2WmuBuFq6gL08QYG-JjXKw); [Fireship feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA)). Launch speed can pay. AI Search's roundup drew 280,900 views in 20 hours, and TheAIGRID's launch-day Gemini breakdown is a 75× outlier ([vidIQ: AI Search](https://vidiq.com/youtube-stats/channel/@theaisearch/); [vidIQ: TheAIGRID](https://vidiq.com/youtube-stats/channel/@theaigrid/)). But those channels post daily and lean on alarm titles such as "GPT 6 Astra is a freak" and "Just Crossed a TERRIFYING Line." Two Minute Papers covers new research more slowly on purpose and accepts fewer views ([Tildes](https://tildes.net/~science/1s0b/we_just_turned_down_millions_of_dollars_here_is_why_youtube_private_equity_buyouts)). A pipeline with human checkpoints cannot win the first-hours race. The realistic aim is to be second but best: one or two 24–72-hour comparisons a month at most, then the durable, search-titled series weeks later, once a tool shows staying power.

Keeping tutorials current is mechanical, and it is where the plan is already ahead. YouTube Studio can trim or cut sections without a re-upload, keeping the URL, view count and comments ([YouTube Help](https://support.google.com/youtube/answer/9057455?hl=en)). A re-upload starts from zero at a new URL. Eligible videos can carry a structured "Correction" in the description, and the advice is never to bump the year in a title unless the content is actually current ([OverseerOS](https://www.overseeros.com/blog/youtube-content-refresh-old-video-strategy)). The plan's **drift detector**, which re-runs every published tutorial's Playwright script weekly, is something no channel was found doing. What it lacks is the response ladder. When a re-run breaks, the order is: correct the description, pin a comment, trim the obsolete section, and only then re-record with the version or year in the title, linking old and new both ways. Unlisting is for videos that actively mislead. A year label should change only when a re-run passes.

Trust is a faceless tutorial channel's specific liability, because no face vouches for the claims. In August 2026 several filmmaking YouTubers posted near-simultaneous, uniformly positive demos of Higgsfield's AI video tools without ad labels, and one carried an affiliate discount link. Viewers read the pattern as a coordinated paid push ([Kompozy](https://kompozy.io/news/youtube-ai-sponsorship-backlash)). YouTube requires creators to tick its paid-promotion box and leaves legal disclosure duties with them ([YouTube Help](https://support.google.com/youtube/answer/154235?hl=en)). Without a face, authority has to come from what is visible: the tool version, test date and exact prompt on screen, real outputs including failures, named sources, and the kind of expert title cards Simon Sez IT uses.

The money in faceless tech education comes from owned products and sponsors. Tracker models put ad revenue on these channels at only about $1–3 per 1,000 views ([vidIQ: Skill Leap AI](https://vidiq.com/youtube-stats/channel/@skillleapai/); [vidIQ: Net Ninja](https://vidiq.com/youtube-stats/channel/@netninja/)). Net Ninja Pro costs $9 a month or $79 a year for **early access to every free course** ([netninja.dev](https://netninja.dev)). Simon Sez IT charges $30 a month or $240 a year, plus team plans ([simonsezit.com](https://www.simonsezit.com)). Fireship Pro is $495 a year, and the Bytes newsletter Fireship now promotes reaches over 200,000 developers ([fireship.dev](https://fireship.dev/pro/)). ByteByteGo's newsletter claims **1.35 million subscribers, a 35%+ open rate and 75% sponsor renewal** ([BuySellAds](https://www.buysellads.com/discover/bytebytego)). Tutorial sponsors are hosting, design and developer-infrastructure brands such as Hostinger, Canva, Figma and Vercel. The best integrations make the sponsor a step in the workflow: Teacher's Tech's Claude Code build makes Hostinger the "live site" step ([thumbnail](https://i.ytimg.com/vi/HsbJ5vjVdf4/hqdefault.jpg); [developereducators](https://developereducators.com/channel/teacherstech/)). Recurring affiliate terms are best on automation platforms. n8n pays **30% of cloud revenue for 12 months** and lets templates in its gallery carry the affiliate ID ([n8n](https://n8n.io/affiliates)). Make pays 35% for 12 months ([Make](https://www.make.com/en/affiliate)). Notion's program is closed to new affiliates ([Notion](https://www.notion.com/affiliates)). Free templates work as lead magnets in adjacent, presenter-led cases: Nate Herk's free community, which offers 100+ downloadable n8n templates, has 491,000 members ([Skool](https://www.skool.com/ai-automation-society/about)). Howfinity publishes a written guide for every video, 82 so far, with steps, screenshots and copy-ready prompts ([howfinity.com](https://howfinity.com)). Exits go to multi-asset brands: Futurepedia, a bundle of tool directory, newsletter, YouTube channels and courses, joined HubSpot Media in April 2026 ([Futurepedia](https://newsletter.futurepedia.io/p/a-big-announcement-from-futurepedia)). No faceless tutorial channel disclosed its affiliate earnings, so conversion assumptions remain untested.

The plan already covers this format's mechanics well: tool scouting by affiliate value, Playwright recording with masking, automatic zooms, affiliate links from the first video and the drift detector. Six additions are new. Every tutorial carries an original test result. Each tool gets a numbered series that later becomes a complete course. Launch comparisons are capped at one or two a month. Drift alerts follow the response ladder. A written guide with a downloadable template (n8n JSON, Make blueprint or prompt pack) goes out with every video to build an email list. A title linter rejects alarm words on routine updates.

### Shorts are a funnel the biggest accounts buy with human labor

The largest faceless short-form account in these niches is Zack D. Films. It has about **30 million subscribers and 85 billion views**, and it published 136 videos in the 28 days to December 14, 2026, almost five a day ([vidIQ](https://vidiq.com/youtube-stats/channel/@zackdfilms/)). Its scale is paid craft, not automation. Its own job posting pays contract animators a **$1,000 flat fee per 20–45-second 3D clip** and assigns 40 projects a week, with producers involved and an eight-day delivery target ([Quickdraw posting](https://quickdrawanimation.ca/opportunities/job-postings/zack-d-films-animator-wanted)). That comes to roughly $40,000 a week in animation alone. Its topics overlap the documentary niche: "Toyota's $2,300,000,000 Mistake" has 10.69 million views and "The Pepsi Contest That Killed 5 People" has 12.62 million ([vidIQ](https://vidiq.com/youtube-stats/channel/@zackdfilms/)). That is direct evidence that business-disaster stories work as short mini-stories. Fully automated attempts look poor by comparison. In one practitioner report, whose exact source page could not be confirmed, an AI-run channel posted 42 Shorts and got 1,609 views, five subscribers and no revenue ([Rusnok](https://danielrusnok.substack.com/p/im-building-a-history-channel-that)).

Per view, Shorts earn a small fraction of long-form. Over roughly the same four weeks, vidIQ models Zack D. Films at about $64,000 in ad revenue on 1.87 billion views. It models Fireship, a mostly long-form tech channel, at about $75,000 on 26 million views, and Kurzgesagt at about $89,000 on 45 million ([vidIQ: Zack D. Films](https://vidiq.com/youtube-stats/channel/@zackdfilms/); [vidIQ: Fireship](https://vidiq.com/youtube-stats/channel/@fireship/); [vidIQ: Kurzgesagt](https://vidiq.com/youtube-stats/channel/@kurzgesagt/)). By my arithmetic on those models, the long-form channels earn **roughly 60–85 times more per view**. AIR Media-Tech's data points the same way: Shorts brought in under 2% of revenue for most of its 274 sample channels. AIR also concedes that no one has measured how often Shorts viewers go on to watch long-form ([AIR](https://air.io/en/youtube-hacks/should-you-chase-shorts-views-or-double-down-on-long-form-for-channel-growth)). From February 1, 2027, a channel earns nothing from the Shorts revenue pool unless its Shorts drew 10 million qualified views over the previous 90 days ([YouTube Blog](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/)). For this plan, Shorts are for discovery only.

The craft rules are consistent across sources, though none rests on an experiment. Zack D. Films' most-viewed Short, "How Stitches Work," runs 31 seconds and has about 253 million views. It poses its question in the first second and ends as soon as it is answered, with a few-word title and an empty description ([Rusnok analysis](https://danielrusnok.substack.com/p/how-a-faceless-channel-engineered)). YouTube's July 2026 creator guide says clips taken from long videos "should stand alone as useful without outside context" ([YouTube Blog](https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/)). That conflicts with older advice to treat Shorts as teasers. A hybrid reconciles them: each Short delivers one complete mini-payoff and ends on an open question that the documentary answers. Practitioners also report tricks that push average view duration past 100%, such as cutting off mid-sentence to force replays, deliberate mistakes, and rage-bait ([TubeTalk](https://www.buzzsprout.com/271511/episodes/18699371-from-faceless-clips-to-full-time-how-joe-built-high-cpm-youtube-shorts)). Those belong on the avoid list for a brand that sells credibility.

YouTube now documents the funnel itself. Its guide tells creators to set each Short's **Related video** link in Studio, add a spoken and visual call to action in the final five seconds, and make the linked long video address the Short's topic within its first 5–10 seconds ([YouTube Blog](https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/)). Shorts cut with Studio's own clip tool reportedly get the link automatically, but clips made in outside tools do not ([Clip-Forge](https://clip-forge.io/blog/youtube-shorts-related-video-link-long-form)). No Data API method for setting the link was found, so in the pipeline it is a manual step of about a minute per Short. On how many Shorts to post, two large but correlational vendor datasets agree. AIR's study of 18,000 English-language channels found channels mixing Shorts and long-form ahead of long-only channels in median subscribers in education (+37%) and business (+39%). Long-only channels led in science and tech at larger sizes. AIR recommends Shorts at 25–40% of uploads and found that channels shifting strategy abruptly did worse in every niche ([AIR](https://air.io/en/audience-growth/do-youtube-shorts-help-your-long-form-videos-grow-data-from-18000-channels)). Metricool's study of about 800,000 videos found long-form views **46% above average** for channels posting about five Shorts a month, and no lift at 35 or more ([Net Influencer](https://www.netinfluencer.com/youtube-views-are-rising-but-watch-time-and-ad-revenue-are-falling-study-finds/)). The plan's two or three Shorts per long video means 8–13 a month at one documentary a week. At its three-a-week ceiling it means 26–39, right where Metricool's lift disappears. The evidence fits one or two well-linked Shorts a week on the documentary channel better, with fewer on the tutorial channel.

Length and rights rules now differ by platform in ways the plan's single 45–90-second spec does not handle. YouTube counts vertical videos up to three minutes as Shorts, but **a Short over one minute with any active Content ID claim is blocked worldwide** until the claim is resolved. Shorts under a minute are unaffected, and most Audio Library songs can be used for up to 90 seconds ([YouTube Help](https://support.google.com/youtube/answer/15424877?hl=en)). So licensed library music or stock footage that its owner has registered in Content ID can quietly kill a 75-second Short. TikTok's Creator Rewards pays only for videos of at least one minute ([Aurelia Talent](https://www.aureliatalent.com/insights/tiktok-creator-rewards-program)). Meta discourages "super short videos" and says captions with no links and no more than five hashtags perform best ([Meta for Creators](https://creators.facebook.com/blog/combating-unoriginal-content)). A workable spec renders two cuts from one Remotion composition. The YouTube cut runs 30–60 seconds, or up to three minutes if it uses only owned assets and Audio Library sound. The TikTok and Facebook cut runs 61–90 seconds.

Every short-form platform now penalizes unoriginal content at the account level. None penalizes posting your own clean master file on each platform. Meta says adding "borders, inserting captions, or changing a Reel's speed" does not make content original, and it treats narrating existing footage without adding anything meaningful as unoriginal. It can make accounts that post primarily unoriginal content non-recommendable and demonetized ([Meta Newsroom](https://about.fb.com/news/2026/03/rewarding-original-creators-on-facebook/)). Instagram applied the same account-level test to recommendations from April 30, 2026 ([GrowthViral](https://growthviral.co/instagram-news/instagram-original-content-policy/)). TikTok treats even a creator's own video as unoriginal if it carries another app's watermark ([ShadowbanChecker](https://shadowbanchecker.com/blog/tiktok-watermark-reposted-content-reach)). The pipeline's self-built charts, documents and screen recordings fit Meta's definition of original content, which is content "filmed or produced directly by a creator." Stock-only montages narrated by an AI voice sit closest to the line and should be a minority of any Short. The analytics need care too. Metricool reports average Shorts view duration falling from about 48 to 16 seconds between February 2025 and February 2026. But on March 31, 2025, YouTube began counting every start and replay as a Shorts view, and since August 2026 it counts public views the moment any video starts, keeping "engaged" views for monetization ([YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history)). Much of that drop is a measurement change. Shorts should be judged on engaged views and on clicks through to the linked long video.

### Other platforms pay established creators, so mirror selectively

Outside YouTube, almost every per-view program is gated by invitation, by the creator's country of residence or by a paid subscription. The new money of 2025–2026 goes to creators who are already big. Facebook's **Creator Fast Track** guarantees $1,000 a month for three months to creators with 100,000+ followers on Instagram, TikTok or YouTube, and $3,000 a month at one million ([Meta Newsroom](https://about.fb.com/news/2026/03/creator-fast-track-grow-your-audience-earn-money-on-facebook/)). Instagram is paying selected creators **$50,000–$500,000** to post horizontal "Features" of up to 90 minutes, with no ad revenue share yet. It also asks them to post any long-form YouTube video to Instagram on the same day ([CineD, citing Business Insider](https://www.cined.com/instagram-pays-creators-up-to-500000-for-long-form-features-90-minute-videos-tv-app-no-ad-share-yet/)). Rumble raised its partner share to up to 90% of eligible video ads from November 1, 2026. Entry is by invitation only, and partners must publish ten videos through Rumble Studio every 30 days ([Rumble terms](https://rumble.com/s/partner-program-tos); [WIN.gg](https://win.gg/rumble-ad-revenue-share/)). AI-native video feeds pay creators nothing. OpenAI discontinued Sora in March 2026 ([Axios](https://www.axios.com/2026/03/24/openai-discontinue-sora-video-app)), and Meta's Vibes feed has no payout mechanism ([Meta Newsroom](https://about.fb.com/news/2025/09/introducing-vibes-ai-videos/)). A sizable YouTube channel is the key to the other platforms' money. Cross-posting early mainly builds the follower counts those programs check later.

Facebook is the one large platform that both accepts long horizontal video and pays for it. Since June 2025 every Facebook video is a Reel "with no length or format restrictions." Meta's own examples range from a 30-second vertical clip to an "in-depth 20-minute-plus horizontal episode" ([TechCrunch](https://techcrunch.com/2025/06/17/facebook-announces-that-all-videos-on-its-platform-will-soon-be-shared-as-reels)). Its Content Monetization program pays for "Reels, longer videos, photo and text posts." It is invite-only, though creators can register interest ([Meta for Creators](https://creators.facebook.com/introducing-facebook-content-monetization)). Facebook paid creators nearly $3 billion in 2025 ([Meta Newsroom](https://about.fb.com/news/2026/03/creator-fast-track-grow-your-audience-earn-money-on-facebook/)). Third-party estimates of long-form pay run from $0.50 to $8 per 1,000 views, too wide to plan on ([The Enterprise World](https://theenterpriseworld.com/how-much-does-facebook-pay-for-views/)). The plan already lists Facebook Pages as an optional cross-post. The evidence argues for making Facebook the main mirror. That means native uploads of the full 16:9 documentaries plus two or three vertical teasers each, a registration of interest in Content Monetization, and an application to Fast Track once the YouTube channel passes 100,000 subscribers.

The operator's country of residence matters more than the audience's. TikTok's Creator Rewards pays only creators living in eight countries: the US, UK, Germany, France, Japan, South Korea, Brazil and Mexico. That leaves out **Canada, Australia and India**. Observed pay is $0.40–1.00 per 1,000 qualified views, on videos of at least a minute ([Aurelia Talent](https://www.aureliatalent.com/insights/tiktok-creator-rewards-program)). X's Original Content Rewards requires a Premium subscription, 500 verified followers and 500,000 impressions from verified users in 90 days ([X Help Center](https://help.x.com/en/using-x/original-content-rewards)). Reported payouts vary widely: about $1.23 per 1,000 verified impressions in one creator's disclosure, and $8–12 per *million* in a third-party estimate ([Gemlist](https://www.gemlist.io/blog/how-much-does-x-twitter-pay-creators); [XPayoutCalculator](https://www.xpayoutcalculator.com/updates/x-creator-payout-rates-per-million-impressions-2026/)). Snapchat's program is invite-only for creators with at least 50,000 followers, and it monetizes only Spotlight videos longer than a minute ([Snap Newsroom](https://newsroom.snap.com/snapchat-new-creator-monetization)). LinkedIn shares ad revenue only with selected creators through BrandLink, at an undisclosed split ([Parasocial Magazine](https://www.parasocialmagazine.com/news/linkedin-opens-brandlink-ad-revenue-to-creators/)), although its video watch time grew 36% in early 2026 ([eMarketer](https://www.emarketer.com/content/linkedin-revenues-grow-12-%2Dpaid-video-yields-strong-results)). Instagram, Threads, Pinterest and Reddit pay new accounts essentially nothing per view.

The platforms also differ in how far posting can be automated. Meta lets an app that serves only its owner's accounts publish with Standard Access, without App Review ([Meta developer docs](https://developers.facebook.com/documentation/instagram-platform/overview)). The daily limits are 30 Reels on a Facebook Page, 100 Instagram posts and 250 Threads posts ([Facebook Reels API](https://developers.facebook.com/documentation/video-api/guides/reels-publishing); [Instagram publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/); [Threads](https://developers.facebook.com/docs/threads/overview)). LinkedIn's Videos API accepts member videos from three seconds to 30 minutes long ([Microsoft Learn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)). X charges $0.015 per post made through its API but **$0.20 if the post contains a link** ([X API pricing](https://docs.x.com/x-api/getting-started/pricing)), so links belong in the profile. TikTok is the trap. Posts from apps that have not passed TikTok's audit are "restricted to private viewing," and such apps can post for at most five users a day ([TikTok developer docs](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post)). The plan assumes the Content Posting API can publish. In practice there are three options: pass an audit with no published timeline, pay for a scheduler that has already passed one, or upload by hand. Pinterest Pins created at the trial access level are visible only to their creator ([Pinterest docs](https://developers.pinterest.com/docs/key-concepts/access-tiers/)). Reddit closed self-service API access on November 11, 2025 ([CPO Magazine](https://www.cpomagazine.com/digital/reddits-2026-api-changes-what-enterprise-data-and-privacy-teams-need-to-know/)), and community norms there favour human posting anyway.

| Platform | What pays (Dec 2026) | Gate | Best use for these formats | Automation |
|---|---|---|---|---|
| Facebook | Content Monetization (Reels, longer videos); Fast Track $1K–3K/month for 3 months | Invite; Fast Track from 100K followers elsewhere | Full 16:9 documentaries plus vertical teasers | Graph API, no App Review for your own Page |
| Instagram | Invite-only Reels bonuses (US, Japan, South Korea); Features deals | Selection | 61–90-second teasers now; Features if selected | Graph API, 100 posts a day |
| TikTok | Creator Rewards, $0.40–1.00 per 1,000 qualified views | 10K followers; videos of 1 minute or more; 8 residence countries | 61–90-second "one tool, one trick" cuts | Public API posting needs an audit |
| X | Original Content Rewards per verified impression | Premium, 500 verified followers, 500K verified impressions in 90 days | Clips with sourced threads | $0.015 per post; $0.20 with a link |
| LinkedIn | BrandLink share for selected creators | Invite or sales-led | 3–10-minute tutorial and business-lesson cuts | Videos API, up to 30 minutes |
| Snapchat | Ads in Spotlight videos over 1 minute | Invite from 50K followers | Later-stage Shorts | Through vendors |
| Rumble | Up to 90% of eligible ads | Invite plus 10 Rumble Studio uploads a month | Documentaries, only if invited | No public upload API found |
| Pinterest, Threads, Reddit | No per-view pay | — | Tutorial Pins; text-plus-clip Threads posts; human Reddit answers | Pinterest after access review; Threads API; Reddit approval-only |

*Sources: as cited in this section; Instagram bonus markets from [Gemlist](https://www.gemlist.io/blog/instagram-creator-monetization-requirements). Third-party rate figures are low-confidence.*

AI disclosure is now enforced by cutting reach. Since December 2, 2026, **Instagram removes unlabeled realistic AI content from recommendations** and can make repeat offenders' whole profiles ineligible. "Clearly stylized" content such as animation is exempt, and properly labeled content is "not penalized" ([MacRumors](https://www.macrumors.com/2026/12/02/instagram-cracking-down-ai-content-labeling/)). TikTok automatically labels uploads that carry C2PA content credentials, which are embedded provenance records, and says more than 1.3 billion videos have been labeled this way. Viewers can also turn AI content down with a slider ([TikTok Newsroom](https://newsroom.tiktok.com/more-ways-to-spot-shape-and-understand-ai-content?lang=en)). Snap requires AI use to be disclosed "anywhere in the content or creator profile." It refuses to pay for "formulaic assembly" and "template-based visual effects," and it counts "long-past events presented as current events" as a violation, which matters for historical business stories ([Snap Values](https://values.snap.com/policy/creator-monetization-policy)). Re-encoding strips C2PA data ([RecurPost](https://blog.recurpost.com/meta-ai-label-what-it-actually-catches/)), and Remotion re-renders every frame, so credentials attached to Veo or Gemini source assets will not survive into the final file. Automatic labels will therefore rarely fire, but the disclosure duties still apply, and deliberately stripping provenance to avoid labels would breach their spirit. Labels cost some engagement. Experiments found AI labels lower engagement and perceived credibility ([Springer](https://link.springer.com/article/10.1007/s12525-026-00883-2)). A natural experiment around China's mandatory labeling found the drop concentrated in personal content and largely absent for commercial content ([IMDS](https://www.emerald.com/imds/article-abstract/doi/10.1108/IMDS-04-2026-0676/1409122/AI-labeling-and-user-engagement-differential?redirectedFrom=fulltext)), so informational business content should pay a smaller price for honest labels. The plan sets only YouTube's synthetic-media flag. Its disclosure module should also set TikTok's `is_aigc` flag and Meta's AI label, and add a standing "narration is AI-voiced" line to every profile.

Mirroring without a native strategy achieves little: Two Minute Papers' occasional Instagram posts gained no followers over 90 days ([CreatorDB](https://creatordb.app/creatorstats/twominutepapers/)). The efficient setup is two automated mirrors, Facebook for documentaries and LinkedIn for tutorials, each reviewed after 90 days against its revenue and referral traffic and dropped if it does not repay the time spent. Paid distribution is an option later, for product launches. The clipping marketplace Content Rewards reports a median top rate of $1.30 per 1,000 views, so by its own figures $1,000 buys roughly 770,000 views of clips made by other creators ([Content Rewards](https://contentrewards.com/articles/how-much-do-clippers-make)).

### Owned email, audio and licensing outlast any one algorithm

The most consistent move among faceless leaders is an email list beside the channel. Examples include How Money Works' daily *Compounded Daily*, Fern's planned newsletter, ByteByteGo's 1.35 million subscribers and the Bytes newsletter Fireship promotes. The economics now work at small list sizes. beehiiv's Ad Network is open to any publisher on a paid plan and pays per unique open or per click through Stripe Express, with no stated subscriber minimum ([beehiiv FAQ](https://www.beehiiv.com/support/article/17507491038231-Ad-Network-FAQ)). The network pays out more than $1 million a month in total ([eMarketer](https://www.emarketer.com/content/beehiiv-doubles-ad-sales-team-newsletter-monetization-heats-up)). beehiiv's paid recommendations pay about **$1–2.40 per verified subscriber** ([beehiiv](https://www.beehiiv.com/features/boosts-earn)), and SparkLoop's partner network most commonly pays $1–5 ([SparkLoop](https://help.sparkloop.app/en/articles/8958147-setting-your-partner-program-cpa)). beehiiv takes 0% of paid-subscription revenue ([beehiiv pricing](https://www.beehiiv.com/pricing)). Newsletters launched on the platform in 2025 earned their first dollar after a median of 66 days ([beehiiv](https://www.beehiiv.com/blog/the-state-of-newsletters-2026)). The closest precedent for this pipeline is AI Central. It runs a "six-stage, AI-assisted pipeline" on Claude Code, Notion and n8n, keeps human editors on its original tutorials, and reports more than **$150,000 from beehiiv's Ad Network**. That figure is self-reported in a beehiiv case study ([beehiiv](https://www.beehiiv.com/case-studies/ai-central)). Direct income starts small. By my arithmetic, a 5,000-subscriber list with 45% opens and four sends a month yields about 9,000 unique opens, or $45–180 a month at an assumed $5–20 per 1,000 opens. That is roughly what beehiiv's Lite plan costs at that list size, $119–139 a month ($49–59 below 1,000 subscribers). The real value lies elsewhere. A newsletter survives a demonetization, adds a second sponsor slot that can be bundled with YouTube reads, and is the asset buyers want: HubSpot Media bought the AI newsletter Mindstream, then Futurepedia's bundle of tool directory, newsletter and YouTube channels ([CX Today](https://www.cxtoday.com/crm/hubspot-acquires-mindstream-expands-its-media-network); [Futurepedia](https://newsletter.futurepedia.io/p/a-big-announcement-from-futurepedia)). The pipeline already produces the raw material. Each documentary's research packet holds verified quotes, source links and a timeline, which few faceless rivals could show their audience.

Written mirrors extend each video into search. Howfinity publishes a step-by-step guide for every video ([howfinity.com](https://howfinity.com)). YouTube is the most-cited domain in Google's AI answers, and a companion page that repeats a video's steps, prompts and sources gives search engines and AI assistants a text version to cite ([Profound](https://www.tryprofound.com/blog/youtube-is-the-most-cited-domain-in-google-ai-overviews-and-ai-mode)). No channel reported how much traffic such pages drive, so this is a cheap bet rather than a proven one. Medium is the written platform to avoid for income. Since May 2024 its Partner Program has barred AI-generated writing from the paywall, disclosed or not, and the paywall is the only way to earn there ([Medium](https://help.medium.com/hc/en-us/articles/22576852947223-Artificial-Intelligence-AI-content-policy)).

An audio edition of each documentary costs this pipeline almost nothing, because the narration already exists. Spotify's Partner Program is the only podcast program that shares platform revenue. Since January 7, 2026, a show qualifies with 3 episodes, 1,000 engaged listeners and 2,000 hours consumed in 30 days ([Spotify Newsroom](https://newsroom.spotify.com/2026-01-07/spotify-partner-program-updates)). The program pays 50% of the ad revenue Spotify sells against the show, plus a share of Premium subscribers' video viewing. It runs in 56 markets, including the US, UK, Canada and Australia but **not India**, and only for creators with a legal address in one of them ([Exemplary.ai](https://exemplary.ai/blog/spotify-partner-program-requirements)). The only AI rule found bans impersonating another person's voice ([Spotify Newsroom](https://newsroom.spotify.com/2026-05-19/podcast-verification-trust-creators-listeners/)). Apple Podcasts goes further: creators who use synthetic voices must "prominently disclose this to audiences in the content and metadata for each episode and show" ([Apple](https://podcasters.apple.com/support/891-content-and-subscription-guidelines)). On YouTube, a podcast is simply a flagged playlist of full episodes ([YouTube Help](https://support.google.com/youtube/answer/12751636?hl=en)). AI Explained already mirrors its videos as an audio podcast ([Apple Podcasts](https://podcasts.apple.com/ca/podcast/id1776606099)). Spotify publishes no per-play rate, so income is unknown until a show crosses the thresholds. The market is also flooded: Podcast Index classed about **39% of new feeds** in a late-April 2026 window as likely AI-generated ([Bloomberg](https://bloomberg.com/news/newsletters/2026-04-30/-podslop-proliferation-is-challenging-the-audio-industry)). A sourced show that discloses its AI voice stands out against that. Tutorials, which depend on the screen, are a poor fit for audio.

Memberships belong late in the sequence. Patreon's own guidance puts conversion from an outside audience at **0.005%–2.5%** ([Patreon](https://creatorhub.patreon.com/articles/the-art-and-science-of-using-your-patreon-data)), and the documentary leaders earn low thousands a month from Patreon at around a million subscribers. Faceless channels lack the personal "support the creator" motive, so the offer has to be useful in its own right. Candidates include source packs for each documentary, ad-free or early audio, and project files and prompt libraries for tutorials, following Net Ninja's early-access model. Apple forbids charging for podcast content that is free elsewhere at the same time, and forbids selling "ad-free" listening if the free show carries no ads ([Apple](https://podcasters.apple.com/support/891-content-and-subscription-guidelines)). Nebula, the creator-owned streamer, splits its profits 50/50 with creators by watch time but admits them only by contact ([Nebula Talent](https://talent.nebula.tv)). Its roster of established educational creators makes it unrealistic for a new AI-narrated channel.

Licensing is a year-two option for the documentary back catalog, not a launch channel. The clearest precedent is The People Profiles, a YouTube biographical-documentary channel. Little Dot Studios placed an "initial order of 60 feature documentaries" from it for its history YouTube channels and its FAST channels, the free ad-supported streaming channels on smart TVs ([World Screen](https://worldscreen.com/tvreal/?p=21723)). Little Dot now runs more than 135 digital channels and licenses over 27,000 hours of programming ([Advanced Television](https://www.advanced-television.com/2026/06/11/sphere-abacus-little-dot-studios-content-partnership/)). A channel of your own on a FAST service needs at least 100 hours of programming ([TV Technology](https://www.tvtechnology.com/opinion/breaking-the-fast-barrier-how-content-creators-can-speed-ahead-in-the-streaming-revolution)), which is 300–400 documentaries at 15–20 minutes each. Channel owners typically keep 35–50% of the ad revenue ([Advanced Television](https://www.advanced-television.com/2024/12/12/fast-faqs-a-guide-to-ad-revenue-and-monetisation/)). Tubi for Creators starts with non-exclusive licences and a revenue share ([Tubefilter](https://www.tubefilter.com/2025/06/18/tubi-for-creators-fox-fast-channel-programming/)). Boclips licenses educational video non-exclusively and pays quarterly royalties at an undisclosed split ([Boclips](https://boclips.com/creators)). Delta's in-flight YouTube programme pays creators nothing ([Marketing Brew](https://www.marketingbrew.com/stories/2025/10/17/youtube-content-delta-planes-creator-partnership)). None of these buyers publishes a stance on AI narration. Two implications follow for the pipeline. Remotion can render clean deliverables automatically: versions without sponsor reads or calls to action, caption files and textless versions. The license ledger should also favour assets whose licences allow TV and streaming reuse, because buyers will ask for proof of rights. One risk needs managing: an aggregator republishing the films on its own YouTube channels can compete with yours, so a deal needs time windows or a grant limited to FAST.

Several routes are dead ends. Buyers of AI-training data want owned, real-world footage. Troveo, which says it has paid content owners $25 million, accepts only "content you fully own or have rights to" ([Troveo](https://www.troveo.ai/content-owners)), and the best-documented creator payout was $33,000 for about 1,000 hours of old videos ([Semafor](https://www.semafor.com/article/10/30/2025/the-ai-boom-is-turning-old-content-into-cash-cows-for-creators)). Finished videos built on stock footage and AI imagery are neither owned nor real-world footage. YouTube's own setting that lets third parties train on your videos pays nothing ([YouTube Help](https://support.google.com/youtube/answer/15509945)). Shutterstock does not accept AI-generated content and cuts its standard royalty to 15% from 2027 ([Shutterstock](https://submit.shutterstock.com/help/en/articles/10594622-content-policy-updates-ai-generated-content); [PetaPixel](https://petapixel.com/2026/12/10/shutterstock-to-cut-contributor-royalties-to-photographers-for-2027/)). Amazon's Kindle Direct Publishing accepts ebooks compiled from scripts, provided AI-generated text is disclosed to Amazon. Its AI-narrated Virtual Voice audiobooks are a US-only beta paying a 40% royalty ([KDP](https://kdp.amazon.com/en_US/help/topic/G200672390); [KDP Virtual Voice](https://kdp.amazon.com/en_US/help/topic/G3QRL9HQNF273Q2H)). A "casebook" of company rise-and-fall stories is a credibility asset more than an income line.

Owned assets also set the exit value. On Empire Flippers, YouTube channels listed at **1.0–2.3 times annual net profit** in November 2026, and faceless, topic-led channels "transfer more cleanly." Buyers inspect a live screen-share of 12 months of Studio data, revenue by source, traffic sources, audience geography and strike history. AdSense does not transfer with the channel ([Empire Flippers](https://empireflippers.com/buying-a-youtube-channel/)). Ownership can change only on channels linked to a Brand Account ([YouTube Help](https://support.google.com/youtube/answer/4628007?hl=en)). Tubefilter considers channel sales a violation of YouTube's terms ([Tubefilter](https://www.tubefilter.com/?p=187603)), so a sale is an option to keep open, not a plan. Brands that own several assets are what buyers acquire, as the Futurepedia deal shows.

| Channel | How it pays | AI rule | Verdict for this pipeline |
|---|---|---|---|
| beehiiv newsletter | Ads per unique open or click; $1–2.40 per referred subscriber; 0% fee on paid tiers | None in the Ad Network terms | Start at launch; needs Stripe Express in your country |
| Substack | Paid subscriptions at a 10% fee; ~3% median free-to-paid conversion | None found | Alternative for a paid-first letter |
| Spotify Partner Program | 50% of Spotify-sold ads plus a Premium video share | Impersonation only | Start once the documentary format is stable; needs an eligible residence |
| Apple Podcasts | Your own ads; subscriptions pay 70%, then 85% | Disclose AI voices in the audio and the metadata | Distribute, with disclosure |
| Patreon or memberships | 0.005–2.5% of the audience converts | No general rule for safe-for-work pages | Useful offers only, from roughly 20K–50K subscribers |
| Medium | Paying members' reading time | AI-written work barred from the paywall | Free cross-posts at most |
| Nebula | 50/50 profit split by watch time | None published | Unrealistic |
| Little Dot, Tubi, Boclips | Acquisition, revenue share or non-exclusive licence | None published | Pitch after 40–60 documentaries |
| Own FAST channel | 35–50% of its ad revenue | None found | Needs 100+ hours; skip |
| AI-training licensing | ~$33–95 per hour through brokers | Wants owned, real-world footage | Skip |
| Stock marketplaces | 15% standard royalty from 2027 | AI content rejected | Skip |
| Kindle Direct Publishing | Ebook royalties; Virtual Voice 40% (US beta) | Disclose AI-generated text to Amazon | Optional casebooks |

*Sources: as cited in this section, plus [Substack's fee](https://www.aol.com/substack-surpasses-5-million-paid-193615026.html), [Substack conversion data](https://www.reallygoodbusinessideas.com/p/substack-average-paid-subscriber-conversion-rate?open=false), [Apple's subscription terms](https://podcasters.apple.com/support/apple-podcasters-program-overview) and [broker price medians](https://dev.to/aidata_broker/what-ai-training-data-sells-for-in-2026-medians-from-973-published-prices-28ik). Stripe's self-serve cross-border payouts cover only the US, UK, EEA, Canada and Switzerland ([Stripe](https://docs.stripe.com/connect/cross-border-payouts)).*

### Enforcement now lands first on templated faceless narration

The enforcement record explains why depth beats volume. Creators reported a wave of demonetizations from November 16, 2026, which YouTube has not acknowledged. An AI-video vendor, BuildTuber, tallied public replies from YouTube's support team between November 20 and December 11 ([BuildTuber](https://buildtuber.com/blog/youtube-demonetization-study-265-channels)). The sample captures only creators who complained in public, so it cannot give rates, but the pattern is clear. Of 182 matched channels, **76% were faceless and 68% used a repeated title template**. Narrated history documentaries were the largest single group at 16%, followed by fact and list explainers at 12%. About 219 of 265 policy replies upheld the decision, and 28 of the 70 appeals with known outcomes regained monetization. Channels described as partly AI won 9 of 17 appeals, against 8 of 26 for fully AI channels. The sample is small and biased, but the result fits YouTube's stated line. No business or tech documentary channel was found to have publicly lost monetization, yet this plan's main format sits right beside the most-reported group.

YouTube's own statements draw the line around generic output, not around AI. Matt Halprin, YouTube's head of trust and safety, said in July 2026 that AI can help creators make "a higher volume of high-quality content that we want to encourage." He added that the same tools can produce "very generic" videos lacking "a narrative arc," and that tutorials reproducing content already common on the platform can count as generic ([TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)). The policy page bars "AI-generated content made with generic or unoriginal templates giving the impression of mass production." It explicitly allows series where "each video has a distinct storyline, focus, or concept," as well as a shared intro and outro. Reviewers may look at a channel's main theme, its most-viewed and newest videos, its metadata and its About section. The policy "applies to your channel as a whole," and enforcement can extend to all of a creator's channels ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)).

Clearly authored channels recovered quickly. The true-crime network Explore With Us was demonetized under the repetitive-content rules and **reinstated within two days** ([Dexerto](https://www.dexerto.com/entertainment/youtube-restores-true-crime-channel-ewus-monetization-days-after-removal-3423449/)). According to one secondary source, a creator with ALS who narrates with an AI recreation of his own voice was removed from the Partner Program and reinstated a day later with an apology ([Cut.Pro](https://cut.pro/en/blog/youtube-restores-monetization-als-creator-ai-voice-2026)). That case suggests a clone of one's own voice is not itself the problem. YouTube's classifiers also misfire. Kurzgesagt, a human-made channel with 25.9 million subscribers, said that YouTube's detection tools wrongly flagged its videos as AI slop. One video became its worst performer since 2013 until YouTube staff stepped in ([Dexerto](https://www.dexerto.com/youtube/youtubes-ai-slop-detector-incorrectly-targets-kurzgesagt-as-other-creators-fear-same-fate-3395930/)). The same report cites a Google Research paper on a system that terminated **130,000 synthetic spam channels in 50,000 clusters** over six months on a platform the paper does not name. A large channel has a direct line to YouTube and a small one does not, so prevention matters more than skill at appeals.

Winning an appeal does not always bring the money back. YouTube can hold payments for "up to 90 days" during a review ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)). One creator's appeal was approved within two days, but **$7,636.82** of finalized earnings stayed removed. Another lost $18,277.04 of October earnings when demonetized for "repetitive and inauthentic content" ([Revid](https://www.revid.ai/youtube-ai-monetization-policy)). Vendors that compile these cases advise appealing quickly with evidence of the real production process. They also advise against deleting videos before appealing, re-exporting AI videos to disguise them, or opening a new channel to get around a suspension ([Revid](https://www.revid.ai/youtube-ai-monetization-policy); [BuildTuber](https://buildtuber.com/blog/youtube-demonetization-study-265-channels)). Cash planning should assume ad income can freeze for a quarter. YouTube Shopping commissions also arrive 60–120 days after the purchase ([PPC Land](https://ppc.land/youtube-shopping-commission-payouts-double-as-enrolment-tops-1-3m/)).

The 2026 rules target what the course-taught "YouTube automation" model produces. In that model an owner buys scripts, voices, edits and thumbnails from freelancers, and course sellers charge up to about $1,000 to teach it ([Umbrella Creators](https://umbrellacreators.com/blog/youtube-automation-courses-2026)). Its typical output is voiced scripts the owner did not write, repeated across a templated series, which matches the enforcement profile almost exactly. AI has turned most of that labor into tool costs. The one operator whose revenue a journalist verified, Adavia Davis, spends about $60 per video across five channels ([Fortune](https://fortune.com/2025/12/30/ai-slop-faceless-youtube-accounts-adavia-davis-user-generated-content/)). What remains scarce is visible human authorship. Channel buyers inspect much the same things YouTube's reviewers do: 12 months of Studio data, traffic sources, audience geography, revenue by source and strike history ([Empire Flippers](https://empireflippers.com/buying-a-youtube-channel/)). One quality checklist built from that list therefore protects both monetization and resale value. Running several channels adds correlated risk. In the vendor tally, appeals citing "related channels" won once and lost four times ([BuildTuber](https://buildtuber.com/blog/youtube-demonetization-study-265-channels)). From February 1, 2027, every new channel must also clear 1,000 subscribers and **8,000 watch hours** on its own before earning ad revenue ([YouTube Help](https://support.google.com/youtube/answer/12843009?hl=en)).

That bears on the plan's two-channel design. A separate tutorial channel doubles the 8,000-hour hurdle and exposes a second channel to any action against the account. But its main income, affiliate commissions and sponsors, does not depend on the Partner Program, and its audience arrives through search while the documentary audience arrives through recommendations. Two channels remain defensible if they share no templates. For this pipeline, the remaining risk is a repeated pattern across a channel's uploads, not the use of AI as such. The plan's similarity check against the last 30 uploads covers structure, openings and thumbnails; it should cover title patterns too. The plan's record of edits, approvals and sources should be packaged as a ready-made appeal kit. The Studio-only steps should stay manual. Some open-source tools automate YouTube Studio in a browser ([GitHub: ytmla](https://github.com/cryptotech407/ytmla)), and the pipeline's Playwright setup could do the same. Whether that complies with YouTube's terms is unverified, and saving a few minutes is not worth risking the whole channel.

### The plan already covers YouTube's basics; the gaps are trust, ownership and dose

Checked against the [pipeline plan](#part-5-the-automated-pipeline-plan-revised-december-19-2026), the playbooks confirm most of its YouTube-side design. Quote-checked research, a minimum of primary sources, evidence visuals drawn from the research data, a license ledger that blocks rendering, rotating story structures, a similarity check against recent uploads, three-way title and thumbnail tests, explicit disclosure flags, a production record for appeals and the Playwright drift detector all match what the evidence rewards or what enforcement demands. What the plan lacks sits outside the YouTube upload. It has no owned audience: no newsletter, written guides or podcast edition. It does not settle how sponsor reads are voiced. It sets no limit on Shorts per week and does not link them to their source videos. It applies one Shorts spec across platforms with different rules, and it treats upload volume as a revenue lever.

| Recommendation | Evidence strength | Status in the plan | Change |
|---|---|---|---|
| Quote-verified fact check with human sign-off | Strong | Planned (stages 2 and 5, checkpoint B) | Keep; focus the script checkpoint on the thesis, a "what we cut" memo and the 5–10 claims the story rests on |
| Evidence visuals from the research data; license ledger | Strong | Planned (stages 6–7) | Add a check against reusing the same popular stock clip; prefer licences that allow TV and streaming reuse |
| Rotating structures; similarity check against the last 30 uploads | Strong (policy) | Planned (stages 3 and 10) | Add title-pattern similarity; rotate among several title shapes |
| Originality ledger against the top existing videos on each topic | Moderate | New | Claude drafts it for the topic checkpoint: rival videos, new primary sources, the angle nobody has taken |
| One computed insight per documentary | Moderate | Partly (filing and economic data, thesis) | Make it a script rule |
| Own-voice narration | Moderate | Partly (one of three options) | Make the creator's own voice, or a clone of it, the default; drop the shared stock voice |
| Human-read, swappable sponsor segments | Moderate | Not specified (a slot marker only) | Record every read in the creator's own voice; render the slot as a separate module |
| Topic engines plus a news fast lane | Moderate | Partly (weekly scout) | Weight brand declines, frauds and crises; add a 24-hour lane used about once a month |
| Upload volume | Moderate | Listed as a revenue lever, with a ceiling of three a week | Hold at one documentary and one tutorial a week; treat two a week as the ceiling |
| Length and TV packaging | Moderate | Partly (10–14 minutes, chapters) | Let the story set 10–20 minutes; check legibility on a TV; split analytics by device; add quarterly 45–90-minute compilations with new narration |
| Shorts linking and dose | Moderate | Partly (2–3 per long video) | Set each Short's Related video in Studio; add a 5-second call to action; post 1–2 a week, fewer on the tutorial channel |
| Shorts length and rights by platform | Strong (platform rules) | Partly (one 45–90-second spec) | Keep YouTube cuts under 60 seconds unless every asset is claim-free; make 61–90-second cuts for TikTok and Facebook |
| Facebook as the long-form mirror | Moderate | Partly (optional cross-posting) | Upload full videos natively; register interest in Content Monetization; apply to Fast Track at 100K subscribers |
| TikTok posting route | Strong | Assumes the API can publish | Choose between an audit, an audited scheduler and manual uploads |
| Disclosure on every platform | Strong | Partly (YouTube flag only) | Add TikTok's `is_aigc` flag, Meta's AI label, a profile line and Apple's podcast disclosure |
| An original test result in every tutorial | Strong (policy) | Partly (demo spec from official docs) | Require a benchmark, comparison or undocumented failure in each |
| Numbered tool series, complete-course compilations and 1–2 launch comparisons a month | Moderate | Partly (named series) | Add |
| A fixed response when the drift detector fires; year label changed only after a passing re-run | Moderate | Partly (drift detector) | Add the steps: description correction, pinned comment, Studio trim, re-record |
| Newsletter built from the research packet | Moderate | Not in the plan | Add at launch |
| Written guide per video; downloadable templates as lead magnets | Weak to moderate | Not in the plan | Add |
| Podcast edition of the documentaries | Strong on rules; income unknown | Not in the plan | Add once the format is stable, if residence allows |
| Appeal kit, cash buffers, sale-ready records | Moderate | Partly (production record kept) | Package the kit; set up a Brand Account; export revenue and traffic data monthly |
| Studio-only steps stay manual | Precaution | Planned (Studio checklist) | Keep; never automate Studio with Playwright |
| Licensing the back catalog | Weak to moderate | Not in the plan | Pitch aggregators after 40–60 documentaries |
| Skip list | Strong | — | Medium's paywall, Nebula, AI-training licensing, stock marketplaces, an own FAST channel, automated Reddit posting |

> **Update (December 19, 2026):** The "Status in the plan" column describes the December 14 plan. Every change in this table is now in the revised plan (Part 5).

The additions cost human time. By my estimate they add roughly two to three hours a week. The largest items are 10–15 minutes per video for the originality ledger, 30–60 minutes a week for the newsletter, 15–30 minutes of quality checks per podcast episode, 30–60 minutes a week for the Facebook and LinkedIn mirrors, a minute per Short for its link, and, once deals arrive, 10–20 minutes per sponsor read. The plan can pay for this by not scaling documentaries from one a week to three. The statistic it cites for volume is already met at one video a week per channel: channels that uploaded 52 or more videos in a year crossed 1,000 subscribers 30.8% of the time ([vidIQ](https://vidiq.com/research/youtube-uploads-1000-subscribers/)).

Order matters for a 5–15-hour week. The first decision, before launch, is where the operator legally resides and banks. That decides eligibility for TikTok's Creator Rewards, Spotify's Partner Program and the Stripe-based newsletter payouts. The other pre-launch steps are recording the voice clone, setting up a Brand Account, and building the originality ledger, title-pattern check and cross-platform disclosure module. At launch come the newsletter, written guides, the Shorts linking routine, original tests in tutorials and the Facebook mirror. After about 20 videos, once retention and fact-check results hold up, come the podcast edition, TV compilations, launch comparisons and a TikTok route. Sponsorships with human reads, a utility membership, Fast Track and a licensing pitch wait until the channel has traction, roughly 50,000–100,000 subscribers.

The avoid list matters as much as the additions. At the channel level, that means no multi-channel farms or templated series, and no AI "expert" or adviser persona. In sponsorships and packaging, it means no AI-voiced endorsements, no alarm-word titles on routine news and no undisclosed affiliate "tests." Visually, the channel should neither copy a rival's look nor reuse the same popular stock clips, and it should never use photoreal AI reenactments of real people or events. Shorts should skip retention tricks and narration over other people's footage, and cross-posts should never be watermarked downloads from another app. Videos should not be stretched for watch time, and a tutorial's title year should not change without a fresh test. Medium's paywall is closed to AI-written work. Buying a monetized channel to skip the 2027 threshold backfires: the buyer inherits the channel's history, may face Partner Program re-verification and loses weeks of AdSense in the transfer ([Empire Flippers](https://empireflippers.com/buying-a-youtube-channel/)). Finally, once a review starts, the operator should neither delete videos nor strip provenance data.

### Conclusion

The research changes what "faceless" means. It began as a production shortcut. By December 2026 it is a trust deficit, and every successful channel fills it with something else: a narrator the audience recognizes, sources on screen, tests viewers can reproduce, or a list of readers it owns. The pipeline's two strongest assets, quote-verified research and Playwright-verified tutorials, are exactly those substitutes. The plan already puts source tags on screen and source lists in descriptions, but it treats verification mainly as an internal gate. Making verification part of the product, through a sources newsletter, test conditions shown in every tutorial and an appeal-ready record, turns the plan's compliance machinery into the channel's brand.

The second shift is economic. The expensive inputs are the research packet and the thesis, not the render. The pipeline's leverage therefore comes from how many outputs each packet feeds (documentary, Shorts, newsletter issue, written guide, podcast episode and eventually a licensing deliverable), not from how many documentaries it ships a week. That inverts the plan's volume lever. On this evidence, one well-sourced story rendered six ways is a better bet than three thinner stories rendered once. It compounds owned audiences and saleable assets while staying clear of the repeated patterns that enforcement targets. One question remains open: whether an AI-narrated documentary can hold viewers the way human narrators do. Nobody has published that data, so the first 20 videos should be measured to answer it, through retention traced to sentences, return viewers and sponsor response.

## Part 5. The automated pipeline plan (revised December 19, 2026)

*Source file: `plans/Automated video pipeline plan.md` (December 14, 2026, revised December 19 and December 20, 2026). Question it answers: For the chosen formats, how can an end-to-end automated pipeline built on Claude (and swappable to other models) take each video from start to finish while staying monetizable and earning the most? Included in full, with its headings moved one level down. This is the current plan.*

*Plan date: December 14, 2026; revised December 19 and December 20, 2026. Builds on [AI faceless channel monetization](#part-2-monetization-and-earnings-report), [Best faceless AI video genres](#part-3-genre-analysis-report) and [Faceless channel playbooks across platforms](#part-4-how-other-faceless-channels-and-platforms-work). Policy, pay-rate and sponsor figures come from those reports; API and pricing facts were re-checked on December 13–14, 2026.*

**What the December 19 revision changed**, based on the playbooks report:
- Cut the volume target to one documentary and one tutorial a week, with two of each as the ceiling.
- Made a clone of your own voice the default narrator, and put every sponsor read in your real voice.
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

### What the pipeline does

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
8. **Your voice, not a stock voice.** Narration defaults to a clone of your own voice, and you record every sponsor read in your real voice. Audiences in this genre attach to one narrator, and sponsors push back on AI-voiced endorsements.

Automation changes one conclusion of the genre report. There, a 5-hour week made tutorials the better primary format, because a documentary took 12–20 hours. At about 1.25–1.5 hours of your time per documentary, documentaries can stay primary at any of your time budgets.

Nobody has yet shown that an AI-narrated business documentary channel can hold viewers at scale; the playbooks report found none. The first 20 videos are partly an experiment, measured in stage 15.

### Why the pipeline keeps three human checkpoints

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

### Architecture at a glance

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

### The swappable model layer

#### One interface for every language model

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

#### Roles and default routing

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

#### What the Claude adapter has to handle (API as of December 2026)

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

#### When a swapped-in provider lacks a feature

| Feature | With Claude | Fallback in the pipeline |
|---|---|---|
| Web search | Server-side search tool | A search port (Brave, Tavily or Exa API) plus our own fetcher and text extractor |
| Citations | Built-in citations | The model returns a quote and source ID, and code checks that the quote exists in the saved source |
| Structured output | Enforced schema | JSON mode or prompt instructions, our validator, and one repair call |
| Batches | Batch API at 50% off | Run live, or use that provider's batch endpoint |
| Caching | Cached prompt prefixes | Run uncached, at higher cost |
| Image input | Built in | Send image-checking roles to a provider that supports it |

The quote check is our own code in every case, so the quality of fact-checking doesn't depend on which model wrote the claim.

#### Model swaps are tested first

Keep a "golden set" of about ten past topics with approved dossiers and scripts. Before any swap, run the candidate model on them and compare:

- How often it makes a claim its sources don't support.
- How often its output fails the schema.
- A blind rubric score for script quality against the current model.
- Cost and time per video.

Switch only if the candidate does at least as well. The same suite tests any prompt change the learning loop proposes.

#### The two open-ended stages run on our own loop

Research and tutorial exploration let the model choose its own next action. Both run on a small loop we host, so any model that can call tools can drive them. Anthropic's Managed Agents can host these loops and a sandbox for you instead. It's in beta, bills for session runtime on top of tokens, and keeps session history until it's deleted. But it ties those two stages to Claude, so this plan runs them on your own machine using the standard Messages API.

#### Every vendor sits behind a port, not just the language model

Vendors in this space keep disappearing:
- OpenAI closed the Sora app in April 2026 and its API in September 2026.
- PlayHT shut down in 2025.
- Google's video-model names keep changing.

| Port | Default | Alternatives |
|---|---|---|
| Language and image understanding | Claude Opus 5.5 | Any tool-calling model, through an adapter |
| Voice | A clone of your own voice on ElevenLabs, with character-level timestamps ([docs](https://elevenlabs.io/docs/api-reference/text-to-speech-with-timestamps)) | Your own recorded voice, aligned automatically; another provider's clone of your voice; Sarvam Bulbul v3 for Indian-language dubs |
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

### Documentary pipeline, stage by stage

#### 1. Scout (weekly)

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

#### 2. Research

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

#### 3. Angle and outline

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

#### 4. Script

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

#### 5. Fact and policy check (automatic gate)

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

#### 6. Visual plan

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

#### 7. Assets and license ledger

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

#### 8. Voice and timing

- **Default.** ElevenLabs' speech-with-timestamps endpoint returns the timing of every character, which syncs scenes and captions. A pronunciation list covers the names of companies and people.
- **Two voice options,** both your own:
  1. **Default: a clone of your own voice,** made from a one-time recording session in Phase 0.
  2. **Record it yourself.** The pipeline gives you a teleprompter script and lines up your recording automatically, which adds about 20 minutes. Use it for flagship episodes, or switch to it for good if the first 20 videos show the clone losing viewers.

  The shared stock voice is dropped. Audiences in this genre attach to one narrator: when a writer voiced How Money Works' sister channel, viewers pushed back until the original narrator returned. YouTube doesn't require you to disclose that you cloned your own voice, but other platforms and Apple Podcasts do (see Compliance).
- **Sponsor reads, always in your real voice.** You record each read (10–20 minutes) and the pipeline drops it into the sponsor module. The sponsorship agency ADOPTER Media writes limits on AI voice clones in host-read ads into its contracts, and Google's guidance to advertisers credits a human voice with a 12% higher conversion rate.
- **Check.** The narration is transcribed back to text and compared with the script, to catch skipped words and mispronunciations.
- **Cost.** A 2,000-word script is about 12,000 characters. That's roughly $0.50–1.20 at published API rates (sources disagree on the exact rate), or it comes out of a subscription plan. A 3,000-word script costs about half as much again.

#### 9. Render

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

#### 10. Automatic QA

- **Technical checks:** the length is in range, there are no black or frozen frames, the loudness and peaks are right, and the subtitles are in sync.
- **Content checks:**
  - About one frame every five seconds is compared, by image analysis, with the line being spoken.
  - On-screen numbers are checked against the dossier, including labels rendered inside 3D scenes, which are read back from sample frames.
  - AI-generated images are checked for garbled text and realistic-looking people.
- **Channel-level sameness.** The first 30 seconds, the story structure, the title pattern and the thumbnail (by image fingerprint) are compared with the last 30 uploads. The 30-upload window follows press reports of how YouTube's enforcement works; YouTube hasn't confirmed it.
- **TV check.** Sample frames are scaled down to TV viewing distance to confirm that chart labels and on-screen text stay readable.
- **Failures** go back to the stage that caused them. A clean result goes to checkpoint C, your final watch.

#### 11. Package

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

#### 12. Publish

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

#### 13. Shorts, dubbing and other platforms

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

#### 14. Newsletter, written guide and podcast edition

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

#### 15. Analytics and learning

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

### Tutorial pipeline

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

### Revenue levers built into the pipeline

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

### Compliance built into the pipeline

| Rule or risk | Where it's enforced | How |
|---|---|---|
| YouTube's inauthentic, mass-produced content rules | Scout, outline, script, visual plan, package, QA | Story structures and title shapes rotate; a similarity check against the last 30 uploads covering openings, structures, titles and thumbnails; mix rules for visuals; a cap of two long videos a week per channel |
| Reused content ("readings of other materials") | Scout, research, script | The originality ledger; at least 8 sources, at least 3 primary; a limit on overlap with any one source; one computed insight per documentary; one original test per tutorial |
| AI presented as a human expert | Policy check | No claims of credentials, no AI persona presented as an expert, no investment advice, educational framing |
| Accuracy and defamation | Fact check, checkpoint B | Word-for-word quote checks, number checks, attribution of allegations |
| Disclosing AI-generated media on YouTube | Package and publish | `containsSyntheticMedia` set to true for any realistic AI-generated visual; no realistic AI images of real people |
| Disclosing AI on other platforms | Disclosure module, stages 13–14 | TikTok's `is_aigc` flag; Meta's AI label; the AI-voice disclosure Apple Podcasts requires in each episode's audio and metadata; a standing "narration is AI-voiced" line on every profile. Since December 2, 2026, Instagram has removed unlabeled realistic AI content from recommendations. Remotion re-renders every frame, which strips the C2PA provenance data from Veo or Gemini assets, so platforms' automatic labels will rarely fire and the module sets labels itself. Never strip provenance on purpose |
| Paid promotion | Package and publish | `hasPaidProductPlacement` always set; `brandPartner` when sponsored; disclosure text as the FTC requires; sponsor reads only in your own voice |
| Content made for kids | Publish | `selfDeclaredMadeForKids` always set explicitly to false |
| Copyright | Assets | The license ledger, rendering blocked on any unlicensed asset, licensed music only, no stock clip reused across videos |
| Content ID on Shorts | Render, stage 13 | YouTube Shorts kept to 60 seconds or less unless every asset is your own or from the Audio Library; any claim blocks a longer Short worldwide |
| Unoriginal content on Meta and TikTok | Stage 13 | Your own clean renders only, never another app's watermark; stock-footage montages kept a minority of any Short |
| Studio automation | Publish | Studio-only settings stay manual; no browser scripts in YouTube Studio |
| Appeal readiness | Every stage, stage 15 | The appeal kit: your edits and approvals, the dossier and source copies, the license ledger and the monthly data exports. If a review starts, appeal within the 21 days with that kit. Don't delete videos, re-export them to disguise them or open a new channel to get around it |
| Advertiser-friendly content | Policy check, QA | Flags for profanity, violence and sensitive topics |
| India, if you're based there | Policy check, package | SEBI: no stock tips. ASCI: an AI label on sponsor reads voiced by AI, from about January 2027 |
| Publishing too early by accident | Publish | Privacy always set to private with a scheduled publish time |

### Your time, throughput and cost

#### Your time per video once the pipeline is tuned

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

#### How much the pipeline can produce

| Your hours a week | Documentaries a week | Tutorials a week | Where the rest of your time goes |
|---|---|---|---|
| About 5 | 1 | 1 | The learning memo, the newsletter and the Facebook mirror |
| About 10 | 1 | 1 | Everything above, plus the LinkedIn mirror, the podcast edition and the monthly fast-lane story, plus building a buffer of 2–3 finished documentaries |
| About 15 | Up to 2 | Up to 2 | Sponsor reads, course and TV compilations, preparing the back catalog for licensing |

Two long videos a week per channel is the ceiling, whatever your hours; beyond that, sameness and errors creep in, and repeated patterns are what enforcement targets. Extra hours go into owned outputs and quality, not more videos. One a week already meets the 52-videos-a-year mark the upload statistics reward. Keep a buffer of 2–3 finished documentaries, because going quiet is what hurts: one channel in this genre lost 91% of its monthly views within 19 months of its last upload.

#### Cost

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

### Tech stack and repository layout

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

### Build roadmap

| Phase | Weeks (rough, building part-time with Claude Code) | What you get |
|---|---|---|
| 0. Setup | 1 | The decision on where you live and bank, accounts and keys, Brand Accounts, your voice clone, the channel bible, a seed list of competitor channels |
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
- **Voice.** Set up the ElevenLabs account and record the session for your voice clone, the default narrator.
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

### Risks and what stays manual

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
| Someone clones your voice | It happens to known narrators: ColdFusion's creator got 12 videos narrated with an AI copy of his voice taken down. Search for your channel's name and narration from time to time, and keep your recording session files as proof |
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

### What the plan leaves out on purpose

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

### Sources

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

## Part 6. Index of the research notes

The reports in Parts 2–4 were written from 7,869 lines of research notes by 16 researchers. The notes hold more detail than the reports: every channel statistic, quote and source the researchers found, including material that didn't make it into a report. They are working notes, so they repeat themselves in places, and a few claims in the fourth round were not tied to a retrieved source (see Part 1, section 1.11). Each entry lists the note's questions, which double as its section headings.

### AI faceless channel monetization

*Behind Part 2. Five researchers. Folder: `research_notes/AI faceless channel monetization/`.*

- **[ai_tools_workflow_costs_niches.md](research_notes/AI%20faceless%20channel%20monetization/ai_tools_workflow_costs_niches.md)** (438 lines). AI Faceless Video Channels: Tool Stack, Production Workflow, Costs, and Niche Selection (as of December 13, 2026).
  - Q1. Leading tools at each stage and their late-2026 prices and plan limits
  - Q2. Cost per finished video and per month: 30 Shorts/month vs 8–12 long-form 10-minute videos/month (low, mid and high budget; USD and INR)
  - Q3. Human time per video, and the human input needed to stay "original" under platform rules
  - Q4. Niches: which are common, saturated, high-RPM, or policy-risky (including Indian regional-language opportunities)
  - Q5. Legal and IP issues: copyright of AI output, voice-cloning consent, music licensing, and commercial-use terms
  - Q6. 2025–2026 trends that changed the economics

- **[earnings_evidence_and_risks.md](research_notes/AI%20faceless%20channel%20monetization/earnings_evidence_and_risks.md)** (359 lines). AI Faceless Channel Monetization: Real-World Earnings Evidence, Outcome Distribution and Risks (as of Dec 13, 2026).
  - 1. Documented case studies of faceless/AI channels and their earnings
  - 2. Aggregate studies of creator income distribution
  - 3. Time to monetize and to meaningful income; failure and abandonment rates
  - 4. Major risks that have destroyed faceless channel income (with dates)
  - 5. India / South Asia vs US / Tier-1 audiences, and regional-language channels
  - 6. Monthly earnings scenarios from the evidence

- **[offplatform_income_streams.md](research_notes/AI%20faceless%20channel%20monetization/offplatform_income_streams.md)** (426 lines). Monetization streams beyond platform ad revenue for faceless / AI-generated video channels (as of 13 Dec 2026).
  - 1. Sponsorships and brand deals: rates by platform and tier, whether brands sponsor faceless/AI channels, and the disclosure rules (FTC, ASCI)
  - 2. Affiliate marketing: Amazon (US and India), AI/SaaS programs, YouTube Shopping, TikTok Shop and conversion rates
  - 3. Digital products and services: templates, ebooks, courses, prompt packs, Notion templates, email lists, done-for-you channel management
  - 4. Fan funding: memberships, Patreon, Super Thanks, TikTok Subscriptions, Gifts and LIVE
  - 5. Licensing and other streams: content licensing, AI stock footage and music, AI training data, selling or flipping channels, "cash cow" agency models
  - 6. What share of a successful faceless channel's income comes from ads vs. sponsorships vs. affiliate vs. products?
  - 7. Scams and risky schemes: guru courses, "YouTube automation" services, view-botting, buying subscribers, and what regulators and journalists say

- **[shortform_platforms_monetization.md](research_notes/AI%20faceless%20channel%20monetization/shortform_platforms_monetization.md)** (265 lines). Monetizing Faceless AI-Generated Short Video on Non-YouTube Platforms (TikTok, Facebook, Instagram, Snapchat, X, Pinterest), as of December 2026.
  - 1. TikTok: Creator Rewards Program (CRP), eligibility, RPM, qualified views, countries, AI rules, Shop/Subscriptions, and the 2026 US joint venture
  - 2. Facebook: Content Monetization, eligibility, payout per 1,000 views, the 2025–2026 originality crackdown, and AI "slop" earnings
  - 3. Instagram: direct pay for Reels, AI labels, and how faceless accounts monetize
  - 4. Snapchat: Spotlight and the unified Monetization Program
  - 5. X (Twitter) and Pinterest
  - 6. Most and least favorable platforms for AI faceless content in 2026, and enforcement against AI content farms
  - 7. Cross-posting the same AI video to multiple platforms: allowed? risks?
  - 8. Country availability and India-specific options

- **[youtube_monetization_policy_rpm.md](research_notes/AI%20faceless%20channel%20monetization/youtube_monetization_policy_rpm.md)** (379 lines). YouTube Monetization for Faceless / AI-Generated Channels: Policy, Eligibility and RPM/CPM (as of December 2026).
  - 1. YPP eligibility tiers, thresholds and revenue-share splits (current rules plus the Feb 1, 2027 change)
  - 2. Inauthentic content policy (July 15, 2025), later clarifications, and enforcement in 2025–2026
  - 3. AI disclosure ("altered or synthetic content") labels and likeness detection: do they affect monetization?
  - 4. Long-form RPM and CPM by niche
  - 5. YouTube Shorts RPM versus long-form
  - 6. Audience geography: Tier-1 versus India and other lower-RPM regions
  - 7. How long new faceless channels take to reach YPP, and what share ever do
  - 8. Other YouTube revenue streams relevant to faceless channels


### Best faceless AI video genres

*Behind Part 3. Five researchers. Folder: `research_notes/Best faceless AI video genres/`.*

- **[high_rpm_educational_genres.md](research_notes/Best%20faceless%20AI%20video%20genres/high_rpm_educational_genres.md)** (453 lines). High-RPM Educational/Informational Faceless Genres: Genre-Specific Evidence (as of Dec 14, 2026).
  - Q1. What RPMs do these genres actually earn (measured vs planning benchmarks), and how much does RPM depend on US/UK/CA/AU viewers?
  - Q2. Which faceless or mostly-faceless channels succeed in each genre in 2025–2026, and with what stats?
  - Q3. How saturated is each genre in 2026, and are new faceless channels still breaking through?
  - Q4. Policy risk: what can faceless finance, health or legal channels do and not do to stay monetized? Were any finance or AI-news faceless channels demonetized in 2026?
  - Q5. Production effort per 8–15 minute video by genre. Is 5–15 hours/week (~1 video/week) feasible?
  - Q6. Sponsorship and affiliate fit per genre. Which genre has the best total revenue per 1,000 views (ads + sponsors + affiliates)?
  - Q7. Which genre best fits a solo creator with 5–15 hours/week, moderate tech/AI and finance/business knowledge, open to any language or audience?

- **[indian_language_multilingual_genres.md](research_notes/Best%20faceless%20AI%20video%20genres/indian_language_multilingual_genres.md)** (241 lines). Indian-Language Faceless Genres and Multilingual Strategies for Reaching Tier-1 Viewers (as of 14 Dec 2026).
  - Q1. Which faceless genres earn the most in Hindi and regional languages, and what are the RPMs in INR by genre?
  - Q2. Which Indian faceless channels succeeded in 2025–2026, and with what subscriber, view and earnings figures?
  - Q3. India-specific monetization by genre: YouTube Shopping affiliates, Amazon India rates, sponsorship rates, SEBI finfluencer rules and ASCI AI labelling
  - Q4. YouTube multi-language audio and auto-dubbing in 2026, Indian creators reaching Tier-1 audiences, and the share of Indian channels' watch time from abroad
  - Q5. Competition: is Hindi or regional faceless content less saturated, and does higher view volume make up for lower RPM? (worked comparisons)
  - Q6. Production feasibility at 5–15 hours/week: Indian-language AI voice tools and their quality

- **[niche_demand_sponsor_affiliate_economics.md](research_notes/Best%20faceless%20AI%20video%20genres/niche_demand_sponsor_affiliate_economics.md)** (430 lines). Niche demand, saturation, sponsorship and affiliate economics: cross-genre comparison (as of Dec 2026).
  - Q1. Which niches grew fastest (views, watch time, breakouts) in 2025–2026, which are saturated, and where do small channels still produce outliers?
  - Q2. Sponsorship spend by category, most active sponsor verticals in 2026, CPM by niche, and faceless-channel sponsorship
  - Q3. Affiliate economics by niche: what converts best, and affiliate revenue per 1,000 views
  - Q4. Total revenue per 1,000 views by niche (ads + sponsors + affiliates)
  - Q5. Audience geography by niche: which niches attract a high share of US/UK/CA/AU viewers?
  - Q6. Practical niche validation: tools, metrics, test duration, and niche-switching vs persistence

- **[passive_music_shortform_genres.md](research_notes/Best%20faceless%20AI%20video%20genres/passive_music_shortform_genres.md)** (318 lines). Passive, ambient, music and short-form-first faceless genres: earning potential and risk as of December 2026.
  - Q1. RPMs for ambient, sleep and music, how long videos and 24/7 streams monetize, and AI-music policy on YouTube Music, Content ID and Spotify/Deezer/Tidal
  - Q2. Kids' content: made-for-kids ad limits, the 2026 push against AI kids' content, and whether any AI kids channels still earn
  - Q3. Which genres the inauthentic, generic or repetitive policy (YouTube), TikTok's exclusions and Meta's originality rules hit, with 2025–2026 enforcement examples
  - Q4. Which short-form genres perform best on TikTok Creator Rewards, Facebook Content Monetization and YouTube Shorts, with per-genre RPM evidence
  - Q5. Example channels by genre with stats and earnings (labeled)
  - Q6. Effort against reward: production hours, tool costs, upload volume, and fit for a solo creator with 5–15 hours a week

- **[story_documentary_genres.md](research_notes/Best%20faceless%20AI%20video%20genres/story_documentary_genres.md)** (302 lines). Story-Driven and Documentary-Style Faceless Genres: Financial Performance (as of December 14, 2026).
  - 1. What RPMs do these genres earn (measured vs. estimated), and how do very long videos change revenue per viewer?
  - 2. Which faceless channels succeed in each genre in 2025–2026, with stats?
  - 3. How saturated is each genre in 2026 after the AI flood, and are small channels still breaking out?
  - 4. Policy risk: which formats are hit by reused or inauthentic content rules, and what does a policy-safe version look like?
  - 5. Production effort: hours per video by genre, feasibility at 5–15 hours/week, and how much AI can safely do
  - 6. Non-ad income per genre: sponsors, rates, Patreon, merch
  - 7. Genre fit for this creator's profile (solo, 5–15 hrs/week, any language, moderate history/science, tech/AI and finance knowledge, willing to research)


### Faceless channel playbooks across platforms

*Behind Part 4 and the December 19 plan revision. Six researchers. Folder: `research_notes/Faceless channel playbooks across platforms/`.*

- **[audio_written_licensing_channels.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/audio_written_licensing_channels.md)** (643 lines). Audio, written, membership and licensing channels for re-monetizing faceless documentary and tutorial content (as of 15 Dec 2026).
  - 1. Podcasts: Spotify Partner Program, Spotify for Creators, Apple Podcasts and YouTube's podcast features. Eligibility, payouts, observed rates, whether narrated documentaries qualify, and AI-voice rules
  - 2. Newsletters: building email lists from YouTube; beehiiv and Substack ad and paid-subscription economics; precedents for automated newsletters built from research notes
  - 3. Medium and other written platforms: payouts and AI-content rules
  - 4. Nebula: how it works for creators, who gets in, revenue share, earnings disclosures, status in 2026
  - 5. Memberships: Patreon and alternatives for faceless channels. Conversion rates and offers that work
  - 6. Licensing: FAST and OTT channels, distributors, airlines, educators and stock marketplaces. Terms, revenue, minimum library sizes, and whether AI narration is accepted
  - 7. AI-training-data licensing: who pays for video, rates per minute or hour, rights requirements, whether AI-assisted footage qualifies, and the risks
  - 8. Ebooks and audiobooks (Kindle Direct Publishing)
  - 9. Which of these gives the best return for the least effort, for these three formats?
  - Ideas we could use

- **[faceless_operations_tools_and_enforcement.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/faceless_operations_tools_and_enforcement.md)** (802 lines). Faceless YouTube Operations, Ideation/Packaging Tools, YouTube-Native Features, Scaling, and the 2025–2026 Inauthentic-Content Enforcement (notes as of Dec 15, 2026).
  - 1. Operations: team roles, per-video costs before and after AI, SOPs and quality control, outsourcing marketplaces, disclosed numbers
  - 2. Ideation and packaging tools; how operators remix proven topics; title/thumbnail testing results
  - 3. Scripting and retention frameworks; data on what raises average view duration
  - 4. YouTube-native features (2025–2026): adoption, results, and API vs Studio-only
  - 5. Scaling: one channel with multi-language audio vs separate language channels; multi-channel portfolios; channel buying and selling
  - 6. Enforcement, July 2025 to December 2026: who was hit, who was spared, appeal outcomes, YouTube statements, safe practices
  - 7. Ideas we could use

- **[longform_documentary_channel_case_studies.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/longform_documentary_channel_case_studies.md)** (617 lines). Faceless Long-Form Documentary and Explainer Channels (Business, Tech, Finance, and Adjacent History/Geopolitics): Case Studies and Transferable Tactics (as of December 15, 2026).
  - 1. Which faceless channels lead this genre in 2025–2026, which newer AI-assisted channels exist, and which lost monetization?
  - 2. Channel case studies: angle, style, length, cadence, trajectory, breakouts, title formats, series
  - 3. How do they research and script? (sources, fact-checking, structure, time per video, team, outsourcing)
  - 4. Visual approach, licensing, fair use and copyright disputes
  - 5. Topic selection and packaging: titles and thumbnails, A/B testing, news vs evergreen, feature-length videos and TV viewing
  - 6. Monetization stack and disclosed income
  - 7. How do audiences and sponsors react to AI narration or AI visuals in this genre? Do sponsors or networks refuse AI-voiced ad reads?
  - 8. Which tactics transfer to an automated, AI-assisted pipeline, and which depend on human craft?
  - Ideas we could use

- **[platform_opportunities_beyond_youtube.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/platform_opportunities_beyond_youtube.md)** (719 lines). Platforms beyond YouTube for a faceless, AI-assisted business/tech channel (TikTok, Instagram, Facebook, X, Snapchat, LinkedIn, Pinterest, Reddit, Threads, Rumble, plus 2025–2026 entrants), as of mid-December 2026.
  - 1. Platform-by-platform monetization map: programs, eligibility, countries, observed payouts (including 2025–2026 entrants)
  - 2. Long videos (10–20+ minutes): who pays, and realistic extra revenue from cross-posting the YouTube library
  - 3. AI-content, originality and cross-posting rules; "see less AI" controls; evidence on reach
  - 4. Official APIs for automated posting: access, audits, limits, costs
  - 5. Changes during 2025–2026 that matter
  - 6. Fit with the three formats and the adaptations each platform needs
  - Ideas we could use

- **[shortform_faceless_playbooks.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/shortform_faceless_playbooks.md)** (719 lines). Faceless short-form playbooks across YouTube Shorts, TikTok, Instagram Reels and Facebook Reels (education, business, tech, history, facts), as of mid-December 2026.
  - Q1. Which faceless short-form accounts in these niches are most successful in 2025–2026, and what are their metrics?
  - Q2. Which formats work: hooks, loops, series, captions, narration, AI visuals vs real footage, lengths, audio?
  - Q3. Does clipping long-form into Shorts work? Standalone vs teaser, evidence on Shorts driving long-form, and 2025–2026 YouTube features linking the two
  - Q4. Cadence and cross-posting: posting frequency, identical uploads across platforms, watermark and repost penalties, Meta's 2025 crackdown, TikTok's originality rules
  - Q5. Funnels: link in bio, pinned comments, lead magnets, newsletters, products, and any disclosed conversion data
  - Q6. The 2025–2026 "AI slop" wave: which faceless AI accounts were throttled, demonetized or banned, and how AI labels affected reach
  - Q7. What can be automated (clip selection, captions, 9:16 reframing, scheduling, posting), and which tools do top accounts use?
  - Ideas we could use

- **[tutorial_tech_education_channel_case_studies.md](research_notes/Faceless%20channel%20playbooks%20across%20platforms/tutorial_tech_education_channel_case_studies.md)** (758 lines). Faceless tutorial and tech-education channels: case studies and transferable playbooks (as of Dec 15, 2026).
  - Q1. Which faceless channels lead software/AI-tool tutorials and tech explainers in 2025–2026? (candidate list verified and extended)
  - Q2. Formats: length, structure, pacing, recording/editing techniques, and which formats earn most per view
  - Q3. Topic selection: search-driven vs news-driven, first-mover speed, and how tools are chosen
  - Q4. Keeping tutorials current: UI changes, outdated videos, re-recording, years in titles, pinned corrections, unlisting/deleting, and search effects
  - Q5. Monetization: affiliate programs, sponsorships, products/courses, templates and lead magnets, email lists, communities, B2B and exits
  - Q6. Saturation (2024–2026), what distinguishes channels that kept growing, and trust issues (disclosure, hype, clickbait)
  - Q7. AI in their own production (AI voices, avatars, AI-written scripts) and policy or audience problems
  - Q8. Cross-platform: written mirrors for Google, newsletters, X/LinkedIn distribution, and evidence of results
  - Ideas we could use

