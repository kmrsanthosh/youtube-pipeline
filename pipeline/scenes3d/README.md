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
3. **The scene is built** (`make_scene.py`, `studio/stage.py`): place, light, things, people, and a camera that is placed so that the subject fills the frame. The clothes fall into folds by a short cloth simulation, once per scene. The camera looks for a side from which the subject is in the clear and nobody's head is cut off; its way is shortened when something would come between; it stays above the waves, and small things of the room are taken away when they block the view.
4. **It is checked** (`studio/check.py`): missing textures, broken nodes, a camera inside something or under water, a subject that is hidden, out of focus or leaves the picture, heads cut off, feet off the floor, exposure. It looks at seven moments of the shot.
5. **Test pictures are judged** and the description improved (pipeline only, `src/stages/staged.ts`), then all frames are made. An interrupted render carries on with the frames that are missing.
6. **The models are deleted** when the film's scenes are done. They are fetched again if a scene is ever made again.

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
| `camera.move` | `static`, `push`, `pull`, `arc`, `slide`, `sink` (from above to eye level), `rise`, `overhead` (turning, looking down), `reveal` (from a detail to the whole) |
| `camera.on` | a thing's id, `person 1`, `people`, `all` |
| `camera.light` | `steady`, or `comes up`: a dark shape first, then the face |
| `camera.space` | `left` or `right`: room for words, on a thumbnail |
| `profile` | `preview`, `development`, `standard`, `high`, `final` (samples, noise and texture size) |

A train goes on rails: add `{"id": "rails", "own": "railway", "exact": true}` and put the train `on` it.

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
- Clothes are one simulated layer; where a jacket, shirt and tie are one mesh, small folds can show through each other.
- Downloaded models are as good as whoever made them. An aircraft may have its wheels down in flight.
- `apart` needs a model made of separate pieces; a model that is one mesh stays whole.
- Named buildings and exact company vehicles are rarely available. The planner is told to ask for kinds of things and to use photographs for the rest.

The older, moving version of a scene (walking, driving, idle motion) is still in the engine behind `"alive": true`. The planner can't ask for it.
