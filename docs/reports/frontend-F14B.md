```text
Stage:            F14B
Result:           done
Tasks:            P3-T17 [x] 2026-12-21 · P3-T21 [m] 2026-12-21 · P3-T22 [m] 2026-12-21
Built:            D-073 instructor fee collection, cash hand-overs, extra classes, and branch UPI QR across @pulikkal/shared, @pulikkal/mock-api, and apps/web
Commands:         pnpm typecheck → clean · pnpm lint → clean · unit tests → 99 files, 370 passed, 0 failed (shared 27/116, mock-api 14/50, web 57/200, ops 1/4) · pnpm --filter @pulikkal/web build → pass (initial JS 239.6 kB gzip-9 ≤ 250 kB; T-MOCK-03 0 hits) · pnpm e2e:mock → 495 passed, 0 failed, 3 skipped
Seen in browser:  Playwright headless Chromium: SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR, SCR-SETTINGS (demo staff with QR), SCR-PAYMENT-FORM, SCR-STUDENT-PROFILE, SCR-PAYMENTS (demo with Cash with instructors), SCR-STAFF-DETAIL (demo with Cash handed in) at 360, 768, 1024, 1280 and 1920 px; T-E2E-05 and T-E2E-15 at 360, 768 and 1280 px
Checker findings: must fix 0 · should fix 0
Decisions:        D-073 (implemented as specified)
Not verified:     Real backend API, D1 triggers/constraints, R2 image storage, live WhatsApp sending for extra_classes, and visual check on a real phone
Needs from owner: Nothing for web mock mode; review the "Nobody has looked yet" items below when convenient
Look at:          http://localhost:5173/b/pulikkal/my-students (as Arun), /b/pulikkal/payments, /b/pulikkal/settings, /b/pulikkal/staff/1 (as Priya, demo data)
```

## Commits in Stage F14B

- `3a6449f` `P3-T17: schemas, client and permissions for instructor fees and extra classes` (`F14B-S01`)
- `bbe32e5` `P3-T17: mock routes for instructor fees, hand-overs, extra classes and the UPI QR` (`F14B-S02`)
- `ef79ddb` `P3-T21: instructor collect and extra class` (`F14B-S03`)
- `c62fdcb` `P3-T22: extra class fee and UPI QR in settings; QR on the payment form` (`F14B-S04`)
- `3eb6382` `P3-T22: add extra classes on the student profile` (`F14B-S05`)
- `9b78559` `P3-T22: cash with instructors and hand-overs` (`F14B-S06`)
- `08b5a54` `P3-T21, P3-T22: end-to-end flow T-E2E-15` (`F14B-S07`)

## Checks run (F14B-S08)

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass |
| `@pulikkal/shared` tests | 27 files, 116 passed, 0 failed |
| `@pulikkal/mock-api` tests | 14 files, 50 passed, 0 failed |
| `@pulikkal/web` tests (`--maxWorkers=4`) | 57 files, 200 passed, 0 failed (last run at `9b78559`; no web source changed in `F14B-S07`) |
| `ops/lint-rules.test.ts` | 1 file, 4 passed, 0 failed |
| `pnpm --filter @pulikkal/web build` | Pass (`index-nCL2D3NE.js` 236,057 B + `login.page-CuHKlzZI.js` 3,499 B = **239,556 B / 239.6 kB gzip-9**, ≤ 250 kB limit per D-076) |
| `T-MOCK-03` (`__PULIKKAL_MOCK_API__`, `/api/test/session` in `apps/web/dist`) | 0 hits (`git grep --no-index` exit 1) |
| `Pural` outside `docs/` and `driving-school-demo/` | 0 code hits (only prose rules in `AGENTS.md` and `frontend-prompt.md`) |
| `_paise` inline arithmetic (`git grep -nE "_paise\s*[-+*/]\|[-+*/]\s*[A-Za-z_.]*_paise" -- apps/web/src`) | 0 hits (exit 1) |
| `createIdempotencyKey()` in `apps/web/src` | Only `lib/idempotency.ts` and `features/students/pages/bulk-import.page.tsx` (`import_uid`) |
| `pnpm e2e:mock` | **495 passed, 0 failed, 3 skipped** (`T-E2E-10 (real API)` `test.fixme` at 360/768/1280 px) |

## Checker section: `responsive-checker`

All F14B-touched screens passed `e2e/responsive.spec.ts` at 360, 768, 1024, 1280 and 1920 px with zero horizontal overflow, zero touch-target failures, and zero console/page errors:

- `SCR-MY-STUDENTS` (`instructor`, `empty`): 10/10 passed (`ef79ddb` and full `e2e:mock`).
- `SCR-DASH-INSTRUCTOR` (`instructor`, `empty`): 10/10 passed.
- `SCR-SETTINGS` (`owner`, `staff` with `data: 'demo'` showing the UPI QR card): 10/10 passed.
- `SCR-PAYMENT-FORM` (`staff`, `owner`): 10/10 passed.
- `SCR-STUDENT-PROFILE` (`owner`, `staff`, `classes`, `messages`, `documents`, `history`): 30/30 passed.
- `SCR-PAYMENTS` (`owner`, `staff`, `empty`): 15/15 passed.
- `SCR-STAFF-DETAIL` (`owner`, `staff`): 10/10 passed.
- Flows `T-E2E-05` and `T-E2E-15`: 6/6 passed at 360, 768 and 1280 px.

## Checker section: `isolation-and-money-reviewer`

Answering `docs/12-security-and-permissions.md` section 12 questions 3, 4 and 11 for the mock API and web app:

