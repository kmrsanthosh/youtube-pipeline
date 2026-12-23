# What fern does, and what the pipeline took from it (22 December 2026)

Channel: https://www.youtube.com/@fern-tv, 5.8M subscribers shown on 22 December 2026.

**How this was measured.** The 30 newest long videos from the public channel page and the 15 newest from its feed (views, lengths, dates, titles, descriptions); 18 thumbnails; frames from two videos ("Why McDonald's Avoids 1.4 Billion People" and "The Jewel Thieves Who Outsmarted the World"); cuts counted in two 45-second stretches of the first. View counts are from one day, and older videos have had longer to collect them. Two videos are a small sample for anything about editing. The sound was measured later in one video only (see Sound).

## What the numbers say

| | |
|---|---|
| Views per video | 1.2M (18 hours old) to 12M; median 4.8M |
| Length | 13 to 117 minutes; median 30 |
| Pace of publishing | about one a week |
| Title length | median 36 characters |
| Sponsor | in the first lines of all 15 descriptions read |

- **Length doesn't predict views.** Median views: under 25 min 5.1M (8 videos), 25–35 min 4.6M (10), over 35 min 4.9M (12).
- **Superlatives don't either.** Titles with "worst", "scariest", "most…": median 4.9M (12 videos); the others 4.7M (18). The words aren't the trick.
- **Subject and story decide.** The most watched: a disgusting influencer campaign (12M), the death of educational content (11M), why a cartel boss was so hard to catch (10M), the FBI's most valuable agent (8.4M), how the internet exposed a $10M scam (7.3M). Nearly all have a person or a secret and a chase.
- **Business films do well when they hold a secret:** "The iPhone Battery Conspiracy" 4.9M, "Why McDonald's Avoids 1.4 Billion People" 4.8M, "Exposing a $1,900,000,000 Pharma Company" 4.5M.
- **Titles are probably tested.** The newest video had one title on the channel page ("Could Taiwan Actually Stop a Chinese Invasion?") and another in the feed ("China's Plan to Invade Taiwan").

## Picture and pace

- **The opening is cut very fast, then it slows.** 31 cuts in the first 45 seconds after the sponsor card (about 1.4 s a shot); 6 cuts in 45 seconds ten minutes in (about 6 s), where a 3D scene is explained.
- **Real things and 3D side by side:** real photographs and phone footage, archive film, 3D rooms and maps, photographs pinned to maps, a floor plan on a pin board, interviews.
- **A line on screen says "Our animations are made by humans."** Viewers of this genre care.
- **It opens inside an event.** The heist film starts in a mall in Dubai, with the robbery under way.
- **Thumbnails:** one recognisable thing on a dark ground, one bright colour (mostly red), often one hand-drawn red ring. About half of the 18 have no added words; the rest have one to three.

## Money

- A sponsor card of a few seconds opens the McDonald's film; the full read comes about a third of the way in (both films). Links are marked "(ad)", and YouTube's "Includes paid promotion" label is on.
- Sponsors seen: software, health booking, learning, privacy, web hosting, home goods. Broad consumer and small-business brands, not niche ones.
- Income is reported as ads plus sponsors, with a free newsletter to depend less on either ([Dexerto](https://www.dexerto.com/youtube/fern-responds-to-private-equity-backlash-after-gens-viral-youtube-expose-3353794/), [SponsorRadar](https://sponsorradar.com/channels/fern-tv)). Electrify Video Partners bought a stake, reported as between 50% and 80%. Team size is reported as anything from 60 to 100 people.
- What a thousand views pays varies by country and subject; published tables disagree with each other ([videodubbing](https://videodubbing.com/blog/post/youtube-rpm-earnings-per-1000-views-by-country-2026/), [ytmoneycalculator](https://ytmoneycalculator.com/blog/average-youtube-rpm/), [unisonica](https://unisonica.com/youtube-rpm-benchmarks/)). They agree on the direction: viewers in the US, Australia, Canada and the UK, and business, finance and technology subjects, pay more.
- Many of fern's biggest films are about killings, drugs and abuse. YouTube can limit ads on such subjects, and a new channel has no sponsors to make up for it.

## What changed in the pipeline

| Finding | Change |
|---|---|
| Views times value per view is what pays | Topic scores multiply audience, value of a view and doability; new scores for story pull, advertiser value and ad safety; unsafe topics can't be rescued |
| A person, a secret, a chase | The scout, outline and script prompts look for the story inside the subject and open inside a documented moment |
| Fast opening, slower middle | `visuals.opening`: at least nine shots in the first 30 seconds |
| One real thing on a dark ground | New "photo" thumbnail style from the film's own photographs, with or without words |
| Sponsors, disclosed | `sponsor.json` adds the "(ad)" line and sets the paid-promotion flag |

## Sound

Loudness measured in two stretches of one video, "McDonald's Darkest Secret"; nothing was recorded. Levels are of the whole mix, so the music can't be separated from the voice, and one video is not a pattern.

| Stretch | Loud (90th percentile) | Quiet (10th) | Quietest (2nd) |
|---|---|---|---|
| Opening, 60 to 100 s | -15.8 dB | -34.9 dB | not noted |
| Explanation, 700 to 730 s | -20.3 dB | -43.5 dB | -58.8 dB |
| Our Costco draft before the change | -13.9 dB | -36.4 dB | -40.8 dB |

There is a bed under the opening, and the gaps between sentences are close to silent during the explanation. Ours never went quiet. The score now has no tune or beat and plays only at the opening, the turns, the answer and the ending.

**Not copied:** alarm words in titles (no measurable gain here), violent subjects, and 30-minute films by default (length showed no effect on views).

**Out of reach for now:** interviews, reporting trips and hand-made 3D reconstructions of real places. That is where fern's team of dozens shows, and the pipeline doesn't pretend otherwise.
