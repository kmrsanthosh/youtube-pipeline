# Documentary visual direction

New long-form plans carry direction through the existing pipeline. No additional service or publishing step is needed. Earlier shot lists without these fields remain readable.

## Review a sequence

Open `videos/<id>/direction/animatic.html` locally after the start of the scenes3d stage. Use the narration controls or click a shot to jump to it. Keep the file in its original folder so its relative paths resolve. The rough cut references the narration, photographs, available video and document scans. It represents unbuilt environments with camera notes and uses timed sketches for comparisons. It does not pause the runner or substitute for the rendered film.

For a revision, identify the sequence, the original evidence, and the change the viewer should see in a visualplan rerun note. Check the result in the rendered film alongside `qa.md`. A direction note is never a new source for an on-screen assertion.

## How the editor works

- `script.json` can hold a non-spoken `picture` suggestion on a paragraph. The planner reads that separately from the text. The existing voice timing remains authoritative.
- Each directed shot carries a sequence name, a reusable set id if relevant, an intent, a lighting tone, a reveal note and ordered subject ids. A new sequence can return to an earlier set. The first tone in a sequence carries through its cuts. When connected shots bracket a chapter pause, the image stays on screen through the silence.
- The Blender stage shares seeds and room geometry by set. The `assembly` environment has moving carriers with cartons or illustrative robot vacuums, fixed inspection lighting and several camera distances. A single studio product can turn. People remain posed. Keep archival footage for authentic movement and specific events.
- A transfer uses two ordered flow nodes with a single forward link. Anchor the relationship on the heading. A paired comparison uses two positive or zero values, each with a label and entity id. Use the same sequence and the same two ids across the change in measure, listing ids in each shot’s own data order. The first comparison fixes display positions and colors. A following comparison keeps the previous figures visible. Percentages use a full 0–100% scale. Other bars scale to the largest value on that shot.
- Exposure matching samples up to three seconds of available full-frame archive material and keeps black and white endpoints fixed. The first staged clip in a sequence supplies its midtone reference where possible. The comparison graphics, real pages, and Blender output bypass this archive correction.
- QA checks the final resolved data for position and color changes and checks for lost evidence after repair. Exposure jumps are advisory. Verify labels against the source, motion at the joins, contrast and reading time during playback.

## Cut paper

The default documentary style (`visual_style: paper_white`) is made of paper on one table. The palette lives in `render/palette.ts`, the pieces in `render/cut.tsx`, and both feed the renderer, comparisons, cut planning and animatic. The reference is Johnny Harris's paper work: creased cream fields, cut-outs in stacked planes with long soft shadows, craft-paper maps, hand-drawn rings, torn reveals.

There are two grounds:

- **Cream paper** for anything the viewer reads or compares: numbers, statements, quotes, charts, flows, timelines, tables, maps. It is the same through the whole film.
- **Dark coloured paper** for everything else that has no picture of its own: chapter cards, small photographs, drawn 3D scenes. Its colour is the chapter's tone (`TONES`): ember, brass, steel, verdigris or oxblood.

Full-frame photographs and footage keep their own light.

Scenes built in Blender, their people and Blender thumbnails are dioramas of the same paper (`blender.look: paper`): folded from card in the same colours, with torn sheets or paper walls behind, under one lamp. How it is made: `scenes3d/README.md`, "Two looks". `blender.look: real` brings back lifelike scenes for films made from then on.

| Role | Color | Use |
| --- | --- | --- |
| Paper | `#F3EAD9` | The cream field, creased towards the edges |
| Sheet | `#FCF7EC` | Cards, tags and strips lying on it |
| Kraft | `#C39B68` | The table under documents, backing sheets, the strip of a timeline |
| Ink | `#211C18` | Text, coast lines, axes |
| Brick | `#B8381F` | The decisive figure or place, and the pen |
| Teal | `#1B5866` | The other side of a comparison, secondary pins |
| Ochre | `#DFA32F` | The turning point of a flow, small accents |
| Marker | `#F4C23F` | Exact source passages, with the original lettering visible |

Rules that keep it one world:

- One lamp hangs at the upper left: every shadow falls to the lower right, longer the higher a piece lies (`level` 0 to 3).
- Paper moves in poses, 12 a second (`held(f)`); the camera moves on every frame.
- Edges are cut or torn, never rounded. A torn edge shows the white core. Tilts stay under about two degrees where there is something to read.
- Words never cross an edge. Over a photograph they get a torn sheet of their own (`Behind`), on the side the subject isn't on.
- A new sheet is torn across the frame (`Enter` kind `tear`) only where a thought ends or a chapter turns.
- Keep the same teal and brick identities when a comparison changes units. Position, labels and the length of each bar carry the meaning without the color. Scans keep their source pixels under the marker.

## Local Roomba benchmark

These scripts depend on the saved December 27 Roomba video folder and its assets, the bundled FFmpeg and a local Blender installation. Run them in `pipeline` with the dependencies installed. They write review artifacts to `demo/direction-review/`, outside the production video folder.

```powershell
node --import tsx scripts/roomba-review.ts original
node --import tsx scripts/roomba-review.ts baseline
node --import tsx scripts/roomba-line.ts --preview
node --import tsx scripts/roomba-line.ts
node --import tsx scripts/roomba-review.ts directed
node --import tsx scripts/roomba-review.ts paper
```

Open `demo/direction-review/index.html` to switch cuts. The first export samples the original finished film. The baseline uses the saved shot layout with selected tones and whichever renderer is checked out when it runs. The delivered baseline was rendered before the sequence components changed. The new cut uses a hand-directed selection of the same evidence and narration, plus two new 720p Blender clips. It exercises the production sequence director, grading and renderer without invoking paid generation, upload or publishing. The optional Previous colors button appears when a historical directed.mp4 has been saved as previous.mp4 alongside the new render. `paper` renders the same directed selection with the renderer as checked out and saves it as paper.mp4, so an earlier directed.mp4 stays for comparison. All versions use the same dry voice excerpts. For ten standalone graphics previews, run `node --import tsx scripts/roomba-review.ts baseline --stills --graphics`.

The comparison is a visual test. It doesn't measure how often a live planner will find the best set or visual metaphor. A full-film run remains the way to evaluate casting, archive availability, creative consistency and total cost.