- **Q3 (Instructor money/field boundary):** Covered by `packages/mock-api/src/routes/students.test.ts` (`supports instructor isolation (own students only, money only as balance_paise and extra_class_fee_paise, FORBIDDEN on others)`), `classes.test.ts` (`EP-CLS-03 adds extra classes and fee, queues extra_classes message, and forbids instructor fee override (D-073)`), and `payments.test.ts` (`EP-PAY-09 to EP-PAY-12: instructor collect, cash with instructors, hand-over, and isolation (D-073)`). On `EP-STU-01`, instructor receives exact `StudentLite` keys (money limited to `balance_paise` and `extra_class_fee_paise`). On `SCR-DASH-INSTRUCTOR` and `SCR-MY-STUDENTS`, every `₹` text sits inside a `Balance ₹…` line (`dash-instructor.page.test.tsx`, `t-e2e-05.spec.ts`).
- **Q4 (Immutability of ledger rows):** In mock mode there are no `UPDATE`/`DELETE` endpoints for `payments`, `class_log`, `cash_handovers`, `cash_handover_items`, or `audit_log`. Hand-overs append a new `CashHandover` row and only stamp `handed_over_on` when marking received; real SQLite trigger enforcement remains backend track (`P3-T18`, `P3-T19`).
- **Q11 (Instructor collection & extra-class guardrails):** Covered by `payments.test.ts` (`EP-PAY-09 to EP-PAY-12...`) and `classes.test.ts` (`EP-CLS-03...`): instructor calling `EP-PAY-09` or `EP-CLS-03` for another instructor's student (`A07`) returns `403`; instructor sending `fee_per_class_paise` on `EP-CLS-03` returns `403`; instructor calling `EP-PAY-01`, `EP-PAY-10`, `EP-PAY-11`, or `EP-PAY-12` returns `403`. `CollectDialog` sends only `{ amount_paise, method, reference? }` (cash/UPI only, no `paid_on` or `note`), and `ExtraClassDialog` sends only `{ count }`.
- **Client-side money & idempotency:** Zero inline `_paise` arithmetic in `apps/web/src` (uses `sumPaise`, `balanceAfter`, and `extraClassesSummary` from `@pulikkal/shared`). Every new submission dialog (`CollectDialog`, `ExtraClassDialog`, `AddExtraClassesDialog`, `MarkReceivedDialog`) sends its key via `sendWithKey` in `apps/web/src/lib/idempotency.ts`.

## Checker section: `code-reviewer`

- **Exact wording against `docs/09`:** Checked across `CollectDialog` (`Collect from {name}`, `Balance ₹…`, `Full balance`, `Scan to pay`, `Balance after: ₹…`, `Not saved. Check the internet and try again.`), `ExtraClassDialog` (`Extra classes for {name}`, `{fee} per class · {added} will be added to the fee · new total {n} classes`, `Enter a number from 1 to 20.`, `The total cannot go above 100 classes.`), `AddExtraClassesDialog` (`Add extra classes`, `Adds {added} to the fee. New total {n} classes. New balance {bal}.`, `Enter 0 or more.`), `SettingsPage` (`Extra class fee`, `UPI QR code`, `No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.`, `Use a picture (JPG, PNG, WebP).`, `The file is larger than 5 MB.`, `Remove the UPI QR?`, `It will no longer be shown when UPI is chosen.`, `UPI QR saved.`, `UPI QR removed.`), `PaymentRecordedBy` (`Collected by {name}`, `With instructor`, `Handed in {date}`), `PaymentsPage` (`Cash with instructors`, `1 receipt` / `{n} receipts`, `Mark received`, `Collected by`), `MarkReceivedDialog` (`Cash from {name}`, `Tick at least one receipt.`, `The date cannot be after today.`, `Total ₹…`, `Mark ₹… received`, `Some of these receipts were already handed in or cancelled. The list has been refreshed.`), and `StaffDetailPage` (`Cash handed in`, `With {name} now: ₹…`, `No cash handed in yet.`).
- **Fixes discovered during F14B:**
  1. Replaced invalid `border-danger-border bg-danger-soft` classes with `border-red-border bg-red-soft` in `collect.dialog.tsx` and `extra-class.dialog.tsx`.
  2. Forwarded `aria-label` in `apps/web/src/components/ui/MoneyField.tsx` so table fee inputs are properly labelled for screen readers.
  3. Added `URL.createObjectURL` / `URL.revokeObjectURL` polyfill in `apps/web/src/test-setup.ts` for jsdom tests rendering `PaymentQr`.
- **Dependencies:** Zero new dependencies added.
- **Scope:** Zero edits under `apps/api/`, `apps/wa-gateway/`, `apps/desktop/`, or any protected file.

## Nobody has looked yet

Open the app with `pnpm dev:mock` and check visually:

- As **Arun** (`instructor.a@test`): on **My students**, confirm completed student Meera Varma shows **Add extra class** instead of a disabled **+1 class**, and Rahul Menon's card shows `Balance ₹5,000` (in `seed`) or `Balance ₹2,000` (in `demo`).
- Open Rahul Menon's drawer → **Collect** → switch to **UPI** in `demo` data: check the branch QR image size (`220 px`) and `"Scan to pay"` caption.
- As **Priya** (`staff.a@test`) in `demo` data:
  - **Settings**: check the 6-column **Licence classes and default fees** table at desktop and tablet widths, and the **UPI QR code** card.
  - **Payments**: check the **Cash with instructors** card stacking on a phone, the `"With instructor"` / `"Handed in ..."` badges, and the **Cash from Arun** dialog.
  - **Staff → Arun**: check the **Cash handed in** card readability.
  - **Student profile → Meera Varma → Classes**: check **Add extra classes** appears cleanly before **Correction**.
