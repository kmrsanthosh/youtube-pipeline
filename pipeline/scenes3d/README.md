# The scene engine

Builds, checks and renders 3D scenes in Blender (5.3 or newer) from a description. The film pipeline uses it for `staged` shots and for `render` thumbnails; it also runs on its own.

```
python scenes3d/run_scenes.py scenes3d/examples/test-scenes.json --only 03-aircraft --still 60 --profile preview
```

A scene is **a moment held still**. Nothing in it moves; the camera, the focus and sometimes the light do. The same moment can be filmed by several cameras (`examples/moments.json`: one table seen wide, close and from above).

Results go to a folder named after the scene: `still.png` or `f_0001.png…`, `report.json` (faults, measurements, what was used and its licences), `done.json`, `log.txt`, and with `--save-blend` the `.blend` file.

## How a scene comes about

1. **Models are looked for online**, live (`studio/shelf.py`): the search is Sketchfab's public one, the files come from the Objaverse collection, and neither needs an account. Only CC BY and CC0 are taken. Names and tags that point to a game, a film or another brand's characters are left out, and so are uploads that say they were ripped from a game.
2. **They are chosen by looking** (`look_models.py`): each candidate is pictured from four sides. In the pipeline, the language model picks one, says which side is its front and how large the real thing is. The search wants every word, so when too little is found it asks again with fewer. Nothing good: the model gives other wordings, once.
3. **The scene is built** (`make_scene.py`, `studio/stage.py`): place, light, things, people, and a camera that is placed so that the subject fills the frame. The clothes are fitted to each person's pose (see Clothes). The camera looks for a side from which the subject is in the clear and nobody's head is cut off; its way is shortened when something would come between; it stays above the waves, and small things of the room are taken away when they block the view.
4. **It is checked** (`studio/check.py`): missing textures, broken nodes, a camera inside something or under water, a subject that is hidden, out of focus or leaves the picture, heads cut off, feet off the floor, exposure. It looks at seven moments of the shot.
5. **Test pictures are judged** and the description improved (pipeline only, `src/stages/staged.ts`), then all frames are made. An interrupted render carries on with the frames that are missing.
6. **The models are deleted** when the film's scenes are done. They are fetched again if a scene is ever made again.

## Two looks

`"look": "paper"` in a description makes the scene a diorama of cut paper, like the rest of the film. Without it the scene is lifelike. The pipeline sends it unless `blender.look` in `config.yaml` is `real`.

Everything is built as for the lifelike look first: place, models, people, pose, camera. Then one step (`studio/paper.py`, `turn`) makes it all again in card, so a new place, model or garment gets the paper look without any work of its own:

- **Colours** come from one box of about 30 cards (`studio/cards.py`), the same as in `render/palette.ts`. Each surface gets the nearest card; what has no colour stays without one. The picture on a model is reduced to a few cards. Walls take the tone of the mood (`MOOD_TONE`), so a room keeps its colour through the film, and change to another tone when the subject would run into them. `"paper": "steel"` names a tone.
- **People** are folded: the face keeps most folds, irises are cut discs. A figure far away gets fewer folds.
- **Clothes** are cut to a pattern (`studio/pattern.py`): a garment is measured from inside along the bones, then made anew from folded tubes for sleeves and legs and a few panels for the body, with straight necklines and straps. Lapels, collar, cuffs, pockets and buttons are sheets glued on. A skirt is told from trousers by having no cloth between the legs. A shirt and tie that are only painted on a suit are cut out of it first (`Shape.painted`). A garment no pattern comes near (more than 5 cm off, a skirt on somebody who sits) is folded as it falls; the log says which and why.
- **Hair** is one folded piece.
- **Rooms** are dressed (`studio/dress.py`): overlapping wall sheets, a darker one along the floor, woodwork in the colour of its wall and, on a bare wall in view, a window with a paper town. Halls and rooms planned without windows get none.
- **Contrast** is chosen, not found: a table is cut from a wood that stands out from what is on it and who sits at it, upholstery from a cloth, and each part of a piece of furniture from one card, without its worn paint.
- **Models** are folded part by part, as finely as they are large in the picture. Parts too small to see are left out. Houses keep their windows, lit at night.
- **Outdoors** the ground is folded sheets, small near the camera and large on the horizon; trees, clouds and waves are cut. The studio has torn sheets behind the subject, windows a paper town.
- **Light** is one lamp from the upper left, a weak wide one, and one on the wall behind; outdoors a sun that reaches the subject. Lamps in the picture give a small warm pool. There is no mist.
- **Lost in card:** labels, screens, glass, smoke, fine parts. The planner is told so (`src/checks/look.ts`), and the judge is told what is meant to look so.

