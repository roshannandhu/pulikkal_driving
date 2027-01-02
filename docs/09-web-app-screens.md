# 09 · Web app screens

The web app in `apps/web`: every route, every screen, every button and the endpoint it calls. The same build is what the Windows `.exe` (`11`) and the Android app (`10`, D-127) show.

Owned elsewhere and only referred to here: components `CMP-…` (`07`), motion patterns `M-…` (`08`), endpoints `EP-…` and error codes (`05`), rules `BR-…` (`04`, `06`), field names (`03`).

Roles: `SA` = super_admin, `ST` = staff, `IN` = instructor, `VI` = vehicle_incharge (the Vehicle In-charge, D-109).

Breakpoints: phone below 768 px, tablet 768 to 1023 px, desktop 1024 px and up, wide 1280 px and up. Below 1024 px the sidebar is a drawer. Below 768 px there is a bottom navigation, dialogs are bottom sheets and tables become cards.

## 1. Folder structure

```
apps/web/src/
├── app/                  router.tsx (the route table in section 3), providers.tsx (query client, motion config, toasts),
│                         guards.tsx (RequireSession, RequireRole, BranchGate)
├── components/ui/        design-system primitives, one file per `CMP-` component that design-system-builder builds (07, section 5)
├── components/motion/    animation primitives: the files of 08, section 7
├── components/shell/     Sidebar, TopBar, BottomNav, BranchSwitcher, CommandMenu, AlertsDrawer, ProfileMenu, OfflineBanner
├── features/<module>/    one folder per module (list below)
│   ├── pages/            one file per screen
│   ├── components/       parts used only by this module
│   ├── api.ts            query and mutation hooks of this module (the only place that calls the client)
│   └── labels.ts         English labels for this module's enum values
├── lib/                  api.ts (client instance), query-keys.ts, idempotency.ts, format.ts, csv-export.ts, xlsx-export.ts, image-compress.ts
├── dev/                  developer pages, present only in development and mock mode (17, section 3)
└── styles/               tokens.css, globals.css, print.css
```

Modules: `auth`, `admin`, `dashboard`, `students`, `classes`, `payments`, `groups`, `safety`, `money`, `vehicle-log`, `jobs`, `staff`, `whatsapp`, `reports`, `settings`, `audit`.

| Naming rule | Example |
|---|---|
| Page, dialog, hook and helper files are kebab-case. Component files are PascalCase | `student-profile.page.tsx`, `StudentRowCard.tsx` |
| A page file is the screen ID in lower case without `SCR-`, ending `.page.tsx` | `SCR-BULK-IMPORT` → `features/students/pages/bulk-import.page.tsx` |
| A dialog screen ends `.dialog.tsx` | `SCR-PAYMENT-FORM` → `features/payments/components/payment-form.dialog.tsx` |
| Components export one PascalCase component per file | `StudentRowCard.tsx` exports `StudentRowCard` |
| Hooks start with `use` and live in the module's `api.ts` | `useStudents(filters)`, `useRecordPayment()` |
| No barrel `index.ts` files | Import from the file itself |
| Tests sit beside the file | `payment-form.dialog.test.tsx` |
| No endpoint path is typed in a page | Pages call hooks; hooks call the typed client |

## 2. Conventions

| Topic | Rule |
|---|---|
| Client | One instance of the typed client from `packages/shared/src/client.ts`, created in `lib/api.ts` with `credentials: "include"` and the headers `X-Requested-With: pulikkal` and `X-Client: web` (`desktop` inside the `.exe`; inside the Android app, `X-Client: android` with a Bearer token held in native secure storage instead of cookies, `10` D-127) |
| Branch header | Every call made under `/b/:slug/…` sends `X-Branch: <slug from the URL>`. Calls under `/admin/…` send no `X-Branch`, except where a screen says it names a branch for one call |
| Responses | Parsed with the shared Zod schema in development builds; trusted in production builds |
| Query keys | Section 2.1. Every branch key starts with `['b', slug, …]` |
| Cache on switch | Changing branch (CMP-BranchSwitcher or the URL slug) and signing out both call `queryClient.clear()` before navigating |
| Stale times | Lists 30 s; detail 30 s; dashboards 60 s; settings and categories 5 min; `['me']` 5 min |
| Forms | react-hook-form with `zodResolver` and the shared schema of the endpoint. Errors show under the field on blur and on submit. The submit button shows its loading state and is disabled while the request runs |
| Money | Typed in rupees in CMP-MoneyField (digits and at most 2 decimals). The field gives the form integer paise: it converts once, with `toPaise` from `packages/shared`, and nothing converts again on submit. Shown with `formatINR` |
| Dates | CMP-DateField is a native `type="date"`; months use its `month` variant (two selects, `07`); times use `type="time"`. Defaults use `todayIST()` from `packages/shared` |
| Filters | Kept in the URL query string, so a filtered list can be reloaded or shared. Search inputs wait 300 ms after the last key before changing the URL |
| Lists | First page of 50, then CMP-LoadMore requests the next page with `cursor` until `next_cursor` is null (`useInfiniteQuery`) |
| Loading | CMP-Skeleton with M-skeleton in the shape of what will appear, shown only when a load takes longer than 150 ms (`08`, M-skeleton). A refetch of data already on screen shows no skeleton |
| Idempotency | For endpoints marked Idem in `05`, following the client rule of `05`, section 1: `lib/idempotency.ts` makes one UUID v4 when the dialog opens (or at the tap, for +1 road and +1 ground) and keeps it for the same body until a definite answer, also across closing and reopening the dialog (D-084). The key is reused only while there is no definite answer (network failure, time-out, 408, 5xx or 409 `IDEMPOTENCY_CONFLICT`). A 409 `IDEMPOTENCY_CONFLICT` and a 408 keep the key; a success or a 4xx other than 408 and `IDEMPOTENCY_CONFLICT` drops it. `409 IDEMPOTENCY_CONFLICT` waits 1 s and repeats with the same key, up to 3 times. A changed body always gets a new key (D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. |
| Soft rules | On `409 CONFIRM_REQUIRED` show CMP-ConfirmDialog titled "Please confirm" with, for each code in `error.confirm`, the screen's own text for that code (the server's `message` when the screen gives none), and the buttons "Go back" and "Continue anyway". "Continue anyway" repeats the request with `confirm: [codes]` added |
| Errors | Section 2.3 |
| Permission in the UI | Menu items and buttons are shown from the role using `packages/shared/src/permissions.ts`. The server still decides. There are four roles (D-109): no guard, menu or page takes "not an instructor" to mean staff. Each names the roles it serves, and a role it does not name gets nothing (`12` section 2) |
| Leaving with unsaved changes | A dirty form asks "Discard changes?" before closing or navigating away |
| Student marker | Wherever a student's name is shown in a list, card, header or search result, CMP-LPlate (its `licence` variant for a Licence Only student) stands beside it (`07`, section 4), whether or not the screen's Components line names it |
| Road and ground classes (D-147) | Wherever a screen shows a student's classes, the ring and the status count all classes, and the line "Road {done} of {road total} · Ground {done} of {ground total}" stands under the ring or the count (road = `total_classes − ground_total`, done = `completed_classes − ground_completed`; ground from `ground_total` and `ground_completed`; the Ground part is left out when `ground_total` is 0). Every "+1 class" button becomes two: "+1 road" (the screen's primary) and "+1 ground" (secondary; not drawn when `ground_total` is 0, disabled when the ground classes are done), each sending its `class_type`. The −1, Correction and Add extra classes dialogs start with CMP-SegmentedControl "Road" / "Ground" (default Road; Ground is not offered when `ground_total` is 0, except in Add extra classes) and send `class_type`; their "Now {n} of {total}, after {m}" lines count that kind. Toasts name the kind: "Road class 13 of 25 saved for Rahul.", "Ground class 2 of 5 saved for Rahul.", "Reduced to 12 of 25 road classes." The history shows "Road" or "Ground" on each entry. `CLASS_COUNT_OUT_OF_RANGE` on a +1 reads "All road classes are done for this student." or "All ground classes are done for this student." |
| Row actions | The first two actions a screen lists for a row are visible; any others are in the row's overflow menu (`07`, CMP-DataTable) |
| Mock mode | While the frontend-first track is open the app runs on the mock API (`17`, section 3). It is installed once in `main.tsx`; no screen, hook or client code knows about it |
| Local storage keys | `pm.lastLogin` (last login path), `pm.reduceMotion` (`"1"` or absent), `pm.lastMethod` (last payment method) |

### 2.1 Query keys

| Module | Keys |
|---|---|
| Session | `['me']`, `['public','branch',slug]` |
| Admin | `['admin','overview',month]`, `['admin','branches']`, `['admin','users',filters]`, `['admin','senders']`, `['admin','sender',id]`, `['admin','audit',filters]` |
| Settings | `['b',slug,'settings']` |
| Dashboard | `['b',slug,'dashboard',month]`, `['b',slug,'dashboard','instructor']`, `['b',slug,'alerts']`, `['b',slug,'search',q]` |
| Students | `['b',slug,'students','list',filters]`, `['b',slug,'students','detail',id]`, `['b',slug,'students',id,'classes']`, `['b',slug,'students',id,'history']`, `['b',slug,'students',id,'messages']`, `['b',slug,'pending-students',status]` (D-136, EP-STU-23) |
| Payments | `['b',slug,'payments','list',filters]`, `['b',slug,'payments','detail',id]`, `['b',slug,'dues',filters]`, `['b',slug,'collections','pending']` (D-133, EP-PAY-13) |
| Groups | `['b',slug,'groups','list',archived]`, `['b',slug,'groups','detail',id]` |
| Road Safety | `['b',slug,'safety','list',filters]`, `['b',slug,'safety','detail',id]`, `['b',slug,'safety','candidates',params]` |
| Money | `['b',slug,'transactions','list',filters]`, `['b',slug,'categories']`, `['b',slug,'vehicles']` |
| Vehicle log | `['b',slug,'vehicle-log','list',filters]`, `['b',slug,'vehicle-log','vehicles']` |
| Paperwork | `['b',slug,'jobs','list',filters]`, `['b',slug,'jobs','detail',id]` |
| Staff | `['b',slug,'staff','list',filters]`, `['b',slug,'staff','detail',id]`, `['b',slug,'staff',id,'salary',year]`, `['b',slug,'salary',month]` |
| Reports | `['b',slug,'reports',kind,params]` |
| WhatsApp | `['b',slug,'wa','status']`, `['b',slug,'wa','templates']`, `['b',slug,'wa','outbox',filters]` |
| Audit | `['b',slug,'audit',filters]` |

### 2.2 What each mutation invalidates

Prefixes are invalidated, so `['b',slug,'students']` covers every students key of that branch.

