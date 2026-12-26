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
3. **The scene is built** (`make_scene.py`, `studio/stage.py`): place, light, things, people, and a camera that is placed so that the subject fills the frame. The clothes are hung on each person by gravity, once per scene (see Clothes). The camera looks for a side from which the subject is in the clear and nobody's head is cut off; its way is shortened when something would come between; it stays above the waves, and small things of the room are taken away when they block the view.
4. **It is checked** (`studio/check.py`): missing textures, broken nodes, a camera inside something or under water, a subject that is hidden, out of focus or leaves the picture, heads cut off, feet off the floor, exposure. It looks at seven moments of the shot.
5. **Test pictures are judged** and the description improved (pipeline only, `src/stages/staged.ts`), then all frames are made. An interrupted render carries on with the frames that are missing.
6. **The models are deleted** when the film's scenes are done. They are fetched again if a scene is ever made again.

## Clothes

`studio/cloth.py` hangs the clothes when a person has taken their pose, and then holds them still. It takes 7 to 40 seconds a person, on the processor.

- **Gravity and collision.** Every garment is solved as threads that keep their length, resist slanting and resist folding (projective dynamics, all threads of a garment together). The body, the layers beneath and the furniture within reach push back and rub. The order is that of dressing: trousers, shirt, jacket; dungarees over all.
- **Folds and tension.** The garment remembers the shape it was cut in. Bending an arm squeezes the inside of the sleeve into folds and pulls it tight over the elbow. Edges that touch, such as pockets and collars, are sewn on. Sleeves and trouser legs are cut a little longer than the limb (`SPARE`), and the spare length lies in slanted folds, more in some places than in others.
- **Fine geometry.** The solved garment is made finer (up to about 220,000 points), and small creases are cut into the mesh where the cloth is squeezed, across the direction of the squeeze.
- **Fabric.** `flesh.wool` has four fabrics (`suit`, `shirt`, `work`, `knit`), each with its own roughness, sheen, weave depth and anisotropy: the highlight is drawn out along the thread. Squeezed cloth is creased and dull, taut cloth smooth.
- **Stiff parts.** The collar, the lapels and the buttoned edge of a jacket keep their shape, as if lined with canvas (`_canvas`); the rest of it folds.
- **Seams, buttons and layers.** Separate pieces of a garment are held together by stitches. Buttons and brooches ride on the cloth beneath them without bending. Trouser cloth that a jacket hides is taken away, so that it can't show through.

No point settles further than 4.5 cm from where it starts, which is where the pose put it, freed from what it lay in and gathered into its first folds (collars, cuffs and waistbands hardly at all), so a garment can't slide off in any pose. The numbers are at the top of the file. Blender's own cloth solver was tried first: jackets slid by 10 to 15 cm and loose pieces came off. Too smooth or too creased: change `fold` in `KINDS` (lower folds more), `SPARE` or `CREASE`.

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
 "people": [{"cast": "clerk", "pose": "stand", "face": "tired", "beside": "till", "side": "behind", "faces": "till"}],
 "camera": {"on": "till", "shot": "medium", "move": "push", "angle": 20, "eye": "eye"},
 "frames": 120, "fps": 30, "width": 1920, "height": 1080, "profile": "standard"}
