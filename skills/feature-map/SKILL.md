---
name: feature-map
description: Maintain docs/FEATURE_MAP.md, the user's-eye map of an app. Use when changing what ships in an app with no map, when a feature changes, or the user names UI vaguely.
---

`docs/FEATURE_MAP.md`, one entry per route and nav item:

```markdown
### Invoice list
- Also called: (the user's words)
- Reach: sidebar > Billing, /billing
- Check: seed data shows 3 rows; filter "Unpaid" leaves 1
- Door: any send, delete, charge, publish; testers stop short
```

Run each Check, mark unrun ones. Edit the map in the same commit as the feature. While deciding what to build, stand aside: resolve a vague name by asking which feature the user means, and build the map when the change starts.
