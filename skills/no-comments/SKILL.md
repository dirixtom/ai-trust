---
name: no-comments
description: Say it in code, not in a comment. Use when about to write a code comment, above all one that explains a workaround, a quick fix or a warning to the next agent, and before calling a diff done.
---

Write no comments. They go stale, people skip them, and the next agent copies whatever they excuse. Say it in code: a name, a type, a smaller function, a test named after the behaviour.

A comment that justifies a workaround (a timer, a cast, a retry, a disabled lint rule) means the cause is still there. Fix the cause, or stop and tell the user what blocks the fix. A comment that warns the next agent is a rule nothing enforces: make it a check with correction-to-check. The same holds for a justification written into docs, a README or an instruction file.

Keep a comment only when code cannot carry it: a link to the outside spec, issue or bug the code depends on, a license header, or a directive the tooling reads, such as a shebang or a type pragma. In lines you change, remove comments that break this and leave the rest of the file.

Done when the diff adds no comment outside those cases. Where a lint rule bans comments, it decides. When the user asks for a ban, build that rule with correction-to-check, with a message that says to fix the cause.
