---
description: Run one step of the frontend build. Type /step next, or /step F08-S03
agent: build
---

Run ONE step of the frontend build of this repository, then stop.

Step asked for: `$ARGUMENTS`

`frontend-prompt.md` is very long. Do not read it from top to bottom. Read only the three parts named below. Find each part by searching the file for its marker line with your own search tool (the `rg` command is not installed on this computer), then read from that line to its END line.

1. Find your step. If the step asked for is `next` or nothing, open `docs/reports/frontend-steps.md`: your step is the first line that starts with `- [ ]`. If any line above it starts with `- [!]`, do not work: tell the user that step is blocked and print its line.
2. Read the rules: in `frontend-prompt.md`, from the line `<!-- RULES -->` to the line `<!-- END RULES -->`. Every rule applies to you.
3. Read your step card: from `<!-- STEP <step ID> -->` to `<!-- END STEP <step ID> -->`, for example `<!-- STEP F08-S03 -->`.
4. Read the recipe your card names: from `<!-- RECIPE <name> -->` to `<!-- END RECIPE <name> -->`, for example `<!-- RECIPE R-SCREEN -->`. Do its numbered points in order.
5. Do the step. Build only what the card asks for.
6. Finish as rule 20 says: run the commands, tick the step in `docs/reports/frontend-steps.md`, commit, and print the step report.

One step, then stop. Never start the following step.
