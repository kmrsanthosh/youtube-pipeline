# Visual direction: six channels, and what Halfpenny takes from them

Studied 27 December 2026. What came of it lives in `pipeline/render/room.tsx`, `render/stage.tsx`, `render/shots/`, `src/direct.ts` (chapter colours), `src/cuts.ts`, `scenes3d/studio/` and the prompts `visualplan`, `staged-scenes`, `scene-judge`, `scene-again`, `shot-repair` and `qa-vision`.

## How this was done, and what it can't tell you

- One to three films per channel: frames sampled over the whole film, and runs of consecutive seconds to see moves and joins. No sound.
- Brightness and colour were measured on the sampled frames. Vox was looked at, not measured.
- A few films are not a channel, and good pictures are not proof of views. This is about craft. An earlier study of 126 films found that faster cutting doesn't make a film watched.

| | mean light | median | dark area | bright area | colour | dark frames | pale frames |
|---|---|---|---|---|---|---|---|
| fern (Taiwan) | .25 | .18 | .40 | .05 | .11 | 53% | 3% |
| neo (Art Scam) | .29 | .23 | .54 | .16 | .08 | 54% | 4% |
| LEMMiNO (Kennedy) | .28 | .25 | .45 | .09 | .02 | 53% | 0% |
| Kurzgesagt (virus) | .28 | .21 | .36 | .10 | .32 | 67% | 8% |
| Johnny Harris (China) | .55 | .67 | .18 | .45 | .10 | 23% | 54% |
| **Halfpenny before (Roomba film)** | .42 | .41 | .25 | .24 | .09 | 21% | 10% |
| **Halfpenny now (the same film's 139 shots, redrawn)** | .27 | .17 | .43 | .07 | .08 | 62% | 0% |

Light runs from 0 to 1. Dark area is under .12, bright area over .75.

The old look was in the middle of everything: neither the pale print of Johnny Harris nor the dark room of the others. Photographs, paper, black 3D stages and maps each had a light of their own, so every cut changed the world.

## What each does best, and where it went

| Channel | What makes it look the way it does | In the pipeline |
|---|---|---|
| fern | Dark shapes before a glow, lit edges, one warm lamp against cold blue, one place seen by many cameras, very close details | `camera.light: silhouette`; `over the shoulder` framed anew; the planner comes back to a place with another camera |
| neo | The film opens on one unbroken way in; the subject alone in black; pictures as planes in space; dark maps with one lit route | `camera.move: descend`; `Room` and `Cam`; dark relief map |
| LEMMiNO | An architect's model in white on dark wood, and only the part he talks about glows; small titles on black; fades through black | `place: model` with `glow`; chapter card; chapters dip through black |
| Kurzgesagt | A colour script: every chapter has its own palette, so you feel where you are | `chapterTones`: amber, steel, brass, verdigris, dark red, and amber again at the end |
| Johnny Harris | Real paper under a real lamp; a line drawn as he says it | Documents lie tilted on a dark table in a pool of light |
| Vox | Moves in on the one line of a newspaper; a frame that belongs to this film only | Document camera; each chapter has one place or thing of its own |

Not taken: Kurzgesagt's animated figures and Johnny Harris's hand camera and presenter (another kind of film), quick cutting, whips and glitches.

## Why three finished scenes were thrown out of the Roomba film

Nine 3D scenes were planned, five were built, two were shown.

1. **The checker had an old rule.** `qa-vision` still said that staged people have blank faces on purpose, from before people were lifelike. It reported good faces as a fault. It also described a paper desk in window light.
2. **A remark was enough to destroy a scene.** `repair.ts` replaced a shot on any warning, and it can't build 3D, so a scene that took a quarter of an hour gave way to a card with words. Now only a blocking fault can do that, and the replacement is a picture.
3. **The scenes had real faults.** Pages lay upside down and were covered in grey bars; people stood in a row and looked at nobody; the camera ran past its best picture to a worse one; a model that couldn't be opened left an empty stage; two papers on one table merged; suit sleeves were cut about an eighth too wide.
4. **A weak idea got no second chance.** Light and lens were changed three times, then the scene was given up. Now another picture altogether is asked for, once.

## Still weaker than the references

- Fern's sets are modelled for the film and full of small things. Ours use library models and rooms made from a description.
- Clothes are stiff, by choice. Close up it still shows.
- The new planner was tried once, on the Roomba script (planned only, not built): 13 scenes instead of 9, four of them silhouettes, one continuous way in at the start, one factory hall that comes back five times, and 13% of shots mainly type or cards instead of 25%, never two in a row. It didn't use the scale model. No whole film has been made this way yet.
