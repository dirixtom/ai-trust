---
name: fresh-verifier
description: Independent check by a subagent that did not build the work. Use once per unit of shipped work (a spec, a PR) after review, before calling it done, and when asked to check your own work.
---

Run once per unit of shipped work, after any review and before the work is called done. For a spec, the brief carries every ticket's acceptance criteria.

Dispatch a **fresh** subagent that did not build this, never a fork. You are not fresh for your own work. If you can choose the subagent's model, choose a strong model other than the one that built the work, and name it in the report. With one model available, a fresh context is enough; the report says so. A verifier run through an outside command-line tool needs the user's consent each run.

Brief: the ask, how to open it, the proof list. Omit your reasoning and changes. It uses the product as a user, tries to break it everywhere, quotes evidence and changes nothing. For a document it flags unbacked claims and numbers that do not trace or agree. Verify findings before acting and report dismissed ones.
