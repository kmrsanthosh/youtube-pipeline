# The Blender engine: research, audit and what was built

Studied and built 25–26 December 2026 for the Halfpenny pipeline. The engine is in `pipeline/scenes3d/`; how to use it is in [its README](../pipeline/scenes3d/README.md).

## What this can't tell you

- **Nothing was heard.** Videos were studied through frames (sheets of stills) and transcripts. Statements about sound in the references would be guesses, so there are none.
- **Not every video was watched.** All 15 channels and all 33 searches in the brief were opened and their lists read. The videos listed under [Sources](#sources) were studied; the others were not.
- **Not studied at all beyond the list of videos:** Ryan King Art, Erindale, CG Geek, Grant Abbitt, Curtis Holt and Blender Studio. In the searches for exploded views, mechanical rigging, procedural cities, map animation, interiors, historical places, headless rendering and the video editor, no video was studied; those parts lean on the Blender manual, the release notes and trial and error. The browser connection was gone when this was to be made up.
- **Refused automated reading (error 403):** `blender.org/download/demo-files/` and `pixabay.com/sound-effects/`. Neither was read or used.
- **Unknown:** which software fern or Mustard use. No source was found that says so.
- **The scores** come from a language model looking at pictures. They sort good from bad; they are not a measurement, and nobody has compared them with a viewer's opinion yet.

## The short version

1. Scenes look real because the objects in them are real models with wear on them, not because of the renderer. Boxes and cylinders under perfect light still look like boxes and cylinders.
2. Start in the dark and add light for a reason. The sun comes from the side; shadow shows the form.
3. Two colours per scene are enough.
4. The camera moves slowly, has a real lens, and follows a point rather than being keyed by hand.
5. Air makes size: haze, and clouds or cloud shadows that move.
6. A language model can describe a scene, but it can't see it. Something has to look at the picture and send it back.

## What the references do

**fern** ([The Jewel Thieves Who Outsmarted the World](https://www.youtube.com/watch?v=03PJMQ5b2PE)): plaster-white people with sculpted hair and blank eyes in real, coloured clothes. Two hues a scene, cool against warm orange, or one red light. Dark pictures with a strong edge of light, thin haze, soft glow and shallow focus. Over the shoulder, low angles, close on objects. Fully furnished rooms and streets. Grey maps with the country picked out. Short shots, slow moves.

**fern, held still** ([The Taiwan War Explained Before It Happens](https://www.youtube.com/watch?v=4GMTBVa3p3c), looked at frame by frame): people and things don't move at all; the camera, the focus and the light do. A figure begins as a black shape with a red edge and the light rises on its face (1:54); the camera sinks from the figure to the model on the table, the focus going along; then a slow turn looking straight down (2:11). One set, a round table under a lamp, comes back about eight times: wide, close, from below, in profile, from above. A man in a cellar and a fisherman each get four or five cameras in the same way (26:28, 35:24). Lifelike skin, hair and creased cloth, two colours, mist, a gleaming floor, shallow focus, things close to the lens. Shots of 2 to 8 seconds, one idea each. In the Blender file shown at 4:44 the camera hangs on a turning empty and the lamps are grouped by what they light.

**Mustard** ([This Jet Changed Everything](https://www.youtube.com/watch?v=YCD1j4L7j3s), [the CL-1201](https://www.youtube.com/watch?v=FXTR-QNGUt0), [The Submarine that Could Outrun Torpedoes](https://www.youtube.com/watch?v=j6ttTK8x8ZA)): photoreal, weathered machines under overcast or golden light. Long, low cameras close to huge hulls. Aircraft bank over hazy land with clouds. Cutaways with coloured insides on dark grey, split into labelled sections.

**What Halfpenny keeps of its own:** its paper, near-black, signal orange and slate palette, its own cast of sixteen people who are nobody, and its labels and type. No likeness of a real person is built: named people stay photographs.

## From technique to picture

| Technique | Where from | In the engine | Seen in |
|---|---|---|---|
| Real models before own geometry | Mustard; [Kaizen](https://www.youtube.com/watch?v=md8mbgTEfIk) | `shelf.py`, `models.py`, `look_models.py` | all test scenes, before and after |
| Start black, light with a reason, edge light | [Max Hay](https://www.youtube.com/watch?v=c3FnWQTMo9s), [Polyfjord](https://www.youtube.com/watch?v=si7UAgvBd4Y), [Blender Guru](https://www.youtube.com/watch?v=ENnEYoUpFfU) | `light.py`, moods in `sets.py` | 01, 02 |
| A moment held still, several cameras through it | fern (Taiwan) | `stage.py` (`_travel`), `examples/moments.json` | moments 1 to 7 |
| Lifelike people: skin with light in it, wet eyes, 24,000 hairs, seven faces | fern (Taiwan) | `make_people.py`, `flesh.py`, `hair.py` | moments |
| Creased clothes: a cloth simulation run once, then kept | own; the figures don't move, so it is needed once | `people.drape` | moments |
| Two colours from behind, mist, a lamp above the table, light that comes up | fern (Taiwan) | `stage._dark_stage`, `_light_up` | moments 1 to 4, 6 |
| A step caught halfway | [Alex on Story](https://www.youtube.com/watch?v=MzJZ7yEEgRA) | `people.gait` | poses `stride`, `run` |
| Camera follows a point; eased paths; focus pulls | [CG Boost](https://www.youtube.com/watch?v=COwENnPwWJ8), [Kaizen](https://www.youtube.com/watch?v=QFPbocBHuT0) | `camera.py`, `stage.py` | all |
| Aircraft nearly still, clouds move past; slight bank; short lens | [OnlyRJ](https://www.youtube.com/watch?v=g7cug4F5Tg4); Mustard | `aircraft.py`, `stage.py` | 03 |
| Clouds as volumes | [Default Cube](https://www.youtube.com/watch?v=XXuIxMq4NqE) | `land.py` | 03, 08 |
| City of bevelled blocks, beacons, haze | [Ian Hubert](https://www.youtube.com/watch?v=JjnyapZ_P-g) | `city.py` | 05 |
| Repeated things as instances | [Blender manual](https://docs.blender.org/manual/en/5.2/modeling/geometry_nodes/performance.html) | `nodes.py` | 05, 08 |
| Plants in patches and layers | [CG Boost](https://www.youtube.com/watch?v=yBP5x87HNXE) | `plants.py`, `land.py` | 08 |
| Layered wear in materials | [Robin Squares](https://www.youtube.com/watch?v=K8LVFNVLlYc), [Ducky 3D](https://www.youtube.com/watch?v=dk4RahBkDkQ) | `materials.py` | 09 |
| Finishing after the render: glow, grain, vignette, grade | [Robin Squares](https://www.youtube.com/watch?v=vtdczoXVyvQ) | `comp.py` | all |
| Depth haze from the mist pass | [Blender manual](https://docs.blender.org/manual/en/latest/render/layers/passes.html) | `comp.py` | 03, 05 |
| Rendering without a window, by script | [Blender manual](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html) | `make_scene.py`, `run_scenes.py` | all |

[Zane Hoyer](https://www.youtube.com/watch?v=PveJ61xUs4c) and [Offscreen](https://www.youtube.com/watch?v=umXiCC3qsCc) build fern-style films with a language model. The lesson taken from both: the result depends on the models used.

## The audit: what was there before

`scenes3d/render_shot.py`, 326 lines, two templates: bars on a desk, and stacks of paper.

| Weakness | Now |
|---|---|
| Two fixed scenes, both charts | Any scene described as data: place, things, people, light, camera |
| Everything built from primitives | Models found online for the topic; own geometry only for rails, rooms, roads, land and water |
| One light, one camera move | Six moods, seven shot sizes, six moves, placed by the size of the subject and checked for things in the way |
| No people, places, land, maps, machines | Twelve people, 19 kinds of place, five landscapes, maps from Natural Earth |
| Never looked at its own picture | Technical checks, then judged from three test pictures and improved |
| A stopped render began again | Carries on with the missing frames |
| Could bring the computer down | A buffer on processor, memory, graphics memory and temperature |

The two chart templates still work and are still used for charts.

## Where models come from, and on what terms

- **Search:** Sketchfab's public search. **Files:** the [Objaverse](https://huggingface.co/datasets/allenai/objaverse) collection, which serves a large part of Sketchfab's free models without an account. Each object carries its own Creative Commons licence; only CC BY and CC0 are taken, never the non-commercial or share-alike ones. **Poly Haven** (CC0) supplies textures, skies and some props.
- **A dispute to know about:** artists have objected to Objaverse because it was gathered for training AI ([The Decoder](https://the-decoder.com/sketchfab-objaverse-ai-copyright-dispute-enters-third-dimension/)). The pipeline uses single models as their licence allows, with credit, and trains nothing.
- **A licence can be wrong.** Somebody can upload a model that isn't theirs. Names that point to games, films and characters are filtered out and rips are refused, but a filter is not a guarantee.
- **YouTube's label:** YouTube asks for its altered-content label on realistic scenes that didn't happen ([YouTube Help](https://support.google.com/youtube/answer/14328491?hl=en)), and not on clearly unrealistic animation. Whether these reconstructions count as realistic is a judgement; the pipeline takes the careful side and sets the label.

## Results

Everything is in `pipeline/data/blender-tests/` (not in git): `compare/` holds the before-and-after sheets, `sequence.mp4` the film with sound, `anim/` the test animations with their `.blend` files, `trial/` the shot and thumbnail made through the pipeline.

### Before and after

"Before" is this engine with its own geometry; the original 326-line script could make none of the ten. Both sides are 1920 by 1080 at the `standard` quality. The seven pairs show the same kind of subject with another model or another view, so they compare what a viewer gets, not one setting.

| Scene | What changed | Better? |
|---|---|---|
| 01 interior | An empty office; now a desk with a real typewriter as its subject | Yes |
| 02 reconstruction | The same shot from the other shoulder, with a clearer gesture | About equal |
| 03 aircraft | Own airliner with plain nose and grey cloud smudges; now a downloaded 747 and clean clouds | Yes. Its wheels are down in flight |
| 04 machine | Own turbofan in section; now a downloaded V8 that comes apart into real pieces | More detail, but it fills less of the frame |
| 05 city | Own blocks with random windows; now real towers among them | Yes |
| 06 map | No earlier version that differs | – |
| 07 character | The worker walked at the camera out of the picture; now the camera goes along | Yes |
| 08 landscape | No earlier version that differs | – |
| 09 materials | Balls of material; now a telephone, a camera and a watch | Yes |
| 10 sequence | New: eight shots, 40 seconds, own sound | – |

### What looking at the pictures found

The technical checks passed the first full set of animations. Looking at the start, middle and end of each found four real faults: a subject that walked out of the picture, a train out of focus for its first second, a camera that sank into the sea, and a clerk without a head. The second set showed a fifth: the train smeared in its last frame, because the camera's movement ended one frame before the train's. All five are fixed, and the checks now look for each of them. The affected shots were rendered again; for the fifth fault only the first and last frames were, since the rest did not change visibly.

### The pipeline, for real

One shot and one thumbnail were made through the pipeline's own steps, with the real language model and Blender. The rest of that film was a stand-in.

- **The shot** (a shopping cart, for the line "Start with the cart"): 5.9 of 10 at first, because the cart was seen flat from the front; the model turned it, and the second version got 7.1. 19 minutes, nearly all of it rendering, at 720p and the `development` quality.
- **The thumbnail** (an old till): 7.6 of 10, about a minute.
- **Refused on the way:** a pallet of boxes (no good model exists in the library), a scene whose people hid the subject (0.7 and 2.2), and a scene that was fine but had nothing to do with its line (2.7). The first two led to a better search and better staging.

**No scene has reached the 9 of 10 that the brief hopes for.** The usual reasons given are even light, little movement and the limits of free models.

### Speed

RTX 4050 Laptop, one job at a time, seconds a frame:

| Scene | `development` | `standard` |
|---|---|---|
| Outdoors, two vehicles | 1.3 | 2.3 |
| Room with people | 5.8 | 11.6 |
| Office desk | 5.4 | not measured |

A five-second shot of the sequence (120 frames, 1440 by 810, `development`) took between 4 and 20 minutes: trucks 4, aircraft 5, city 11, office 14, ship 14, shop 17, train 19, warehouse 20. All eight took about 105 minutes. Films run at 30 frames a second, so theirs take a quarter longer.

### Checks

On the finished code: 413 of 413 TypeScript tests, 14 of 14 Python tests, no type errors, and no faults found in quick pictures of the 17 example scenes, apart from the train's last frame, which was then fixed and measured again (slide of the subject in that frame: 0.0050 of the picture's width before, 0.00002 after). The Blender side itself has no automatic tests; it is covered by the scene checks and by looking.

The graphics card reached 81 °C in one long frame before its limits were lowered; the highest logged since is 80 °C, once; it is usually 74 to 78 °C. The computer has not crashed since the buffer was added. That is a good sign, not proof: the cause of the crash was never established.

## Limits

- Free models vary. Undercarriages stay down.
- People hold set poses. Very close, skin and cloth look like a good game, not like film; fern's lead figures are sculpted by hand.
- Named buildings and exact company vehicles are rarely to be found; those stay photographs.
- If the model search is down or changes, staged shots fall back to photographs.
- The processor's temperature is not watched, only the graphics card's.


## Sources

Studied through frames and transcript:
fern [03PJMQ5b2PE](https://www.youtube.com/watch?v=03PJMQ5b2PE) ·
Mustard [YCD1j4L7j3s](https://www.youtube.com/watch?v=YCD1j4L7j3s), [FXTR-QNGUt0](https://www.youtube.com/watch?v=FXTR-QNGUt0), [j6ttTK8x8ZA](https://www.youtube.com/watch?v=j6ttTK8x8ZA)

Tutorials read:
Lucas Edits, [The Science of Aesthetic YT 3D Documentaries](https://www.youtube.com/watch?v=YJdGgpZoiAA) and [How to Make 3D Characters Like Fern and Imperial](https://www.youtube.com/watch?v=QWn9mwlL-7I) ·
Kaizen, [The Key to Realistic Environments](https://www.youtube.com/watch?v=md8mbgTEfIk) and [Making Blenders Camera ACTUALLY Good!](https://www.youtube.com/watch?v=QFPbocBHuT0) ·
Max Hay, [How to get good lighting](https://www.youtube.com/watch?v=c3FnWQTMo9s) ·
Extra 3d, [Photorealistic Eevee Renders](https://www.youtube.com/watch?v=AoGPxjgqVYE) ·
Blender Guru, [Fundamentals of Lighting](https://www.youtube.com/watch?v=ENnEYoUpFfU) ·
Polyfjord, [Cinematic Lighting](https://www.youtube.com/watch?v=si7UAgvBd4Y) ·
Ian Hubert, [Make Cities with Blender](https://www.youtube.com/watch?v=JjnyapZ_P-g) ·
Josh Gambrell, [Floaters](https://www.youtube.com/watch?v=2qdCIDZbF8s) ·
CG Boost, [Animate Cameras like a Pro](https://www.youtube.com/watch?v=COwENnPwWJ8) and [Epic Landscapes](https://www.youtube.com/watch?v=yBP5x87HNXE) ·
Ducky 3D, [Making Massive Materials](https://www.youtube.com/watch?v=dk4RahBkDkQ) ·
Robin Squares, [Render like a professional](https://www.youtube.com/watch?v=vtdczoXVyvQ) and [next-level procedural materials](https://www.youtube.com/watch?v=K8LVFNVLlYc) ·
CGMatter, [Crazy Camera Culling](https://www.youtube.com/watch?v=Tq1R-RWzgVQ) ·
Default Cube, [Realistic Clouds](https://www.youtube.com/watch?v=XXuIxMq4NqE) ·
Alex on Story, [Mastering the Blender Walk Cycle](https://www.youtube.com/watch?v=MzJZ7yEEgRA) ·
OnlyRJ, [Realistic Airplane Animation](https://www.youtube.com/watch?v=g7cug4F5Tg4) ·
Blender, [What's New in Blender 5.3](https://www.youtube.com/watch?v=pvUy69I_Xuk)

Documents: Blender release notes 5.0 to 5.3, the Blender manual pages linked above, Poly Haven's licence and API terms, the Objaverse card.