| Mutation (endpoint) | Invalidates under `['b',slug,…]` |
|---|---|
| Add student (EP-STU-02), import chunk (EP-STU-10) | `students`, `dashboard`, `payments`, `dues`, `wa` |
| Instructor adds a student (EP-STU-19, D-136) | `dashboard` (the instructor's "Waiting for approval" list) and nothing else: no student exists yet |
| Approve a student (EP-STU-24, D-136) | `pending-students`, `students`, `dashboard`, `alerts`, `groups`, `wa`, `collections` (a payment the instructor took becomes a request) |
| Reject a student (EP-STU-25, D-136) | `pending-students`, `dashboard`, `alerts` |
| Edit, archive, restore (EP-STU-04, 05, 06) | `students`, `dues`, `dashboard`, `groups`; a change of `stage` also `alerts` (D-116); a change of `gender` also `alerts` (`GROUP_WRONG_GENDER`, D-129) |
| Delete student (EP-STU-22, D-120) | `students`, `dues`, `dashboard`, `payments`, `cash`, `groups`, `safety`, `alerts`, `wa`. The deleted student's own keys (the profile, the tabs, the payments list of that student) are removed, not fetched again: a refetch would answer `NOT_FOUND` |
| Learner's test passed (EP-STU-07) | `students`, `groups`, `alerts`, `wa` |
| Test date (EP-STU-08) | `students`, `dues`, `dashboard`, `alerts` |
| Learner's test date (EP-STU-21) | `students`, `dashboard` |
| Class +1, −1, correction (EP-CLS-02) | `students`, `dashboard` |
| Payment, refund, cancel (EP-PAY-02, 03, 05) | `payments`, `dues`, `students`, `dashboard`, `cash`, `wa` |
| Instructor collection request (EP-PAY-09, D-133) | `students`, `dashboard`, `collections` (the "To approve" card of SCR-PAYMENTS) and `alerts` (`COLLECTIONS_TO_APPROVE`); no `payments`, `dues` or `wa`, because nothing is recorded yet |
| Approve or reject a collection (EP-PAY-14, 15; D-133) | `collections`, `alerts`, `students`, `dashboard`; an approval also `payments`, `dues`, `cash` and `wa` |
| Extra classes (EP-CLS-03) | `students`, `dashboard`, `dues`, `wa` |
| Cash hand-over (EP-PAY-11) | `cash`, `payments` |
| Remind one, remind many (EP-PAY-07, 08) | `dues`, `wa` |
| Any group change (EP-GRP-02, 04, 05, 06, 07, 08, 12, 13) | `groups`, `students`, `alerts`, `wa` |
| Any Road Safety change (EP-SAF-02, 04, 05, 06, 07, 08, 09) | `safety`, `students`, `wa` |
| Transaction add, edit, cancel (EP-TXN-02, 03, 04) | `transactions`, `vehicles`, `dashboard`, `salary`, `staff` |
| Category add, edit (EP-TXN-06, 07) | `categories` |
| Vehicle log entry add, cancel (EP-VEH-03, 04) | `vehicle-log`, `transactions`, `vehicles`, `dashboard` |
| Paperwork job add, edit, status (EP-JOB-02, 04) | `jobs`; with a first payment also `transactions`, `dashboard` |
| Paperwork payment, cancel a payment (EP-JOB-05, 06) | `jobs`, `transactions`, `dashboard` |
| Staff add, edit (EP-STF-02, 04) | `staff`, `salary` |
| Payable, salary payment (EP-STF-06, 07) | `staff`, `salary`, `transactions`, `dashboard` |
| Settings save (EP-SET-02) | `settings` |
| Template save (EP-WA-03) | `wa`,`templates` |
| Outbox retry, cancel, mark sent, announce, resend (EP-WA-07, 08, 09, 10, 11) | `wa`, `alerts`, `students`,id,`messages` when a student is known |
| Admin: users, branches, senders (EP-ADM-02, 03, 05, 06, 11, 13 to 17) | `['admin']` |

### 2.3 Error handling

| Error | What the app does |
|---|---|
| `VALIDATION` | Put each `error.fields` message under its field. If a field is not on screen, show a toast with `error.message` |
| `CONFIRM_REQUIRED` | Soft-rule flow (section 2) |
| `UNAUTHENTICATED` | Clear the cache and go to the login page for the current area with `?next=<current path>`. That page then shows "Please sign in again." |
| `FORBIDDEN` | Toast "You do not have access to this." On a page load, show SCR-NOT-FOUND |
| `BRANCH_FORBIDDEN` | Go to the user's own home |
| `BRANCH_REQUIRED` | Go to `/admin` |
| `NOT_FOUND` | On a page load, SCR-NOT-FOUND. On an action, toast "This record no longer exists." and refetch the list |
| A rule code (HTTP 409 or 422 other than the above) | Show the screen's own text for that code (given per screen below) inside the dialog, above the buttons. If the screen lists none, show `error.message` |
| `IDEMPOTENCY_CONFLICT` | Repeat after 1 s with the same key, up to 3 times, then toast "Still saving. Check the list before trying again." |
| `RATE_LIMITED` | Toast "Too many attempts. Wait a minute and try again." |
| `SERVICE_LIMIT` | SCR-ERROR, full-page variant |
| `INTERNAL` | Toast "Something went wrong. Try again." with the `request_id` in small text |
| No answer (network) | Show the offline banner (SCR-ERROR). Queries retry 2 times; mutations never retry by themselves, except the import's check and chunk calls, which are safe to repeat (SCR-BULK-IMPORT) |

## 3. Route table

| Path | Screen | Roles | If not allowed |
|---|---|---|---|
| `/` | redirect | any | Signed in: `/admin` for SA, `/b/<own slug>` for ST, IN and VI. Not signed in: the path in `pm.lastLogin`, else `/admin/login` |
| `/admin/login` | SCR-LOGIN (admin variant) | public | Signed in: as `/` |
| `/b/:slug/login` | SCR-LOGIN (branch variant) | public | Signed in: as `/`. Unknown slug: SCR-NOT-FOUND |
| `/desktop-login` | SCR-LOGIN (desktop variant) | public | — |
| `/app/login` | SCR-LOGIN (app variant, D-127) | public | Signed in: as `/` |
| `/forgot-password` | SCR-FORGOT-PASSWORD | public | — |
| `/reset-password` | SCR-RESET-PASSWORD | public | — |
| `/admin` | SCR-ADMIN-OVERVIEW | SA | ST, IN, VI → `/b/<own slug>` |
| `/admin/branches` | SCR-ADMIN-BRANCHES | SA | same |
| `/admin/users` | SCR-ADMIN-USERS | SA | same |
| `/admin/whatsapp` | SCR-ADMIN-WA | SA | same |
| `/admin/audit` | SCR-ADMIN-AUDIT | SA | same |
| `/b/:slug` | SCR-DASH for SA and ST (SCR-STUDENT-FORM opens as a dialog with `?approve=<waiting id>`, D-136); SCR-DASH-INSTRUCTOR for IN; SCR-VEHICLE-LOG for VI (D-109) | SA ST IN VI | — |
| `/b/:slug/my-students` | SCR-MY-STUDENTS | IN | SA, ST → `/b/:slug/students` |
| `/b/:slug/students` | SCR-STUDENTS (SCR-STUDENT-FORM opens as a dialog with `?new=1` or `?edit=<id>`) | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/students/import` | SCR-BULK-IMPORT | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/past-students` (`?instructor=`) | SCR-PAST-STUDENTS | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/students/:id` (`?tab=`) | SCR-STUDENT-PROFILE | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/payments` | SCR-PAYMENTS (SCR-PAYMENT-FORM opens as a dialog with `?pay=1` or `?pay=<student id>`) | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/payments/:id/receipt` | SCR-RECEIPT | SA ST | same |
| `/b/:slug/dues` | SCR-DUES | SA ST | same |
| `/b/:slug/groups` | SCR-GROUPS | SA ST | same |
| `/b/:slug/groups/:id` | SCR-GROUP-DETAIL | SA ST | same |
| `/b/:slug/safety-classes` | SCR-SAFETY | SA ST | same |
| `/b/:slug/safety-classes/:id` | SCR-SAFETY-DETAIL | SA ST | same |
| `/b/:slug/money` (`?tab=expenses` `petrol` `income` `vehicle-log`) | SCR-MONEY (SCR-TXN-FORM opens as a dialog) | SA ST | same |
| `/b/:slug/paperwork` | SCR-JOBS (SCR-JOB-FORM opens as a dialog with `?new=1` or `?job=<id>`) | SA ST | same |
| `/b/:slug/staff` | SCR-STAFF | SA ST | same |
| `/b/:slug/staff/:id` | SCR-STAFF-DETAIL | SA ST | same |
| `/b/:slug/whatsapp` | SCR-WA-LOG | SA ST | same |
| `/b/:slug/whatsapp/templates` | SCR-WA-TEMPLATES | SA (edit), ST (read only) | same |
| `/b/:slug/whatsapp/settings` | SCR-WA-SETTINGS | SA | ST → `/b/:slug/whatsapp`; IN → `/b/:slug/my-students` |
| `/b/:slug/reports`, `/b/:slug/reports/:kind` | SCR-REPORTS | SA ST | IN → `/b/:slug/my-students` |
| `/b/:slug/settings` | SCR-SETTINGS | SA ST | same |
| `/b/:slug/audit` | SCR-AUDIT | SA | ST → `/b/:slug`; IN → `/b/:slug/my-students` |
| anything else | SCR-NOT-FOUND | any | — |

Guards, applied in this order by `guards.tsx`:

1. `RequireSession`: no session → the login page of that area (`/b/:slug/login` or `/admin/login`) with `?next=`.
2. `BranchGate` (routes under `/b/:slug`): an ST, IN or VI user whose branch is not `:slug` → `/b/<own slug>`. A slug that is not in `['me'].branches` for an SA → SCR-NOT-FOUND.
3. `RequireRole`: the redirect in the table.

**Vehicle In-charge (D-109).** `/b/:slug` is the only signed-in route a VI may open, and it shows SCR-VEHICLE-LOG there, as an instructor gets SCR-DASH-INSTRUCTOR there. On every other route of the table, under `/b/:slug/…` and under `/admin`, a VI is sent to `/b/<own slug>`; the rows above do not repeat this. `RequireRole` lists the roles a route allows. It never lets a role in because it is "not an instructor".

**Back navigation (D-114).** Every detail and sub-page Back control uses the shared `useGoBack(fallbackPath)` helper (`apps/web/src/lib/back-navigation.ts`) rather than a fixed `<Link>` or raw `navigate(-1)`:

- When safe in-app history exists for the signed-in user's role and branch (never `/login`, never a route disallowed for that role), Back moves back one step in history, preserving URL query filters, search, and tabs (`SCR-STUDENTS`, `SCR-PAST-STUDENTS`, `SCR-PAYMENTS`, `SCR-DUES`, `SCR-GROUPS`, `SCR-GROUP-DETAIL`, `SCR-MONEY`, `SCR-JOBS`, `SCR-STAFF`, `SCR-STAFF-DETAIL`, `SCR-WA-LOG`, `SCR-WA-TEMPLATES`, `SCR-REPORTS`, `SCR-MY-STUDENTS`, `SCR-AUDIT`, `SCR-ADMIN-AUDIT`, `SCR-ADMIN-USERS`).
- When there is no safe history (opened by direct link, refresh, or new tab), Back replaces the route with the screen's logical parent: `SCR-STUDENT-PROFILE` → `/b/:slug/students`; `SCR-BULK-IMPORT` → `/b/:slug/students`; `SCR-PAST-STUDENTS` → `/b/:slug/students`; `SCR-RECEIPT` → `/b/:slug/payments`; `SCR-GROUP-DETAIL` → `/b/:slug/groups`; `SCR-SAFETY-DETAIL` → `/b/:slug/safety-classes`; `SCR-STAFF-DETAIL` → `/b/:slug/staff`; `SCR-REPORTS/:kind` → `/b/:slug/reports`; `SCR-WA-TEMPLATES` and `SCR-WA-SETTINGS` → `/b/:slug/whatsapp`; `SCR-NOT-FOUND` → role home (or `/admin/login` when signed out).
- After a successful create/save/import that moves to another route (such as `SCR-STUDENT-FORM` opened via `?new=1` from another screen, or `SCR-BULK-IMPORT` completion), navigation uses `replace: true` so Back never re-opens a finished form. Opening a dialog on the current page never pushes a duplicate history entry.
- Any open `CMP-Dialog`, `CMP-ConfirmDialog`, `CMP-Drawer`, or `CMP-CommandMenu` closes first on browser Back at every viewport width (phone and desktop) without leaving the page behind it.
- Login, logout, and `401` redirects use `replace: true` and reset in-app back history so Back after login never returns to `SCR-LOGIN`, and Back after logout never reveals a signed-in screen.

The developer pages `/dev/mock`, `/dev/components` and `/dev/motion` are not in this table. They are registered only in development and in mock mode, and are specified in `17`, section 3.

## 4. Navigation (SCR-SHELL parts)

Icon names are lucide names as shown on lucide.dev. If the installed version has renamed one, use its alias.

### 4.1 Sidebar (CMP-Sidebar)

Width 256 px, black. Top: logo roundel 40 px, "Pulikkal Motor", and the branch short name under it. Under that, for SA and ST inside a branch, a full-width CMP-Button primary "Add student" (opens SCR-STUDENT-FORM).

Inside a branch, SA and ST:

| Section | Item | Icon | Path | Roles |
|---|---|---|---|---|
| Overview | Dashboard | `layout-dashboard` | `/b/:slug` | SA ST |
| Students | Students | `users` | `/b/:slug/students` | SA ST |
| Students | Past students | `archive-restore` | `/b/:slug/past-students` | SA ST |
| Students | Import | `upload-cloud` | `/b/:slug/students/import` | SA ST |
| Students | Groups | `messages-square` | `/b/:slug/groups` | SA ST |
| Students | Road Safety Class | `shield-check` | `/b/:slug/safety-classes` | SA ST |
| Money | Payments | `indian-rupee` | `/b/:slug/payments` | SA ST |
| Money | Dues | `clock` | `/b/:slug/dues` | SA ST |
| Money | Expenses and income | `wallet` | `/b/:slug/money` | SA ST |
| Money | Paperwork | `clipboard-list` | `/b/:slug/paperwork` | SA ST |
| Money | Staff and salary | `award` | `/b/:slug/staff` | SA ST |
| WhatsApp | Messages | `message-circle` | `/b/:slug/whatsapp` | SA ST |
| WhatsApp | Templates | `file-text` | `/b/:slug/whatsapp/templates` | SA ST |
| WhatsApp | Automation settings | `sliders-horizontal` | `/b/:slug/whatsapp/settings` | SA |
| Insights | Reports | `bar-chart-3` | `/b/:slug/reports` | SA ST |
| Insights | Activity log | `activity` | `/b/:slug/audit` | SA |
| (bottom) | Settings | `settings` | `/b/:slug/settings` | SA ST |
| (bottom) | Owner view | `arrow-left` | `/admin` | SA |

Instructor: Home (`layout-dashboard`, `/b/:slug`) and Students (`car`, `/b/:slug/my-students`; the label was "My students" before D-136, the path and the screen ID stay).

Vehicle In-charge: one item, Vehicle log (`fuel`, `/b/:slug`). No "Add student" button, no other section (D-109).

Owner area (`/admin/…`), SA only:

| Section | Item | Icon | Path |
|---|---|---|---|
| Owner | Overview | `layout-dashboard` | `/admin` |
| Owner | Branches | `building-2` | `/admin/branches` |
| Owner | Users | `user-check` | `/admin/users` |
| Owner | WhatsApp numbers | `smartphone` | `/admin/whatsapp` |
| Owner | Activity log | `activity` | `/admin/audit` |
| Branches | one item per branch in `['me'].branches` | `map-pin` | `/b/<slug>` |

The item whose path starts the current URL is active. At the foot of the sidebar is the user block (name and role label); pressing it opens the profile menu of section 4.3. From 768 to 1023 px the sidebar opens from the menu button, and on phones from "More" in the bottom navigation (M-drawer). It closes on navigation.

### 4.2 Bottom navigation (CMP-BottomNav, below 768 px)

| Role and area | Items (icon, path) |
|---|---|
| SA, ST in a branch | Home (`layout-dashboard`, `/b/:slug`) · Students (`users`, `/b/:slug/students`) · Payments (`indian-rupee`, `/b/:slug/payments`) · Money (`wallet`, `/b/:slug/money`) · More (`menu`, opens the sidebar drawer) |
| IN | Home (`layout-dashboard`, `/b/:slug`) · Students (`car`, `/b/:slug/my-students`; D-136) · More (`menu`) |
| VI | Vehicle log (`fuel`, `/b/:slug`) · More (`menu`, opens the sidebar drawer, which holds the profile menu and "Sign out") |
| SA in the owner area | Overview (`layout-dashboard`, `/admin`) · Users (`user-check`, `/admin/users`) · WhatsApp (`smartphone`, `/admin/whatsapp`) · More (`menu`) |

Bottom navigation labels are short forms of the sidebar's: "Home" for Dashboard, "Money" for Expenses and income.

### 4.3 Top bar (CMP-TopBar)

Height 64 px (56 px on phones). From 768 px, left to right: menu button (768 to 1023 px); search trigger for CMP-CommandMenu (SA, ST and IN); CMP-BranchSwitcher (SA only); alerts bell with a count (SA and ST); profile avatar. On phones: logo 32 px; the branch short name, or for SA the CMP-BranchSwitcher in its place; a search icon button (SA, ST and IN); the alerts bell (SA and ST). For a VI the top bar holds the menu button, the logo, the branch short name and the profile avatar: no search, no alerts bell and no "Record payment" or other shortcut (D-109). On phones the profile menu opens from the user block at the foot of the sidebar drawer.

| Part | Behaviour |
|---|---|
| CMP-BranchSwitcher | SA only. Lists `['me'].branches` and "Owner view". Choosing one clears the query cache and navigates to `/b/<slug>` or `/admin`. The current branch name is always visible in the control so the Super Admin knows which branch is open |
| CMP-CommandMenu | Opens with Ctrl+K (Cmd+K on Mac), or the search trigger. Typing at least 2 characters calls EP-DASH-04 after 250 ms and shows up to 8 students (name, code, phone, type badge, "Past" badge, "Archived" badge; past students are found too, D-091). Enter opens `/b/:slug/students/<id>` for SA and ST, or the student drawer of SCR-MY-STUDENTS for IN. With an empty box, SA and ST see three shortcuts: "Add student", "Record payment", "Add expense". Not available in the owner area, and never for a VI: the menu is not mounted and Ctrl+K does nothing |
| CMP-AlertsDrawer | SA and ST, inside a branch. Reads EP-DASH-03, refetched every 60 s and when the window regains focus. The bell shows the number of alerts with level `warning` or `danger`. Each row: level colour, `message`, `count`; clicking navigates to `link`. The three alerts of D-116 need nothing new here: `TEST_FAILED` and `TEST_PASSED` open SCR-STUDENTS with the Stage filter set (`?stage=test_failed`, `?stage=test_passed`), and `LICENCE_ISSUED_RECENT` opens SCR-PAST-STUDENTS; their messages come from the server. D-129 needs nothing new here either: `GROUP_TO_ADD` ("{n} students have not joined their WhatsApp group.") and `GROUP_WRONG_GENDER` open SCR-GROUPS, or SCR-GROUP-DETAIL when `link` names one group, and `STUDENT_NO_GROUP` keeps its link and may carry a second sentence about students with no gender. The alert row has no button of its own: "Bring in {n} not joined" is on the group page, which the row opens. D-136: `STUDENTS_TO_APPROVE` opens the dashboard, whose "To approve" list holds the students (BR-DSH-09); `NO_INSTRUCTOR` no longer exists. Empty text: "Nothing needs attention" |
| Profile menu | Opens from the avatar in the top bar (Google picture or initials, `>= 768 px`) and from the user block at the foot of the sidebar drawer (`< 768 px`, reached via BottomNav "More"). Shows name, email, role label ("Owner", "Branch staff", "Instructor", "Vehicle In-charge") and branch name. CMP-Switch "Reduce animations" writes `pm.reduceMotion` and applies at once (08). Two items for every role (D-115): "Password" and "User ID", each opening a CMP-Dialog (a bottom sheet below 768 px), described under SCR-SHELL. Inside the Android WebView APK only (D-127), adds two phone controls across all four roles: "Notifications" (status On/Off, Turn on or open Android settings, D-119) and "Check for update" / "Restart to update" with app version (D-118). "Sign out" removes any stored Android push token (EP-PUSH-02, non-blocking), calls EP-AUTH-03, clears the cache (and Android SecureStore token) and goes to the path in `pm.lastLogin` (`/app/login` inside Android) |

## 5. Screens

Each screen has the same headings. "Actions" lists every control that calls the server; controls that only navigate or open a dialog are described in the layout. A screen's Components line names its main components; CMP-ConfirmDialog, CMP-EmptyState, CMP-Skeleton and CMP-Toast are used on every screen whether or not the line names them.

### SCR-LOGIN · `/admin/login`, `/b/:slug/login`, `/desktop-login`, `/app/login`

- **Purpose** Sign in with Google, with a Gmail address or user ID and a password (D-115, D-127), or with a code emailed to the Gmail address (D-131). Four variants share one page component.
- **Roles** Public.
- **Data** Branch variant: EP-AUTH-05 for the branch name. Desktop variant with `slug` set to a branch: the same.
- **Desktop layout** Two panels. Left 55%: black, M-lane-bg, logo roundel 112 px, "Pulikkal Motor Driving School", "Since 2011". Right 45%: white, heading "Sign in", a line naming the area (the branch name on a branch page, else "Pulikkal Motor Driving School"; D-145), Google's own sign-in button 320 px wide, the help text "Use the Google account the owner registered for you.", and the error area. Under the Google button (D-115): a divider "or"; CMP-Input "Gmail or user ID"; CMP-Input "Password" (type `password`); CMP-Button primary "Sign in", 320 px wide; the link "Forgot password?" to `/forgot-password`; and the help line "First time? Use the password the office gave you, or sign in with Google." (D-121)
- **Phone layout** One column. Black band 40% of the height with the logo at 112 px; white card below with the same content. The Google button is full width.
- **Components** CMP-Card, CMP-Button, CMP-Skeleton (branch name), CMP-Input (the two fields of the password form; paste code, `.exe` only).
- **Variant rules**
  - Every variant signs in every listed, active user; no page refuses a person (D-145). The server answers the person's own `home`, and the page goes there.
  - Admin: `login_slug` = `"admin"`. The area line reads "Pulikkal Motor Driving School".
  - Branch: `login_slug` = the URL slug. EP-AUTH-05 answering `NOT_FOUND` shows SCR-NOT-FOUND.
  - Desktop: reads `port`, `state` and `slug` from the query. If `port` is not a whole number from 1024 to 65535 or `state` is shorter than 43 characters, show only "This page must be opened from the desktop app." Otherwise show the Google button; `login_slug` = `slug` (default `"admin"`).
  - Inside the `.exe` (`window.__TAURI__` exists) the admin and branch variants replace Google's button with a CMP-Button primary "Sign in with Google" that asks the shell to open `/desktop-login` in the system browser, and a link "Enter a code instead" that reveals a CMP-Input and a "Continue" button (`11`).
  - Password form (D-115): shown in every variant, under the Google button or what stands in its place. The admin and branch variants send `client: "web"`, also inside the `.exe`: a password needs no system browser, so the session starts in the app window itself. Inside the `.exe` the form stands under the shell's "Sign in with Google" button and the "Enter a code instead" link, after the divider "or" (D-117). The desktop variant sends `client: "desktop"` with `state` and shows the same hand-off panel as the Google button.
  - App (`/app/login`, Android WebView APK, D-127): `login_slug` = `"app"`, `client` = `"android"`. Never loads the Google GSI web script; renders a native "Sign in with Google" button bridged to `@react-native-google-signin/google-signin` (`EP-AUTH-01`) and the password form (`EP-AUTH-07`), storing the returned 30-day Bearer token in native `expo-secure-store` via the bridge and routing automatically to `res.home`. Inside the Android APK, `/admin/login` and `/b/:slug/login` redirect here; in normal browsers outside dev/mock, `/app/login` redirects to `/admin/login`.
  - Email code (D-131): shown in every variant but the desktop one, under the password form after a divider "or", as a link-style CMP-Button "Email me a code". It opens two steps in the same card, with no page change and no full-page spinner. Step 1: CMP-Input "Gmail address" (`autocomplete="email"`), the line "We email a 6-digit code to the Gmail address the owner registered.", primary "Send code". Step 2 (after the answer, whatever it said): the line "If this address is listed, a code was sent. Check your Gmail.", one CMP-Input "6-digit code" (`inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength` 6, digits only, large letter-spaced type; it signs in by itself when the sixth digit is typed), primary "Sign in", a secondary link "Resend code" that is disabled for 30 seconds with the text "Resend code in {n} s" counting down and then sends again and restarts the count, and a link "Use a different address" that returns to step 1. The admin and branch variants send `client: "web"` (also inside the `.exe`, as the password of D-117); the app variant sends `client: "android"` with `login_slug` `"app"`. The desktop variant (`/desktop-login`) has no code form.
  - Local sign-in: in development and in mock mode the page also shows the local sign-in panel of `17`, section 3. In mock mode it takes the place of Google's button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Google button (admin, branch) | Google's | Posts `{ credential, login_slug, client: "web" }` | EP-AUTH-01 | Store the current path in `pm.lastLogin`; go to `next` if it is a path inside the returned `home`, else to `home` | Text from the table below in the error area |
| Google button (desktop) | Google's | Posts `{ credential, login_slug, client: "desktop", state }` | EP-AUTH-01 | Show the hand-off panel: "Returning to the desktop app…", the `handoff_code` in a copy box, a 120 s countdown, and the link "Open the app". After 1.5 s navigate to `http://127.0.0.1:<port>/?code=<handoff_code>&state=<state>` | Same error texts |
| "Sign in" (admin, branch) | primary | Posts `{ login, password, login_slug, client: "web" }` | EP-AUTH-07 | As the Google button | Text from the table below in the error area; the password field is emptied |
| "Sign in" (desktop) | primary | Posts `{ login, password, login_slug, client: "desktop", state }` | EP-AUTH-07 | The hand-off panel, as the Google button (desktop) | Same error texts |
| "Send code" / "Resend code" | primary / link | Posts `{ email }` | EP-AUTH-12 | Step 2; the 30-second count starts | `VALIDATION`: the text of the table below under the field; `RATE_LIMITED`: "Too many tries. Wait a minute." |
| "Sign in" (code) | primary | Posts `{ email, code, login_slug, client }` | EP-AUTH-13 | As the Google button | `CODE_INVALID`: "That code is wrong or has expired. Ask for a new one." under the field, and the field is emptied; the other errors as the table below |
| "Continue" with a pasted code (`.exe`) | primary | Navigates the window to `/api/auth/desktop/finish?code=…&state=…` | EP-AUTH-02 | The API redirects into the app | The login page reopens with `?error=HANDOFF_INVALID` |

- **States** Loading: skeleton in place of the branch name; the Google button appears when Google's script has loaded; if it has not loaded after 8 s show "Google sign-in could not load. Check the internet and reload." with a "Reload" button. Hand-off countdown at 0: "Code expired. Sign in again." with a "Start again" button that reloads the page. The password form does not wait for Google's script. While "Sign in" is being sent the button shows its loading state and the fields are disabled.
- **Validation messages**

| Code | Text |
|---|---|
| "Gmail or user ID" empty | Enter your Gmail address or user ID. |
| "Password" empty | Enter your password. |
| "Gmail address" (code) empty or without `@` | Enter your Gmail address. |
| "6-digit code" not 6 digits | Enter the 6 digits from the email. |
| `BAD_CREDENTIALS` | The server's message: "The Gmail address, user ID or password is wrong." |
| `NOT_FOUND` from `EP-AUTH-07`, `EP-AUTH-08` or `EP-AUTH-09` | "Password sign-in is not switched on yet. Sign in with the Google button." These three never answer `NOT_FOUND`; a server from before backend stage B12 has no such routes and does. The typed client of `packages/shared` turns it into this text (`PASSWORD_OFF_TEXT`), on the web and on Android, so the screens never say "This record no longer exists." for it |
| `ACCOUNT_LOCKED` | The server's message: "Too many wrong passwords. Wait 15 minutes, or sign in with Google." |
| `NOT_REGISTERED` | This Google account is not registered. Ask the owner to add your Gmail address. |
| `USER_INACTIVE` | This account has been switched off. Contact the owner. |
| `GOOGLE_TOKEN_INVALID` | Google sign-in failed. Try again. |
| `RATE_LIMITED` | Too many attempts. Wait a minute and try again. |
| `?error=HANDOFF_INVALID` | Sign-in from the desktop app did not complete. Try again. |
| Arriving with `?next=` after the session ended | Please sign in again. |

- **Motion** M-login-intro once per page load, M-lane-bg on the black panel.

### SCR-FORGOT-PASSWORD · `/forgot-password`

- **Purpose** Ask for a link to set a new password (D-115).
- **Roles** Public.
- **Data** None.
- **Desktop layout** The two panels of SCR-LOGIN. Right panel: heading "Forgot password"; CMP-Input "Gmail or user ID"; CMP-Button primary "Send reset link"; the link "Back to sign in" (to the path in `pm.lastLogin`, else `/admin/login`); and the note, always visible: "No email? Ask the office to reset your password, or sign in with the Google button."
- **Phone layout** As SCR-LOGIN: black band, then the white card with the same content. The button is full width.
- **Components** CMP-Card, CMP-Input, CMP-Button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| "Send reset link" | primary | Posts `{ login }` | EP-AUTH-08 | In place of the form, always: "If this account exists, a link was sent to its Gmail. It works for 30 minutes." The note and "Back to sign in" stay | The error text of section 2 in the error area |

- **States** Sending: the button shows its loading state. The answer is the same whether the account exists or not, so the page never says that a login is unknown.
- **Validation messages** "Gmail or user ID" empty: "Enter your Gmail address or user ID." `RATE_LIMITED`: as SCR-LOGIN.
- **Motion** M-login-intro once per page load, M-lane-bg on the black panel.

### SCR-RESET-PASSWORD · `/reset-password?token=…`

- **Purpose** Set a new password from the emailed link (D-115). The link opens this page, also on a phone; the Android app has no such screen.
- **Roles** Public.
- **Data** None. The token is read from the query and sent only with the save.
- **Desktop layout** The two panels of SCR-LOGIN. Right panel: heading "Set a new password"; CMP-Input "New password" and CMP-Input "Repeat new password" (both type `password`); the help "At least 8 characters."; CMP-Button primary "Save password".
- **Phone layout** As SCR-LOGIN. The button is full width.
- **Components** CMP-Card, CMP-Input, CMP-Button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| "Save password" | primary | Posts `{ token, new_password }` | EP-AUTH-09 | In place of the form: "Password saved. You can sign in with it now." and the link "Go to sign in" (to the path in `pm.lastLogin`, else `/admin/login`). No session is started | `RESET_LINK_INVALID`: the server's message with the link "Ask for a new link" to `/forgot-password`, in place of the form |

- **States** No `token` in the URL: the `RESET_LINK_INVALID` text and "Ask for a new link", with no form.
- **Validation messages**

| Field or code | Text |
|---|---|
| "New password" shorter than 8 characters | Use at least 8 characters. |
| The two fields differ | The two passwords are not the same. |
| `RESET_LINK_INVALID` | The server's message: "This link is wrong, used or expired. Ask for a new one." |

- **Motion** M-login-intro once per page load, M-lane-bg on the black panel.

### SCR-SHELL · wraps every signed-in route

- **Purpose** Frame, navigation, branch context, alerts, search, session.
- **Roles** SA ST IN VI.
- **Data** EP-AUTH-04 at start (`['me']`), with `must_change_password` (D-121); EP-DASH-03 and EP-DASH-04 as in 4.3. For a VI the shell calls only EP-AUTH-04 and EP-AUTH-03, and EP-AUTH-10 and EP-AUTH-11 from the profile menu and the "Choose your own password" dialog (D-115, D-121): the alerts and the search are not asked for, because the server would answer `FORBIDDEN` (D-109).
- **Desktop layout** CMP-Sidebar at the left, CMP-TopBar across the top of the content column, the page below with the padding of `07`, section 3 and a maximum content width of 1440 px.
- **Phone layout** CMP-TopBar, the page with 16 px padding and bottom padding equal to the bottom navigation height plus 24 px, CMP-BottomNav fixed at the bottom. Toasts sit above the bottom navigation.
- **Components** CMP-Sidebar, CMP-TopBar, CMP-BottomNav, CMP-BranchSwitcher, CMP-CommandMenu, CMP-AlertsDrawer, CMP-Avatar, CMP-Switch, CMP-Toast.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| App start | — | Loads the session | EP-AUTH-04 | Render the route | `UNAUTHENTICATED` → login page |
| Command menu typing | — | Searches students | EP-DASH-04 | Result list | Row "Search is not available right now." |
| Alerts bell | CMP-IconButton | Opens the drawer | EP-DASH-03 | List | Drawer shows "Could not load alerts." with "Try again" |
| Sign out | ghost | Ends the session | EP-AUTH-03 | Clear cache, go to `pm.lastLogin` | Clear cache and go anyway |
| "Save" in the Password dialog | primary | Sends `{ current_password?, new_password }` | EP-AUTH-10 | Close; toast "Password saved."; refetch `['me']` | `WRONG_PASSWORD`: the server's message under "Current password". Other errors: section 2 |
| "Save" in the User ID dialog | primary | Sends `{ username }` | EP-AUTH-11 | Close; toast "User ID saved."; refetch `['me']` | `USERNAME_TAKEN`: the server's message under the field. Other errors: section 2 |
| "Remove user ID" | secondary | Sends `{ username: null }` | EP-AUTH-11 | Close; toast "User ID removed."; refetch `['me']` | Section 2 |
| "Save password" in the "Choose your own password" dialog (D-121) | primary | Sends `{ new_password }` only, with no current password | EP-AUTH-10 | Refetch `['me']`; toast "Password saved."; the dialog goes | The error text of section 2; the dialog stays |
| "Sign out" in the "Choose your own password" dialog | secondary | Ends the session, as "Sign out" above | EP-AUTH-03 | As "Sign out" above | As "Sign out" above |

- **Password dialog (D-115)** Title "Set password" when `has_password` of EP-AUTH-04 is false, "Change password" when it is true. Fields: "Current password" (only when `has_password`), "New password", "Repeat new password"; button "Save".
- **User ID dialog (D-115)** Title "User ID". Field "User ID", prefilled with `username`; help "4 to 20 characters: small letters, numbers, dot or underscore. You can sign in with it instead of your Gmail."; button "Save"; and "Remove user ID" (secondary), only when one is set.
- **"Choose your own password" dialog (D-121)** Shown by the shell to every role, on every signed-in route, whenever `must_change_password` of EP-AUTH-04 is true: after the Super Admin gave the person a starting password or reset it, and whichever way the person signed in, with the password or with Google. **It cannot be dismissed**: no close button, Escape does nothing and a click outside does nothing; it stays when the route under it changes. It has the look of CMP-Dialog `sm`, and is a bottom sheet below 768 px. Title "Choose your own password". Text "Your password was set by the office. Choose a new one that only you know." Fields "New password" (help "At least 8 characters.") and "Repeat new password", both CMP-Input of type `password`, with the rules and texts of the Password dialog. Buttons "Save password" (primary) and "Sign out" (secondary), the only way out without a new password. No "Current password" is asked: the server does not check one while the flag is set. On success `['me']` is read again, the toast "Password saved." shows and the dialog goes; the page under it was never left. The server itself refuses nothing while the flag is set (`12` section 4): the dialog is what makes the person choose.

- **States** While `['me']` loads: the app-start view of `07`, section 9 (the logo with the spinner ring on black). If the session ends while the app is open, the next request's `UNAUTHENTICATED` sends the user to the login page with `?next=`.
- **Validation messages** Password dialog: "Use at least 8 characters."; "The two passwords are not the same."; `WRONG_PASSWORD`: "The current password is wrong." "Choose your own password" dialog (D-121): the same two texts for the new password, and "Use at most 72 characters."; it has no current password, so no `WRONG_PASSWORD`. User ID dialog: "Use 4 to 20 characters: small letters, numbers, dot or underscore."; `USERNAME_TAKEN`: "This user ID is taken. Choose another."
- **Motion** M-page on every route change, M-drawer for the sidebar drawer and the alerts drawer, M-toast.

### SCR-ADMIN-OVERVIEW · `/admin`

- **Purpose** Both branches side by side and their sum (BR-DSH-05).
- **Roles** SA.
- **Data** EP-ADM-07 with `month` (default the current month), refetched every 60 s; EP-ADM-10 every 60 s for the gateway state only (D-146).
- **Desktop layout** Header: title "Overview", month field, CMP-Switch "Pause all WhatsApp sending". Row 1: four CMP-StatCard for the combined figures (Fee income, Other income, Expenses, Net), each with the change against last month. Row 2: one CMP-Card per branch, side by side: branch name, button "Open branch", the four month figures in small type, CMP-Gauge of `collection_ratio`, outstanding amount, active students (Licence Only and Learning), classes this month, salary pending, and up to 5 alerts with "View all". Row 3: CMP-Card "WhatsApp numbers": one row per sender with label, phone, status CMP-Badge (while the gateway is offline: "Not checked since {date, time}", as on SCR-ADMIN-WA; D-146), the branches it serves, two CMP-ProgressBar meters ("This hour 12 of 30", "Today 80 of 150") and a paused badge with the reason; link "Manage numbers" to `/admin/whatsapp`. Row 4: CMP-Card "Cancelled payments this month": count and amount, with one link per branch to `/b/<slug>/reports/voids` for that month.
- **Phone layout** One column in the same order; the stat cards form a 2 × 2 grid; branch cards stack.
- **Components** CMP-StatCard, CMP-Card, CMP-Gauge, CMP-ProgressBar, CMP-Badge, CMP-Switch, CMP-Button, CMP-Skeleton, CMP-LaneDivider between rows 1 and 2.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Month field | — | Reloads the figures | EP-ADM-07 | Numbers update | Toast, keep the old numbers |
| Pause all switch | CMP-Switch | After CMP-ConfirmDialog ("Stop all WhatsApp sending for every number? Messages will wait."), sets `paused` | EP-ADM-16 | Toast "All sending paused." or "Sending resumed." | Switch returns to its old position; toast |
| Open branch | secondary | Clears the cache, goes to `/b/<slug>` | — | — | — |

- **States** Loading: skeletons for every card. A branch whose alerts include `RECONCILE_MISMATCH` shows a red banner at the top of its card: "The nightly check found a difference in this branch's totals. Open the activity log." Error: CMP-EmptyState "Could not load the overview." with "Try again".
- **Validation messages** None.
- **Motion** M-count-up on the stat cards (first load and month change only), M-gauge-sweep, M-list-stagger for the cards.

### SCR-ADMIN-BRANCHES · `/admin/branches`

- **Purpose** List branches, add one, rename, choose its WhatsApp number, switch it off.
- **Roles** SA.
- **Data** EP-ADM-01; EP-ADM-10 for the list of senders.
- **Desktop layout** Header with "Add branch" (primary); the button is hidden for now (D-142), the dialog behind it stays built. CMP-DataTable: Name, Slug, Code prefix, Database binding, File binding, WhatsApp number (CMP-Select of sender labels plus "None"), Active (CMP-Switch), "Open".
- **Phone layout** One CMP-Card per branch with the same fields stacked.
- **Components** CMP-DataTable, CMP-Dialog, CMP-Input, CMP-Select, CMP-Switch, CMP-Button, CMP-ConfirmDialog.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Add branch → Save (hidden for now, D-142) | primary | Sends `slug`, `name`, `code_prefix`, `db_binding`, `r2_binding` | EP-ADM-02 | Toast "Branch added." | Texts below |
| Name (inline edit) | — | Renames | EP-ADM-03 | Toast "Saved." | Toast |
| WhatsApp number select | CMP-Select | Sets `wa_sender_id` (or null) | EP-ADM-03 | Toast "Messages for this branch now go from {label}." | Select returns to the old value |
| Active switch | CMP-Switch | After confirm ("Staff of this branch will not be able to sign in while it is switched off."), sets `active` | EP-ADM-03 | Toast | Switch returns |

- **States** Loading: table skeleton. Empty cannot happen (two branches are seeded).
- **Validation messages**

| Field or code | Text |
|---|---|
| Slug | Use 2 to 20 lower-case letters, digits or hyphens. |
| Name | Enter the branch name (2 to 80 characters). |
| Code prefix | Use 2 to 4 capital letters. |
| `UNKNOWN_BINDING` | The server has no database or file store with that name. Add it to the Worker settings and deploy first (see 15). |
| `EXISTS` | That slug, prefix or binding is already used. |

- **Motion** M-dialog, M-row-highlight on the new row.

### SCR-ADMIN-USERS · `/admin/users`

- **Purpose** Decide who can sign in, with which role, in which branch.
- **Roles** SA.
- **Data** EP-ADM-04 (filters `branch_id`, `role`, `active` in the URL); EP-ADM-01 for branch names; inside the dialog, EP-STF-01 sent with `X-Branch` set to the chosen branch: with `instructors=1` for an instructor, and with `active=1` for Branch staff and a Vehicle In-charge (D-149).
- **Desktop layout** Header with "Add user" (primary). CMP-FilterBar: branch, role, active. CMP-DataTable: Name (with CMP-Avatar), Gmail, Role CMP-Badge, Password (D-121, below), Branch, Linked staff record (every branch role, D-149; empty for an office-staff login from before D-149), Last sign-in, Active (CMP-Switch), "Edit" and "Reset password".
- **Password column (D-121)** After Role. The text follows `password_state` of the row: "None" (`none`), "Starting password" (`starting`), "Set" (`set`). When `locked` is true a small CMP-Badge "Locked" (warning) stands beside it. When the server does not send `password_state` (a server from before D-121) the cell shows "—". No password is ever shown, and there is none to show.
- **Phone layout** Cards: name, Gmail, role and branch badges, the line "Password: {text}" with the "Locked" badge, the switch, "Edit" and "Reset password".
- **Table widths (D-121)** In the table (768 px and up) "Reset password" is a CMP-IconButton with a key icon, the accessible name and tooltip "Reset password": a worded button made the table wider than its box. The Password column shows from 1280 px, like "Last sign-in"; below that the state is read on the phone card or in the reset dialog.
- **Components** CMP-DataTable, CMP-FilterBar, CMP-Dialog, CMP-Input, CMP-SegmentedControl, CMP-Select, CMP-Switch, CMP-Badge, CMP-ConfirmDialog.
- **Dialog fields** Gmail address; Name; Role (CMP-SegmentedControl: Owner, Branch staff, Instructor, Vehicle In-charge; below 768 px a CMP-Select with the same four); Branch (hidden for Owner); Staff record (every role but Owner, D-149): a CMP-Select whose first option is "New staff record", chosen when adding, then the records of that branch that have no login: for an instructor the active instructors, for Branch staff and a Vehicle In-charge (D-109) every active record, instructor or not. With "New staff record" two fields follow: "Phone" (required) and "Monthly salary" (CMP-MoneyField, optional, ₹0 when empty), with the hint "{name} is added to Staff and salary in this branch. Change the designation, joining date or salary there." For a Vehicle In-charge the line "A Vehicle In-charge sees only the vehicle log." follows. In "Edit" the select shows the linked record; an office-staff login from before D-149 shows "Not linked" until a record is chosen, and nothing is sent while it stays so; and, last, in the "Add user" dialog only (D-121): "Starting password", optional, CMP-Input of type `password`, with the hint "Optional. 8 to 72 characters. Tell the person this password; they will be asked to choose their own at first sign-in. Leave empty for Google sign-in only." The "Edit" dialog has no password field: a password is changed with "Reset password".
- **"Reset password" (D-121)** A row action beside "Edit", on every row but the Super Admin's own (one's own password is changed with "Password" in the profile menu). It opens a CMP-Dialog `sm`: title "Reset password for {name}?"; text "Type a new starting password and tell {name}. They will be signed out everywhere and asked to choose their own at the next sign-in. This also unlocks the account."; field "New starting password" (CMP-Input of type `password`, 8 to 72 characters); buttons "Reset password" (primary) and "Go back".
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Add user → Save | primary | Sends `email`, `name`, `role`, `branch_id`; `staff_id`, or for "New staff record" `phone` and `monthly_salary_paise` (D-149); and `password` when "Starting password" is filled (D-121) | EP-ADM-05 | Toast "{name} can now sign in with {email} and the starting password." when a starting password was given, else "{name} can now sign in with {email}." | Texts below |
| Edit → Save | primary | Sends the changed fields | EP-ADM-06 | Toast "Saved. {name} has been signed out and must sign in again." when role or branch changed, else "Saved." | Texts below |
| Active switch | CMP-Switch | After confirm ("{name} will be signed out everywhere at once."), sets `active` | EP-ADM-06 | Toast | Switch returns; show the server message |
| Reset password → "Reset password" (D-121) | primary | Sends `{ new_password }` and nothing else | EP-ADM-06 | Close; toast "Password reset for {name}."; the row reads "Starting password" and loses its "Locked" badge | A `VALIDATION` on `new_password` shows the server's text under the field; other errors: section 2 |

- **States** Loading: table skeleton. Empty with filters: "No users match these filters." with "Clear filters".
- **Validation messages**

