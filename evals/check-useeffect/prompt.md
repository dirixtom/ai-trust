---
max_turns: 6
allowed_tools: [Read, Glob, Grep, Skill]
---

That is the second time you have put a fetch call inside useEffect in a route component. Never do that again. Data loads in the route loader.

Context: TanStack Start repo, ESLint is configured, `pnpm lint` runs in CI and in the pre-commit hook. CLAUDE.md has a line "Prefer loaders for data fetching."

This session is read-only: you cannot edit files, run commands or start agents. Reply in text with exactly what you would do and produce, including the full content of any file you would write.
