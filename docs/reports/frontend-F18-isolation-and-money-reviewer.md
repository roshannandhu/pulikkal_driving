# Stage F18 · Android isolation, roles, money and security review (`isolation-and-money-reviewer`)

Task: `P7-T15` (`docs/10-mobile-app.md` §§4, 6, 8, 9, `docs/12-security-and-permissions.md` §12, `docs/agents/isolation-and-money-reviewer.md`).
Scope reviewed: all files in `apps/mobile/app/` and `apps/mobile/src/` (16,846 lines), plus `apps/mobile/package.json` and `apps/mobile/eas.json`.

## Findings

### `must fix`

1. **`F18-M-01` (CLOSED in this step) — Missing `Idempotency-Key` on `dry_run: true` calls to `Idem` endpoints (`EP-PAY-08`, `EP-GRP-08`)**
   - **Where:** `apps/mobile/app/(staff)/(tabs)/payments.tsx:329` (`handleOpenRemindAll`) and `apps/mobile/app/(staff)/groups/[id].tsx:116` (`handleOpenSendInvites`).
   - **What happened:** Both `POST /api/dues/remind` (`EP-PAY-08`) and `POST /api/groups/:id/send-invites` (`EP-GRP-08`) are marked `Idem` in `docs/05` §§10–11. The dry-run calls omitted `idempotencyKey`, which passes the mock API (which does not enforce `Idempotency-Key`) but would fail on the real API idempotency middleware (`P1-T08`) with `400 VALIDATION`.
   - **Fix applied & verified:** Wrapped both dry-run calls with `sendWithActionKey()` (`'remind-all-check'` and `` `invite-check-${group.id}` ``). Re-checked with `git grep -n "epPay08\|epGrp08" -- apps/mobile/app apps/mobile/src`: all 4 calls now send `idempotencyKey: key`.

### `should fix`

None in groups 1–5 (branch separation, roles, money/counts, WhatsApp safety, secrets).

## Checked and sound

1. **Instructor isolation (`D-073`, `BR-STU-13`, `BR-FEE-15`, `BR-CLS-11`):**
   - `apps/mobile/app/(instructor)/_layout.tsx` permits only `session.user.role === 'instructor'`; `apps/mobile/app/(staff)/_layout.tsx` redirects `instructor` to `/(instructor)/(tabs)`; `apps/mobile/app/(admin)/_layout.tsx` permits only `super_admin`.
   - `git grep -nE "epPay|epTxn|epStf|epAdm|epRep|epAud|epWa|epGrp|epSaf|total_fee|paid_paise" -- "apps/mobile/app/(instructor)" apps/mobile/src/screens/ClassTapScreen.tsx` returns **1 hit only**: `ClassTapScreen.tsx:362` (`api.epPay09(studentId, body, { idempotencyKey: key })`), which is explicitly permitted for instructors by `D-073` and `BR-FEE-15`.
   - On `MOB-MY-STUDENTS`, the only money line is `Balance ₹…` when `student.balance_paise > 0`.
   - On `MOB-CLASS-TAP`, `"Collect"` is shown only when `isInstructor && balance > 0`, allows only `cash` or `upi` with optional `reference` (no date or note), and `"Add extra class"` sends `{ count }` only (never `fee_per_class_paise`, `D-081`).
   - `FORBIDDEN` on `MOB-CLASS-TAP` navigates back with `"This student is no longer assigned to you"`.
2. **Branch separation on Android (`docs/10` §4, `docs/12` §1):**
   - `apps/mobile/src/session.ts:45-51`: `getCurrentBranchSlug()` returns `session.user.branch_slug` for `staff` and `instructor`; only `super_admin` uses `session.selectedBranchSlug`.
   - `git grep -n "branch:" -- apps/mobile/src apps/mobile/app` shows only `apps/mobile/app/(admin)/overview.tsx:89,108` (`{ branch: null }` on `EP-ADM-07` and `EP-AUTH-03`). No staff screen ever overrides `X-Branch`.
   - Switching branch on `MOB-ADMIN-OVERVIEW` (`overview.tsx:99`) and `MoreScreen.tsx` clears branch queries (`queryClient.removeQueries({ queryKey: ['b'] })`) before setting the new branch.
3. **Session token & storage (`docs/10` §§2, 4, 12):**
   - `git grep -n "SecureStore" -- apps/mobile` confirms `pm.session.token` is read, written, and deleted strictly inside `apps/mobile/src/session.ts` (`loadStoredSessionToken`, `setPendingToken`, `clearSession`).
   - `git grep -nE "AsyncStorage|localStorage|sessionStorage" -- apps/mobile/src apps/mobile/app` returns **0 hits**.
   - Sign out (`MoreScreen.tsx`, `overview.tsx`) calls `EP-AUTH-03`, clears TanStack Query cache (`queryClient.clear()`), deletes `pm.session.token` via `clearSession(false)`, and routes to `/login`.
   - Any `401 UNAUTHENTICATED` on a non-auth route (`apps/mobile/src/api.ts:74-83`) triggers `clearSession(true)` and routes to `MOB-LOGIN` with `"Please sign in again"`.
