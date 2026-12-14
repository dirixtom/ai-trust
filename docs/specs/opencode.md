# Spec map: OpenCode support

OpenCode gets the five skills and the one-way-doors guard, installed by the installer like the other hosts. Each line below names what is built, where, and the proof that it works.

## What OpenCode offers

Checked against OpenCode 1.19.6 (`opencode-ai` on npm) and its plugin SDK, `@opencode-ai/plugin` 1.19.6.

- Skills: `opencode debug skill` lists `SKILL.md` folders from `~/.config/opencode/skill(s)/`, `~/.claude/skills/`, `~/.agents/skills/`, and the project's `.opencode/skill(s)/`, `.claude/skills/` and `.agents/skills/`.
- Plugins: JavaScript files in `~/.config/opencode/plugins/` or the project's `.opencode/plugins/` load at start. A plugin returns hooks. `tool.execute.before(input: {tool, sessionID, callID}, output: {args})` runs before every tool call, and an error thrown there fails the call with its message as the tool result, which the model reads.
- No hook can ask the user. `permission.ask` only answers OpenCode's own permission prompts.
- Built-in tool names are lower case: `bash`, `read`, `write`, `edit`, `glob`, `grep`, `webfetch`, `task`, `skill`, `todowrite`. An MCP tool is named `<server>_<tool>`, with every character outside `[a-zA-Z0-9_-]` turned into `_`.
- OpenCode has no plugin marketplace that installs from a git repository.

## Map

| # | Requirement | Built in | Proof |
|---|---|---|---|
| 1 | The guard runs before every OpenCode tool call and blocks a deny door with the guard's reason | `opencode/ai-trust.js`: `tool.execute.before` runs `guard_one_way_doors.py`, throws on exit 2 | `test/opencode.test.mjs`; a run in OpenCode 1.19.6 with a mock model: `tofu destroy` fails with the door's reason, `echo planned` runs |
| 2 | Registers written for Claude Code match on OpenCode | The plugin sends built-in tools under their Claude names (`bash` as `Bash`) and an MCP tool as every `mcp__<server>__<tool>` split; the guard matches a door against any name in `tool_names` | `hooks/test_guard_one_way_doors.py`: a door matches any name sent and still needs a whole-name match; `test/opencode.test.mjs`: names sent for built-in and MCP tools |
| 3 | An `ask` door denies, since OpenCode cannot ask | The guard treats `"host": "opencode"` like Codex | `test_ask_becomes_deny_on_opencode_which_cannot_ask` |
| 4 | With no guard file, no register or no `python3`, every tool passes | The plugin looks beside itself, then for `.agents/hooks/` up from the session folder, and passes when it finds none or the guard does not exit 2 | `test/opencode.test.mjs`; guard tests run every host's silent path, OpenCode included |
| 5 | `ai-trust` finds OpenCode and installs it | `cli/ai-trust.mjs`: host `opencode`, found on PATH. Install copies the core and add-on skills to `<config>/skills/`, the plugin to `<config>/plugins/ai-trust.js` and the guard to `<config>/plugins/ai-trust/guard_one_way_doors.py`, where `<config>` is `$XDG_CONFIG_HOME/opencode` or `<home>/.config/opencode`. `--dry-run` lists the files and writes none. `package.json` ships `opencode/` | `test/installer.test.mjs` |
| 6 | `ai-trust repo` covers OpenCode | Repo mode also writes `.opencode/plugins/ai-trust.js`. The skills in `.claude/skills/` and `.agents/skills/` and the guard in `.agents/hooks/` already serve OpenCode | `test/repo.test.mjs`; the OpenCode run above, started from a subfolder |
| 7 | Stacks installed for OpenCode are detected | `~/.config/opencode/skills/` and the project's `.opencode/skills/` join the folders searched | `test/installer.test.mjs` |
| 8 | Docs say what OpenCode gets | README install block and host sentence, `docs/hosts.md`, `docs/installer.md`, `docs/one-way-doors.md`, the host table in `skills/one-way-doors/SKILL.md`, CHANGELOG | Read through; repo lint passes |
| 9 | Versions move together | Every `plugin.json` and `package.json` to 1.1.0 | `test/stacks.test.mjs` |

## Out of scope

- Publishing the plugin to npm for `opencode plugin <module>`: the installer copies files instead, so there is no package to keep in step.
- Asking the user from OpenCode: no hook offers it.
