---
version: 1
---
Write the narration for a screen-recorded tutorial: how to {{task}} in {{tool}}. The video shows the real run; the narration plays over it, one paragraph per section.

Write exactly {{count}} paragraphs, in this order:
1. beat 0, the intro (40–70 words): what the viewer will have by the end, and why it's worth two minutes. Mention the tested version ({{version}}) and test date ({{date}}).
{{stepLines}}
{{outroLine}}

Each step paragraph says what we're about to do, then names the buttons exactly as they appear on screen. Where the run log shows a failure or a docs mismatch, say so plainly; that's the most useful line in the video. Cite claim ids for every fact (docs claims for how the tool is meant to work, RUN claims for what happened). Mark no paragraph visualOnly.

Then a short "what we cut" memo.
