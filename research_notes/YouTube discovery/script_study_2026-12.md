# What keeps people watching: opening, story, pace, editing and narration

December 2026. The question: what do the most watched documentary films do in hooks, storytelling, pacing, editing and narration that the less watched ones don't, and what should our pipeline change?

## What was compared

- **126 films from 21 documentary and explainer channels**: for each channel three of its hits and three of its flops, so that a channel's size and audience cancel out. The hits had on average 4.3 times their channel's usual views, the flops a third.
- For all of them: the timed transcript, counted in code; a blind reading by the model that writes our films (it saw no title, channel or view count) on about 25 qualities from 0 to 10; and the small preview pictures for the cutting.
- For 217 films from 29 channels: YouTube's public "most replayed" curve.
- For a handful of films (fern, neo, Wendover, Half as Interesting) and ours: the sound itself.

p is the chance of a difference this large if hits and flops were really alike, from shuffling them within each channel. About 60 things were tested, so a single p of .03 means little; what counts is that the same qualities turn up in the reading and in the replay curves.

## What sets hits apart from flops

| Quality (blind reading, 0 to 10) | Hits above flops | p |
|---|---|---|
| Wanting to keep listening, whole film | +0.76 | <.001 |
| Something definite in somebody's way | +0.64 | .003 |
| One question through the whole film | +0.63 | <.001 |
| Opening grips | +0.51 | .001 |
| Opening clear to a stranger | +0.51 | .04 |
| Stakes or surprise grow | +0.44 | .02 |
| Tension | +0.43 | .006 |
| Opening sets two things against each other | +0.41 | .02 |
| Concrete things and moments | +0.39 | .03 |
| Sections make the next one needed | +0.37 | .008 |
| Linked by "but" and "therefore" | +0.34 | .046 |

(Differences are in standard deviations.)

The replay curves agree. Films scored higher on the one question, cause and effect, tension, handovers and obstacle keep a higher replay level in their second half (r about +.2; chance stays within .18).

**No clear difference:** the load of figures, caveats, humour, personality, clever comparisons, number of questions, sentence length, where the answer lands (two thirds in, on average), and speaking speed.

**Openings:** starting from the news did worse (−0.47, p .05). Starting from background or from a bare question leaned the same way but could be chance.

**Editing:** how often the picture changes, brightness, colour and stillness did not differ between hits and flops (all p > .05). Films of the same rank open with a shot of 19 seconds (Wendover) or of under three (fern). Within a film, replays are slightly more common where the picture changes, at figures, at people and at chapter starts. All these effects are very small.

**Why the reader said it would leave:** background before any conflict, runs of dated figures, the same example again, the story over but the film going on, jargon, sponsor reads.

## Our first film on the same scale

| | Ours | 126 films, median |
|---|---|---|
| Figures in 100 words | 4.3 | 1.6 (none had more than ours) |
| Years in 100 words | 1.0 | 0.3 |
| Caveats slowing it down (0 to 10) | 7.8 | 3.5 (highest of all) |
| Something in somebody's way | 4.0 | 5.0 |
| What it has to do with the viewer | 2.0 | 4.0 |
| Words a minute, pauses included | 142 | 171 |
| Opening contradiction | 8.0 | 5.5 |
| One question through the film | 7.0 | 6.0 |

Its idea and its question are strong. It is told like a report: too much to carry by ear, nobody up against anything, and caveats after the answer has landed. Figures and caveats don't separate hits from flops elsewhere, but no film in the set carries as much of either as ours did.

## What changed in the pipeline

1. **Outline:** a spine first (the question, who wants what, what is in the way, who pays, where the answer lands); no background before something goes wrong; objections before the answer; three or four figures for the whole film. Three plans compete blind.
2. **Script:** two drafts compete blind. Openings from news, history or a bare question are out. Say once whose account it is, then tell it.
3. **Editor:** the script is scored on the qualities in the table, the sagging stretches are named, cut and rewritten, and the new version stays only if it wins five of six blind comparisons, each version shown first equally often. Five other openings compete with the one there is.
4. **Counted in code** (`src/checks/pace.ts`): figures, years, caveats and turns, with limits near the top tenth of the 126 films.
5. **Narration:** 8% quicker at the same pitch and shorter pauses. That is a mild change on purpose: speed did not separate hits from flops.
6. **Cutting:** no speeding up. The picture planner is told to change the picture when the thought changes and at people, figures and turns.

The fact check runs after all of this, unchanged.

A test of the voice's own expression setting (stability 0.3 against the default, four paragraphs) changed the pitch movement hardly at all (4.30 against 4.18 semitones), so it was left alone.

## The trial: the same facts, written again

The new steps ran on a copy of the Macy's film, from its research on (17 minutes, about as much model use as before). The published film was not touched.

| | Old script | New script | 126 films, median |
|---|---|---|---|
| Figures in 100 words | 4.3 | 1.8 | 1.6 |
| Years in 100 words | 1.0 | 0.4 | 0.3 |
| Questions in 100 sentences | 0.6 | 4.8 | 3.4 |
| Wanting to keep listening | 5.2 | 6.4 | 5.8 |
| One question through the film | 7.0 | 8.0 | 6.0 |
| Something in the way | 4.0 | 5.0 | 5.0 |
| Stakes or surprise grow | 5.0 | 6.0 | 4.5 |
| Sections make the next one needed | 6.0 | 8.0 | 4.5 |
| Cause and effect | 6.0 | 7.5 | 5.5 |
| Opening clear to a stranger | 7.3 | 8.2 | 8.0 |
| Caveats slowing it down | 8.2 | 6.3 | 3.5 |
| What it has to do with the viewer | 1.8 | 2.5 | 4.0 |

In blind comparisons, put with the same question as the real films, the new script won 10 of 10 on the opening and 10 of 10 as a whole. It passed the fact check with nothing blocking (seven warnings). Both rewrites and the new opening won their contests. The panel hardly told the three plans apart (0.42, 0.58, 0.50), so that step adds the least. This is one film.

Still weak: caveats (partly the price of a fraud story about people who weren't accused; the fact check puts some back) and what the story has to do with the viewer, which is mostly decided by the topic.

The narration was joined again from the readings already paid for: 142 words a minute became 154 with the old script.

## How far to trust this

- Views and replay curves are public; real retention is private. This shows what goes with views, not what causes them. The subject matters most: told only the titles, the model already picked the more watched of two films 86 times in 100, and 92 with the whole script.
- The readings and the panel come from the same kind of model that writes our scripts. It can tell a channel's hits from its flops; whether it can tell two versions of one film apart is untested. It could **not** say at which moment viewers leave: its guesses did not match the dips in the replay curves.
- Sound was measured on about five films, and music under their voices blurs it.
- The real test is our own audience: the share still watching at 30 seconds, and the shape of the curve, film by film.

YouTube's own guidance fits: [the opening should match the title and thumbnail, and spikes are moments watched again or not understood](https://support.google.com/youtube/answer/9314415?hl=en).
