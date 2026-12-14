# Concepts

Each term ai-trust uses is defined here once. The other docs link to these definitions.

## The work

### Planning and shipping

Planning decides what to build: questions, research, specs, tickets, plans. Shipping changes what users get: code, config, data, docs, a deliverable. The skills stay quiet while you plan, because a decision is resolved, not proven. A product rule stated while planning goes to the plan, not to a [check](#check). The skills engage when work changes what ships.

### Unit of shipped work

The whole result that goes out together: one spec with all its tickets, or one pull request. A [fresh verifier](#fresh-verifier) runs once per unit, after review and before the work is called done.

## Rule 1: done means proven

### Proof

The task-specific evidence the agent will show to call the work done, listed before the first edit: the page as it renders, the values it returns, the input it rejects. For a ticket, each acceptance criterion becomes a line of proof. The agent gets proof by using the running thing as a user, and traces report numbers to their source rows. A green test suite alone is not proof. Skill: `proof-of-done`.

### Shown and not shown

The two states of each line of proof in the final report. Shown means the evidence was seen and is quoted. Not shown means it was not seen, for any reason. The report lists not shown first, so a gap is never buried under the successes.

## Rule 2: use it like a real user

### Feature map

`docs/FEATURE_MAP.md`: one entry per route or nav item, written from the user's side. Each entry has the names the user says for it, how to reach it, a check with an observable result, and any [one-way door](#one-way-door) a tester must stop short of. The map changes in the same commit as the feature. When you name part of the app vaguely, the agent resolves the name against the map. Skill: `feature-map`.

## Rule 3: the builder does not grade

### Fresh verifier

A subagent that did not build the work and is not a fork of the agent that did. Its brief holds the ask, how to open the result and the [proof](#proof) list, and leaves out the builder's reasoning and changes. It uses the product as a user, tries to break it, quotes evidence and changes nothing. For a document, it flags claims without backing and numbers that do not trace or agree. When the host offers a choice, it runs on a strong model other than the builder's, and its report names the model. With one model, a fresh context is enough, and the report says so. Skill: `fresh-verifier`.

## Rule 4: stop at one-way doors

### One-way door

An action that cannot be undone: a sent email or chat message, a deleted record, an activated campaign, a payment, a production deploy, `terraform destroy`. A two-way door, like a bad paragraph or a wrong commit on a branch, gets fixed afterwards and stays open. Skill: `one-way-doors`.

### Register

A JSON file, `one-way-doors.json`, that lists your one-way doors: which tool, which input, and whether the [guard](#guard) denies it or asks you. ai-trust never guesses which tools are dangerous. It reads only the registers it finds. Format and lookup: [one-way doors](one-way-doors.md).

### Guard

The hook that runs before every tool call on hosts with hooks and enforces the [registers](#register). With no register it prints nothing and lets every tool through. Code: `hooks/guard_one_way_doors.py`.

## Rule 5: corrections become checks

### Correction

You telling the agent it worked the wrong way, for the second time, or a "never" or "always" rule about how it works. A correction is about how the agent works on what ships. A rule about the product is a decision for the plan.

### Check

A deterministic test of a [correction](#correction): a type, lint rule, test, hook or CI script that fails on the whole class of mistake, with a message that says what to do instead. It counts once you have seen it fail on the reintroduced mistake, and it runs on every change. It replaces the instruction-file line that stated the rule. Skill: `correction-to-check`.

## Rule 6: say it in code, not in a comment

### Comment

Prose in code for the next reader. It goes stale, people skip it, and nothing enforces it. A comment that explains a workaround lets the next agent copy the workaround as the pattern. The agent writes none: it says the point in a name, a type or a test, fixes the cause a comment would excuse, or turns a warning into a [check](#check). It keeps only links to an outside spec or bug, license headers and directives the tooling reads. Skill: `code-not-comments`.

## Packaging

### Host

The program the agent runs in: Claude Code, Codex, Copilot CLI, Cursor, OpenCode, Pi, Antigravity, Gemini CLI or the Claude apps. What each host gets: [hosts](hosts.md).

### Stack

A set of skills that runs your workflow from plan to ship, installed beside ai-trust. ai-trust works without one.

### Add-on

A plugin `ai-trust-<id>` for one [stack](#stack). It holds one skill that places proof, the verifier, doors and checks in that stack's own steps, and a starter register for that stack's one-way steps. It narrows where and when the core skills apply and where their output goes, never what they require. List: [stacks](stacks.md).

## When each skill engages

| Stage | What runs |
|---|---|
| Planning | Nothing from ai-trust |
| Changing what ships | `proof-of-done` lists proof first and reports against it. `feature-map` when the app has no map, or a feature changes. `code-not-comments` on each comment the change would add |
| Finishing a unit of shipped work | `fresh-verifier`, once, after review |
| Any session | The guard, when a register exists. `correction-to-check` on a repeated correction |

The skills fire on their descriptions, so no command is needed. To make proof certain in one repository, add one line to its instruction file: `Building a ticket: use the proof-of-done skill.`

## Left out on purpose

- Formal verification and property-based UI testing. Add them per project when a state machine or an algorithm earns them.
- A release loop that fuzzes the build and merges its own fixes. Automate the loop once the checks exist.
- A second-model reviewer to install. `fresh-verifier` picks a different model when the host offers one, and installs nothing.
