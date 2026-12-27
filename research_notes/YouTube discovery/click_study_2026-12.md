# What makes people click: titles and thumbnails (27 December 2026)

Follows `title_thumbnail_study_2026-12.md` (four channels, 1,298 videos) and `topic_scout_study_2026-12.md`. The question: how should the pipeline make and choose titles and thumbnails, so that the most people click and watch?

**Short answer:** no design feature separates hits from flops. A blind judge does, clearly more often than chance, when it sees thumbnail and title together and is asked which would get more views. So the pipeline now makes many options, ranks them blind among real videos, tries again to beat its own best, and keeps the winners that are true.

## What was measured

| Sample | Size |
|---|---|
| Titles of long films: 89 large channels, and 45 small ones having a hit | 13,063 films |
| Thumbnails with titles, rated without knowing the views | 816, from 77 channels |
| Two films of one channel at least 2.8 times apart in views, no older than 150 days | 254 pairs, 68 channels |
| Whole packages (thumbnail and title) ranked in mixed lists of 16 | 320 |

Views are public counts of 26 December 2026, always against the same channel's usual. "Link" is a correlation inside each channel: 0 is none, 1 is perfect. The 816 are the clearest hits and flops, so their links are larger than they would be among all films.

## A judge can tell, a feature can't

**Which of two films got more views?** (chance: half)

| The judge sees | All 254 | Large channels (66) | Small channels (188) |
|---|---|---|---|
| Title only | 68% | 79% | 64% |
| Thumbnail only | 63% | 79% | 57% |
| Both | 66% | 80% | 61% |
| Both, when it was sure (52 pairs) | 83% | | |

**Asking plainly works best.** Ranking 320 packages, "how many views do you expect" gave a link of +0.36. A role-play ("you are twenty adults scrolling in the evening", with advice on what people like) gave +0.22. Our judges had been written the second way. For titles alone the two wordings came out about equal.

**It isn't memory.** On large channels' films no older than 120 days, the judge did at least as well as on older ones: 86% of pairs right against 72% (only 14 recent pairs), and 87% for titles alone (150 pairs).

**What goes with views in a thumbnail** (816 rated blind; chance alone gives up to about ±0.07)

| | Link |
|---|---|
| "Would an ordinary adult click this pair?" | +0.28 |
| Picture and title leave one question open | +0.23 |
| Words readable at phone size | +0.12 |
| Picture and title tell one story | +0.11 |
| A shop front as subject | +0.10 |
| One large subject | +0.10 |
| Professional look | +0.10 |
| Words that say what happened | +0.08 |
| Famous person; pointer; news style; trouble visible; how known the thing is | -0.01 to +0.04 |
| Strong emotion; a chart or map; clutter; bright colours | -0.04 to -0.05 |
| A figure; an unknown person; no words at all | -0.06 to -0.07 |

A model using all features together did no better on channels it hadn't seen (0.29) than the click judgement alone (0.28). The same template ("CUSTOMERS HAD ENOUGH" over a shop front) made a 364-times hit and a flop on one channel.

**What goes with views in a title** (against the same channel's other films)

| | Large channels (10,835) | Small channels (2,228) |
|---|---|---|
| "What happened to" | 1.47x | 1.18x |
| "Nobody", "everyone" | 1.24x | 1.15x |
| Collapse, downfall, bankrupt | 1.20x (1.03x lately) | 1.30x |
| Ends or breaks off with "..." | 1.19x | 1.58x |
| "Finally", "just", "now" | 1.09x | 1.35x |
| Question mark | 1.00x | 0.97x |
| Any figure | 0.95x | 0.95x |
| Starts with "How" | 0.97x (0.90x lately) | 0.85x |
| "Secret", "hidden", "truth" | 1.09x (0.83x lately) | 0.85x |
| 25 to 69 characters | 0.99x to 1.01x | 0.86x to 0.93x |
| 70 characters or more | 0.95x | 1.24x |

About 35 features were tested, so a few will look real by chance. The firmest are "what happened to", "nobody", collapse and "..." (large channels), and "finally" (small ones).

## What changed in the pipeline

| Finding | Change |
|---|---|
| The judge beats the rules | 20 titles and 10 thumbnail ideas instead of 12 and 6. Titles are ranked blind among real ones. Finished pairs are ranked blind among 24 real videos, four times in different company |
| Plain questions work best | The ranking of pairs asks for expected views and gives no advice |
| Hits show what people want | The packager sees up to ten real current hits with their views, and is told to learn from them and copy nothing |
| The first idea is rarely the best | A second round: it sees its best and worst, and the real videos that beat them, and tries again |
| Readable, large, one story | A headline style: words right across the picture, one of them in colour |
| Words that say what happened | The instructions prefer them to words that name the thing. Up to five words instead of four |
| Length hardly matters | Up to 70 characters instead of 60, if the first 45 make sense alone. One "..." at the end is allowed |
| Chasing clicks tempts to exaggerate | The judge now also checks every title against the film's facts. A pair that misleads is left out, however well it ranks |

## Tried on the Macy's film

A copy of the film was packaged again, and all versions were ranked blind together among 24 real videos (twelve rounds):

| Version | Above this share of real videos, on average | Best pair |
|---|---|---|
| Published on 25 December | 4% | 5% |
| Made with the rules in use until today | 30% | 46% |
| New, first run | 54% | 65%: "A Macy's Employee Hid $151 Million and Took No Cash" |
| New, second run | 46% | 59%: "What Happened at Macy's Was Stranger Than Theft" |

- The second round of ideas gave the winner in both runs.
- The honesty check left out 7 titles and 2 pictures in the first run, 8 and 5 in the second. Many of them read as if $151 million in cash had been taken.
- Words across the picture and words on cards ranked alike (six ideas drawn both ways: place 0.40 and 0.36), so both stay in use.
- **Single scores move a lot.** A pair at 79% in its own contest got 52% and 65% later, and one at 75% got 34%. Picking the best of many favours lucky ones. So the finalists are now ranked again in new company, eight rounds, and only that number is reported.

## Limits

- **The judge is the same model that wrote the titles**, and this is one film.

- **Nobody outside a channel can see click-through rates.** Everything here is views, which also depend on how long people watch.
- **The judge is right about two times in three**, not always, and weaker on small channels, whose views are noisier.
- **It was tested on different films, not on different packages of one film.** That it can also tell the better of two thumbnails for the same story is likely, but not shown. YouTube's own test (three pairs per film, by watch time) is what decides that.
- **"Above 80% of real videos" is no forecast.** The channel is new, and YouTube shows its films to few people at first.
- **All correlation, one day's counts, one model as judge.**
