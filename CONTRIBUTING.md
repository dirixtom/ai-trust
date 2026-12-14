# Contributing

ai-trust has no build and no dependencies. `package.json` only names the Node 18+ installer and its `node --test` script, and both use the standard library alone.

## Layout

| Path | What lives there |
|---|---|
| `skills/` | The five core skills, one `SKILL.md` each |
| `hooks/` | The PreToolUse guard `guard_one_way_doors.py`, its `hooks.json` and its tests |
| `stacks/<id>/` | One add-on plugin per skill stack, catalogued in `stacks/stacks.json` |
| `cli/` | The installer, run with `npx github:dirixtom/ai-trust` |
| `opencode/` | The OpenCode plugin that runs the guard |
| `pi/` | The Pi extension that runs the guard, named in `package.json` under `pi` |
| `.claude-plugin/` | The core plugin manifest and the marketplace |
| `.cursor-plugin/`, `plugin.json` | The Cursor and Antigravity manifests |
| `test/` | Node tests for the installer, the add-ons and repo lint |
| `evals/` | Eval cases and graders, see [docs/evals.md](docs/evals.md) |
| `docs/` | User docs, and spec maps under `docs/specs/` |
| `assets/` | Icon, README diagrams and `make_workflow.py`, which draws them |

## Checking a change

Run all three before any pull request, and never commit failing tests:

```bash
python3 -m unittest discover -s hooks -p 'test_*.py'
```

```bash
node --test
```

```bash
claude plugin validate .
for d in stacks/*/; do claude plugin validate "$d"; done
```

CI runs the same checks on every pull request.

## Rules

- The hook runs before every tool call in every session that has the plugin. With no register it prints nothing and exits 0. Keep that path free of output and imports beyond the standard library.
- Target Python 3.9, the `/usr/bin/python3` macOS ships.
- A change to hook behaviour starts with a failing test in `hooks/test_guard_one_way_doors.py`.
- Skills stand alone: no skill, plugin or workflow outside this repo is named or required. An add-on skill names only its own stack. Each step ends on a completion criterion, and one meaning lives in one place.
- Bump `version` in every `plugin.json` (core and `stacks/*`) and in `package.json` together on every change, or installed copies stay on the old one. `test/stacks.test.mjs` keeps them equal. Record the change in [CHANGELOG.md](CHANGELOG.md).
- Personal agent settings stay out of the repository: `CLAUDE.md`, `CLAUDE.local.md` and `.claude/` at the root are ignored.
