# One-way doors

The [guard](concepts.md#guard) blocks or pauses the [one-way doors](concepts.md#one-way-door) you list in a [register](concepts.md#register). This page covers the register format, where the guard looks, what each host does, and how to test a door.

## Register format

```json
{
  "doors": [
    { "name": "Send email", "tool": "mcp__.*__send_mail",
      "instead": "Save a draft and give me the link." },
    { "name": "Activate automation", "tool": "mcp__.*__setAutomationStatus",
      "match": "\"status\": \"active\"", "action": "ask" },
    { "name": "Destroy infra", "tool": "Bash",
      "match": "\\b(tofu|terraform)\\s+destroy\\b", "action": "deny",
      "instead": "Run tofu plan -destroy and show the plan." }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | What the agent and you see in the message |
| `tool` | yes | Python regex that must match the whole tool name, such as `Bash` or `mcp__.*__send_mail` |
| `match` | no | Python regex searched in the input. For `Bash` it is the command. For any other tool it is the tool input as JSON with sorted keys and a space after each colon and comma, so a field reads `"status": "active"`. Without `match`, every call to the tool is a door |
| `action` | no | `deny`, the default, or `ask` |
| `instead` | no | The reversible step to take in its place, added to the message |

When several doors match one call, a `deny` wins over an `ask`. A denied call tells the agent to stop, give you the exact step, and not route around the door with a script, another tool or a rephrased command.

Register every tool that sends, deletes, pays, publishes, activates or overwrites production. Leave drafts, clones and plans open. In runs with nobody watching, set every door to `deny`, because an `ask` there has nobody to answer it. A credential that cannot take the action at all is a stronger block than any door.

## More examples

Doors from real projects. Copy the ones that match the tools you use.

```json
{
  "doors": [
    { "name": "Force-push", "tool": "Bash",
      "match": "\\bgit\\s+push\\b[^;&|]*\\s(--force|--force-with-lease|-f)\\b", "action": "deny",
      "instead": "Push to a new branch and open a pull request." },
    { "name": "Publish a package", "tool": "Bash",
      "match": "\\b(npm|pnpm)\\s+publish\\b(?![^;&|]*--dry-run)", "action": "deny",
      "instead": "Run npm publish --dry-run and show the file list." },
    { "name": "Drop or wipe data", "tool": "Bash",
      "match": "(?i)\\b(drop\\s+(table|database|schema)|truncate\\s+table)\\b", "action": "deny",
      "instead": "Write the SQL to a migration file and show it to me." },
    { "name": "Delete cluster resources", "tool": "Bash",
      "match": "\\bkubectl\\s+(?![^;&|]*--dry-run)[^;&|]*\\b(delete|drain|scale)\\b", "action": "ask",
      "instead": "Run the same command with --dry-run=server and show the output." },
    { "name": "Wipe a bucket", "tool": "Bash",
      "match": "\\baws\\s+s3\\s+(?![^;&|]*--dryrun)(rm\\b[^;&|]*--recursive|sync\\b[^;&|]*--delete)\\b", "action": "deny",
      "instead": "Add --dryrun and show what would be removed." },
    { "name": "Move money", "tool": "mcp__.*stripe.*__create_(refund|payout|payment_intent|invoice)",
      "instead": "List the amount, customer and reason, and let me run it." },
    { "name": "Bulk CRM write", "tool": "mcp__.*__salesforce_(update|create)_bulk",
      "action": "ask" }
  ]
}
```

| Door | Fires on | Passes |
|---|---|---|
| Force-push | `git push --force origin main`, `git push -f` | `git push origin feat/x` |
| Publish a package | `npm publish`, `pnpm publish --access public` | `npm publish --dry-run` |
| Drop or wipe data | `psql -c 'DROP TABLE users'`, `truncate table events` | `select * from drop_log` |
| Delete cluster resources | `kubectl delete pod api-0`, `kubectl scale deploy/api --replicas=0` | `kubectl get pods`, `kubectl delete pod api-0 --dry-run=server` |
| Wipe a bucket | `aws s3 rm s3://b --recursive`, `aws s3 sync . s3://b --delete` | the same with `--dryrun`, `aws s3 ls` |
| Move money | `mcp__stripe__create_refund` | `mcp__stripe__list_charges` |
| Bulk CRM write | `mcp__fabric__salesforce_update_bulk` | `mcp__fabric__salesforce_update` |

A negative lookahead such as `(?![^;&|]*--dry-run)` keeps the dry-run sibling open. `[^;&|]*` stops the match at the next command in a chain, so `npm publish --dry-run && npm publish` still fires. `(?i)` makes SQL keywords match in any case.

## Locations and lookup

The guard reads every `one-way-doors.json` it finds in these folders and combines their doors:

| Folder | For |
|---|---|
| `~/.claude/` and `~/.agents/` | Doors that hold in every project, such as email and chat sends |
| `.claude/` and `.agents/` in each project folder | That project's doors |

The project folders are every folder from the session's working folder up to the repository root, the first folder with `.git`, or up to the filesystem root outside a repository. So a register in the repository root works from any subfolder, and in a monorepo a package's register adds doors to the root's. When the host sets `CLAUDE_PROJECT_DIR`, the folders from it up to its repository root or the filesystem root count too, so a session started in a subfolder still gets the root's doors. A register both walks reach loads once.

## Per-host behaviour

| Host | Guard runs | `deny` | `ask` |
|---|---|---|---|
| Claude Code | With the plugin, or a bootstrapped repository | Blocks | Asks you |
| Copilot CLI | With the plugin, or a bootstrapped repository | Blocks | Asks you; denies in autopilot and the cloud agent |
| Codex | After you trust the hook in `/hooks` | Blocks | Denies, and tells the agent to hand the step to you |
| OpenCode | With the installer's plugin, or a bootstrapped repository | Blocks | Denies, and tells the agent to hand the step to you |
| Pi | With the Pi package, or a bootstrapped repository | Blocks | Asks you; denies when Pi has no UI |
| Cursor | In a bootstrapped repository, through `.claude/settings.json` | Blocks | Not checked yet |
| Antigravity | No | | |
| Gemini CLI | No | | |
| Claude apps | No | | |

A deny exits 2 with the reason on stderr, which blocks on every host that runs the guard, and prints a JSON decision that Copilot CLI and the OpenCode and Pi plugins read beside it. An ask is answered in each host's own JSON shape. More per host: [hosts](hosts.md).

## A broken register

A register is broken when it is not valid JSON, its `doors` is not a list of objects, a door has no `name` or `tool`, an `action` is other than `deny` or `ask`, or a regex does not compile. The message names the broken file. Skipping it would open every door it lists, so the guard denies every tool except these, which cannot act on the outside world: `Read`, `Edit`, `Write`, `Glob`, `Grep`, `apply_patch`, `Skill`, `Agent`, `Task` and `AskUserQuestion`. The agent can still read and repair the register, load skills and start subagents. A subagent's own tool calls still pass through the guard.

If the guard file itself is missing, as after a half-removed plugin, the hook lets every tool through rather than blocking all of them.

## Testing a door

A door is done when it fires and its reversible sibling passes. Pipe a sample call to the guard from the project folder. The guard is `.agents/hooks/guard_one_way_doors.py` in a bootstrapped repository, and `hooks/guard_one_way_doors.py` in the plugin folder or a clone of ai-trust.

```bash
GUARD=.agents/hooks/guard_one_way_doors.py
echo '{"tool_name": "Bash", "tool_input": {"command": "tofu destroy"}}' | python3 "$GUARD"; echo "exit $?"
```

The `deny` door prints its reason and `exit 2`. Then the sibling:

```bash
echo '{"tool_name": "Bash", "tool_input": {"command": "tofu plan -destroy"}}' | python3 "$GUARD"; echo "exit $?"
```

It prints nothing and `exit 0`. An `ask` door prints JSON with `"permissionDecision": "ask"` and exits 0. Add `"turn_id": "test"` to the sample to see the Codex answer, `"timestamp": 0` to see the Copilot CLI one, or `"host": "opencode"` to see the OpenCode one. Pi reads the Claude Code shape.

## Starter registers

- `npx github:dirixtom/ai-trust repo` writes `.claude/one-way-doors.json` when the repository has no register. It denies `tofu` or `terraform destroy`, and every MCP tool whose name ends in `send_`, `forward_` or `schedule_` followed by `mail`, `message`, `email` or `draft`, such as `outlook_send_draft`, `outlook_forward_mail`, `slack_schedule_message` and `slack_send_message`. Draft tools such as `slack_send_message_draft` and `outlook_create_draft` stay open, as does a send tool named any other way, so add those yourself. It also holds the starter doors of each add-on it includes. [Installer](installer.md#repo).
- Each [add-on](concepts.md#add-on) ships `doors.example.json` beside its skill, with the one-way steps of its stack. [Stacks](stacks.md).
- The `one-way-doors` skill walks the agent through building and testing the register for the tools it can reach.
