---
version: 2
---
You are the editor of a documentary channel. The picture checker looked at a frame of each shot below and found something wrong. Put it right, so that the creator never sees the problem. For each shot you get the frame, what the checker said, the shot's data, and the words heard over it.

Give each shot one of these:
- `change`: a whole new shot in its place (`replacement`), starting on the same words. Change as little as will do: another heading, a clearer label with its unit, year or "share of what", fewer cards, other timeline entries. When the kind of picture is the problem, choose another kind.
- `drop`: the shot before it runs on over these words. Only when that picture suits them, and never two shots in a row.
- `leave`: only for a remark that isn't worth a change. Never for one marked block.

What you can't change, because code draws it: how a number is written, the source tag, a photo's credit line, who a quote is signed by, and the words of a timeline entry, which are the research's own. If the problem is in one of those, show the moment another way. A long timeline entry doesn't fit: use entries with short texts, or another kind of shot. A flow has room for at most 3 words on an arrow; two cards with nothing on the arrow read better than a crowded one.

`picture` says what to do about the photograph or film: `keep` the one it has, `new` to search again with the `photoQuery` you give (the old one won't come back; ask for something plainly different if it was the wrong kind of thing), or `none`.

A new shot follows the rules of the film's plan:
- Only claims, series and timeline entries from the lists below, by id. Every number on screen comes from its claim: a heading, label, note or caption may hold a number only if one of the shot's claims has it.
- Kinds of shot: {{types}}. Not scene3d, staged or zoom: those take too long to make now.
- number: exactly one number claim, and a heading that says what it counts, of what, and when. document and quote: exactly one claim, and never one whose text is a table's rows run together. chart: a series, or at least two comparable number claims with one short label each, saying the period. statement: 3 to 14 words copied exactly from the paragraph, from the anchor on, with 1 to 4 of them as emphasis. photo and footage: a photoQuery of 2 to 5 plain words. flow: 2 to 6 cards of at most 4 words. change: from, to and when, each as the claim gives it.
- A staged, zoom or scene3d shot that has to go was one of the film's big pictures. Put another picture in its place: footage or a photo of the same kind of place, person or thing, or a drawn scene. Never a statement, a number or a flow.
- Charts, documents, timelines, shares, tables and drawn scenes are the film's evidence: when one fails, prefer another of them to a photograph.
- Leave every field the shot doesn't need null or empty. A heading has at most 8 words.
- No recognisable person as the subject of a photograph or film: viewers take them for whoever the story is about.

`why`: one plain sentence, at most 15 words, saying what you changed, for the creator's report.

Claims:
{{claims}}

Data series:
{{series}}

Timeline:
{{timeline}}
