# Contributing

No build, no dependencies. Python 3.9 and Node 18+, standard library only.

## Issues

Agents are welcome to help, but you post the issue, so you own it:

- One problem per issue. Several findings from one session are several issues, or none.
- Short. If it does not fit on one screen, cut it.
- Repro first. The steps that show the problem come before any analysis.
- No pasted specs. No full proposals, plans, or rewritten SKILL.md files. Describe the problem; the fix is ours to design.

## Pull requests

The same holds for a pull request, plus:

- Green checks. Run these before you open it, and never commit a failing test:
  ```bash
  python3 -m unittest discover -s hooks -p 'test_*.py'
  node --test
  claude plugin validate . && for d in stacks/*/; do claude plugin validate "$d"; done
  ```
- Test first. A change to hook behaviour starts with a failing test in `hooks/test_guard_one_way_doors.py`.
- Silent hook. With no register the guard prints nothing and exits 0. No output or non-stdlib import on that path.
- Python 3.9. The `/usr/bin/python3` macOS ships.
- Standalone skills. No skill names or needs anything outside this repo; an add-on names only its own stack. Each step ends on a completion criterion, one meaning lives in one place.
- One version. Bump `version` in every `plugin.json` and `package.json` together, and add a line to [CHANGELOG.md](CHANGELOG.md).
- No personal settings. Root `CLAUDE.md`, `CLAUDE.local.md` and `.claude/` stay out.

## Layout

| Path | Holds |
|---|---|
| `skills/` | The five core skills |
| `hooks/` | The guard, `hooks.json` and their tests |
| `stacks/<id>/` | One add-on per stack, listed in `stacks/stacks.json` |
| `cli/` | The installer |
| `opencode/`, `pi/` | The OpenCode plugin and Pi extension that run the guard |
| `.claude-plugin/`, `.cursor-plugin/`, `plugin.json` | Manifests for Claude Code, Cursor and Antigravity |
| `test/` | Node tests |
| `evals/` | Eval cases, see [docs/evals.md](docs/evals.md) |
| `docs/` | User docs and spec maps |
| `assets/` | Icon and diagrams, drawn by `make_workflow.py` |
