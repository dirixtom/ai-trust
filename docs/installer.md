# Installer

`cli/ai-trust.mjs` is one Node script with no dependencies, for Node 22 or later. Run it from GitHub without installing it:

```bash
npx github:dirixtom/ai-trust [mode] [options]
pnpm dlx github:dirixtom/ai-trust [mode] [options]
```

`--help` prints the usage below.

## Modes

| Mode | What it does | Writes |
|---|---|---|
| `install`, the default | Finds the [hosts](hosts.md) on your PATH and the [stacks](stacks.md) in your skill folders, then installs the core plugin and the matching add-ons on each host | Nothing itself; each host's own commands write their plugin folders |
| `detect` | Prints the hosts and stacks found | Nothing |
| `repo [dir]` | Copies the skills and the guard into one repository and wires the hook. `dir` defaults to the current folder | The files listed [below](#repo) |
| `claude-apps [outdir]` | Builds one ZIP per skill for the Claude apps. `outdir` defaults to `./ai-trust-skills` | `<outdir>/<skill>.zip` |

### install

The installer looks for `claude`, `codex`, `copilot`, `cursor-agent` or `cursor`, `gemini`, `agy`, `opencode` and `pi` on your PATH. For each host it finds, it prints each command and then runs it:

| Host | Commands |
|---|---|
| Claude Code | `claude plugin marketplace add dirixtom/ai-trust`, then `claude plugin install <plugin>@ai-trust` for the core and each add-on |
| Codex | `codex plugin marketplace add dirixtom/ai-trust`, then `codex plugin add <plugin>@ai-trust` |
| Copilot CLI | `copilot plugin marketplace add dirixtom/ai-trust`, then `copilot plugin install <plugin>@ai-trust` |
| Cursor | No command: copies `.cursor-plugin/plugin.json` and the core and add-on skills to `~/.cursor/plugins/local/ai-trust/` |
| Gemini CLI | `gemini skills install https://github.com/dirixtom/ai-trust.git --path skills`, and `--path stacks/<id>/skills` per add-on |
| Antigravity | `agy plugin install https://github.com/dirixtom/ai-trust`, then copies each add-on's skill to `~/.gemini/config/skills/` |
| OpenCode | No command: copies the core and add-on skills to `~/.config/opencode/skills/`, the plugin to `~/.config/opencode/plugins/ai-trust.js` and the guard to `~/.config/opencode/plugins/ai-trust/guard_one_way_doors.py`. `XDG_CONFIG_HOME` moves `~/.config`, and `--home` moves `~` |
| Pi | `pi install git:github.com/dirixtom/ai-trust`, then copies each add-on's skill to `~/.pi/agent/skills/` |

A failing command is reported, that host writes no files, and the remaining hosts still run. After Codex it reminds you to trust the hook in `/hooks`; after Gemini, that Gemini gets skills only; after Cursor and OpenCode, that their files are copies to update by running the installer again.

### detect

Prints each host found with its path, and each stack found with its evidence: the signature paths and skills that matched. Detection rules: [stacks](stacks.md#detection).

### repo

For a team that wants ai-trust in one repository, without asking everyone to install plugins. It writes:

| Path | What |
|---|---|
| `.claude/skills/<skill>/` and `.agents/skills/<skill>/` | The five core skills and each included add-on's skill |
| `.agents/hooks/guard_one_way_doors.py` | The guard |
| `.claude/settings.json` | One `PreToolUse` entry for the guard, read by Claude Code and Copilot CLI |
| `.codex/hooks.json` | The same entry for Codex |
| `.opencode/plugins/ai-trust.js` | The OpenCode plugin, which finds the guard in `.agents/hooks/`. OpenCode reads the skills from `.claude/skills/` and `.agents/skills/` |
| `.pi/extensions/ai-trust.js` | The Pi extension, which finds the guard in `.agents/hooks/`. Pi loads it once you trust the project, and reads the skills from `.agents/skills/` |
| `.claude/one-way-doors.json` | A [starter register](one-way-doors.md#starter-registers), only when neither `.claude/` nor `.agents/` holds a register. When one does, it prints the path of each included add-on's `doors.example.json`, copied beside its skill, for you to merge |

The installer merges existing settings files and keeps every key and hook already there. A second run adds no duplicate entry, and updates an entry an earlier version wrote. The hook entry walks up from `CLAUDE_PROJECT_DIR`, or from the working folder when the host does not set it, to the nearest folder holding `.agents/hooks/guard_one_way_doors.py`. So it works from a subfolder on every host, including a Claude Code session started in one. It needs no git, and lets every tool through when no guard is found. The installer works out every file before it writes any, so a settings file that is not valid JSON, or whose `hooks` has an unexpected shape, stops the run with nothing written. Add-ons come from detection in your home folder and the repository, plus `--stack`. Commit the result, and Codex users trust the project hook in `/hooks`.

### claude-apps

Writes one ZIP per core skill, plus one per `--stack` add-on. Each ZIP holds one folder named after the skill, with every file of the skill unchanged. Detection does not run here, so only `--stack` adds an add-on. Upload each ZIP in Customize > Skills > + > Create skill > Upload a skill, with code execution on.

## Options

| Option | Effect |
|---|---|
| `--dry-run` | Print the commands or files, change nothing |
| `--host <id>` | Only this host; repeatable. Ids: `claude`, `codex`, `copilot`, `cursor`, `gemini`, `agy`, `opencode`, `pi` |
| `--stack <id>` | Add this stack's add-on even if not detected; repeatable. Ids: [stacks](stacks.md) |
| `--no-stacks` | Skip detection: the core and any `--stack` add-ons only |
| `--json` | Machine-readable output for `install` and `detect` |
| `--home <dir>` | Home folder to search for stacks and to copy files under. Default: `AI_TRUST_HOME`, else your home folder |
| `-h`, `--help` | Print the usage |

Options take `--name value` or `--name=value`.

With `--json`, `detect` prints `{ hosts, stacks }`. `install` prints `{ hosts, stacks, plan }`, plus `results` when it ran, on stdout, and its progress and each host command's output on stderr.

## Exit codes

| Code | When |
|---|---|
| 0 | The mode finished: every host installed, the plan printed, the files or ZIPs written |
| 1 | A usage error: unknown mode, option, host or stack, an option without a value, or an extra argument. The usage follows the error |
| 1 | `install` found no host on PATH, a `--host` named one that is not on PATH, or a host's command failed. The other hosts still ran |
| 1 | `repo` was given a path that is not a folder, or a settings file it cannot merge. Nothing was written |
