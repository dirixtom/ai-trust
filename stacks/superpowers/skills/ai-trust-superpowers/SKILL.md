---
name: ai-trust-superpowers
description: Where ai-trust meets superpowers. Use with brainstorming, writing-plans, subagent-driven-development, executing-plans or finishing-a-development-branch, to place proof, the verifier and doors.
---

This adds to the ai-trust core skills (proof-of-done, feature-map, fresh-verifier, one-way-doors, correction-to-check, code-not-comments) for superpowers. It narrows where and when the core skills apply and where their output goes, never what they require.

## Planning

- During brainstorming and writing-plans, write no proof list and no feature map.
- At the writing-plans handoff, add a Proof section to the plan, so the proof is approved with the plan.

## Building

- Fold each `docs/FEATURE_MAP.md` edit into the plan task that changes the feature.
- verification-before-completion covers each step's claim. proof-of-done's shown and not shown report is the final claim before finishing-a-development-branch.

## Verifying

- After the final whole-branch review, the controller runs fresh-verifier. Implementers and reviewers never do, since their prompts forbid dispatching subagents.
- The verifier uses the product and does not read the diff, so the limit on re-reviews after a fix pass does not cover it.

## Doors

- Start the register from `doors.example.json` beside this skill. It denies force-push, `git branch -D` and forced worktree removal, and asks on plain push and merge, so the finishing-a-development-branch menu still works.

## Corrections

- A finding class that recurs across plan tasks, or a second correction of the same kind, goes through correction-to-check.
