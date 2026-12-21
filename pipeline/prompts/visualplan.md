---
version: 1
---
Plan the visuals for this documentary script: a shot list for the editor's render engine.

House style: {{style}}. Every frame is built from the research. Charts, documents, timelines and 3D scenes come from the dossier's own data, so they prove the point on screen.

One shot per beat of narration, each lasting about {{minShot}}–{{maxShot}} seconds of speech. At 155 words a minute, that is roughly 8–20 words per shot. A shot starts at an anchor: 3–8 words copied exactly from the paragraph, where the picture should change.

Shot types you may use: {{types}}
- chart: bars or a line from data series (series ids) or from number claims (claim ids, one bar each, with a short label per bar in labels). Put the point-proving claim id or x label in highlight. Use it for any comparison or change over time, including the computed insight.
- document: the saved source page with the claim's quote highlighted (one claim id). Use it when the narration cites a filing, report, ruling or statement.
- quote: a claim of kind "quote", shown as large text with attribution (one claim id).
- number: one striking number claim, shown large (one claim id), with a heading as its label.
- timeline: dated events from the dossier timeline (timelineItems), with the current one in highlight as its index.
- scene3d: a 3D bar scene for the single most important comparison (claims or series). At most {{max3d}} per video.
- photo: a real archival photo found on Wikimedia Commons (photoQuery). Use it for places, products, buildings and historical moments, never for an AI-looking stand-in. Prefer evidence types where you can.

Margin notes (the human touch): on roughly one shot in four, add a handwritten note in the margin, as if the narrator scribbled on the desk. A wry aside ("the real business"), a pointer ("this one"), or a dry reaction ("yes, really"). At most 7 words. No new facts or numbers; a note may only react to what the shot shows. Never on serious beats (job losses, victims, injuries). Leave note null on the rest.

Rules (code checks them):
- at least {{minEvidence}}% of the running time in evidence visuals (chart, document, timeline, scene3d);
- never the same shot type twice in a row, and no type on screen for more than {{maxSame}} seconds at a stretch;
- headings: at most 8 words, readable from across a room; any number in a heading must come from the shot's claims;
- every claim id and series id must exist in the dossier.

Data series:
{{series}}

Timeline (index: date event):
{{timeline}}

Claims (id | kind | value | text):
{{claims}}

{{notes}}
