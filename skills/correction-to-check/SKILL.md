---
name: correction-to-check
description: Turn a correction into a deterministic check. Use on a repeated correction of how you worked, "never/always do X", or before adding a rule to an instruction file.
---

Build a **check** that goes red on the mistake as a class: types, lint rule, test or CI script, with a message that says what to do instead. Prove it red by reintroducing the mistake. Wire it into the command that runs on every change. Fix existing occurrences and delete the instruction-file line (CLAUDE.md, AGENTS.md or similar) the check replaces, and only that line.

A correction is about how you worked on what ships. A product rule stated while deciding what to build is a decision: it goes to the plan, not to a check.
