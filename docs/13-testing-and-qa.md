# 13 · Testing and QA

What is tested, with what, and the numbered cases that prove each rule. Rules are in `04` and `06`, endpoints in `05`, security controls in `12`. A task in `14` is finished only when the cases it names pass and the definition of done in section 13 holds.

## 1. Strategy

| Layer | Tool | Runs against | Proves |
|---|---|---|---|
| Shared helpers (`packages/shared`) | Vitest (Node) | Pure functions | Money, phone, dates, CSV parsing and header mapping, template rendering, error table, shape of `permissions.ts` |
| API (`apps/api`) | Vitest in the Workers pool (`@cloudflare/vitest-pool-workers` `0.12.21` for Vitest `3.2.x`, confirmed at `P0-T09`) | Local D1 created from the real migration files with triggers and seeds; local R2 | Every rule, every endpoint contract, isolation, roles, scheduler, limits |
| Mock API (`packages/mock-api`) | Vitest (Node) | The request handler with its data sets | Every answer matches its schema; roles and branches are refused as the API refuses them (section 15) |
| Web components (`apps/web`) | Vitest + Testing Library (jsdom) | Components with the mock API of `packages/mock-api` in place of the network (`17`) | Validation messages, loading / empty / error states, the soft-rule confirm flow, role-based hiding |
| End to end | Playwright, three projects: 360 × 740, 768 × 1024, 1280 × 800 | `wrangler dev` serving the built web app and the API with the test seed (`pnpm e2e`). During the frontend-first track: mock mode with the `seed` data set (`pnpm e2e:mock`, `17` section 3) | The main flows work in a real browser at phone, tablet and desktop width |
| Gateway (`apps/wa-gateway`) | Vitest (Node) with `fake-provider.ts` and fake timers | The puller against a local API | Journal, gaps, expiry, disconnect handling, logs |
| Android | Manual device script (section 9) | APK on one small and one large phone against staging | Screens, camera, sign-in, haptics |
| Android logic (`apps/mobile/src/lib`) | Vitest, the workspace runner (D-079) | Pure modules only: the idempotency key rule, the offline state, the receipt HTML, the photo size limits; no React Native rendering | Rules that would fail silently; the screens keep the device script above |
| Responsive and accessibility | The scripted screen check (`e2e/responsive.spec.ts`, Playwright with axe, D-070), then the `responsive-checker` agent with the browser, or the owner's eyes where the tool has no browser | The running web app | Section 8 |
| WhatsApp on real phones | Manual plan (section 7) | Staging with a spare number | Real delivery, limits, recovery |

Rules for all automated tests:

1. Database tests run the real SQL migrations. The database is never mocked.
2. Time is injected. The default test clock is `2026-12-20T04:30:00Z` (10:00 IST, Sunday 20 December 2026). "Today" below means that date unless a case sets another clock.
3. Google sign-in is tested with tokens signed by a test key and a mocked key set. End-to-end tests sign in through `POST /api/test/session` with `{ email }`, a route registered only when the Worker variable `ENV` is `local` (`T-AUTH-14`).
4. Every test file starts from the seed in section 2 and does not depend on another file.
5. A test names its case ID in its title: `it('T-FEE-02 refuses a payment above the balance')`.
6. Amounts in this file are written in rupees; tests use paise.

Commands: `pnpm test` (everything except end to end), `pnpm --filter <package> test`, `pnpm e2e`, `pnpm e2e:mock`.

## 2. Test data (the seed)

Two branches (`pulikkal`, prefix `PLK`; `branch2`, prefix `PM2`). Branch `branch2` holds the same twelve students with codes `PM2-00001` to `PM2-00012`, its own staff and no sender.

| Users | Role | Branch |
|---|---|---|
| `owner@test` | super_admin | — |
| `staff.a@test` (Priya, office staff) | staff | pulikkal |
| `instructor.a@test` (Arun, instructor, salary ₹18,000) | instructor | pulikkal |
| `vehicle.a@test` (Ravi, driver, salary ₹15,000; a staff row that is not an instructor) | vehicle_incharge | pulikkal |
| `staff.b@test`, `instructor.b@test` | staff, instructor | branch2 |
| `inactive@test` | staff, `active` = 0 | pulikkal |

Staff row without a login in each branch: Suresh, instructor, salary ₹16,000.

Vehicle In-charge (D-109): `vehicle.a@test` is linked to Ravi's staff row in `pulikkal`. `branch2` has no Vehicle In-charge, no vehicle, no vehicle log entry and no paperwork job, so its lists of them are empty.

Instructor permissions (BR-STU-18, D-093): Arun has all five switches on (`can_collect_fees`, `can_add_extra_classes` and the three add-student types); Suresh has all five off; a new instructor is created with all five off. Tests that need the "off" case switch Arun's off with `EP-STF-04` as `owner@test`.

Types (D-090): the students that were "learning" before D-090 are `learning_licence`; `licence_only` is unchanged. `discount_paise` is 0 unless a row says otherwise.

Date of birth and application number (D-105): every seed student has a `dob`, except A08, which stands for a student imported before D-105 and has none. Every seed student whose type has a licence has a `licence_app_no`, except A11, which has none: A11 is the student for the skip reason `no_app_no` and the error `APP_NO_REQUIRED`. The Learning students A13 and A16 have none and need none.

Learner's test date (D-106): A12 has `learners_test_date` = today + 1 and A07 has today + 5; both are in the stage `learners_applied`. No other seed student has one. The students with a test date that is still to come (A03, A04, A05, A10) are in the stage `test_scheduled`.

| Ref | Code | Category | Gender | Fee | Paid | Classes | Instructor | Pass date | Test date | State |
|---|---|---|---|---|---|---|---|---|---|---|
| A01 | `PLK-00001` | learning_licence | male | 10,000 | 0 | 0/25 | Arun | — | — | New |
| A02 | `PLK-00002` | learning_licence | male | 10,000 | 5,000 (3,000 + 2,000) | 12/25 | Arun | 2026-12-05 | — | Member of "Pulikkal Boys Dec 2026", invite sent |
| A03 | `PLK-00003` | learning_licence | female | 9,500 | 9,500 | 24/25 | Arun | 2026-12-03 | today + 3 | Fully paid |
| A04 | `PLK-00004` | learning_licence | female | 9,500 | 4,000 | 25/25 | Arun | 2026-11-10 | today + 7 | Balance 5,500; attended Road Safety Class on 2026-12-13 |
| A05 | `PLK-00005` | licence_only | male | 3,500 | 0 | — | — | 2026-11-12 | today + 1 | Balance 3,500 |
| A06 | `PLK-00006` | licence_only | female | 3,500 | 3,500 | — | — | — | — | Paid |
| A07 | `PLK-00007` | learning_licence | male | 10,500 | 2,000 | 5/25 | Suresh | — | — | Another instructor's student; learner's test on today + 5 |
| A08 | `PLK-00008` | learning_licence | empty | 9,500 | 0 | 0/25 | — | — | — | No gender, no instructor; no `dob` |
| A09 | `PLK-00009` | licence_only | male | 3,500 | 2,000 | — | — | — | — | Archived, balance 1,500 |
| A10 | `PLK-00010` | learning_licence | female | 9,500 | 1,000 | 3/25 | Arun | — | today + 3 | `wa_blocked` = 1 |
| A11 | `PLK-00011` | licence_only | male | 2,800 | 0 | — | — | — | — | `wa_invalid` = 1; no application number |
| A12 | `PLK-00012` | learning_licence | male | 10,000 | 6,000 (payment 8,000, refund 2,000) | 0/25 | Arun | — | — | For the cancel guards; learner's test on today + 1 |
| A13 | `PLK-00013` | learning | female | 6,500 (standard 7,000, discount 500, reason "Family discount", given by Priya) | 0 | 0/25 | Arun | — | — | Classes only, no stage shown; `LMV` |
| A14 | `PLK-00014` | learning_licence | male | 9,500 | 9,500 | 25/25 | Arun | 2026-08-02 | 2026-09-20 | `licence_issued` on 2026-10-05, licence number `KL1020260001234`: a past student of Arun |
| A15 | `PLK-00015` | licence_only | female | 3,500 | 3,500 | — | — | 2026-06-01 | 2026-07-15 | `licence_issued` on 2026-08-01, licence number `KL1020260000777`: a past student with no instructor |
| A16 | `PLK-00016` | learning | male | 7,000 | 7,000 | 25/25 | Arun | — | — | Classes finished: a past student of Arun with no licence number |

Other seed rows in `pulikkal`:

- Sender 1 "Test number": `connected`, default limits, assigned to `pulikkal`.
- Batch period 2026-12-01 to 2026-12-31: groups "Pulikkal Boys Dec 2026" (member A02, in the group) and "Pulikkal Girls Dec 2026" (member A03 in the group; member A04 To add, link sent), both `ready` with invite links. A05 has passed and is in no group.
- Road Safety Class on 2026-12-13 at 09:00, `done`: A04 `present`, A03 `absent`.
- Road Safety Class on today + 1 at 09:00, `scheduled`, reminders `[{1,"18:00"},{0,"07:00"}]`: A02 and A03 `invited`.
- Settings, categories and templates exactly as seeded by the migrations (`03`, section 4), except `settings.vehicles` in `pulikkal`, which the test seed fills with the three vehicles below.

Vehicles, vehicle log and paperwork jobs in `pulikkal` (D-108, D-110). Amounts in rupees.

| Vehicle | Label | Fuel | Active |
|---|---|---|---|
| `KL10AB1234` | Swift | petrol | yes |
| `KL10CD5678` | Bolero | diesel | yes |
| `KL10EF9012` | Old Alto | petrol | no |

| Ref | Date | Vehicle | Driver | Start km | End km | Fuel | Other expense | State |
|---|---|---|---|---|---|---|---|---|
| L01 | today − 7 | `KL10AB1234` | Ravi | 45,000 | 45,040 | 1,000, 10 litres, cash | — | |
| L02 | today − 6 | `KL10AB1234` | Ravi | 45,040 | 45,080 | — | — | |
| L03 | today − 5 | `KL10AB1234` | Ravi | 45,080 | 45,120 | 500, 5 litres, cash | — | Cancelled by Priya, reason "Entered twice"; its Petrol row is cancelled with it |
| L04 | today − 4 | `KL10AB1234` | Ravi | 45,120 | 45,160 | 1,050, 10.5 litres, UPI | — | |
| L05 | today − 3 | `KL10AB1234` | Ravi | 45,160 | 45,200 | — | — | |
| L06 | today − 2 | `KL10AB1234` | Ravi | 45,200 | 45,240 | — | 350, "Puncture repair", cash | |
| L07 | today − 1 | `KL10AB1234` | Ravi | 45,240 | 45,280 | — | — | |
| L08 | today − 1 | `KL10CD5678` | Suresh | 82,000 | 82,060 | 1,800, 20 litres, cash | — | Another driver's entry, written by the seed in Suresh's name, for the "own entries only" cases |

Each fuel amount is one linked Petrol row and the other expense is one linked Vehicle maintenance row (five linked expense rows, one of them cancelled). Without L03: 7 entries, 300 km, fuel 3,850, 40.5 litres, other 350, total 4,200, cost per km 14. `KL10AB1234` and Ravi: 6 entries, 240 km, fuel 2,050, 20.5 litres, other 350, total 2,400, cost per km 10. `KL10CD5678` and Suresh: 1 entry, 60 km, fuel 1,800, 20 litres, total 1,800, cost per km 30. No vehicle has an entry for today.

| Ref | Customer | Phone | Vehicle | Kind | Received on | Agreed fee | Payments | Status |
|---|---|---|---|---|---|---|---|---|
| J01 | Anil Kumar | 9847000101 | `KL10AA1111` | `OWNERSHIP` | today − 1 | 1,500 | — | `received` |
| J02 | Beena Thomas | 9847000102 | `KL10BB2222` | `RC` | today − 5 | 1,000 | 500 cash on today − 5 | `submitted` |
| J03 | Faisal K | 9847000103 | `KL10CC3333` | `HP` | today − 6 | 1,000 | 1,000 UPI on today − 4 | `finished` |
| J04 | Gopi Nair | 9847000104 | — | `LIC_RENEWAL` | today − 8 | 800 | 800 cash on today − 6 | `delivered` |
| J05 | Hari Das | 9847000105 | `KL10DD4444` | `FITNESS` | today − 3 | 1,000 | 200 cash on today − 3 | `cancelled`, reason "Customer took the papers back" |
| J06 | Jaya Menon | 9847000106 | `KL10EE5555` | `BRAKE` | today − 4 | 500 | 300 cash on today − 2; 200 UPI on today − 2, cancelled by Priya, reason "Entered twice" | `delivered`, balance 200 |

Each payment is one linked income row in the Paperwork category. Totals of the six jobs: agreed 4,800 (J05 left out), paid 2,800, balance 2,200.

**Month figures of the seed.** These linked rows are the only `transactions` rows of the seed, and with the test clock all of them are dated in December 2026: expenses 4,200 (Petrol 3,850, Vehicle maintenance 350) and other income 2,800. A case that gives its own money rows for the month counts them on top of these.

## 3. Matrix tests generated from `permissions.ts`