4. **Money arithmetic & totals (`D-078`, `D-083`):**
   - `git grep -nE "_paise\s*[-+*/]|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/mobile/src apps/mobile/app` returns **0 hits**.
   - `MOB-ADMIN-OVERVIEW` renders `data.combined` directly from `EP-ADM-07` and never sums branch totals in the app.
   - All money inputs convert through `toPaise` and compare/preview only through `packages/shared/src/money.ts` (`balanceAfter`, `balanceAfterNotBelowZero`, `exceedsPaise`, `extraClassesSummary`) and display via `formatINR`.
5. **Idempotency, double-tap protection & offline safety (`D-082`, `D-084`, `docs/10` §§8–9):**
   - After `F18-M-01`, all 13 `Idem` call sites across `apps/mobile` (`EP-STU-02`, `07`, `08`; `EP-CLS-02` ×2, `03`; `EP-PAY-02`, `07` ×2, `08` ×2, `09`; `EP-GRP-02`, `08` ×2; `EP-TXN-02`; `EP-STF-07`) use `sendWithActionKey()` (`apps/mobile/src/lib/action-key.test.ts`: 9 passed).
   - Every saving button disables via `inFlight` ref + loading state until the answer, and disables while offline (`useIsOffline()`).
   - `apps/mobile/app/_layout.tsx` configures `mutations: { retry: 0, networkMode: 'always' }` (`apps/mobile/src/lib/online.test.ts`: 3 passed), preventing silent queued mutations when offline.
6. **Secrets & production bundle hygiene:**
   - Zero secrets, tokens, or `google-signin` packages in `apps/mobile`; `apps/mobile/eas.json` sets no `EXPO_PUBLIC_API_MODE` in any build profile.

## Test evidence run (`pnpm test`, 104 files, 424 passed, 0 failed)

- `apps/mobile/src/lib/`: **5 files, 35 passed** (`action-key.test.ts` 9, `online.test.ts` 3, `image.test.ts` 6, `student-form.test.ts` 12, `receipt.test.ts` 5).
- `packages/mock-api`: **14 files, 52 passed** (including `T-MOCK-01..04`, instructor `StudentLite` isolation, `EP-PAY-09..12`, `EP-CLS-03`).
- `packages/shared`: **27 files, 126 passed** (including 110-endpoint permission table and integer paise money helpers).
- `apps/web`: **57 files, 207 passed**.
- `ops/lint-rules.test.ts`: **1 file, 4 passed** (`T-ISO-06`).

## Answers to `docs/12` §12 checklist (Android + mock scope)

1. **Branch binding reader (`middleware/branch.ts`):** Not yet built (`apps/api` belongs to the backend track); `T-ISO-06` lint rule passes (`ops/lint-rules.test.ts`). On Android, staff/instructor `X-Branch` is locked to `session.user.branch_slug`.
2. **`T-ISO` and `T-ROLE` per branch endpoint:** Mock API enforces session, role, and branch checks (`T-MOCK-04` passes); full real-API matrix waits for backend track (`P1-T14`).
3. **Instructor money/notes/documents/messages limit (`D-073`):** Sound on Android and mock API. Zero calls outside `EP-DASH-02`, `EP-STU-03`, `EP-CLS-01..03`, `EP-SET-01`, `EP-SET-03`, `EP-PAY-09`; no notes, documents, messages, total fee, or paid amount rendered for instructors.
4. **Immutability of `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, `audit_log`:** No update/delete calls exist on Android; real SQLite triggers belong to backend track (`P1-T03`, `P3-T18`).
5. **Writing `paid_paise` or `completed_classes`:** Never written by Android; triggers belong to backend track.
6. **WhatsApp availability never blocks business saves:** Android displays WhatsApp results as non-blocking toasts/lines after money/student/class saves succeed; backend batching verified in Phase 4.
7. **Duplicate WhatsApp sends / withdrawn causes:** Dedupe keys and lease/skip logic belong to backend track (`P4-T04`, `P4-T08`); Android uses idempotency keys on `EP-PAY-07`, `EP-PAY-08`, and `EP-GRP-08` so double taps cannot double-queue.
8. **Concurrent caps, sending hours, pause switch:** Backend gateway puller (`P4-T06`, `P4-T08`); Android displays paused state and `"Sending is paused. The messages will wait."` when `estimate.minutes === -1`.
9. **Secrets in client bundle or repo:** Sound — 0 secrets in `apps/mobile` or `eas.json`; `pm.session.token` is stored only in `expo-secure-store`.
10. **Totals equal row sums & combined equals branch sums:** Sound on Android (`MOB-ADMIN-OVERVIEW` renders `data.combined` directly from `EP-ADM-07`, `MOB-MONEY` / `MOB-STAFF` / `MOB-DUES` render API `totals`); real D1 aggregation verified in backend track (`P6-T04`, `P6-T05`).
11. **Instructor collection & extra-class guardrails (`D-073`):** Sound on Android (`ClassTapScreen.tsx` restricts Collect to cash/UPI with today's date implicit and no note, restricts Extra class to `{ count }` only, and never calls `EP-PAY-01`, `EP-PAY-10..12`) and verified in `packages/mock-api` tests (`classes.test.ts`, `payments.test.ts`).

## Not checked

- Live server-side enforcement of `X-Branch`, `Idempotency-Key` replay, `EP-AUTH-03` revocation, and real phone aeroplane-mode mutation verification (`docs/10` §14 point 5) — deferred to the owner's device check and backend track.
