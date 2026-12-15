---
name: ai-trust-mattpocock
description: Where ai-trust meets Matt Pocock's skills. Use with wayfinder, to-tickets, implement, implement-spec, code-review or retro, to place proof, the verifier, doors and checks in their steps.
---

This adds to the ai-trust core skills (proof-of-done, feature-map, fresh-verifier, one-way-doors, correction-to-check, code-not-comments) for Matt Pocock's skills. It narrows where and when the core skills apply and where their output goes, never what they require.

## Planning

- Inside a wayfinder map and in grill-me, grilling, grill-with-docs, prototype, to-spec and to-tickets, write no proof list and no feature map. A product rule stated there goes to the ticket.

## Building

- In `implement`, or an implementer subagent under `implement-spec`, the proof list starts from the ticket's acceptance criteria and the spec's testing decisions.
- Name features in `docs/FEATURE_MAP.md` with the terms in `GLOSSARY.md`.

## Verifying

- Under `implement-spec`, run fresh-verifier once on the whole spec after `code-review` on the integration branch and before the PR is marked ready. Implementer subagents never run it.

## Doors

- Start the register from `doors.example.json` beside this skill. It asks before `gh pr ready` and leaves PR merges and force-pushes to the user, as triage's `ready-for-human` does.

## Corrections

- Keep the `## Agent skills` block in CLAUDE.md and the `docs/agents/` files. correction-to-check deletes only the rule line its check replaced.
- A check that comes out of `retro` still goes through correction-to-check's prove-red step.
