# What the best Shorts look like (December 2026)

Why: our first Shorts put the long film's wide shots in a band across an upright phone. This is what the channels people watch do instead, and what the pipeline took from it.

## Who was studied

Views of each channel's latest 48 Shorts, read from their Shorts pages on 28 December 2026:

| Channel | Median | Best | Kind |
|---|---|---|---|
| Neo | 3.7M | 28M | 3D documentary |
| Zack D. Films | 3.4M | | 3D explainers |
| Kurzgesagt | 1.3M | | illustrated |
| Cleo Abram | 1.1M | | presenter |
| Johnny Harris | 249k | 8.5M | maps, presenter |
| Wall Street Journal | 28k | | news |
| Vox | 16k | | explainers |

fern has no Shorts. Vox is a school of design, not of Shorts: the format comes from Neo and Zack D. Films, the craft of maps, type and paper from Vox and Johnny Harris.

Watched frame by frame: Neo (plastic in the ocean, 55 s; expanding Manhattan, 35 s; private beaches, 60 s), Zack D. Films (ashtrays in aeroplanes, 30 s; the White Death, 33 s), Johnny Harris (nuclear bomb, 114 s), Vox (food, 146 s; trains, 104 s), Kurzgesagt (being poor is expensive, 72 s).

## What they share

1. The picture is the phone: every frame fills it, never a box.
2. A new picture every one to three seconds, or one world that the camera never stops moving through.
3. One thing takes 60 to 100% of the width and shows literally what the word says.
4. Captions are one line of two to four words, always in the same place, about three quarters of the way down.
5. Dark or clean ground, one glowing accent. Labels stand in the picture, large.
6. No title card. The first spoken line and the first picture are the hook.
7. The end returns to the first frame, so it plays again. No end card.
8. 30 to 60 seconds.

Ours before: five shots in about 50 seconds, each held 6 to 20 seconds, in a band on brown, with two-line captions, a taped title card and a "full story" card.

## What the pipeline does with it

- `prompts/shorts.md`: a first line that is already the story, and a last line that runs back into it.
- `prompts/shorts-pictures.md`, `src/checks/short-look.ts`: a shot list of its own. Pictures change on the word, 3.3 seconds on average at most, 5 at the longest.
- `src/stages/short-look.ts`: 3D scenes filmed upright (`blender.shortScenes`), with the film's own people and rooms; upright stock; falls from space onto a glowing outline; the source page under a lamp; figures as large as the phone allows; columns of light. One look at the whole before the scenes are filmed.
- `render/Short.tsx`, `render/shots/TallShots.tsx`: all of it edge to edge, in the film's own typefaces and light. The opening comes back at the end, played to its first frame.
- An original score and sounds on the pictures. It is composed by the pipeline, so nobody can claim it.

Not known: whether this brings Halfpenny more views. Four small numbers from our own channel will say more than this table: viewed against swiped away, average percentage viewed, subscribers and film views from each Short (review after eight films).
