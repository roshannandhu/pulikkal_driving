# Stage B07 Responsive & Real-API Web Check Report

**Stage:** B07 · Groups, Road Safety Class, reminders (`P5-T10..T14`, `P5-T18`, `P5-T20`)
**Status:** `pass` at `360`, `768`, and `1280` px against real API (`wrangler dev` + fake gateway)

## Verified Checks

- Ran `pnpm e2e -- e2e/real/phase-5.spec.ts` across `real-360`, `real-768`, and `real-1280`: **3 passed (0 failed)** in `55.5s`.
- Covered screens and flows against the live local Worker:
  - `P5-T10` & `P5-T18`: `SCR-GROUPS`, `SCR-GROUP-DETAIL` — create batch period without 120-day cap, male/female group status, source, To Add / Adding / In the group lists, "Save contacts", "Mark as added", "Send link", "Add on WhatsApp".
  - `P5-T11` & `P5-T20`: `SCR-STUDENTS`, `SCR-STUDENT-PROFILE`, `SCR-MY-STUDENTS` — bulk/single learner's test pass dialog showing target group, placement step result, and `EP-STU-21` test-date updates.
  - `P5-T12`: `SCR-SAFETY`, `SCR-SAFETY-DETAIL` — schedule class, edit with notify, attendance marking, cancel, create next class.
  - `P5-T13`: `SCR-DUES`, `SCR-WA-SETTINGS`, `SCR-ADMIN-WA` — single & bulk balance reminder dry run + estimate, "Direct adds a day" & "Test reminders" settings persistence.
  - `P5-T14`: `SCR-WA-LOG` — announcement dry-run preview & group post selector for `ready` groups.
- **Note:** `1920 px` full Phase 5 visual capture waits for `P5-GATE` alongside the owner's real-phone tests. Zero layout overflows or console/page errors observed at `360`, `768`, and `1280` px.