Both suites read `packages/shared/src/permissions.ts` and the list of routes registered in the Hono app. Routes under `/api/test/` are left out.

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-ISO-01 | NFR-1, `02` §4.2, S1 | A `staff.a@test` session | Every branch endpoint in `05` that staff may use is called with `X-Branch: branch2` | `403 BRANCH_FORBIDDEN`; row counts of every table in both branch databases are unchanged; one `branch.forbidden_attempt` row in `admin_audit_log` per call |
| T-ISO-02 | Same | An `instructor.a@test` session | Every branch endpoint an instructor may use, with `X-Branch: branch2` | Same result |
| T-ISO-03 | `02` §4.2 | An `owner@test` session | A branch endpoint is called with no `X-Branch`, and with an unknown slug | `400 BRANCH_REQUIRED` both times |
| T-ISO-04 | `02` §4.2 | An `owner@test` session | `EP-STU-01` with `X-Branch: branch2` | Only `PM2-…` codes are returned |
| T-ISO-05 | `02` §4.3, S1 | A file uploaded in `pulikkal` | `staff.b@test` requests the same key with `EP-FILE-02` | `404 NOT_FOUND` |
| T-ISO-06 | `02` §4.1 | `apps/api/src` | Static scan for `DB_BRANCH_` and `FILES_` (the lint rule of `P0-T02`) | Found only in `middleware/branch.ts` and `env.ts`; a fixture file that names a branch binding fails `pnpm lint` |
| T-ISO-07 | `02` §4.3 | Sender 1 serves `pulikkal` only; pending rows exist in both branches | `EP-GW-01`, then `EP-GW-02` with `branch: "pulikkal"` | Jobs come only from `pulikkal`; the ack changes only the `pulikkal` outbox |
| T-ISO-08 | `02` §4.3, BR-DSH-05 | Both branches seeded | `EP-ADM-07` | No row is written in any database; every combined figure equals the sum of the two branches |
| T-ISO-09 | `02` §4.3 | A reminder due in `pulikkal` only | `scheduled()` runs | The row appears only in the `pulikkal` outbox |
| T-ISO-10 | `02` §4.4 | — | `EP-ADM-02` with a `db_binding` the Worker does not have | `422 UNKNOWN_BINDING` |
| T-ISO-11 | D-109, D-108, D-110, `02` §4.2 | A `vehicle.a@test` session; a `staff.b@test` session | `EP-VEH-01`, `EP-VEH-02` and `EP-VEH-03` as `vehicle.a@test` with `X-Branch: branch2`; `EP-VEH-02` and `EP-JOB-01` as `staff.b@test` | `403 BRANCH_FORBIDDEN` three times, no row written, one `branch.forbidden_attempt` row for each call; `staff.b@test` gets two empty lists with totals of 0: no entry and no job of `pulikkal` |
| T-ROLE-01 | `05` roles, S2 | Sessions for all four roles (D-109) | Every endpoint in `05` that needs a user session is called by each role | A role listed on the endpoint is not refused for its role; every other role gets `403 FORBIDDEN` |
| T-ROLE-02 | `05` §18 | The route list and `permissions.ts` | Compare | Every route has exactly one row and every row has a route; a missing row fails the suite |
| T-ROLE-03 | BR-STU-13, S6 | `instructor.a@test` | `EP-STU-03` and `EP-CLS-01` for A07 | `403 FORBIDDEN` |
| T-ROLE-04 | BR-STU-13, `12` §3 | `instructor.a@test` | `EP-STU-01` | Only Arun's active Learning students; each item has exactly the `StudentLite` keys, whose only money fields are `balance_paise` (A02: 500000) and `extra_class_fee_paise` (D-073); no `money`, `notes`, `group`, `safety` |
| T-ROLE-05 | BR-CLS-02 | `instructor.a@test` | `EP-CLS-02` `complete` for A07 | `403 FORBIDDEN`, no row |
| T-ROLE-06 | BR-CLS-05 | `instructor.a@test` | `EP-CLS-02` with `action: "correct"` for A01 | `403 FORBIDDEN` |
| T-ROLE-07 | `03` §3.1 | `staff.a@test` | `EP-SET-02` for `fee_reminder`, then for `profile` | `403 FORBIDDEN`, then 200 |
| T-ROLE-08 | BR-WA-26 | `staff.a@test` | `EP-WA-03`, then `EP-WA-02` | `403 FORBIDDEN`, then 200 |
| T-ROLE-09 | `05` §5 | `staff.a@test` and `instructor.a@test` | Any `/api/admin/*` endpoint | `403 FORBIDDEN` |
| T-ROLE-10 | `05` EP-SET-01 | `instructor.a@test` | `EP-SET-01` | Only `profile`, `class_defaults` and `payment_qr` |
| T-ROLE-11 | `05` EP-DASH-04 | `instructor.a@test` | Search for a name that matches A07 and A02 | Only A02 |
| T-ROLE-12 | S9 | The gateway secret; a user session | Secret on `EP-STU-01`; user session on `EP-GW-01` | `401 UNAUTHENTICATED` both times |
| T-ROLE-13 | D-073, BR-FEE-15, BR-CLS-11, S2, S17 | `instructor.a@test` | `EP-PAY-09` and `EP-CLS-03` for A07; `EP-CLS-03` for A02 with `fee_per_class_paise`; `EP-PAY-01`, `EP-PAY-10`, `EP-PAY-11`, `EP-PAY-12` | `403 FORBIDDEN` every time; no row written |
| T-ROLE-14 | BR-STU-18, D-093, S18 | `owner@test`, `staff.a@test`, `instructor.a@test`; Arun's switches on | `EP-STF-04` with `permissions` by each of them; then `owner@test` switches off `collect_fees` and `add_extra_classes`, and Arun calls `EP-PAY-09` for A02 and `EP-CLS-03` for A02 | Owner 200 with an audit row `staff.permissions` (before and after); staff `403 FORBIDDEN`; instructor `403 FORBIDDEN`; after the switch-off both Arun calls `403 FORBIDDEN` and write no row; `EP-AUTH-04` as Arun shows `collect_fees` and `add_extra_classes` false |
| T-ROLE-15 | BR-STU-19, D-094, S18 | Arun with `add_students` = [`learning_licence`] only; then with all three; then with none | `EP-STU-19` for each of the three types, each time | `403 FORBIDDEN` for a type that is not switched on, with no row; 200 for one that is; with none, all three refused; `EP-SET-01` lists `enrol_options` only for the allowed types, and for a type with classes only for classes whose fee for it is above 0 |
| T-ROLE-16 | BR-STU-13, BR-STU-15, BR-FEE-18, D-091, D-095 | `instructor.a@test` | `EP-STU-01` with `past=yes`; `EP-STU-03` for A14 and A16; `EP-STU-16`; `EP-STU-17` for A02; `EP-DASH-04` for the name of A14 | `EP-STU-01` ignores `past` and lists only Arun's current students (not A14, A16); the two `EP-STU-03` calls, `EP-STU-16` and `EP-STU-17` answer `403 FORBIDDEN`; the search does not return A14; no answer contains `discount_paise`, `licence_no` or `past` |
| T-ROLE-17 | BR-STU-17, D-092 | `instructor.a@test` | `EP-STU-18` with `test_failed` for A02 (own); for A07 (Suresh's); for A05 (`licence_only`, no instructor); with `licence_issued` for A03 | A02 200, audited with Arun's name; A07 and A05 `403 FORBIDDEN`; A03 becomes a past student, `past` is true in the answer, and A03 is no longer in `EP-STU-01` for Arun |
| T-ROLE-18 | D-109, `05` §1, S20 | `vehicle.a@test`; `permissions.ts` | Every endpoint of `05` that needs a user session is called as `vehicle.a@test`; a unit test lists the endpoint IDs that name the role | `EP-AUTH-03`, `EP-AUTH-04`, `EP-VEH-01`, `EP-VEH-02` and `EP-VEH-03` are not refused; every other one answers `403 FORBIDDEN` and writes no row (among them `EP-SET-01`, `EP-DASH-03`, `EP-DASH-04`, `EP-STU-01`, `EP-TXN-01`, `EP-STF-01`, `EP-VEH-04` and `EP-JOB-01`); the unit test finds exactly those five IDs |
| T-ROLE-19 | D-109, BR-VEH-08, `12` §1, §3 | `vehicle.a@test`; the seed | `EP-VEH-02` for the month; the same with `driver_staff_id` = Suresh; `EP-VEH-01`; `EP-AUTH-04` | Both lists hold only Ravi's entries (L01, L02, L04 to L07; never L08), with totals of 240 km and 2,400, and `by_vehicle` and `by_driver` are `null`; `EP-VEH-01` lists `KL10AB1234` and `KL10CD5678` with their last end km; `instructor` is `null`; no answer holds a student, a staff list, a salary or a `Transaction` |
| T-ROLE-20 | D-109, `EP-ADM-05`, `EP-ADM-06`, `03` §2 | `owner@test` | Add a user with role `vehicle_incharge` and no `staff_id`; with Arun's staff row (it has a login); with a `staff_id` that is no staff row of `pulikkal`; with Suresh's staff row; change `staff.a@test` to `vehicle_incharge` with no `staff_id`. Direct SQL: insert a `users` row with role `vehicle_incharge` and no `staff_id`; insert an `audit_log` row with `actor_role` `vehicle_incharge` | `400 VALIDATION` three times; then 200, `staff.user_id` of Suresh is set and the user is linked to it; `400 VALIDATION`; the first insert fails on the CHECK and the second succeeds |
| T-ROLE-21 | D-108, D-110, S20 | `instructor.a@test`, `staff.a@test`, `vehicle.a@test` | The instructor calls `EP-VEH-01` to `EP-VEH-04` and `EP-JOB-01` to `EP-JOB-06`; staff call `EP-VEH-03`; the in-charge calls `EP-VEH-04` for L07 and `EP-JOB-01` | `403 FORBIDDEN` every time; no row written; L07 is not cancelled |

## 4. Sign-in, security and validation

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-AUTH-01 | `EP-AUTH-01` | A valid test token for `staff.a@test` | Sign in with `login_slug: "pulikkal"`, `client: "web"` | 200; cookie `sid` with `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`; a `sessions` row holding the SHA-256 hash, not the token; `last_login_at` set |
| T-AUTH-02 | `12` §4 | Tokens with a wrong `aud`, expired, `email_verified` false, bad signature | Sign in | `401 GOOGLE_TOKEN_INVALID` each time; no session |
| T-AUTH-03 | `12` §4 | An unlisted email; `inactive@test` | Sign in | `403 NOT_REGISTERED`; `403 USER_INACTIVE`; an `auth.login_refused` row each |
| T-AUTH-04 | `02` §6.2 | `staff.a@test`; `owner@test` | Staff with `login_slug` `branch2`, then `admin`; owner with `pulikkal`, then `admin`; staff with `login_slug` `app` and `client` `android`, then `app` with `client` `web` | `403 WRONG_BRANCH`; `403 WRONG_LOGIN_PAGE`; 200 with `home` `/b/pulikkal`; 200 with `home` `/admin`; 200 with a `token` and `home` `/b/pulikkal`; `400 VALIDATION` |
| T-AUTH-05 | `02` §6.6 | A web session and an Android session | Clock moves 7 days and 1 minute after last use; 30 days and 1 minute | Web session `401 UNAUTHENTICATED` after 7 days; Android after 30 days; two requests within one hour update `last_seen_at` once |
| T-AUTH-06 | `EP-ADM-06` | `staff.a@test` signed in | Owner sets `active` false; separately changes role; separately changes branch | The old cookie gets `401 UNAUTHENTICATED` in all three cases |
| T-AUTH-07 | `05` §1, S4 | A cookie session | POST without `X-Requested-With: pulikkal`; POST with a foreign `Origin`; the same POST with a bearer token and no such headers; a GET without them | `403 CSRF`; `403 CSRF`; accepted; accepted |
| T-AUTH-08 | `EP-AUTH-02`, `02` §6.4 | Sign-in with `client: "desktop"` and a 43-character `state` | Finish with the code and state; finish again; finish a new code after 121 seconds; finish with another state | First: 302 with cookie, session `client` = `desktop`; all others: 302 to `/admin/login?error=HANDOFF_INVALID`. The sign-in response itself sets no cookie |
| T-AUTH-09 | S14 | The `/desktop-login` page | `port` = 80, 1023, 65536, `abc`, `3000@evil.example`; then 1024 and 65535 | No redirect and an error message for the first five; for the last two the redirect host is exactly `127.0.0.1` |
| T-AUTH-10 | `EP-AUTH-03` | A session | Log out, then reuse the cookie | 204 and the cookie cleared; then `401 UNAUTHENTICATED` |
| T-AUTH-11 | `EP-ADM-06` | One active Super Admin | Switch them off; demote them | `409 LAST_SUPER_ADMIN` each time; the user is unchanged |
| T-AUTH-12 | `EP-AUTH-04..06` | — | `/api/me` as owner and as staff; `/api/public/branches/nope`; `/api/health` | All active branches for the owner, own branch for staff; `404 NOT_FOUND`; `{ ok: true }` |
| T-AUTH-13 | `EP-ADM-05` | — | Create an instructor user without `staff_id`, then with a `staff_id` whose row has `is_instructor` = 0, then a valid one; create the same email twice | Refused; refused; created and `staff.user_id` set; `409 EXISTS` |
| T-AUTH-14 | Section 1 rule 3 | `ENV` = `staging` and `production` | `POST /api/test/session` | `404 NOT_FOUND` |
| T-SEC-01 | S5 | A student named `<img src=x onerror=alert(1)>` with a note containing `<script>` | Open the list, profile, receipt and audit screens | The text is shown literally; no element is created; the source has no `dangerouslySetInnerHTML` |
| T-SEC-02 | `12` §10 | — | Any page and any API response | All headers of `12` §10 present; API responses carry `Cache-Control: no-store` |
| T-SEC-03 | `12` §9 | Built web and Android bundles; the repository | Search for the gateway secret and the Cloudflare token | Not found |
| T-SEC-04 | `12` §7 | The API source | Static scan of SQL calls | No SQL string built by concatenating request values |
| T-VAL-01 | S16 | — | Any POST with an extra unknown field | `400 VALIDATION` with `fields` |
| T-VAL-02 | BR-GEN-05, `12` §7 | — | A reason of 4 characters; a name of 1 and of 81 characters; an amount of 100,000,001 paise | `400 VALIDATION` each |
| T-VAL-03 | BR-STU-02 | — | `enrol_date` = `2026-02-30`; tomorrow; 366 days back | `400 VALIDATION` each |
| T-VAL-04 | `05` list sizes | — | 201 `student_ids`; 51 rows to `EP-STU-10`; 201 rows to `EP-STU-09` | `400 VALIDATION` each |
| T-VAL-05 | `03` constraints | A fresh branch database | Direct SQL inserts with an unknown enum value, a negative amount, `end_date` before `start_date` | Each insert fails |
| T-VAL-06 | `05` lists | 120 payments | `EP-PAY-01` with `limit=50`, then follow `next_cursor` to the end | 50, 50, 20 rows; no row twice; last `next_cursor` null |

## 5. Rule cases

### 5.1 Students

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-STU-01 | BR-STU-01, 05 | Seed (counter at 12) | Create a Learning student with `LMV`, then a Licence Only student | Codes `PLK-00013`, `PLK-00014`; first has 25 classes of 4 hours and the fee pre-fill of the class; second has 0 and 0; both `stage` `enrolled` |
| T-STU-02 | BR-STU-02 | — | Create without `gender`; with an inactive licence class; Learning with `RENEWAL` | `400 VALIDATION` each |
| T-STU-03 | BR-STU-03 | — | `whatsapp` as `+91 98470 11201`, `09847011201`, `9847011201`; then `5847011201` and a 9-digit number | First three stored as `9847011201`; last two `400 VALIDATION` |
| T-STU-04 | BR-STU-04, BR-GEN-04 | A01 active | Create with A01's number; resend with `confirm: ["DUPLICATE_PHONE"]`; create with archived A09's number | `409 CONFIRM_REQUIRED` listing A01; 200; 200 without confirmation |
| T-STU-05 | BR-STU-06 | — | Create with fee 10,000 and an initial payment of 3,000 by UPI | One payment with `paid_on` = `enrol_date`, method `upi` and a receipt number; `paid_paise` 300000; the answer carries both the student and the payment (the message side is T-WA-22) |
| T-STU-06 | BR-STU-06, BR-GEN-02 | — | Create with an initial payment above the fee | `422 AMOUNT_EXCEEDS_BALANCE`; no student, payment, audit or outbox row; both counters unchanged |
| T-STU-07 | BR-STU-07 | A11 | PATCH `name` and `whatsapp` | `student.update` audit row whose before and after hold only those two fields; `wa_invalid` becomes 0 |
| T-STU-08 | BR-STU-08 | A02 (paid 5,000) | Change fee with no reason; to 4,000 with a reason; to 12,000 with a reason | `400 VALIDATION`; `422 FEE_BELOW_PAID`; 200 with a `student.fee_change` row and no outbox row |
| T-STU-09 | BR-STU-09 | A06, A02, A01 | A06 to `learning`; A02 to `licence_only`; A01 to `licence_only` | 25 classes of 4 hours set; `409 HAS_CLASSES`; classes 0 and 0 and instructor cleared |
| T-STU-10 | BR-STU-10, BR-GEN-06 | A01 | Archive without a reason; archive; record a payment; complete a class; list; list with `status=archived`; restore | `400 VALIDATION`; archived; `409 STUDENT_ARCHIVED` twice; absent; present; active with all history |
| T-STU-11 | BR-STU-11, D-113 | A01, A02, A09 | `EP-STU-07` for the three with `passed_on` 2026-12-14; again with tomorrow's date; with a date before enrolment | A01 updated to `learners_passed` (no group change); A02 skipped `already_passed`; A09 skipped `archived`; the other two calls `400 VALIDATION` |
| T-STU-12 | BR-STU-11 | A02 | PATCH `learners_passed_on` to null | `stage` `enrolled`; still a group member |
| T-STU-13 | BR-STU-12 | A02 (passed 2026-12-05), A01 | Set A02's test date to 2026-12-28; resend with `confirm`; clear it; set A01's test date before its enrolment date | `409 CONFIRM_REQUIRED` `TEST_BEFORE_30_DAYS`; `test_scheduled`; back to `learners_passed`; `400 VALIDATION` |
| T-STU-14 | BR-STU-12 | A05 | PATCH `stage` to `test_failed`, then set a new test date; PATCH `stage` back to `enrolled` | `test_scheduled` after the new date; each move has a `student.stage` audit row |
| T-STU-15 | BR-STU-13 | The mapper function | Map a full student row | Exactly the keys of `StudentLite` in `05` section 3, `learners_test_date` included (D-106); no `money`, `notes`, `group`, `safety`, `dob` or `licence_app_no` |
| T-STU-16 | BR-STU-14 | A02 with two `pending` outbox rows | Set `wa_blocked` true; record a payment | Both rows `cancelled`; payment saved with message `blocked` and no new row |
| T-STU-17 | `EP-STU-01` | Seed | Filters `payment=due`, `group_id=none`, `learners=pending`, `safety=attended`, `instructor_id=none`, `wa=invalid`, `sort=test_date` | Each returns exactly the seed students that match (for example `safety=attended` returns A04; `wa=invalid` returns A11) |
| T-STU-19 | `EP-STU-14`, `EP-STU-15` | A02 | Read history and messages | Audit rows with A02's `student_id`, newest first; A02's outbox rows |
| T-STU-20 | `EP-DASH-04` | Seed | Search `ra`, `PLK-00002`, `98470`, an application number, and a single character | Matching students, at most 8; `400 VALIDATION` for one character |
| T-STU-21 | BR-STU-02, BR-STU-05, D-090 | Settings with the three fees for `LMV` (9,500, 7,000, 3,500) and `RENEWAL` (Learning + Licence and Learning 0) | `EP-STU-02` for each type with `LMV`; for `learning_licence` and `learning` with `RENEWAL`; with a `total_fee_paise` in the body | Fees 9,500, 7,000 and 3,500; classes 25 × 4 for the first two and none for Licence Only; both `RENEWAL` calls `400 VALIDATION` on `licence_class`; the extra `total_fee_paise` key is refused by the strict schema |
| T-STU-22 | BR-STU-09, D-090 | A02 (`learning_licence`, 12 classes); A01 (0 classes); A05 (`licence_only`, with a pass date and a test date) | PATCH `category`: A02 to `licence_only`; A01 to `licence_only`; A01 to `learning`; A05 to `learning_licence`; A05 to `learning` | `HAS_CLASSES` for A02; A01 loses its classes and instructor, then gains the default 25 × 4; A05 gains 25 classes and keeps its stage, pass date and test date; moving A05 to `learning` sets `enrolled`, clears the pass date and the test date and takes it out of any group; each change is audited as `student.category_change` |
| T-STU-23 | BR-FEE-18, D-095 | A01 (fee 10,000, paid 0); A02 (fee 10,000, paid 5,000) | `EP-STU-17` on A01 with 1,000 and reason `Family`; with 1,000 and no reason; with 20,000; on A02 with 6,000; on A01 with 0 | The first: `discount_paise` 1,000, `total_fee_paise` 9,000, `balance_paise` 9,000, audit `student.discount` with before and after; no reason `400 VALIDATION`; a discount of 20,000, which would take the fee below 0, `400 VALIDATION`; A02 would fall to 4,000, below `paid_paise`: `422 FEE_BELOW_PAID`; 0 clears the discount and the reason and the fee is 10,000 again; no WhatsApp row is queued by any call |
| T-STU-24 | BR-STU-05, BR-FEE-18, BR-STU-06 | `LMV`, Learning + Licence | `EP-STU-02` with `discount_paise` 500 and a reason; with 500 and no reason; with a first payment of 9,100 | Fee 9,000 and balance 9,000, the audit row names the discount; `400 VALIDATION`; `422 AMOUNT_EXCEEDS_BALANCE` |
| T-STU-25 | BR-STU-15, BR-STU-16, D-091 | The seed with A13 to A16 | `EP-STU-01` with no `past`; with `past=yes`; with `past=all`; `EP-STU-16`; `EP-STU-01` with `past=yes` and, one at a time, `instructor_id=<Arun>`, `instructor_id=none`, `q=KL1020260001234`, `licence_from=2026-09-01&licence_to=2026-12-31`, `gender=female`, `category=learning` | The default list holds neither A14, A15 nor A16; `past=yes` holds exactly those three; `past=all` holds all; the folders are Arun 2 and no instructor 1, total 3; the six filters give A14 and A16, A15, A14, A14, A15, A16 |
| T-STU-26 | BR-STU-15, BR-CLS-11 | A16 (past); A14 (past) | `EP-CLS-03` on A16 with 2 extra classes; PATCH A14 `stage` to `test_passed` | A16 and A14 are current again (`past` false) and appear in the default list |
| T-STU-27 | BR-STU-12, D-091 | A03; A06 | PATCH A03 `stage` `licence_issued` with a `licence_no` of 31 characters; with 30 characters and `licence_issued_on` tomorrow; with 30 characters and a valid date; then only `licence_no` with a new value; PATCH A06 `stage` `licence_issued` alone | `400 VALIDATION` twice; then saved; the later change is audited; A06 gets `licence_issued_on` today and no number |
| T-STU-28 | BR-STU-11, BR-STU-12, D-090, D-100 | A13 (`learning`) and A01 | `EP-STU-07` for both; `EP-STU-08` for A13 | A13 is in `skipped` with the reason `no_licence` in both answers and queues nothing; A01 is placed and, when the group that takes them is `ready` or `manual`, is brought into it (BR-GRP-04): one `add_member` row, or one `group_invite` row when `adds_per_day` is 0 |
| T-STU-29 | BR-STU-17, D-092 | Arun; A01 (no pass date) | `EP-STU-18` with `learners_passed` and no `passed_on`; with `passed_on` 2026-12-05; with `test_scheduled` and a `test_date` 10 days after that; again with `confirm` | `400 VALIDATION`; A01 placed in the Boys group as by `EP-STU-07`, stage `learners_passed`; `CONFIRM_REQUIRED` with `TEST_BEFORE_30_DAYS`, then saved; every call audited as `student.stage` with Arun's name |
| T-STU-30 | BR-STU-19, D-094, BR-FEE-15, BR-FEE-17 | Arun with all three types on; `LMV` fees as T-STU-21 | `EP-STU-19` for a Learning + Licence student with a payment of 2,000 in cash; for a Licence Only student with none; with a payment of 10,000; with a `bank` payment; a duplicate number without and with `confirm` | The first: `enrol_date` today, the standard fee 9,500, no discount, instructor Arun, balance 7,500, a receipt, a payment with `collected_by` Arun that is listed by `EP-PAY-10`, the welcome message queued; the second has no instructor and is not in Arun's list; `AMOUNT_EXCEEDS_BALANCE`; `400 VALIDATION`; `CONFIRM_REQUIRED` with `DUPLICATE_PHONE`, then saved; no answer has `total_fee_paise` |
| T-STU-31 | BR-STU-02, BR-STU-19, D-105 | Arun with the three add-student switches on | `EP-STU-02` without `dob`; with `dob` 2004-05-14 and no `licence_app_no`; `EP-STU-19` as Arun without `dob`; with `dob` | `400 VALIDATION` with `fields.dob` and no row; saved with the `dob` stored and the application number empty; `400 VALIDATION` and no row; saved |
| T-STU-32 | BR-STU-07, D-105 | A08 (no `dob`); A01 (has one) | PATCH A08 `name`; PATCH A08 `dob` to 2005-01-02; PATCH A08 `dob` to null; PATCH A01 `dob` to null; import one row with no `dob` (`EP-STU-10`) | Saved, `dob` still empty; saved; `400 VALIDATION` and the date stays; `400 VALIDATION`; imported, because bulk import does not ask for `dob` |
| T-STU-33 | BR-STU-20, BR-STU-11, 12, 21, D-105 | A11 (no application number), A01, A06, A13 (`learning`) | `EP-STU-07` for A01 and A11; `EP-STU-08` with a date and `confirm: ["TEST_BEFORE_30_DAYS"]` for A06 and A11; `EP-STU-21` with a date for A06, A11 and A13; `EP-STU-08` and `EP-STU-21` with `null` for A11 | In each of the first three answers the student who has a number is updated and A11 is in `skipped` with `no_app_no`: no field of A11 changes, A11 gets no audit row and is placed in no group; A13 is skipped with `no_licence`; no answer is `CONFIRM_REQUIRED` or `APP_NO_REQUIRED`. Clearing a date does not skip A11 |
| T-STU-34 | BR-STU-20, BR-STU-17, D-105 | A11; S, a Learning + Licence student whom Arun added with `EP-STU-19`, so with no application number | `EP-STU-04` on A11 with `stage` `test_passed`; with `learners_passed_on`; with `stage` `learners_applied`; with `stage` `test_passed` and a `licence_app_no` in the same body. `EP-STU-18` as Arun on S with `learners_passed` and `passed_on`; with `test_scheduled` and a `test_date`; with `learners_applied`; then staff add S's number with `EP-STU-04` and Arun repeats the first call | `422 APP_NO_REQUIRED` twice and A11 unchanged; saved; saved with both fields. `422 APP_NO_REQUIRED` twice, S unchanged and in no group; saved; then saved, and S is placed as in T-STU-29 |
| T-STU-35 | BR-STU-21, D-106 | A01 (`enrolled`), A02 (`learners_passed`), A09 (archived) | `EP-STU-21` with 2026-12-27 for the three; the same call again with the same key; with a date before A01's enrolment date; `EP-STU-07` for A01; `EP-STU-21` with `null` for A01 and A02; `EP-STU-21` as `instructor.a@test`. On a fresh seed: set A01's date, then clear it | A01 `learners_applied`, A02 still `learners_passed`, both with the date, A09 skipped with `archived`; one `student.learners_test_date` audit row for each changed student; the repeat returns the first answer and writes nothing; `400 VALIDATION`; A01 is `learners_passed` and keeps the learner's test date; both dates cleared and no stage moves; `403 FORBIDDEN`. On the fresh seed A01 goes to `learners_applied` and back to `enrolled`. The date is in `Student` (`EP-STU-03`), in `StudentRow` (`EP-STU-01`) and, for Arun, in `StudentLite` |

### 5.2 Classes

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-CLS-01 | BR-CLS-01 | A05 (Licence Only); A01 after it is archived | Complete a class for each | `422 NOT_A_LEARNING_STUDENT`; `409 STUDENT_ARCHIVED` |
| T-CLS-02 | BR-CLS-02 | A01 | Arun completes with no date; with yesterday; with the day before yesterday. Staff completes with `enrol_date`; with the day before it | Row `kind` `class`, `delta` 1, `class_date` today, `instructor_staff_id` Arun; accepted; `400 VALIDATION`; accepted; `400 VALIDATION` |
| T-CLS-03 | BR-CLS-03 | A04 at 25/25 | Complete | `422 CLASS_COUNT_OUT_OF_RANGE`; the same insert by direct SQL is rejected by the trigger |
| T-CLS-04 | BR-CLS-04 | A02 at 12; A01 at 0 | Reduce A02 with no note; with a 4-character note; with a reason. Reduce A01 with a reason | `400 VALIDATION` twice; `delta` −1 and count 11; `422 CLASS_COUNT_OUT_OF_RANGE` |
| T-CLS-05 | BR-CLS-05 | A02 at 12 | Staff corrects by −3 with a reason; by +20 with a reason | Count 9; `422 CLASS_COUNT_OUT_OF_RANGE` |
| T-CLS-06 | BR-CLS-06 | A02 at 12 of 25 | Set `total_classes` 30 with a reason; 10 with a reason; 101; 30 with no reason | 200 with a `student.classes_total_change` row; `422 CLASS_COUNT_OUT_OF_RANGE`; `400 VALIDATION`; `400 VALIDATION` |
| T-CLS-07 | BR-CLS-07 | A01 with a class today | Complete again today; resend with `confirm: ["SAME_DAY_CLASS"]` | `409 CONFIRM_REQUIRED`; saved |
| T-CLS-08 | BR-CLS-08, BR-GEN-07 | A01 | Send the same request twice with one `Idempotency-Key`; send without the header | One row; the second answer equals the first and carries `Idempotent-Replay: true`; `400 VALIDATION` |
| T-CLS-09 | BR-CLS-09 | Counts 0, 12, 19, 20, 25 of 25 | Read progress | `not_started`, `in_progress`, `in_progress`, `almost`, `completed`; hours = count × 4 |
| T-CLS-10 | BR-CLS-10 | A03 at 24 | Complete | `completed_course` true; a `class.course_completed` audit row; no outbox row |
| T-CLS-11 | BR-GEN-03 | Any `class_log` row | Direct SQL `UPDATE` and `DELETE` | Both rejected with `CLASS_LOG_IMMUTABLE` |
| T-CLS-12 | `03` §6 | Five Learning students | 200 random valid complete, reduce and correct calls | For each student `completed_classes` equals `SUM(delta)`; the nightly query returns no row |
| T-CLS-13 | `EP-CLS-01` | A02 | Read | Entries newest first, each with `count_after` |
| T-CLS-14 | BR-CLS-11, BR-WA-62 (D-073) | A04 (LMV, extra class fee ₹500, 25/25, fee 9,500, paid 4,000) | Staff adds 2 with no fee given; Arun adds 1; staff adds 1 with `fee_per_class_paise` 0; staff adds 21; after raising the total to 95 with BR-CLS-06, staff adds 6; staff adds 1 for A05 | Total 27, fee 10,500, balance 6,500, one `student.extra_classes` audit row and one `extra_classes` outbox row with key `extra:{uid}`; then 28 and 11,000; then 29 and 11,000; `400 VALIDATION`; `422 CLASS_COUNT_OUT_OF_RANGE`; `422 NOT_A_LEARNING_STUDENT` |
| T-CLS-15 | BR-CLS-01, BR-STU-15, D-090 | A13 (`learning`, 0/25), A05 (`licence_only`) | `EP-CLS-02` `complete` on A13 25 times, then on A05; `EP-CLS-03` on A13 with 1 | The 25th call has `completed_course` true and A13 becomes a past student; A05 `422 NOT_A_LEARNING_STUDENT`; the extra class makes A13 current again with 26 classes and a fee higher by the licence class's extra class fee |

### 5.3 Fees

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-FEE-01 | BR-FEE-01, 08 | Fee 10,000 | Pay 3,000 and 2,000; then students with fee 0, fully paid, unpaid | Paid 5,000, balance 5,000, `partial`; `no_fee`; `paid`; `pending` |
| T-FEE-02 | BR-FEE-02 | A02 (balance 5,000) | Pay 6,000; pay 99 paise; pay 5,000 | `422 AMOUNT_EXCEEDS_BALANCE` with no row and the receipt counter unchanged; `400 VALIDATION`; 200 and status `paid` |
| T-FEE-03 | BR-FEE-02 | A02 | `paid_on` tomorrow; before `enrol_date`; 4 days back without a note; 4 days back with a note; 3 days back without a note | `400 VALIDATION` twice; `422 BACKDATE_NOTE_REQUIRED`; 200; 200 |
| T-FEE-04 | BR-FEE-03, `03` §5 | A fresh branch | A payment, a refused payment, a second payment, then 20 payments for 20 students sent at the same moment | `PLK-R-000001`, no number used by the refusal, `PLK-R-000002`, then 20 distinct consecutive numbers (a refund taking the next number is T-FEE-10) |
| T-FEE-05 | BR-FEE-04, BR-GEN-02 | A02 | A successful payment; a payment made to fail inside the batch | Success: one row each in `payments`, `audit_log` (`payment.create`) and `idempotency_keys`, and the counter moved by 1. Failure: none of them, counter unchanged (the message row is T-WA-23) |
| T-FEE-06 | BR-FEE-05 | A02 | Pay 1,000 | The answer has the payment with its receipt number and `money` with paid 6,000, balance 4,000, `partial` |
| T-FEE-07 | BR-FEE-06 | A payment of 2,000 on A02 | Cancel with no reason; cancel with a reason; cancel again | `400 VALIDATION`; the four void columns set, paid lowered by 2,000, a `payment.void` row; `409 ALREADY_VOIDED` |
| T-FEE-08 | BR-FEE-06 | A12 (payment 8,000, refund 2,000). Then pay 4,000 more | Cancel the 8,000 payment; cancel the refund | `422 VOID_WOULD_GO_NEGATIVE`; `422 VOID_WOULD_EXCEED_FEE` |
| T-FEE-09 | BR-FEE-06, BR-WA-42, BR-WA-43 | Three payments: one whose message is `pending`, one whose message is `sent`, one opening row. Then a refund | Cancel each payment; record the refund | First: that row `cancelled`, no `void:` row, message `original_cancelled`. Second: a `void:{uid}` row of kind `payment_cancelled`, priority 1. Third: message `none`, no row. Refund: a `refund:{uid}` row of kind `refund_issued`, priority 1 |
| T-FEE-10 | BR-FEE-07 | A02 (paid 5,000); A09 archived (paid 2,000) | Refund 2,000 with a reason; refund 6,000; refund 500 to A09; refund with no reason | Kind `refund`, the next receipt number, paid 3,000, a `refund.create` audit row; `422 REFUND_EXCEEDS_PAID`; accepted; `400 VALIDATION` |
| T-FEE-11 | BR-GEN-03 | Any payment | Direct SQL: change `amount_paise`, `paid_on`, `note`; clear `voided_at` on a cancelled row; `DELETE` | All rejected with `PAYMENT_IMMUTABLE` |
| T-FEE-12 | `03` §6 | Eight students | 300 random valid payments, refunds and cancellations | For each student `paid_paise` equals the ledger; the nightly query returns no row |
| T-FEE-13 | BR-FEE-09 | Payments in November and December, one opening row, one refund in December | Read December's fee income; cancel a November payment; read both months | December = December payments − December refunds, without the opening row; November is lower by the cancelled amount |
| T-FEE-14 | BR-FEE-14 | Seed | `EP-PAY-06` | Order A05 (test tomorrow), A10 (today + 3), A04 (today + 7), then students with no test date by balance, largest first; `test_soon` true for the first three; a past test date gives `overdue`; A09 absent; `totals.outstanding_paise` equals the sum |
| T-FEE-15 | BR-FEE-11, 13, BR-WA-45 | A04; A03 | Remind A04; remind A04 again; remind A03 | `queued` with key `fee:{id}:2026-12-20`; `already_today` and still one row; `422 NO_BALANCE` |
| T-FEE-16 | BR-FEE-12, 13 | Seed | `EP-PAY-08` scope `all` with `dry_run` true; then false; then false again | Dry run: nothing queued, `estimate.count` = active students with a balance who can be messaged, `skipped` holds A10 and A11 with their reasons. Real run queues that many. Third run queues 0 |
| T-FEE-17 | BR-FEE-10, BR-WA-44 | Seed, `send_time` 10:00, `days_before` [7,3,1] | Scheduler at 09:55 IST; at 10:00; at 10:05; then with `enabled` false on a fresh seed; then with A04's stage `test_passed` | Nothing; rows for A05 (1 day) and A04 (7 days) only (A03 is paid, A10 is blocked); no new rows; nothing; nothing for A04 |
| T-FEE-18 | BR-GEN-07 | A02 | The same payment twice with one key; two requests with one key at the same moment | One payment and one receipt number; the second answer is a replay, or `409 IDEMPOTENCY_CONFLICT` followed by a replay |
| T-FEE-19 | `EP-PAY-01` | Seed plus one opening row | List with and without `opening=yes`; filter by method and dates | Opening rows hidden by default; `totals` match the filtered rows |
| T-FEE-20 | `EP-PAY-04` | A cancelled payment | Read the receipt data | Branch name, address, phone; student code and name; `voided_at` set |
| T-FEE-21 | `03` §3.4 trigger | A02 (balance 5,000) | Two payments of 3,000 at the same moment | Exactly one succeeds; the other gets `422 AMOUNT_EXCEEDS_BALANCE` |
| T-FEE-22 | BR-FEE-15, BR-WA-41 (D-073) | A02 (balance 5,000) | Arun collects 2,000 in cash; then 500 by UPI with reference `UPI123` | Two payments with receipt numbers, `paid_on` today, `collected_by_staff_id` = Arun, `created_by_name` Arun; A02's balance 2,500; two `payment_received` outbox rows (`pay:{uid}`); audit rows `payment.collect`; each answer carries `receipt_no` and `balance_paise` and no other money field |
| T-FEE-23 | BR-FEE-15 | A02; A03 (paid in full); A07 | Arun collects 6,000 from A02; 100 from A03; from A02 with `method: "bank"`; from A02 with a `paid_on` field; from A07 | `422 AMOUNT_EXCEEDS_BALANCE` twice; `400 VALIDATION` twice; `403 FORBIDDEN`; nothing written |
| T-FEE-24 | BR-FEE-17 | The two collections of T-FEE-22 and 1,000 in cash from A04 | `EP-PAY-10`; `EP-PAY-11` with the two cash payments; `EP-PAY-10` again; `EP-PAY-11` again with one of them and a new key; a new cash collection, cancelled, then `EP-PAY-10` | Arun ₹3,000, 2 receipts (the UPI one is not listed); a hand-over of ₹3,000 with a `cash.handover` audit row; an empty list, and both payments show `handed_over_on`; `409 WRONG_STATUS`; the cancelled one is not listed |
| T-FEE-25 | BR-FEE-16, `12` §8 | No QR in either branch | `EP-SET-03` as Arun; staff uploads a PNG with `purpose: payment_qr` and saves `payment_qr`; `EP-SET-03` as Arun; `EP-SET-03` as `staff.b@test`; a PDF with `purpose: payment_qr`; `payment_qr` saved as `{ file_key: null }`, then `EP-SET-03` | `404 NOT_FOUND`; saved; the picture; `404 NOT_FOUND` (branch2 has none); `422 FILE_TYPE`; `404 NOT_FOUND` |
| T-FEE-26 | `03` §3.4, BR-GEN-03 | A hand-over and its payments | By direct SQL: change a payment's `collected_by_staff_id`; update or delete a `cash_handovers` or `cash_handover_items` row; add an item for a UPI payment, a cancelled payment or another instructor's cash payment; insert a payment with `collected_by_staff_id` and method `bank` | Each is refused by its trigger or `CHECK` |
| T-FEE-27 | BR-FEE-18, BR-CLS-11, BR-STU-08 | A13 (discount 500, fee 6,500) | `EP-CLS-03` with 2 extra classes; then PATCH `total_fee_paise` with a reason | `discount_paise` stays 500 after both; the fee moves by the classes' fee and by the corrected amount; the audit rows show the fee before and after |
| T-FEE-28 | BR-FEE-15, BR-STU-18, BR-STU-19 | Arun with `can_collect_fees` off and all add-student switches on | `EP-PAY-09` for A02; `EP-STU-19` with a cash payment | `403 FORBIDDEN` for the first and no row; the second saves the student and the payment (the payment with a new student does not need the switch) |

### 5.4 Groups

Unless a case says otherwise, T-GRP-01 to T-GRP-22 run with the sender's `adds_per_day` = 0, so that the link is the path (BR-GRP-04 step 3, D-100). T-GRP-23 onwards run with the default of 20 (D-103).

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-GRP-01 | BR-GRP-01, 10, D-113 | `pulikkal` with a connected sender; `branch2` with none | `EP-GRP-02` for 2027-01-01 to 2027-01-31 in each branch, with both links | Two groups named "Pulikkal Boys Jan 2027" and "Pulikkal Girls Jan 2027", both `manual`, and no `create_group` row in either branch |
| T-GRP-02 | BR-GRP-01, D-102 | The December batch | 2026-12-15 to 2027-01-15; end before start; 2028-01-01 to 2029-02-03 (400 days); the same December dates after archiving both December groups | `409 GROUP_PERIOD_OVERLAP`; `400 VALIDATION`; created, because a period has no longest length; created |
| T-GRP-03 | Removed (D-113) | | | |
| T-GRP-04 | BR-GRP-02, BR-WA-53, D-100 | A `failed` group with two members not yet invited | PATCH `invite_link` to `https://chat.whatsapp.com/abc`; to `https://example.com/x` | `manual`, two invite rows queued and `brought_in` 2; `400 VALIDATION` |
| T-GRP-05 | BR-GRP-03, D-113 | December batch; a male, a female and A02 already a member | `EP-STU-02` for the male and the female with `enrol_date` 2026-12-14; for another male with `enrol_date` 2027-02-02 | Male in Boys, female in Girls, A02 unchanged; the February student `unplaced` `no_group` |
| T-GRP-06 | BR-GRP-04, BR-WA-46 | A `ready` group and a `creating` group | Add a member to each; then ack the second group ready | First: a row `invite:{group}:{student}:{date}` with the link and `invite_sent_at` set. Second: no row until the ack, then one |
| T-GRP-07 | BR-GRP-05 | A02 in the Boys group; a female student | Add A02 to another male group; add the female student to a male group; resend with `confirm`; remove a member | `moved` 1 and one membership row; `409 CONFIRM_REQUIRED` `GENDER_MISMATCH`; added; 204 |
| T-GRP-08 | BR-GRP-06 | A member invited today | `EP-GRP-08` with `resend` true twice; again with the clock one day later | First call queues nothing new for that student today and reports them skipped; next day one row |
| T-GRP-09 | BR-GRP-07 | The December batch only | Enrol a student with `enrol_date` 2027-01-02; add a student by hand | `unplaced` `no_group`; added |
| T-GRP-10 | BR-GRP-08, D-100 | Three passed students with no group and pass dates in January | Create the January batch; then ack both groups ready | `placed` 3 and no invite row while the groups are `creating`; after the acks, 3 invite rows (BR-GRP-04) |
| T-GRP-11 | BR-GRP-09, D-113 | A `manual` group; an archived group | Rename it; move dates onto another batch; enrol a student inside the archived group's period | Saved (a name is never locked); `409 GROUP_PERIOD_OVERLAP`; `unplaced` `no_group` |
| T-GRP-12 | `EP-GRP-01`, `EP-GRP-03` | Seed plus A08 passed | List; read one | `member_count`, `invited_count`, `added_count`, `waiting_count` and `unplaced` are right; members listed with `source` and `invite_sent_at` |
| T-GRP-13 | Removed (D-113) | | | |
| T-GRP-14 | BR-GRP-03, BR-GRP-04, D-100 | The Boys group `ready`; A01 | `EP-STU-02` for a new boy; `EP-GRP-05` adding A08 with the gender mismatch confirmed; `EP-GRP-02` for the January batch of T-GRP-10 with a `male_invite_link` | One `group_invite` row for A01 and one for A08, `invite_sent_at` set on both; the January Boys group is `manual` and its members have their rows at once, the Girls group is `creating` and its members have none; `waiting_count` is 0 for members who were sent a link |
| T-GRP-15 | BR-GRP-11, D-096 | The seed plus A01 placed in the Boys group (To add) | `EP-GRP-09` with `added: true` for A01; again; with `added: false`; for A07, who is not a member | `wa_added_at` set once (a repeat keeps the first time), then cleared; `400 VALIDATION` for the non-member; one `group.members_marked` audit row for each successful call, with the count; `waiting_count` follows |
| T-GRP-16 | BR-GRP-06, BR-WA-46, D-096 | A `ready` group with A01 and A02 To add; a `pending` group | `EP-GRP-08` for A01 with `dry_run` true, then false, then false again; for the `pending` group; with an empty `student_ids` | The count first and nothing queued; one `group_invite` row and `invite_sent_at` set; the repeat skipped `already_today`; `GROUP_NOT_READY`; `400 VALIDATION` |
| T-GRP-17 | BR-GRP-05, D-100 | A02 in the Boys group, marked added; a second Boys group that is `ready` | `EP-GRP-05` adding A02 to the second group | A02 is a member of the second group only, To add again (`wa_added_at` cleared) and sent the second group's link by themselves (a new `invite_sent_at`) |
| T-GRP-18 | BR-GRP-11, `packages/shared` | Members whose names contain accents, commas and a very long name | `vcardFor(group, members)` | A vCard 3.0 text with `BEGIN:VCARD`, `VERSION:3.0`, `FN` = the group name, a space and the student name, `TEL;TYPE=CELL:+91` and the 10 digits, `END:VCARD`, one card for each member, `CRLF` line ends, commas, semicolons, backslashes and line breaks escaped, no line folding, a long name kept whole; the same input gives the same text |
| T-GRP-19 | Replaced (D-113) | See T-GRP-35 | | |
| T-GRP-20 | BR-GRP-04, D-100 | A `ready` group; an archived student, a student not on WhatsApp, a student marked Do not message, and a normal student | `EP-GRP-05` adding all four | One `group_invite` row, for the normal student; the other three are members with no link and are counted in `waiting_count`, which raises the alert `GROUP_TO_ADD` |
| T-GRP-21 | BR-GRP-02, BR-GRP-04, D-100 | A `pending` group with two members and no link | `EP-GRP-04` with a link; again with another link | `brought_in` 2 and two invite rows; then 0, because members already sent a link are not sent another by this rule |
| T-GRP-22 | BR-GRP-03, D-100 | The December batch with the Boys group `manual` and the Girls group `ready` | Enrol a boy and a girl with `enrol_date` 2026-12-14 | The boy is in the Boys group and the girl in the Girls group; each has one `group_invite` row holding the link of their own group |
| T-GRP-23 | Removed (D-113): `EP-STU-20` no longer exists | | | |
| T-GRP-24 | BR-GRP-03, 04, BR-WA-54, D-113 | The December and January batches, both Boys groups `manual` | `EP-STU-02` for a boy with `enrol_date` 2026-12-14; for another with 2027-01-10 | The first is in the December Boys group with `step` `adding`, `add_queued_at` set, one `add_member` row (`target` his phone, `body` the group's link, key `grpadd:{group}:{student}:{date}`) and no `group_invite` row; the second is in the January group |
| T-GRP-25 | BR-GRP-04, BR-WA-52 | A `ready` group; the sender's `adds_per_day` = 2 and `wa_send_counts.adds` 1 today | `EP-STU-02` for three boys | The first is `adding` and the count becomes 2; the other two are `limit_reached`, with no `add_member` row and no `group_invite` row; they are counted in `waiting_count` and raise `GROUP_TO_ADD` with count 2 |
| T-GRP-26 | BR-WA-54, BR-GRP-04 | Four members `adding` | Ack `sent` with `add: "added"`; `sent` with `add: "already_member"`; `failed` with `ADD_REFUSED`; `failed` with `NOT_GROUP_ADMIN` | The first two: `wa_added_at` set, `add_queued_at` cleared, `wa_send_counts.count` + 1 each. The third: `add_error` `refused`, one `group_invite` row and `invite_sent_at` set. The fourth: `add_error` `not_admin` and one `group_invite` row. `consecutive_failures` is unchanged by the last two |
| T-GRP-27 | BR-WA-54, BR-WA-15, BR-WA-19 | Three members `adding` | Ack `failed` `TIMEOUT` three times for the first; `NOT_ON_WHATSAPP` for the second; let the third row pass `expires_at` | The first row is `failed` after the third ack, `add_error` `failed`, `add_queued_at` cleared, and the member is counted in `waiting_count`; the second student has `wa_invalid` = 1 and `add_error` `failed`; the third row is `expired` with `add_error` `failed` |
| T-GRP-28 | BR-GRP-04 steps 1 to 3 | A `creating` group and a `ready` group; a student marked Do not message; `branch2` with no sender | Enrol a student into the `creating` group, then ack it ready; enrol the Do-not-message student; enrol a student in `branch2`; set `adds_per_day` = 0 and enrol another into the `ready` group | `waiting_for_group` and no row, then one `add_member` row after the ack; `needs_staff` and no row, twice; `link_sent`, one `group_invite` row and no `add_member` row |
| T-GRP-29 | BR-GRP-13, `EP-GRP-10` | A `ready` group with A01 To add, A02 marked added, A03 `adding` and a student not on WhatsApp; a `pending` group | `EP-GRP-10` for the four; with a student who is not a member; on the `pending` group; as the instructor; with `adds_per_day` = 0 | `queued` 1 (A01, now `adding`) and `skipped` `in_group`, `already_queued`, `invalid_number`; one audit row `group.members_add_queued` with count 1; `400 VALIDATION`; `422 GROUP_NOT_READY`; `403 FORBIDDEN`; `WRONG_STATUS` |
| T-GRP-30 | BR-GRP-05, BR-GRP-11, BR-WA-54 | Three members `adding` in the Boys group; a second `ready` Boys group | Move the first to the second group; remove the second; mark the third as added, then ack its row `sent` with `already_member` | The first member's old `add_member` row is `cancelled` and a new one is queued for the second group; the second member's row is `cancelled`; the third has `wa_added_at` set and `add_queued_at` cleared, and the late ack changes nothing more |
| T-GRP-31 | Removed (D-113) | See T-GRP-33 and T-GRP-34 | | |
| T-GRP-32 | BR-GRP-03, BR-GRP-04, D-113 | The December batch (both groups `manual`, direct add on); a new boy and a new girl | `EP-STU-02` as staff for each with `enrol_date` 2026-12-14; for a Learning-only boy; for a boy with `enrol_date` 2027-02-02 | The boy is in the Boys group, the girl in the Girls group, each with `source` `enrolment`, `step` `adding`, one `add_member` row and no `group_invite` row; the Learning-only boy is placed too; the February boy has `unplaced` `no_group` and the student is saved. The student, the member, the audit row and the rows are in one batch |
| T-GRP-33 | BR-GRP-03, BR-DSH-03, D-113 | As T-GRP-32; `instructor.a@test` with the switch for the type on | `EP-STU-19` for a boy | `placement` is the December Boys group with `step` `adding`; the audit row `student.create` has a summary that names the instructor and the group; it shows in staff's "Recent activity" and not in the instructor's data |
| T-GRP-34 | BR-STU-11, BR-STU-17, D-113 | A02 (not passed); the December groups | `EP-STU-07` for A02; as Arun `EP-STU-18` `{ stage: "learners_passed", passed_on }`; either with a `male_group_id` | Updated with no `placement`, no `unplaced`, no `group_members` row added and no outbox row; `400 VALIDATION` for the extra field |
| T-GRP-35 | BR-GRP-01, BR-GRP-02, D-113 | `pulikkal` with a connected sender | `EP-GRP-02` with both links; with only the Boys link; with a link that does not start with `https://chat.whatsapp.com/` | Two `manual` groups and no `create_group` row; `400 VALIDATION` twice |
| T-GRP-36 | BR-GRP-14, BR-WA-55, `EP-GRP-11` | A `manual` group with A01 (marked added, not in the list), A02 (To add, in the list) and A03 (To add, not in the list); the sender connected | `EP-GRP-11`; ack `sent` with `members` = A02's phone and a stranger's phone; again within the hour; as the instructor; for a group with no link; with no sender | One `check_members` row (key `grpcheck:{group}:{hour}`); A01's `wa_added_at` cleared, A02's set, A03 unchanged, the stranger ignored, `members_checked_at` set, and one audit row `group.members_checked` with the counts 1 and 1; the second call `queued` false; `403 FORBIDDEN`; `422 GROUP_NOT_READY`; `422 WA_NO_SENDER` |
| T-GRP-37 | BR-GRP-14, BR-WA-55 | A `check_members` row | Ack `failed` with `NOT_GROUP_ADMIN` | No member changes; `wa_error` is set on the group; `consecutive_failures` is unchanged; a later successful check clears `wa_error` |
| T-GRP-38 | BR-GRP-08, `STUDENT_NO_GROUP`, D-113 | Three current students enrolled in January, in no group; one past student | `EP-DASH-03`; `EP-GRP-02` for January; `EP-DASH-03` | The alert with count 3 (the past student is not counted); then `placed` 3 and the alert is gone |

D-113: a row below that names a `creating`, `pending` or `failed` group describes a group made before D-113. The test builds such a group straight in the database, because the software no longer makes one. A row that says "mark passed" or `EP-STU-07` for placement is replaced by the rows T-GRP-32 to T-GRP-38.

### 5.5 Road Safety Class

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-SAF-01 | BR-SAF-01 | Default settings | Create with only date and time; with yesterday's date; with five reminders; with `days_before` 8 | Name "Road Safety Class" and the two default reminders; `400 VALIDATION` three times |
| T-SAF-02 | BR-SAF-02 | A02, A04 (attended) and archived A09 | Create with those three `student_ids`; create again with `include_attended` true; invite A02 to the first class a second time | `invited` 1, `left_out` A04 `attended` and A09 `archived`; `invited` 2; `invited` 0 |
| T-SAF-03 | BR-SAF-03, BR-WA-47 | Seed class tomorrow 09:00, reminders 1 day before 18:00 and same day 07:00 | Scheduler today at 17:55; at 18:00; at 18:05 | Nothing; one row per invited student with key `safety:{class}:0:0:{student}`, priority 3, `expires_at` = class start; no new rows |
| T-SAF-04 | BR-WA-47 | A class created at 08:00 for 09:00 today with the same two reminders | Scheduler at 08:05 | Only reminder index 1 is queued; index 0 is never queued |
| T-SAF-05 | BR-WA-47 | A class at 09:00 with a reminder "same day 10:00"; invitees: one `present`, one blocked, one archived, one `invited` | Scheduler before and after 09:00 | The 10:00 reminder is never queued; nothing is queued after 09:00; due reminders go only to the one `invited`, active, unblocked student |
| T-SAF-06 | BR-SAF-04 | Seed class tomorrow; the 2026-12-13 class | Mark tomorrow's class; mark every invitee of a class dated today; set one back to `invited` | `422 ATTENDANCE_TOO_EARLY`; status `done` and a `safety.attendance` row; status `scheduled` |
| T-SAF-07 | BR-SAF-05 | A class with 2 `present`, 1 `absent`, 1 `invited` | `EP-SAF-09` with a new date and time | New class with the same name, place and reminders, `copied_from_id` set, `invited` 2 |
| T-SAF-08 | BR-SAF-06, BR-WA-48 | A class with a reminder already queued; a class with none queued | Change `start_time` on each; on the first also send `notify: true` | First: `change_stamp` 1, unsent reminders `cancelled`, next scheduler run uses keys `safety:{class}:1:…`, and `safetychg:{class}:1:{student}` rows for invitees still `invited`. Second: `change_stamp` stays 0 |
| T-SAF-09 | BR-SAF-07, BR-WA-48 | A class with unsent reminders | Cancel with `notify: true`; then PATCH it | Status `cancelled`, reminders `cancelled`, `safetycxl:{class}:{student}` rows; `422 CLASS_NOT_EDITABLE` |
| T-SAF-10 | BR-SAF-08 | A04, A02, A01 | Read each student | `attended` with 2026-12-13; `invited` with tomorrow's date; `none` |
| T-SAF-11 | BR-SAF-09 | An `invited` invitee with a pending reminder; a `present` invitee | Remove each | 204 and the reminder `cancelled`; `422 INVITEE_MARKED` |
| T-SAF-12 | `EP-SAF-10` | Seed | Candidates for the Girls group | A03 with no `attended_on`; A04 with `attended_on` 2026-12-13 |
| T-SAF-13 | BR-WA-17 | A reminder still `pending` at class start | Scheduler after the start; `EP-SAF-03` | Row `expired`; `reminders_sent` shows 1 expired |

### 5.6 Money and salary

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-TXN-01 | BR-TXN-01 | — | An expense for today; one dated tomorrow; one in a switched-off category; an income row in an expense category | Saved with a `transaction.create` row; `400 VALIDATION` three times |
| T-TXN-02 | BR-TXN-02 | A vehicle whose last reading is 45,200 km | Petrol with no vehicle; with no litres; with `kl 10 ab 1234` and 45,100 km; resend with `confirm` | `400 VALIDATION` twice; `409 CONFIRM_REQUIRED` `ODOMETER_LOWER`; saved with `vehicle_no` `KL10AB1234` |
| T-TXN-03 | BR-TXN-03 | — | `EP-TXN-02` with the Salary category | `422 USE_SALARY_ENDPOINT` |
| T-TXN-04 | BR-TXN-04 | An expense; a cancelled expense | Edit the amount; move it to the Salary category; edit the cancelled one | Saved with old and new amount in `audit_log`; `422 CATEGORY_NOT_ALLOWED`; `409 ALREADY_VOIDED` |
| T-TXN-05 | BR-TXN-05 | An expense of 1,200 | Cancel with a reason; read month totals; direct SQL `DELETE` | Row kept with the void columns; totals lower by 1,200; rejected with `TRANSACTION_IMMUTABLE` |
| T-TXN-06 | BR-TXN-06 | December, on top of the seed's own rows (expenses 4,200 and other income 2,800, section 2): fee income 7,000, other income 500, rent 4,000, petrol 1,500, one salary payment 13,000 | Read the month | Expenses 22,700 (18,500 + 4,200), total income 10,300 (7,500 + 2,800), net −12,400; the salary appears in exactly one `transactions` row and once in the total |
| T-TXN-07 | BR-TXN-07 | Seed categories | Add "Tea"; add "Tea" again; rename it; switch it off; rename Petrol | Created; `409 EXISTS`; renamed; absent from `?active=1` while old rows still show it; `403 FORBIDDEN` |
| T-TXN-08 | `EP-TXN-08` | Petrol rows for two vehicles | Read | Two items, each with its latest odometer reading and date |
| T-TXN-09 | BR-TXN-04, BR-TXN-05, BR-VEH-07, BR-JOB-06, S22 | The seed: the Petrol row of L01, the Vehicle maintenance row of L06, the payment of J02; an ordinary expense | `EP-TXN-03` (a new amount) and `EP-TXN-04` (a reason) on each of the three linked rows; `EP-TXN-01`; direct SQL `UPDATE` of the amount of the L01 row | `422 LINKED_ENTRY` six times and the rows unchanged; in the list the three rows carry `link` `{ kind: "vehicle_log", id }`, the same, and `{ kind: "job", id }`, and the ordinary expense has `link: null`; the SQL update is rejected with `LINKED_ENTRY` |
| T-TXN-10 | BR-TXN-03, BR-TXN-07, D-108, D-110 | Seed categories | `EP-TXN-02` with the Paperwork category; `EP-TXN-03` moving an income row into it; `EP-TXN-07` renaming Vehicle maintenance, and switching Paperwork off; `EP-TXN-02` with an ordinary Vehicle maintenance expense | `422 CATEGORY_NOT_ALLOWED` twice; `403 FORBIDDEN` twice; the last is saved with `link: null` |
| T-SAL-01 | BR-SAL-01 | Arun, salary 18,000 | Read December; set payable 17,000 with a note; set 16,000 with no note; on a fresh seed record a first salary payment | Payable 18,000 with no row; row saved with a `salary.payable_set` audit row; `400 VALIDATION`; a `salary_months` row with 18,000 |
| T-SAL-02 | BR-SAL-02 | Arun, December | Advance 5,000; salary 13,000; cancel the advance | Paid 18,000 and pending 0; after the cancellation paid 13,000 and pending 5,000 |
| T-SAL-03 | BR-SAL-03 | Arun, December, nothing paid | Bonus 2,000 | `bonus_paise` 200000, pending still 18,000, month expenses include 2,000 |
| T-SAL-04 | BR-SAL-04 | Arun, December, paid 18,000 | Salary 1,000; resend with `confirm` | `409 CONFIRM_REQUIRED` `SALARY_EXCEEDS_PAYABLE`; saved |
| T-SAL-05 | BR-SAL-05 | Arun joined 2026-08-10 | Pay for 2026-07; for 2027-01; for 2027-02 | `400 VALIDATION`; saved; `400 VALIDATION` |
| T-SAL-06 | BR-SAL-06 | Arun with a November row at 18,000 | Raise the monthly salary to 20,000; read November and December; switch Arun off and pay | November 18,000, December 20,000; `409 CONFIRM_REQUIRED` `STAFF_INACTIVE` |
| T-SAL-07 | `EP-STF-08` | Payments for two staff | Read the month | Each total equals the sum of its column |
| T-SAL-08 | `EP-STF-01..04` | — | Add staff with phone `09847011299`; list; read; edit | Phone stored as `9847011299`; `students_assigned` is right; `login` shows the linked email or null |

### 5.7 Import

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-IMP-01 | BR-IMP-01, 02 | A CSV with quoted commas, Windows line ends and headers "Student Name, Mobile, Amount Paid, Total Fee, Test Date, Date of joining, Classes done" | Parse and map; parse a file of 2,001 data rows | Fields `name`, `whatsapp`, `amount_paid`, `total_fee`, `test_date`, `enrol_date`, `classes_done`; the large file is refused before upload |
| T-IMP-02 | BR-IMP-03 | Rows missing class, date and fee; dates `14/12/2026` and `14-12-2026`; gender `F`, `girl`, blank; an unknown instructor name | Validate | First active class, today, the default fee; both dates read as 2026-12-14; `female`, `female`, a warning; a warning and no instructor |
| T-IMP-03 | BR-IMP-04, 05 | Ten rows: A01's number, a number repeated in rows 3 and 7, a row with no name, a row with a 9-digit phone | Validate | Statuses `duplicate` (existing), `duplicate` on row 7 only, `invalid`, `invalid`, others `valid` or `warning`; `summary` matches |
| T-IMP-04 | BR-IMP-06 | 120 valid rows | Commit as 50, 50, 20 with one `import_uid`; send the second chunk again | 120 students with consecutive codes; the repeat imports 0 |
| T-IMP-05 | BR-IMP-07 | Opening mode; a row with fee 10,000, paid 4,000, 10 classes done, a pass date and a test date | Commit | A payment with `opening` 1, method `other`, note "Opening balance", `paid_on` = `enrol_date`, a receipt number; a `class_log` row of kind `opening` with `delta` 10; stage `test_scheduled`; no outbox row; no group membership; December fee income unchanged |
| T-IMP-06 | BR-IMP-07 | Opening rows with paid above the fee, and classes done above the total | Validate | Both `invalid` |
| T-IMP-07 | BR-IMP-08 | Ten valid rows, normal mode | Validate, then call `EP-WA-12` with `count` 10; commit with `send_welcome` true; on a fresh seed commit with false | An `Estimate` with `count` 10; ten `welcome:` rows; none |
| T-IMP-08 | BR-IMP-09 | A file with 8 good rows and 2 bad | Commit | `bulk_imports` shows total 10, imported 8, skipped 2; the answer lists both skipped rows with reasons; one `import.commit` audit row |
| T-IMP-09 | BR-IMP-04 | A row with A01's number | Commit with `include_duplicates` true | Imported |

### 5.8 Dashboards, reports, settings

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-DSH-01 | BR-DSH-01 | Known rows in November and December | `EP-DASH-01` for December | Each month figure and each `previous` figure equals the hand-computed value |
| T-DSH-02 | BR-DSH-02 | Seed | Same call | Active counts by category; outstanding = sum of active balances; `collection_ratio` = paid ÷ fees of active students; `tests.driving` holds A05, then A03 and A10 in name order, then A04 (A03 has no balance; D-107); `tests.learners` holds A12, then A07 |
| T-DSH-03 | BR-DSH-03 | 20 audit rows including `settings.update` rows | Same call | 15 newest rows from the visible list of `12` §6.3; no `settings.update` |
| T-DSH-04 | BR-DSH-04 | Arun marked 2 classes today | `EP-DASH-02` | `students` 6 (A01, A02, A03, A04, A10, A12), `marked_today` 2, `almost_done` 2 (A03 and A04) |
| T-DSH-05 | BR-DSH-05 | Both branches; one cancelled payment of 2,000 this month | `EP-ADM-07` | Per-branch figures equal each branch's own dashboard; combined = their sum; `voids` = 1 and 200000; senders listed with today's usage |
| T-DSH-06 | BR-DSH-06, BR-WA-61 | A student whose `paid_paise` was changed by direct SQL; idempotency keys 49 hours old; send counts 61 days old; an expired session | Scheduler at 03:00 IST | A `reconcile.mismatch` audit row and the value left as it is; the old rows deleted; `reconcile.last_run` set |
| T-DSH-07 | BR-DSH-07 | One condition at a time | `EP-DASH-03` as staff and as owner | Each of the 14 codes appears under its condition and not otherwise; `RECONCILE_MISMATCH` only for the owner |
| T-DSH-08 | BR-GEN-01 | Clock `2026-12-20T19:00:00Z`; then `2026-12-31T19:00:00Z` | Record a payment with no date; read month figures | `paid_on` 2026-12-21; the second payment counts in January 2027 |
| T-DSH-09 | `EP-REP-01` | Seed plus month rows | Call each of the 15 kinds (the four of D-111 are proved in detail by T-REP-01 to T-REP-04) | Each returns `columns`, `rows`, `totals`; `income-statement` net equals the dashboard; `voids` shows who and why; `petrol` gives cost per km when two readings exist |
| T-DSH-10 | `EP-SET-01`, `EP-SET-02` | — | Replace `class_defaults`; send a wrong shape | Saved with before and after in a `settings.update` row; `400 VALIDATION` |
| T-DSH-11 | `EP-AUD-01` | — | Owner filters by action and date; staff calls it | Matching rows; `403 FORBIDDEN` |
| T-DSH-12 | BR-DSH-07, BR-GRP-04 | The seed (A10, marked Do not message, is a member of the Girls group with no link) | `EP-DASH-03` as staff; mark A10 added with `EP-GRP-09`; `EP-DASH-03` again | An alert `GROUP_TO_ADD` with count 1 and the link `/b/pulikkal/groups`; the alert is gone the second time |
| T-DSH-13 | BR-DSH-02, BR-STU-15 | The seed | `EP-DASH-01` | `students_active` counts current students only (A14, A15 and A16 are left out); `students_learning_licence`, `students_learning` and `students_licence_only` add up to it |
| T-DSH-14 | BR-DSH-08, D-107 | The seed; also a student with a learner's test today who is then marked as passed, a student with a test date of today + 8, and 11 more students with a test date of today + 2 | `EP-DASH-01` | `tests.learners` is A12, then A07; the student who passed is not in it. `tests.driving` is A05, then the 11 by name, then A03 and A10 by name, then A04: A03 is there with no balance, nothing is cut at 10, and the student of today + 8 is in neither list. Every item is a `StudentRow` with `learners_test_date` and `learners_passed_on`. The answer has no `tests_soon` |
| T-DSH-15 | BR-DSH-04, BR-DSH-08, BR-STU-13 | The seed | `EP-DASH-02` as `instructor.a@test` | Every item has `learners_test_date`, `learners_passed_on` and `test_date`; A12 has today + 1; A07 (Suresh's) and A05 (no instructor) are absent; the only money fields are `balance_paise` and `extra_class_fee_paise` |
| T-DSH-16 | BR-DSH-08 | The day helper of `packages/shared/src/student-rules.ts`, today 2026-12-20; the web screens SCR-DASH and SCR-DASH-INSTRUCTOR on the seed | The helper with 2026-12-19, 12-20, 12-21, 12-22, 12-27, 12-28 and no date; render both screens | No group, "Today", "Tomorrow", "Next 7 days", "Next 7 days", no group, no group. On SCR-DASH the Driving row of A03 has no amount and no "Remind", and the row of A05 has both. On SCR-DASH-INSTRUCTOR Arun reads A12 under "Learner's tests" and A03, A10 and A04 under "Driving tests", with no amount and no button in either card |

### 5.9 Vehicle log and paperwork jobs

Sessions: `vehicle.a@test` (Ravi), `staff.a@test` (Priya). Rows L01 to L08 and J01 to J06 are those of section 2.

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-VEH-01 | BR-VEH-01, `EP-SET-02` | The seed's three vehicles | Staff save `vehicles` with a fourth, `kl 10 gh 3456`, diesel; with `KL10AB1234` twice; with `KL10AB1234` changed to `KL10AB9999`; with `KL10CD5678` left out | Saved as `KL10GH3456` with a `settings.update` row; `400 VALIDATION` three times |
| T-VEH-02 | BR-VEH-02, BR-VEH-03, BR-GEN-07 | The seed | As Ravi, `EP-VEH-03` for today: `KL10AB1234`, 45,280 to 45,330, fuel 1,000 for 10 litres in cash, one expense of 150 "Air and wash" in cash; the same request again with the same key | One `vehicle_logs` row with `fuel` `petrol` and Ravi's staff row as driver; one Petrol row (`vehicle_no` `KL10AB1234`, `litres_milli` 10000, `odometer_km` 45330) and one Vehicle maintenance row of 150, both with `vehicle_log_id`, dated today and created in Ravi's name; one `vehicle_log.create` audit row with `actor_role` `vehicle_incharge`; the month's expenses are 5,350 at once; the repeat returns the same entry and writes nothing; no `wa_outbox` row |
| T-VEH-03 | BR-VEH-02 | The seed | As Ravi, an entry dated today − 2; dated tomorrow; for `KL10EF9012` (switched off); for an unknown number; with `end_km` below `start_km`; with fuel and no litres; with an expense and no note; with 11 expenses | `400 VALIDATION` every time; no row |
| T-VEH-04 | BR-VEH-04 | The seed (L07 and L08 are dated today − 1) | As Ravi, an entry for `KL10AB1234` dated today − 1; one for `KL10CD5678` dated today − 1; staff cancel L07; the first request again with a new key; direct SQL insert of a second entry for `KL10AB1234` and that day | `409 VEHICLE_LOG_EXISTS` twice, no row; after the cancellation the entry is saved; the SQL insert fails on the unique index |
| T-VEH-05 | BR-VEH-05, BR-GEN-04 | The seed (the last end km of `KL10AB1234` is 45,280) | As Ravi, an entry for today starting at 45,300; the same with `confirm: ["START_KM_MISMATCH"]`; after staff add a fourth vehicle to `settings.vehicles`, a first entry for it | `409 CONFIRM_REQUIRED` with `START_KM_MISMATCH` and `data` `{ last_end_km: 45280, last_date: today − 1 }`, no row; saved; saved without a question |
| T-VEH-06 | BR-VEH-06, BR-GEN-03, S21 | The seed | Staff cancel L01 with the reason "abc"; with a good reason; again. Direct SQL: `UPDATE` the `end_km` of L02; `DELETE` L02 | `400 VALIDATION`; L01 and its Petrol row get the void columns in one batch, with one `vehicle_log.void` audit row, and the month's expenses fall from 4,200 to 3,200; `409 ALREADY_VOIDED`; both SQL statements are rejected with `VEHICLE_LOG_IMMUTABLE` |
| T-VEH-07 | BR-VEH-08, `EP-VEH-01`, `EP-VEH-02` | The seed | As staff: `EP-VEH-02` for the month; with `voided=all`; with `vehicle_no` = `KL10CD5678`; `EP-VEH-01` | 7 items without L03, totals 300 km, fuel 3,850, 40,500 `litres_milli`, other 350, total 4,200, `cost_per_km_paise` 1400; `by_vehicle` and `by_driver` each hold two rows with the figures of section 2; 8 items with L03 marked cancelled and the same totals; L08 only, with 60 km and `cost_per_km_paise` 3000; two vehicles, `KL10AB1234` with `last_end_km` 45280 and today − 1, `KL10CD5678` with 82060, and `KL10EF9012` absent |
| T-VEH-08 | BR-TXN-06, D-110, `EP-REP-01`, `EP-DASH-01` | The seed | `EP-DASH-01` for December; `EP-REP-01` kind `petrol`; kind `income-statement` | Expenses 4,200, with Petrol 3,850 and Vehicle maintenance 350 in `expense_breakdown`; the petrol report lists `KL10AB1234` with 2 entries, 20.5 litres, 2,050 and a distance of 120 km (45,040 to 45,160), and `KL10CD5678` with one entry; the income statement's December row has the same expenses. No shape changed |
| T-JOB-01 | BR-JOB-01, `EP-SET-02` | The seeded six kinds | Staff save `paperwork_kinds` with a new kind `NOC`, "NOC", 700; with the code `RC` twice; with `RC` left out (J02 uses it); with a fee of −1 | Saved with a `settings.update` row; `400 VALIDATION` three times |
| T-JOB-02 | BR-JOB-02, BR-JOB-03, BR-GEN-07 | The seed | `EP-JOB-02` with kind `RC`, phone `09847 000 107` and no fee; with a fee of 1,200 and a payment of 500 in cash; the second request again with the same key; with a payment of 2,000 on a fee of 1,200; with an unknown kind; with a kind that is switched off; with a 9-digit phone; with `received_on` tomorrow | A job with status `received`, phone `9847000107`, agreed fee 1,000 and a `job.create` audit row; a job with paid 500 and balance 700, whose payment is one income row in the Paperwork category with `job_id`, dated `received_on`; the repeat returns the same job and writes nothing; `422 AMOUNT_EXCEEDS_BALANCE` and no job; `400 VALIDATION` four times |
| T-JOB-03 | BR-JOB-03, BR-TXN-06 | The seed (J02: fee 1,000, paid 500) | `EP-JOB-05` on J02 with 600; with 500; with 1 more; on J05 (cancelled) with 100; on J01 dated tomorrow | `422 AMOUNT_EXCEEDS_BALANCE`; saved with a `job.payment` audit row, paid 1,000, balance 0, and the month's other income 3,300; `422 AMOUNT_EXCEEDS_BALANCE`; `409 WRONG_STATUS`; `400 VALIDATION` |
| T-JOB-04 | BR-JOB-04 | The seed | `EP-JOB-04` on J02: fee 400; fee 1,200 with a new phone; on J05: a new note. Direct SQL `DELETE` of J01; direct SQL `UPDATE` of J02's fee to 100 | `422 FEE_BELOW_PAID`; saved with a `job.update` audit row holding the old and new fee and phone; `409 WRONG_STATUS`; rejected with `JOB_IMMUTABLE`; rejected with `FEE_BELOW_PAID` |
| T-JOB-05 | BR-JOB-05 | The seed | `EP-JOB-04` with `status`: J01 to `finished`; J01 back to `submitted`; J02 to `cancelled` with no reason; J02 to `cancelled` with a reason; J04 (delivered) to `cancelled` with a reason; J05 (cancelled) to `received`; J03 to `delivered` | Saved (two steps at once) with a `job.status` audit row; `409 WRONG_STATUS`; `400 VALIDATION`; saved, with J02's payment of 500 still there, paid 500 and balance 0; `409 WRONG_STATUS` twice; saved |
| T-JOB-06 | BR-JOB-06, BR-GEN-03 | The seed | `EP-JOB-06` for J02's payment with a reason; again; for J03's payment through J02's address; for J05's payment (a cancelled job) | The row gets the void columns with a `job.payment_void` audit row, J02 has paid 0 and balance 1,000, and the month's other income is 2,300; `409 ALREADY_VOIDED`; `404 NOT_FOUND`; saved |
| T-JOB-07 | BR-JOB-08, `EP-JOB-01`, `EP-JOB-03` | The seed | `EP-JOB-01` with no filter; `status=delivered`; `kind=HP`; `q=9847000103`; `q=kl10bb`; `from` and `to` = today − 1; `EP-JOB-03` for J06 | Six jobs, newest `received_on` first, totals `agreed_paise` 480000, `paid_paise` 280000, `balance_paise` 220000; J04 and J06; J03; J03; J02; J01; J06 with two payments, one of them cancelled, paid 300 and balance 200 |
| T-JOB-08 | BR-JOB-03, BR-JOB-07, BR-TXN-06, D-108 | The seed | `EP-DASH-01` for December; `EP-ADM-07`; `EP-REP-01` kind `income-statement`; count `wa_outbox` rows after T-JOB-02 to T-JOB-06 | `other_income_paise` is 280000 in all three, with no change of shape; no job endpoint wrote a `wa_outbox` row |

### 5.10 Reports and Excel files (D-111)

Sessions: `staff.a@test` (Priya). Seed and test clock of section 2 (December 2026). T-REP-01 to T-REP-07 run against the API (`apps/api/test/reports/`) and, with the same expected figures, against the mock (T-MOCK-01 covers the four new kinds in the three data sets). T-XLS-01 to T-XLS-09 are Vitest cases in `apps/web`: T-XLS-01 to T-XLS-07 on `src/lib/xlsx-export.ts` and `csv-export.ts`, the file read back with `read-excel-file`; T-XLS-08 and T-XLS-09 on the component.

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-REP-01 | `EP-REP-01` `other-income`, BR-TXN-06, D-108, D-111 | The seed | Kind `other-income` for 2026-12-01 to 2026-12-31; again with `category_id` of Paperwork; again after a rent income of 500 is added and then cancelled | Columns Date, Category, Note, Method, Amount, Entered by, Job; five rows, the payments of J02 to J06, newest first (the cancelled 200 of J06 is not listed); `totals` Amount 280000, equal to `other_income_paise` of `EP-DASH-01`; the Paperwork filter returns the same five rows; the cancelled row never appears; each paperwork row carries the customer's name in Job |
| T-REP-02 | `EP-REP-01` `vehicle-log`, BR-VEH-08, D-111 | The seed | Kind `vehicle-log` for December; with `vehicle_no` = `KL10CD5678`; with `staff_id` of Ravi | Seven rows (L03 is cancelled and absent), newest `log_date` first; `totals` Km 300, Fuel 385000, Litres 40.5, Other expenses 35000, Total 420000, Cost per km 1400, equal to `totals` of `EP-VEH-02` (T-VEH-07); Start km and End km empty in the total row; the filters return 1 row and 6 rows |
| T-REP-03 | `EP-REP-01` `driver-expense`, D-111 | The seed | Kind `driver-expense` for December; with `vehicle_no` = `KL10AB1234` | Two rows, by driver name: Ravi with `KL10AB1234` (6 entries, 240 km, fuel 2,050, 20.5 litres, other 350, total 2,400, cost per km 10) and Suresh with `KL10CD5678` (1 entry, 60 km, fuel 1,800, 20 litres, other 0, total 1,800, cost per km 30); `totals` 7 entries, 300 km, fuel 3,850, 40.5 litres, other 350, total 4,200, cost per km 14; the filter returns only Ravi's row |
| T-REP-04 | `EP-REP-01` `paperwork`, BR-JOB-03, D-111 | The seed | Kind `paperwork` for December; for a month with no job | Six rows, newest `received_on` first; J05 (cancelled) shows Agreed fee 0, Balance 0 and the status; `totals` Agreed fee 480000, Paid 280000, Balance 220000, equal to `totals` of `EP-JOB-01` (T-JOB-07) and to the sums of the three columns; the empty month gives no rows and a total row of zeros |
| T-REP-05 | `EP-REP-01` `expenses`, `petrol`, D-111 | The seed | Kinds `expenses` and `petrol` for December; again with a rent expense of 4,000 added | `expenses` total 420000, then 820000, equal to `expenses_paise` of `EP-DASH-01`; `petrol` total 385000, as in T-VEH-08. These are the figures of the "total expense" files of the Expenses and Petrol tabs |
| T-REP-06 | `EP-REP-01`, D-111 | The seed; rows in January and in June 2026 | Each of the 15 kinds with `from` 2026-01-01 and `to` 2026-12-31 (a whole year); `instructor.a@test` and `vehicle.a@test` on each of the four new kinds; `owner@test` | One response for each year request, with all rows, no cursor and no `400` for the length of the range; `403 FORBIDDEN` for the two roles on every kind; `200` for staff and the owner |
| T-REP-07 | `EP-REP-01`, rule 2 of `AGENTS.md`, D-111 | Both branches with their own seed rows | Each of the four new kinds as staff of `pulikkal` with `X-Branch: branch2`; as the owner for each branch | Staff see only their own branch (the header is ignored for them); the owner sees each branch's own rows; no row of one branch in the other's answer |
| T-XLS-01 | `09` SCR-REPORTS "Export Excel", D-111 | An answer with one column of each type (`text`, `money`, `number`, `date`), three rows and a total row; branch name Pulikkal, title Expenses, December 2026 | Make the `.xlsx` and read it back | One worksheet named "Expenses"; A1 is `Pulikkal Motor Driving School — Pulikkal — Expenses — December 2026`; row 2 holds the labels in order; rows 3 to 5 the data in the answer's order; row 6 the total row; nothing below it |
| T-XLS-02 | `09` "Export Excel" | Money values 123456, 5, 0, -250 paise and null | Make the file and read it back | The cells are numbers 1234.56, 0.05, 0, -2.5 and an empty cell, never text; the number format of the column is `#,##0.00`; a `number` column holds numbers (litres with up to three decimals) |
| T-XLS-03 | `09` "Export Excel" | A `date` column with `2026-12-05` and `2027-01-01` | Make the file with the process time zone set to `UTC`, `Asia/Kolkata` and `America/Los_Angeles`, and read it back | Both cells are real dates showing `2026-12-05` and `2027-01-01` in every time zone |
| T-XLS-04 | `09` "Export Excel" | A note column with an 80-character text, a short text column, a money column, a date column | Make the file | Widths: the note column 50 (the maximum); the short column at least 10; the money column at least 14; the date column 12; no column below the length of its label plus 2 unless the minimum applies |
| T-XLS-05 | `09` "Export Excel", T-E2E-13 | The same answer with `totals` set, then with `totals` null | Make the file | With totals: the last row is bold, the label of the answer in its first column, the numbers of `totals` as numbers (not formulas), equal to the on-screen total row. Without: no total row. The writer never adds up the rows itself |
| T-XLS-06 | `09` "Export Excel" | Slug `pulikkal`, kind `expenses`; Month 2026-12; Whole year 2026; Month 2028-02; kind `dues` on 2026-12-24 | Build the file name and the heading | `pulikkal-expenses-2026-12-01-to-2026-12-31.xlsx` with `December 2026`; `pulikkal-expenses-2026-01-01-to-2026-12-31.xlsx` with `Whole year 2026`; `…2028-02-01-to-2028-02-29.xlsx`; for `dues` the same name as the CSV and `As on 24 Dec 2026` |
| T-XLS-07 | `09` "Export Excel" (one table for both files), D-111 | The answers of seven kinds, among them `collections` and `petrol` | Make the CSV and the Excel file from the same answer | The CSV is byte for byte what `reportToCsv` made before D-111 (a stored sample); every cell of the Excel file equals the CSV value of the same cell (rupees with 2 decimals, dates as `YYYY-MM-DD`), row for row |
| T-XLS-08 | `07` CMP-ExportExcel, V-24, D-111 | The component with a mock of the module `write-excel-file`; then the production build | Render the page and press "Download Excel" only; press "Download"; make the file fail; build with `pnpm --filter @pulikkal/web build` and read the entry chunk and the chunk list | Before "Download" the module is not loaded; after it, loaded once and the button is disabled while the file is made; on failure the toast "Could not make the file." and the popover stays open; in the build the library is in its own chunk, absent from `index-*.js` and `login.page-*.js`, whose gzipped size is at most 250 KB (T-OPS-10) |
| T-XLS-09 | `07` CMP-ExportExcel, `09` SCR-MONEY, SCR-STAFF, SCR-JOBS | The control with the page's month 2026-12; the Vehicle log tab with vehicle `KL10AB1234`; a Month of February 2028 | Press "Download Excel"; switch to "Whole year"; press "Download"; choose February 2028 | The Month field starts at the page's month; Whole year shows the year choice; `EP-REP-01` is called once with `from` 2026-01-01, `to` 2026-12-31 and the tab's filters (`vehicle_no`); February 2028 gives `to` 2028-02-29; a page with no month (Reports, Jobs) starts at this month; the control is absent for an instructor and for a Vehicle In-charge |

## 6. WhatsApp cases

### 6.1 Senders, outbox, templates, automations

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-WA-01 | BR-WA-01, 04 | Sender 1 on both branches, pending rows in both; then `branch2` moved to sender 2 | Pull for sender 1 before and after | Before: jobs from both branches. After: `branch2` rows go out only through sender 2 |
| T-WA-02 | BR-WA-02 | A new sender | `EP-ADM-14` with `qr`; pull reporting `pairing` with a QR; pull reporting `connected` with a phone | `desired` `link`; `qr_payload` stored, `link_expires_at` = now + 60 s, `poll_after_s` 2; then `status` `connected`, `desired` `idle`, QR cleared, `poll_after_s` 15 |
| T-WA-03 | BR-WA-03 | A new sender | `EP-ADM-14` with `code` and a phone; pull reporting a pairing code | `link_phone` returned to the gateway; `EP-ADM-12` shows the code |
| T-WA-04 | BR-WA-05 | A connected sender | Pull reporting `logged_out` | `status` `logged_out`, `paused` 1, reason `logged_out`, `last_seen_at` updated |
| T-WA-05 | BR-WA-06 | A connected sender | `EP-ADM-15`; pull reporting `idle` | `desired` `logout`; then `status` `unlinked` and `phone` null |
| T-WA-06 | BR-WA-10 | A branch with no sender; a template switched off; A10; A11; a paused sender | Record a payment in each situation | Message `no_sender`, `off`, `blocked`, `invalid_number` with no outbox row each time; with the paused sender `queued` and one row |
| T-WA-07 | BR-WA-11 | — | Trigger each of the fourteen messages of `06` §3.1; insert one key twice | Each row carries exactly the documented key format; the second insert adds nothing |
| T-WA-08 | BR-WA-12 | Rows in `sent`, `pending`, `cancelled` | Cancel the `sent` row; retry the `pending` row; mark the `cancelled` row as sent | Each `409 WRONG_STATUS` and the row unchanged |
| T-WA-09 | BR-WA-13 | Three pending rows | Pull; pull again; scheduler 11 minutes later with no ack | Rows `leased` with a token; second pull returns none of them; rows back to `pending` with `attempts` unchanged |
| T-WA-10 | BR-WA-14 | A leased row | Ack `sent` with the token; ack another row with a wrong token | `sent`, `sent_at`, `wa_message_id`, `wa_send_counts` +1 for the IST day and hour, `consecutive_failures` 0; the wrong-token ack answers 200 and changes nothing |
| T-WA-11 | BR-WA-15 | Leased rows | Ack `failed` `TIMEOUT` three times on one row; `REJECTED` on another; `EXPIRED` on a third; staff retry the failed one | `pending` at +5 minutes, `pending` at +10 minutes, then `failed`; `failed` at once; `expired`; after retry `pending`, `attempts` 0, `expires_at` = now + 24 hours |
| T-WA-12 | BR-WA-16 | A pending row for a student archived afterwards | Pull | Row `skipped` with the reason; not handed out |
| T-WA-13 | BR-WA-17 | A pending row past `expires_at` | Scheduler; and separately a pull | `expired` in both cases |
| T-WA-14 | BR-WA-18 | A `failed` row to a phone; a `sent` row | Read both; `EP-WA-09` on the failed one | `manual_link` = `https://wa.me/91{phone}?text={encoded body}` on the first, null on the second; then `sent_manual` |
| T-WA-15 | BR-WA-19, BR-STU-14 | A student with three pending rows, one leased | Ack `failed` `NOT_ON_WHATSAPP` | That row `failed`; `wa_invalid` 1; the other rows `cancelled`; a `wa.number_invalid` audit row; `consecutive_failures` unchanged |
| T-WA-16 | BR-WA-20, 21 | A fresh branch | `EP-WA-02` | Twelve kinds, all enabled, each with the variable list of `06` §5.2 |
| T-WA-17 | BR-WA-22 | A01 (no test date); a class with no place | Render `fee_reminder`; render `safety_class_reminder`; save a body of 1,001 characters | No "ടെസ്റ്റ് തീയതി" line; no "സ്ഥലം" line; no double blank lines; `400 VALIDATION` |
| T-WA-18 | BR-WA-23 | — | Render values 500000 and 500050 paise, 2026-12-20, 09:00, methods `cash`, `upi`, `bank`, `other` | `₹5,000`, `₹5,000.50`, `20-12-2026`, `9:00 AM`, `പണം`, `UPI`, `ബാങ്ക്`, `മറ്റുള്ളവ` |
| T-WA-19 | BR-WA-24 | `payment_received` switched off | Record a payment | Saved; message `off`; no row |
| T-WA-20 | BR-WA-25 | — | Preview `payment_received` with A02; with no student | A02's real name and amounts; Rahul Kumar with ₹10,000, ₹5,000, ₹5,000 |
| T-WA-21 | BR-WA-26 | — | Staff saves a template; owner saves with `{nope}`; with `{group_link}` in `fee_reminder`; with a valid Malayalam body | `403 FORBIDDEN`; `422 TEMPLATE_UNKNOWN_VARIABLE` twice; saved byte for byte with a `template.update` row holding the old and new body |
| T-WA-22 | BR-WA-40, BR-STU-06 | Default settings; then an initial payment of 3,000 on a fee of 10,000; then `send_on_enrol` false; then `welcome` switched off with an initial payment | Create a student each time | A `welcome:{uid}` row, priority 2, with the code (no `§CODE§`), the fee lines and the link. With the initial payment: still exactly one row, showing ₹3,000 paid and ₹7,000 balance, and no `pay:` row. No row. A `pay:{uid}` row |
| T-WA-23 | BR-WA-41, BR-FEE-04 | A02 | Record a payment; record one that fails inside the batch | Answer `message: "queued"`; row `pay:{uid}`, priority 1, `expires_at` = now + 48 hours, target A02's number, text holding the receipt number and no `§RECEIPT§`. The failed payment leaves no outbox row |
| T-WA-24 | BR-WA-46 | A `ready` group | Add a member | Text holds the group name and link; priority 2; `expires_at` = now + 72 hours |
| T-WA-25 | BR-WA-49 | Seed | Announce to `all_active` with `dry_run` true; then false; to the Boys group with `to_group_chat`; the same for a `manual` group; a 1,001-character body; a body with `{balance}` | Count and estimate with A10, A11 skipped and nothing queued; rows `ann:{uid}:{student}` priority 5; one row with `target_type` `group` and key `ann:{uid}:g{group}`; `422 GROUP_NOT_READY`; `400 VALIDATION`; `422 TEMPLATE_UNKNOWN_VARIABLE` |
| T-WA-26 | `EP-WA-11` | A01 | Resend `welcome` twice today | First queues `tpl:welcome:{student}:2026-12-20`; second queues nothing |
| T-WA-27 | BR-WA-52, BR-WA-54 | The gateway source | Static scan | The only call that adds participants to a group is inside `addToGroup` of `baileys-provider.ts`; it takes one phone, and it is reached only from an `add_member` job |
| T-WA-28 | BR-WA-60 | Stale leases, expired rows, due reminders | Run the scheduler twice with the same clock | The first run does all five steps in order; the second changes nothing |
| T-WA-29 | `EP-WA-01`, `EP-WA-06` | Mixed rows | Read status; list with `status=failed` and with a student filter | Sender figures and queue counts are right; the list matches the filter, newest first |
| T-WA-30 | BR-WA-62, BR-WA-22 (D-073) | A04; A10 (`wa_blocked`) | Staff adds 1 extra class to A04 at the default fee; then 1 at ₹0; then 1 to A10 | The first body has the count, ₹500 and the new totals; the second has no fee line; A10 gets no outbox row and the answer's `message` is `blocked` |
| T-WA-31 | BR-WA-07, D-097 | `staff.b@test` (branch2 has no sender); `staff.a@test` (sender connected) | `EP-WA-14`; `EP-WA-13` with `qr` as `staff.b@test`; `EP-WA-14` again; `EP-WA-13` as `staff.a@test` | `status` `none`; a sender "Branch 2 number" with the default limits is created and given to branch2 and the answer has `status` `pairing` with a `qr_payload`; the second read shows the QR; `409 WRONG_STATUS` for the connected sender; one `sender.link` audit row with the staff member's name in the central log |
| T-WA-32 | BR-WA-07, S9 | `instructor.a@test`; `staff.a@test` | `EP-WA-13` and `EP-WA-14` as the instructor; `EP-ADM-13` and `EP-ADM-15` as staff | `403 FORBIDDEN` every time: an instructor never links, and staff never change limits or log a number out |
| T-WA-33 | BR-WA-63, BR-WA-60, D-107 | The seed (A12: learner's test tomorrow; A05: driving test tomorrow, `test_scheduled`, balance 3,500); `fee_reminder` and `test_reminder` at their defaults | Scheduler at 10:00 IST; at 17:55; at 18:00; at 18:05 | At 10:00 A05 gets the `fee:` row of BR-WA-44 and no test reminder exists; nothing new at 17:55; at 18:00 one row `ltest:{A12}:2026-12-21` (`learners_test_reminder`) and one row `dtest:{A05}:2026-12-21` (`driving_test_reminder`), each with priority 3, `expires_at` 2026-12-21T03:30:00Z (09:00 IST), `related_type` `student`, `created_by` null and a Malayalam body that holds `21-12-2026`; A05 so has a balance reminder and a test reminder on the same day; nothing new at 18:05 |
| T-WA-34 | BR-WA-63, BR-WA-10 | After 18:00 of T-WA-33: A12's learner's test moved to 2026-12-22 with `EP-STU-21`. Also, each with a test tomorrow on a fresh seed: A10 (`wa_blocked`), A03 with the stage set to `test_passed`, and a student with a learner's test tomorrow who already has a pass date | Scheduler at 18:10; scheduler at 18:00 on 2026-12-21; scheduler at 18:00 on the fresh seed | Nothing new at 18:10; on the next day a second row for A12 with the key `ltest:{A12}:2026-12-22`, the first row left as it was; on the fresh seed no row for A10, for A03 or for the student who has passed |
| T-WA-35 | BR-WA-63, BR-WA-24, `03` §3.1 | The seed | `staff.a@test` sends `EP-SET-02` for `test_reminder`; `owner@test` saves `{"enabled":false,"send_time":"18:00"}`; scheduler at 18:00; the owner saves `enabled` true and switches the template `driving_test_reminder` off; scheduler at 18:05; the owner saves `send_time` `25:00` | `403 FORBIDDEN`; saved with a `settings.update` audit row; no test reminder queued; then only the `ltest:` row for A12 and no `dtest:` row; `400 VALIDATION` |

### 6.2 Safety limits

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-WA-LIM-01 | BR-WA-30 | — | PATCH `per_hour` 0 and 201; `adds_per_day` −1 and 201; `gap_min_s` 2; `gap_max_s` below `gap_min_s`; `send_to_min` at or below `send_from_min`; a valid change by staff; by the owner | `400 VALIDATION` each; `403 FORBIDDEN`; saved with a `sender.update` row |
| T-WA-LIM-02 | BR-WA-31 | `per_hour` 3, five pending | Pull and ack; pull in the same hour; pull in the next IST hour | 3 jobs; 0; 2 |
| T-WA-LIM-03 | BR-WA-31 | `per_hour` 3, five pending | Pull with `max_jobs` 2 and do not ack; pull again | 2 jobs; then 1 |
| T-WA-LIM-04 | BR-WA-32 | `per_day` 4, `per_hour` 3, ten pending | Pulls in hours 1, 2, 3; a pull on the next IST date | 3; 1; 0; jobs again |
| T-WA-LIM-05 | BR-WA-34 | Default hours, pending rows and one `add_member` job | Pull at 07:59, 08:00, 20:59 and 21:00 IST | 0; jobs; jobs; 0. The group job is held in the same way |
| T-WA-LIM-06 | BR-WA-35 | Rows with priorities 5, 4, 1, 3, 2 in two branches; two rows of priority 2 with different `send_after` | Pull | Order 1, 2 (earlier `send_after` first), 2, 3, 4, 5, merged across the branches |
| T-WA-LIM-07 | BR-WA-36 | `autopause_failures` 5 | Four failures, one `sent`, five failures; then five `NOT_ON_WHATSAPP`; then the owner sets `paused` false | Not paused after the first four; paused with reason `failures` after the five and the next pull gets 0 jobs; `NOT_ON_WHATSAPP` does not count; un-pausing sets `consecutive_failures` 0 |
| T-WA-LIM-08 | BR-WA-37 | Sender 1 running; sender 2 paused for `failures` | `EP-ADM-16` true, then false | Both paused, sender 1 with reason `manual`; afterwards sender 1 runs and sender 2 stays paused |
| T-WA-LIM-09 | BR-WA-38 | Limits 30 an hour, 150 a day, gaps 10 to 30 s | `estimate()` for 60 new at 10:00 with nothing waiting; at 20:30; with 20 already waiting; with the sender paused | About 120 minutes (110 to 130), `spills_to_next_day` false; finishes about 09:30 next day, `spills_to_next_day` true; later than the first result; `minutes` −1 |
| T-WA-LIM-10 | BR-WA-33 | Gateway with the fake provider and fake timers, gaps 10 to 30 s, five jobs | Run the send loop | One send at a time; each wait between 10 and 30 whole seconds |
| T-WA-LIM-11 | `12` §12 item 8 | `per_hour` 3, five pending | Two pulls at the same moment | Three distinct rows handed out in total; no row twice |
| T-WA-LIM-12 | BR-WA-39 | `SCR-ADMIN-WA` | Open the limits form | The four advice lines are shown beside the limits |

### 6.3 Gateway service

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-GW-01 | `05` §6 | — | Pull with no secret; with a wrong secret | `401 UNAUTHENTICATED` both |
| T-GW-02 | `EP-GW-01` | Two senders, the gateway reports one | Pull; pull with `max_jobs` 11; pull reporting the sender `ready` false | Both senders in the answer; `400 VALIDATION`; no jobs for the sender that is not ready |
| T-GW-03 | `06` §4.3 journal | A job sent by the fake provider, process stopped before the ack | Restart; the lease returns; the job is leased again | The gateway acks `sent`; the provider's send was called once in total |
| T-GW-04 | `06` §4.3 | A job whose `expires_at` has passed | Process it | Ack `failed` `EXPIRED`; no send |
| T-GW-05 | `06` §4.3 | The provider says a number does not exist; another exists | Two jobs to the second number | First number: ack `NOT_ON_WHATSAPP`, no send. Second number: checked once, sent twice |
| T-GW-06 | `06` §4.3 | Simulated closes with codes 401, 440, 403, 408, 515 | Observe | 401: keys deleted, `logged_out`. 440 and 403: `disconnected`, no reconnect. 408: reconnect after 5, 15, 45, 120 s. 515: reconnect at once |
| T-GW-07 | `06` §4.3 | The API returns errors | Observe pulls | Retries from 5 to 60 s; sessions untouched |
| T-GW-08 | `06` §4.3 | A send to `9847011201` with a Malayalam body | Read the log lines | No body text; the number appears only as its last 4 digits |
| T-GW-09 | BR-WA-55 | A `check_members` job; the provider returns three numbers, then rejects with `NOT_GROUP_ADMIN` | Process | Ack `sent` with `members` of those three 10-digit numbers; ack `failed` with `NOT_GROUP_ADMIN`. The provider has no `createGroup` |
| T-GW-10 | BR-WA-02 | `desired` `link` | Pulls for 3 minutes with no scan | `link()` called once; QR reported; after 3 minutes the attempt stops and the state is `idle` |
| T-GW-11 | `EP-GW-01` receipts | A `sent` row | Pull with a receipt for its `uid` | `delivered_at` set |
| T-GW-12 | `06` §12 | `MAX_JOBS` unset | Pull | `max_jobs` 5 |

### 6.4 Files and operations

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-FILE-01 | `EP-FILE-01`, S11 | — | Upload a 1 MB JPEG as `bill`; a file of 5,242,880 bytes plus 1 byte; a program renamed `.jpg`; a PDF | Key `bill/2026/12/{uuid}.jpg` in the branch bucket; `422 FILE_TOO_LARGE`; `422 FILE_TYPE`; accepted |
| T-FILE-02 | `EP-FILE-02` | An uploaded file | Staff downloads; an instructor downloads; an unknown key | Bytes with `Cache-Control: private, max-age=300`, `X-Content-Type-Options: nosniff` and `Content-Disposition`; `403 FORBIDDEN`; `404 NOT_FOUND` |
| T-FILE-03 | `12` §8 | A 4,000 px photo | Choose it in the bill field | The uploaded image is at most 1600 px on its long side |
| T-OPS-01 | `03` §7 | Empty local databases | Apply every migration; select from every Drizzle table | No error; seeds present: 2 counters, 11 settings keys (`vehicles` an empty list, six `paperwork_kinds`; 9 before D-108 and D-110), 12 categories (11 before D-108 added Paperwork), four of them system categories, 12 templates |
| T-OPS-02 | `02` §11 | The backup workflow on staging | Run it | Three SQL files in `pulikkal-backups`; files older than 12 weeks removed |
| T-OPS-03 | `02` §11 | The latest export | Restore it into a scratch database | Row count of every table equals the source at export time |
| T-OPS-04 | `02` §11 | Staging | Time Travel restore to one hour earlier | The database returns to that state |
| T-OPS-05 | `12` §4 | Staging | 11 sign-in requests in one minute from one address | The 11th gets `429 RATE_LIMITED` |
| T-OPS-06 | `02` §12 | Staging | Open `/b/pulikkal/students` directly; call `/api/nope` | The app shell loads; a JSON `404 NOT_FOUND`, not HTML |
| T-OPS-07 | `02` §10 | A simulated database limit error | Any request; the web app | `503 SERVICE_LIMIT`; the full-page message |
| T-OPS-08 | `02` §10, V-9 | Staging | One scripted working day (section 10) | Rows read under 200,000; rows written under 5,000; requests under 20,000; whether static assets counted is recorded |
| T-OPS-09 | `15` §7 | The gateway on the VPS | Kill the process | Running again within 10 seconds; still linked |
| T-OPS-10 | NFR-5 | A production build | Measure | Initial JavaScript (entry plus login page, D-076) is at most 250 KB gzipped; Recharts, `qrcode`, `read-excel-file` and `write-excel-file` are separate lazy chunks (V-24, D-111) |
| T-OPS-11 | NFR-5 | Throttled 4G (1.6 Mbps, 150 ms, 4× slower CPU), 360 px | Open the dashboard signed in | Content visible within 2 seconds |
| T-OPS-12 | `02` §10 | A query counter in tests | Call every endpoint | No request makes more than 20 database queries |
| T-OPS-13 | NFR-5 | A phone-sized browser | Tap +1 class, Save payment | Visible feedback within 100 ms |
| T-OPS-14 | `02` §10 | 2,000 students, 6,000 payments | List students, dues, dashboard | Each under 300 ms on the local Worker and under 5,000 rows read |

## 7. WhatsApp on real phones

Needs: staging, the VPS gateway, a spare SIM already on WhatsApp (the sender), two other phones (R1 as a male student, R2 as a female student). Run by `qa-tester` with the owner. Each result is recorded with the time.

The second half of T-WA-DEV-07, and T-WA-DEV-17 and 18, prove direct adding (D-103). If WhatsApp does not allow it on the spare number, or the number is logged out, restricted or banned, the fallback of V-22 is taken: `adds_per_day` is set to 0 on every sender, the result is written into `00` section 7, the owner is told, and those cases are recorded as "not passed, fallback taken". The work then goes on with the link as the path; the first half of T-WA-DEV-07 must still pass. No add is tried again on another number without the owner.

| ID | Do | Pass when |
|---|---|---|
| T-WA-DEV-01 | Link the sender by QR from `SCR-ADMIN-WA` | QR shown within 10 s; `connected` within 15 s of the scan; the number is shown |
| T-WA-DEV-02 | Log out, then link by pairing code | The 8-character code is shown; entering it on the phone connects |
| T-WA-DEV-03 | Enrol R1 with an initial payment | Exactly one message; Malayalam reads correctly; amounts right; the MVD LEADS link opens the Play Store |
| T-WA-DEV-04 | Record a second payment for R1 | One message with the receipt number, total paid and balance |
| T-WA-DEV-05 | Cancel that payment; refund ₹500 | One cancellation message; one refund message; amounts right |
| T-WA-DEV-06 | Make a Boys and a Girls group on the sender phone, make the number an admin, paste both links in a batch period; enrol a boy (V-22, V-23); press Check who joined (V-21) | The boy is added to the Boys group directly; the check lists him as In the group; for a phone that refuses, the link arrives. Results go into `00` section 7 |
| T-WA-DEV-07 | Mark R1 and R2 as passed, first with `adds_per_day` = 0, then two more test students with the default 20 | With 0: each receives the link of the right group and can join by tapping. With 20, on the spare number only: each is in the right group within the gap times, without tapping anything |
| T-WA-DEV-08 | Create a Road Safety Class 30 minutes ahead with a reminder due 10 minutes from now | Each invitee gets one personal message within 5 minutes of the due time plus the gap; nothing in the group; nothing after the start time |
| T-WA-DEV-09 | Set `per_hour` to 3 and announce to 5 numbers | The estimate is shown; 3 arrive, 2 wait and arrive in the next hour |
| T-WA-DEV-10 | Set sending hours to end 5 minutes from now, then record a payment after that | The message waits and goes out when the hours are moved to include now |
| T-WA-DEV-11 | Stop the gateway service for 5 minutes; record a payment; start it. Then remove the linked device on the phone | Alert within 3 minutes; payment saved; one message after restart. Then status `logged_out`, sender paused; linking again resumes sending |
| T-WA-DEV-12 | Start the gateway with the test flag `CRASH_AFTER_SEND=1` and send one message | The process dies after sending; after restart the row becomes `sent` and the phone has the message once |
| T-WA-DEV-13 | Enrol a student whose number is not on WhatsApp | Row `failed`; warning badge on the student |
| T-WA-DEV-14 | While disconnected, use "Open in WhatsApp", send, "Mark as sent" | The chat opens with the text filled in; the row shows `sent_manual` |
| T-WA-DEV-15 | Announce with "post in the group chat" | One message in the group |
| T-WA-DEV-16 | Leave the sender linked for 24 hours with 20 messages spread over the day (V-8) | No logout; the result and the phone habits are written into the owner runbook (`P4-T10`) |
| T-WA-DEV-17 | V-22, V-23, on the spare number only. Set one test phone's WhatsApp setting "Who can add me to groups" to "My contacts", without the spare number saved on it, and mark that student and two others as passed. Paste the link of a group in which the spare number is an admin, and of one in which it is only a member, and press "Add on WhatsApp" for a student of each | The two other students are in the group. The first is not added, receives the link, and shows "WhatsApp did not allow adding.". The student of the admin group is added; the student of the other group receives the link and shows "The school's number is not an admin of this group.". The result is written into `00` section 7 (V-23, and for V-22 that a refused add is told apart from other failures) |
| T-WA-DEV-18 | V-22, on the spare number only, after T-WA-DEV-17 has passed. Keep `adds_per_day` = 20 with real adds for seven days | No logout, restriction or ban of the spare number in the seven days. The result is written into `00` section 7 (V-22). Only after this may a number of the school have `adds_per_day` above 0 |

## 8. Responsive and accessibility checklist

Run by `responsive-checker` on every screen, for every role that can open it, at **360, 768, 1280 and 1920 px**. A screenshot is saved for every failure.

**Scripted part (D-070).** `pnpm e2e:mock` runs `e2e/responsive.spec.ts` over the entries of `e2e/screens.ts` at 360, 768, 1024, 1280 and 1920 px (`17` section 3). It covers four checks of the table below and saves a picture of every case in `docs/reports/screens/`:

| Check | What the script does |
|---|---|
| T-UI-01 | Compares `scrollWidth` with `innerWidth` |
| T-UI-02 | For a screen inside the app frame: bottom navigation below 768 px, the menu button from 768 to 1023 px, the fixed sidebar from 1024 px. Dialogs as bottom sheets are not covered |
| T-UI-03 | Below 768 px, measures the area in which each control can be hit: its own box with any invisible padding, or else the control together with its label (a checkbox row). Neighbours that lie over the area make it fail. Left out: a link inside a sentence, and a control drawn for screen readers only |
| T-UI-16 | Runs axe on the screen as it first appears. A dialog, a drawer or a menu is scanned only by a component test that opens it |

Every other check, and "does it look right", stays with `responsive-checker` or the owner. A screen is not passed on the script alone.

| ID | Check | Pass when |
|---|---|---|
| T-UI-01 | No sideways scroll | `document.documentElement.scrollWidth` ≤ `window.innerWidth` |
| T-UI-02 | Layout mode | Below 768 px: bottom navigation, no sidebar, dialogs as bottom sheets. 768 to 1023 px: sidebar opens as a drawer. 1024 px and up: fixed sidebar |
| T-UI-03 | Touch targets | Every button, link and control is at least 44 × 44 px below 768 px |
| T-UI-04 | Long content | A 40-character name, `₹10,00,000`, and a Malayalam message body show without clipping or overlap |
| T-UI-05 | Tables | Below 768 px a table is cards, or scrolls inside its own box |
| T-UI-06 | Dialogs and sheets | Never taller than the screen; action buttons reachable; with the viewport at 360 × 420 (keyboard open) the focused field and the submit button stay visible |
| T-UI-07 | Bottom navigation | The last row or button of the page is fully visible when scrolled to the end |
| T-UI-08 | Charts and gauge | Fit their card at every width; labels readable |
| T-UI-09 | Keyboard | Everything reachable with Tab in visual order; focus ring visible; Esc closes a dialog and focus returns to the control that opened it; focus stays inside an open dialog |
| T-UI-10 | Contrast | Text at least 4.5:1; large text and icons at least 3:1 |
| T-UI-11 | Names and errors | Every input has a label; every icon-only button has a name; a field error is tied to its field and announced |
| T-UI-12 | Reduced motion | With "reduce motion" on, no movement animation runs except the button spinner (`08`, section 3), and numbers show their final value at once |
| T-UI-13 | States | Each list shows its loading, empty and error state when the network is forced into each |
| T-UI-14 | Zoom | At 200% zoom on 1280 px nothing is lost or unreachable |
| T-UI-15 | Wide screens | At 1920 px content uses the width set in `07` and no text line runs longer than 120 characters |
| T-UI-16 | Automated scan | axe reports no serious or critical issue |
| T-UI-17 | Roles | Each screen is checked as every role that may open it; a role that may not open it is sent to the page named in the route table of `09` section 3 |
| T-UI-18 | Android | The device script in section 9 passes on both phones |
| T-UI-19 | Windows app | The window at its minimum size (`11`) and maximised passes T-UI-01 to T-UI-09 |

Extra things to look for on each screen:

| Screen | Roles | Look for |
|---|---|---|
| `SCR-LOGIN` | all | Google button fully visible; branch name shown; error text wraps; the background causes no scroll; logo not cropped |
| `SCR-SHELL` | all | Drawer opens and closes with focus kept inside; bottom navigation labels not cut; branch switcher reachable on a phone; page title shortens with an ellipsis; alerts drawer is full width on a phone |
| `SCR-ADMIN-OVERVIEW` | SA | Branch columns side by side on desktop and stacked on a phone; no amount breaks across lines |
| `SCR-ADMIN-BRANCHES` | SA | List as cards on a phone; the form as a bottom sheet |
| `SCR-ADMIN-USERS` | SA | Long emails shorten but can be read in full; role and branch pickers usable at 360 px |
| `SCR-ADMIN-WA` | SA | QR at least 220 px and fully visible at 360 px; pairing code at least 24 px; limits fields in one column on a phone; pause-all switch reachable |
| `SCR-ADMIN-AUDIT`, `SCR-AUDIT` | SA | Long summaries wrap; the before and after view scrolls inside its own box |
| `SCR-DASH` | SA ST | No figure is cut at 360 px; gauge and charts stay inside their cards; "Learner's tests" and "Driving tests" one under the other on a phone, each row with its name, date, balance and "Remind" fully in view |
| `SCR-DASH-INSTRUCTOR`, `SCR-MY-STUDENTS` | IN | One student card per row at 360 px; +1 at least 48 px tall; the count is readable from arm's length; the −1 reason sheet works with the keyboard open |
| `SCR-STUDENTS` | SA ST | Filters never overflow; the bulk-action bar does not cover the last row; the code stays visible beside a long name |
| `SCR-PAST-STUDENTS` | SA ST | The folder cards scroll inside their own bar; filters never overflow; the licence number and the licence date stay visible beside a long name |
| `SCR-STUDENT-FORM` | SA ST | One column on a phone; the duplicate-phone dialog is readable; Save reachable with the keyboard open |
| `SCR-BULK-IMPORT` | SA ST | Column mapping usable at 360 px; the preview's cards scroll inside their box; progress visible during a chunked import |
| `SCR-STUDENT-PROFILE` | SA ST | Tabs scroll inside their own bar; header actions collapse into a menu on a phone; ring and fee summary do not overlap |
| `SCR-PAYMENTS` | SA ST | Totals visible; a cancelled row has its amount struck through and is still readable |
| `SCR-PAYMENT-FORM` | SA ST | Numeric keypad for the amount; balance shown above the amount; Save visible at 360 × 420 |
| `SCR-RECEIPT` | SA ST | Fits the screen at 360 px; prints on A5 with no navigation and nothing clipped; CANCELLED is obvious |
| `SCR-DUES` | SA ST | "Test soon" and "Overdue" marks visible on cards; the bulk-remind dialog shows count and time in full |
| `SCR-GROUPS`, `SCR-GROUP-DETAIL` | SA ST | The two groups of a period appear together; a long invite link shortens with a copy button; date fields usable at 360 px; the To-add and In-the-group lists are tabs at 360 px and the selection bar does not cover the last row |
| `SCR-SAFETY`, `SCR-SAFETY-DETAIL` | SA ST | The student picker scrolls inside the dialog; Present and Absent controls at least 44 px; counts stay in view while the list scrolls |
| `SCR-MONEY`, `SCR-TXN-FORM` | SA ST | Petrol fields appear only for petrol and fit at 360 px; the bill preview does not push Save off screen; the phone camera opens from the photo field |
| `SCR-STAFF`, `SCR-STAFF-DETAIL` | SA ST | Payable, paid and pending readable at 360 px; the pay dialog works as a bottom sheet |
| `SCR-WA-LOG` | SA ST | Malayalam text wraps and is not cut; Retry, Open in WhatsApp and Mark as sent reachable on a card |
| `SCR-WA-TEMPLATES` | SA (ST read-only) | Editor at least 8 lines tall at 360 px; variable chips wrap; the preview shows Malayalam in full |
| `SCR-WA-SETTINGS` | SA | The four cards stack on a phone; a long link fits its field; reminder rows usable at 360 px |
| `SCR-REPORTS` | SA ST | A wide table scrolls inside its box; date fields stack on a phone; the print view fits the paper |
| `SCR-SETTINGS` | SA ST | The fee table becomes cards on a phone |
| `SCR-NOT-FOUND`, `SCR-ERROR` | all | Message and a button back to the dashboard visible at 360 px |

## 9. Android device script

Two phones: one small (about 5 inches, 360 dp wide) and one large (about 6.7 inches). Font size at 100% and at 130%. Portrait. Against staging (in the frontend-first track: in mock mode, `17` section 4).

| Step | Screen | Do | Expect |
|---|---|---|---|
| 1 | `MOB-LOGIN` | Sign in with Google as staff, then later as instructor and as owner | Lands on the right home; an unlisted account is refused with a clear message |
| 2 | `MOB-HOME` | Read the figures; pull to refresh; switch the phone to aeroplane mode | Figures match the web dashboard; an offline message appears and no action is queued |
| 3 | `MOB-STUDENTS` | Search by name, code and phone | Results match the web app |
| 4 | `MOB-STUDENT-FORM` | Add a Learning student with an initial payment | Saved once; the duplicate-phone warning appears when expected; the keyboard never hides the field being typed |
| 5 | `MOB-STUDENT-PROFILE` | Open the new student | Fee summary, ring and stage match the web app |
| 6 | `MOB-PAYMENT-FORM` | Record a payment; double-tap Save | One payment; the button is disabled while saving |
| 7 | `MOB-RECEIPT` | Share the receipt | A PDF or image is offered to share |
| 8 | `MOB-DUES` | Remind one student, then all | "Already today" the second time; count and time shown before a bulk send |
| 9 | `MOB-MY-STUDENTS` | As instructor: open the list | Only own students; the only amount shown is each student's balance (D-073) |
| 10 | `MOB-CLASS-TAP` | Tap +1; tap −1 with a reason; collect ₹500 in cash; add one extra class | Vibration and ring movement on +1; the count is right on the web app; under 10 seconds from opening the app to a saved class; the collection is listed on the web app under "Cash with instructors"; the extra class raises the total and the fee on the web app |
| 11 | `MOB-MONEY`, `MOB-TXN-FORM` | Add a petrol expense with a camera photo | Saved; the photo opens on the web app; the uploaded picture is at most 1600 px on its long side |
| 12 | `MOB-STAFF` | Pay an advance | Pending is right |
| 13 | `MOB-GROUPS` | Open a group; send the link to one student | Status shown; the count and the time are shown first; a student who was sent a link today is left out |
| 14 | `MOB-SAFETY` | Mark attendance for a class | Marks appear on the web app |
| 15 | `MOB-WA-STATUS` | Read the status | Matches `SCR-WA-LOG` |
| 16 | `MOB-ADMIN-OVERVIEW` | As owner: read both branches; switch branch | Totals match the web overview |
| 17 | `MOB-MORE` | Turn on "reduce animations"; sign out | Animations stop; sign-out returns to `MOB-LOGIN` and the old session no longer works |
| 18 | all | Press the system Back button on every screen; rotate is locked | Back goes one step and never leaves a half-saved form without a warning |
| 19 | `MOB-STUDENT-FORM` | Add a student of each of the three types; give a discount of ₹500 with a reason; type a discount above the standard fee | Learning + Licence is chosen when the form opens; the standard fee is shown and not typed; the fee to pay is the standard fee less the discount; the excess discount is refused under the field |
| 20 | `MOB-STUDENT-PROFILE` | Give a discount to an existing student; set the stage to Licence issued with a licence number | The fee lines show the discount and who gave it on the web app; the student is found by licence number under Past students |
| 21 | `MOB-PAST-STUDENTS` | Open the folders; search by licence number; filter by licence date and by type | Counts match the web app; an instructor never sees the screen |
| 22 | `MOB-CLASS-TAP`, `MOB-ENROL` | As instructor with the switches on: update a student's stage; add a Learning + Licence student with ₹2,000 in cash; then the owner switches "Take fees" and "Add students" off | The stage is saved with the instructor's name; the new student is in the list, the cash is under "Cash with instructors" on the web app; after the switch-off and a refresh the Collect and Add student buttons are gone |
| 23 | `MOB-STAFF` | As owner: open an instructor and switch the five permissions; as staff open the same card | The owner's switches save and show a toast; staff see On or Off and cannot change them |
| 24 | `MOB-GROUPS` | Open a group with students waiting; press Save contacts and open the file; add the contacts in WhatsApp; press Mark as added; press Send link for one student | The share sheet offers the file and the phone saves the contacts with the group's name in front of each; the counts move from To add to In the group; one link is queued and a second press on the same day is skipped |
| 25 | `MOB-WA-STATUS` | With the branch's number logged out, press Connect with a code and enter the code in WhatsApp | The sheet shows the 8-character code, then Connected; a connected number shows no Connect button |
| 26 | `MOB-STUDENT-PROFILE` | As staff: press "Mark learner's test passed" for a student with no pass date and keep the date; for a second student choose another group of the same gender; for a third choose "Change stage" and Learner's passed | Before saving, "WhatsApp group" shows the group of the student's gender and pass date already chosen, with the line that says what will happen there; after saving, the sheet stays open with the outcome and "Done", and no chip or button is cut off; on the web app each student is a member of the group that was chosen; "Change stage" opens the same sheet (D-103) |
| 27 | `MOB-CLASS-TAP` | As instructor with "Update progress" switched on: set a student to Learner's passed | The group is shown as text and cannot be changed; after saving, the sheet shows the outcome with "Done"; on the web app the student is a member of that group, shown as "Adding" and then "In the group" when direct adding is on, and as "Link sent" when it is off |
| 28 | `MOB-GROUPS`, `MOB-WA-STATUS` | Create a batch period of 200 days; open a group with students under To add and tick two; with direct adding on, press "Add on WhatsApp"; open the WhatsApp status | The long period is accepted (D-102). With direct adding on: the bar shows "Add on WhatsApp", "Mark as added" and "Send link", all fully visible above the phone's navigation bar, and the last member can still be scrolled into view above the bar; each student shows "Adding" and then "In the group", or the reason with "Link sent"; the status shows "Added to groups today N of M". With direct adding off: "Add on WhatsApp" is not offered and the status shows "Direct adding to groups is off" |
| 29 | `MOB-STUDENT-FORM`, `MOB-ENROL`, `MOB-STUDENT-PROFILE`, `MOB-CLASS-TAP` | As staff: add a student with no date of birth, then with one; edit an old student who has no date of birth; on the profile press "Set learner's test date" for a student who has an application number and for one who has none. As instructor: add a student with the short form, then set that student to Learner's passed | Without the date of birth the form says "Enter the date of birth." and saves nothing; with it the student is saved; the old student is saved without one (D-105). The first student's stage reads Learner's applied and the details show the learner's test date; the second gets "Add the application number first. Use Edit details." (D-106). The instructor's form asks the date of birth, and the Progress sheet stays open with "Ask the office to add the application number." |
| 30 | `MOB-HOME`, `MOB-MY-STUDENTS` | As staff: open Home with students who have a learner's test and a driving test in the next 7 days, one of them with a balance and one without; press "Remind". As instructor: open My students | Home shows "Learner's tests" and "Driving tests" under "Today", "Tomorrow" and "Next 7 days"; only the row with a balance shows an amount and "Remind", and no row is cut at 360 dp or at 130% font size; the reminder toast appears. The instructor sees the two lists for own students only, with no amount and no button, and the student list is still reached without a long scroll (D-107) |
| 31 | `MOB-LOGIN`, `MOB-VEHICLE-LOG`, `MOB-MORE` | As the Vehicle In-charge: sign in; look at the tabs and at More; choose a vehicle and save today's entry with fuel and one other expense; save a second entry for the same vehicle; choose "Yesterday" for a vehicle that has an entry; type a start km that is not the last end km | Lands on the Vehicle log; the only tabs are Vehicle log and More, and More holds the profile, "Reduce animations" and Sign out only; the start km is filled with the last end km; the entry is saved once and heads "My entries"; the second is refused with "This vehicle already has an entry for that day."; the confirm sheet names the last end km; the keyboard never hides the field being typed, and nothing is cut off at 360 dp or at 130% font size (D-109, D-110) |
| 32 | `MOB-MONEY` | As staff: open Money; read Expenses before and after the in-charge's entry; press the chip "Vehicle log"; open the entry and cancel it with a reason; open a Petrol row that carries the "Vehicle log" badge | Expenses rose by the entry's fuel and other expenses at once; the view shows the km run, fuel, other expenses, total and cost per km, "By vehicle" and "Driver expense"; after the cancellation the totals and Expenses fall; the linked row's sheet has no "Cancel entry" (D-110) |
| 33 | `MOB-JOBS`, `MOB-JOB` | As staff: More → Paperwork; add a job with a payment now; mark it as submitted at RTO; take a payment for the balance; mark it as delivered; on another job cancel a payment with a reason, then cancel the job with a reason. As instructor and as the Vehicle In-charge: open More | The agreed fee is filled from the kind; the figures Agreed, Paid and Balance follow each step; a payment above the balance is refused; the cancelled job keeps its other payments and is read-only; "Other income" on the web dashboard moved by the same amounts; More shows no Paperwork link to the instructor or the in-charge (D-108) |

## 10. End-to-end flows

Each runs at 360, 768 and 1280 px.

| ID | Flow | Expected |
|---|---|---|
| T-E2E-01 | Sign in as staff; open the dashboard; sign out | Dashboard shows; after sign-out any page returns to the login page |
| T-E2E-02 | Add a Learning + Licence student with an initial payment | Profile shows the code, 0/25 and the amount paid; the Messages tab shows the welcome |
| T-E2E-03 | Record a payment, open the receipt, open the print view | Balance updated; receipt number shown; print view has no navigation |
| T-E2E-04 | Cancel that payment with a reason | Amount struck through, with a "Cancelled" badge; balance restored |
| T-E2E-05 | As instructor: open my students, tap +1, then −1 with a reason | Count changes each time; the only amounts on the page are the students' balance lines (D-073) |
| T-E2E-06 | Bulk import a file of 10 rows with 1 invalid and 1 duplicate | Preview shows 8, 1, 1; after the import 8 new students |
| T-E2E-07 | Mark two students as passed from the list | The dialog shows the group of each gender before saving; the result dialog names their groups with "Being added"; the group page lists both as "Adding" and then under In the group (D-103) |
| T-E2E-08 | Create a Road Safety Class with a group, mark attendance on its date, create the next class | The absent student is invited to the new class |
| T-E2E-09 | Add a petrol expense with a bill photo; pay a salary advance | Dashboard expenses rise by the two amounts |
| T-E2E-10 | As owner: read the overview, switch branch, add a user, switch a user off | Combined totals equal the sum; the switched-off user's next click returns to the login page |
| T-E2E-11 | With the fake gateway: link a sender, read the message log, open "Open in WhatsApp" | QR dialog, then `connected`; statuses shown; the link starts with `https://wa.me/91` |
| T-E2E-12 | As staff of `pulikkal`, open `/b/branch2/students`; then call `EP-STU-01` from the page with `X-Branch: branch2` | The browser lands on `/b/pulikkal` and shows no `PM2-…` code; the call returns `403 BRANCH_FORBIDDEN` |
| T-E2E-13 | Run the collections report for the month; export; print | The CSV starts with a byte-order mark and holds the same rows; the print view fits |
| T-E2E-14 | As owner: edit a template, preview, save; as staff: change class defaults | The preview shows the new wording; a student created afterwards has the new class count |
| T-E2E-15 | D-073. As instructor: add one extra class to A04 (25/25); collect ₹500 in cash from A02. As staff: open Payments, mark Arun's cash received; open A04's profile | A04 shows 25/26 and the toast names the fee; A02's balance falls by ₹500 and the toast shows the receipt number; Payments shows "Cash with instructors · Arun · ₹500 · 1 receipt", and nothing after "Mark received"; A04's fee is ₹10,000 |
| T-E2E-16 | D-090, D-091, D-095. As staff: add a student with a discount; set the stage to Licence issued with a licence number; open Past students and search the number | The profile shows the fee before the discount, the discount and its reason; the student leaves the Students list and is found under the right instructor's folder by the number |
| T-E2E-17 | D-093, D-094. As owner: switch on Add students for Arun and off Take fees; as instructor: add a student with cash and open an old student's drawer | The student appears in My students; the cash is listed for the office; no Collect button is shown |
| T-E2E-18 | D-100, D-096, with direct adding switched off (as owner: set "Direct adds a day" to 0 first). As staff: create a batch period with the Boys group on an existing link and the Girls group created; mark a boy and a girl as passed; open each group; mark one added; send the link to one student again | The boy is sent the Boys link at once; the girl waits until her group is ready and is then sent hers; the lists move between To add and In the group; the second link is skipped when it is the same day |
| T-E2E-19 | D-103, D-102. As staff: create a batch period of 200 days; mark a boy as passed with the suggested group; mark another boy with a different Boys group chosen; on the group page press "Add on WhatsApp" for a To-add member. As instructor: set a student's stage to Learner's passed | The long period is accepted; the dialog shows the group and its join line; the second boy is in the chosen group; the To-add member shows "Adding" and then moves to In the group; the instructor sees the group, cannot change it, and reads the outcome in the toast |
| T-E2E-20 | D-105, D-106. As staff: press "Save student" with no date of birth, then with one; edit A08, who has no date of birth and no gender, choose a gender (the form requires one) and save; tick A01 and A11 and press "Set learner's test date"; tick the same two and press "Mark learner's test passed". As instructor: add a student with "Add student", then set that student's stage to Learner's passed | The form says "Enter the date of birth." and saves nothing, then saves; A08 is saved without a date of birth; the toast says the date was set for 1 student and 1 was skipped with no application number, A01's stage reads Learner's applied, and its row shows "Learner's test" with the date at the widths where the Test date column is shown (it is hidden from 768 to 1279 px, `09` SCR-STUDENTS); the result dialog lists A11 under Skipped with "No application number"; the instructor's form asks the date of birth, and the Progress dialog stays open with "Ask the office to add the application number." |
| T-E2E-21 | D-107. As staff: open the dashboard; press "Remind" on a row of "Driving tests". As instructor: open the dashboard. As owner: open Templates and choose "Learner's test reminder" and "Driving test reminder"; open WhatsApp settings, change "Send at" on the "Test reminders" card and save | "Learner's tests" shows A12 under "Tomorrow" and A07 under "Next 7 days"; "Driving tests" shows A05 under "Tomorrow" and A03, A10 and A04 under "Next 7 days"; A03 has no amount and no "Remind", A05 has both, and the toast says a reminder is queued; the instructor sees A12, A03, A10 and A04 in the two cards with no amount anywhere; each of the two templates shows its Malayalam preview with a date; the card saves and shows the new time after a reload of the page data |
| T-E2E-22 | D-109. As owner: open Users, press "Add user", choose "Vehicle In-charge", the branch and Suresh's staff record, and save. Then sign in as `vehicle.a@test`; open `/b/pulikkal/students`, `/b/pulikkal/money`, `/b/pulikkal/dues`, `/b/pulikkal/paperwork` and `/admin` by typing each address | The role control offers four roles and the staff list holds people with no login; the new user is listed with the "Vehicle In-charge" badge. The in-charge lands on `/b/pulikkal` and reads "Vehicle log"; the navigation has that one item; there is no search, no alerts bell and no payment or "Add student" control; each typed address returns to `/b/pulikkal`; no student's name, fee or other staff member's name is on the page |
| T-E2E-23 | D-110. As `vehicle.a@test`: choose `KL10AB1234`, type the end km 45,330, fuel ₹1,000 for 10 litres and one expense of ₹150, and save; save a second entry for the same vehicle today; choose "Yesterday" and `KL10CD5678` and save; enter `KL10CD5678` for today with the start km 82,100. As staff: open Money, the Vehicle log tab, then the Petrol tab; open the dashboard; cancel the first new entry with a reason | The start km is filled with 45,280; the entry is saved and heads "My entries"; the second and third are refused with "This vehicle already has an entry for that day."; the fourth asks "The start km is not the last end km…" and is saved after "Continue anyway". Staff read the new entries, the totals, "By vehicle" and "Driver expense"; the Petrol row of the entry carries a "Vehicle log" badge and has no "Edit" or "Cancel"; the dashboard's Expenses rose by ₹1,150 for the first entry; after the cancellation the entry is muted, and the totals and Expenses fall by ₹1,150 |
| T-E2E-24 | D-108. As staff: open Paperwork; press "Add job", choose "RC work", type a payment of ₹400 and save; mark the job as submitted at RTO, then as finished; take a payment of ₹700, then of ₹600; mark it as delivered. Open J02: cancel its payment with a reason; then cancel J01 with a reason. Open Money, Other income, and the dashboard. As instructor: type `/b/pulikkal/paperwork` | The agreed fee is filled with ₹1,000 and the job is saved with balance ₹600; the badge follows each step; ₹700 is refused as more than the balance and ₹600 is saved with balance ₹0; J02 shows paid ₹0 and balance ₹1,000 with the payment struck through; J01 reads "Cancelled" and is read-only; the strip's totals follow each change; the payments are in Other income with a "Paperwork" badge and no "Edit" or "Cancel"; the dashboard's "Other income" is ₹3,300 (2,800 + 1,000 − 500); the instructor lands on My students |
| T-E2E-25 | D-111. As staff, in mock mode with the test clock: open the web app and note that no `write-excel-file` chunk was requested. Open Money; on Expenses press "Download Excel", keep Month, press "Download". Do the same on Petrol and Other income, and on Vehicle log with "Whole year" and again on the card "Driver expense". Open Staff, Paperwork and Reports → Collections and do the same on each. Press "Export CSV" on the collections report | The chunk is requested only after the first "Download"; every press saves one file named `pulikkal-<kind>-<from>-to-<to>.xlsx` with the kinds `expenses`, `petrol`, `other-income`, `vehicle-log`, `driver-expense`, `salary`, `paperwork`, `collections`; read back, the Expenses file has the total of the strip (4,200 in the seed's month), the Vehicle log file 7 rows with total 4,200, the Paperwork file 6 rows with agreed 4,800, the Driver expense file 2 rows; the CSV is as in T-E2E-13. As instructor and as Vehicle In-charge no screen shows a "Download Excel" button |

## 11. Owner acceptance script

One working day in the Pulikkal branch on staging, with a test phone as the student. The owner ticks each step.

1. Sign in at `/b/pulikkal/login` with the staff Google account. The dashboard appears.
2. Add a Learning student (male) with the fee and half paid. One WhatsApp message arrives in Malayalam with the right amounts and the MVD LEADS link.
3. Add a Licence Only student (female) with nothing paid.
4. Add another student with the first student's number. A warning shows the first student. Cancel.
5. Import the sample file of 10 students. The preview shows which rows are wrong. Import. The count is right.
6. Record ₹2,000 by UPI for the first student. A message arrives with the receipt number and the balance. Print the receipt.
7. Try to record more than the balance. It is refused.
8. Record a wrong payment, then cancel it with a reason. The student is told. The payment is marked Cancelled, with its amount struck through.
9. Sign in on the Android app as the instructor. Only that instructor's students show. No fee appears.
10. Tap +1 for a student. The ring moves to 1/25. Tap −1 with a reason. Tap +1 again.
11. As staff, create a batch period that covers today. Two WhatsApp groups appear on the school phone.
12. Type the application number of both new students (Edit), give each a learner's test date, then mark both as "learner's test passed" today. Each receives the link of the right group. A student with no application number cannot be marked.
13. Give the first student a test date 7 days ahead. Open Dues: the student is at the top, marked "test soon". The dashboard lists the student under "Driving tests".
14. Press Remind. A message arrives. Press again: it says the student was already reminded today.
15. Press "Remind all". The count and the time are shown. Confirm.
16. Create a Road Safety Class with the boys' group and a reminder a few minutes ahead. The student gets a personal message, not a group message.
17. After the class time, mark one student present and one absent. Press "Create next class from this one": the absent student is invited.
18. Add a petrol expense with litres, vehicle number and a photo of the bill.
19. Add a rent expense and one "other income" entry.
20. Add a staff member with a salary of ₹18,000. Pay an advance of ₹5,000. Pending shows ₹13,000.
21. Open the dashboard. Income, expenses and net for the month equal a hand count of today's entries.
22. Open Reports, run "collections" for today, export it and open the file in Excel.
23. Send an announcement to the boys' group members. The time estimate appears first. It arrives.
24. As Super Admin, press "Pause all". Record a payment: it saves and the message waits. Un-pause: the message arrives once.
25. Stop the WhatsApp server. Within 3 minutes an alert appears. Use "Open in WhatsApp" and "Mark as sent". Start the server again.
26. Sign in at `/admin/login`. Both branches show side by side and the combined figures are their sum. Open branch 2 and come back.
27. Switch the staff user off. On the staff computer the next click returns to the login page.
28. As staff of Pulikkal, type the branch 2 address. The app goes back to the Pulikkal branch and shows nothing of branch 2.
29. Open the Windows app on an office computer, sign in through the browser, and see the same data.
30. As Super Admin, find the cancelled payment in the audit list with the name and the reason.
31. Open Money, the Vehicle log tab, press "Download Excel", choose "Whole year" and "Download". Open the file in Excel on the office computer: the heading is in row 1, no column needs widening to read it, the amounts are numbers with two decimals that Excel can add (select a column: the sum shows in the status bar), the date column sorts as dates, and the last row is the total and equals the total on the screen. Do the same for Paperwork with "Month".

## 12. Go-live checklist

1. All automated suites pass on the commit being released.
2. The reviewer checklist in `12` section 12 is answered with evidence, with no open finding.
3. `responsive-checker` report: no failure of T-UI-01 to T-UI-19.
4. Real-phone plan T-WA-DEV-01 to T-WA-DEV-18 was run on staging: every case passed, or for the cases of direct adding the fallback of V-22 was taken and recorded (section 7).
5. The owner completed section 11.
6. The owner read and corrected every Malayalam template; the final wording is saved in both branches.
7. Production databases migrated and seeded; the first Super Admin can sign in.
8. Production secrets set; `GATEWAY_SECRET` differs from staging; the sign-in rate rule is on.
9. Both branches have their real name, address, phone, short name, licence classes and fees.
10. Every staff member and instructor is added with the right role and branch; every instructor is linked to a staff record.
11. The existing students are imported in opening mode; total fees, total paid and total classes done match the school's sheet for each branch, signed by the owner.
12. The production WhatsApp number is linked; each branch points to its sender; limits are at the warm-up values (30 a day in the first week); "Direct adds a day" is 20 only when T-WA-DEV-18 passed, and 0 otherwise (D-103).
13. A test payment in production produced one WhatsApp message, then was cancelled.
14. The weekly backup ran once in production and its files are in `pulikkal-backups`.
15. A restore into a scratch database was done and counted (`T-OPS-03`).
16. The `.exe` is installed on each office computer and signs in.
17. The Android app is installed on each instructor's and staff member's phone and signs in.
18. Usage after the trial day is inside the free limits (`T-OPS-08`).
19. The owner has the runbook: linking a number, pausing, what each alert means, whom to call.
20. Staging data that looks real is removed or clearly marked as a test.

## 13. Definition of done (every task in `14`)

1. The code does what the documents under "Read first" say. Any difference was settled first through the `doc-change` skill.
2. The acceptance cases named in the task pass locally and in CI. New behaviour without a case got a new case ID in this file.
3. `pnpm lint`, `pnpm typecheck` and `pnpm test` pass for the whole repository.
4. Every write is one batch that includes its audit row (BR-GEN-02). No new code touches a branch binding outside `middleware/branch.ts`.
5. A new or changed endpoint has: its schema in `packages/shared`, its entry in `05`, its row in `permissions.ts`, and is covered by T-ISO-01 and T-ROLE-01.
6. A new or changed screen has loading, empty and error states, works at 360, 768, 1280 and 1920 px, and is usable by keyboard.
7. No secret, no leftover debug output, no dead code, no "to do" without a task ID.
8. The agent's report lists the files changed, the cases run with their result, and anything it could not verify.
9. Only the `orchestrator` ticks the task, after the report and after the reviewers named on the phase gate have no open finding on it.
10. In the frontend-first track a task is marked `[m]` or `[x]` as `17` section 5 says. Items 2, 4 and 5 are checked on the real API when `[m]` becomes `[x]`.

## 14. Rule coverage

Every rule has at least one case.

| Rules | Cases |
|---|---|
| BR-GEN-01 to 07 | T-DSH-08 · T-FEE-05, T-STU-06 · T-FEE-11, T-CLS-11 · T-STU-04, T-CLS-07 · T-VAL-02 · T-STU-10 · T-FEE-18, T-CLS-08 |
| BR-STU-01 to 14 | T-STU-01 · T-STU-02, T-VAL-03, T-STU-21, T-STU-31 · T-STU-03 · T-STU-04 · T-STU-01, T-STU-21 · T-STU-05, 06, T-WA-22, T-STU-24 · T-STU-07, T-STU-32 · T-STU-08 · T-STU-09, T-STU-22 · T-STU-10 · T-STU-11, 12, T-STU-28 · T-STU-13, 14, T-STU-27 · T-STU-15, T-ROLE-03, 04, T-ROLE-16 · T-STU-16, T-WA-15 |
| BR-STU-15 to 19 | T-STU-25, 26, T-CLS-15, T-DSH-13 · T-STU-25, T-ROLE-16 · T-STU-29, T-ROLE-17 · T-ROLE-14 · T-STU-30, T-STU-31, T-ROLE-15, T-FEE-28 |
| BR-STU-20, 21 | T-STU-33, 34 · T-STU-35 |
| BR-CLS-01 to 11 | T-CLS-01 to T-CLS-10, in order · T-CLS-14 |
| BR-FEE-01 to 18 | T-FEE-01 · T-FEE-02, 03 · T-FEE-04 · T-FEE-05, T-WA-23 · T-FEE-06 · T-FEE-07, 08, 09 · T-FEE-10 · T-FEE-01 · T-FEE-13 · T-FEE-17 · T-FEE-15 · T-FEE-16 · T-FEE-15, 16 · T-FEE-14 · T-FEE-22, 23, T-FEE-28 · T-FEE-25 · T-FEE-24, 26 · T-STU-23, 24, T-FEE-27 |
| BR-GRP-01 to 11 | T-GRP-01, 02 · T-GRP-03, 04 · T-GRP-05, T-GRP-14 · T-GRP-06, T-GRP-14 · T-GRP-07, T-GRP-17 · T-GRP-08, T-GRP-16 · T-GRP-09 · T-GRP-10 · T-GRP-11 · T-GRP-01 · T-GRP-15, T-GRP-18 |
| BR-SAF-01 to 09 | T-SAF-01 · T-SAF-02 · T-SAF-03 · T-SAF-06 · T-SAF-07 · T-SAF-08 · T-SAF-09 · T-SAF-10 · T-SAF-11 |
| BR-TXN-01 to 07 | T-TXN-01 to T-TXN-07, in order |
| BR-TXN-03 to 07, as changed by D-108 and D-110 | T-TXN-09, 10 |
| BR-VEH-01 to 08 | T-VEH-01 · T-VEH-02, 03 · T-VEH-02, 08 · T-VEH-04 · T-VEH-05 · T-VEH-06 · T-TXN-09 · T-VEH-07, T-ROLE-19 |
| BR-JOB-01 to 08 | T-JOB-01 · T-JOB-02 · T-JOB-02, 03, 08 · T-JOB-04 · T-JOB-05 · T-JOB-06, T-TXN-09 · T-JOB-08 · T-JOB-07 |
| BR-TXN-06, BR-VEH-08 and BR-JOB-03 as read by D-111 (the four report kinds and the Excel file) | T-REP-01 to T-REP-07 · T-XLS-01 to T-XLS-09 · T-E2E-25 |
| BR-SAL-01 to 06 | T-SAL-01 to T-SAL-06, in order |
| BR-IMP-01 to 09 | T-IMP-01 · T-IMP-01 · T-IMP-02 · T-IMP-03, 09 · T-IMP-03 · T-IMP-04 · T-IMP-05, 06 · T-IMP-07 · T-IMP-08 |
| BR-DSH-01 to 07 | T-DSH-01 to T-DSH-07, in order · T-DSH-12, 13 |
| BR-DSH-08 | T-DSH-14, 15, 16 |
| BR-WA-01 to 07 | T-WA-01 · T-WA-02 · T-WA-03 · T-WA-01 · T-WA-04 · T-WA-05 · T-WA-31, 32 |
| BR-WA-10 to 19 | T-WA-06 to T-WA-15, in order |
| BR-WA-20 to 26 | T-WA-16 · T-WA-16, 21 · T-WA-17 · T-WA-18 · T-WA-19 · T-WA-20 · T-WA-21 |
| BR-WA-30 to 39 | T-WA-LIM-01 · T-WA-LIM-02, 03 · T-WA-LIM-04 · T-WA-LIM-10 · T-WA-LIM-05 · T-WA-LIM-06 · T-WA-LIM-07 · T-WA-LIM-08 · T-WA-LIM-09 · T-WA-LIM-12 |
| BR-WA-40 to 49 | T-WA-22 · T-WA-23 · T-FEE-09 · T-FEE-09 · T-FEE-17 · T-FEE-15, 16 · T-GRP-06, T-WA-24 · T-SAF-03, 04, 05 · T-SAF-08, 09 · T-WA-25 |
| BR-WA-50 to 53 | T-GRP-03, T-GW-09 · T-GRP-13 · T-WA-27 · T-GRP-04 |
| BR-WA-60, 61, 62 | T-WA-28 · T-DSH-06 · T-WA-30 |
| BR-WA-63 | T-WA-33, 34, 35 |

## 15. Mock API cases

These prove that the stand-in of `17` keeps to the contract. They run with `pnpm --filter mock-api test`, and T-MOCK-03 as a step of the web build check.

| ID | Proves | Given | When | Expected |
|---|---|---|---|---|
| T-MOCK-01 | `17` §2.1, §2.3 rule 9 | Each data set (`seed`, `demo`, `empty`) and each route entry | Call the route once with a valid request, as a role that may use it | A 2xx status and a body that parses with the entry's `response` schema |
| T-MOCK-02 | `17` §2.1 | The endpoint IDs in `packages/shared/src/permissions.ts` | Compare them with the route entries | Every ID has an entry, except `EP-GW-01`, `EP-GW-02` (no app calls them) and `EP-AUTH-02` (a browser navigation). While the track is open, the IDs of modules whose schema task is not done yet are kept in a "not yet" list in the test; the list is empty after stage F12 |
| T-MOCK-03 | `17` §2.3 rule 8 | A production build of the web app (`pnpm --filter web build`) | Search the output files for the marker `__PULIKKAL_MOCK_API__` and for `/api/test/session` | Neither is found. The same search is made on the Android release bundle in `P7-T14` |
| T-MOCK-04 | `17` §2.2 steps 3 to 5 and 7 | Data set `seed` | With no session call `EP-AUTH-04`; as `instructor.a@test` call `EP-PAY-01`; as `staff.a@test` call `EP-STU-01` with `X-Branch: branch2`; as `owner@test` call `EP-STU-01` with no `X-Branch`; as `instructor.a@test` call `EP-STU-01` | `401 UNAUTHENTICATED`; `403 FORBIDDEN`; `403 BRANCH_FORBIDDEN`; `400 BRANCH_REQUIRED`; only Arun's students, with no field ending `_paise` anywhere in the answer |
| T-MOCK-05 | `17` §2.2 step 4, §2.3 rule 1 (D-108 to D-110) | Data set `seed` | As `vehicle.a@test`: `EP-STU-01`, `EP-SET-01`, `EP-DASH-03`, `EP-JOB-01`; `EP-VEH-02`; `EP-VEH-03` for `KL10AB1234` dated yesterday; for today with the start km 45,300; the same with `confirm`. As `staff.a@test`: `EP-TXN-03` and `EP-TXN-04` on the Petrol row of the new entry and on J02's payment; `EP-VEH-04` for the new entry | `403 FORBIDDEN` four times; only Ravi's entries, with `by_vehicle` and `by_driver` `null`; `409 VEHICLE_LOG_EXISTS`; `409 CONFIRM_REQUIRED` with `START_KM_MISMATCH`; saved, and the month's expenses rise; `422 LINKED_ENTRY` four times; the entry and its rows are cancelled and the expenses fall |
