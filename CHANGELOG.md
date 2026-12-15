# Changelog

All notable changes to ai-trust are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.0] - 2026-12-15

### Added

- `code-not-comments` skill with `check_comments.py`, a standard-library check that fails on every comment a change adds, staged or since a base ref, and says which comments go and why. Links, license headers and tooling directives pass, and `--allow` adds a repository's own. It sits on the Build step of the workflow diagram, and `docs/concepts.md` gains Rule 6.

## [1.3.4] - 2026-12-15

### Removed

- `evals/` and `docs/evals.md`. The skills were tested with fixture repositories and additional evals that verify the actual outputs. `evals/` is now gitignored.

## [1.3.3] - 2026-12-14

### Added

- More register examples in `docs/one-way-doors.md`: force-push, package publish, dropping tables, `kubectl` deletes, bucket wipes, Stripe payments and bulk Salesforce writes, each with what fires and what passes.

## [1.3.2] - 2026-12-14

### Changed

- Node 22 or later, since Node 18 reached end of life. CI tests on Node 22 and 26 and uses the latest major of each action.

## [1.3.1] - 2026-12-14

### Changed

- `CONTRIBUTING.md` is shorter and adds rules for issues: one problem each, short, repro first, no pasted specs.

## [1.3.0] - 2026-12-14

### Added

- Pi support. The repository is a Pi package: `pi install git:github.com/dirixtom/ai-trust` installs the five skills and `pi/ai-trust.js`, an extension that runs the guard on every tool call. An `ask` door shows Pi's confirm dialog, and blocks when Pi has no UI.
- Cursor support. `.cursor-plugin/plugin.json` describes the skills, and the installer copies it with the skills into `~/.cursor/plugins/local/ai-trust/`.
- Antigravity support. A root `plugin.json` lets `agy plugin install https://github.com/dirixtom/ai-trust` install the skills.
- The installer finds `cursor-agent` or `cursor`, `agy` and `pi`, and copies each add-on's skill for Pi and Antigravity. `ai-trust repo` also writes `.pi/extensions/ai-trust.js`.

### Changed

- The README names the skills as plain Agent Skills for any host that reads `SKILL.md`.

## [1.1.4] - 2026-12-14

### Removed

- The `authors` CI job and `.github/check-authors.sh`. The maintainer's environment now sets the commit author instead.

## [1.1.3] - 2026-12-14

### Added

- CI job `authors`: `.github/check-authors.sh` fails a pull request when a commit names Claude as author, committer or co-author, since a squash merge would list Claude as a contributor.

## [1.1.2] - 2026-12-14

### Changed

- The "Where it fits" diagram is animated: a purple spark eases along each wire in turn, from the three entry points through the steps to the pull request, and each step lights up as it arrives. The lanes curve into Build, skill steps are tinted, and only the joins carry arrows. Motion stops under reduced-motion settings. `assets/make_workflow.py` draws both themes.

## [1.1.1] - 2026-12-14

### Changed

- `CONTRIBUTING.md` holds the repository layout, the checks to run and the rules for a change. The maintainer's `CLAUDE.md` and `.claude/settings.json` left the repository, and `.gitignore` keeps `CLAUDE.md`, `CLAUDE.local.md` and `.claude/` at the root out.

## [1.1.0] - 2026-12-14

### Added

- OpenCode support. The installer finds `opencode` on PATH and copies the skills, each add-on's skill, the guard plugin `opencode/ai-trust.js` and the guard into `~/.config/opencode`. `repo` mode also writes `.opencode/plugins/ai-trust.js`. The plugin runs the guard before every tool call, sends built-in tools under Claude Code's names and MCP tools as every `mcp__<server>__<tool>` reading, and fails a denied call with the guard's reason. An `ask` door denies, since OpenCode cannot ask.
- The guard matches a door against any name in an event's `tool_names`, and treats `"host": "opencode"` like Codex.
- Spec map for OpenCode support in `docs/specs/opencode.md`.

## [1.0.1] - 2026-12-14

### Added

- README section "Where it fits": a light and dark diagram of where each skill and the guard act, in a session and in automated runs.

## [1.0.0] - 2026-12-14

### Added

- Five skills: proof-of-done, feature-map, fresh-verifier, one-way-doors and correction-to-check. Each stands alone, stands aside while planning, and names no outside skill, plugin or workflow.
- The PreToolUse guard `hooks/guard_one_way_doors.py`, which blocks or gates the tools listed in a one-way-doors register. It answers Claude Code, Codex and Copilot CLI in their own format, and an `ask` door denies on Codex, which cannot ask.
- Registers in `.claude/` and `.agents/`, in the home folder and the project. The guard reads every register from the working folder up to the repository root, so it works from any subfolder and a monorepo package adds doors to the root's. A broken register leaves file reads and edits, `apply_patch`, skills and subagents open, so the agent can repair it.
- Installer, run with `npx github:dirixtom/ai-trust` or `pnpm dlx github:dirixtom/ai-trust`. It finds Claude Code, Codex, Copilot CLI and Gemini CLI, detects skill stacks, prints each command, then installs the core and the matching add-ons. Modes `install`, `detect`, `repo` and `claude-apps`; flags `--dry-run`, `--host`, `--stack`, `--no-stacks`, `--json` and `--home`.
- Add-on plugins for five skill stacks, each with one skill and a starter door register. `stacks/stacks.json` catalogues their names, homepages and detection signatures.
- The marketplace `ai-trust` lists the core and the five add-ons.
- Eval suite: 10 cases, 52 criteria, judge model set by `JUDGE`.
- CI on every pull request: guard tests on Python 3.9 and 3.12, node tests on Node 18 and 22, and plugin validation for the core and each add-on.
- Repo lint: skill frontmatter, description length, em-dashes and outside stack names.
- Docs for concepts, one-way doors, hosts, stacks, the installer and evals, and the MIT license.

[1.1.0]: https://github.com/dirixtom/ai-trust/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/dirixtom/ai-trust/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/dirixtom/ai-trust/releases/tag/v1.0.0
