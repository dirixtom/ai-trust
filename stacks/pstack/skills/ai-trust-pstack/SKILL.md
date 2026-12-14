---
name: ai-trust-pstack
description: Where ai-trust meets pstack. Use in poteto-mode, its playbooks (Feature, Shipping, Autopilot), maintain-verification-skill or correct, to place proof, the verifier, doors and checks.
---

This adds to the ai-trust core skills (proof-of-done, feature-map, fresh-verifier, one-way-doors, correction-to-check, code-not-comments) for pstack. It narrows where and when the core skills apply and where their output goes, never what they require.

## Planning

- Planning skills and playbooks (in-your-own-words, sharpen, reframe, how, why, architect, Investigation, Prototype, Multi-phase plan) get nothing from ai-trust.

## Building

- Inside poteto-mode, the playbook's evidence is the proof list. Report shown and not shown in poteto-mode's prose reply. proof-of-done and fresh-verifier run in the chat that received poteto-mode, never in a delegate.
- When pstack's verify features folder exists (`.claude/skills/verify/features/` or `.cursor/skills/verify-<app>/features/`), it is the feature map. Update it through maintain-verification-skill and do not create `docs/FEATURE_MAP.md`. Each feature there still needs a check that runs, as feature-map requires.

## Verifying

- In the Shipping and Autopilot playbooks, the playbook's non-author verdict counts as the fresh verifier.
- Run fresh-verifier for Feature or Refactoring work that ends at Opening a PR, and for documents.

## Doors

- The register enforces poteto-mode's "Always pause". "Going to bed" opens no door, and a denied call in an autonomous run is reported, never routed around.
- Start the register from `doors.example.json` beside this skill. It asks before `gh pr merge` or `origin pr merge` (with or without `--auto`) and before force-push. Unattended Autopilot runs set both to deny.

## Corrections

- When the user runs `correct`, the correction still becomes a check that goes red on the mistake, built through `correct` instead of correction-to-check.
- Where `correct`'s rule table exists in the instruction file, update the row's enforcer instead of deleting the line.
