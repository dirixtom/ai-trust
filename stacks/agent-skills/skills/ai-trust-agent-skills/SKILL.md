---
name: ai-trust-agent-skills
description: Where ai-trust meets Addy Osmani's agent-skills. Use with /spec, /plan, /build, /test, /review, /ship or /constraints, to place proof, the verifier, doors and checks in its steps.
---

This adds to the ai-trust core skills (proof-of-done, feature-map, fresh-verifier, one-way-doors, correction-to-check, code-not-comments) for Addy Osmani's agent-skills. It narrows where and when the core skills apply and where their output goes, never what they require.

## Planning

- During `/spec`, `/plan`, interview-me and idea-refine, write no proof list and no feature map. A product rule goes to the spec as a decision.

## Building

- At `/build`, the proof list starts from the task's Acceptance criteria and Verification lines in `tasks/todo.md`. Under `/build auto`, show every proof list at its single plan approval.
- `/test` red-then-green output is the bug-fix proof, and browser-testing-with-devtools screenshots and console are the UI proof. A green suite alone is not shown.
- Keep `docs/FEATURE_MAP.md` separate from context-engineering's code-side Project Map.

## Verifying

- Run fresh-verifier once per spec as a general-purpose subagent, after `/review` and before `/ship` gives GO. doubt-driven-development does not replace it.

## Doors

- Move the spec's Boundaries into the register, "Never" items as deny and "Ask first" items as ask. Start from `doors.example.json` beside this skill. It asks before `git reset --hard`, a release tag push and a revert-and-push rollback.

## Corrections

- With CONSTRAINTS.md, wire each new check into `check:fast` or `check:task` and add its CONSTRAINTS.md row.
- Keep the "Read CONSTRAINTS.md before writing code" line in CLAUDE.md and AGENTS.md.
