---
name: build-task
description: Build one task from docs/14-build-plan.md end to end as its owner agent - read the referenced documents, implement, test, self-check, report. Use with a task ID such as P3-T05.
---

# Build one task

Input: a task ID. Run as the agent named in the task's "owner" column.

1. **Read.** Your brief in `docs/agents/<agent>.md`, `AGENTS.md`, the task row, and every section listed under "read first". Do not start from memory of an earlier task.
2. **Check prerequisites.** Do the things you depend on exist (shared schema, client function, permission row, table, component)? If something in another agent's folder is missing, stop and report `blocked` with the exact need.
3. **Plan in five lines.** Files you will create or change, all inside the folders you own.
4. **Tests first** where the acceptance line names test IDs: write them, see them fail.
5. **Implement** the smallest change that meets the documents. Names exactly as in `docs/03`, `docs/05`, `docs/06`, `docs/07`.
6. **Run** your tests, then lint and type-check for the workspace. For API endpoints also run `T-ISO` and `T-ROLE`. For screens, open the screen as each allowed role at 360 and 1280 px. While the frontend-first track is open the app runs on the mock API (`pnpm dev:mock`, `docs/17-frontend-first.md`), and every failure text of the screen is seen with the mock controls.
7. **Self-check** against your brief's hard rules, one by one. Fix what fails.
8. **Report** in the format of `docs/agents/README.md` section 4. Under "Verified" write only what you actually ran or saw. Under "Not verified" write the rest.

If the documents are silent or disagree, stop at that point and report `blocked` with the question. Do not choose for yourself and do not edit the documents unless you are the `architect`.
