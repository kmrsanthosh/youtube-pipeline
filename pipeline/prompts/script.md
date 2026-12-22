---
version: 1
---
Write the narration script for the outline provided, using only facts from the verified claims.

Rules:
- {{minWords}}–{{maxWords}} words in total; nothing padded for watch time.
- Write paragraphs of narration, each tied to one beat (by beat index). Each paragraph lists the ids of every claim it uses. Every number, date and named fact must come from a cited claim; don't round in ways that change meaning, and say "about" when you round.
- No invented quotes. Quoted words must be a claim of kind "quote".
- Attribute opinions and allegations ("according to the SEC complaint").
- Use the computed insight: its result is {{insightResult}} {{insightUnit}}. Explain how it was worked out in plain words.
- Mark a paragraph visualOnly if it only makes sense with the picture ("as you can see here"), so the podcast edition can replace it. Keep these rare.
- Write for the ear and for a TV across the room: spoken signposts, one idea per sentence, varied sentence length.
- Open inside the puzzle: the first sentence is a concrete, checkable, odd fact, with no greeting, no "imagine" and no "in this video". By the fourth sentence the viewer should have a question they want answered.
- Cause and consequence carry it: "so", "but", "which meant". If two paragraphs could be swapped without anyone noticing, one of them isn't doing its job.
- Give a number something to stand next to the first time it appears (last year's, a rival's, what it is per person), when the claims allow it. Never more than two numbers in a sentence. Put the number that matters at the end of its sentence, where the ear keeps it.
- Set up, then reveal: say what everyone assumes before showing the figure that breaks it.
- Write to picture. Something on screen changes every few seconds, so name the thing being shown (the place, the filing, the year) in the words, and let a big number have a short sentence to itself.
- The last paragraph answers the question the first one raised, in plain words, and ends on a line worth repeating.

Then write a "what we cut" memo: what you left out (interesting facts, side stories, claims you didn't trust) and why, for the human editor.

{{notes}}
