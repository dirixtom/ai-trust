# claude-config

My Claude Code settings for ai-trust: `CLAUDE.md` and `.claude/settings.json`. They stay off `main`, which ignores both, so they never reach a pull request. `CLAUDE.md` imports the repo rules from `CONTRIBUTING.md` on `main`.

Put them in a checkout of `main` or any branch, without staging them:

```bash
git fetch origin claude-config
git restore --source=FETCH_HEAD --worktree -- CLAUDE.md .claude/settings.json
```

Save a change back:

```bash
git worktree add ../ai-trust-claude-config claude-config
cp CLAUDE.md ../ai-trust-claude-config/
cp .claude/settings.json ../ai-trust-claude-config/.claude/
git -C ../ai-trust-claude-config commit -am "chore: update claude config"
git -C ../ai-trust-claude-config push origin claude-config
```
