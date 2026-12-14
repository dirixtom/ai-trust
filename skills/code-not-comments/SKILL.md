---
name: code-not-comments
description: Say it in code, not a comment. Use when about to write a code comment, above all one that excuses a workaround or warns the next agent.
---

Comments go stale, people skip them, and the next agent copies what they excuse as the pattern. Write none of these, and remove them from lines you change:

- **Justifies a workaround** ("setTimeout avoids the flicker"): an escape hatch that leaves the cause in place. Fix the cause, or stop and say what blocks it.
- **Warns the next agent** ("never import main here"): nothing enforces it. Make it a check with correction-to-check, whose message says what to do instead.
- **Restates the code**: it goes stale first. Say it in a name, a type, a smaller function or a test.
- **Hardens one correction into a rule**: it over-rotates on a single case. Drop it.

The same holds for justifications in docs, READMEs, rules and skills. Keep only a link to the outside spec or bug the code depends on, a license header, or a directive the tooling reads. Done when the diff adds no other comment.
