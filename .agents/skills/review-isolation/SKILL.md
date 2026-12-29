---
name: review-isolation
description: Review branch separation, role limits, money and class totals, and WhatsApp safety by reading code and running tests, then write a findings report. Use at every phase gate, before releases, and after any change to branches, roles, payments or message sending.
---

# Review isolation and money

Run as `isolation-and-money-reviewer` (brief: `docs/agents/isolation-and-money-reviewer.md`). Read-only except for your report file.

1. **Run the suites** and note the counts: `T-ISO`, `T-ROLE`, `T-AUTH`, `T-FEE`, `T-CLS`, `T-TXN`, `T-SAL`, `T-WA`, `T-WA-LIM`, `T-GW`.
2. **Bindings search.** Search the repository for `DB_BRANCH_`, `FILES_`, `c.env`. Every hit outside `apps/api/src/middleware/branch.ts` and `env.ts` (types only) is a finding.
3. **Route mounting.** Read `apps/api/src/index.ts`. List every route group and whether it sits behind session, role and branch middleware. Compare with `docs/05`: central, public and gateway routes must be exactly the ones the document names.
4. **Client-chosen branch.** Read `middleware/branch.ts`. Trace where the branch comes from for each role. Try, in a test or by reasoning with evidence: staff with another slug in `X-Branch`, in the body, in the path.
5. **Cross-branch code.** Find every place that loops over branches (`EP-ADM-07`, the scheduler, the gateway routes). Confirm each iteration uses one branch database and nothing is written across.
6. **Instructor reach.** For each endpoint that allows instructors, confirm the current-student check (active and not past, of the instructor's branch; D-136) and the separate mapper. Search responses for any money field other than the current students' `balance_paise`, `extra_class_fee_paise` and `pending_collection_paise`, the answer of `EP-PAY-09` (D-073, D-133) and the `payment` of the instructor's own `PendingStudentLite` (D-136). For `EP-PAY-09` and `EP-CLS-03`, confirm the limits of BR-FEE-15 and BR-CLS-11 (current students, cash or UPI, today, up to the balance; no typed fee per class).
7. **Permanent rows.** Search for `update(payments`, `delete(payments`, `class_log`, `audit_log`, `paid_paise`, `completed_classes` in `apps/api/src`. Only the void update, reads, and the delete of one student's rows inside the `EP-STU-22` batch (D-120, `docs/03` section 3.3) are acceptable.
8. **Triggers.** Compare `apps/api/migrations/branch/*` with `docs/03` sections 3.4, 3.5, 3.10.
9. **Ledger equals cache.** On the test database run the nightly check queries of `docs/03` section 6 after the test suite; zero rows expected.
10. **Totals.** Check a month report by hand from its rows; check the both-branch overview equals the sum of the two branches.
11. **WhatsApp.** Search for inserts into `wa_outbox` outside `wa/enqueue.ts`. Read the pull handler: caps, hours, pause, leased rows counted, two pulls at once. Read the ack handler: stale token, failure codes. Read the scheduler: safe to run twice, no reminder after class start.
12. **Secrets.** Search the repository and the web build output for the secret names and for long random strings.
13. **Write** `docs/reports/phase-<N>-isolation-and-money-reviewer.md`: findings most serious first (file and line, how to reproduce, what should happen, `must fix` or `should fix`); then the ten questions of `docs/12` section 12 answered one by one; then what was checked and sound; then what could not be checked.

Do not fix anything. Do not soften a finding because the tests pass.
