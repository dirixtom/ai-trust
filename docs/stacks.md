# Stacks

The core skills work with any [stack](concepts.md#stack), or none. For five stacks, an [add-on](concepts.md#add-on) places proof, the verifier, doors and checks in that stack's own steps. Each add-on is a plugin `ai-trust-<id>` in `stacks/<id>/`, with one skill and, beside it, a starter register `doors.example.json`, so the register ships wherever the skill does. `stacks/stacks.json` holds each stack's name, homepage, plugin ids and detection signatures.

## Detection

The [installer](installer.md) finds a stack when one of its signature paths exists, or when two of its signature skills are installed. It looks up to seven levels deep for folders that hold a `SKILL.md`, under these folders:

- `~/.claude/skills`, `~/.claude/plugins`, `~/.agents/skills`, `~/.codex/skills`, `~/.copilot` and `~/.gemini`
- `.claude/skills` and `.agents/skills` in the current project

`--stack <id>` adds an add-on that was not detected, and `--no-stacks` skips detection.

| Stack | Add-on | Signature skills, two needed | Signature paths |
|---|---|---|---|
| [Matt Pocock's skills](https://github.com/mattpocock/skills) | `ai-trust-mattpocock` | `wayfinder`, `to-tickets`, `implement-spec`, `grill-with-docs`, `setup-matt-pocock-skills` | |
| [superpowers](https://github.com/obra/superpowers) | `ai-trust-superpowers` | `using-superpowers`, `subagent-driven-development`, `finishing-a-development-branch`, `verification-before-completion`, `diagnosing-superpowers` | |
| [gstack](https://github.com/garrytan/gstack) | `ai-trust-gstack` | `office-hours`, `autoplan`, `plan-ceo-review`, `plan-eng-review`, `qa-only`, `gstack-ship`, `careful`, `freeze`, `unfreeze` | `~/.claude/skills/gstack/setup`, `~/.claude/skills/gstack/careful/bin/check-careful.sh`, `~/gstack/setup` |
| [Addy Osmani's agent-skills](https://github.com/addyosmani/agent-skills) | `ai-trust-agent-skills` | `using-agent-skills`, `doubt-driven-development`, `constraint-driven-development`, `incremental-implementation`, `browser-testing-with-devtools` | |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) | `ai-trust-pstack` | `poteto-mode`, `poteto-help`, `setup-pstack`, `principle-laziness-protocol`, `principle-never-block-on-the-human` | |

## Matt Pocock's skills

- Planning: inside a wayfinder map and in the grilling, prototype, to-spec and to-tickets skills, no proof list and no feature map. A product rule goes to the ticket.
- Building: in `implement`, or an implementer subagent under `implement-spec`, proof starts from the ticket's acceptance criteria and the spec's testing decisions. Feature names follow `GLOSSARY.md`.
- Verifying: one fresh verifier on the whole spec, after `code-review` on the integration branch and before the PR is marked ready. Implementer subagents never run it.
- Corrections: the `## Agent skills` block and `docs/agents/` stay. A check from `retro` still goes through the prove-red step.

| Starter door | Matches | Action |
|---|---|---|
| Mark a PR ready for review | `gh pr ready` | ask |
| Merge a PR | `gh pr merge` | deny |
| Force-push | `git push --force` or `-f` | deny |

## superpowers

- Planning: no proof list or feature map during brainstorming and writing-plans. At the writing-plans handoff, the plan gets a Proof section, approved with the plan.
- Building: each feature map edit folds into the plan task that changes the feature. proof-of-done's shown and not shown report is the final claim before finishing-a-development-branch.
- Verifying: the controller runs the fresh verifier after the final whole-branch review. Implementers and reviewers never do.
- Corrections: a finding class that recurs across plan tasks goes through correction-to-check.

| Starter door | Matches | Action |
|---|---|---|
| Force-push | `git push --force` or `-f` | deny |
| Delete an unmerged branch | `git branch -D` | deny |
| Force-remove a worktree | `git worktree remove --force` | deny |
| Push a branch | `git push` | ask |
| Merge into the base branch | `git merge` | ask |

The asks on push and merge keep the finishing-a-development-branch menu working.

## gstack

- Planning: office-hours, autoplan and the plan reviews get nothing from ai-trust.
- Building: proof starts from the test plan `/plan-eng-review` writes to `~/.gstack/projects/<slug>/`.
- Verifying: `/review` does not replace the fresh verifier. It runs after `/qa` and before `/gstack-ship`, and may use `/qa-only`, never `/qa`, which edits and commits.
- Doors: careful and guard stay for the shell; the register adds what they leave open. `git push` and `gh pr create` stay unregistered so `/gstack-ship` can finish. Unattended runs set every door to deny.
- Corrections: new checks go into the `gstack:verify:` line or `## Health Stack`. gstack's CLAUDE.md sections stay.

| Starter door | Matches | Action |
|---|---|---|
| Send a message | MCP tools that send or post mail, messages or email | deny |
| Merge a PR | `gh pr merge` | ask |
| Deploy to production | `fly deploy`, `vercel --prod` | ask |
| Destroy infra | `tofu` or `terraform destroy` | deny |

## Addy Osmani's agent-skills

- Planning: no proof list or feature map during `/spec`, `/plan`, interview-me and idea-refine.
- Building: proof starts from the task's Acceptance criteria and Verification lines in `tasks/todo.md`. `/test` red-then-green output is bug-fix proof; browser-testing-with-devtools screenshots and console are UI proof.
- Verifying: one fresh verifier per spec, after `/review` and before `/ship` gives GO. doubt-driven-development does not replace it.
- Doors: the spec's Boundaries move into the register, "Never" as deny and "Ask first" as ask.
- Corrections: each new check is wired into `check:fast` or `check:task` and gets its `CONSTRAINTS.md` row.

| Starter door | Matches | Action |
|---|---|---|
| Discard uncommitted work | `git reset --hard` | ask |
| Push a release tag | `git push --tags` or a version tag | ask |
| Roll back production | `git revert` chained with `git push` | ask |

## pstack

- Planning: pstack's planning skills and playbooks get nothing from ai-trust.
- Building: inside poteto-mode, the playbook's evidence is the proof list, reported in poteto-mode's reply. When pstack's verify features folder exists, it is the feature map, kept through maintain-verification-skill, and each feature in it still has a check that runs.
- Verifying: in the Shipping and Autopilot playbooks, the playbook's non-author verdict counts as the fresh verifier. Feature and Refactoring work that opens a PR, and documents, get the fresh verifier.
- Doors: the register enforces poteto-mode's "Always pause". Unattended Autopilot runs set every door to deny.
- Corrections: when you run `correct`, the correction still becomes a check that goes red on the mistake, built through `correct` instead of correction-to-check, and `correct`'s rule table is updated instead of a line being deleted.

| Starter door | Matches | Action |
|---|---|---|
| Merge a PR | `gh pr merge` or `origin pr merge` | ask |
| Force-push | `git push --force` or `-f` | ask |
| Send a customer message | MCP tools that send or post mail, messages or email | deny |

## Using a starter register

Copy `doors.example.json` from beside the add-on skill, `stacks/<id>/skills/ai-trust-<id>/` in this repository, to `.claude/one-way-doors.json` in your project, or merge its doors into the register you have. `npx github:dirixtom/ai-trust repo` does this for every add-on it includes when the repository has no register. When it has one, `repo` prints the path of each included add-on's starter file to merge. Format and testing: [one-way doors](one-way-doors.md).
