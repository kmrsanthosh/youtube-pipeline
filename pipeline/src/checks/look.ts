// The look of everything built in Blender, in words: what the planner is told to imagine, and what a judge must
// not take for a fault. The look itself is made by scenes3d/studio/paper.py; "real" is the engine without it.
export const SCENE_LOOKS = ["paper", "real"] as const;
export type SceneLook = (typeof SCENE_LOOKS)[number];

/** Fills the {{look…}} blanks of the prompts that speak of 3D scenes. */
const WORDS = {
  paper: {
    look: "as a diorama of cut paper: people folded from card, real things covered in coloured card, walls and skies of paper sheets, under one real lamp and seen through a real lens",
    lookShort: "a diorama of cut and folded paper under a real lamp",
    lookPeople: "men and women folded from card",
    lookStage: "a stage before torn sheets of dark coloured paper",
    lookModel: "white card",
    lookChoose: " In card, a thing is known by its shape and its colour: choose what one recognises from its outline. A screen, a label, glass, smoke, a small mechanism or a fine texture says nothing there.",
    lookJudge: `The scene is a diorama of cut paper, on purpose, like the rest of the film: everything is folded from card or covered in it, in few flat colours. Never call these a fault, and never ask for more detail or realism: faces and hair in flat folds, sleeves and trouser legs that are folded tubes, collars, cuffs and pockets glued on as sheets, the pale edge along a cut, walls of sheets that overlap, things without labels, screens or fine parts, a paper town outside the window, torn sheets behind, flat clouds and hills in facets. Judge it as the work of a master paper artist, photographed under one good lamp. These are faults:
- a hole, a splinter or a loose scrap in somebody's clothes, face or hair, or a face that its folds make ugly;
- a thing that can't be recognised any more, now that it is card: look for another model (recast) or show something with a clearer shape;
- the subject and what is behind it are of nearly the same colour or darkness, so that they run together: another mood, light or angle gives them apart;
- a picture that is all one colour, or a wall that is louder than the subject.`,
    lookFaults: `- a face that looks deformed or lopsided: eyes that sit wrong or stare apart, a mouth that is torn, folds that make a wound or a beak of it;
- splinters, holes or loose scraps in the hair, the skin or the clothes, or skin that comes through them; a hat or glasses that hang in the air;`,
    lookFine: "They are folded from card on purpose: flat folds in the face, hair in one piece, sleeves and trouser legs that are folded tubes, collars and cuffs glued on, few flat colours and pale edges are how they are meant to look. Never call that a fault.",
  },
  real: {
    look: "with lifelike people, real objects and film lighting",
    lookShort: "as real-looking as a film still",
    lookPeople: "lifelike men and women",
    lookStage: "a black stage with mist, a gleaming floor and coloured light",
    lookModel: "white clay",
    lookChoose: "",
    lookJudge: "The scene should be taken for a still from a film: surfaces read as metal, paint, paper, cloth and skin, and people as real people. A lifelike staged scene with nobody in particular is fine.",
    lookFaults: `- a face that looks deformed, lopsided or like a doll's: eyes that sit wrong, a mouth that is torn, hair that floats, sits like a helmet or grows out of the forehead;
- skin that comes through the clothes, a hole or a loose piece in them, a hat or glasses that hang in the air;`,
    lookFine: "Their clothes are smooth and stiff on purpose, without any folds. Never call that a fault.",
  },
} satisfies Record<SceneLook, Record<string, string>>;

export const lookWords = (look: SceneLook): Record<string, string> => WORDS[look];
