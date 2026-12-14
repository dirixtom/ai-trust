---
name: one-way-doors
description: Register and hard-block one-way doors (send, delete, pay, publish, deploy). Use when setting up or changing what an agent can reach: customers, money, production, unattended runs.
---

The plugin hook enforces every `one-way-doors.json` it finds in these folders:

- `.claude/` or `.agents/` in each folder from the working folder up to the repository root, so a monorepo package adds doors to the root's. With a project variable, also each folder from it up to the repository root.
- `~/.claude/` or `~/.agents/`, for doors that hold everywhere, such as email and chat sends.

Add every tool that sends, deletes, pays, publishes, activates or overwrites production:

```json
{"doors": [{"name": "Destroy infra", "tool": "Bash", "match": "\\b(tofu|terraform)\\s+destroy\\b", "action": "deny", "instead": "tofu plan"}]}
```

`tool` matches the whole tool name (`mcp__.*__send_mail`). For `Bash`, `match` is searched in the command. For other tools it is searched in the input as JSON with sorted keys and `"key": "value"` spacing, so an MCP call that sets a status to active matches `"match": "\"status\": \"active\""`. `action` is `deny` or `ask`, and unattended runs use `deny`. Leave drafts, clones and plans open.

| Host | `deny` | `ask` |
|---|---|---|
| Claude Code | Blocks | Asks the user |
| Copilot CLI | Blocks | Asks the user, denies in autopilot and the cloud agent |
| Codex | Blocks | Denies and tells the agent to hand the step to the user |
| OpenCode | Blocks | Denies and tells the agent to hand the step to the user |
| Pi | Blocks | Asks the user, denies when Pi has no UI |

The hook runs on these five hosts, and on Cursor in a repository whose `.claude/settings.json` wires it. On Codex it runs only after the user trusts it in `/hooks`. On Antigravity, Gemini CLI and the Claude apps nothing enforces the register, so tell the user which steps are doors and stop before each one. A broken register blocks every tool except file reads and edits, skills and subagents, so fix it first.

Each door is done when a sample call piped to `hooks/guard_one_way_doors.py` exits 2 for `deny`, or prints `ask` for `ask`, and its reversible sibling, such as `tofu plan` or a draft, passes with no output. A credential that cannot do the action is the stronger block.
