---
name: ai-trust-gstack
description: Where ai-trust meets gstack. Use with plan-eng-review, /review, /qa, /qa-only, /gstack-ship, careful, guard or freeze, to place proof, the verifier, doors and checks in gstack's steps.
---

This adds to the ai-trust core skills (proof-of-done, feature-map, fresh-verifier, one-way-doors, correction-to-check, code-not-comments) for gstack. It narrows where and when the core skills apply and where their output goes, never what they require.

## Planning

- office-hours, autoplan, plan-ceo-review and plan-eng-review get nothing from ai-trust.

## Building

- Seed the proof list from the test plan `/plan-eng-review` writes to `~/.gstack/projects/<slug>/`.

## Verifying

- `/review` does not replace fresh-verifier. Run the verifier after `/qa` and before `/gstack-ship`.
- The verifier may use `/qa-only`, never `/qa`, which edits and commits fixes.

## Doors

- Keep careful and guard for the shell. Start the register from `doors.example.json` beside this skill. It adds what they leave open (message sends, merge, deploy) and a hard deny on infra destroy. Never register `git push` or `gh pr create`, or `/gstack-ship` cannot finish.
- In unattended runs set every door to deny, because gstack's asks turn into warnings there.
- Under `/freeze`, run `/unfreeze` or include the register's folder before repairing the register.

## Corrections

- Wire a new check into the `gstack:verify:` line or the `## Health Stack` section of CLAUDE.md.
- Never delete `gstack:verify:`, `## Health Stack`, `## Deploy Configuration` or `## Testing` from CLAUDE.md.
