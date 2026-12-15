---
name: code-not-comments
description: Enforce code without comments with a check. Use when a repository has no comment check, a diff adds a comment, or a comment excuses a workaround or warns the next agent.
---

A rule against comments is itself a comment nobody enforces, so this skill installs a check. `check_comments.py` beside this file fails on every comment a change adds, in most common languages, and its message says which comments go and why.

1. Copy it into the repository where its checks live, such as `scripts/`. Done when it is committed.
2. Wire it into the command that runs on every change: the pre-commit hook runs `python3 scripts/check_comments.py`, which checks the staged lines, and CI runs it with `--base origin/main`. Done when both run it.
3. Prove it red: stage a line ending in a comment, see it fail, unstage it. Done when you saw the failure.

When it fails, do what its message says. Never reword a comment to get past it. A directive the repository needs gets `--allow REGEX` in the wiring, after the user's yes.
