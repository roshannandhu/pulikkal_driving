# Stage F18 · fixes

Findings from `frontend-F18-isolation-and-money-reviewer.md` and `frontend-F18-code-reviewer.md` closed by `mobile-builder`.

- [x] F18-M-01 · `apps/mobile/app/(staff)/(tabs)/payments.tsx` (`handleOpenRemindAll`) and `apps/mobile/app/(staff)/groups/[id].tsx` (`handleOpenSendInvites`): wrapped `dry_run: true` calls to `EP-PAY-08` and `EP-GRP-08` with `sendWithActionKey()` so both `Idem` endpoints always send `Idempotency-Key` (matching the web app and `docs/05` §1; without it, the real API idempotency middleware returns `400 VALIDATION`).
- [x] F18-M-02 · `apps/mobile/app/(staff)/(tabs)/index.tsx` (`openAlert`) and `apps/mobile/app/(staff)/(tabs)/students.tsx`: `NO_INSTRUCTOR` now opens `MOB-STUDENTS` with `instructor_id=none` and `WA_INVALID_NUMBERS` opens `MOB-STUDENTS` with `wa=invalid`, with clearable filter chips on `MOB-STUDENTS` (`docs/10` §6 `MOB-HOME` Actions).
- [x] F18-TEST-01 · Added `apps/mobile/src/lib/online.test.ts` per `D-079` and `F18-S02` acceptance (`onlineState` offline/online transition, `SERVICE_LIMIT`, `lastUpdatedAt`).

## Owner device script sheet

`docs/reports/frontend-F18-qa-tester.md` is still blank (no phone check has been run yet). Per `F18-S02` rule 4, no owner-sheet failures exist to fix yet, and step `F18-S02` stays unticked (`Waiting for the owner's sheet`).
