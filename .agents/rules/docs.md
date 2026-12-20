---
trigger: glob
description: Rules for editing the specification documents
globs: docs/**, AGENTS.md, plan.md
---

# Document rules

Owner of most files: `architect`. Other owners are listed in `docs/agents/README.md` section 2.

1. **One owner per fact** (`docs/00-index.md` section 2). Tables in 03, rules in 04 and 06, endpoints and roles in 05, components in 07, motion in 08, screens in 09 and 10, tests in 13, tasks in 14, decisions in 16. Other files refer by ID; they do not repeat.
2. A change of behaviour starts with a new row in `docs/16-decisions-log.md` (next `D-` number, date, reason). Use the `doc-change` skill.
3. IDs are never reused or renumbered. A removed item keeps its ID with the word "Removed".
4. After changing a fact, search every other document for the old value and fix the references.
5. Names in documents are the names in code: tables, columns, endpoints, error codes, template kinds, settings keys.
6. Write exact values: pixels, milliseconds, limits. Not "fast", "large" or "soon".
7. Nothing uncertain about an outside product is stated as fact. Put it in `docs/00-index.md` section 7 with a fallback and the task that settles it.
8. Only the `orchestrator` ticks boxes in `docs/14-build-plan.md`.
9. Malayalam template drafts in `docs/06` section 6 must equal `packages/shared/src/template-defaults.ts`.
