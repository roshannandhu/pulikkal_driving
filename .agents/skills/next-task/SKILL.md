---
name: next-task
description: Pick the next unfinished task from docs/14-build-plan.md, hand it to its owner agent, check the result and tick it. Use when asked what to build next or to continue the build.
---

# Next task

Run as the `orchestrator` (brief: `docs/agents/orchestrator.md`).

1. Read `docs/14-build-plan.md` and the newest files in `docs/reports/`.
2. State in two lines: current phase, tasks ticked, tasks left in the phase.
3. While the frontend-first track is open (`docs/14-build-plan.md` section 16): the next task is the next unfinished stage there. Run it with its prompt in `frontend-prompt.md` and skip the rest of this step. From stage F07 the stages are run in small steps instead (D-069): the next step is the first unticked line of `docs/reports/frontend-steps.md`, and its card is in Part B of `frontend-prompt.md`. Otherwise find the first unticked task whose "depends on" tasks are all ticked. If none is available because of a missing owner input (account, number, name, decision), say exactly what is needed and stop.
4. If the previous phase has an open `must fix` finding, that fix is the next task. Do not start the new phase.
5. Write the hand-off (format in `docs/agents/README.md` section 4), copying "read first", "produces" and "acceptance" from the plan row.
6. Start the task's owner agent with the hand-off. For one task use the `build-task` skill.
7. When the report comes back, compare it with the acceptance line:
   - evidence present and passing → tick the box in `docs/14-build-plan.md` and add the date (in the frontend-first track: `[m]` or `[x]`, as `docs/17-frontend-first.md` section 5 says);
   - anything missing → return the task to the same agent with the exact gap;
   - `blocked` → design question to `architect`; work needed in another folder → that folder's owner.
8. If this was the last task of the phase, run the `phase-gate` skill.
9. Tell the user in one or two sentences what was completed and what is next.

Never tick a task on a builder's word alone. Never skip a task because a later one looks easier.
