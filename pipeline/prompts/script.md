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

Then write a "what we cut" memo: what you left out (interesting facts, side stories, claims you didn't trust) and why, for the human editor.

{{notes}}