## Clothes

Clothes are stiff and pressed: they bend with the pose and have no folds, creases or wrinkles. This is a choice of style, for everybody in the cast. `studio/cloth.py` prepares them in a few seconds a person:

- **Layers.** Every garment is moved to just outside the skin and the garment beneath it, in the order of dressing: trousers, shirt, jacket; dungarees over all. Trouser cloth that a jacket hides is taken away, so that it can't show through.
- **Buttons, ties and cuffs** go where the cloth beside them goes. Small open holes, such as a buttonhole, are closed.
- **Fabric.** `flesh.wool` has four fabrics (`suit`, `shirt`, `work`, `knit`), each with its own roughness, sheen and weave. The wrinkles painted into their pictures are taken out as the scene is built (`RELIEF`).
- **The jumper** is modelled skin-tight, so it is let out by a few millimetres (`ROOM`).

Until 2026-12-26 clothes were hung by gravity with a cloth solver and had folds. That version is in the repository's history (commit 995a078).

## Poses

A pose (`POSES` in `studio/people.py`) is written in metres and says what each hand is on: a table, the body, the other arm, the other hand, the chin, a pocket. When it is held (`Person.freeze`), it is fitted to the person and the place:

- **The table is measured**, not assumed: where its edge is and how high it is. The person leans until hands and elbows reach it. Somebody who sits with no table in front puts the elbows on the knees or the hands in the lap (`LAP`).
- **Contact.** The last step measures the distance from the skin of each hand to what it is on, clothes included, moves the hand there, and bends each finger until it touches.
- **Weight.** Whoever stands has the hip over one leg, the other knee gives a little, and the shoulders are not level.
- **Hands** have a few shapes (`HANDS`): relaxed, resting, flat, cupped, fingertips, fist, pinch, pointing, open. Left and right differ slightly.
- **Skirts.** Whoever sits in a skirt keeps their knees together.
- **What a pose implies** is put into the hands (`HOLDS`): a sheet of paper, a phone, a pen, a carton.
- **Two people in one pose** don't look alike: the second takes the variation in `AGAIN`, or the mirrored pose. Two people who face each other look each other in the eyes (`meet`).

## Describing a scene

```json
{"name": "till", "kind": "scene", "place": "shop", "mood": "day",
 "things": [{"id": "till", "model": {"uid": "…", "path": "glbs/…", "name": "…", "author": "…", "license": "by"}, "tall": 0.5, "front": 90, "on": "counter"}],
 "people": [{"look": {"sex": "man", "age": 30, "from": "african", "build": "average", "hair": "short", "hairColour": "black", "wears": "shirt and trousers", "colour": "blue", "extras": []}, "pose": "stand", "face": "tired", "beside": "till", "side": "behind", "faces": "till"}],
 "camera": {"on": "till", "shot": "medium", "move": "push", "angle": 20, "eye": "eye"},
 "frames": 120, "fps": 30, "width": 1920, "height": 1080, "profile": "standard"}
```

