---
name: phase-gate
description: Run the end-of-phase checks - qa-tester, isolation-and-money-reviewer, code-reviewer and, for phases with screens, responsive-checker - then write the phase summary. Use when the last task of a phase is ticked or before a release.
---

# Phase gate

Run as the `orchestrator`.

1. Read the phase's gate row in `docs/14-build-plan.md` to see which checkers are required.
2. Start each required checker with: the phase number, the list of task IDs completed in the phase, and the folders changed. They may run in parallel; they are read-only apart from their own report file.
   - `qa-tester` → `docs/reports/phase-<N>-qa-tester.md`
   - `isolation-and-money-reviewer` → `docs/reports/phase-<N>-isolation-and-money-reviewer.md` (use the `review-isolation` skill)
   - `code-reviewer` → `docs/reports/phase-<N>-code-reviewer.md`
   - `responsive-checker` → `docs/reports/phase-<N>-responsive-checker.md` (use the `check-responsive` skill)
3. Collect every finding marked `must fix`. Create a fix task for each, owned by the agent whose folder contains the defect, and run them with `build-task`.
4. After the fixes, re-run only the checker that raised each finding, on that finding.
5. Write `docs/reports/phase-<N>-summary.md`:
   - tasks completed;
   - test counts from `qa-tester`;
   - findings: fixed, open `should fix`, none open `must fix`;
   - usage against the free limits (from `devops-release`, when the phase deployed anything);
   - what could not be checked, and why;
   - what the owner must supply or decide before the next phase.
6. The phase is closed only when no `must fix` remains. Say so plainly to the user, or say what is still open.
