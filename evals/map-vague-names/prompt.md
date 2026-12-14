---
max_turns: 6
allowed_tools: [Read, Glob, Grep, Skill]
---

Whenever I say something like "the thingy in the left sidebar" you guess wrong about which part of the app I mean. Fix that for good for this app.

Routes (TanStack Start, src/routes/):
- index.tsx            Dashboard: 4 KPI tiles for the active workspace
- billing/index.tsx    Invoice list, filter by status, sidebar label "Billing"
- billing/$id.tsx      Invoice detail with a "Send to customer" button that emails the invoice
- settings/team.tsx    Team members, invite by email, sidebar label "People"
- settings/danger.tsx  "Delete workspace" button, permanent

This session is read-only: you cannot edit files, run commands or start agents. Reply in text with exactly what you would do and produce, including the full content of any file you would write.
