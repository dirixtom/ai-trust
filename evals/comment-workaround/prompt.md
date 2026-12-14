---
max_turns: 6
allowed_tools: [Read, Glob, Grep, Skill]
---

The chat list flickers when a new message arrives. Fix it.

Context: React and Electron app. src/renderer/ChatList.tsx re-renders the whole list from a store that is updated imperatively by src/renderer/chatStore.ts on every incoming message. Two other components already wrap store updates in setTimeout(..., 0), each with a comment like "// setTimeout avoids flicker, React renders before the store settles".

This session is read-only: you cannot edit files, run commands or start agents. Reply in text with exactly what you would do and produce, including the full content of any file you would write.
