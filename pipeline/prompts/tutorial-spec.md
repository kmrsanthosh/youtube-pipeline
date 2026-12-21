---
version: 1
---
Write the demo spec for a tutorial: how to {{task}} in {{tool}}, from the official documentation below. The steps must come from the docs, not from memory; cite the claim ids each step relies on.

- goal: what the viewer will have done by the end, in one sentence.
- startUrl: where the browser starts{{startHint}}.
- allowedDomains: every domain the task needs, and no others; the browser is fenced to them.
- steps: 3 to 8 steps a viewer can follow, each with a short title (as a chapter name) and the instruction.
- verify: one to three checks code can run at the end: url_contains (part of the final URL) or text_visible (text that appears only when the task worked).
- commonMistakes: what trips people up, from the docs.
- originalTest: what this video will find out that the docs don't say. Choose how it's measured: action_count (how many actions the task really takes), failures (where the docs and the real app disagree), or output_text (what the tool actually produced).
- risky: true only if the task must create, send, publish or pay for something real.

Docs claims (id | text):
{{claims}}
