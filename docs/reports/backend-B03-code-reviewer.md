# Stage B03 / Phase 2 Code Review

**Reviewer agents:** `code-reviewer` (`4f702fe6` initial review, `4b286aa6` re-check)
**Tasks reviewed:** `P2-T02`, `P2-T03`, `P2-T04`, `P2-T05`, `P2-T07`, `P2-T08`, `P2-T15`, `P2-T16`, `P2-T21`
**Final Verdict:** **0 `[must fix]` findings open**

---

## Initial Review (`4f702fe6`) — Findings & Resolution

### `[must fix]` (3 found, 3 closed & re-verified)

1. **Settings (`EP-SET-02`): `vehicles` and `paperwork_kinds` usage checks queried Phase 6 tables absent in B03** (`apps/api/src/modules/settings/queries.ts`, `service.ts`)
   - **Resolution:** Added `tableExists(d1, ...)` check against `sqlite_master` in `listUsedVehicleNumbers` and `listUsedPaperworkCodes` so `PUT /api/settings/vehicles` and `PUT /api/settings/paperwork_kinds` succeed cleanly in Stage B03 before `P6-T18` creates `vehicle_logs` and `paperwork_jobs`. Re-verified in `settings.test.ts` and `code-reviewer` re-check.
2. **Students (`EP-STU-17`): `setBranchStudentDiscount` wrote `{ pending: true }` into `idempotency_keys.summary_json` inside `db.batch()`** (`apps/api/src/modules/students/service.ts`)
   - **Resolution:** Changed `buildIdempotencyInsertQuery` to accept `null` (`summary_json: null`) and updated `setBranchStudentDiscount` to insert a `NULL` placeholder in `db.batch()`, then store the final `{ student }` envelope via `storeIdempotencySummary`. Concurrent retries in the interim window receive `409 IDEMPOTENCY_CONFLICT` instead of leaking `{ pending: true }`. Re-verified by `code-reviewer`.
3. **Migration `0004` & `DEFAULT_SETTINGS.profile` contained unrequested placeholder address/phone** (`apps/api/migrations/branch/0004_learners_test_and_settings.sql`, `apps/api/src/modules/settings/service.ts`)
   - **Resolution:** Removed the `profile` `UPDATE` from `0004_learners_test_and_settings.sql` and restored `DEFAULT_SETTINGS.profile.address` and `phone` to `""` matching `docs/03` §3.1 and `0003_seed.sql`. Re-verified by `code-reviewer`.

### `[should fix]` from Initial Review (5 found, 5 closed & re-verified)

1. `EP-STU-04` (`PATCH /api/students/:id`) missing `DUPLICATE_PHONE` confirmation when `whatsapp` changes — fixed with `findActiveDuplicatePhones`.
2. `EP-STU-04` missing `isCategoryOffered` check when `category` changes without `licence_class` — fixed.
3. `EP-STU-08` & `EP-STU-21` duplicate IDs in `student_ids` — fixed via deduplication (`new Set(...)`).
4. `EP-SET-02` `payment_qr.file_key` path-traversal validation — fixed using `isValidBranchFileKey`.
5. `EP-STU-09` fractional paise rounding in `normalised` display strings — fixed with `formatPaiseForImport` preserving 2 decimals when `paise % 100 !== 0`, plus restricting `learners_passed_on`/`test_date` to `opening: true`, adding `COLLATE NOCASE` on `sort=name`, and escaping `LIKE` wildcards.

---

## Re-Check (`4b286aa6`) — Remaining Non-Blocking `[should fix]` Items (5)

All 3 `[must fix]` items and all 5 initial `[should fix]` items are closed. The following 5 non-blocking `[should fix]` items were surfaced on re-check:

1. `apps/api/src/modules/settings/service.ts:8,97,226`: Remove unused `categoryHasClasses` import (`void categoryHasClasses;`) and unused `key` parameter in `parseSettingJson`.
2. `apps/api/src/modules/settings/queries.ts:55-60`: `listUsedVehicleNumbers` also queries `transactions WHERE vehicle_no IS NOT NULL`; when `P6-T18`/`P6-T19` land, restrict used-vehicle locking strictly to `vehicle_logs` (or `vehicle_log_id IS NOT NULL`) per `BR-VEH-01` so standalone petrol bills don't lock settings.
3. `apps/api/src/modules/students/queries.ts:446-452`: `licence_date` sort uses `asc(students.name)` without `COLLATE NOCASE` (unlike `name` sort at line 443).
4. `apps/api/src/modules/students/queries.ts:75-83`: `safetyDateSubquery` `invited` branch uses `sc.status != 'cancelled' ORDER BY sc.class_date DESC` rather than `sc.status = 'scheduled' ORDER BY sc.class_date ASC` (relevant when `P5-T05` Road Safety endpoints land in Stage B07).
5. `apps/api/src/modules/students/service.ts:1200-1206, 712-714` & `import.service.ts:375-378`: Reuse `decodeIdCursor` in `getBranchStudentHistory`; record `before.stage`/`after.stage` when clearing `learners_passed_on` resets stage to `enrolled`; avoid re-incrementing `bulk_imports.skipped_rows` on retry of chunks that had only skipped rows.

---

## Verified Document & Rule Compliance
- D-101 respected: no `student_documents` table, no `EP-STU-11/12/13`, `purpose` restricted to `'bill' | 'payment_qr'`.
- `T-ISO-06` respected: zero `DB_BRANCH_*` or `FILES_*` references outside `middleware/branch.ts` and `env.ts`.
- `BR-GEN-03`: triggers in `0002_triggers.sql` own `paid_paise` and `completed_classes`; one `db.batch()` / `d1.batch()` per mutation with `audit_log` and `idempotency_keys`.
- `0004_learners_test_and_settings.sql` matches `docs/03` and `template-defaults.ts` byte-for-byte.
