---
name: code-not-comments
description: Say it in code, not a comment. Use when about to write a code comment, above all one that excuses a workaround or warns the next agent.
---

Write no **comment**: it goes stale, nothing enforces it, and the next agent copies what it excuses. Put the point in a name, a type or a test. A comment or doc line that justifies a workaround means the cause is unfixed: fix it, or stop and say what blocks it. A warning to the next agent becomes a check through correction-to-check. Keep only outside links, license headers and tooling directives, and clear the rest from lines you change. Done when the diff adds no other comment.
