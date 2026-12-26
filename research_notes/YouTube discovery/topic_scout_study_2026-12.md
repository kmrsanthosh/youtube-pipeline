# Which topics get the most views: the study behind the scout (December 26, 2026)

**Question:** what can a scout look at, before a film is made, that says whether many people will watch it?

**Short answer:** whether the title makes a stranger want to click. A model that ranks titles blind gets that right clearly more often than chance, and nothing else we tried did better. It is good at leaving out weak ideas and poor at telling a hit in advance. The broad subject ("food", "cars", "everyday things") says almost nothing.

## What we measured

All counts are public view counts, read through the official YouTube Data API on December 26, 2026. Each film is compared with the usual views of its own channel, because a large channel's weak film still beats a small channel's hit. Films under 4 minutes or under 7 days old are left out.

| Sample | Size |
|---|---|
| Large explainer and business channels | 89 channels, 10,835 long films |
| Small channels having a hit, found with 20 searches | 46 channels, 2,754 films |
| Titles rated blind by the model, then compared with their views | 614 titles, 60 channels |

The searches also found 117 channels of fiction, music and other subjects, whose titles use the same words. They are left out everywhere, and so are the 54 rated titles that came from such channels.

"Link" below is a rank correlation inside each channel: 0 is no relation, 1 is perfect. On the rated samples, chance alone gives up to about ±0.12, or ±0.08 on all of them together.

## What we found

**1. Broad subjects hardly matter.** Films on shops and brands got 1.09 times their channel's usual, houses and rent 1.14, food 1.03, planes and travel 1.00, big tech 0.95, finance and the economy 0.93. "What happened to…" was the exception at 1.44 (142 films). Our earlier rule that everyday subjects draw 1.5 times the views came from 408 films; on this larger sample it is about 1.05.

**2. A hit doesn't carry over to the next film on the same subject.** Among small channels, films sharing two or more rare title words with a hit of the last 45 days got 0.94 times their usual (122 films). Among large ones it was 1.17, from only 68 films. So a hit proves that people watch such a thing. It is no reason to copy it.

**3. The blind title judgement carries the most.**

| Test | Result |
|---|---|
| Picks the more viewed of two titles from one channel | 74 of 101 (chance: half) |
| The same, when it was sure (15 of 20 votes or more) | 20 of 21 |
| Ranking titles in mixed lists, three rounds: large channels | link +0.31 |
| Ranking titles in mixed lists, three rounds: small channels | link +0.18 |
| Films in the worst-ranked fifth, all channels | 0.68 times their usual, 11% reach double |
| Films in the best-ranked fifth, all channels | 1.18 times their usual, 32% reach double |
| The same with the "fall" score added at 0.4 of the weight | link +0.25 instead of +0.23; best fifth 1.21, 35% reach double |

**4. Among single qualities, a fall comes first:** something big, rich or smug fails, is found out or gets what it deserved (link +0.20 small, +0.24 large). A person plus a fall: 1.74 times the usual, 48% reach double, but only 25 films. A known name plus a fall: 1.44, 39% (71 films).

**5. A famous name isn't enough.** Known names without a fall got 0.73 times the usual, and 14% reach double (161 films). One small channel used the same title pattern for several restaurant and snack brands: Five Guys got 879,000 views, Wingstop 738,000, Doritos 12,000. The well-watched ones are things people already complain about. That last part is our reading of a few dozen examples: rated "grudge" had only a weak link (+0.08).

**6. Small channels do get hits with this kind of film.** The 20 searches found 107 such films with over 50,000 views in six months, from 86 channels under 100,000 subscribers.

## What the scout does with it

1. Reads what is having a hit now, from about 40 followed channels and small ones it finds by searching.
2. Works out about 30 stories, three titles each. It takes the wish behind a hit, not its subject.
3. Ranks all titles blind among real ones with known views, three rounds in different company.
4. Looks up the best 16 on YouTube, so the audience is counted and not guessed.
5. Scores: clicks count for half of the audience part, then the fall, the story and the counted audience. The audience part decides 80% of the score; appeal in the US, UK, Canada and Australia 8%; whether it can be made well 12%. Ad limits and legal risk can still sink a topic.

## First result

The first real slate, against the three before it, ranked blind among 36 real titles. Only the topics' questions were compared, because the older slates had no finished titles:

| Slate | Beats this share of real titles, on average |
|---|---|
| December 22 | 25% |
| December 23 | 43% |
| December 24 | 31% |
| December 26, new scout | 72% |

The judge is the same model that wrote the topics, asked in neutral words. So this shows that the scout now does what it was built to do. It doesn't show that the films will get more views.

## Limits

- **"Beats 97% of real titles" is flattering.** The scout writes three titles to win this very contest, while the real ones were written for viewers. Use it to compare topics with each other.

- **Views, not clicks.** YouTube doesn't publish other channels' click rates.
- **Correlation, not cause.** One day's counts, and no experiment.
- **Part of the test is not independent.** The wording given to the ranking panel was written after seeing finding 4 on the same titles, and the weight of the fall was checked on them too, so its results may be somewhat flattering. The two-title test came before that wording.
- **The model may know some films.** Titles published before its training ended could be familiar to it. The two-title test used only films of the last 50 days for this reason.
- **The small channels were picked for having had a hit**, with searches containing words like "collapse", so they can't show how often a new channel succeeds.
- **The weights are our judgement**, guided by these numbers. Once this channel has ten or more films, its own analytics should replace them.
