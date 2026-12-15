# ai-trust

A set of agent skills and one hook I use to keep coding agents honest about when work is done. The skills ask the agent to agree on proof before it edits, check the result the way a user would, and hand it to a second agent that did not build it. The hook stops actions you list as irreversible, such as sends, deletes, payments and deploys.

The skills are plain `SKILL.md` folders, so any agent that reads Agent Skills can use them: Claude Code, Codex, Cursor, Copilot CLI, OpenCode, Pi, Antigravity, Gemini CLI and the Claude apps among them. The hook runs wherever the host lets a plugin stop a tool call.

## Skills

| Skill | What it does |
|---|---|
| `proof-of-done` | Lists the proof before the first edit, then reports each line as shown or not shown |
| `feature-map` | Keeps `docs/FEATURE_MAP.md`, one name per feature and a check run through the app's own interface |
| `fresh-verifier` | A subagent that did not build the work uses it and tries to break it, on a different model when the host allows |
| `one-way-doors` | Sets up the register of actions the hook blocks or holds for approval |
| `correction-to-check` | Turns a repeated correction into a lint rule, test or hook, seen failing first |
| `code-not-comments` | Installs a check that fails on every comment a change adds, with a message that says which go and why |

The skills stay out of the way while you plan and only kick in once work changes what ships. [docs/concepts.md](docs/concepts.md) defines the terms.

## Where it fits

A session with an agent, an automated run and a correction all lead into the same steps, and the guard covers each of them. A correction becomes a lint rule, test or hook, which then runs in every build. ai-trust stops at the pull request, and a person resolves it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/workflow-dark.svg">
  <img alt="Three flows join into one. Session with agent: plan, define proof. Automated agent: ticket or trigger, define proof. Feedback: correction or review comment, make it a check. All three lead into build without comments, use as a user, fresh check and open PR, framed by the one-way-doors guard. A dashed arrow leads to resolve PR, done by a person." src="assets/workflow-light.svg" width="100%">
</picture>

## Install

```bash
npx github:dirixtom/ai-trust
```

This also works with `pnpm dlx github:dirixtom/ai-trust`. The installer looks for Claude Code, Codex, Copilot CLI, Cursor, Gemini CLI, Antigravity, OpenCode and Pi on your PATH, prints each command and then runs it. Cursor and OpenCode have no install command for a plugin on GitHub, so for them it copies the files into their config folders. Pass `--dry-run` to see what it would do without running anything. You need Node 22 or later. See [docs/installer.md](docs/installer.md).

The hook needs a POSIX `sh` and `python3`. On Windows, use Git Bash or WSL.

To install by hand:

```bash
# Claude Code
claude plugin marketplace add dirixtom/ai-trust
claude plugin install ai-trust@ai-trust

# Codex: afterwards, trust the hook in /hooks or it will not run
codex plugin marketplace add dirixtom/ai-trust
codex plugin add ai-trust@ai-trust

# Copilot CLI
copilot plugin marketplace add dirixtom/ai-trust
copilot plugin install ai-trust@ai-trust

# Cursor, skills only: copies the plugin into ~/.cursor/plugins/local
npx github:dirixtom/ai-trust --host cursor

# OpenCode: copies the skills and the guard plugin into ~/.config/opencode
npx github:dirixtom/ai-trust --host opencode

# Pi: the skills and the guard extension
pi install git:github.com/dirixtom/ai-trust

# Antigravity, skills only
agy plugin install https://github.com/dirixtom/ai-trust

# Gemini CLI, skills only
gemini skills install https://github.com/dirixtom/ai-trust.git --path skills

# Claude apps: writes one ZIP per skill to ./ai-trust-skills, upload them under Customize > Skills
npx github:dirixtom/ai-trust claude-apps

# A single repository: copies the skills and the hook in, to commit
npx github:dirixtom/ai-trust repo
```

Codex, OpenCode and Copilot's autopilot can't pause to ask you, so an `ask` door denies there instead. [docs/hosts.md](docs/hosts.md) lists the differences between hosts.

## One-way doors

List irreversible actions in `.claude/one-way-doors.json`:

```json
{
  "doors": [
    { "name": "Send email", "tool": "mcp__.*__send_mail",
      "instead": "Save a draft and give me the link." },
    { "name": "Destroy infra", "tool": "Bash",
      "match": "\\b(tofu|terraform)\\s+destroy\\b", "action": "ask" }
  ]
}
```

With this register a send is blocked and the agent gets told to save a draft instead. `tofu destroy` waits for your approval, and `tofu plan` runs as usual. With no register, the hook does nothing. See [docs/one-way-doors.md](docs/one-way-doors.md).

## Works with your stack

There is a small add-on for each of these skill sets. It points the core skills at the stack's own plan, review and ship steps.

| Stack | Add-on |
|---|---|
| [Matt Pocock's skills](https://github.com/mattpocock/skills) | `ai-trust-mattpocock` |
| [superpowers](https://github.com/obra/superpowers) | `ai-trust-superpowers` |
| [gstack](https://github.com/garrytan/gstack) | `ai-trust-gstack` |
| [Addy Osmani's agent-skills](https://github.com/addyosmani/agent-skills) | `ai-trust-agent-skills` |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) | `ai-trust-pstack` |

If the installer finds one of these stacks, it adds the matching add-on. You don't need a stack to use the core skills. See [docs/stacks.md](docs/stacks.md).

## Docs

- [Concepts](docs/concepts.md)
- [One-way doors](docs/one-way-doors.md)
- [Hosts](docs/hosts.md)
- [Stacks](docs/stacks.md)
- [Installer](docs/installer.md)
- [Evals](docs/evals.md)
- [Changelog](CHANGELOG.md)

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request. MIT licensed.
