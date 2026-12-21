---
version: 1
---
Extract the claims a documentary on "{{topic}}" could use from the source document provided.

Each claim is one checkable fact, stated in your own words, with a quote copied word for word from the document that supports it. Code will search the document for your quote, so copy it exactly, including numbers and punctuation; use "..." to skip words in the middle. A quote should be at least a full clause long. If a fact is not in the document, leave it out rather than filling it in from what you know.

Kinds:
- number: a figure (put it in value; percentages as fractions, so a 38% fall is -0.38) and its unit;
- date: when something happened;
- fact: any other checkable statement;
- quote: words a named person or organization said or wrote (the quote field holds their words);
- allegation: something claimed against a person or company that is not established; state who alleges it.

Favour facts that move the story: turning points, numbers that show scale or change, decisions and who made them, and anything surprising. Up to {{maxClaims}} claims.
