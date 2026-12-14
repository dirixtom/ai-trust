# Changelog

All notable changes to ai-trust are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

[1.0.1]: https://github.com/dirixtom/ai-trust/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/dirixtom/ai-trust/releases/tag/v1.0.0