```

| Field | Values |
|---|---|
| `place` | `studio` (black stage with mist and coloured light; a round `table` appears when something is put on it or somebody at it, and a chair under whoever sits), `open`, `air`, `city`, `land desert`, `land hills`, `land lake`, `land mountains`, `land sea`, or a furnished set: `street`, `office`, `interview`, `boardroom`, `warehouse`, `factory`, `shop`, `lab`, `archive`, `home`, `evidence`, `bank`, `hangar`, `apron`, `farm` |
| `mood` | `day`, `late sun`, `cold`, `lamp light`, `teal and amber`, `red`, `red and blue`: on the black stage, the two colours behind the people |
| `people[].pose`, `face` | `POSES` and `FACES` in `studio/people.py`; `stride` and `run` are a step caught halfway |
| `things[].model` | a row found by `python scenes3d/studio/shelf.py search "cash register" -n 8`; `poly` takes a Poly Haven id instead |
| `long` / `tall`, `front` | real size in metres; degrees that turn its front to the viewer (0, 90, 180, 270: read off the four-sided picture) |
| `at`, `on`, `beside`+`side`, `turn` | where it stands: metres from the middle, on another thing or on the set's furniture (`desk`, `table`, `counter`), next to a thing |
| `count`, `arrange`, `gap` | several of it: `row`, `grid`, `ring`, `scatter` |
| `does`, `amount` | `apart` (exploded view), `fly` (in the air, only in `air`) |
| `camera.shot` | how much of the frame the subject takes: `establishing`, `wide`, `full`, `hero`, `medium`, `close`, `macro`; or `over the shoulder`: past the second person into the face of the first |
| `camera.move` | `static`, `push`, `pull`, `arc`, `slide`, `sink` (from above to eye level), `rise`, `overhead` (turning, looking down, as high as it takes to have the heads in the picture), `reveal` (from a detail to the whole) |
| `camera.on` | a thing's id, `person 1`, `people`, `all` |
| `camera.light` | `steady`, or `comes up`: a dark shape first, then the face |
| `camera.space` | `left` or `right`: room for words, on a thumbnail |
| `profile` | `preview`, `development`, `standard`, `high`, `final` (samples, noise and texture size) |

A train goes on rails: add `{"id": "rails", "own": "railway", "exact": true}` and put the train `on` it.

**Light.** The broad key in `light.face_key` hangs at least 62 degrees off the lens on the side the face turns toward. Its cone closes towards the knees. A small source below the lens reflects in the eyes. In a room at `late sun` the key is a shaft of sun through the mist (`light.sunbeam`). Walls and shelves don't stop it.

**The dark stage.** The keys reach the worn concrete so subjects cast shadows. Two coloured banks of mist behind the subject give parallax. A sloping layer blends the banks into the floor and a low wisp passes in front of the feet. The far bank has a stronger reflection on glossy surfaces. All four layers stay still. Views from above use two horizontal layers and a narrower spotlight. Rooms with windows or shafts keep volume scattering. At `standard`, furnished interiors use up to 36 samples with mist and 56 without it. Explicit sample counts still take priority.

**Exploded assemblies.** In a landscape studio shot, `stage._lay_out` tilts a lone tall exploded assembly across the frame before the camera is fitted. It keeps the parts aligned and their spacing intact. People, supports, multiple objects, space for text, top views and reveals retain the original orientation. In predominantly metallic exploded models, `models._plain_steel` treats anonymous pure-white untextured material slots as steel. Inspect white plastic or ceramic components when using these models.

The skin, eye, cloth and hair shaders and the hairline are built into the cast. Rebuild with `make_people.py` after changing `studio/flesh.py` or `studio/hair.py`. The pose, drape, lights and camera work with the existing cast.

The older kinds stay: `reconstruction`, `aircraft`, `machine`, `city`, `map`, `landscape`, `materials` (`studio/build.py`). Maps of countries and US states are drawn from Natural Earth data.

## Keeping the computer responsive

`studio/load.py` keeps a buffer in every job: one Blender at a time (a lock), eight processor threads, 6 GB of memory and 900 MB of graphics memory stay free, the job runs at low priority, and before every frame it waits when the graphics card is at 74 °C or more until it is at 66 °C. If there is still no room after five minutes it stops with an error rather than going on. A frame that has begun can't be paused, so the card ends a long one a few degrees warmer. The processor's temperature is not read.

## Tools

- `compare.py <before> <after> <out>` puts two sets of stills side by side.
- `make_people.py` builds the cast (`library/people`, 16 files, 125 MB) with the free MPFB add-on. It refuses every asset whose own file doesn't say CC0.
- `edit_sequence.py <folder> <out.mp4>` joins rendered scenes into one film, with sounds it computes itself.

## Tests

- `python -m unittest discover -s scenes3d/tests`: search rules, licences, addresses, clean-up, the buffer. No Blender needed.
- `npx vitest run test/staged.test.ts`: planning, choosing, judging, falling back, credits, thumbnails, with the engine played by a fake.
- `python scenes3d/run_scenes.py scenes3d/examples/test-scenes.json --still 60 --profile preview`: the ten kinds of scene, for real. A few seconds each.

## Known limits

- People are lifelike and nobody: 16 of them, 7 faces, set poses. They don't grip arbitrary objects, and very close (`macro`) skin and cloth look like a good game, not like film.
- A garment doesn't push against itself, only against what lies under it: deep inside a bent elbow two folds can touch.
- Downloaded models are as good as whoever made them. An aircraft may have its wheels down in flight.
- `apart` needs a model made of separate pieces; a model that is one mesh stays whole.
- Named buildings and exact company vehicles are rarely available. The planner is told to ask for kinds of things and to use photographs for the rest.

The older, moving version of a scene (walking, driving, idle motion) is still in the engine behind `"alive": true`. The planner can't ask for it.