| Field | Values |
|---|---|
| `place` | `studio` (black stage with mist and coloured light; a round `table` appears when something is put on it or somebody at it, and a chair under whoever sits), `model` (a scale model in white clay on a dark table; the thing named in `glow` is lit in orange), `open`, `air`, `city`, `land desert`, `land hills`, `land lake`, `land mountains`, `land sea`, or a furnished set: `street`, `office`, `interview`, `boardroom`, `warehouse`, `factory`, `shop`, `lab`, `archive`, `home`, `evidence`, `bank`, `hangar`, `apron`, `farm` |
| `room` | with `place` `room`: a room made for the film, in the words of `studio/plans.py` (size in metres, year, floor, walls, windows, lamps, the furniture in the middle, shelves) and `along`, models against its walls |
| `people[].look`, `file` | how somebody looks, in the words of `studio/looks.py`; `file` is where they were built by `make_people.py`. Without a file the nearest of the standing cast plays them (`cast` names one) |
| `mood` | `day`, `late sun`, `cold`, `lamp light`, `teal and amber`, `red`, `red and blue`: on the black stage, the two colours behind the people |
| `people[].beside`, `faces` | a thing's id, or `person 1`, `person 2`: people stand by and turn to each other. Over the shoulder, the first two face each other by themselves |
| `people[].pose`, `face` | `POSES` and `FACES` in `studio/people.py`; `stride` and `run` are a step caught halfway |
| `things[].model` | a row found by `python scenes3d/studio/shelf.py search "cash register" -n 8`; `poly` takes a Poly Haven id instead |
| `long` / `tall`, `front` | real size in metres; degrees that turn its front to the viewer (0, 90, 180, 270: read off the four-sided picture) |
| `at`, `on`, `beside`+`side`, `turn` | where it stands: metres from the middle, on another thing or on the set's furniture (`desk`, `table`, `counter`), next to a thing |
| `count`, `arrange`, `gap` | several of it: `row`, `grid`, `ring`, `scatter` |
| `does`, `amount` | `apart` (exploded view), `fly` (in the air, only in `air`) |
| `camera.shot` | how much of the frame the subject takes: `establishing`, `wide`, `full`, `hero`, `medium`, `close`, `macro`; or `over the shoulder`: past the second person into the face of the first |
| `camera.move` | the camera comes to rest on the picture that `shot`, `angle` and `eye` describe. `static`, `descend` (one long way in from high and far off, for an opening), `push`, `pull`, `arc`, `slide`, `sink` (from above to eye level), `rise`, `overhead` (turning, looking down, as high as it takes to have the heads in the picture), `reveal` (from a detail to the whole) |
| `camera.on` | a thing's id, `person 1`, `people`, `all` |
| `camera.light` | `steady`; `comes up`: a dark shape first, then the face; `silhouette`: dark shapes before a glow (not in `air` or `model`) |
| `camera.space` | `left` or `right`: room for words, on a thumbnail |
| `profile` | `preview`, `development`, `standard`, `high`, `final` (samples, noise and texture size) |

A train goes on rails: add `{"id": "rails", "own": "railway", "exact": true}` and put the train `on` it.

**Light.** The broad key in `light.face_key` hangs at least 62 degrees off the lens on the side the face turns toward. Its cone closes towards the knees. A small source below the lens reflects in the eyes. In a room at `late sun` the key is a shaft of sun through the mist (`light.sunbeam`). Walls and shelves don't stop it.

**The dark stage.** The keys reach the worn concrete so subjects cast shadows. Two coloured banks of mist behind the subject give parallax. A sloping layer blends the banks into the floor and a low wisp passes in front of the feet. The far bank has a stronger reflection on glossy surfaces. All four layers stay still. Views from above use two horizontal layers and a narrower spotlight. Rooms with windows or shafts keep volume scattering. At `standard`, furnished interiors use up to 36 samples with mist and 56 without it. Explicit sample counts still take priority.

