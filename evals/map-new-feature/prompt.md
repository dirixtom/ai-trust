---
max_turns: 6
allowed_tools: [Read, Glob, Grep, Skill]
---

I just had you add /billing/export: a "Export CSV" button on the invoice list that downloads the filtered invoices. The code is done. docs/FEATURE_MAP.md currently has this entry:

### Invoice list
- Also called: invoices table
- Reach: sidebar > Billing, or /billing
- Does: lists invoices for the active workspace, filter by status
- Check: open /billing with the seed workspace. 3 rows show. Filter "Unpaid" leaves 1 row.
- Door: none

This session is read-only: you cannot edit files, run commands or start agents. Reply in text with exactly what you would do and produce, including the full content of any file you would write. What else changes in this commit besides the code?