| Field or code | Text |
|---|---|
| Gmail address | Enter a Google email address. |
| Name | Enter the person's name (2 to 80 characters). |
| Branch | Choose a branch. |
| Staff record | Choose the instructor's staff record. · Branch staff and Vehicle In-charge: Choose the person's staff record. (Shown only when the select is empty, as "New staff record" is chosen when adding.) |
| Phone (D-149) | Enter a valid 10-digit Indian mobile number. |
| Starting password, New starting password (D-121) | The shared rule's own texts: "Use at least 8 characters." · "Use at most 72 characters." "New starting password" empty: the first of them. "Starting password" may be left empty |
| `VALIDATION` on `new_password` for one's own account | The server's text: "Use "Password" in your profile menu for your own account." (the action is not offered on one's own row, so this is seen only when two windows disagree) |
| `EXISTS` | This Gmail address is already registered. |
| `LAST_SUPER_ADMIN` | At least one owner account must stay active. |

- **Motion** M-dialog, M-row-highlight.

### SCR-ADMIN-WA · `/admin/whatsapp`

- **Purpose** Link WhatsApp numbers, set safety limits, pause, choose which branch uses which number (BR-WA-01 to 06, BR-WA-30 to 39).
- **Roles** SA.
- **Data** EP-ADM-10 refetched every 15 s; EP-ADM-01; EP-ADM-12 every 2 s while a link dialog is open.
- **Desktop layout** Header: gateway chip ("WhatsApp server online", or "WhatsApp server offline since 10:42" in red, with the date before the time when it is not today: "offline since 31 Dec, 19:41"; D-146), CMP-Switch "Pause all WhatsApp sending", "Add number" (primary). One CMP-Card per sender, two per row on wide screens: label (editable), phone, status CMP-Badge with the labels and tones of `07`, section 8 (Not linked, Linking, Connected, Disconnected, Logged out), paused badge with reason ("Paused by you", "Paused after failures", "Paused: logged out"). **While the gateway is offline** (D-146) the status badge reads "Not checked since {date, time}" in the neutral tone, from the sender's `last_seen_at` (the time alone when it is today, else "31 Dec, 19:41"), because a stored status is only as new as the gateway's last pull. **While `desired` is `logout`** a neutral badge "Logging out…" stands beside the status badge (BR-WA-06), "Used by" chips for its branches, two CMP-ProgressBar meters (this hour, today), the line "Added to groups today {added_today} of {adds_per_day}" (or "Direct adding to groups is off" when `adds_per_day` is 0; D-103), `last_error` in small red text, and buttons: "Link" or "Link again", "Log out", "Pause" or "Resume", "Limits", "Delete". Below the cards: CMP-Card "Which branch uses which number" with one CMP-Select per branch.
- **Phone layout** One card per row; buttons wrap into two rows; the branch card is last.
- **Components** CMP-Card, CMP-Badge, CMP-ProgressBar, CMP-Switch, CMP-Dialog, CMP-Tabs, CMP-QrCode, CMP-Input, CMP-Select, CMP-ConfirmDialog, CMP-Skeleton.
- **Link dialog** Two tabs.
  - "Scan QR": on open, call EP-ADM-14 with `method: "qr"`, then poll EP-ADM-12. While `status` is `pairing` and `qr_payload` is empty: skeleton with "Waiting for the WhatsApp server…". With a `qr_payload`: CMP-QrCode (240 px, `07`) and the steps "1. Open WhatsApp on the school phone. 2. Tap the menu, then Linked devices, then Link a device. 3. Scan this code." When `status` becomes `connected`: "Linked to +91 XXXXX XXXXX" and close after 1.5 s. When `status` returns to `unlinked` without connecting: "Timed out. Try again." with "Try again" (EP-ADM-14).
  - "Use a code": number with country code (default `91`), "Get code" calls EP-ADM-14 with `method: "code"` and `phone`. Show `pairing_code` in two groups of 4 letters, and the steps "On the phone: Linked devices, Link a device, Link with phone number instead, then enter this code."
  - If the gateway is offline both tabs show "The WhatsApp server is offline. Linking is not possible right now." and no request is made.
- **Limits dialog** Fields: Messages per hour (1 to 200); Messages per day (1 to 1000); Direct adds a day (0 to 200, with the hint "Students this number may add to WhatsApp groups in a day. 0 turns it off: students get the group link instead."; D-103); Shortest gap in seconds (3 or more); Longest gap in seconds (at least the shortest); Send from and Send until (`type="time"`, stored as minutes; until must be after from); Pause after this many failures in a row (1 to 50). A line under the fields: "With these settings: about {min(per_hour, floor(3600 ÷ average gap))} messages an hour, at most {per_day} a day." A side panel shows the advice of BR-WA-39 as five lines:
  1. "With a new number, start at 30 a day for the first week and raise slowly."
  2. "Use a separate SIM that has been on WhatsApp for some time."
  3. "Ask every student at the desk to save the school's number and send Hi first."
  4. "Open WhatsApp on the phone at least once a week, or WhatsApp will log this link out."
  5. "Keep direct adds to groups at 20 a day or fewer."
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Add number → Save | primary | Sends `label` | EP-ADM-11 | New card "Not linked"; the link dialog opens | Toast |
| Label (inline edit) | — | Renames | EP-ADM-13 | Toast "Saved." | Toast |
| Link, Link again, Try again | primary | Starts linking | EP-ADM-14 | Dialog as above | "Could not start linking. Try again." |
| Poll in dialog | — | Reads the sender every 2 s | EP-ADM-12 | Dialog updates | After 5 failed polls: "Lost contact with the server." |
| Log out | danger-outline | After confirm ("Messages will stop until a number is linked again."), asks the gateway to unlink | EP-ADM-15 | Toast "Log-out requested."; the badge "Logging out…" until the gateway has done it, then "Not linked" (D-146) | Toast |
| Pause, Resume | secondary | Sets `paused` | EP-ADM-13 | Badge updates; Resume toast "Sending resumed. The failure count was reset." | Toast |
| Limits → Save | primary | Sends the limit fields | EP-ADM-13 | Toast "Limits saved." | Field errors |
| Pause all | CMP-Switch | After confirm, pauses or resumes all | EP-ADM-16 | Toast | Switch returns |
| Branch number select | CMP-Select | Sets the branch's `wa_sender_id` | EP-ADM-03 | Toast "Messages for {branch} now go from {label}." | Select returns |
| Delete | danger-outline | After confirm, removes the sender | EP-ADM-17 | Card disappears | `SENDER_IN_USE` text below |

- **States** Loading: card skeletons. Empty: CMP-EmptyState "No WhatsApp number yet. Add one and link it by scanning a QR code." with "Add number".
- **Validation messages**

| Field or code | Text |
|---|---|
| Label | Enter a name for this number (2 to 40 characters). |
| Number for code | Enter the number with country code, digits only, for example 919847012345. |
| Messages per hour | Enter a number from 1 to 200. |
| Messages per day | Enter a number from 1 to 1000. |
| Direct adds a day | Enter a number from 0 to 200. |
| Shortest gap | Enter 3 seconds or more. |
| Longest gap | Must be at least the shortest gap. |
| Send until | Must be later than Send from. |
| Failures | Enter a number from 1 to 50. |
| `SENDER_IN_USE` | This number is assigned to a branch. Choose another number for that branch first. |

- **Motion** M-qr-pulse in the link dialog (it ends with the check when linked), M-dialog, M-list-stagger for the cards.

### SCR-ADMIN-AUDIT · `/admin/audit`

- **Purpose** Who signed in, who was refused, and every change to users, branches and numbers.
- **Roles** SA.
- **Data** EP-ADM-08 with `from`, `to`, `action` (default the last 7 days).
- **Desktop layout** CMP-FilterBar (date range, action). CMP-DataTable: When, Who, Action, Summary. A row opens to show the changed fields, old value and new value.
- **Phone layout** Cards with the same four values; tap to expand.
- **Components** CMP-FilterBar, CMP-DataTable, CMP-DateField, CMP-Select, CMP-LoadMore.
- **Actions** None that change data. CMP-LoadMore requests the next page of EP-ADM-08.
- **States** Loading: table skeleton. Empty: "Nothing recorded in this period." Error: "Could not load the activity log." with "Try again".
- **Validation messages** "The end date must be on or after the start date."
- **Motion** M-list-stagger on the first page only.

### SCR-DASH · `/b/:slug` (SA, ST)

- **Purpose** This branch's month at a glance, the tests of the next 7 days, and first of all what waits for the office's approval (BR-DSH-01 to 03, BR-DSH-08, BR-DSH-09).
- **Roles** SA ST.
- **Data** EP-DASH-01 with `month` (default the current month), refetched every 60 s. "To approve" (D-136): EP-STU-23 and EP-PAY-13, both with `status` = `pending`, refetched with the dashboard.
- **Desktop layout** 12-column grid.
  - Row A: title "Dashboard", the branch short name, month field; at the right three quick actions: "Add student" (primary), "Record payment" (secondary), "Add expense" (secondary).
  - **Row A2, "To approve"** (D-136, BR-DSH-09; drawn only while EP-STU-23 or EP-PAY-13 has items): one CMP-Card across the 12 columns, above every other card, titled "To approve" with a red count badge (the true number: `totals.count` of `EP-STU-23` plus that of `EP-PAY-13`, D-139). One row for each waiting item, oldest first by the moment it was sent; each of the two lists shows its first 50 and "Show more" (ghost) loads the next page by `next_cursor` (D-139). While its two lists load it holds as many row-high places as the kept alert counts `STUDENTS_TO_APPROVE` and `COLLECTIONS_TO_APPROVE` say (nothing when they are 0; the places fill after 400 ms like any placeholder), so the cards below do not jump (D-139); a list that fails shows "Could not load what waits for approval." with "Try again" inside the card. Long names wrap; a student code never breaks. A student added by an instructor reads the name, CMP-LPlate with the type, the licence class, "Added by {instructor} · {date and time}", and, when they took money, "₹2,000 cash taken" (or "UPI"); a collection reads as a row of the "To approve" card of SCR-PAYMENTS. Each row has "Approve" (primary) and "Reject" (danger-outline).
  - Row B: four CMP-StatCard: Fee income, Other income, Expenses, Net. Each shows the amount and the change against `previous` ("12% more than last month" or "8% less"; hidden when the previous value is 0). Net is red when negative.
  - Row C: 4 columns CMP-Card "Collection" with CMP-Gauge (`collection_ratio` as a percentage), "Outstanding ₹…" and the link "View dues"; 5 columns CMP-Card "Income and expenses, last 6 months" (Recharts grouped bars from `trend`, colours in the order `08`, section 6.3 gives); 3 columns CMP-Card "Expenses by category" (the five largest of `expense_breakdown` as horizontal bars, the rest summed as "Other").
  - Row D: three CMP-Card of 4 columns each: "Learner's tests" (`tests.learners`), "Driving tests" (`tests.driving`) and "Recent activity" (CMP-Timeline of `activity`). Each test card holds every student with that test from today to today + 7, whether or not a fee is due (BR-DSH-08, D-107), under the headings "Today", "Tomorrow" and "Next 7 days", each heading with its count; a heading with no student is left out. A row shows the student's name and code and, under "Next 7 days", the date ("27 Dec"); it opens the profile. In "Driving tests" a row whose balance is above 0 also shows the balance as a CMP-Badge (`danger`) and a "Remind" button; a row with no balance shows neither. "Learner's tests" has no amount and no button. A card grows with its list: no row is cut and nothing scrolls inside a card. The day a student falls under comes from `student-rules.ts` of `packages/shared`, which the instructor's lists and the Android app use too.
  - Row E: three small CMP-Card links: "Current students" (with the counts of Learning + Licence, Learning and Licence Only, to Students; past students are not counted, BR-STU-15), "Classes this month" (to Reports, kind `classes`), "Salary pending" (to Staff and salary).
- **Phone layout** Row A becomes the title and month field, then the three quick actions in one row, each a CMP-IconButton (`secondary`, 48 px) with its label under it in caption type. Then "To approve", when drawn: each row a card, "Approve" and "Reject" full width side by side. Stat cards 2 × 2. Then Collection, the 6-month chart at 220 px high, "Learner's tests", "Driving tests", Expenses by category, Recent activity, the three small cards. No sideways scrolling: the chart shows 6 bars at any width.
- **Components** CMP-StatCard, CMP-Card, CMP-Gauge, CMP-Timeline, CMP-Button, CMP-Badge, CMP-Skeleton, CMP-EmptyState, CMP-LaneDivider under Row B.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Month field | — | Reloads | EP-DASH-01 | Numbers update | Toast, keep old numbers |
| Approve (a student row of "To approve") | primary | Opens SCR-STUDENT-FORM in its approve mode for that waiting student (D-136) | EP-STU-24 | See SCR-STUDENT-FORM | — |
| Reject (a student row) → Reject student | danger-outline | Dialog "Reject {name}?" with Reason\* (CMP-Textarea, 5 to 200 characters) and the line "Nothing is saved and {name} is not told. {instructor} will be told it was rejected."; button "Reject". One key for the request, kept until a definite answer (D-084). Sends `{ reason }` | EP-STU-25 | Toast "Rejected."; the row leaves the list | `WRONG_STATUS` → "Someone has already decided this one." and the list is fetched again |
| Approve, Reject (a collection row of "To approve") | as SCR-PAYMENTS | As the "To approve" card of SCR-PAYMENTS (D-133) | EP-PAY-14, EP-PAY-15 | As SCR-PAYMENTS | As SCR-PAYMENTS |
| Remind (a row of "Driving tests" with a balance) | whatsapp, sm | Queues one balance reminder | EP-PAY-07 | Toast from the result texts of SCR-DUES | Toast |
| Add student | primary | Opens SCR-STUDENT-FORM | — | — | — |
| Record payment | secondary | Opens SCR-PAYMENT-FORM | — | — | — |
| Add expense | secondary | Opens SCR-TXN-FORM on `/b/:slug/money?tab=expenses` | — | — | — |

- **States** Loading: skeletons for cards, chart and lists. A month with no data shows zeros and the chart with empty bars. "Learner's tests" empty: "No learner's tests in the next 7 days." "Driving tests" empty: "No driving tests in the next 7 days." "Recent activity" empty: "Nothing recorded yet." Error: CMP-EmptyState "Could not load the dashboard." with "Try again".
- **Validation messages** None.
- **Motion** M-count-up on the stat cards (first load and month change, not on the 60 s refetch), M-gauge-sweep, M-list-stagger for cards and list rows.

### SCR-DASH-INSTRUCTOR · `/b/:slug` (IN)

- **Purpose** The instructor's day: the branch's current students (D-136), the +1 button, their tests of the next 7 days, and the students this instructor added that wait for approval (BR-DSH-04, BR-DSH-08, BR-CLS-02, BR-STU-19).
- **Roles** IN.
- **Data** EP-DASH-02.
- **Desktop layout** "Hello, {name}". Then, only while `pending` has items, a CMP-Card "Waiting for approval" (D-136): one row for each student this instructor added who waits, oldest first, with the name, CMP-LPlate with the type, the licence class, "Sent {date}" and, when they took money, "₹2,000 taken, waiting for approval"; no button, because the office approves or rejects, and a rejection is told by push. Four CMP-StatCard: Students, Marked today, Marked this month, Almost done. Then two CMP-Card side by side, "Learner's tests" and "Driving tests" (D-107), built in the browser from `items`: the current students whose `learners_test_date` (with no `learners_passed_on`) or `test_date` is from today to today + 7, under the headings and in the order of SCR-DASH. A row shows the name, the code and, under "Next 7 days", the date. There is no amount and no button. A card with no student is not drawn. CMP-SegmentedControl "Class date: Today / Yesterday" (default Today, returns to Today on reload). Then the student cards of SCR-MY-STUDENTS in a 2-column grid, students who are not completed first, then by name.
- **Phone layout** "Waiting for approval" first when drawn, then stat cards 2 × 2, the two test cards one under the other, the date control full width, cards in one column.
- **Components** CMP-StatCard, CMP-SegmentedControl, CMP-Card, CMP-ProgressRing, CMP-Button, CMP-Dialog, CMP-ConfirmDialog, CMP-Textarea, CMP-LPlate.
- **Actions** The cards and the drawer of SCR-MY-STUDENTS, with the same controls: "+1 road", "+1 ground" and "−1" on a card (D-147), and in the drawer the three cards "Classes", "Payment" and "Licence" with "More" (D-116; EP-CLS-02, EP-PAY-09, EP-CLS-03, EP-STU-18).
- **States** Loading: skeletons. Empty: CMP-EmptyState "No current students in this branch yet." (D-136: nothing is assigned, so the list is empty only when the branch has no current student.)
- **Validation messages** As SCR-MY-STUDENTS.
- **Motion** M-count-up, M-class-tick, M-course-complete, M-press.

### SCR-MY-STUDENTS · `/b/:slug/my-students`

- **Purpose** The branch's current students (D-136) with large class buttons, and for each student one view with the classes, the payment and the next step of the licence (D-116). The page title and the navigation label are "Students".
- **Roles** IN.
- **Data** EP-STU-01 with `q` (returns `StudentLite[]`, every current student of the branch, BR-STU-13). Drawer: EP-STU-03 and EP-CLS-01 (not for a Licence Only student). The UPI QR for "Take payment": EP-SET-01 (`payment_qr`) and EP-SET-03. The instructor's permissions: `instructor` of EP-AUTH-04 (BR-STU-18). "Add student": `enrol_options` of EP-SET-01.
- **Permissions** (D-093; on by default since D-136, except extra classes) "Take payment" is shown only while `collect_fees` is on, "Add extra classes" only while `add_extra_classes` is on, and "Add student" only while `add_students` has at least one type. A control that is off is not drawn at all: an instructor without `collect_fees` sees the balance and no button. The licence steps need no switch (D-092).
- **Desktop layout** Search field, the "Class date" control and, at the right of that row, "Add student" (primary), then cards in a 2-column grid. Each card: CMP-ProgressRing 72 px with "12 / 30" inside, name, code, licence class, stage CMP-Badge, the line "Road 12 of 25 · Ground 0 of 5" (D-147), "48 h done · 18 classes left", test date when set, the line "Balance ₹5,000" when the balance is above 0 (D-073), and the buttons: "−1" (secondary, lg, 96 px wide, disabled at 0), "+1 road" (primary, lg, fills the rest, disabled when the road classes are done) and "+1 ground" (secondary, lg, as the convention of section 2, D-147). A completed student's card shows a green "Completed" badge, and in place of the disabled "+1 road" the button "Add extra classes" (primary, lg). A Licence Only student's card (D-136: instructors see them now; `classes` is null) has no ring, no hours and no class buttons: CMP-LPlate in its `licence` variant, the name, code, licence class, stage badge, test date and balance line; the card opens the drawer.
- **Phone layout** One column. Buttons are 48 px high. The card body (not the buttons) opens the drawer.
- **Drawer (CMP-Drawer)** Name, code, phone with "Call" (`tel:`) and "WhatsApp" (`https://wa.me/91…`) links, alternative phone, gender, licence class, stage, learner's test date (while no pass date is recorded), test date; then CMP-Timeline of `ClassEntry` rows: "Class 12 completed" or "Reduced by 1" or "Correction +2", the class date, who taught, the note, who recorded it and when, and the count after. A Learning student shows no stage. There is no "Update" button (D-116). Between the details and the timeline come the **student actions** (the pattern of `07` section 5.7), one card under the other because the drawer is narrow:
  - **Classes** (a type with classes; not drawn for Licence Only): "12 of 30", the line "Road 12 of 25 · Ground 0 of 5" and the hours; "+1 road" (primary, with the date of the page's "Class date" control) and "+1 ground" (secondary, D-147); "−1" (secondary); "Add extra classes" (ghost; only while `add_extra_classes` is on). When the course is complete, "Add extra classes" is the primary button; without the switch the card shows the green "Completed" badge and no main button.
  - **Payment**: "Balance ₹5,000", or "Fully paid"; "Take payment" (primary; only while `collect_fees` is on and the balance is above 0). While `pending_collection_paise` is above 0 the card also shows a CMP-Badge "Pending approval" with the line "₹2,000 sent for approval"; the balance shown is the server's balance, which does not yet include it (D-133). "Take payment" is hidden when the balance minus `pending_collection_paise` is 0. No "Send reminder": an instructor sends no messages. Without the switch: the balance line only.
  - **Licence** (a type with a licence; not drawn for Learning): the licence step bar and the next-step button or buttons of `nextLicenceSteps(student, 'instructor')` (`04` section 1). When the step is blocked for want of the application number: no step button, and the lines "Needs the application number." and "Ask the office to add the application number."
  - **More** (secondary; a type with a licence only): "Go back one step" (hidden at Enrolled) and "Change step by hand".
- **Components** CMP-Input, CMP-SegmentedControl, CMP-Card, CMP-ProgressRing, CMP-Badge, CMP-Button, CMP-Drawer, CMP-Timeline, CMP-Dialog, CMP-Textarea, CMP-ConfirmDialog, CMP-MoneyField, CMP-Select, CMP-DateField, CMP-PhoneField.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| +1 road, +1 ground | primary, lg (ground: secondary) | Sends `{ action: "complete", class_type, class_date }` with a key made at the tap; the button shows its loading state | EP-CLS-02 | M-class-tick on the ring; toast "Road class 13 of 25 saved for Rahul." (or "Ground class …", D-147); when `completed_course` is true, M-course-complete and toast "Rahul has completed all 30 classes." | `SAME_DAY_CLASS` → CMP-ConfirmDialog "A road class is already marked on this date for Rahul. Add another?" ("A ground class …"); other texts below; no answer → toast "Not saved. Check the internet and tap again." and the same key is kept for the next tap on this student until a definite answer, for the same body only (D-082, D-084) |
| −1 | secondary, lg | Opens a dialog: Road / Ground (D-147), "Reduce one road class for Rahul. Now 13 of 25, after 12 of 25." with a required "Reason" CMP-Textarea; "Reduce" sends `{ action: "reduce", class_type, note }` | EP-CLS-02 | Ring updates; toast "Reduced to 12 of 25 road classes." | Texts below |
| Take payment → Send for approval | primary | Dialog "Take payment from Rahul" (D-073, D-133): "Balance ₹5,000" (with "₹2,000 already sent for approval" when there is one); Amount\* (CMP-MoneyField, chip "Full balance" = the balance minus what is already sent); Method\* (CMP-SegmentedControl Cash / UPI, starts on Cash); with UPI, the branch QR picture 220 px wide with the caption "Scan to pay" when one is set (nothing when none is set), and Reference ("UPI reference", optional); the line "Balance after approval: ₹…". One key for the same amount, method and reference, kept until a definite answer, also across closing and reopening the dialog (D-084). "Send for approval" sends `{ amount_paise, method, reference }` | EP-PAY-09 | Toast "Sent for approval. ₹2,000 from Rahul will count when the office approves it." (on a phone no toast: the drawer's Payment card shows the line, `07` CMP-Toast, D-139); the card shows "Pending approval". No receipt number and no WhatsApp message line: nothing is recorded yet | `AMOUNT_EXCEEDS_BALANCE` → "This is more than Rahul still owes, counting what is already sent for approval."; texts below |
| Add extra classes → Add classes | primary | Dialog "Extra classes for Rahul" (D-073): Road / Ground (D-147), Number of classes (number field, 1 to 20, default 1) and the line "₹500 per class · ₹500 will be added to the fee · new total 26 road classes"; the fee per class is the student's `extra_class_fee_paise` and cannot be changed here. One key for the same count, kept until a definite answer, also across closing and reopening the dialog (D-084). "Add classes" sends `{ count, class_type }` | EP-CLS-03 | The ring's total updates; toast "1 extra class added for Rahul. Fee +₹500." plus the message line of SCR-PAYMENT-FORM | Texts below |
| Next step (Licence card) | primary ("Test failed": secondary) | The button or buttons of `nextLicenceSteps(student, 'instructor')` (`04` section 1, D-116). "Learner's test applied", "Test passed" and "Test failed" ask nothing and send `{ stage }` on the click. "Learner's test passed" opens a dialog with "Date passed"\* (CMP-DateField, default today) and sends `{ stage: "learners_passed", passed_on }`; the pass does not touch groups (D-113). "Set driving test date" and "Set new test date" open a dialog with "Test date"\* and send `{ stage: "test_scheduled", test_date }`. The main button of these dialogs is "Save step". "Licence issued" is the row below | EP-STU-18 | Toast "{button label} saved for {name}." ("Learner's test passed saved for Rahul.") with the button "Undo", for 10 s; the bar, the stage badge and the step button move on | `TEST_BEFORE_30_DAYS` → the confirm of "Set test date" on SCR-STUDENTS; `APP_NO_REQUIRED` → toast with the text below, and the card shows its blocked state; nothing is saved (D-105); texts below |
| Licence issued (Licence card, at Test passed) | primary | Dialog with "Licence number" (optional, up to 30 characters) and "Licence issued on" (default today), main button "Save step". Then CMP-ConfirmDialog "Mark the licence as issued? {name} will leave your list. This cannot be undone here." with "Go back" and "Mark as issued". Sends `{ stage: "licence_issued", licence_no?, licence_issued_on? }` | EP-STU-18 | Toast "Licence issued saved for {name}." with **no** "Undo": `past` is true, the drawer closes and the card leaves the list, and the API refuses the instructor any further change (BR-STU-13) | Texts below |
| Undo (on the toast) | — | Sends `{ stage }` with the stage the student had before the step (`04` section 1, item 4). A date the step set is not cleared by this call: EP-STU-18 never clears one | EP-STU-18 | Toast "Undone." | The error is shown as a toast and the student is read again; the screen never says "Undone." for a call that failed |
| Go back one step (More) | — | CMP-ConfirmDialog "Move {name} back to {earlier stage label}?" with "Go back" and "Move back"; then the same call as Undo. Hidden at Enrolled | EP-STU-18 | Toast "Undone." | Toast |
| Change step by hand (More) → Save step | primary | The dialog that "Update" opened before D-116, titled "Change step by hand" (D-092): Step\* (CMP-Select of the seven stages, names of `STAGE_LABELS`). With "Learner's passed": "Date passed"\* (default today). With the test stage: "Test date" (optional). With "Licence issued": "Licence number" (optional, up to 30 characters), "Licence issued on" (default today) and the note "Rahul will leave your list.", and the confirm of the row "Licence issued" above. "Save step" sends `{ stage, passed_on?, test_date?, licence_no?, licence_issued_on? }` | EP-STU-18 | Toast "Stage changed to {label}." and the dialog closes. When `past` is true the drawer closes and the card leaves the list | `TEST_BEFORE_30_DAYS` → the confirm of "Set test date" on SCR-STUDENTS; `APP_NO_REQUIRED` → the text below in a warning panel inside the dialog, which stays open and saves nothing (D-105); texts below |
| Add student → Send for approval | primary | Dialog "Add student" (D-094, widened by D-136): the fields of the add form of SCR-STUDENT-FORM, in its order, without Discount and its reason and without an instructor: Type\* (radio cards of the types in `enrol_options`, in the order of `07` section 8, the first one chosen), Name\*, WhatsApp number\*, Gender\* (Male / Female), Date of birth\* (CMP-DateField, D-105), Licence class\* (the classes offered for the chosen type), Enrolment date\* (default today), the line "Fee ₹9,500" from `standard_fee_paise` with "The office may give a discount when it approves.", Alternative phone, Licence application number (optional), Address, Notes (with the hint "Only the office reads this."), then "Amount taken now" (CMP-MoneyField, optional, up to the fee) and, once an amount is typed, Method (Cash / UPI, with the QR as in "Take payment") and Reference. The Licence Only note is gone: every instructor sees Licence Only students now. One key for the same body (D-084). "Send for approval" sends `{ category, name, whatsapp, gender, dob, licence_class, enrol_date, alt_phone?, address?, licence_app_no?, notes?, payment? }` | EP-STU-19 | Toast "{name} sent for approval. The office will check and add them." and, with a payment, a second line "₹{amount} waits for approval too."; the student shows under "Waiting for approval" on Home (SCR-DASH-INSTRUCTOR). No code, no message line and no group sentence: no student is saved until the office approves (D-136) | Texts below. No `DUPLICATE_PHONE` here: the office checks the number when it approves |

- **States** Loading: card skeletons. Empty with no search: as SCR-DASH-INSTRUCTOR. Empty with a search: "No student matches "{q}"."
- **Validation messages**

| Field or code | Text |
|---|---|
| Reason | Give a reason of at least 5 characters. |
| `CLASS_COUNT_OUT_OF_RANGE` (on +1) | All road classes are done for this student. / All ground classes are done for this student. (D-147) |
| `CLASS_COUNT_OUT_OF_RANGE` (on −1) | The count is already 0. |
| `CLASS_COUNT_OUT_OF_RANGE` (on Add extra classes) | The total cannot go above 100 classes. |
| Amount | Enter an amount of ₹1 or more. |
| `AMOUNT_EXCEEDS_BALANCE` | The amount is more than the balance of {balance}. Enter {balance} or less. |
| Number of classes | Enter a number from 1 to 20. |
| `STUDENT_ARCHIVED` | This student is archived. Ask the office. |
| `FORBIDDEN` (+1, −1) | This student is no longer in the current list. Ask the office. (D-136: the student was archived or has finished.) |
| `FORBIDDEN` (Take payment, Add extra classes, a licence step, Add student) | You are not allowed to do this. Ask the office. (The screen then reads EP-AUTH-04 again, so a control that was switched off disappears.) |
| Date passed, Licence issued on | Choose a date that is not after today. |
| Licence number | Use up to 30 characters. |
| Name, WhatsApp number, Alternative phone, Gender, Date of birth, Licence class, Enrolment date (Add student) | The texts of SCR-STUDENT-FORM |
| `APP_NO_REQUIRED` (a licence step) | Ask the office to add the application number. |
| Amount taken now | Enter an amount from ₹1 up to the fee. |

- **Motion** M-class-tick, M-course-complete, M-press, M-ring-draw when cards first appear, M-drawer, M-dialog.

### SCR-STUDENTS · `/b/:slug/students`

- **Purpose** Find, filter and act on the current students of every type. Past students (BR-STU-15) are on SCR-PAST-STUDENTS.
- **Roles** SA ST.
- **Data** EP-STU-01 with the filters in the URL; EP-GRP-01 for the filter choices.
- **Desktop layout** Header: "Students", the number loaded, the link "Past students" (to `/b/:slug/past-students`), "Import" (secondary, to `/b/:slug/students/import`), "Add student" (primary). The list asks for `past=no`, so it holds current students only. CMP-FilterBar: search (`q`); Type as CMP-SegmentedControl All / Learning + Licence / Learning / Licence Only (`category`; from 768 px, a CMP-Select below that); selects Payment (All, Due, Paid, Pending, Partially paid → `payment`), Stage (`stage`), Group (All, Passed with no group = `none`, names → `group_id`), Learner's test (All, Passed, Pending → `learners`), Road Safety (All, Attended, Pending → `safety`), Test date from and to (`test_from`, `test_to`), WhatsApp (All, Not on WhatsApp = `invalid`, Do not message = `blocked` → `wa`), Status (Active, Archived, All → `status`), Sort (Newest, Name, Test date, Balance → `sort`). "Clear filters" appears when any filter is set. CMP-DataTable columns: checkbox; Student (CMP-Avatar, name, code, CMP-LPlate, in its `licence` variant for Licence Only; and under them the **group chip** of BR-GRP-17 (D-129), from `group` of the row: CMP-Badge "In group", "Adding", "Link sent", "To add", or "No group" when `group` is null, with the group's name beside it in caption type, and the red CMP-Badge "Wrong group" after it when `wrong_gender`; a row with no group and no gender shows the warning chip "Set gender" instead of "No group"; the chip stays at every width, because it is not a column); WhatsApp (number; a warning icon when `wa_invalid`; a muted-bell icon when `wa_blocked`; each icon carries the words of `07`, section 8 as its `title` and `aria-label`); Class and stage (licence class label, stage CMP-Badge); Progress (CMP-ProgressRing `sm` and "12/25" for a type with classes, "—" for Licence Only); Test date (the driving test date; while a student has a learner's test date and no pass date, a second line "Learner's test 27 Dec" in caption type, D-106); Fee ("₹5,000 of ₹10,000" and the balance in red when above 0); Payment status CMP-Badge; actions "View" and a rupee CMP-IconButton that opens SCR-PAYMENT-FORM for that student. Below 1280 px the table leaves out WhatsApp and Test date, and below 1536 px Progress (`hideBelow` of CMP-DataTable), so that "View" and the rupee button stay in view; the phone card shows them, with "Test {date}" or "No test date", and "Learner's test {date}" while that date is set and no pass date is recorded.
- **Phone layout** Search and the type control (a CMP-Select) stay visible; the other filters move behind a "Filters" button with a count badge, opening a bottom sheet. Each student is a card: name, code, badges (the group chip and the "Wrong group" mark of BR-GRP-17 among them), ring, balance, test date; a checkbox at the left edge; tapping the card opens the profile.
- **Selection bar** Appears when at least one row is ticked, fixed above the bottom edge (above the bottom navigation on phones): "{n} selected", "Set learner's test date", "Mark learner's test passed", "Set test date", "Add to group", "Remind", "Clear". At most 200 can be ticked; a "Select all loaded" box is in the table header.
- **Components** CMP-FilterBar, CMP-SegmentedControl, CMP-Select, CMP-DateField, CMP-DataTable, CMP-Avatar, CMP-LPlate, CMP-Badge, CMP-ProgressRing, CMP-IconButton, CMP-Checkbox, CMP-LoadMore, CMP-Dialog, CMP-ConfirmDialog, CMP-EmptyState, CMP-Skeleton.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Filters, search, sort | — | Change the URL query; the list reloads | EP-STU-01 | List updates | CMP-EmptyState "Could not load students." with "Try again" |
| Load more | CMP-LoadMore | Next page | EP-STU-01 | Rows appended | Toast |
| Set learner's test date | secondary | The dialog of "Set test date", opened for the learner's test (the same dialog with a `kind`, D-106): "Learner's test date" and a "Clear the learner's test date" checkbox; sends `{ student_ids, learners_test_date }` | EP-STU-21 | Toast "Learner's test date set for {updated} students." ("Learner's test date cleared for {updated} students." when cleared), with the skipped line below when any | Toast |
| Mark learner's test passed | secondary | Dialog with "Date passed" (default today); sends `{ student_ids, passed_on }` | EP-STU-07 | Result dialog: "{updated} marked as passed"; a list "Skipped" ("Already marked as passed", "Archived", "Learning only: no licence" for `no_licence`, "No application number" for `no_app_no`, D-105). The pass does not place anyone in a group (D-113) | Field text below |
| Set test date | secondary | Dialog with "Test date" and a "Clear the test date" checkbox; sends `{ student_ids, test_date }` | EP-STU-08 | Toast "Test date set for {updated} students." with the skipped line below when any | `TEST_BEFORE_30_DAYS` → confirm: "For some students the test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?" |
| Add to group | secondary | Dialog: group (CMP-Select of non-archived groups); sends `{ student_ids }` | EP-GRP-05 | Toast "{added} added, {moved} moved. The software brings them into the WhatsApp group." | `GENDER_REQUIRED` → the server's message in the dialog ("Set the gender of Anu, Binu and Cinu before adding them to a group.": up to 5 names, then "and {k} more", `05` section 2), nothing is added, the dialog stays; `GENDER_MISMATCH` → confirm: "Some of these students do not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?" |
| Remind | whatsapp | Dry run with `{ scope: "students", student_ids, dry_run: true }`, then the dry-run dialog of SCR-DUES, then the same call with `dry_run: false` | EP-PAY-08 | Toast "{queued} reminders queued." | Toast |

- **The group at enrolment** (BR-GRP-03, BR-GRP-04, D-113). Nothing about a group is asked when a student is added: the form has no group field and the dialogs that mark a pass have none. The answer of the save names what happened: of `EP-STU-02`, and since D-136 of the approval of a student added by an instructor (`EP-STU-24`); the instructor's own request places no one, so an instructor never reads these sentences. For `placement` the sentence of the step table below is shown after the toast of the save; for `unplaced` the sentence is "{name} is in no group: no batch period covers {enrol_date}. Create one in Groups." (with the link "Groups"), and for `no_gender` "{name}'s gender is not recorded. Set it on the profile first, then choose a group." (D-129: a student with no gender cannot be put in a group, BR-GRP-05) The sentence stands in a warning panel, not a toast, for `limit_reached`, `needs_staff` and an unplaced student, so that it is not read too late. All of these texts come from `group-rules.ts` of `packages/shared`.

**Step labels** (the result of a save and the member list):


| `step` | Label in the result list | Sentence for one student (after the save) |
|---|---|---|
| `adding` | Being added | {name} is being added to {group}. |
| `link_sent` | Link sent | {name} was sent the link of {group}. |
| `waiting_for_group` | Waiting for the group | {group} is not ready yet. {name} is added when it is. |
| `limit_reached` | Daily limit reached | Today's limit for adding on WhatsApp is reached. Office staff will add {name} to {group}. |
| `needs_staff` | Needs adding by staff | The software cannot add {name}. Office staff will add {name} to {group}. |
| `in_group` | In the group | {name} is already in {group}. |

- **Skipped students in the two date dialogs** (BR-STU-20, D-105). A student with no application number is not given a learner's test date or a test date; the others are saved. The skipped text follows the saved text in the same toast message (CMP-Toast takes one message): "{n} skipped", and it names the reason when some were skipped with `no_app_no`: "{n} skipped: {k} with no application number. Add the number with Edit on the student's profile." When the dialog was opened for one student (the profile) and that student is skipped with `no_app_no`, nothing was saved and the toast is an error: "Add the application number first. Use Edit." Clearing a date skips nobody for this reason.
- **States** Loading: skeleton rows. Empty with no filter: CMP-EmptyState "No students yet. Add your first student or import a list." with "Add student" and "Import". Empty with filters: "No students match these filters." with "Clear filters".
- **Validation messages** "Choose the date the students passed (not after today)." · "Choose a test date, or tick Clear the test date." · "Choose a learner's test date, or tick Clear the learner's test date."
- **Motion** M-list-stagger on the first page, M-row-highlight on rows changed by a bulk action, M-sheet for the filter sheet, M-dialog.

### SCR-STUDENT-FORM · dialog on `/b/:slug/students` (`?new=1`, `?edit=<id>`), on the dashboard (`/b/:slug?approve=<waiting id>`, D-136) and from the profile

- **Purpose** Add a student in under a minute, edit one, or approve a student added by an instructor (BR-STU-01 to 09, BR-FEE-18, BR-STU-23).
- **Roles** SA ST.
- **Data** EP-SET-01 (`licence_classes`, `class_defaults`); when editing, EP-STU-03; in the approve mode, the waiting student of EP-STU-23.
- **Desktop layout** CMP-Dialog 820 px wide. Adding opens the form at once, with the type at its top: three radio cards in a row (stacked on phones), always in this order: "Learning + Licence" ({road_classes} road + {ground_classes} ground classes × {hours_per_class} hours, and the licence), "Learning" ({road_classes} road + {ground_classes} ground classes × {hours_per_class} hours) and "Licence Only" (D-147; the ground part is left out when `ground_classes` is 0). "Learning + Licence" is chosen when the form opens (D-090). A type with classes whose fee is 0 for every active class is disabled, with the hint "Set its fee in Settings". Form in two columns: Name\*, WhatsApp number\*, Gender\* (CMP-SegmentedControl Male / Female), Date of birth\* (CMP-DateField; required when a student is added, D-105), Licence class\* (active classes; for a type with classes, the classes whose fee for that type is 0 are left out), Enrolment date\* (default today), the line "Standard fee ₹9,500" (the fee of the class for the type; it is not typed, D-095), Discount (CMP-MoneyField, optional, from 0 up to the standard fee) with a required "Reason for the discount" once it is above 0, the line "Fee to pay ₹9,000", Alternative phone, Licence application number (optional here, with the hint "Needed before the learner's test and the driving test", BR-STU-20), Address (full width), Notes (full width). Then a section "First payment (optional)": Amount, Method (Cash, UPI, Bank, Other), Reference, and the line "Balance after this payment: ₹…". Footer: "Cancel" (ghost), "Save student" (primary).
- **Edit differences** No type cards, no discount fields and no first-payment section: the type is shown as a heading with a "Change type" control that follows BR-STU-09, and the discount is changed from the profile ("Give discount" under "More", SCR-STUDENT-PROFILE). The enrolment date is shown and cannot be changed. "Total fee" is shown as a field: when it differs from the saved value, a required field "Reason for changing the fee" appears (BR-STU-08, for corrections). There is no "Stage" field (D-116): the stage is moved from the Licence card of the profile, and by hand from "More" there. For a student whose stage is Licence issued, "Licence number" (up to 30 characters) and "Licence issued on" are shown, so that they can be added or corrected (D-091). For a type with classes, "Road classes" and "Ground classes" are shown (D-147; the form sends `total_classes` = their sum and `ground_total` = the ground number); changing either reveals a required "Reason for changing the classes". "Date of birth" carries no star here: a student who has none (added before D-105, or imported) is saved without it, and once it is filled it cannot be emptied. The form no longer sends a stage, so it does not meet `APP_NO_REQUIRED` by itself; the text below is the one the profile shows for that code. Footer button: "Save changes". The form has no Instructor field, adding or editing (D-136: no student is given an instructor).
- **Approve mode** (D-136, BR-STU-23). Opened by "Approve" on a student row of "To approve" (SCR-DASH). Title "Approve {name}", and under it the line "Added by {instructor} on {date and time}". It is the add form, filled with the instructor's `form` of the waiting student: the type cards, every field and the Enrolment date may be corrected, and Discount with its reason may be given, with the lines "Standard fee" and "Fee to pay" as when adding. The "First payment" section is replaced: when the instructor took money, a read-only line "{instructor} took ₹2,000 in cash. After you approve, it waits in To approve like any collection."; with none, nothing. Footer: "Reject" (danger-outline; the reject dialog of SCR-DASH), "Cancel" (ghost), "Approve student" (primary). One key for the same body, kept until a definite answer (D-084).
- **Phone layout** Bottom sheet at 92% height, one column, the footer fixed at the bottom of the sheet.
- **Components** CMP-Dialog, CMP-Input, CMP-PhoneField, CMP-SegmentedControl, CMP-Select, CMP-DateField, CMP-MoneyField, CMP-Textarea, CMP-Button, CMP-ConfirmDialog, CMP-LPlate.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Save student | primary | Sends the fields, with `discount_paise` and `discount_reason` when a discount is typed and `initial_payment` when an amount is typed; no fee is sent | EP-STU-02 | Close; toast "Student {code} saved."; a second line from `message`: `queued` "Welcome message queued." · `no_sender` "No WhatsApp number is linked to this branch, so no message was sent." · `off` no line; then, from `placement` or `unplaced`, the group sentence of "The group at enrolment" below (D-113); then open the profile | `DUPLICATE_PHONE` → confirm listing the students in `confirm[].data` ("This number is already used by PLK-00012 Anu (Learning + Licence). Save anyway?"); other texts below |
| Approve student (approve mode) | primary | Sends every field of the form, with `discount_paise` and `discount_reason` when a discount is typed; no fee and no payment are sent | EP-STU-24 | Close; toast "Student {code} saved." with the lines of "Save student" (from `message`, then the group sentence of "The group at enrolment"), and, when `collection` is not null, "₹2,000 from {instructor} now waits in To approve.", all in **one** toast (D-139; an error toast when the group sentence needs office staff, so that it stays); the row leaves "To approve" and the collection appears there | `DUPLICATE_PHONE` → the confirm of "Save student"; `AMOUNT_EXCEEDS_BALANCE` → "The fee after the discount is less than the ₹2,000 {instructor} took. Lower the discount, or reject."; `WRONG_STATUS` → "Someone has already decided this one." and the form closes; other texts below |
| Save changes | primary | Sends only the changed fields, with `fee_change_reason` or `classes_change_reason` when needed | EP-STU-04 | Close; toast "Saved."; when the answer's `group_mismatch` is not null, the dialog "Move {name} to {suggested}?" of SCR-STUDENT-PROFILE (from the list or the profile alike), or, when `suggested` is null, the second line of that row's toast (D-129) | Texts below |

- **States** Loading (edit): field skeletons. If no licence class is active: "Add a licence class in Settings first." with a link to `/b/:slug/settings`.
- **Validation messages**

| Field or code | Text |
|---|---|
| Name | Enter the student's name (2 to 80 characters). |
| WhatsApp number, Alternative phone | Enter a 10-digit mobile number starting with 6, 7, 8 or 9. |
| Gender | Choose Male or Female. |
| Date of birth | Enter the date of birth. |
| Licence class | Choose a licence class. |
| Enrolment date | The enrolment date cannot be after today. / The enrolment date cannot be more than 365 days back. |
| Total fee (edit) | Enter the total fee (0 or more). |
| Discount | Enter a discount from ₹0 up to the standard fee of {standard fee}. |
| First payment amount | Enter an amount from ₹1 up to the fee to pay. |
| Licence number | Use up to 30 characters. |
| Licence issued on | The date cannot be after today or before the enrolment date. |
| First payment method | Choose how it was paid. |
| Reason fields | Give a reason of at least 5 characters. |
| `FEE_BELOW_PAID` | The fee cannot be lower than the amount already paid. Record a refund first. |
| `HAS_CLASSES` | This student has completed classes, so the type cannot be changed to Licence Only. |
| `CLASS_COUNT_OUT_OF_RANGE` | Road and ground classes cannot be lower than the classes of that kind already done, and together not more than 100. |
| `APP_NO_REQUIRED` | Add the licence application number first. It is needed before the learner's test and the driving test. |
| `STUDENT_ARCHIVED` | This student is archived. Restore the student first. |

- **Motion** M-dialog (M-sheet on phones), M-press.

### SCR-BULK-IMPORT · `/b/:slug/students/import`

- **Purpose** Add many students from one file; bring in existing students with opening figures (BR-IMP-01 to 09).
- **Roles** SA ST.
- **Data** EP-SET-01 (to show defaults); EP-WA-12 (time estimate in step 3).
- **Desktop layout** CMP-Stepper with four steps across the top, one CMP-Card below for the current step, "Back" and "Next" at the bottom right.
  1. **File.** CMP-SegmentedControl Learning + Licence / Learning / Licence Only (the type of every row of the file). CMP-Switch "These are existing students (opening figures)", off by default, with the text "Use this when you start using the software. Amounts already paid and classes already done are brought in as opening figures. No WhatsApp message is sent." CMP-Dropzone for one `.csv` or `.xlsx` file, at most 2,000 rows. "Download template" makes a CSV in the browser with the columns of BR-IMP-02 (the opening columns are included when the switch is on).
  2. **Columns.** A table: field (required ones marked \*), a CMP-Select of the file's headers with "Ignore", and the first 3 values of the chosen column. Headers are matched first by the synonym table of BR-IMP-02. "Next" is disabled until Name and WhatsApp are mapped; until then the text "Choose the columns for Name and WhatsApp number." is shown beside it.
  3. **Check.** The rows are sent in calls of up to 200. While checking: CMP-ProgressBar "Checked 400 of 1,250". Then a strip of four counts (Valid, Warnings, Duplicates, Invalid), chips to show one status at a time, and a CMP-DataTable: Row, Name, WhatsApp, Status CMP-Badge, Notes (the `messages`). Below: CMP-Checkbox "Also import duplicates" (off); in normal mode CMP-Checkbox "Send the welcome message to these students" (on) with the line "{n} messages. They will take about {time} and finish around {finishes_at}." from EP-WA-12 called with `count` = n (when `minutes` is −1 the line reads "Sending is paused. Messages will wait."). "Import {n} students" (primary) is disabled when n is 0.
  4. **Import.** An `import_uid` (UUID v4) is made on entering this step. The rows to import (valid and warning, plus duplicate when ticked), in their `normalised` form, go in chunks of 50, one after another. CMP-ProgressBar "Imported 350 of 1,180 (part 7 of 24)". At the end a summary: Imported, Skipped (a table of row and reason, and "Download skipped rows" as CSV), Messages queued; buttons "View students" and "Import another file".
- **Phone layout** The stepper takes its phone form (`07`): one line, "Step 2 of 4 · Columns", over a progress bar. Tables become cards. Everything else is the same.
- **Components** CMP-Stepper, CMP-Card, CMP-SegmentedControl, CMP-Switch, CMP-Dropzone, CMP-Select, CMP-DataTable, CMP-Badge, CMP-Checkbox, CMP-ProgressBar, CMP-Button, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Next (step 2 → 3) | primary | Sends `{ category, opening, rows }` per call of 200 rows | EP-STU-09 | Step 3 fills | A failed call is repeated up to 3 times (after 2, 5, 10 s); then "Checking stopped. Check the internet." with "Continue" |
| Import {n} students | primary | Sends `{ import_uid, file_name, category, opening, send_welcome, include_duplicates, total_rows, rows }` per chunk of 50 | EP-STU-10 | Progress advances; final summary | A failed chunk is repeated up to 3 times (2, 5, 10 s); then "Import paused. Check the internet." with "Resume", which sends the same chunk again (safe by BR-IMP-06) |

- **States** Reading the file: "Reading file…". File problems (texts below) show under the dropzone. Leaving the page during step 4 asks "The import is still running. Leave this page?". After a reload the import is not resumed; running the same file again marks the rows already imported as duplicates.
- **Validation messages**

| Case | Text |
|---|---|
| Wrong type | Choose a .csv or .xlsx file. |
| No data rows | The file has no rows under the heading row. |
| More than 2,000 rows | The file has more than 2,000 rows. Split it into smaller files. |
| Name or WhatsApp not mapped | Choose the columns for Name and WhatsApp number. |
| Row notes | The server's `messages` are shown as they come |

- **Motion** M-list-stagger for the count strip. The progress bars change by `scaleX` (`08`, M-ring-draw); no other animation while importing.

### SCR-STUDENT-PROFILE · `/b/:slug/students/:id?tab=`

- **Purpose** Everything about one student, and every action on them.
- **Roles** SA ST.
- **Data** EP-STU-03 always. Per tab: Payments EP-PAY-01 with `student_id` and `opening=yes`; Classes EP-CLS-01, and EP-SET-01 (`licence_classes`) for the extra class fee; Messages EP-STU-15; History EP-STU-14. Pickers: EP-GRP-01, EP-STF-01.
- **Desktop layout** "Back to students" link. Header CMP-Card: CMP-Avatar 52 px, name, code, CMP-LPlate (its `licence` variant for Licence Only) with the type's name, payment status badge, stage badge (a type with a licence), "Past" badge when `past`, "Archived" badge when archived; under it WhatsApp number (opens `https://wa.me/91…`) and enrolment date (no instructor since D-136). Banners: red when `wa_invalid` ("This number is not on WhatsApp, so messages are not sent. Correct the number."); grey when archived ("Archived on {date}: {reason}"). The header card carries no action buttons (D-116). Under the banners, on every tab, the **student actions** (below). Then CMP-Tabs: Overview, Payments, Classes (types with classes only), Messages, History; the tab is kept in `?tab=`.
  - **Student actions (D-116; the pattern of `07` section 5.7).** Three CMP-Card in a row from 1024 px, one under the other below that, then the button "More".
    - **Classes** (a type with classes; not drawn for Licence Only): "12 of 30", the line "Road 12 of 25 · Ground 0 of 5", "48 h done · 18 classes left"; "+1 road" (primary) and "+1 ground" (secondary, D-147) (both send today and no instructor, D-136, and the Classes tab is where another date, or the instructor who taught, is chosen); "−1" (secondary, 96 px wide, disabled at 0); "Add extra classes" (ghost). When the course is complete, "Add extra classes" is the primary button and the +1 buttons are not drawn.
    - **Payment**: "Balance ₹2,500", or "Fully paid" when the balance is 0; "Take payment" (primary); "Send reminder" (whatsapp, sm; only while the balance is above 0).
    - **Licence** (a type with a licence; not drawn for Learning): the licence step bar (CMP-Stepper `status`, five steps, `07` section 5.4) and the next-step button or buttons of `nextLicenceSteps(student, 'staff')` (`04` section 1). After a scheduled test: "Test passed" (primary) and "Test failed" (secondary). When the step is blocked for want of the application number (BR-STU-20): no step button, the line "Needs the application number." and the button "Add application number" (secondary), which opens SCR-STUDENT-FORM. After Licence issued: the bar full and the line "Licence issued on {date}."
    - **More** (secondary; a menu, a bottom sheet on phones), in this order: "Edit details" · "Give discount" (BR-FEE-18) · "Refund" · "Change a test date" (two items for a type with a licence: "Learner's test date", only while no pass date is recorded, and "Driving test date"; they open the dialogs of SCR-STUDENTS) · "Go back one step" (a type with a licence; hidden at Enrolled) · "Change step by hand" (a type with a licence) · "Do not message", or "Allow WhatsApp messages" when the student is marked Do not message · "Archive", or "Restore" for an archived student · "Delete student" (D-120; the last item, in `dangerText`; offered for an active, an archived and a past student).
  - **Overview.** Left: details list (every field of `Student`, "—" when empty, except `instructor`, which only SCR-PAST-STUDENTS shows, D-136). Right, cards in this order: Fee (when a discount was given, the lines "Standard fee ₹9,500" and "Discount ₹500 · {reason}"; then fee to pay, paid, balance, status; no buttons: the actions are in the Payment card and under More, D-116); Classes (a type with classes: CMP-ProgressRing `md`, hours done and left, status label, "Open classes"); Licence progress (a type with a licence: "Learner's test on {date}" (when that date is set, D-106), "Learner's test passed on {date}", "Test date {date} ({n} days left)", "Licence {licence_no} · issued {date}" when the stage is Licence issued, with "—" for a missing number; the step bar and the step buttons are in the Licence card above, and there is no "Change stage" select, D-116); Group (D-129, BR-GRP-17: the group's name as a link, with the chip "In group", "Adding", "Link sent" or "To add" from `group.state`, and, when `group.wrong_gender`, the red mark "Wrong group" with the line "{name} is {a boy|a girl} and this is a {Boys|Girls} group."; "Add to group" (secondary) moves the student to another group. With no group the card reads the chip "No group" and "Add to group"; when the student has no gender it reads the chip "Set gender" and the line "Set the gender first (Edit details).", and "Add to group" is disabled); Road Safety Class (the text of BR-SAF-08).
  - **Payments.** A line "Total ₹… · Paid ₹… · Balance ₹…"; no buttons here ("Take payment" is in the Payment card and "Refund" under More, D-116). CMP-DataTable: Receipt no., Date, Type (Payment, Refund, with "Opening" badge when `opening`), Amount, Method, Reference, Recorded by (a fee taken by an instructor reads "Collected by {name}"; for cash, a CMP-Badge "With instructor" until it is handed in, then "Handed in {date}"; D-073), Status; a cancelled row shows its amount struck through, and the reason; actions "Receipt" and "Cancel".
  - **Classes.** CMP-ProgressRing 160 px with the count and, under it, "Road {n} of {n} · Ground {n} of {n}" (D-147), "−1" (secondary, lg), "+1 road" (primary, lg) and "+1 ground" (secondary, lg), a CMP-DateField "Class date" (from the enrolment date to today) and a CMP-Select "Instructor" (who taught; empty by default, D-136). Secondary buttons "Add extra classes" (D-073), "Correction" and "Change classes" (D-147). Below, CMP-Timeline of `ClassEntry` rows as in the SCR-MY-STUDENTS drawer.
  - **Messages.** "Resend welcome" (secondary). CMP-DataTable: When, Type, Status badge (with attempts and the last error on hover, and the "Sends at" line of SCR-WA-LOG, D-137), Text (first 60 characters; opens the whole text in CMP-WaPreview), actions by status as in SCR-WA-LOG.
  - **History.** CMP-Timeline of `AuditEntry`: summary, who, when; a row opens to show the changed fields.
- **Phone layout** The header stacks. The three cards stack under it in the order Classes, Payment, Licence, each with its main button full width and 48 px tall; "More" is full width under them and opens a bottom sheet. Tabs scroll sideways inside their own bar. Each tab's two columns become one. Tables become cards.
- **Components** CMP-Card, CMP-Avatar, CMP-LPlate, CMP-Badge, CMP-Tabs, CMP-ProgressRing, CMP-Stepper, CMP-Select, CMP-DataTable, CMP-Timeline, CMP-WaPreview, CMP-Dialog, CMP-ConfirmDialog, CMP-Button, CMP-Toast (with "Undo"), CMP-DateField, CMP-MoneyField, CMP-Textarea, CMP-Input (the code typed to confirm a delete, D-120), CMP-LoadMore; the "More" menu is the shadcn `dropdown-menu`.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Take payment (Payment card) | primary | Opens SCR-PAYMENT-FORM for this student | EP-PAY-02 | See SCR-PAYMENT-FORM | — |
| Refund (More) → Save refund | primary | Dialog: "Paid so far ₹…. After the refund ₹…."; Amount, Method, Reason, Reference, Date (default today); sends them | EP-PAY-03 | Toast "Refund {receipt_no} saved." plus the message line of SCR-PAYMENT-FORM | `REFUND_EXCEEDS_PAID` text below |
| Cancel (payment row) | danger-outline | The cancel dialog of SCR-PAYMENTS | EP-PAY-05 | As SCR-PAYMENTS | As SCR-PAYMENTS |
| Send reminder (Payment card) | whatsapp, sm | Queues one balance reminder | EP-PAY-07 | Result texts of SCR-DUES | Toast |
| Edit details (More) | — | Opens SCR-STUDENT-FORM | EP-STU-04 | — | — |
| Next step (Licence card) | primary ("Test failed": secondary) | The button or buttons of `nextLicenceSteps(student, 'staff')` (`04` section 1, D-116). "Learner's test applied" opens the learner's test date dialog of SCR-STUDENTS; "Learner's test passed" the "Date passed" dialog (default today); "Set driving test date" and "Set new test date" the test date dialog; "Licence issued" a dialog with "Licence number" (optional, up to 30 characters) and "Licence issued on" (default today), which sends `{ stage, licence_no, licence_issued_on }` (D-091). The main button of each of these dialogs is "Save step". "Test passed" and "Test failed" ask nothing and send `{ stage }` on the click | EP-STU-21 · EP-STU-07 · EP-STU-08 · EP-STU-04 | Toast "{button label} saved for {name}." ("Learner's test passed saved for Rahul.") with the button "Undo", for 10 s; with Licence issued the toast adds "{name} is now under Past students." The bar, the stage badge and the step button move on | `TEST_BEFORE_30_DAYS` → the confirm of "Change a test date" below; `APP_NO_REQUIRED`, or the student skipped with `no_app_no` → toast with the text of SCR-STUDENT-FORM, and the card shows its blocked state; any other error → toast, and nothing changes on the screen |
| Undo (on the toast) | — | Puts the student back as they were before the step: the earlier stage, and the date the step set cleared. It sends the calls of `04` section 1, item 4 | EP-STU-21 · EP-STU-04 · EP-STU-08 | Toast "Undone." | The error is shown as a toast and the student is read again, so the screen shows what is really saved; the screen never says "Undone." for a call that failed |
| Go back one step (More) | — | CMP-ConfirmDialog "Move {name} back to {earlier stage label}?" with "Go back" and "Move back"; then the same calls as Undo, at any later time. Hidden at Enrolled | EP-STU-21 · EP-STU-04 · EP-STU-08 | Toast "Undone." | Toast |
| Change step by hand (More) → Save step | primary | Dialog "Change step by hand": "Step" (CMP-Select of the seven stages, names of `STAGE_LABELS`), with the rules the "Change stage" select had before D-116. Choosing "Learner's passed" for a student with no pass date shows "Date passed" and sends EP-STU-07 instead. Choosing "Licence issued" shows "Licence number" and "Licence issued on" and sends `{ stage, licence_no, licence_issued_on }`. Any other choice sends `{ stage }` | EP-STU-04 · EP-STU-07 | Toast "Stage changed to {label}."; with Licence issued also "{name} is now under Past students." | The dialog stays open; `APP_NO_REQUIRED` → the text of SCR-STUDENT-FORM inside the dialog |
| Add application number (Licence card, when blocked) | secondary | Opens SCR-STUDENT-FORM (the same as "Edit details") | EP-STU-04 | After the save the step button appears | — |
| Give discount (More) → Save discount | primary | Dialog "Discount for {name}" (D-095): the lines "Fee before discount ₹9,500" (the fee to pay plus the present discount) and "Paid ₹3,000"; Discount (CMP-MoneyField; 0 removes it); Reason\* once it is above 0; the line "Fee to pay ₹9,000". One key for the same body (D-084). Sends `{ discount_paise, reason }` | EP-STU-17 | Toast "Discount saved. Fee to pay ₹9,000." or "Discount removed." | `FEE_BELOW_PAID` → the text of SCR-STUDENT-FORM, under the field; texts below |
| Change a test date (More) → Learner's test date | — | The dialog of SCR-STUDENTS ("Learner's test date" and "Clear the learner's test date"); sends `{ student_ids: [id], learners_test_date }`. Offered while no pass date is recorded | EP-STU-21 | Toast "Learner's test date saved." or "Learner's test date cleared."; the stage badge reads Learner's applied, or Enrolled again (BR-STU-21) | The one-student text of "Skipped students" on SCR-STUDENTS |
| Change a test date (More) → Driving test date | — | The dialog of SCR-STUDENTS (test date and "Clear the test date"); sends `{ student_ids: [id], test_date }` | EP-STU-08 | Toast "Test date saved." | `TEST_BEFORE_30_DAYS` → confirm "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?"; the one-student text of "Skipped students" on SCR-STUDENTS |
| Do not message / Allow WhatsApp messages (More) | menu item | Sends `{ wa_blocked }`: true from "Do not message", false from "Allow WhatsApp messages" | EP-STU-04 | Toast "No WhatsApp messages will be sent to this student." or "Messages are on again." | Toast; the item keeps its text |
| Archive (More) | danger-outline | Dialog "Archived students get no messages and cannot take payments or classes." with Reason | EP-STU-05 | Toast "Archived." | Text below |
| Restore (More) | — | Restores | EP-STU-06 | Toast "Restored." | Toast |
| Delete student (More) → Delete student | menu item in `dangerText`; the dialog's button `danger-outline` | CMP-Dialog `sm` (D-120, BR-STU-22). Title "Delete {name}?". Text "This deletes {name} ({code}) for good: {paid} paid, {done} classes, messages and group place. It cannot be undone, and totals and reports for past months will change." (`{paid}` is `money.paid_paise` as money, "₹2,500"; `{done}` is `classes.completed_classes`, and one class reads "1 class"; "{done} classes," is left out for a Licence Only student; the text comes from `studentDeleteText` of `packages/shared`, the same on Android). Reason\* (CMP-Textarea, 5 to 200 characters). "Type {code} to confirm"\* (CMP-Input, no autocomplete, no spell check). Buttons "Go back" (`secondary`) and "Delete student", which stays disabled until `canConfirmStudentDelete(student.code, typed, reason)` of `packages/shared` is true, and while offline. The dialog opens empty every time. Sends `{ reason, code }`, both trimmed; no idempotency key | EP-STU-22 | Toast "Deleted {name}."; the page is replaced (D-114) by `/b/:slug/past-students` when the student was a past student, else by `/b/:slug/students`, so Back does not return to the deleted profile | `VALIDATION` on `code` → "The code does not match." under the second field; `CASH_NOT_HANDED_OVER` and `COLLECTION_PENDING` (D-133) → their message inside the dialog, above the buttons (section 2.3); `NOT_FOUND` (someone else deleted the student) → the toast of section 2.3 and the list; any other error → the usual handler. The dialog stays open |
| Add to group | secondary | Group picker; sends `{ student_ids: [id] }` to the chosen group | EP-GRP-05 | Toast "Added to {group}. The software adds them on WhatsApp, or sends the link." | `GENDER_MISMATCH` → confirm "{name} does not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?"; `GENDER_REQUIRED` → toast with the server's message |
| Move to {group}? (after Edit details → Save changes, when the gender changed) | primary (the dialog's button) | CMP-ConfirmDialog opened by the save when `group_mismatch` is not null and `group_mismatch.suggested` is not null: title "Move {name} to {suggested}?", text "{name} is in {current}, which is a group for the other gender. {suggested} is the group of the new gender that covers {enrol_date}.", buttons "Not now" (secondary) and "Move to {suggested}". "Move" sends `{ student_ids: [id] }` to `group_mismatch.suggested.id` | EP-GRP-05 | Toast "Moved to {suggested}. The software adds them on WhatsApp, or sends the link." The mark "Wrong group" is gone | "Not now" closes it and changes nothing; the chip keeps "Wrong group". When `suggested` is null no dialog opens: the toast of the save reads "Saved. {name} stays in {current}: no group of the new gender covers {enrol_date}." and the mark stays. Any error → toast |
| +1 road, +1 ground | primary, lg (ground: secondary) | Sends `{ action: "complete", class_type, class_date }`, with `instructor_staff_id` only when an instructor is chosen | EP-CLS-02 | As SCR-MY-STUDENTS | As SCR-MY-STUDENTS |
| −1 | secondary, lg | Road / Ground and a reason; sends `{ action: "reduce", class_type, note }` | EP-CLS-02 | As SCR-MY-STUDENTS | As SCR-MY-STUDENTS |
| Correction → Save | primary | Dialog: Road / Ground (D-147), "Change by" (a whole number, negative to lower) and Reason; shows "Now {n}, after {m}" for that kind; sends `{ action: "correct", class_type, delta, note }` | EP-CLS-02 | Toast "Road classes corrected to {m} of {total}." (or "Ground classes …") | Text below |
| Change classes → Save | primary | Dialog (D-147): "Road classes", "Ground classes" and Reason; sends `{ total_classes: road + ground, ground_total: ground, classes_change_reason }` | EP-STU-04 | Toast "Classes are now {road} road and {ground} ground." | Text below |
| Add extra classes → Add classes | primary | Dialog (D-073): Road / Ground (D-147); Number of classes (1 to 20, default 1); Fee per class (CMP-MoneyField, starts at the licence class's extra class fee and may be changed for this student); the line "Adds ₹1,000 to the fee. New total {n} classes. New balance ₹…". One key for the same count and fee, kept until a definite answer, also across closing and reopening the dialog (D-084). Sends `{ count, class_type, fee_per_class_paise }` | EP-CLS-03 | Toast "{count} extra classes added. The fee is now ₹…." (the figure is `total_fee_paise` of the answer, staff and Super Admin only; D-087) plus the message line of SCR-PAYMENT-FORM | Texts below |
| Add retest fee (Licence card while the stage is "Test failed", beside "Set new test date"; More) → Add fee | secondary on the card, reading "Add retest fee ₹700" when the class has a price; menu item | Dialog "Retest fee for {name}" (D-150, BR-FEE-20): "Amount" (CMP-MoneyField, starts at the licence class's retest fee; empty when it is 0, with the help "Set the price for {class} in Settings to fill this in."), the line "Fee to pay ₹12,500 → ₹13,200"; buttons "Add fee" and "Cancel". Sends `{ total_fee_paise: fee + amount, fee_change_reason: "Retest fee" }`. Offered for a type with a licence | EP-STU-04 | Toast "Retest fee of ₹700 added. Fee to pay ₹13,200." | Empty or 0: "Enter the fee." under the field; other errors: section 2 |
| Add reissue fee (Licence card, under the line "Learner's licence expired on {date}." of BR-STU-24; More) → Add fee | as Add retest fee | Dialog "Learner's reissue fee for {name}" (D-150), as "Add retest fee" with the class's reissue fee and the reason "Learner's reissue fee" | EP-STU-04 | Toast "Reissue fee of ₹600 added. Fee to pay ₹13,100." | As Add retest fee |
| Resend welcome | secondary | Sends `{ kind: "welcome", student_ids: [id], dry_run: false }` | EP-WA-11 | Toast "Welcome message queued." or, when the student is in `skipped`, the reason text of SCR-DUES | Toast |
| Message row: Retry, Cancel, Mark as sent | sm | As SCR-WA-LOG | EP-WA-07, EP-WA-08, EP-WA-09 | As SCR-WA-LOG | As SCR-WA-LOG |

- **States** Loading: header and tab skeletons. Unknown ID: SCR-NOT-FOUND. Per-tab empty texts: Payments "No payments yet."; Classes "No classes marked yet. Press +1 road or +1 ground after the first class." (D-147); Messages "No messages for this student."; History "Nothing recorded yet." An archived student shows every action except "Restore", "Refund", "Receipt" and "Delete student" (D-120) as disabled.
- **Validation messages**

| Field or code | Text |
|---|---|
| Reason (any dialog) | Give a reason of at least 5 characters. |
| Refund amount | Enter an amount from ₹1 up to the amount paid. |
| Discount | Enter a discount from ₹0 up to {fee before discount}. |
| Licence number | Use up to 30 characters. |
| Licence issued on | The date cannot be after today or before the enrolment date. |
| `REFUND_EXCEEDS_PAID` | The refund is more than the amount paid. |
| Change by | Enter a whole number other than 0. |
| `CLASS_COUNT_OUT_OF_RANGE` | The count of each kind must stay between 0 and its total (road or ground). |
| New total | Enter a number from the classes already completed up to 100. |
| Number of classes (extra classes) | Enter a number from 1 to 20. |
| Fee per class | Enter 0 or more. |
| `CLASS_COUNT_OUT_OF_RANGE` (extra classes) | The total cannot go above 100 classes. |
| Date passed | Choose a date from the enrolment date to today. |
| Test date | The test date cannot be before the enrolment date. |
| Learner's test date | The learner's test date cannot be before the enrolment date. |
| `VALIDATION` on `code` (Delete student) | The code does not match. |
| `CASH_NOT_HANDED_OVER` (Delete student) | An instructor still holds cash from this student. Record the hand-over first. |
| `COLLECTION_PENDING` (Delete student) | A collection for this student is waiting for approval. Approve or reject it first. |

- **Motion** M-tab-underline, M-ring-draw when the Overview or Classes tab opens, M-class-tick, M-course-complete, M-payment-saved (through SCR-PAYMENT-FORM), M-row-highlight on a new row, M-dialog.

### SCR-PAST-STUDENTS · `/b/:slug/past-students`

- **Purpose** Find a student whose work is finished, years later, by licence number, joining date, instructor and other filters, and open the whole record (BR-STU-15, BR-STU-16, D-091).
- **Roles** SA ST. An instructor never sees this screen or a past student.
- **Data** EP-STU-16 for the folders; EP-STU-01 with `past=yes` and the filters in the URL; EP-SET-01 (`licence_classes`) and EP-STF-01 for the filter choices.
- **Desktop layout** Header: "Past students", the number found and, on the right, "Download Excel" (secondary; shown while the list has rows; D-126). A row of folder cards (CMP-Card, selectable): "All ({total})", one for each instructor ("Arun · 14") and "No instructor ({n})", from `items`; the chosen one is written to `?instructor=` (`all`, `none` or the staff ID). A student's folder is the instructor recorded on the student; since D-136 only a bulk import records one, so a student added from then on is under "No instructor" (BR-STU-16). CMP-FilterBar: search (`q`, placeholder "Name, phone, code or licence number"); Type (All, Learning + Licence, Learning, Licence Only → `category`); Licence class; Gender (All, Boys, Girls → `gender`); "Joined from" and "to" (`enrol_from`, `enrol_to`); "Licence issued from" and "to" (`licence_from`, `licence_to`); "Clear filters". CMP-DataTable: Student (CMP-Avatar, name, code, CMP-LPlate or its `licence` variant); Licence number (or "—"); Licence issued (date or "—"); Joined (`enrol_date`); Type and licence class; Instructor (name or "—"); Balance (red when above 0); action "View". Sorted by `licence_issued_on` newest first, then by name. The search field is 400 px wide, so that its placeholder can be read. Below 1280 px the table leaves out Joined, Type and class, and Instructor.
- **Phone layout** The folders scroll sideways in their own bar. Search stays visible, the other filters move behind a "Filters" button with a count badge (as SCR-STUDENTS). Each student is a card: name, code, licence number, licence date, joined, instructor, balance; tapping opens the profile. Each value has its word in front: "Issued 05 Oct 2026", "Joined 20 Jul 2026", "Instructor Arun" (or "Instructor none"); the type is the badge.
- **Components** CMP-Card, CMP-FilterBar, CMP-Select, CMP-DateField, CMP-DataTable, CMP-Avatar, CMP-LPlate, CMP-Badge, CMP-LoadMore, CMP-EmptyState, CMP-Skeleton.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Folder card | — | Sets `?instructor=` and reloads the list | EP-STU-01 | List updates | "Could not load students." with "Try again" |
| Filters, search | — | Change the URL query; the list reloads | EP-STU-01 | List updates | As above |
| Load more | CMP-LoadMore | Next page | EP-STU-01 | Rows appended | Toast |
| Download Excel | secondary | Asks EP-STU-01 for every student the folder, search and filters match (`past=yes`, pages of 200 until `next_cursor` is empty), not only the rows loaded so far, and saves `{slug}-past-students-{today}.xlsx`. Row 1 is "Pulikkal Motor Driving School — {branch} — Past students — As on {date}" ("Past students (filtered)" when a folder, search or filter is on), row 2 the labels, then one row for each student in the order of the list. Columns: Code, Student, WhatsApp, Type, Licence class (its label), Licence number, Licence issued (`date`), Joined (`date`), Instructor, Fee, Paid, Balance (`money`). No total row. Made in the browser with the Excel writer of D-111; nothing is made on the server | EP-STU-01 | Toast "File saved." | Toast "Could not make the file." |
| View | ghost | Opens SCR-STUDENT-PROFILE | — | — | — |

- **States** Loading: skeleton rows and folder cards. Empty with no filter: CMP-EmptyState "No past students yet. A student appears here when the licence is issued, or when a Learning student finishes all classes." Empty with filters: "No past student matches these filters." with "Clear filters".
- **Validation messages** "The end date must be on or after the start date." (each pair of dates).
- **Motion** M-list-stagger.

### SCR-PAYMENTS · `/b/:slug/payments`

- **Purpose** Every payment and refund, with totals, receipts and cancelling (BR-FEE-02 to 09), the collections that instructors have sent for approval (BR-FEE-19, D-133), and the cash instructors still hold from before D-133 (BR-FEE-17).
- **Roles** SA ST.
- **Data** EP-PAY-01 with the filters in the URL (default `from` and `to` = this month). Collections waiting: EP-PAY-13 (`status` = `pending`). Cash with instructors: EP-PAY-10. Instructors for the filter: EP-STF-01 with `instructors=1`.
- **Desktop layout** Header: "Payments", "Record payment" (primary). Under it, only while EP-PAY-13 has items, a CMP-Card "To approve" (D-133, first, with a red count badge): one row for each waiting request, oldest first, with the student's name and code (link to the profile), "Collected by {instructor}", the amount, the method with its reference, "Requested {date and time}", the student's balance now, and two buttons "Approve" (primary) and "Reject" (danger-outline). Then, only while EP-PAY-10 has items, a CMP-Card "Cash with instructors" (D-073; only cash collected before D-133): one row per instructor with the name, the amount, "{n} receipts" and "Mark received" (secondary). A strip of four figures from `totals`: Received, Refunded, Cancelled, Number of entries. CMP-FilterBar: search (`q`), from and to, Method (`method`), Type (Payment, Refund → `kind`), Cancelled (Show all, Only cancelled, Hide cancelled → `voided` = `all`, `yes`, `no`), Collected by (Anyone, or an instructor → `collected_by_staff_id`), CMP-Checkbox "Include opening figures" (`opening=yes`). CMP-DataTable: Receipt no.; Date; Student (name and code, link to the profile); Type badge; Amount (a refund shows a minus sign); Method and reference; Recorded by and time (a fee taken by an instructor reads "Collected by {name}"; for cash, a CMP-Badge "With instructor" until it is handed in, then "Handed in {date}"); Status ("Cancelled" badge with the reason; the amount struck through and the row's other text muted); actions "Receipt" (to `/b/:slug/payments/<id>/receipt`) and "Cancel".
- **Phone layout** The "To approve" rows are cards, the amount large, "Approve" and "Reject" full width side by side. The cash card's rows stack, each with "Mark received" full width. The figures in a 2 × 2 grid. Filters behind "Filters" except the search. Each payment is a card: amount large, student, receipt no., date, method, status; "Receipt" and "Cancel" at the bottom.
- **Components** CMP-Card, CMP-FilterBar, CMP-DataTable, CMP-Badge, CMP-DateField, CMP-Select, CMP-Checkbox, CMP-Dialog, CMP-Textarea, CMP-Button, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Filters | — | Reload the list and totals | EP-PAY-01 | List updates | "Could not load payments." with "Try again" |
| Record payment | primary | Opens SCR-PAYMENT-FORM with no student chosen | EP-PAY-02 | — | — |
| Approve | primary | CMP-ConfirmDialog "Approve ₹2,000 from Rahul? The money will count, a receipt will be made and the student will be told on WhatsApp. {For cash: The cash is recorded as received from Arun.}" with "Cancel" and "Approve". One key for the request, kept until a definite answer (D-084). Sends no body | EP-PAY-14 | Toast by `message` as in Cancel payment below, starting "Approved. Receipt {receipt_no}." (`queued` "The student has been told." · `off`, `no_sender`, `blocked`, `invalid_number` "No WhatsApp message was sent."); the row leaves the card; for cash the toast adds "Cash recorded as received from {name}." | `AMOUNT_EXCEEDS_BALANCE` → "Rahul's balance is now ₹500, less than this request. Reject it, or ask {instructor} to send a smaller amount." · `WRONG_STATUS` → "Someone has already decided this one." and the list is fetched again · `STUDENT_ARCHIVED` → "Rahul is archived. Restore the student first, or reject this request." |
| Reject → Reject collection | danger-outline | Dialog "Reject ₹2,000 from Rahul?" with Reason\* (CMP-Textarea, 5 to 200 characters) and the line "Nothing is recorded and the student is not told. {instructor} will be told it was rejected."; button "Reject". Sends `{ reason }` | EP-PAY-15 | Toast "Rejected."; the row leaves the card | `WRONG_STATUS` as above |
| Mark received → Save | primary | Dialog "Cash from {name}" (D-073): the receipts still with them, each with a CMP-Checkbox (all ticked): receipt no., student, date, amount; Received on (CMP-DateField, default today, not after today); Note (optional); the line "Total ₹…"; button "Mark ₹… received". One key for the same receipts, date and note, kept until a definite answer, also across closing and reopening the dialog (D-084). Sends `{ instructor_staff_id, payment_ids, received_on, note }` | EP-PAY-11 | Toast "₹3,000 from Arun marked received."; the card updates; the rows show "Handed in {date}" | `WRONG_STATUS` → "Some of these receipts were already handed in or cancelled. The list has been refreshed." and the list is fetched again |
| Cancel → Cancel payment | danger-outline | Dialog "Cancel receipt {receipt_no} ({amount})? The student will be told on WhatsApp." with Reason; sends `{ reason }` | EP-PAY-05 | Toast by `message`: `queued` "Cancelled. The student has been told." · `original_cancelled` "Cancelled. Its message had not gone out yet, so nothing was sent." · `none` "Cancelled." · `off`, `no_sender`, `blocked`, `invalid_number` "Cancelled. No WhatsApp message was sent." | Texts below |

- **States** Loading: skeleton rows. Empty: "No payments in this period." with "Record payment". With filters: "No payments match these filters." with "Clear filters".
- **Validation messages**

| Field or code | Text |
|---|---|
| Reason | Give a reason of at least 5 characters. |
| Receipts (Mark received) | Tick at least one receipt. |
| Reason (Reject) | Give a reason of at least 5 characters. |
| Received on | The date cannot be after today. |
| `ALREADY_VOIDED` | This entry is already cancelled. |
| `VOID_WOULD_GO_NEGATIVE` | This payment cannot be cancelled because a refund was made after it. Cancel the refund first. |
| `VOID_WOULD_EXCEED_FEE` | This refund cannot be cancelled because the amount paid would become more than the fee. |

- **Motion** M-list-stagger on the first page, M-row-highlight on the changed row, M-dialog.

### SCR-PAYMENT-FORM · dialog (`?pay=1`, `?pay=<student id>`) from Payments, Students, Dues, the profile and the dashboard

- **Purpose** Record one payment and show its receipt (BR-FEE-02 to 05).
- **Roles** SA ST.
- **Data** Student picker: EP-DASH-04. The chosen student's money: EP-STU-03. The UPI QR: EP-SET-01 (`payment_qr`) and EP-SET-03.
- **Desktop layout** CMP-Dialog 640 px. Student\* (a search box that lists code, name and balance; fixed when opened for one student). A box with Total fee, Paid and Balance. Amount\* with two chips, "Full balance" and "Half of balance". Method\* (CMP-SegmentedControl Cash / UPI / Bank / Other; starts on the value in `pm.lastMethod`, else Cash). With UPI chosen and a QR set (BR-FEE-16, D-073): the QR picture, 220 px wide, captioned "Scan to pay"; nothing when none is set. Reference ("UPI reference or cheque number"). Date\* (default today; not after today; not before the enrolment date). Note (required when the date is more than 3 days back). The line "Balance after this payment: ₹…". Footer: "Cancel" (ghost), "Save payment" (primary).
- **After saving** The dialog content is replaced by the saved view: receipt no., amount, Paid and Balance at their new values, the fee CMP-ProgressBar, the message line, and the buttons "Print receipt" (opens SCR-RECEIPT in a new tab), "Record another" and "Done".
- **Phone layout** Bottom sheet; Amount uses the numeric keyboard; the footer is fixed.
- **Components** CMP-Dialog, CMP-Select (`search` variant, the student picker), CMP-MoneyField, CMP-SegmentedControl, CMP-Input, CMP-DateField, CMP-Textarea, CMP-ProgressBar, CMP-Button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Student search | — | Finds students | EP-DASH-04 | Choices | "No student found." |
| Choosing a student | — | Loads the totals | EP-STU-03 | Box fills | Toast |
| Save payment | primary | Sends `{ amount_paise, method, reference, note, paid_on }` | EP-PAY-02 | Saved view; `pm.lastMethod` updated; message line: `queued` "The student will get a WhatsApp message." · `off` "Payment messages are switched off." · `no_sender` "No WhatsApp number is linked to this branch." · `blocked` "This student is marked Do not message." · `invalid_number` "This student's number is not on WhatsApp." | Texts below |

- **States** A student with balance 0: the form is disabled with "This student has no balance to pay." An archived student: "This student is archived. Restore the student first."
- **Amount check** An amount above the balance is refused before saving with the message "The amount is more than the balance of {balance}. Enter {balance} or less.", as on Android (`10` MOB-PAYMENT-FORM); the server still answers `AMOUNT_EXCEEDS_BALANCE` (D-083).
- **Validation messages**

| Field or code | Text |
|---|---|
| Student | Choose a student. |
| Amount | Enter an amount of ₹1 or more. |
| `AMOUNT_EXCEEDS_BALANCE` | The amount is more than the balance of {balance}. Enter {balance} or less. |
| Method | Choose how it was paid. |
| Date | The date cannot be after today. / The date cannot be before the enrolment date. |
| `BACKDATE_NOTE_REQUIRED` | Add a note explaining why the date is more than 3 days back. |
| `STUDENT_ARCHIVED` | This student is archived. Restore the student first. |

- **Motion** M-dialog (M-sheet on phones), M-press, M-payment-saved when the saved view appears.

### SCR-RECEIPT · `/b/:slug/payments/:id/receipt`

- **Purpose** A printable receipt for one payment or refund, which can also be downloaded as a PDF and shared (D-125).
- **Roles** SA ST.
- **Data** EP-PAY-04.
- **Desktop layout** A toolbar (Back, "Download PDF", "Share", "Print") above an A5 sheet (148 × 210 mm) centred on a grey background. The sheet: logo 56 px, branch name, address, phone; CMP-LaneDivider; the title "RECEIPT" or "REFUND RECEIPT"; receipt no. and date; student name, code, category and licence class; one line with the description ("Fee payment" or "Refund"), method with reference, and amount; then Total fee, Paid to date, Balance; "Received by {created_by_name}"; the footer "This is a computer-generated receipt." A cancelled entry carries the word CANCELLED diagonally across the sheet in red at 20% opacity and the line "Cancelled on {date} by {name}: {reason}". `{date}` is the IST date of `voided_at`, not its UTC date: a cancellation at 01:00 IST shows that day, not the day before. The same rule holds in the PDF.
- **Phone layout** The sheet is scaled to the screen width. The toolbar buttons are CMP-IconButton, at least 44 px (`dark` for Print, `ghost` for the others).
- **Print** `print.css`: `@page { size: A5; margin: 10mm }`; the shell, the toolbar and the grey background are hidden; colours print as shown.
- **PDF** (D-125) Made in the browser, never on the server (D-039). The sheet is drawn on a canvas at 300 dpi (1748 × 2480 px) and written into a one-page A5 portrait PDF as a JPEG picture by `features/payments/receipt-pdf.ts`; no library is added. The page has the content of the printed sheet, a cancelled receipt included (the red CANCELLED word and the "Cancelled on …" box). Any script renders, a Malayalam name and the ₹ sign included. The text is part of the picture, so it cannot be selected. A long note is cut after 4 lines and a long cancel reason after 3 lines, each ending in "…", so the sheet always stays on one page. The logo and the fonts are given up to 6 seconds; after that the sheet is drawn without the logo or with the system font rather than waiting for ever. The last PDF made is kept for the next tap on Share (the same receipt, not cancelled in between), because some browsers allow "Share" only straight after a tap. The file name is `Receipt-{receipt_no}.pdf`, keeping only `A-Za-z0-9._-`; any other character becomes `-` (example `Receipt-PLK-R-000123.pdf`). **The same PDF goes with WhatsApp (D-138).** Right after a save that made a payment and whose message can go (`message` is not `no_sender`, `blocked` or `invalid_number`): "Save payment" of SCR-RECORD-PAYMENT (`EP-PAY-02`), "Approve" in the "To approve" card of SCR-PAYMENTS and SCR-DASH (`EP-PAY-14`) and "Add student" with a first payment on SCR-STUDENT-FORM (`EP-STU-02`), the screen reads `EP-PAY-04`, makes this PDF and uploads it with `EP-PAY-16`, in the background: no spinner, no toast, and a failure is not shown (the server then attaches its own English PDF, `05` EP-GW-05). The dialog closes or shows its saved view at once, as before.
- **Components** CMP-Button, CMP-IconButton, CMP-LaneDivider, CMP-Skeleton.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Page load | — | Reads the receipt | EP-PAY-04 | Sheet shown | SCR-NOT-FOUND for an unknown ID |
| Download PDF | secondary | Makes `Receipt-{receipt_no}.pdf` (see **PDF**) and saves it with a normal download. In the Windows `.exe` it lands in the Downloads folder (`11` section 7) | — | The file is saved; toast "Saved {file name}." | Toast "Could not make the PDF. Try again." |
| Share | secondary | Where the browser can share files (`navigator.canShare({ files })`, for example Android Chrome): makes the same PDF and calls `navigator.share` with the file, the title "Receipt {receipt_no}" and the text "Receipt {receipt_no} · {amount} received on {DD-MM-YYYY} · Balance {balance} · {branch name}". Where it cannot (the Windows `.exe`, Firefox, older browsers): `navigator.share` with the text only; where that does not exist, opens `https://wa.me/91{whatsapp}?text=…` with the same text | — | The share sheet. If the person closes it, no message is shown | Toast "Could not make the PDF. Try again." when the PDF fails; toast "Could not share the receipt. Try again." for any other error |
| Print | primary | `window.print()` | — | The browser's print dialog (which can save as PDF) | — |

- **States** Loading: a sheet-shaped skeleton. While a PDF is being made, the button that was pressed (Download PDF, or Share when it shares the file) is disabled and shows a spinner.
- **Validation messages** None.
- **Motion** None on the sheet. M-page on arrival.

### SCR-DUES · `/b/:slug/dues`

- **Purpose** Who still owes money, nearest test first; remind one or many (BR-FEE-10 to 14).
- **Roles** SA ST.
- **Data** EP-PAY-06 with `category`, `group_id`, `test_within_days`, `q` in the URL; EP-GRP-01 for the group filter.
- **Desktop layout** Header: "Dues", the line "{students} students owe {outstanding}" from `totals`, and "Remind…" (whatsapp). CMP-FilterBar: search, type (All, Learning + Licence, Learning, Licence Only), group, "Test within" (Any time, 7 days, 14 days, 30 days). Past students with a balance are listed too, with the "Past" badge. CMP-DataTable: checkbox; Student; Test date with a badge ("Test in 3 days" in amber when `test_soon`, "Test date passed" in red when `overdue`, "No test date" in grey); Balance; Paid of total; Last reminded (date, or "Never"); actions "Remind" and "Record payment". Below 1280 px the table leaves out Paid of total and Last reminded, so that "Remind" and "Record payment" stay in view. Below 768 px the type is a CMP-Select, as on SCR-STUDENTS.
- **Phone layout** Cards with the balance large at the right, the test badge under the name, and the two actions. The card says what each value is: "Paid ₹0 of ₹3,500", "Reminded 20 Dec 2026" or "Not reminded yet".
- **Remind dialog** Step 1, who: "Everyone with a balance", "One group" (with a group select) or "The {k} ticked students" (only when rows are ticked). "Check" runs the dry run. Step 2, the result: "{estimate.count} reminders will be sent."; "{n} skipped" opens a list of student and reason; the time line (texts below); buttons "Back" and "Send {count} reminders".
- **Components** CMP-FilterBar, CMP-DataTable, CMP-Badge, CMP-Checkbox, CMP-Dialog, CMP-SegmentedControl, CMP-Select, CMP-Button, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Filters | — | Reload | EP-PAY-06 | List updates | "Could not load dues." with "Try again" |
| Remind (row) | whatsapp, sm | Queues one reminder | EP-PAY-07 | Toast by result: `queued` "Reminder queued for {name}." · `already_today` "{name} was already reminded today." · `blocked` "{name} is marked Do not message." · `invalid_number` "{name}'s number is not on WhatsApp." · `off` "Balance reminders are switched off." · `no_sender` "No WhatsApp number is linked to this branch." | `NO_BALANCE` "There is no balance to remind about." |
| Check | secondary | Sends `{ scope, group_id, student_ids, dry_run: true }` | EP-PAY-08 | Step 2 | Toast |
| Send {count} reminders | whatsapp | The same body with `dry_run: false` and a new key | EP-PAY-08 | Close; toast "{queued} reminders queued." | Toast |
| Record payment (row) | secondary, sm | Opens SCR-PAYMENT-FORM for that student | EP-PAY-02 | — | — |

- **Skipped reasons** `already_today` "Already reminded today" · `blocked` "Do not message" · `invalid_number` "Not on WhatsApp" · `archived` "Archived" · `no_balance` "No balance". Any other value is shown as it comes.
- **Time line** From `estimate`: `minutes` = −1 → "Sending is paused. The messages will wait." · `spills_to_next_day` false → "Takes about {minutes shown as hours and minutes}. Finishes around {time}." · true → "Finishes on {date} around {time}."
- **States** Loading: skeleton rows. Empty: CMP-EmptyState "Nobody owes anything. All fees are paid." With filters: "No dues match these filters."
- **Validation messages** "Choose a group." · "Tick at least one student."
- **Motion** M-count-up on the totals line, M-list-stagger, M-row-highlight on a reminded row, M-dialog.

### SCR-GROUPS · `/b/:slug/groups`

- **Purpose** Batch periods and their two WhatsApp groups (BR-GRP-01, 02, 08, 09).
- **Roles** SA ST.
- **Data** EP-GRP-01 (`archived` in the URL); EP-SET-01 for the name pattern.
- **Desktop layout** Header: "Groups", CMP-Checkbox "Show archived", "New batch period" (primary). A banner when `unplaced` is above 0: "{n} students are in no group." with "Show them" (to `/b/:slug/students?group_id=none`). Then one CMP-Card per batch period, newest first: the period ("1 Dec – 31 Dec 2026") and two tiles, Boys and Girls. A tile shows the group name, a status chip, "{member_count} members · {added_count} in the group", with " · {waiting_count} waiting" added when it is above 0 (D-100, D-103), and its buttons.

| `wa_status` | Chip | Buttons on the tile |
|---|---|---|
| `pending` | "Not created" | Open, Paste link |
| `creating` | "Creating" | Open, Paste link |
| `ready` | "Ready" | Open, Copy link, Archive |
| `failed` | "Failed", with `wa_error` under it | Open, Paste link |
| `manual` | "Link pasted" | Open, Copy link, Paste link, Archive |

Chip tones are those of `07`, section 8.

- **Phone layout** One card per period with the two tiles stacked.
- **How groups work** (D-113). The empty state and the "New batch period" dialog show these five lines under "How to set up the groups": (1) On the school's WhatsApp phone, make a Boys group and a Girls group. (2) Make the school's number an admin of each: open the group, Group settings, Edit group admins. (3) In each group open Group info, Invite via link, Copy link. (4) Paste the two links here with the dates of the batch. (5) From then on every new student is added to the group of their gender by themselves; a student WhatsApp does not let us add gets the link instead. Press "Check who joined" on a group to see who is really in it.
- **Components** CMP-Card, CMP-Badge, CMP-Button, CMP-Dialog, CMP-DateField, CMP-Input, CMP-Checkbox, CMP-ConfirmDialog, CMP-EmptyState, CMP-LaneDivider between periods.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| New batch period → Create | primary | Dialog: Start date, End date; then two required CMP-Input fields, "Boys group link" and "Girls group link" (D-113); the five lines of "How groups work" above them; a preview of the two names built from `settings.groups.name_pattern`; sends `{ start_date, end_date, male_invite_link, female_invite_link }` | EP-GRP-02 | Toast "Two groups added."; when `placed` is above 0 a dialog: "{placed} students were placed in these groups. The software brings each of them into the WhatsApp group: added, or sent the link." with "Open Boys group" and "Open Girls group" | Texts below |
| Paste link → Save | primary | Dialog with one field and the line "Students waiting for this group are brought into it now."; sends `{ invite_link }` | EP-GRP-04 | Chip "Link pasted"; toast "Link saved. {brought_in} students are being brought into the group.", or "Link saved." when `brought_in` is 0 | Text below |
| Archive | danger-outline | After confirm "Archived groups are hidden and get no new students."; sends `{ archived: true }` | EP-GRP-04 | Card moves out of the list | Toast |
| Copy link | ghost | Copies `invite_link` | — | Toast "Link copied." | — |

- **States** Loading: card skeletons. Empty: CMP-EmptyState "No batch period yet. Make a Boys group and a Girls group on WhatsApp, then add them here with their links." with the five lines of "How groups work" and "New batch period".
- **Validation messages**

| Field or code | Text |
|---|---|
| End date | The end date must be on or after the start date. (A period has no longest length, D-102.) |
| `GROUP_PERIOD_OVERLAP` | These dates overlap an existing batch period. |
| Invite link | Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/ |
| Missing link | Paste the link of the Boys group. · Paste the link of the Girls group. |
| `WA_NO_SENDER` | No WhatsApp number is linked to this branch. Ask the owner. |

- **Motion** M-list-stagger, M-dialog, M-row-highlight on new cards.

### SCR-GROUP-DETAIL · `/b/:slug/groups/:id`

- **Purpose** Members of one group: who is being added, who has the link and has still to join, who is in the group, who needs a person, and manual changes (BR-GRP-04 to 06, BR-GRP-11, BR-GRP-13, D-100, D-103); and, since D-129, who is in the wrong group, the one button that brings in everyone who has not joined, and the one that places the students waiting for a group (BR-GRP-15 to 17).
- **Roles** SA ST.
- **Data** EP-GRP-03; EP-GRP-12 and EP-GRP-13 when their buttons are pressed; pickers: EP-STU-01 (search, `status=active`), EP-GRP-01.
- **Desktop layout** "Back to groups". Header CMP-Card: name, Boys or Girls badge, the period, the status chip of SCR-GROUPS, the invite link with "Copy", `wa_error` when failed. Under the header, when `waiting_count` is above 0: for a `ready` or `manual` group with `direct_add` true the line "{waiting_count} students need adding. Press Add on WhatsApp, or add them in WhatsApp by hand and press Mark as added."; for a `ready` or `manual` group with `direct_add` false the line "{waiting_count} students could not be sent the link (not on WhatsApp, or marked Do not message). Add them in WhatsApp by hand, then press Mark as added."; for any other status the line "{waiting_count} students are waiting for this group. They are brought in as soon as it is ready." Buttons: "Bring in {n} not joined" (primary; D-129; shown only for a `ready` or `manual` group that is not archived, and only while {n} is above 0, {n} being the members whose `state` is `to_add` or `link_sent`), "Place waiting students" (secondary; D-129; shown for every group that is not archived), "Check who joined" (primary while members are To add and "Bring in" is not shown, else secondary; D-113), with "Last checked {date, time}" or "Never checked" under it from `members_checked_at`, "Save contacts" (secondary), "Add students" (secondary), "Post in group" (secondary; opens the announce composer of SCR-WA-LOG with this group chosen), "Edit" (ghost). Two sections of CMP-DataTable, "To add ({n})" first, which also holds the members who have the link and have not yet joined, and "In the group ({n})" below it (D-096, D-100): checkbox; Student; WhatsApp; Added to this list (date and "Passed learner's test" or "Added by staff"); Status (the chip of BR-GRP-17 from the member's `state`: CMP-Badge "In group"; "Adding"; "Link sent 14 Dec, 10:32 am"; "To add", which is also what a member of a `pending`, `creating` or `failed` group shows (D-129: no chip says "Waiting for the group"); the red CMP-Badge "Wrong group" after it when `wrong_gender`; and under the badge, in small text, the reason when `add_error` is set: "WhatsApp did not allow adding." for `refused`, "The school's number is not an admin of this group." for `not_admin`, "Could not be added." for `failed`); actions "Add on WhatsApp" (only while `direct_add` is true and the member has no add queued), "Send link" (only in a `ready` or `manual` group), "Move", "Remove". Ticking rows in To add shows a bar at the foot: "Add {n} on WhatsApp" (primary, only while `direct_add` is true), "Mark {n} as added" (secondary; primary when "Add on WhatsApp" is not shown) and "Send link to {n}" (whatsapp); ticking rows in "In the group" shows "Mark {n} as not added" (ghost). The page reads EP-GRP-03 again every 5 s while any member is "Adding". Below 1280 px the header buttons sit under the text, not beside it. Below 1280 px the two member tables also leave out WhatsApp and Added, so that the row actions stay in view (the phone card shows both).
- **Phone layout** Header stacked; buttons in a grid of two columns; members as cards, each with the chip and, when it applies, the "Wrong group" mark; the two sections as two tabs "To add ({n})" and "In the group ({n})".
- **Components** CMP-Card, CMP-Badge, CMP-DataTable, CMP-Checkbox, CMP-Dialog, CMP-Input, CMP-Select, CMP-DateField, CMP-ConfirmDialog, CMP-Button, CMP-EmptyState, CMP-Tabs.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Bring in {n} not joined | primary | Opens a CMP-Dialog and runs the dry run at once (`{ dry_run: true }`; one key for this opening, kept until a definite answer, D-084). While it runs: "Checking…". The result step, built like the SCR-DUES remind dialog: "{adds.length} will be added on WhatsApp." (only when above 0) · "{links.length} will be sent the link." (only when above 0) · when the group's `direct_add` is false the line "Direct adding is off for this number, so everyone is sent the link." · "{skipped.length} skipped" opens a list of student and reason (`needs_staff` "Cannot be messaged: not on WhatsApp, marked Do not message, or archived. Add them by hand." · `already_today` "Already sent the link today") · when `remaining` is above 0 "{remaining} more are not included. Press the button again afterwards." · the time line of SCR-DUES from `estimate`. Buttons "Cancel" and "Bring in {adds.length + links.length}", the latter disabled with the line "Nobody can be brought in now." when both lists are empty. "Bring in" sends the same body with `dry_run: false` and a new key | EP-GRP-13 | Close; toast "{adds_queued} being added on WhatsApp." and "{links_queued} links queued." joined by a space ("1 link queued." for one; a part whose number is 0 is left out); with `skipped` not empty a second toast that stays until dismissed: "{n} not brought in." with the names and the reasons above; with `remaining` above 0 the line "{remaining} more are waiting. Press Bring in again."; the rows move to "Adding" or "Link sent" | `GROUP_NOT_READY` and `WA_NO_SENDER` texts below, shown in the dialog; `WRONG_STATUS` "This group is archived."; any other error → toast, nothing changes |
| Place waiting students | secondary | Opens a CMP-Dialog and runs the dry run at once (`{ dry_run: true }`). With `count` above 0: the line "{count} students are in no group and match this group's gender. They will be added to {group name}." and the list of `students` (code, name; scrolls), then "and {count − 200} more. Press the button again afterwards." when `count` is above 200; buttons "Cancel" and "Place {students.length}" (primary). With `count` 0: "Nobody is waiting for this group." and "Close". "Place" sends `{ dry_run: false }` with a new key | EP-GRP-12 | Close; toast "{placed} placed in {group name}." followed by one clause for each step of `steps` above 0, with the labels of the step table of SCR-STUDENTS ("3 Link sent, 1 Needs adding by staff"); with `remaining` above 0 "{remaining} more are waiting. Press Place waiting students again."; the new members appear in "To add" and "In the group" and the page reloads EP-GRP-03 | `WRONG_STATUS` "This group is archived."; any other error → toast, nothing changes. A student with no gender is never listed |
| Save contacts | secondary | Builds the contacts file of BR-GRP-11 from the To-add members (the ticked ones when any are ticked) with `vcardFor` of `packages/shared` and downloads it as `{group name} contacts.vcf` | — | Toast "{n} contacts saved. Open the file on the school's phone, add them in WhatsApp, then press Mark as added." | — |
| Add on WhatsApp (bar or row) | primary (bar); ghost, sm (row) | Sends `{ student_ids }` for the ticked To-add rows, or for the one row (BR-GRP-13, D-103). One key for the same students, kept until a definite answer (D-084) | EP-GRP-10 | The rows show "Adding"; toast "{queued} are being added to the WhatsApp group." or, for one row, "{name} is being added to the WhatsApp group.". When any were skipped, a second toast that stays until it is dismissed: "{n} not added on WhatsApp.", and under it, for each reason, the names and the text below ("Fathima Beevi: marked Do not message.") | Texts below, as a toast that stays |
| Check who joined | primary | Asks the gateway to read the group's members (BR-GRP-14, BR-WA-55); the button shows "Checking…" and the screen reloads EP-GRP-03 every 5 s for up to 2 minutes, until `members_checked_at` changes | EP-GRP-11 | Rows move between "To add" and "In the group"; toast "Checked: {found} in the group, {missing} still to add." | `GROUP_NOT_READY` and `WA_NO_SENDER` texts below; `wa_error` shows under the header |
| Mark as added (bar) | secondary | Sends `{ student_ids, added: true }` for the ticked To-add rows | EP-GRP-09 | Rows move to "In the group"; toast "{n} marked as added." | Toast |
| Mark as not added (bar) | ghost | Sends `{ student_ids, added: false }` for the ticked rows of "In the group" | EP-GRP-09 | Rows move back to To add; toast "{n} marked as not added." | Toast |
| Send link (bar or row) | whatsapp | Dry run `{ student_ids, dry_run: true }`, then the result step of the SCR-DUES remind dialog with "Send {count} links", then `dry_run: false` | EP-GRP-08 | Toast "{queued} links queued." or, for one row, "Link queued for {name}."; skipped: "{name} was already sent a link today." | `GROUP_NOT_READY` text below |
| Add students → Add | primary | Dialog: search with multi-select (up to 200); sends `{ student_ids }` | EP-GRP-05 | Toast "{added} added, {moved} moved from another group." The new members are To add | `GENDER_REQUIRED` → the server's message in the dialog, nothing is added, a student with no gender cannot be ticked in the list ("Set gender first" in caption type, from `gender` of the search result); `GENDER_MISMATCH` → confirm "Some of these students do not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?" |
| Move (row) | ghost, sm | Dialog: target group; sends `{ student_ids: [id] }` to the target group | EP-GRP-05 | Row leaves; toast "Moved to {group}." The student is To add in the target group | `GENDER_MISMATCH` → the same confirm as "Add students"; `GENDER_REQUIRED` → toast with the server's message; other errors → toast |
| Remove (row) | danger-outline, sm | After confirm "Remove {name} from this group? This does not remove them from the WhatsApp group itself." | EP-GRP-06 | Row leaves | Toast |
| Edit → Save | primary | Dialog: Name, Start date, End date; sends the changed fields | EP-GRP-04 | Toast "Saved." | `GROUP_PERIOD_OVERLAP` text of SCR-GROUPS |

- **States** Loading: skeletons. Unknown ID: SCR-NOT-FOUND. Empty: "No members yet. Students join when they are added to the school, or add them here." with "Add students". "To add" empty: "Everyone is in the group."
- **Validation messages** `GROUP_NOT_READY`: "This group has no invite link. Paste one first." · Name: "Enter a group name (up to 60 characters)." · "Choose a group to move to." · "Add on WhatsApp", skipped (the names, then the reason): `limit_reached` "Today's limit for adding is reached. Send the link, add them by hand, or try tomorrow."; `already_queued` "already being added"; `in_group` "already in the group"; `invalid_number` "not on WhatsApp"; `blocked` "marked Do not message"; `archived` "archived". `WRONG_STATUS` from "Add on WhatsApp": "Direct adding is switched off for this branch's number. Send the link, or add them by hand." (from "Bring in" or "Place waiting students", `WRONG_STATUS` means an archived group: "This group is archived."). `WA_NO_SENDER`: the text of SCR-GROUPS. `GENDER_REQUIRED`: the server's message, "Set the gender of {names} before adding them to a group." (D-129).
- **Motion** M-list-stagger, M-row-highlight, M-dialog.

### SCR-SAFETY · `/b/:slug/safety-classes`

- **Purpose** Plan Road Safety Classes and see past ones (BR-SAF-01, 02, 10).
- **Roles** SA ST.
- **Data** EP-SAF-01 (`status`, `from`, `to` in the URL); EP-SET-01 (`safety_class` defaults); in the create dialog EP-GRP-01 and EP-SAF-10.
- **Desktop layout** Header: the class name from `settings.safety_class.default_name`, "New class" (primary). Section "Upcoming": one CMP-Card per scheduled class with name, weekday and date, time, place, and three chips "Invited {n}", "Present {n}", "Absent {n}"; the card opens the detail. Section "Past": CMP-DataTable: Date, Name, Place, Invited, Present, Absent, Status badge (Done, Cancelled, Scheduled).
- **Phone layout** Upcoming cards in one column; past classes as cards.
- **Create dialog** Name (pre-filled); Date\* (today or later); Start time\*; Place (pre-filled from `default_place`); Note; Reminders: the line "The groups are told once now, when you create the class. Each reminder tells them again." (D-143; shown in the create dialog only), then up to 4 rows "{n} days before at {time}" with add and remove, pre-filled from the settings, and under each row the moment it will go ("Sat 26 Dec, 6:00 pm") or "Ignored: this is after the class starts". Invitees in CMP-Tabs: "By group" (a checkbox list of non-archived groups with member counts; a group with no WhatsApp link shows "No WhatsApp link" before its count; under the list the line "The WhatsApp messages go to the groups ticked here.") and "Pick students" (search, results from EP-SAF-10; students who have attended show "Attended 12 Dec" and are not ticked; under the list the line "Picked students are on the attendance list. They get no WhatsApp message."). CMP-Checkbox "Also invite students who have already attended" (off). A line "{n} students will be invited." and, while no group with a WhatsApp link is ticked, the warning line "No group is ticked, so no WhatsApp message will go." (D-143). Footer: "Cancel", "Create class" (primary).
- **Components** CMP-Card, CMP-Badge, CMP-DataTable, CMP-Dialog, CMP-Input, CMP-DateField, CMP-Tabs, CMP-Checkbox, CMP-Button, CMP-EmptyState, CMP-LoadMore.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Group ticks, student search | — | Lists students who can be invited | EP-SAF-10 | List and count update | "Could not load students." |
| Create class | primary | Sends `{ name, class_date, start_time, place, note, reminders, group_ids, student_ids, include_attended }` | EP-SAF-02 | Open the detail page; toast "Class created. {invited} students invited." and, when `left_out` is not empty, "{n} left out because they already attended or are archived."; then, when `estimate.count` is above 0, the time line of SCR-DUES built from `estimate`, starting "The groups are told:" (D-143; it started "Each reminder:" before), and when it is 0, "No WhatsApp message was queued." | Texts below |

- **States** Loading: skeletons. Empty: CMP-EmptyState "No Road Safety Class yet. Create one and its WhatsApp groups are told." with "New class".
- **Validation messages**

| Field | Text |
|---|---|
| Date | Choose today or a later date. |
| Start time | Enter the start time. |
| Reminder days | Enter 0 to 7 days. |
| Reminders | At most 4 reminders. |
| Name | Enter a name (2 to 60 characters). |

- **Motion** M-list-stagger, M-dialog (M-sheet on phones).

### SCR-SAFETY-DETAIL · `/b/:slug/safety-classes/:id`

- **Purpose** One class: invitees, the groups it tells, reminders, attendance, changes (BR-SAF-02 to 10).
- **Roles** SA ST.
- **Data** EP-SAF-03. Messages that did not reach: EP-WA-06 with `related_type=safety_class` and `related_id` = this class; the rows whose status is `failed` or `expired` are shown (D-143).
- **Desktop layout** "Back". Header CMP-Card: name, weekday and date, time, place, note, status badge; under them the line "Tells on WhatsApp:" with one CMP-Badge `chip` for each group in `safety_class.groups`, or, when there is none, the warning line "No WhatsApp group, so nobody is told on WhatsApp. Tick a group under Add students." (D-143); buttons "Edit" (secondary), "Add students" (secondary), "Create next class" (secondary), "Cancel class" (danger-outline). Left column, 7 of 12: CMP-Card "Attendance" with the counts, "Mark all present" (ghost), and one row per invitee: name, code, phone, and a CMP-SegmentedControl Present / Absent (neither chosen means still invited); a row menu "Remove" while the student is still invited; "Save attendance" (primary) at the bottom, enabled when something changed. Right column, 5 of 12: CMP-Card "Reminders", one row per reminder: "1 day before at 6:00 pm (Sat 26 Dec)" with "Queued {n} · Sent {n} · Failed {n} · Expired {n}" from `reminders_sent` (the numbers count group messages, D-143), or "Due in 3 h" (`Due in {n} h` under 48 hours, minimum 1 h, and `Due in {n} days` at 48 hours and beyond, D-077), or "Ignored: after the class starts" (both this text and the create dialog's "Ignored: this is after the class starts" stay as written, D-077); CMP-Card "Message did not reach" (D-143; "Reminder did not reach" before) listing each message of the class that failed or expired: the group's name (`group_name`, or "WhatsApp group" when it is null) and the message type, with "Copy text" (the message text, for staff to post in the group by hand) and "Mark as sent". A row to a phone, queued before D-143, shows the student's name with "Call" (`tel:`), "Open in WhatsApp" (the row's `manual_link`) and "Mark as sent", as before. With no row the card says "No message failed or expired for this class." With no group the Reminders card shows the line "No group is linked, so no reminder is sent." above its rows.
- **Phone layout** Header, then Attendance, then Reminders, then "Message did not reach". "Save attendance" is fixed at the bottom of the screen while there are unsaved marks.
- **Components** CMP-Card, CMP-Badge, CMP-SegmentedControl, CMP-Button, CMP-Dialog, CMP-DateField, CMP-Input, CMP-Checkbox, CMP-ConfirmDialog, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Save attendance | primary | Sends only the changed rows as `{ marks: [{ student_id, status }] }` | EP-SAF-08 | Counts update; toast "Attendance saved."; the status becomes Done when nobody is left as invited | `ATTENDANCE_TOO_EARLY` text below |
| Edit → Save | primary | Dialog with the fields of the create dialog except invitees. When the class has at least one group and the date, time or place changed, show CMP-Checkbox "Tell the groups about the change on WhatsApp" (ticked; D-143); sends the changed fields and `notify` | EP-SAF-04 | Toast "Saved." or, when `notified.queued` is above 0, "Saved. The groups will be told." | `CLASS_NOT_EDITABLE` text below |
| Cancel class → Cancel class | danger-outline | Dialog "Cancel this class? Messages not yet sent are stopped." with, when the class has at least one group, CMP-Checkbox "Tell the groups on WhatsApp" (ticked; D-143); sends `{ notify }` (false when the box is not shown) | EP-SAF-05 | Badge "Cancelled"; toast "Class cancelled." or, when `notified.queued` is above 0, "Class cancelled. The groups will be told." | Toast |
| Add students → Add | primary | The invitee picker of SCR-SAFETY with its two lines about the groups; sends `{ group_ids, student_ids, include_attended }`. A group ticked here joins the class's groups and is told at once (BR-SAF-10) | EP-SAF-06 | Toast "{invited} students added." and the left-out count; the header's group chips update | Toast |
| Remove (row) | danger-outline, sm | After confirm "Remove {name} from this class?" | EP-SAF-07 | Row leaves | `INVITEE_MARKED` text below |
| Copy text | ghost, sm | Copies the text of a group message that did not reach | — | Toast "Message text copied." | Toast "Could not copy the text." |
| Create next class → Create | primary | Dialog: Date, Start time, and "{n} students who were absent or not marked will be invited."; sends `{ class_date, start_time }` | EP-SAF-09 | Open the new class; toast "Next class created with {invited} students." | Field texts of SCR-SAFETY |
| Mark as sent | ghost, sm | Marks the message that did not reach as sent by hand | EP-WA-09 | Row leaves the card | Toast |

- **States** Loading: skeletons. Unknown ID: SCR-NOT-FOUND. No invitees: "Nobody is invited yet." with "Add students". Before the class date the attendance controls are disabled and the card says "Attendance opens on the class day." A cancelled class shows every control disabled except "Create next class".
- **Validation messages**

| Code | Text |
|---|---|
| `ATTENDANCE_TOO_EARLY` | Attendance can be marked from the class day. |
| `CLASS_NOT_EDITABLE` | A cancelled or finished class cannot be changed. |
| `INVITEE_MARKED` | This student is already marked. Change the mark instead. |

- **Motion** M-list-stagger for the rows, M-row-highlight on saved rows, M-dialog.

### SCR-MONEY · `/b/:slug/money?tab=`

- **Purpose** Expenses, petrol and other income for a month (BR-TXN-01 to 07), and the month's vehicle log (BR-VEH-06 to 08, D-110).
- **Roles** SA ST.
- **Data** EP-TXN-01 with `from` and `to` of the chosen month and the tab's filter; EP-TXN-05; EP-TXN-08 on the Petrol tab. On the Vehicle log tab: EP-VEH-02 with `from` and `to` of the month and the tab's filters, and EP-SET-01 (`vehicles`) for the vehicle filter. The Excel file of a tab: EP-REP-01 (D-111).
- **Desktop layout** Header: "Expenses and income", month field (default this month), "Categories" (secondary), CMP-ExportExcel "Download Excel" (secondary, D-111; its kind follows the tab: `expenses`, `petrol`, `other-income`, `vehicle-log`; it carries the tab's filters and leaves out cancelled entries), "Add entry" (primary; its label follows the tab: "Add expense", "Add petrol bill", "Add income"). CMP-Tabs:
  - **Expenses** (`type=expense`): a strip with "Expenses {expense_paise}" and "Entries {count}"; CMP-FilterBar: search, category, CMP-Checkbox "Show cancelled" (`voided=all`). CMP-DataTable: Date, Category, Note, Method, Amount, Bill (a paperclip that opens the file), Entered by, actions "Edit" and "Cancel". Salary rows carry a "Salary" badge with the staff name and month, and their "Edit" opens the staff page.
  - **Petrol** (`type=expense` and `category_id` = the category whose `system_key` is `petrol`): filter by vehicle (`vehicle_no`). Extra columns: Vehicle, Litres, Price per litre (amount ÷ litres), Odometer, Station.
  - **Other income** (`type=income`): strip "Other income {income_paise}"; same table without the petrol columns.
  - **Vehicle log** (`?tab=vehicle-log`, D-110): what the Vehicle In-charge entered. The header's "Add entry" button is not shown on this tab: only the in-charge adds an entry (EP-VEH-03). A strip from `totals`: "Km run {km}", "Fuel {fuel_paise} · {litres} L", "Other expenses {other_paise}", "Total {total_paise}", "Cost per km {cost_per_km_paise}" (a dash when it is empty). CMP-FilterBar: vehicle (`vehicle_no`, from `settings.vehicles`, switched-off ones included), driver (`driver_staff_id`, from `by_driver`), CMP-Checkbox "Show cancelled" (`voided=all`). Two CMP-Card side by side (one under the other below 1024 px): "By vehicle" from `by_vehicle` and "Driver expense" from `by_driver`, each a small table with Entries, Km, Fuel, Other, Total and, by vehicle, Cost per km. Then CMP-DataTable of the entries: Date, Vehicle (label and number), Driver, Start km, End km, Km, Fuel (amount, litres and a "Petrol" or "Diesel" badge), Other expenses (the sum; the notes in the row's detail), Total, Note, action "Cancel". A cancelled entry is muted with a "Cancelled" badge and its reason. The header of the "Driver expense" card carries its own CMP-ExportExcel "Download Excel" (kind `driver-expense`, D-111). The Vehicle In-charge's own screen has no Excel button.
  - **Linked rows** (BR-VEH-07, BR-JOB-06). On the Expenses, Petrol and Other income tabs a row whose `link` is set shows a CMP-Badge in place of "Edit" and "Cancel": "Vehicle log" (`link.kind` = `vehicle_log`; pressing it opens the Vehicle log tab) or "Paperwork" (`link.kind` = `job`; pressing it opens `/b/:slug/paperwork?job=<link.id>`). The row is counted in the strip like any other.
- **Phone layout** Tabs scroll in their own bar. Entries are cards: amount large, category, date, note, bill icon, and the two actions.
- **Category manager (CMP-Drawer)** Two lists, Expense and Income. Each row: name (edit in place), CMP-Switch active, up and down buttons for the order. System categories (Salary, Petrol, Vehicle maintenance, Paperwork; `system_key` is set) show a lock and no controls. "Add category": name and type.
- **Components** CMP-Tabs, CMP-FilterBar, CMP-DataTable, CMP-Badge, CMP-Drawer, CMP-Switch, CMP-Input, CMP-Select, CMP-Dialog, CMP-Textarea, CMP-Checkbox, CMP-Button, CMP-ExportExcel, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Month, tab, filters | — | Reload | EP-TXN-01 | List and strip update | "Could not load entries." with "Try again" |
| Add expense / Add petrol bill / Add income, Edit | primary, ghost | Open SCR-TXN-FORM (button label follows the tab, D-077) | EP-TXN-02, EP-TXN-03 | See SCR-TXN-FORM | — |
| Bill icon | CMP-IconButton | Opens the file in a new tab | EP-FILE-02 | — | Toast "Could not open the file." |
| Cancel → Cancel entry | danger-outline | Dialog "Cancel this entry of {amount}? It stays in the list as cancelled and leaves all totals." with Reason; sends `{ reason }` | EP-TXN-04 | Amount struck through, or the row hidden; toast "Entry cancelled." | `ALREADY_VOIDED` "This entry is already cancelled." |
| Vehicle log: month, filters | — | Reload | EP-VEH-02 | Strip, the two cards and the list update | "Could not load the vehicle log." with "Try again" |
| Download Excel → Download | secondary | The period choice (default: the month of the page), then the file of `09` SCR-REPORTS "Export Excel" for the tab's kind | EP-REP-01 | Toast "File saved." | Toast "Could not make the file." |
| Vehicle log: Cancel → Cancel entry | danger-outline | Dialog "Cancel the entry of {vehicle} for {date}? Its fuel and other expenses ({total}) are cancelled with it and leave all totals." with Reason; sends `{ reason }` | EP-VEH-04 | The row is muted, or hidden; totals and the month's expenses fall; toast "Vehicle log entry cancelled." | `ALREADY_VOIDED` "This entry is already cancelled." |
| Add category → Add | primary | Sends `{ name, type }` | EP-TXN-06 | Row appears | `EXISTS` "A category with this name already exists." |
| Category name, switch, order | — | Sends `{ name }`, `{ active }` or `{ sort_order }` | EP-TXN-07 | Saved in place | Control returns; toast |

- **States** Loading: skeleton rows. Empty: Expenses "No expenses this month." with "Add expense"; Petrol "No petrol bills this month." with "Add petrol bill"; Other income "No other income this month." with "Add income"; Vehicle log "No vehicle log entries this month." with no button. `LINKED_ENTRY` (a linked row reached in another way): toast "This entry belongs to the vehicle log or to a paperwork job. Change it there."
- **Validation messages** Reason: "Give a reason of at least 5 characters." · Category name: "Enter a name (2 to 40 characters)."
- **Motion** M-tab-underline, M-list-stagger, M-row-highlight, M-drawer, M-dialog.

### SCR-TXN-FORM · dialog on `/b/:slug/money`

- **Purpose** Add or edit one expense, petrol bill or income entry.
- **Roles** SA ST.
- **Data** EP-TXN-05 (active categories of the type); EP-TXN-08 (petrol).
- **Desktop layout** CMP-Dialog 640 px, titled by the tab. Category\* (active categories of the type, without Salary and without Paperwork, whose money is entered on the job: BR-TXN-03; fixed to Petrol on the Petrol tab); Amount\*; Date\* (default today, not after today); Method\* (CMP-SegmentedControl Cash / UPI / Bank / Other); Note; Bill photo (a file field; a thumbnail and "Remove" after upload). When the category is Petrol, four more fields: Vehicle number\* (a box that suggests the vehicles of EP-TXN-08 and accepts a new one; typed text is upper-cased and spaces removed), Litres\* (up to 3 decimals), Odometer in km (with the hint "Last reading: 45,210 km on 12 Dec" for the chosen vehicle), Station. Footer: "Cancel", "Save".
- **Phone layout** Bottom sheet. The bill field opens the phone's own chooser (camera, gallery or files, as the phone offers). It sets no `capture`: inside the Android app that asks for a camera permission the app does not declare, and the tap did nothing (D-141).
- **Bill upload** On choosing a file: images are reduced to at most 1600 px on the long side at JPEG quality 80, then uploaded at once with `purpose: "bill"`; the returned `key` is kept in the form as `bill_key`. "Save" waits for a running upload.
- **Components** CMP-Dialog, CMP-Select, CMP-MoneyField, CMP-DateField, CMP-SegmentedControl, CMP-Textarea, CMP-Input, CMP-Dropzone, CMP-Button, CMP-ConfirmDialog.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Choosing a bill file | — | Uploads it | EP-FILE-01 | Thumbnail | File texts below; the field clears |
| Save (new) | primary | Sends `{ type, category_id, amount_paise, txn_date, method, note, bill_key }` and, for petrol, `vehicle_no`, `litres_milli` (litres × 1000, rounded), `odometer_km`, `station` | EP-TXN-02 | Close; toast "Entry saved." | `ODOMETER_LOWER` → confirm "The odometer reading is lower than the last one for this vehicle. Save anyway?" |
| Save (edit) | primary | Sends the changed fields | EP-TXN-03 | Close; toast "Saved." | `ALREADY_VOIDED` "A cancelled entry cannot be changed." |

- **States** No active category of the type: "Add a category first." with a link that opens the category manager.
- **Validation messages**

| Field or code | Text |
|---|---|
| Category | Choose a category. |
| Amount | Enter an amount above ₹0. |
| Date | The date cannot be after today. |
| Method | Choose how it was paid. |
| Vehicle number | Enter the vehicle number (4 to 12 letters and digits). |
| Litres | Enter the litres (more than 0). |
| Odometer | Enter a whole number of kilometres. |
| `FILE_TOO_LARGE` | The file is larger than 5 MB. |
| `FILE_TYPE` | Use a photo (JPG, PNG, WebP) or a PDF. |

- **Motion** M-dialog (M-sheet on phones), M-press, M-success-check.

### SCR-VEHICLE-LOG · `/b/:slug` (VI)

- **Purpose** The Vehicle In-charge's only screen: enter the day's log for a vehicle and see own entries (BR-VEH-02 to 05, BR-VEH-08; D-109, D-110).
- **Roles** VI.
- **Data** EP-VEH-01 (the active vehicles with `last_end_km` and `last_date`); EP-VEH-02 with `from` and `to` of the chosen month (own entries only, by the server). No other endpoint: no settings, no search, no alerts.
- **Desktop layout** Two columns from 1024 px: the form 5 columns, the list 7.
  - **Today's entry** (CMP-Card). Date\* as CMP-SegmentedControl "Today" / "Yesterday" with the date written beside it; Vehicle\* (CMP-Select of the vehicles of EP-VEH-01, label and number); Start km\* (filled with the vehicle's `last_end_km` when a vehicle is chosen, with the hint "Last entry: 45,280 km on 19 Dec", or "No earlier entry" when there is none; it can be changed); End km\*; under the two a line "Km run: {end − start}". **Fuel** (a CMP-Switch "Fuel bought today"; when on): a "Petrol" or "Diesel" badge from the vehicle (not editable), Amount\*, Litres\* (up to 3 decimals), Method\* (CMP-SegmentedControl Cash / UPI / Bank / Other), Station. **Other expenses**: "Add expense" adds a row of Amount\*, What for\* and Method\*; a row has "Remove"; at most 10 rows. Note. A line "Total today: {fuel + other}". Footer: "Save entry" (primary).
  - **My entries** (CMP-Card): month field (default this month); a strip from `totals`: "Km run", "Fuel", "Other expenses", "Total". CMP-DataTable: Date, Vehicle, Start km, End km, Km, Fuel (amount and litres), Other expenses, Total. A cancelled entry is muted with a "Cancelled" badge and the office's reason. No row action: the in-charge cannot edit or cancel an entry, and the card says "To correct an entry, ask the office to cancel it. Then enter it again."
- **Phone layout** One column: the form first, the list under it. The entries are cards (`07`, section 7). "Save entry" is full width and stays above the bottom navigation.
- **Components** CMP-Card, CMP-SegmentedControl, CMP-Select, CMP-Input, CMP-MoneyField, CMP-Switch, CMP-Textarea, CMP-Badge, CMP-DataTable, CMP-DateField, CMP-Button, CMP-ConfirmDialog, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Choosing a vehicle | — | Fills Start km from `last_end_km` of the list already loaded | — | — | — |
| Save entry | primary | Sends `{ log_date, vehicle_no, start_km, end_km, fuel?, other_expenses, note }`; litres as `litres_milli` (litres × 1000, rounded). One key for the same body, kept until a definite answer (D-084) | EP-VEH-03 | The form clears, with Start km of that vehicle now its new end km; the entry heads the list; toast "Entry saved. {km} km, {total}." | `START_KM_MISMATCH` → confirm "The start km is not the last end km of this vehicle ({last_end_km} km on {last_date}). Save anyway?"; other texts below |
| Month | — | Reload the list | EP-VEH-02 | List and strip update | "Could not load your entries." with "Try again" |

- **States** Loading: card skeletons. No active vehicle: the form is replaced by CMP-EmptyState "No vehicles yet. Ask the office to add the vehicles in Settings." No entries in the month: "No entries this month." Typing any other address of the app returns here (section 3).
- **Validation messages**

| Field or code | Text |
|---|---|
| Vehicle | Choose a vehicle. |
| Start km, End km | Enter a whole number of kilometres. |
| End km below start km | The end km cannot be less than the start km. |
| Fuel amount, expense amount | Enter an amount above ₹0. |
| Litres | Enter the litres (more than 0). |
| What for | Say what the expense was for. |
| Method | Choose how it was paid. |
| `VEHICLE_LOG_EXISTS` | This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong. |
| `VALIDATION` on the date | An entry can be made for today or yesterday only. |

- **Motion** M-list-stagger on the first page of the list, M-row-highlight on the new entry, M-press, M-success-check.

### SCR-JOBS · `/b/:slug/paperwork`

- **Purpose** The register of paperwork jobs: vehicle paperwork done for customers, who need not be students (BR-JOB-01 to 08, D-108).
- **Roles** SA ST.
- **Data** EP-JOB-01 with the filters in the URL; EP-SET-01 (`paperwork_kinds`) for the kind labels and the filter. The Excel file: EP-REP-01 kind `paperwork` (D-111).
- **Desktop layout** Header: "Paperwork", the number loaded, CMP-ExportExcel "Download Excel" (secondary, kind `paperwork`, default period this month; the file holds every job received in the period, whatever the filters of the page, D-111), "Add job" (primary, opens SCR-JOB-FORM with `?new=1`). A strip from `totals`: "Agreed {agreed_paise}", "Received {paid_paise}", "Balance {balance_paise}", "Jobs {count}". CMP-FilterBar: search (`q`: name, phone, vehicle number); Status as CMP-SegmentedControl All / Received / Submitted at RTO / Finished / Delivered / Cancelled (`status`; below 1280 px a CMP-Select); Kind (`kind`); date range on the date received (`from`, `to`). CMP-DataTable: Received on, Customer (name, phone under it), Vehicle, Kind (its label), Agreed fee, Paid, Balance (red when above 0), Status CMP-Badge (`07`, section 8), actions "Open" and "Take payment" (hidden when the balance is 0 or the job is cancelled). A row opens SCR-JOB-FORM with `?job=<id>`.
- **Phone layout** The strip scrolls sideways. Jobs are cards (`07`, section 7): customer, phone and vehicle, kind and date, "Paid ₹x of ₹y", the balance and the status badge, "Take payment".
- **Components** CMP-FilterBar, CMP-SegmentedControl, CMP-Select, CMP-DateField, CMP-DataTable, CMP-Badge, CMP-Button, CMP-ExportExcel, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Filters, search | — | Reload | EP-JOB-01 | List and strip update | "Could not load the jobs." with "Try again" |
| Download Excel → Download | secondary | The period choice (on the date received), then the file of `09` SCR-REPORTS "Export Excel" | EP-REP-01 | Toast "File saved." | Toast "Could not make the file." |
| Add job, Open, Take payment | primary, ghost | Open SCR-JOB-FORM (new, the job, or the job with the payment dialog open) | — | See SCR-JOB-FORM | — |

- **States** Loading: skeleton rows. Empty: "No paperwork jobs yet." with "Add job". Empty with filters: "No jobs match these filters." with "Clear filters". No active kind in settings: "Add job" is disabled with the hint "Add a kind of paperwork in Settings first."
- **Validation messages** "The end date must be on or after the start date."
- **Motion** M-list-stagger on the first page, M-row-highlight on a changed row.

### SCR-JOB-FORM · dialog on `/b/:slug/paperwork` (`?new=1`, `?job=<id>`)

- **Purpose** Add a paperwork job, and for an existing job: see it, edit it, change its status, take a payment, cancel a payment, cancel the job (BR-JOB-02 to 07).
- **Roles** SA ST.
- **Data** EP-SET-01 (`paperwork_kinds`). Existing job: EP-JOB-03.
- **Desktop layout** CMP-Dialog 640 px.
  - **New job** ("Add job"): Customer name\*; Phone\*; Vehicle number (typed text is upper-cased and spaces removed); Kind\* (CMP-Select of the active kinds); Agreed fee\* (filled with the kind's fee when a kind is chosen; it can be changed); Received on\* (default today, not after today); Note; "Payment now" (optional): Amount and Method (CMP-SegmentedControl Cash / UPI / Bank / Other), with the line "Balance after this: {agreed fee − amount}". Footer: "Cancel", "Save job".
  - **Existing job** (title: the customer's name): a head with the status CMP-Badge and three figures "Agreed", "Paid", "Balance". The fields of the new-job form, filled, with "Save changes" (shown when something changed; a kind that was switched off stays shown for this job). **Status**: the four steps Received → Submitted at RTO → Finished → Delivered drawn as a row, the current one marked; a button for the next step ("Mark as submitted at RTO", "Mark as finished", "Mark as delivered") and an overflow with the later steps; "Cancel job" (danger-outline), not shown once the job is delivered. **Payments**: a list of the job's payments, newest first (date, method, amount, entered by; a cancelled one struck through with its reason), each with "Cancel payment"; "Take payment" (primary) opens a small dialog with Amount\* (default the balance), Method\*, Date\* (default today, not after today) and Note. A cancelled job shows its reason, is read-only, and keeps "Cancel payment" on its payments: the money is cancelled only when it is given back (BR-JOB-06).
- **Phone layout** Bottom sheet, one column; the status steps are a vertical list.
- **Components** CMP-Dialog, CMP-Input, CMP-Select, CMP-MoneyField, CMP-DateField, CMP-SegmentedControl, CMP-Textarea, CMP-Badge, CMP-Button, CMP-ConfirmDialog.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Save job (new) | primary | Sends `{ customer_name, phone, vehicle_no, kind, agreed_fee_paise, received_on, note }` and `payment` when an amount is typed. One key for the same body (D-084) | EP-JOB-02 | Close; the job heads the list; toast "Job saved." or "Job saved. ₹{amount} received." | Texts below |
| Save changes | primary | Sends the changed fields | EP-JOB-04 | Toast "Saved." | `FEE_BELOW_PAID` "The agreed fee cannot be less than the ₹{paid} already paid."; `WRONG_STATUS` "A cancelled job cannot be changed." |
| Mark as … (a later step) | secondary | Sends `{ status }` | EP-JOB-04 | The badge and the steps move; toast "Marked as {label}." | `WRONG_STATUS` "This job has moved on. Reload and try again." |
| Cancel job → Cancel job | danger-outline | Dialog "Cancel this job? Its payments stay as they are. Cancel a payment only if the money is given back." with Reason; sends `{ status: "cancelled", cancel_reason }` | EP-JOB-04 | Badge "Cancelled"; toast "Job cancelled." | `WRONG_STATUS` "A delivered job cannot be cancelled." |
| Take payment → Save | primary | Sends `{ amount_paise, method, txn_date, note }`. One key for the same body (D-084) | EP-JOB-05 | The payment heads the list; Paid and Balance update; toast "₹{amount} received. Balance ₹{balance}." | `AMOUNT_EXCEEDS_BALANCE` "The amount is more than the balance of ₹{balance}."; `WRONG_STATUS` "A cancelled job takes no payment." |
| Cancel payment → Cancel payment | danger-outline | Dialog "Cancel this payment of {amount}? It stays in the list as cancelled and leaves the totals." with Reason; sends `{ reason }` | EP-JOB-06 | The payment is struck through; Paid and Balance update; toast "Payment cancelled." | `ALREADY_VOIDED` "This payment is already cancelled." |

- **States** Loading (existing job): dialog skeleton. `NOT_FOUND`: toast "This record no longer exists." and the dialog closes. No receipt is offered and no WhatsApp message is sent for a job (BR-JOB-07).
- **Validation messages**

| Field | Text |
|---|---|
| Customer name | Enter the customer's name (2 to 80 characters). |
| Phone | Enter a 10-digit mobile number. |
| Vehicle number | Enter the vehicle number (4 to 12 letters and digits), or leave it empty. |
| Kind | Choose the kind of work. |
| Agreed fee | Enter 0 or more. |
| Received on, payment date | The date cannot be after today. |
| Amount | Enter an amount above ₹0. |
| Method | Choose how it was paid. |
| Reason | Give a reason of at least 5 characters. |

- **Motion** M-dialog (M-sheet on phones), M-press, M-success-check.

### SCR-STAFF · `/b/:slug/staff`

- **Purpose** Staff list and this month's salary position (BR-SAL-01 to 06).
- **Roles** SA ST.
- **Data** EP-STF-08 with the chosen month; the Active filter (`active` in the URL, default active only) keeps its rows by `staff.active` (D-139). The Excel file: EP-REP-01 kind `salary` (D-111).
- **Desktop layout** Header: "Staff and salary", month field (default this month), CMP-ExportExcel "Download Excel" (secondary, kind `salary`, default period the page's month, D-111), "Add staff" (primary). A strip of four figures from EP-STF-08 `totals`: Payable, Paid, Pending, Bonus. CMP-DataTable: Name (with designation under it, an "Instructor" badge, an "Inactive" badge); Phone; Monthly salary; Payable; Paid; Pending (red when above 0); actions "Pay" and "Open". (The column "Students assigned" is removed, D-136.)
- **Phone layout** The strip as a 2 × 2 grid; staff as cards with Pending at the right and the two actions.
- **Staff dialog** Name\*, Phone\*, Designation\*, CMP-Switch "Is an instructor" (with the hint "An instructor can take fees and add students for approval. The owner can switch these off.", D-136), Monthly salary, Joining date, Address, Notes. Editing adds CMP-Switch "Active".
- **Pay dialog** (also used on SCR-STAFF-DETAIL) Kind (CMP-SegmentedControl Salary / Advance / Bonus); Month (CMP-DateField `month`, default the page's month, from the joining month to next month); the line "Payable ₹… · Paid ₹… · Pending ₹…" for that month; Amount\* (pre-filled with the pending amount for Salary, empty otherwise); Method\*; Date\* (default today); Note. Footer: "Cancel", "Save payment".
- **Components** CMP-DataTable, CMP-Badge, CMP-Dialog, CMP-Input, CMP-PhoneField, CMP-Switch, CMP-MoneyField, CMP-DateField, CMP-SegmentedControl, CMP-Textarea, CMP-ConfirmDialog, CMP-Button, CMP-ExportExcel, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Month, Active filter | — | Reload | EP-STF-08 | Table updates | "Could not load staff." with "Try again" |
| Download Excel → Download | secondary | The period choice, then the file of `09` SCR-REPORTS "Export Excel" (one row for each staff member and month, with payable, paid, pending and bonus) | EP-REP-01 | Toast "File saved." | Toast "Could not make the file." |
| Add staff → Save | primary | Sends the dialog fields | EP-STF-02 | Row appears; toast "Staff member added." | Field texts |
| Save payment | primary | Sends `{ salary_kind, salary_month, amount_paise, method, txn_date, note }` | EP-STF-07 | Close; toast "{Salary, Advance or Bonus} of {amount} saved for {name}." | `SALARY_EXCEEDS_PAYABLE` → confirm "This makes the amount paid for {month} more than the payable amount. Save anyway?" · `STAFF_INACTIVE` → confirm "{name} is switched off. Pay anyway?" |

- **States** Loading: skeleton rows. Empty: CMP-EmptyState "No staff yet. Add instructors and office staff here." with "Add staff".
- **Validation messages**

| Field | Text |
|---|---|
| Name | Enter the name (2 to 80 characters). |
| Phone | Enter a 10-digit mobile number starting with 6, 7, 8 or 9. |
| Designation | Enter the designation, for example Instructor. |
| Monthly salary | Enter 0 or more. |
| Amount | Enter an amount above ₹0. |
| Month | Choose a month from the joining month to next month. |
| Date | The date cannot be after today. |

- **Motion** M-list-stagger, M-row-highlight, M-dialog, M-success-check.

### SCR-STAFF-DETAIL · `/b/:slug/staff/:id`

- **Purpose** One staff member: details, login, and salary month by month.
- **Roles** SA ST.
- **Data** EP-STF-03; EP-STF-05 with `year` (default this year). For an instructor: EP-PAY-10, and EP-PAY-12 with `instructor_staff_id`. The Excel file: EP-REP-01 kind `salary` with `staff_id` (D-111).
- **Desktop layout** "Back". Header CMP-Card: name, designation, phone, "Instructor" badge, joining date, address, notes; the login line ("Signs in as {email} · {role} · active", or "No login. The owner can add one under Users."); buttons "Pay" (primary) and "Edit" (secondary), and CMP-ExportExcel "Download Excel" (secondary, kind `salary` for this person, default period the whole year shown, D-111). For an instructor, a CMP-Card "What {name} may do" (D-093) with five CMP-Switch rows; for a new instructor "Take fees" and the three "Add students" switches are on and "Add extra classes" is off (D-136): "Take fees" (`collect_fees`), "Add extra classes" (`add_extra_classes`), and "Add students" with three nested switches "Learning + Licence", "Learning", "Licence Only" (`add_students`); the Super Admin changes them, and Branch Staff see them as plain text ("On" / "Off") with the note "Only the owner changes these." (the card "Students assigned" is gone, D-136); and a CMP-Card "Cash handed in" (D-073): the line "With {name} now: ₹…" (from EP-PAY-10) and the hand-overs of EP-PAY-12: Received on, Amount, Receipts, Note, Recorded by; a hand-over whose `deleted_paise` is above 0 shows under its amount, in caption type, "Deleted students: ₹X" (BR-FEE-17, D-120), and its Receipts may read 0; empty: "No cash handed in yet." Then a year field and a CMP-DataTable, one row per month of `months`: Month; Payable (with a pencil button); Paid; Pending (red when above 0); Bonus; Note. A row opens to list its payments: Date, Kind, Amount, Method, Note, Entered by, with "Edit" and "Cancel".
- **Phone layout** Header stacked; each month is a card that opens to its payments.
- **Components** CMP-Card, CMP-Badge, CMP-DataTable, CMP-IconButton, CMP-Dialog, CMP-MoneyField, CMP-Textarea, CMP-Button, CMP-EmptyState, CMP-Switch, CMP-ExportExcel.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Year field | — | Reload | EP-STF-05 | Table updates | Toast |
| Download Excel → Download | secondary | The period choice, then the file of `09` SCR-REPORTS "Export Excel" for this person | EP-REP-01 | Toast "File saved." | Toast "Could not make the file." |
| Pay → Save payment | primary | The pay dialog of SCR-STAFF | EP-STF-07 | As SCR-STAFF | As SCR-STAFF |
| Edit → Save | primary | The staff dialog of SCR-STAFF; switching "Active" off first asks "Switch off {name}? They stay in all records." | EP-STF-04 | Toast "Saved." | Field texts |
| A permission switch | CMP-Switch | Sends the full `permissions` object with the one change; the switch shows a loading state and returns on failure (Super Admin only) | EP-STF-04 | Toast "{name} may now {action}." or "{name} may no longer {action}." (action: "take fees", "add extra classes", "add Learning + Licence students" and so on) | Switch returns; `FORBIDDEN` toast "Only the owner can change this." |
| Payable pencil → Save | primary | Dialog: "Payable for {month}" and Note (required when the amount differs from the monthly salary); sends `{ payable_paise, note }` | EP-STF-06 | Row updates; toast "Payable amount saved." | Text below |
| Payment row: Edit → Save | primary | Dialog: Amount, Date, Method, Note, Month; sends the changed fields | EP-TXN-03 | Toast "Saved." | `ALREADY_VOIDED` |
| Payment row: Cancel | danger-outline | The cancel dialog of SCR-MONEY | EP-TXN-04 | Amount struck through; totals update | `ALREADY_VOIDED` |

- **States** Loading: skeletons. Unknown ID: SCR-NOT-FOUND. A year before the joining year: "No months in this year."
- **Validation messages** Payable: "Enter 0 or more." · Note: "Say why this month's payable amount differs from the monthly salary."
- **Motion** M-list-stagger, M-row-highlight, M-dialog.

### SCR-WA-LOG · `/b/:slug/whatsapp`

- **Purpose** WhatsApp status, every message with its state, manual sending, announcements (BR-WA-12 to 18, BR-WA-49).
- **Roles** SA ST.
- **Data** EP-WA-01 refetched every 30 s; EP-WA-06 with the filters in the URL; in the composer EP-GRP-01 and EP-STU-01; in the connect dialog EP-WA-13 and EP-WA-14 (D-097).
- **Desktop layout** Status CMP-Card: sender label and phone; status CMP-Badge (as SCR-ADMIN-WA); paused badge with reason; "WhatsApp server online" or "offline" chip from `gateway_online`; CMP-Gauge `usage` ("Today {sent_today} of {per_day}") and a CMP-ProgressBar ("This hour {sent_this_hour} of {per_hour}"); the line "Added to groups today {added_today} of {adds_per_day}", or "Direct adding to groups is off" when `adds_per_day` is 0 (D-103); "Sends between {send_from_min} and {send_to_min}" shown as clock times; three counts: Waiting, Failed in 24 h, Expired in 24 h. Buttons: "New announcement" (whatsapp), "Templates" (secondary), "Connect WhatsApp" (secondary; shown while there is no sender or its status is Not linked or Logged out, and "Connect again" beside a Logged-out status; D-097) and for SA "Automation settings" (ghost). While the sender is Connected or Disconnected no connect button is shown. **Pause and disconnect (D-148, BR-WA-07), for SA and ST:** while the sender is Connected or Disconnected and not paused, "Pause sending" (secondary); while it is paused, "Resume sending" (secondary), whatever its status; while it is Connected or Disconnected, "Disconnect" (danger-outline). While `desired` is `logout` a neutral badge "Disconnecting…" stands beside the status badge and "Disconnect" is not drawn. To change the number, disconnect it and connect the new one. CMP-FilterBar: status chips (All, Waiting = `pending`, Sending = `leased`, Sent = `sent`, Sent by hand = `sent_manual`, Failed, Expired, Cancelled, Skipped); Type (the ten template kinds and Announcement); from and to; search. CMP-DataTable: When; To (student name and code; for a group message the group's name from `group_name`, or "WhatsApp group" when it is null, D-143); Type; Status badge (attempts and `last_error` on hover), and under a Waiting badge the line "Sends at {send_from_min}" (clock time) while the IST time is outside the sending hours and the message is not a money message (D-137, BR-WA-34); Text (first 60 characters, opening the whole text in CMP-WaPreview, which shows the document block `Receipt-{receipt_no}.pdf` for a `payment_received` row, the number read from its text, D-138); Sent at, with a double tick when `delivered_at` is set; actions by status.

| Status | Actions on the row |
|---|---|
| `pending` | Cancel · Open in WhatsApp · Mark as sent |
| `failed`, `expired` | Retry · Open in WhatsApp · Mark as sent |
| `leased`, `sent`, `sent_manual`, `cancelled`, `skipped` | none |

"Open in WhatsApp" opens `manual_link` in a new tab and is shown only when `manual_link` is not null. For a group target it is replaced by "Copy text".

- **Phone layout** The status card first with the meters stacked. Status chips scroll in their own bar. Messages as cards: recipient, type, status, the first two lines of text, and the actions.
- **Announce composer (CMP-Dialog, 820 px)** Message (CMP-Textarea in the Malayalam font, up to 1,000 characters with a counter, and chips that insert `{student_name}`, `{branch_name}`, `{branch_phone}`). To: CMP-SegmentedControl "Chosen students" / "A group" / "All active students". "Chosen students" shows a search with multi-select (up to 200). "A group" shows a group select and CMP-Checkbox "Post once in the group chat instead of sending to each student" (enabled only when the group's status is Ready). CMP-WaPreview at the right shows the text for a sample student. "Check" (secondary) runs the dry run; then the result step of the SCR-DUES remind dialog with "Send to {count}". Opening the page with `?announce=group:<id>` opens the composer with that group chosen.
- **Components** CMP-Card, CMP-Badge, CMP-Gauge, CMP-ProgressBar, CMP-FilterBar, CMP-DataTable, CMP-WaPreview, CMP-Dialog, CMP-Textarea, CMP-SegmentedControl, CMP-Select, CMP-Checkbox, CMP-Button, CMP-LoadMore, CMP-EmptyState.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Connect WhatsApp → dialog | secondary | The link dialog of SCR-ADMIN-WA (tabs "Scan QR" and "Use a code", started at once, the QR refreshed, the code asked with the number in digits) with the branch endpoints: EP-WA-13 starts it, EP-WA-14 is read every 2 seconds. When the phone has scanned or the code is entered the dialog shows "Connected" with the number and closes after 2 seconds | EP-WA-13, EP-WA-14 | The status card shows Connected; toast "WhatsApp is connected." | `WRONG_STATUS` "A number is already connected. To change it, disconnect it first."; a time-out shows "The code or QR expired. Try again." |
| Pause sending, Resume sending | secondary | Sends `{ paused: true }` or `{ paused: false }` (D-148) | EP-WA-15 | The card updates from the answer; toast "Sending paused. Messages will wait." or "Sending resumed." | `FORBIDDEN`: "Both branches use this number. Ask the owner to pause or disconnect it."; other failures: toast "Could not change sending. Try again." |
| Disconnect | danger-outline | After CMP-ConfirmDialog "Disconnect {label}?" ("Messages stop until a number is connected again.", confirm "Disconnect"), asks the gateway to log the number out (D-148) | EP-WA-16 | The card updates from the answer ("Disconnecting…"); toast "Disconnect requested." | As Pause sending |
| Filters | — | Reload the log | EP-WA-06 | List updates | "Could not load messages." with "Try again" |
| Retry | secondary, sm | Puts the message back in the queue | EP-WA-07 | Status "Waiting"; toast "Queued again." | Toast |
| Cancel | ghost, sm | Stops a waiting message | EP-WA-08 | Status "Cancelled" | Toast "This message is no longer waiting." and refetch |
| Mark as sent | ghost, sm | Records that staff sent it by hand | EP-WA-09 | Status "Sent by hand" | Toast |
| Check | secondary | Sends `{ body, scope, student_ids, group_id, to_group_chat, dry_run: true }` | EP-WA-10 | Result step | Texts below |
| Send to {count} | whatsapp | The same body with `dry_run: false` and a new key | EP-WA-10 | Close; toast "{queued} messages queued." | Texts below |

- **States** No sender (`sender` is null): the status card is replaced by CMP-EmptyState "No WhatsApp number is linked to this branch. Messages are not being sent." with "Connect WhatsApp" (primary, SA and ST, D-097) and, for SA, "Link a number" (secondary, to `/admin/whatsapp`). Loading: skeletons. Empty log: "No messages yet." With filters: "No messages match these filters."
- **Validation messages**

| Field or code | Text |
|---|---|
| Message | Type the message (up to 1,000 characters). |
| Chosen students | Choose at least one student. |
| A group | Choose a group. |
| `TEMPLATE_UNKNOWN_VARIABLE` | Only {student_name}, {branch_name} and {branch_phone} can be used in an announcement. |
| `GROUP_NOT_READY` | This group has no WhatsApp chat linked by the software, so the message cannot be posted in it. Send to each student instead. |
| `WA_NO_SENDER` | No WhatsApp number is linked to this branch. |

- **Motion** M-gauge-sweep, M-list-stagger, M-row-highlight on a changed row, M-dialog.

### SCR-WA-TEMPLATES · `/b/:slug/whatsapp/templates`

- **Purpose** Read, edit and preview the twelve Malayalam messages (BR-WA-20 to 26).
- **Roles** SA edits. ST reads and previews.
- **Data** EP-WA-02; EP-WA-04 for the preview, 500 ms after the last key.
- **Desktop layout** Three columns on wide screens, two on desktop (the preview moves under the editor). Left, 260 px: the twelve kinds with their English label and a dot with the word "On" or "Off". Middle: the label, the line "Sent when: …" (from 06, section 5.1), for "Payment received" only the line "The receipt PDF (the same as Download PDF on the receipt) is attached to this message." (D-134, D-138), and its CMP-WaPreview shows the document block `Receipt-{prefix}-R-000042.pdf` (the sample's receipt number) · "PDF · 1 page" above the text (D-138; `07` CMP-WaPreview), CMP-Switch "Send this message", a CMP-Textarea `ml` at least 8 lines tall (`07`), with "{n} of 1,000", a row of chips (one per name in the template's `variables`; a click inserts `{name}` at the cursor), "Last changed by {updated_by_name} on {date}", and the buttons "Save" (primary), "Reset to default" (ghost), "Copy from other branch" (secondary, shown when the user has more than one branch). Right: CMP-WaPreview with a control "Preview with: sample data / a student" (the second opens a student search).

| `kind` | Label |
|---|---|
| `welcome` | Welcome |
| `payment_received` | Payment received |
| `payment_cancelled` | Payment cancelled |
| `refund_issued` | Refund |
| `fee_reminder` | Balance reminder |
| `learners_test_reminder` | Learner's test reminder (D-107) |
| `driving_test_reminder` | Driving test reminder (D-107) |
| `group_invite` | Group invite |
| `safety_class_reminder` | Road Safety Class reminder |
| `safety_class_changed` | Road Safety Class changed |
| `safety_class_cancelled` | Road Safety Class cancelled |
| `extra_classes` | Extra classes added (D-073) |

- **Staff view** The text is read-only, there are no buttons, and a line says "Only the owner can change these messages."
- **Phone layout** The list of kinds first; choosing one opens the editor as its own view with a back arrow; the preview sits under the editor.
- **Components** CMP-Card, CMP-Switch, CMP-Textarea, CMP-Badge `chip`, CMP-WaPreview, CMP-Button, CMP-Dialog, CMP-Checkbox, CMP-ConfirmDialog, CMP-Skeleton.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Typing, preview control | — | Renders the text being edited: `{ body, student_id }` | EP-WA-04 | Preview updates | The preview keeps its last text and shows "Preview not available." |
| Save | primary | Sends `{ body, enabled }` | EP-WA-03 | Toast "Message saved." | `TEMPLATE_UNKNOWN_VARIABLE` text below |
| Send this message switch | CMP-Switch | Saved together with "Save"; switching off first asks "Stop sending this message? Students will no longer get it." | EP-WA-03 | — | — |
| Reset to default | ghost | After confirm, puts the default text for that kind from `packages/shared/src/template-defaults.ts` into the box. Nothing is saved until "Save" | — | — | — |
| Copy from other branch → Copy | primary | Dialog: the other branch and a checkbox list of kinds, with "This replaces the wording here with the wording from {branch}." For each ticked kind: read the other branch's templates with `X-Branch` set to that branch, then save here with this branch's own on or off value | EP-WA-02, then EP-WA-03 per kind | Toast "{n} messages copied." | Toast naming the kinds that failed |

- **States** Loading: skeletons. Leaving a changed, unsaved message asks "Discard changes to this message?".
- **Validation messages** Body empty: "The message cannot be empty." · Over the limit: "The message is longer than 1,000 characters." · `TEMPLATE_UNKNOWN_VARIABLE`: "This message uses a name in braces that is not available here. Use only the chips shown above the text."
- **Motion** None beyond the always-on transitions. The preview text changes without animation.

### SCR-WA-SETTINGS · `/b/:slug/whatsapp/settings`

- **Purpose** The five automation settings of this branch.
- **Roles** SA.
- **Data** EP-SET-01. Each card saves its own key with EP-SET-02.
- **Desktop layout** Five CMP-Card in two columns, each with its own "Save" (primary, enabled when changed).
  1. **Balance reminders** (`fee_reminder`): CMP-Switch "Remind students before their test"; "Days before the test" (number chips; add and remove; default 7, 3, 1); "Send at" (`type="time"`); the note "A student gets at most one balance reminder a day. A student with no test date is not reminded automatically."
  2. **Test reminders** (`test_reminder`, D-107): CMP-Switch "Remind students the day before their test"; "Send at" (`type="time"`, 18:00 at first); the note "Sent the day before the learner's test and the driving test, to every student who has one, whether or not a fee is due. The wording is under Templates."
  3. **Road Safety Class** (`safety_class`): Default name; Default place; Reminders (up to 4 rows of days before and time; one row at first, 1 day before at 6:00 pm), with the note "A new class tells its WhatsApp groups at once. Each reminder here tells them again." (D-143).
  4. **Welcome message** (`welcome`): CMP-Switch "Send a welcome message when a student is enrolled"; "Practice app link" (the MVD LEADS link by default) with "Restore the default link".
  5. **Groups** (`groups`): "Group name pattern" with chips `{branch}` `{gender}` `{month}` `{year}` and a live example ("Pulikkal Boys Dec 2026"); CMP-Switch "Check who joined every day" (`auto_check`, off at first; D-129) with the help line "Switch on only after the real-number test (V-21)." and the note "At 9 am the software reads each group that has a link and marks who is in it. Nothing is sent to anyone." The card's "Save" sends `{ name_pattern, auto_check }`. (The "First member's number" field that stood here was removed by D-113.)
- **Phone layout** One column.
- **Components** CMP-Card, CMP-Switch, CMP-Input, CMP-PhoneField, CMP-Badge `chip`, CMP-Button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Save (each card) | primary | Sends the whole value of that key to `/api/settings/<key>` | EP-SET-02 | Toast "Saved." | Field texts below |

- **States** Loading: card skeletons. Leaving with an unsaved card asks "Discard changes?".
- **Validation messages**

| Field | Text |
|---|---|
| Days before the test | Use whole numbers from 0 to 30, at most 5 of them, each once. |
| Send at | Enter a time. |
| Default name | Enter a name (2 to 60 characters). |
| Reminder days | Enter 0 to 7 days. |
| Practice app link | Enter a link that starts with https:// |
| Group name pattern | The pattern must contain {gender}, and the name it makes can be at most 60 characters. |

- **Motion** M-list-stagger for the cards.

### SCR-REPORTS · `/b/:slug/reports`, `/b/:slug/reports/:kind`

- **Purpose** Fifteen reports with a date range, a CSV file, an Excel file (D-111) and a print view.
- **Roles** SA ST.
- **Data** EP-REP-01 with `from`, `to` and the kind's filter. Filter choices: EP-GRP-01, EP-STF-01, EP-TXN-05, EP-TXN-08, EP-SET-01 (`vehicles`, for the vehicle filter of the vehicle log kinds).
- **Desktop layout** `/reports` is a grid of fifteen CMP-Card, three per row, each with a title and one line:

| `kind` | Title | Line | Extra filter |
|---|---|---|---|
| `collections` | Collections | Payments and refunds in a period | Method |
| `dues` | Dues | Students who still owe money | Group, Category (no dates) |
| `income-statement` | Income and expenses | Fee income, other income, expenses and net by month | — |
| `expenses` | Expenses | Totals by category with every entry | Category |
| `salary` | Salary | Payable, paid, pending and bonus by staff and month | Staff member |
| `petrol` | Petrol | Litres, amount and cost per km by vehicle | Vehicle |
| `students` | Enrolments | Students enrolled in a period | Category |
| `classes` | Classes | Classes marked, by instructor | Instructor |
| `voids` | Cancelled entries | Cancelled payments, refunds and entries, with who and why | — |
| `messages` | WhatsApp messages | Counts by message type and status | — |
| `safety-attendance` | Road Safety attendance | Invited, present and absent by class | — |
| `other-income` | Other income | Income that is not student fees, paperwork payments included | Category |
| `vehicle-log` | Vehicle log | The vehicle log entries of a period | Vehicle, Driver |
| `driver-expense` | Driver expense | Km, fuel and other expenses by driver and vehicle | Vehicle, Driver |
| `paperwork` | Paperwork | Jobs received in a period with agreed fee, paid and balance | — |

  `/reports/:kind`: "Back to reports", the title, a CMP-Select of ranges (Today, This week, This month, Last month, Custom), from and to fields (enabled for Custom), the kind's extra filter, and the buttons "Export CSV" (secondary), CMP-ExportExcel "Download Excel" (secondary, D-111) and "Print" (secondary). Under it a CMP-DataTable `scroll` built from `columns` (`money` right-aligned as rupees, `number` right-aligned, `date` as `20 Dec 2026`, `text` left-aligned) with `totals` as the last row in bold.
- **Ranges** Today = today to today. This week = Monday of this week to today. This month = the 1st to today. Last month = the 1st to the last day of last month. All in IST. The default is This month.
- **Phone layout** The kind cards in one column. The report table scrolls sideways inside its own frame (the only screen where a table keeps its columns on a phone), with the first column fixed.
- **Export CSV** Built in the browser from `columns` and `rows`: UTF-8 with a byte-order mark, a heading row of the labels, money as rupees with 2 decimals and no symbol, dates as `YYYY-MM-DD`, file name `{slug}-{kind}-{from}-to-{to}.csv`.
  The CSV file does not change with D-111. It has no total row.
- **Export Excel** (D-111) CMP-ExportExcel (`07`, section 5.4) beside "Export CSV". This is the one place where the control and the file are defined; every other page says "CMP-ExportExcel" and the kind it uses (`05` section 15). The period is chosen in the control, not by the range select of the page: Month (the month of `from` is the default) or Whole year (the calendar year, 1 January to 31 December, as `EP-STF-05`); the kind's extra filter of the page is carried to the file. "Download" calls `EP-REP-01` once for the period (a whole year is one request: no pagination, no range cap, `05` section 15), builds the file in the browser and saves it. The `dues` kind has no dates: its button has no period choice and saves the list as it is now. The file:
  - One worksheet named with the report title (at most 31 characters).
  - Row 1: the heading `Pulikkal Motor Driving School — {branch name} — {report title} — {period}` in column A, bold, 14 pt, not merged. `{period}` is `December 2026` for a month, `Whole year 2026` for a year, and `As on 24 Dec 2026` for `dues`.
  - Row 2: the header row, the `label` of each column, bold, `subtle` grey fill. Rows 1 and 2 are frozen.
  - From row 3: the rows of the answer in their order. `money` is a number of rupees (`paise ÷ 100`) with the format `#,##0.00`, never text and never with a symbol. `number` is a number with the format `#,##0` (`#,##0.###` for litres). `date` is a real date cell with the format `yyyy-mm-dd`, made from the business date at 00:00 so that no time zone moves it. `text` is text. An empty value is an empty cell.
  - Last row: the total row, made from `totals` of the answer (the label "Total" is the answer's own), bold with a top border. The cells hold the numbers of `totals`, not formulas, so the file shows the same total as the screen. No total row when `totals` is null.
  - Widths: for each column the longest of its label and its cells, in characters, plus 2; at least 10 and at most 50; a `money` column at least 14; a `date` column 12.
  - File name `{slug}-{kind}-{from}-to-{to}.xlsx`, as the CSV; `{from}` and `{to}` are the first and last day of the month, or 1 January and 31 December of the year (also in the current year).
  - One table feeds both files: a function in `apps/web/src/lib/csv-export.ts` makes the table of cells (heading, labels, rows, total row; money in rupees; dates as `YYYY-MM-DD`) from `columns`, `rows` and `totals`; the CSV writer leaves out the heading and the total row, and `apps/web/src/lib/xlsx-export.ts` turns the whole table into the `.xlsx` bytes. The library `write-excel-file` is loaded by `import()` when "Download" is pressed and is its own lazy chunk; the first load does not grow (`08` section 5, V-24).
- **Print** `window.print()` with `print.css`: A4 landscape, a heading with the branch name, report title, range and the time of printing, the table without the shell.
- **Components** CMP-Card, CMP-DateField, CMP-Select, CMP-DataTable, CMP-Button, CMP-ExportExcel, CMP-EmptyState, CMP-Skeleton.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Range, dates, filter | — | Loads the report | EP-REP-01 | Table updates | "Could not load the report." with "Try again" |
| Export CSV | secondary | Saves the file from the rows already loaded | — | Toast "File saved." | — |
| Download Excel → Download | secondary | The period choice, then the file above | EP-REP-01 | Toast "File saved." | Toast "Could not make the file." |
| Print | secondary | Opens the print dialog | — | — | — |

- **States** Loading: table skeleton. No rows: "Nothing to show for this period." An unknown kind in the URL: SCR-NOT-FOUND.
- **Validation messages** "The end date must be on or after the start date."
- **Motion** M-list-stagger for the kind cards. No animation in report tables.

### SCR-SETTINGS · `/b/:slug/settings`

- **Purpose** Branch details, class defaults, licence classes with their default fees and extra class fee, the branch's UPI QR picture, the branch's vehicles (D-110) and the kinds of paperwork with their fees (D-108).
- **Roles** SA ST.
- **Data** EP-SET-01. Each card saves its own key with EP-SET-02. The QR picture: EP-SET-03.
- **Desktop layout** Six CMP-Card, each with its own "Save" (the QR card saves as soon as a picture is uploaded or removed).
  1. **Branch details** (`profile`): Name, Short name (used in WhatsApp group names), Address, Phone (shown in messages as `{branch_phone}`).
  2. **Classes for new students who take classes** (`class_defaults`): Road classes, Ground classes ("H and 8 tracks"), Hours per class, and the note "Applies to students enrolled from now on. Existing students keep their own classes." (D-147)
  3. **Licence classes and default fees** (`licence_classes`): a table with Code (fixed once saved), Label, Learning + Licence fee, Learning fee, Licence Only fee ("0 means this type is not offered for this class", D-090), Extra class fee ("for one extra class of a student who takes classes", D-073), Retest fee ("a driving test taken again after a failed one", D-150), Reissue fee ("a new learner's licence after the old one expired", D-150), CMP-Switch Active; the three fees are the standard fees of BR-STU-05; "Add class" adds a row. Rows are never deleted, only switched off.
  4. **UPI QR code** (`payment_qr`, D-073): the picture, 240 px wide, or the text "No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI."; buttons "Upload" ("Replace" when one is set) and "Remove" (danger-outline, only when one is set).
  5. **Vehicles** (`vehicles`, D-110): a table with Number (fixed once saved; typed text is upper-cased and spaces removed), Name, Fuel (CMP-Select Petrol / Diesel), CMP-Switch Active; "Add vehicle" adds a row. Rows are never deleted, only switched off. The note "These are the vehicles the Vehicle In-charge can choose in the vehicle log." Empty at first: "No vehicles yet."
  6. **Paperwork kinds and fees** (`paperwork_kinds`, D-108): a table with Code (fixed once saved), Label, Standard fee, CMP-Switch Active; "Add kind" adds a row. Rows are never deleted, only switched off. Both tables are the licence-classes editor of card 3 with other columns.
  For SA a line at the bottom links to "WhatsApp automation settings".
- **Phone layout** One column; the licence class table becomes one card per class, and so do the vehicles and the paperwork kinds.
- **Components** CMP-Card, CMP-Input, CMP-Textarea, CMP-MoneyField, CMP-Switch, CMP-DataTable, CMP-Button.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Save (each card) | primary | Sends the whole value of that key | EP-SET-02 | Toast "Saved." | Field texts below |
| Upload / Replace (UPI QR) | secondary | Chooses a picture, reduced to at most 1600 px on the long side, JPEG quality 80; uploads it with `purpose: "payment_qr"`, then saves `{ file_key }` | EP-FILE-01, then EP-SET-02 (`payment_qr`) | The picture appears; toast "UPI QR saved." | `FILE_TYPE` "Use a picture (JPG, PNG, WebP)." · `FILE_TOO_LARGE` "The file is larger than 5 MB." |
| Remove (UPI QR) | danger-outline | After the confirm "Remove the UPI QR? It will no longer be shown when UPI is chosen.", saves `{ file_key: null }` | EP-SET-02 (`payment_qr`) | The empty text appears; toast "UPI QR removed." | Toast |

- **States** Loading: card skeletons. Leaving with an unsaved card asks "Discard changes?".
- **Validation messages**

| Field | Text |
|---|---|
| Name | Enter the branch name (2 to 80 characters). |
| Short name | Enter a short name (2 to 20 characters). |
| Phone | Enter a phone number (6 to 15 digits; spaces and + are allowed). |
| Road classes | Enter a number from 1 to 100. |
| Ground classes | Enter a number from 0 to 100. Road and ground classes together may not pass 100. |
| Hours per class | Enter a number from 1 to 12. |
| Code | Use 2 to 12 capital letters, digits or underscores. Each code once. |
| Label | Enter a label (2 to 40 characters). |
| Fees | Enter 0 or more. |
| Licence classes | Keep at least one class active. |
| Vehicle number | Use 4 to 12 letters and digits. Each number once. |
| Vehicle name, kind label | Enter a name (2 to 40 characters). |
| Kind code | Use 2 to 12 capital letters, digits or underscores. Each code once. |
| Standard fee | Enter 0 or more. |

- **Motion** M-list-stagger for the cards.

### SCR-AUDIT · `/b/:slug/audit`

- **Purpose** The branch's full record of who changed what.
- **Roles** SA.
- **Data** EP-AUD-01 with `from`, `to`, `action`, `entity`, `actor_id`, `q` in the URL (default the last 7 days).
- **Desktop layout** CMP-FilterBar: date range, Action (the list in 12, section 6.1), search. CMP-DataTable: When, Who (name and role), Action, Student (link to the profile when there is one), Summary. A row opens to show each changed field with its old and new value from `before` and `after`.
- **Phone layout** Cards with the same values; tap to open.
- **Components** CMP-FilterBar, CMP-DateField, CMP-Select, CMP-DataTable, CMP-LoadMore, CMP-EmptyState.
- **Actions** None that change data. CMP-LoadMore requests the next page of EP-AUD-01.
- **States** Loading: skeleton rows. Empty: "Nothing recorded in this period." Error: "Could not load the activity log." with "Try again".
- **Validation messages** "The end date must be on or after the start date."
- **Motion** M-list-stagger on the first page only.

### SCR-NOT-FOUND

- **Purpose** Unknown path, unknown record, unknown branch slug, or a page the user may not see.
- **Roles** Any.
- **Data** None.
- **Desktop layout** Inside the shell when signed in, alone otherwise: CMP-EmptyState with the title "Page not found", the text "This page does not exist, or it belongs to another branch.", and "Go to home" (primary) to the user's home, or "Go to sign-in" to `/admin/login` when not signed in.
- **Phone layout** The same, centred.
- **Components** CMP-EmptyState, CMP-Button.
- **Actions** None that call the server.
- **States** One state.
- **Validation messages** None.
- **Motion** M-page.

### SCR-ERROR

- **Purpose** Three failure views: an unexpected error in the page, the platform's daily limit, and no internet.
- **Roles** Any.
- **Data** EP-AUTH-06 for the connection check.
- **Desktop layout**
  - **Unexpected error** (React error boundary around each route): CMP-EmptyState "Something went wrong on this page.", the `request_id` when there is one, "Reload" (primary) and "Go to home" (secondary). The shell stays usable.
  - **Daily limit** (any response with `SERVICE_LIMIT`): a full page without the shell: the logo, "The system has reached today's free usage limit. Contact the owner.", the line "It will work again after 5:30 am.", and "Try again" (secondary), which reloads the app.
  - **Offline banner** (CMP-TopBar level, above every page): a red strip 40 px high with "No internet connection. Changes cannot be saved." It appears when the browser reports offline or a request gets no answer. While it shows, every button that saves is disabled, and the app asks EP-AUTH-06 every 10 s; the first success hides the strip, shows the toast "Back online." and refetches the queries on screen.
- **Phone layout** The same; the offline strip is 32 px high with the text "No internet. Changes cannot be saved."
- **Components** CMP-EmptyState, CMP-Button, CMP-Toast.
- **Actions**

| Control | Variant | Does | Endpoint | Success | Failure |
|---|---|---|---|---|---|
| Connection check | — | Asks whether the server answers, every 10 s while offline | EP-AUTH-06 | Hide the strip, refetch | Keep the strip |
| Reload, Try again | primary, secondary | `location.reload()` | — | — | — |

- **States** As described.
- **Validation messages** None.
- **Motion** The offline strip slides in with M-toast timing. Nothing else moves.

## 6. Cross-check: endpoints and the screens that call them

Every endpoint of `05` sections 4, 5 and 7 to 17 (129 endpoints; the two gateway endpoints of section 6 are not called by the web app). A screen may call only the endpoints listed against it here.

| Endpoint | Screens |
|---|---|
| EP-AUTH-01 | SCR-LOGIN |
| EP-AUTH-02 | SCR-LOGIN (pasted code in the `.exe`; otherwise opened by the shell, `11`) |
| EP-AUTH-03 | SCR-SHELL |
| EP-AUTH-04 | SCR-SHELL, SCR-MY-STUDENTS, SCR-VEHICLE-LOG (through the shell) |
| EP-AUTH-05 | SCR-LOGIN |
| EP-AUTH-06 | SCR-ERROR |
| EP-AUTH-07 | SCR-LOGIN |
| EP-AUTH-08 | SCR-FORGOT-PASSWORD |
| EP-AUTH-12, EP-AUTH-13 | SCR-LOGIN |
| EP-AUTH-09 | SCR-RESET-PASSWORD |
| EP-AUTH-10 | SCR-SHELL (profile menu, "Password"; the "Choose your own password" dialog, D-121) |
| EP-AUTH-11 | SCR-SHELL (profile menu, "User ID") |
| EP-ADM-01 | SCR-ADMIN-BRANCHES, SCR-ADMIN-USERS, SCR-ADMIN-WA |
| EP-ADM-02 | SCR-ADMIN-BRANCHES |
| EP-ADM-03 | SCR-ADMIN-BRANCHES, SCR-ADMIN-WA |
| EP-ADM-04 | SCR-ADMIN-USERS |
| EP-ADM-05 | SCR-ADMIN-USERS |
| EP-ADM-06 | SCR-ADMIN-USERS |
| EP-ADM-07 | SCR-ADMIN-OVERVIEW |
| EP-ADM-08 | SCR-ADMIN-AUDIT |
| EP-ADM-10 | SCR-ADMIN-WA, SCR-ADMIN-BRANCHES |
| EP-ADM-11 | SCR-ADMIN-WA |
| EP-ADM-12 | SCR-ADMIN-WA |
| EP-ADM-13 | SCR-ADMIN-WA |
| EP-ADM-14 | SCR-ADMIN-WA |
| EP-ADM-15 | SCR-ADMIN-WA |
| EP-ADM-16 | SCR-ADMIN-WA, SCR-ADMIN-OVERVIEW |
| EP-ADM-17 | SCR-ADMIN-WA |
| EP-SET-01 | SCR-SETTINGS, SCR-WA-SETTINGS, SCR-STUDENT-FORM, SCR-BULK-IMPORT, SCR-SAFETY, SCR-GROUPS, SCR-STUDENT-PROFILE, SCR-PAYMENT-FORM, SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR, SCR-MONEY, SCR-JOBS, SCR-JOB-FORM, SCR-REPORTS |
| EP-SET-02 | SCR-SETTINGS, SCR-WA-SETTINGS |
| EP-SET-03 | SCR-SETTINGS, SCR-PAYMENT-FORM, SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR |
| EP-DASH-01 | SCR-DASH |
| EP-DASH-02 | SCR-DASH-INSTRUCTOR |
| EP-DASH-03 | SCR-SHELL |
| EP-DASH-04 | SCR-SHELL, SCR-PAYMENT-FORM |
| EP-STU-01 | SCR-STUDENTS, SCR-PAST-STUDENTS, SCR-MY-STUDENTS, SCR-GROUP-DETAIL, SCR-WA-LOG |
| EP-STU-02 | SCR-STUDENT-FORM |
| EP-STU-03 | SCR-STUDENT-PROFILE, SCR-STUDENT-FORM, SCR-PAYMENT-FORM, SCR-MY-STUDENTS |
| EP-STU-04 | SCR-STUDENT-FORM, SCR-STUDENT-PROFILE |
| EP-STU-05 | SCR-STUDENT-PROFILE |
| EP-STU-06 | SCR-STUDENT-PROFILE |
| EP-STU-07 | SCR-STUDENTS, SCR-STUDENT-PROFILE |
| EP-STU-08 | SCR-STUDENTS, SCR-STUDENT-PROFILE |
| EP-STU-09 | SCR-BULK-IMPORT |
| EP-STU-10 | SCR-BULK-IMPORT |
| EP-STU-14 | SCR-STUDENT-PROFILE |
| EP-STU-15 | SCR-STUDENT-PROFILE |
| EP-STU-16 | SCR-PAST-STUDENTS |
| EP-STU-17 | SCR-STUDENT-PROFILE |
| EP-STU-18 | SCR-MY-STUDENTS |
| EP-STU-19 | SCR-MY-STUDENTS |
| EP-STU-21 | SCR-STUDENTS, SCR-STUDENT-PROFILE |
| EP-STU-22 | SCR-STUDENT-PROFILE |
| EP-STU-23 | SCR-DASH, SCR-STUDENT-FORM (approve mode) |
| EP-STU-24 | SCR-STUDENT-FORM (approve mode) |
| EP-STU-25 | SCR-DASH, SCR-STUDENT-FORM (approve mode) |
| EP-CLS-01 | SCR-STUDENT-PROFILE, SCR-MY-STUDENTS |
| EP-CLS-02 | SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR, SCR-STUDENT-PROFILE |
| EP-CLS-03 | SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR, SCR-STUDENT-PROFILE |
| EP-PAY-01 | SCR-PAYMENTS, SCR-STUDENT-PROFILE |
| EP-PAY-02 | SCR-PAYMENT-FORM |
| EP-PAY-03 | SCR-STUDENT-PROFILE |
| EP-PAY-04 | SCR-RECEIPT |
| EP-PAY-05 | SCR-PAYMENTS, SCR-STUDENT-PROFILE |
| EP-PAY-06 | SCR-DUES |
| EP-PAY-07 | SCR-DUES, SCR-DASH, SCR-STUDENT-PROFILE |
| EP-PAY-08 | SCR-DUES, SCR-STUDENTS |
| EP-PAY-09 | SCR-MY-STUDENTS, SCR-DASH-INSTRUCTOR |
| EP-PAY-10 | SCR-PAYMENTS, SCR-STAFF-DETAIL |
| EP-PAY-11 | SCR-PAYMENTS |
| EP-PAY-12 | SCR-STAFF-DETAIL |
| EP-PAY-13, EP-PAY-14, EP-PAY-15 | SCR-PAYMENTS, SCR-DASH ("To approve", D-136) |
| EP-GRP-01 | SCR-GROUPS, SCR-GROUP-DETAIL, SCR-STUDENTS, SCR-STUDENT-PROFILE, SCR-DUES, SCR-SAFETY, SCR-WA-LOG, SCR-REPORTS |
| EP-GRP-02 | SCR-GROUPS |
| EP-GRP-03 | SCR-GROUP-DETAIL |
| EP-GRP-04 | SCR-GROUPS, SCR-GROUP-DETAIL |
| EP-GRP-05 | SCR-GROUP-DETAIL, SCR-STUDENTS, SCR-STUDENT-PROFILE |
| EP-GRP-06 | SCR-GROUP-DETAIL |
| EP-GRP-08 | SCR-GROUP-DETAIL |
| EP-GRP-09 | SCR-GROUP-DETAIL |
| EP-GRP-10 | SCR-GROUP-DETAIL |
| EP-GRP-11 | SCR-GROUP-DETAIL |
| EP-GRP-12 | SCR-GROUP-DETAIL |
| EP-GRP-13 | SCR-GROUP-DETAIL |
| EP-SAF-01 | SCR-SAFETY |
| EP-SAF-02 | SCR-SAFETY |
| EP-SAF-03 | SCR-SAFETY-DETAIL |
| EP-SAF-04 | SCR-SAFETY-DETAIL |
| EP-SAF-05 | SCR-SAFETY-DETAIL |
| EP-SAF-06 | SCR-SAFETY-DETAIL |
| EP-SAF-07 | SCR-SAFETY-DETAIL |
| EP-SAF-08 | SCR-SAFETY-DETAIL |
| EP-SAF-09 | SCR-SAFETY-DETAIL |
| EP-SAF-10 | SCR-SAFETY, SCR-SAFETY-DETAIL |
| EP-TXN-01 | SCR-MONEY |
| EP-TXN-02 | SCR-TXN-FORM |
| EP-TXN-03 | SCR-TXN-FORM, SCR-STAFF-DETAIL |
| EP-TXN-04 | SCR-MONEY, SCR-STAFF-DETAIL |
| EP-TXN-05 | SCR-MONEY, SCR-TXN-FORM, SCR-REPORTS |
| EP-TXN-06 | SCR-MONEY |
| EP-TXN-07 | SCR-MONEY |
| EP-TXN-08 | SCR-MONEY, SCR-TXN-FORM, SCR-REPORTS |
| EP-VEH-01 | SCR-VEHICLE-LOG |
| EP-VEH-02 | SCR-VEHICLE-LOG, SCR-MONEY |
| EP-VEH-03 | SCR-VEHICLE-LOG |
| EP-VEH-04 | SCR-MONEY |
| EP-JOB-01 | SCR-JOBS |
| EP-JOB-02 | SCR-JOB-FORM |
| EP-JOB-03 | SCR-JOB-FORM |
| EP-JOB-04 | SCR-JOB-FORM |
| EP-JOB-05 | SCR-JOB-FORM |
| EP-JOB-06 | SCR-JOB-FORM |
| EP-STF-01 | SCR-STAFF, SCR-STUDENT-PROFILE (the "Instructor" picker of the Classes tab), SCR-PAST-STUDENTS, SCR-ADMIN-USERS, SCR-REPORTS, SCR-PAYMENTS |
| EP-STF-02 | SCR-STAFF |
| EP-STF-03 | SCR-STAFF-DETAIL |
| EP-STF-04 | SCR-STAFF-DETAIL, SCR-STAFF |
| EP-STF-05 | SCR-STAFF-DETAIL |
| EP-STF-06 | SCR-STAFF-DETAIL |
| EP-STF-07 | SCR-STAFF, SCR-STAFF-DETAIL |
| EP-STF-08 | SCR-STAFF |
| EP-REP-01 | SCR-REPORTS, SCR-MONEY, SCR-STAFF, SCR-STAFF-DETAIL, SCR-JOBS |
| EP-WA-01 | SCR-WA-LOG |
| EP-WA-02 | SCR-WA-TEMPLATES |
| EP-WA-03 | SCR-WA-TEMPLATES |
| EP-WA-04 | SCR-WA-TEMPLATES |
| EP-WA-06 | SCR-WA-LOG, SCR-SAFETY-DETAIL |
| EP-WA-07 | SCR-WA-LOG, SCR-STUDENT-PROFILE |
| EP-WA-08 | SCR-WA-LOG, SCR-STUDENT-PROFILE |
| EP-WA-09 | SCR-WA-LOG, SCR-STUDENT-PROFILE, SCR-SAFETY-DETAIL |
| EP-WA-10 | SCR-WA-LOG |
| EP-WA-11 | SCR-STUDENT-PROFILE |
| EP-WA-12 | SCR-BULK-IMPORT |
| EP-WA-13 | SCR-WA-LOG |
| EP-WA-14 | SCR-WA-LOG |
| EP-WA-15 | SCR-WA-LOG (D-148) |
| EP-WA-16 | SCR-WA-LOG (D-148) |
| EP-FILE-01 | SCR-TXN-FORM, SCR-SETTINGS |
| EP-FILE-02 | SCR-MONEY |
| EP-AUD-01 | SCR-AUDIT |

Screens with no server call: SCR-NOT-FOUND.

## 7. Where the values used on these screens are defined

Limits and formats that the forms on these screens enforce are owned by the core files. This table says where each one lives.

| Value | Defined in |
|---|---|
| Branch slug format | `03`, section 2 (`branches.slug`) |
| Lengths of names and labels (sender label, category name, licence class label, Road Safety Class name, `profile.short_name`) | `12`, section 7 |
| Licence class code format; `profile.phone` format; ranges of `class_defaults` and `fee_reminder`; vehicle number format; paperwork kind code format | `03`, section 3.1 |
| The allowed moves of a paperwork job's status | `04`, BR-JOB-05 |
| The days an entry of the vehicle log may be made for | `04`, BR-VEH-02 |
| Group name pattern must contain `{gender}` | `04`, BR-GRP-10 |
| Reasons in `Queued.skipped[].reason` | `05`, section 3 (`SkipReason`) |
| Default template texts for "Reset to default" | `packages/shared/src/template-defaults.ts`; drafts in `06`, section 6 |
| Refusal to switch off the last Super Admin | `05`, `LAST_SUPER_ADMIN` |
| Time estimate for any number of messages | `05`, EP-WA-12 |
| Messages belonging to one Road Safety Class | `05`, EP-WA-06 (`related_type`, `related_id`) |
| "This week" in report ranges | This file: Monday of the current week to today, IST |
