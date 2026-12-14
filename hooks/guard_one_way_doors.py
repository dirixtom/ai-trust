#!/usr/bin/env python3
"""PreToolUse hook: block or gate one-way doors.

Reads door definitions from one-way-doors.json in ~/.claude, ~/.agents and the
.claude and .agents folders of each project folder: every folder from cwd up to
the repository root (a .git) or the filesystem root, and with CLAUDE_PROJECT_DIR
set, every folder from it up to the same kind of boundary. Each register loads
once. With no register it prints
nothing and exits 0, so installing the plugin changes nothing until a register
exists.

Door shape:
  {"name": "Send email", "tool": "mcp__.*__send_mail", "match": "...",
   "action": "deny" | "ask", "instead": "Save a draft."}

"tool" is a regex that must match the whole tool name. "match" is optional: a
regex searched in the Bash command, or in the JSON of the input for other
tools. "action" defaults to "deny".

Hosts: Claude Code, Codex and Copilot CLI all send tool_name and tool_input, and
so does the OpenCode plugin (opencode/ai-trust.js), which adds "host": "opencode"
and "tool_names": every name the tool can match, since OpenCode names an MCP tool
<server>_<tool>. The Pi extension (pi/ai-trust.js) adds "host": "pi" and reads
the Claude Code shape. A deny exits 2 with the reason on stderr, which blocks on
every host. An ask is answered in the host's own JSON shape; Codex and OpenCode
cannot ask, so there it denies.
"""
import json
import os
import re
import sys

REGISTER_FOLDERS = (".claude", ".agents")
REGISTER_FILE = "one-way-doors.json"
# Tools that cannot act on the outside world, left open so a broken register can be
# repaired and skills can still load. A subagent's own tool calls still pass this guard.
REPAIR_TOOLS = {"Read", "Edit", "Write", "Glob", "Grep", "apply_patch",
                "Skill", "Agent", "Task", "AskUserQuestion"}


def host_of(event):
    if event.get("host") == "opencode":
        return "opencode"
    if "turn_id" in event:
        return "codex"
    if "timestamp" in event:
        return "copilot"
    return "claude"


def deny(reason):
    # Copilot reads this JSON beside exit 2; Claude Code and Codex read stderr.
    print(json.dumps({"permissionDecision": "deny", "permissionDecisionReason": reason}))
    print(reason, file=sys.stderr)
    sys.exit(2)


def ask(reason, host):
    if host in ("codex", "opencode"):
        deny(reason + " This host cannot ask for approval, so the door stays shut: "
                      "tell the user the exact step and let them take it.")
    if host == "copilot":
        print(json.dumps({"permissionDecision": "ask", "permissionDecisionReason": reason}))
    else:
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "ask",
            "permissionDecisionReason": reason,
        }}))
    sys.exit(0)


def walk_up(folder):
    """Every folder from folder up to and including the repository root (a .git)
    or the filesystem root."""
    roots, folder = [], os.path.realpath(folder)
    while True:
        roots.append(folder)
        parent = os.path.dirname(folder)
        if os.path.exists(os.path.join(folder, ".git")) or parent == folder:
            return roots
        folder = parent


def project_roots(event):
    """Folders whose registers apply: the walk up from cwd, plus the walk up from
    CLAUDE_PROJECT_DIR when set, which can be a subfolder of the repository."""
    roots = walk_up(event.get("cwd") or os.getcwd())
    project = os.environ.get("CLAUDE_PROJECT_DIR")
    if project:
        roots += walk_up(project)
    return roots


def register_paths(event):
    roots = [os.path.expanduser("~")] + project_roots(event)
    paths, seen = [], set()
    for root in roots:
        for folder in REGISTER_FOLDERS:
            path = os.path.join(root, folder, REGISTER_FILE)
            key = os.path.realpath(path)
            if key not in seen:
                seen.add(key)
                paths.append(path)
    return paths


def read_register(path):
    with open(path) as f:
        data = json.load(f)
    if not isinstance(data, dict) or not isinstance(data.get("doors"), list):
        raise ValueError('"doors" must be a list of objects')
    doors = []
    for door in data["doors"]:
        if not isinstance(door, dict):
            raise ValueError('"doors" must be a list of objects')
        for key in ("name", "tool"):
            if not isinstance(door.get(key), str) or not door[key]:
                raise ValueError("every door needs a %s" % key)
        action = door.get("action", "deny")
        if action not in ("deny", "ask"):
            raise ValueError("action must be deny or ask, got %r" % (action,))
        doors.append({
            "name": door["name"],
            "tool": re.compile(door["tool"]),
            "match": re.compile(door["match"]) if door.get("match") else None,
            "action": action,
            "instead": door.get("instead", ""),
        })
    return doors


def load_doors(paths):
    doors = []
    for path in paths:
        if not os.path.isfile(path):
            continue
        try:
            doors += read_register(path)
        except Exception as exc:
            raise ValueError("%s: %s" % (path, exc))
    return doors


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        sys.exit(0)

    tool = event.get("tool_name", "")
    names = event.get("tool_names")
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        names = []
    names = [tool] + names
    tool_input = event.get("tool_input")
    if not isinstance(tool_input, dict):
        tool_input = {}

    try:
        doors = load_doors(register_paths(event))
    except Exception as exc:  # a broken register must not fail open
        if tool in REPAIR_TOOLS:
            sys.exit(0)
        deny("A one-way-doors register is invalid (%s). Every tool except file reads and edits, "
             "skills and subagents is blocked until it is fixed." % exc)

    if tool == "Bash" and isinstance(tool_input.get("command"), str):
        haystack = tool_input["command"]
    else:
        haystack = json.dumps(tool_input, sort_keys=True)

    hits = [
        d for d in doors
        if any(d["tool"].fullmatch(n) for n in names) and (d["match"] is None or d["match"].search(haystack))
    ]
    if not hits:
        sys.exit(0)

    hit = next((d for d in hits if d["action"] == "deny"), hits[0])
    if hit["action"] == "deny":
        reason = ("One-way door: %s. This action cannot be undone, so it belongs to the user. "
                  "Stop, tell the user the exact step to take, and leave the door closed: "
                  "no script, alternate tool or rephrased command." % hit["name"])
    else:
        reason = "One-way door: %s. This action cannot be undone. Approve only after checking the target." % hit["name"]
    if hit["instead"]:
        reason += " Reversible alternative: " + hit["instead"]
    if hit["action"] == "deny":
        deny(reason)
    ask(reason, host_of(event))


if __name__ == "__main__":
    main()
