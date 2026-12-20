# Stage F02 — Isolation and Money Review (`isolation-and-money-reviewer`)

**Summary:** 0 `must fix` · 7 `should fix` (plus minor notes). No branch-scoped routes exist yet in F02; review checked the handler pipeline, auth/admin routes, instructor safety helper, and web mock mode wiring.

## Findings
1. **`should fix` (CLOSED):** Invalid/non-mock `Authorization` header fell back to `rememberedUserEmail` — `handle.ts` now returns `401 UNAUTHENTICATED`.
2. **`should fix` (CLOSED):** Step 5 did not check `centralBranch.active` for `staff`/`instructor` — now checked.
3. **`should fix` (CLOSED):** `EP-AUTH-01` silently fell back to `owner@test` on unknown credential — fallback removed.
4. **`should fix` (CLOSED):** `EP-ADM-06` did not revoke `rememberedUserEmail` on role/branch/active change — now cleared when target equals remembered user.
5. **`should fix` (CLOSED):** `EP-ADM-06` silently cleared `branch_id` on unknown ID / left stale branch on `super_admin` — now throws `404` on unknown ID and clears branch on `super_admin`.
6. **`should fix` (open — Stage F08/F09):** Expand `assertNoMoneyFieldsForInstructor` + use dedicated `StudentLite` mappers when branch routes arrive.
7. **`should fix` (CLOSED):** Step 4 role guard now fails closed if a non-public route ever has `ep: null`.

## Checked and sound
- 7-step `handle()` order matches `docs/17` §2.2; `X-Branch` header-only.
- `EP-ADM-06` `LAST_SUPER_ADMIN` guard sound.
- `apps/web` uses `sessionStorage['pm.mock.user']` only in mock mode (no `localStorage` tokens, no hardcoded branches/secrets).
- `EP-AUTH-03` clears both `rememberedUserEmail` and `sessionStorage`.
