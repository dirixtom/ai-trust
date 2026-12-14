# Hosts

One plugin manifest, `.claude-plugin/plugin.json`, and one hook file, `hooks/hooks.json`, serve Claude Code, Codex and Copilot CLI. Gemini CLI and the Claude apps take the skills alone. The [installer](installer.md) runs the commands below for every host it finds.

| Host | Skills | Guard | `ask` door | Install |
|---|---|---|---|---|
| Claude Code | yes | yes | Asks you | Plugin |
| Codex | yes | After you trust it in `/hooks` | Denies | Plugin |
| Copilot CLI | yes | yes | Asks you; denies in autopilot and the cloud agent | Plugin |
| Gemini CLI | yes | no | | Skills folder |
| Claude apps | yes | no | | One ZIP per skill |

The hook commands, from the plugin and from a [bootstrapped repository](installer.md#repo), run in a POSIX `sh` and need `python3` on PATH. On Windows that means running the host from Git Bash or WSL.

## Claude Code

```bash
claude plugin marketplace add dirixtom/ai-trust
claude plugin install ai-trust@ai-trust
```

- Installs the five skills and the guard. Add-ons install the same way as `ai-trust-<id>@ai-trust`.
- The hook finds the guard through `CLAUDE_PLUGIN_ROOT`. The guard reads the registers from the working folder up to the repository root, and from `CLAUDE_PROJECT_DIR` up to its repository root, so a session started in a subfolder still gets the root's doors.
- `ask` shows you Claude Code's approval prompt.
- `claude plugin validate .` checks the manifest, skills and hook.

## Codex

```bash
codex plugin marketplace add dirixtom/ai-trust
codex plugin add ai-trust@ai-trust
```

- Codex reads the `.claude-plugin/` manifest when a plugin has no `.codex-plugin/` one, so the same plugin installs.
- Plugin hooks run only after you trust them. Open `/hooks` in Codex and trust ai-trust's hook; until then the guard is silent.
- The hook finds the guard through `PLUGIN_ROOT`. Codex sets no project variable, so the guard reads the registers from the working folder up to the repository root.
- Codex does not support an `ask` answer from a hook and lets the call through. So on Codex the guard turns an `ask` door into a deny and tells the agent to hand the step to you.
- Tool names are `Bash`, `apply_patch` and `mcp__<server>__<tool>`.

## Copilot CLI

```bash
copilot plugin marketplace add dirixtom/ai-trust
copilot plugin install ai-trust@ai-trust
```

- Copilot CLI reads `.claude-plugin/plugin.json` and `hooks/hooks.json`, and sends the guard Claude Code's tool names. The hook finds the guard through `COPILOT_PLUGIN_ROOT` when Copilot sets neither of the variables above.
- `ask` asks you, and becomes a deny in autopilot and the cloud agent.
- Copilot CLI also runs hooks from a repository's `.claude/settings.json`, which is how a [bootstrapped repository](installer.md#repo) reaches it.
- A hook that crashes or exits non-zero denies the call; one that times out lets it through.

## Gemini CLI

```bash
gemini skills install https://github.com/dirixtom/ai-trust.git --path skills
gemini skills install https://github.com/dirixtom/ai-trust.git --path stacks/<id>/skills
```

- The first command copies the five skills; the second adds an add-on's skill.
- No guard, because hooks on Gemini CLI are out of scope for 1.0. Keep one-way doors out of reach with credentials that cannot take them.
- Run the commands again to update.

## Claude apps

```bash
npx github:dirixtom/ai-trust claude-apps
```

- Writes one ZIP per skill to `./ai-trust-skills`. `--stack <id>` adds an add-on's skill.
- Upload each in Customize > Skills > + > Create skill > Upload a skill, with code execution on.
- No guard, because the apps run no hooks.
- Every skill description fits the apps' limit of 200 characters, so the ZIPs upload unchanged.
- Skills enabled in the app's settings also load in Claude Code for the same account.

## One repository, no plugins

`npx github:dirixtom/ai-trust repo` copies the skills and the guard into a repository and wires the guard into `.claude/settings.json` for Claude Code and Copilot CLI and `.codex/hooks.json` for Codex. Codex still asks you to trust the project hook in `/hooks`. Files written: [installer](installer.md#repo).
