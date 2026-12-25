# One film a week plus Shorts: which pattern? (25 December 2026)

**Question:** does a long film at the weekend with a Short every other day bring more viewers, or is another pattern better?

**Answer:** nothing found shows that Shorts raise or lower the views of films. They go with faster subscriber growth and reach strangers more easily on a new channel. Suggested: **film on Sunday, two Shorts a week cut from it, a third only if the first two earn it.** This is a judgement; no study tests one film plus N Shorts a week.

## Papers

| Paper | What it found | What it can't show |
|---|---|---|
| [Rajendran et al. 2024, arXiv preprint](https://arxiv.org/abs/2402.18208) | 250 channels above 100,000 subscribers: films made after the first Short averaged 743,589 fewer views (p = 0.011). By size, only channels above 5 million were significant. "Information" channels did not fall drastically | No comparison group, so age of the video and a channel already in decline are mixed in |
| [Violot et al. 2024, ACM Web Science](https://arxiv.org/abs/2403.00454) | 70,712 channels, 16.7 million videos: Shorts get more views than films, but by less in education and politics | Compares formats, not posting patterns |
| [Posting consistency 2026, J. of Marketing Communications](https://doi.org/10.1080/13527266.2026.2647893) (abstract only) | 460 Instagram creators: steadier posting goes with more engagement | Instagram; association |
| [Kwon et al. 2026, Internet Research](https://pure.kaist.ac.kr/en/publications/more-shorter-newer-how-monetization-reshapes-creator-strategy-on-/) (abstract only) | 342 top channels: revenue sharing made Shorts shorter, not more frequent | Nothing on viewers |

Not readable: Guan 2024 (SSRN 4979201, the only difference-in-differences design) and the MIPRO 2025 case study of one educational channel.

## Industry studies (all associations)

- [YouTube Help](https://support.google.com/youtube/answer/11914225): Shorts don't hurt recommendations of long videos; there is no minimum cadence.
- [TubeAI, 84,712 channels of 10,000 to 1 million subscribers, five weeks](https://tubeai.app/blog/youtube-growth/do-youtube-shorts-help-grow-your-channel): with 1-2 films in the window, median subscriber growth per 30 days was 0.55% with no Shorts, 0.71% with 1-4, 0.92% with 5-14, 1.83% with 15 or more. Films did the same either way (1.00x to 1.02x). Smaller channels were not studied.
- [vidIQ, first ten uploads of 448,413 new channels](https://vidiq.com/research/youtube-first-10-videos-study/): first Short 1,362 median views in 30 days, first long video 180.
- [OverseerOS, 37 channels before and after their first Short](https://www.overseeros.com/blog/do-youtube-shorts-hurt-long-form-views): films 1.02x after allowing for age; a stricter subset of 16 channels 0.75x.
- [34 Indian tech-teaching channels, within-channel regression](https://github.com/GurleenSingh0701/youtube-shorts-study): -0.4% film views per 10 points more Shorts (-4.5% to +4.0%).
- [AIR Media-Tech, 18,000 channels](https://air.io/en/audience-growth/do-youtube-shorts-help-your-long-form-videos-grow-data-from-18000-channels): business and education channels that mix have more subscribers (+39%, +37%); best share of Shorts 25-40% of uploads. Sells channel services.
- [OverseerOS, 2,565 upload gaps](https://www.overseeros.com/blog/does-posting-more-on-youtube-help): the gap before a video doesn't predict a breakout (p = 0.73).

## Our own measurement: 84 business, explainer and documentary channels

Chosen by hand. Exact dates come from YouTube's public feeds (15 newest films and Shorts each: 1,195 films, 823 Shorts); views by age from channel pages (10,172 films, median ratio to the feeds 1.00).

**1. More Shorts did not go with growing films.** Median views of a channel's films from the last 12 months against the year before, 61 channels:

| Shorts a week | Channels | Films now / year before | 95% range |
|---|---|---|---|
| None | 17 | 1.03 | 0.79-1.26 |
| Under 1 | 20 | 1.01 | 0.87-1.17 |
| 1 to 2.9 | 12 | 0.97 | 0.83-1.31 |
| 3 or more | 12 | 1.00 | 0.81-1.68 |

Rank correlation 0.07 (p = 0.57). The ranges are wide: an effect of 20% either way could hide here.

**2. The biggest film-led channels post few Shorts.** Of the 25 with the most views per film, the median is one film every two weeks and one Short every six weeks. Six post a Short a week or more, two post three or more, ten posted none in a year. fern and Wendover have none at all; Half as Interesting stopped in 2021, Practical Engineering in 2022, Fireship in 2024.

**3. There a Short gets about a tenth of a film's views** (median 0.10, range 0.08-0.16, 55 channels; ahead in 4).

**4. Spacing makes no visible difference.** 607 Shorts against their neighbours: two days after the last one 0.91x (0.75-1.17), five to nine days 1.06x (0.85-1.36). Channels that post Shorts weekly or more (27) usually leave 1.5 days between them.

**5. Films with Shorts around them do the same:** one Short in the week after 1.03x, two or three 1.08x, four or more 0.65x (0.52-1.05, only 27 films).

**6. No dependable day for Shorts.** Friday was 0.84x here (0.77-0.96), but 1.07x in our earlier count of 750 Shorts from ten channels. The two cancel out. Films: Saturday 1.09x (0.98-1.27), Sunday 0.94x (0.80-1.25, only 30 films), Tuesday 0.88x (0.76-0.96); the larger earlier count had weekends at +6%.

**Limits.** Large established channels, not new ones. No subscriber history. Older films have had longer to collect views, the same for every group. A before-and-after test with a comparison group needed exact dates for about 8,500 older videos; YouTube refused automated lookups, so it was not done.

## Suggested pattern

| New York | India (winter) | What |
|---|---|---|
| Sunday 10 a.m. | Sunday 8:30 p.m. | The film |
| Tuesday 4 p.m. | Wednesday 2:30 a.m. | Short 1: its most surprising moment, linked to the film |
| Friday 4 p.m. | Saturday 2:30 a.m. | Short 2: a different complete story from it, linked |

**Chosen by the channel's owner on 25 December 2026.** The pipeline now makes and schedules both Shorts (`publish.schedule.shorts` in `pipeline/config.yaml`).

Review after eight films, in Studio: subscribers gained from Shorts, and film views that came from Shorts. Add a third if they bring either; go back to one if they bring neither.