**Exploded assemblies.** In a landscape studio shot, `stage._lay_out` tilts a lone tall exploded assembly across the frame before the camera is fitted. It keeps the parts aligned and their spacing intact. People, supports, multiple objects, space for text, top views and reveals retain the original orientation. In predominantly metallic exploded models, `models._plain_steel` treats anonymous pure-white untextured material slots as steel. Inspect white plastic or ceramic components when using these models.

**Paper.** A page is one of four pictures in `library/pages` (`npx tsx scripts/make-pages.ts` draws them). They look typed and signed, and their words mean nothing, so nobody can read a claim into them.

The skin, eye, cloth and hair shaders and the hairline are built into the cast. Rebuild with `make_people.py` after changing `studio/flesh.py` or `studio/hair.py`. The pose, drape, lights and camera work with the existing cast.

The older kinds stay: `reconstruction`, `aircraft`, `machine`, `city`, `map`, `landscape`, `materials` (`studio/build.py`). Maps of countries and US states are drawn from Natural Earth data.

## Speed

A render uses the whole computer: every processor thread, normal priority, and no pauses. The graphics card looks after its own temperature by slowing down. Only one Blender works at a time (`studio/load.py`), because two would share one card and both take longer.

## People and rooms made for one film

The planner describes who and where a story needs; the engine builds them once, and they stay the same to the end of that film (`scenes3d/people.json` and `rooms.json` in the film's folder).

- **People** (`make_people.py <job.json>`, `studio/looks.py`): body, face, age, skin, hair and clothes from free parts, dyed in the colour asked for. Faces come from random numbers, so they are nobody. About 10 seconds each. Two test pictures of each are judged (`prompts/people-judge.md`); whoever fails is made once more, and then the nearest of the 16 standing people plays them. The same happens when the generator isn't installed: it is a Blender profile with the free MPFB add-on and its CC0 parts in `data/human-generator/profile`, not in the repository. `blender.newPeople: false` turns this off.
- **Rooms** (`studio/rooms.py`, `studio/plans.py`): sizes that can't be are corrected, windows and pieces along the walls are spread so that they never overlap the door or each other. A room is judged in the test pictures of its first scene and may be improved there. If the scene stays poor, it is set in the nearest furnished place (`like`).
- New clothes, hair, floors or furniture: add the word in `looks.py` or `plans.py` and in `src/schemas.ts`; a test compares them.

## Tools

- `compare.py <before> <after> <out>` puts two sets of stills side by side.
- `make_people.py` builds the cast (`library/people`, 16 files, 125 MB) with the free MPFB add-on. It refuses every asset whose own file doesn't say CC0.
- `edit_sequence.py <folder> <out.mp4>` joins rendered scenes into one film, with sounds it computes itself.

## Tests

- `python -m unittest discover -s scenes3d/tests`: search rules, licences, addresses, clean-up, looks and room plans, one Blender at a time. No Blender needed.
- The same command runs `test_paper.py`: which card stands for which colour, and `test_pattern.py`: how clothes are cut.
- `npx vitest run test/staged.test.ts`: planning, choosing, judging, falling back, credits, thumbnails, with the engine played by a fake.
- `python scenes3d/run_scenes.py scenes3d/examples/test-scenes.json --still 60 --profile preview`: the ten kinds of scene, for real. A few seconds each.

## Known limits

- People are lifelike and nobody: made for each film, or one of 16 standing ones, each with 7 expressions and set poses. Their clothes come from 11 kinds of outfit, all of the 20th century or later; no uniforms and no children. They don't grip arbitrary objects, and very close (`macro`) skin and cloth look like a good game, not like film.
- Stiff clothes can look like plastic or a mannequin's when the camera is very close.
- Downloaded models are as good as whoever made them. An aircraft may have its wheels down in flight.
- `apart` needs a model made of separate pieces; a model that is one mesh stays whole.
- Named buildings and exact company vehicles are rarely available. The planner is told to ask for kinds of things and to use photographs for the rest.

The older, moving version of a scene (walking, driving, idle motion) is still in the engine behind `"alive": true`. The planner can't ask for it.
