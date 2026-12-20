# Stage F02 — QA Review (`qa-tester`)

**Summary:** 0 `must fix` · 7 `should fix`. All 104 `PERMISSIONS` endpoint IDs accounted for (12 implemented + 3 excluded + 89 `NOT_YET_IMPLEMENTED` = 104). All F02-typable branches and users match `docs/13` §2.

## Findings (summary — full detail reviewed and acted on)
1. **F1 (`should fix`, CLOSED):** Added `GET /api/me` with `Authorization: Bearer mock.inactive@test` → `401 UNAUTHENTICATED`.
2. **F2 (`should fix`, CLOSED):** Added `instructor.a@test` on `/api/admin/branches` → `403 FORBIDDEN` and `owner@test` with unknown `X-Branch` → `400 BRANCH_REQUIRED`.
3. **F3 (`should fix`, open — minor):** `EP-AUTH-01` `android`/`desktop` variants tested lightly in `T-MOCK-01`.
4. **F4 (`should fix`, CLOSED):** `EP-ADM-08` date filter now uses `todayIST(new Date(row.at))` instead of UTC `.slice(0, 10)`.
5. **F5 (`should fix`, open — noted for F07 `/dev/mock`):** Abandoned `CONFIRM_REQUIRED` soft `failNext` stays armed until cleared or confirmed; `failNext` runs pre-route per `docs/17` §2.2 step 1.
6. **F6 (`should fix`, partial — fixed key items):** `handle.ts` now returns `401 UNAUTHENTICATED` when a non-`Bearer mock.` `Authorization` header is present instead of falling back to `rememberedUserEmail`; `EP-ADM-08` rejects non-numeric `cursor` with `400 VALIDATION`; `EP-AUTH-01` `handoff_code` uses `store.clock().getTime()`.
7. **F7 (`should fix`, CLOSED):** `T-MOCK-02` now also asserts every `NOT_YET_IMPLEMENTED` ID exists in `PERMISSIONS` and no duplicate non-null `ep` exists in `ROUTES`.

## Seed & `T-MOCK-02` accounting
- Branches `pulikkal` (`PLK`) and `branch2` (`PM2`) match `docs/13` §2 and `docs/03` §2 (`wa_sender_id: null` in `empty` and `branch2`).
- All 6 users (`owner@test`, `staff.a@test` Priya, `instructor.a@test` Arun, `staff.b@test`, `instructor.b@test`, `inactive@test`) match `docs/13` §2.
- `12 implemented + 3 excluded + 89 not yet = 104`.
