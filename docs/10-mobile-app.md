# 10 · Android app

Android app in `apps/mobile`, built with Expo (React Native) as a thin **WebView shell hosting the live web app (`apps/web`)** inside `react-native-webview` `14.0.1` (**D-127**, 2026-12-29). Owner agent: `mobile-builder` (shell) with `web-builder` (lightweight web bridge). Endpoints are in `05`, rules in `04` and `06`, web screens in `09`, tokens in `07`, motion values in `08`.

> **Decision D-127 (2026-12-29):** The earlier separate React Native screen set (`MOB-*` in section 6 below) is **superseded**. Every screen, bottom taskbar (`BottomNav`), top bar (`TopBar`), dialog, report, receipt PDF (`D-125`), and Excel export (`D-111`, `D-126`) on Android now comes directly from `apps/web`, framed cleanly inside Android safe-area insets so the website and APK are 100% identical with zero missing screens or clipped taskbars.

## 1. Purpose and scope (D-127)

Every feature of `09` (`SCR-*`) is available on Android for each of the four roles (Super Admin, Branch Staff, Instructor, Vehicle In-charge) — there is no longer a reduced "web-only" feature subset.

Native Android capabilities bridged cleanly over `window.__PULIKKAL_ANDROID__`:

| Capability | How it works (D-127) |
|---|---|
| **1:1 Web UI & Taskbar** | `<WebView>` loads `APP_ORIGIN` inside `<SafeAreaProvider>` with dedicated `#111318` top status-bar inset and `#FFFFFF` bottom navigation-bar inset (`softwareKeyboardLayoutMode: "resize"`), guaranteeing `TopBar` and `BottomNav` are never clipped on Android edge-to-edge. |
| **Unified Sign-in (`/app/login`)** | Single sign-in page for all four roles: 1-tap native `@react-native-google-signin/google-signin` (`EP-AUTH-01`) + Gmail/User ID & password (`EP-AUTH-07`), both sending `{ login_slug: "app", client: "android" }` and storing the 30-day Bearer token in `expo-secure-store` (passed only to in-memory closure, never `localStorage`). |
| **Hardware Back (D-122)** | Native `BackHandler` dispatches `hardware_back` to `apps/web`: non-dismissible `ForcedPasswordDialog` (D-121) blocks Back; open overlays/dialogs close first; in-app history navigates back (running dirty-form blockers); non-home tabs jump to branch/admin Home; Super Admin branch Home returns to `/admin`; root Home / `/admin` / `/app/login` triggers native 2-second `"Press Back again to exit"` toast. |
| **Start-up cover (D-130)** | The branded cover stays until the website posts `web_ready` (no payload, no id; two animation frames after its first screen is drawn) or the page finishes loading, and a watchdog turns it into the "Try again" cover after 25 seconds. A shell that does not know `web_ready` ignores it (APK 0.2.0). Hand-off: `android-0.2.1-prompt.md`. Since D-135 (APK 0.2.2) the cover is the logo alone (112 px, in the middle, on `#111318`): the spinner and "Loading…" are drawn only when the start passes 3 seconds |
| **Push Notifications (D-119)** | `expo-notifications` creates the 4 Android channels (`students`, `money`, `system`, `summary`), requests Android 13+ permission, registers/removes tokens via `EP-PUSH-01/02`, and maps notification tap payloads (`PUSH_TEXT` paths + `branch`) safely to web routes (`/b/:slug/...`, `/admin`) after role and branch validation. |
| **Over-the-air Updates (D-118)** | `expo-updates` (`fingerprint` runtime policy) checks at most once per hour on launch/foreground return and exposes manual "Check for update" / "Restart" in `ProfileMenu`. |
| **Android-only Settings** | **Notifications** (status + Turn on / open Android settings) and **App version / Check for update** appear inside `ProfileMenu` (reached on phones via BottomNav "More" → Sidebar drawer footer, and on tablets via the top-right avatar) ONLY inside the Android shell — reachable from every page across all 4 roles without altering browser or `.exe` UI. |
| **File Share, Save & Print** | `downloadBlob` (Receipt PDF `D-125`, Past students & Report Excel `.xlsx`, CSV, `.vcf`), Receipt Share, and R2 bill viewing bridge base64 bytes to `expo-file-system` + `expo-sharing`. Print buttons bridge to `expo-print`. |
| **Origin Lock & External Links** | `onShouldStartLoadWithRequest` allows ONLY `ALLOWED_APP_ORIGIN` inside WebView; `wa.me`, `chat.whatsapp.com`, `tel:`, `mailto:` and off-origin `http(s)` links open natively via `Linking.openURL`; `javascript:`, `file:`, `intent:` blocked. Every `onMessage` verifies `origin === ALLOWED_APP_ORIGIN`. |
| **Foreground Refresh & Offline** | `AppState` `'active'` invalidates active TanStack Query queries so figures match web immediately. Offline/startup errors render a native branded loader (`#111318` + school logo + `"No internet connection"` + `"Try again"`). |

## 2. Stack (D-127)

| Need | Choice | Note |
|---|---|---|
| Framework | Expo (`~58.1.4`), React Native (`0.88.2`) | Entry: `index.js` → `App.tsx` |
| WebView engine | `react-native-webview` (`14.0.1`) | Approved by D-127; exact Expo SDK 58 bundled native module version |
| Safe areas & StatusBar | `react-native-safe-area-context`, `expo-status-bar`, `expo-constants` | Frames WebView cleanly above gesture/3-button navbar; reads app version, device name, and EAS project ID |
| Language | TypeScript, strict | |
| Shared types | `packages/shared` | Role and API types only |
| Session & push prefs | `expo-secure-store` | Encrypted Android Keystore storage (`pm.token`, `pm.pushAsked`, `pm.pushToken`) |
| Google sign-in | `@react-native-google-signin/google-signin` | Configured with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |
| File share & print | `expo-file-system`, `expo-sharing`, `expo-print`, `expo-linking` | Native Share/Save for PDF/Excel/CSV/vCard/bills; Android print dialog; external link routing |
| Shell updates | `expo-updates` (`~58.0.25`), EAS Update | Approved by D-118 (`fingerprint` runtimeVersion) |
| Push | `expo-notifications` (`~58.1.12`), config plugin in `app.config.ts` | Approved by D-119 |

Build-time settings (in `eas.json` per profile, read through `process.env`):

| Name | Example | Meaning |
|---|---|---|
| `EXPO_PUBLIC_WEB_URL` | `http://10.0.2.2:5173` (dev only; optional) | Optional override for the web origin loaded in the WebView. When omitted, derived by stripping `/api` from `EXPO_PUBLIC_API_BASE_URL` |
| `EXPO_PUBLIC_API_BASE_URL` | `https://<APP_DOMAIN>/api` | Staging/production API address; its origin is `ALLOWED_APP_ORIGIN` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `<GOOGLE_WEB_CLIENT_ID>` | Same value as the Worker's `GOOGLE_WEB_CLIENT_ID` |
| `EXPO_PUBLIC_API_MODE` | `mock`, or not set | Never set in a build profile; disables native push/updates in local mock runs |
| `EAS_PROJECT_ID` | fixed default in `app.config.ts` | EAS project ID for updates and push (D-118, D-119) |
| `GOOGLE_SERVICES_JSON` | EAS file variable | Firebase client config for FCM push (D-119). Never committed |

## 3. Folder structure (D-127)

```
apps/mobile/
├── app.config.ts              name, package in.pulikkalmotor.erp, version 0.2.0, resize keyboard, plugins
├── eas.json                   build profiles (preview → staging, production_apk/production → prod)
├── index.js                   registerRootComponent(App)
├── App.tsx                    SafeArea WebView shell, origin lock, bridge dispatcher, offline loader, Back/AppState/Push listeners
├── assets/logo.png            app icon, adaptive icon, offline loader roundel
└── src/lib/
    ├── api-url.ts             API base URL normalisation
    ├── web-origin.ts          ALLOWED_APP_ORIGIN derivation, WebView navigation & external link guard, bridge origin check
    ├── bridge-protocol.ts     message validation, base64 size cap, filename sanitisation, 2-second Back exit state machine
    ├── push.ts                pure push prompt/permission/tap decision logic (D-119)
    ├── push-web-path.ts       maps server PUSH_TEXT mobile paths + branch to validated web URLs
    ├── push-native.ts         lazy expo-notifications wrapper (channels, permissions, token, tap listener)
    ├── app-update.ts          pure hourly update checker state machine (D-118)
    ├── app-update-native.ts   lazy expo-updates wrapper
    ├── google-signin.ts       lazy @react-native-google-signin/google-signin wrapper
    ├── google-signin-error.ts maps DEVELOPER_ERROR / PLAY_SERVICES_NOT_AVAILABLE (D-117)
    └── file-share-native.ts   writes base64 file to cache & opens expo-sharing / expo-print
```

*(Historical note: sections 4–15 below record the earlier native-screen specification superseded by D-127; kept for decision-log traceability and ID continuity.)*

---

## 4. Signing in (superseded by D-127 unified `/app/login` above)

1. `MOB-LOGIN` shows one "Sign in with Google" button. There is no branch choice on the phone: the server places each user in their own branch, and a Super Admin on the overview.
2. `GoogleSignin.configure({ webClientId: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID })`. Because the **web** client ID is used, the ID token's audience is the web client ID, which is what the API accepts (`02`, section 6.5).
3. `GoogleSignin.signIn()` returns the ID token (`data.idToken`; verify the response shape in the installed version at build time).
4. `EP-AUTH-01` with `{ credential, login_slug: "app", client: "android" }`. The value `app` is accepted only from the Android client and admits any listed, active user.
5. The answer's `token` goes to `expo-secure-store`. `EP-AUTH-04` then gives the user and their branches.
6. Route by role: `super_admin` → `MOB-ADMIN-OVERVIEW`; `staff` → `MOB-HOME`; `instructor` → `MOB-MY-STUDENTS`; `vehicle_incharge` → `MOB-VEHICLE-LOG` (D-109). The four roles are named one by one: a role that is not named goes to `MOB-LOGIN` with "This account cannot use the app", never to the staff tabs.
7. In mock mode and in development builds `MOB-LOGIN` also shows the local sign-in list of `17`, section 4. The Google sign-in library is loaded only when a real sign-in starts.
8. **Password (D-115).** Under the Google button `MOB-LOGIN` has a form: Gmail or user ID, and password. It calls `EP-AUTH-07` with `{ login, password, login_slug: "app", client: "android" }`; the answer is that of step 4, and steps 5 and 6 follow. "Forgot password?" opens `MOB-FORGOT-PASSWORD`. The emailed link opens the web page `/reset-password` in the phone's browser; the app has no reset screen. A person sets or changes their password and user ID from `MOB-MORE`; a Super Admin who has opened no branch does it from the More area of `MOB-ADMIN-OVERVIEW` (D-121).
9. **When Google is not set up for the build (D-117).** Google gives a token only when Google Cloud holds an Android OAuth client for the SHA-1 of the key that signed the installed app (`15`, section 3). When it does not, `signIn()` throws `DEVELOPER_ERROR` (code `10`); a phone without Google Play Services throws `PLAY_SERVICES_NOT_AVAILABLE`. Both show, under the Google button: "Google sign-in is not set up for this build. Sign in with your Gmail and password." The mapping is one pure function, `src/lib/google-signin-error.ts`, with a test (`T-APP-01`).
10. **After sign-in (D-119).** Once on each phone the app asks whether the person wants alerts (section 15). On every start while signed in and allowed, it sends the phone's push token again (`EP-PUSH-01`).
11. **Choose your own password (D-121).** When `EP-AUTH-04` answers `must_change_password` true, the app shows a sheet over whatever screen the role starts on, for every role and whichever way the person signed in, with the password or with Google. It comes before the alerts question of item 10. **The sheet cannot be dismissed**: a tap outside does nothing and hardware Back does nothing; "Sign out" is the only way out without a new password. Title "Choose your own password". Text "Your password was set by the office. Choose a new one that only you know." Fields "New password" and "Repeat new password" (hidden text; 8 to 72 characters; the rules and texts of the Password sheet of `MOB-MORE`: "Use at least 8 characters.", "The two passwords are not the same."). Buttons "Save password" (primary) and "Sign out". "Save password" calls `EP-AUTH-10` with `{ new_password }` only: the server asks for no current password while the flag is set. On success `EP-AUTH-04` is read again, the toast "Password saved." shows and the sheet goes. An error is shown inside the sheet. A server from before D-121 does not send the field: absent means false, and no sheet is shown. Setting a starting password and "Reset password" are web only (`09`, SCR-ADMIN-USERS).

Every request carries `Authorization: Bearer <token>` and `X-Client: android`. A Super Admin's branch requests also carry `X-Branch: <slug>` for the branch chosen in the app. Sign-out first calls `EP-PUSH-02` with this phone's push token when it has one (a failure does not stop the sign-out; D-119), then calls `EP-AUTH-03`, calls `GoogleSignin.signOut()`, and deletes the token. Any `401 UNAUTHENTICATED` deletes the token and returns to `MOB-LOGIN` with "Please sign in again". The session lasts 30 days after last use.

## 5. Navigation

| Role | Bottom tabs | Reached from More |
|---|---|---|
| `staff` | Home (`MOB-HOME`) · Students (`MOB-STUDENTS`) · Payments (`MOB-DUES`) · Money (`MOB-MONEY`) · More (`MOB-MORE`) | `MOB-STAFF`, `MOB-GROUPS`, `MOB-SAFETY`, `MOB-WA-STATUS`, `MOB-PAST-STUDENTS`, `MOB-JOBS` |
| `instructor` | Students (`MOB-MY-STUDENTS`; "My students" before D-136) · More (`MOB-MORE`) | — |
| `vehicle_incharge` | Vehicle log (`MOB-VEHICLE-LOG`) · More (`MOB-MORE`) | — |
| `super_admin` | Starts on `MOB-ADMIN-OVERVIEW`, which has its own More area: "Password", "User ID", "Notifications", the version card and Sign out (D-121). Tapping a branch opens the five staff tabs for that branch | As staff, plus "Switch branch" back to the overview |

A Vehicle In-charge has its own route group, `(vehicle)`, with one screen of its own and the shared `MOB-MORE` (D-109). Each layout's guard names the roles it lets in: the `(staff)` guard admits `staff` and a `super_admin` with a chosen branch, and nobody else. No guard, tab or screen takes "not an instructor" to mean staff (`12` section 2).

For a Super Admin every tab header shows a branch chip with the branch name; tapping it returns to `MOB-ADMIN-OVERVIEW`. Tab bar height 64, labels 11, icons 22, active colour `colors.red`.

**Back navigation (D-114).** Every tab navigator (`(staff)/(tabs)`, `(instructor)/(tabs)`, `(vehicle)/(tabs)`) uses `backBehavior="history"` so returning from a pushed child screen or switching tabs returns to the previous tab rather than jumping to Tab 1. Every screen uses the shared `goBackOrFallback` / `useGoBack` helper (`apps/mobile/src/lib/back-navigation.ts`) rather than ad hoc `router.back()`: if the stack has history (`canGoBack()`), it goes back; if opened with no history (deep link, notification, or after `replace`), it replaces with the screen's logical parent permitted for the user's role (`MOB-STUDENT-PROFILE` / `MOB-STUDENT-FORM` → `/(staff)/(tabs)/students`; `MOB-PAYMENT-FORM` / `MOB-RECEIPT` → `/(staff)/(tabs)/payments`; `MOB-TXN-FORM` → `/(staff)/(tabs)/money`; `MOB-GROUP-DETAIL` → `/(staff)/groups`; `MOB-SAFETY-DETAIL` → `/(staff)/safety`; `MOB-STAFF-DETAIL` → `/(staff)/staff`; `MOB-JOB` → `/(staff)/paperwork`; `MOB-GROUPS`, `MOB-SAFETY`, `MOB-STAFF`, `MOB-WA-STATUS`, `MOB-PAST-STUDENTS`, `MOB-JOBS` → `/(staff)/(tabs)/more`; `MOB-CLASS-TAP` → `/(instructor)/(tabs)` for instructor or `/(staff)/students/[id]` for staff; `MOB-ENROL` → `/(instructor)/(tabs)`). After a successful create/save that replaces a form screen (`MOB-STUDENT-FORM` add, `MOB-PAYMENT-FORM`, `MOB-JOB` add), `router.replace` removes the finished form from history. Bottom sheets (`Sheet`) close first on Android hardware Back via `onRequestClose`. Login, logout, branch-overview return, and `401` expiry clear the navigation stack (`dismissAll` when possible) and `replace` so Back after login never returns to `MOB-LOGIN`, and Back after logout never returns to a signed-in screen. What hardware Back does where there is no previous screen is the table below (D-122).

**Hardware Back, row by row (D-122).** The first row that fits is the one that applies. "Home" is the first tab of the role: `MOB-HOME` for staff and for a Super Admin inside a branch, `MOB-MY-STUDENTS` for an instructor, `MOB-VEHICLE-LOG` for the Vehicle In-charge.

| Where the person is | Hardware Back |
|---|---|
| The "Choose your own password" sheet is shown (D-121) | Nothing. The sheet stays |
| A sheet or dialog is open | It closes; nothing else happens |
| A half-filled form | It asks "Discard changes?" first (section 9) |
| An inner screen | The previous screen, or with no history the screen's logical parent, as above (D-114) |
| A main tab other than Home, with no tab history | The Home tab |
| Home, as a Super Admin who opened a branch | "Both branches" (`/(admin)/overview`). The chosen branch is cleared as "Switch branch" does |
| Home, as anyone else | The toast "Press Back again to exit". The app closes only on a second press within 2 seconds |
| `MOB-LOGIN`, and `MOB-ADMIN-OVERVIEW` | The same "Press Back again to exit" |

The app never closes on a single press. The last five rows are one pure function in `apps/mobile/src/lib/back-navigation.ts`: it takes the role, whether a branch is chosen, the current route, whether there is a screen to go back to and the time of the last Back press, and answers what to do. It has a test for every row (`T-APP-11`) and is wired once, not on each screen.

## 6. Screens

Texts in quotes are examples; final wording comes from `content-writer` and `packages/shared/src/errors.ts`. Motion IDs are defined in `08`.

### MOB-LOGIN
- **Purpose** Sign in with Google, or with a Gmail address or user ID and a password (D-115). **Roles** public.
- **Data** `EP-AUTH-01`, `EP-AUTH-07`, `EP-AUTH-04`.
- **Layout** `colors.black` background; roundel logo 120; "Pulikkal Motor" in Barlow Condensed 28; Google button 48 high, full width; then a divider "or"; field "Gmail or user ID" (no auto-capitals, no auto-correct); field "Password" (hidden text); primary button "Sign in", 48 high, full width; link "Forgot password?" → `MOB-FORGOT-PASSWORD`; help line "First time? Use the password the office gave you, or sign in with Google." (D-121); app version at the bottom. The screen scrolls and stays above the keyboard.
- **States** Button shows a spinner while signing in. Errors shown under the button by code: `NOT_REGISTERED`, `USER_INACTIVE`, `GOOGLE_TOKEN_INVALID`, `RATE_LIMITED`, and "No internet connection". A cancelled Google dialog shows nothing. `DEVELOPER_ERROR` (code `10`) and `PLAY_SERVICES_NOT_AVAILABLE` from the Google library show "Google sign-in is not set up for this build. Sign in with your Gmail and password." (D-117). Password form: an empty field shows "Enter your Gmail address or user ID." or "Enter your password." under it; `BAD_CREDENTIALS` and `ACCOUNT_LOCKED` show the server's message under the "Sign in" button and empty the password field; `USER_INACTIVE` and `RATE_LIMITED` as for Google.
- **Motion** `M-login-intro` in its Android form: the logo fades in once (`duration.slow`). No background animation.

### MOB-FORGOT-PASSWORD
- **Purpose** Ask for a link to set a new password (D-115). **Roles** public.
- **Data** `EP-AUTH-08`.
- **Layout** The background and logo of `MOB-LOGIN`; title "Forgot password"; field "Gmail or user ID"; primary button "Send reset link"; link "Back to sign in" → `MOB-LOGIN`; and the note, always visible: "No email? Ask the office to reset your password, or sign in with the Google button."
- **States** Empty field: "Enter your Gmail address or user ID." After sending, always, in place of the field and the button: "If this account exists, a link was sent to its Gmail. It works for 30 minutes." The link in the email opens the web page `/reset-password` in the phone's browser. Offline: the button is disabled (section 8).
- **Motion** None.

### MOB-HOME
- **Purpose** Today's picture for branch staff. **Roles** staff, super_admin.
- **Data** `EP-DASH-01` (current month), `EP-DASH-03`.
- **Layout** Header with branch name → alert strip (up to 3 alerts; "View all" opens a sheet with all of them) → four figure cards in a 2 × 2 grid: Fee income, Expenses, Net, Outstanding → collection gauge (`collection_ratio`) → quick actions: Add student, Record payment, Add expense → "Learner's tests" and "Driving tests" (`tests` of `EP-DASH-01`; BR-DSH-08, D-107): every student with that test from today to today + 7, whether or not a fee is due, under "Today", "Tomorrow" and "Next 7 days"; a heading with no student is left out, and a list with no student reads "No learner's tests in the next 7 days." or "No driving tests in the next 7 days." Row: name, code and, under "Next 7 days", the date; in "Driving tests" a row whose balance is above 0 adds the balance in `colors.red` and the button "Remind", and a row with no balance has neither → Recent activity (first 5 of `activity`).
- **Actions**

| Action | Goes to / endpoint | Feedback |
|---|---|---|
| Pull down | Refetch both | Spinner |
| Tap an alert | `TEST_SOON_DUE` → `MOB-DUES`; `WA_INVALID_NUMBERS` → `MOB-STUDENTS` with that filter (`NO_INSTRUCTOR` is removed, D-136); `STUDENTS_TO_APPROVE` (D-136) → the "To approve" list of the dashboard (`09` SCR-DASH); `TEST_FAILED`, `TEST_PASSED` → `MOB-STUDENTS` with `stage` = `test_failed` or `test_passed` (D-116); `LICENCE_ISSUED_RECENT` → `MOB-PAST-STUDENTS` (D-116); any other `WA_…` → `MOB-WA-STATUS`; `STUDENT_NO_GROUP`, `GROUP_TO_ADD`, `GROUP_WRONG_GENDER` (D-129) → `MOB-GROUPS`; any other alert shows its message only | — |
| Record payment | Student search (`EP-DASH-04`) → `MOB-PAYMENT-FORM` | — |
| Tap a row of a test list | `MOB-STUDENT-PROFILE` | — |
| Remind (a Driving tests row with a balance) | `EP-PAY-07` (key) | The toasts of "Send balance reminder" on `MOB-STUDENT-PROFILE` |
- **States** Loading: `M-skeleton` cards. Error: message with Retry. No alerts: the strip is hidden.
- **Motion** `M-count-up` on the four figures and `M-gauge-sweep` on the gauge, once per screen load, not on refetch.

### MOB-ADMIN-OVERVIEW
- **Purpose** Both branches side by side. **Roles** super_admin.
- **Data** `EP-ADM-07` (`month`); `EP-AUTH-04` (`username`, `has_password`) for the More area.
- **Layout** Month stepper → combined card (fee income, expenses, net, outstanding) → one card per branch (same four figures, active students, number of alerts) → WhatsApp card per sender (label, status, sent today of daily limit) → "Cancelled payments this month" (count and amount) → the More area (D-121).
- **More area (D-121)** The Super Admin has no tabs before a branch is opened, so the overview carries what `MOB-MORE` gives the other roles for their own account: "Password" and "User ID" with their sheets, the "Notifications" row (D-119), the version card with "Check for update" (D-118), and Sign out. They are the same components as on `MOB-MORE`, not copies, with the same texts, calls and hidden states (no "Notifications" row and no update rows without `EAS_PROJECT_ID` or in mock mode). Nothing about users, branches or settings is added: those stay web only (section 1).
- **Actions** Tap a branch card: set the current branch, open the staff tabs. Pull down: refetch. Sender management is web only. The More area: as on `MOB-MORE`.
- **States** Skeleton; error with Retry (the overview arrives as one answer, so it loads or fails as a whole).
- **Motion** `M-count-up` once per load; `M-list-stagger` on the cards.

### MOB-MY-STUDENTS
- **Purpose** The instructor's list: every current student of the branch (D-136). The most used screen: it must open in under 2 seconds and reach a +1 in two taps. **Roles** instructor.
- **Data** `EP-DASH-02` (stats, `items: StudentLite[]` and `pending: PendingStudentLite[]`). The only money in it is each student's `balance_paise`, `extra_class_fee_paise` (D-073) and `pending_collection_paise` (D-133), and the money the instructor took with a waiting student (D-136). The instructor's permissions: `instructor` of `EP-AUTH-04` (BR-STU-18).
- **Layout** Title "Students" with, at the right, the button "Add student" when `add_students` has a type (D-094; opens `MOB-ENROL`) → "Waiting for approval" (D-136; only while `pending` has items): the students this instructor added that wait, with the name, type, licence class, the date sent and "₹2,000 taken" when they took money, and no button → four small stats (students, marked today, this month, almost done) → "Learner's tests" and "Driving tests" (D-107), built on the phone from `items`: the current students whose `learners_test_date` (with no `learners_passed_on`) or `test_date` is from today to today + 7, under the headings of `MOB-HOME`, with the name, the code and the date and no amount or button; a list with no student is not shown → search field → list. Row (72 high): ring 44 showing `completed/total`, name (16, weight 600), code, licence class and, for a type with a licence, the stage by its name from `STAGE_LABELS` ("PLK-00042 · LMV · Learner's passed"; 13, `colors.textMuted`; D-116), progress label (BR-CLS-09), "Balance ₹5,000" (13, `colors.red`) when the balance is above 0, chevron. Order: not completed first, then by name.
- **Actions**

| Action | Does | Feedback |
|---|---|---|
| Type in search | Filters the loaded list by name, code or phone, in memory | Instant |
| Pull down | Refetch `EP-DASH-02` | Spinner |
| Tap a row, or a row of a test list | Open `MOB-CLASS-TAP` | `M-press` |
- **States** Loading: 6 `M-skeleton` rows. Empty: "No current students in this branch yet." (D-136). Search with no match: "No student matches". Error: Retry. A Licence Only student's row has no ring (its `classes` is null).
- **Motion** `M-list-stagger` on first load; `M-ring-draw` on visible rings.

### MOB-CLASS-TAP
- **Purpose** Add or reduce one class for one student. For an instructor it is the whole student view of D-116: classes, payment and the next step of the licence (D-092), with a fee and extra classes when their switches are on (D-073, D-093). **Roles** instructor (current students of the branch, D-136), staff, super_admin.
- **Data** `EP-STU-03`, `EP-CLS-01`; the UPI QR: `EP-SET-01` (`payment_qr`) and `EP-SET-03`. The fee per class (D-081): for an instructor, `extra_class_fee_paise` of the `StudentLite` (`EP-STU-03`); for staff and the Super Admin, `extra_class_fee_paise` of the student's licence class in `EP-SET-01` (`licence_classes`). The app never sends `fee_per_class_paise`, so the server uses the licence class's fee (`05` section 9, EP-CLS-03). After a save, every figure shown comes from the answer or from the refetch of the student.
- **Layout** (D-116; the pattern of `07` section 5.7) Header: name, code and, for a type with a licence, the stage; call and WhatsApp icon buttons (44). Then three cards, one under the other, each with one main button:
  - **Classes** card: ring 200 with "12 / 25" in Barlow Condensed 48 → "48 h done · 13 classes left" → progress label → date choice: chips "Today" and "Yesterday" for an instructor, a date field from the enrolment date to today for staff (BR-CLS-02) → main button "+1 class": full width, at least 64 high, `colors.red`; when the course is completed, "Add extra classes" takes its place with the same size and colour → a row of two outline buttons, 48 high: "−1" and "Add extra classes" (hidden while it stands in the +1 place, and for an instructor when `add_extra_classes` is off).
  - **Payment** card (instructor only; staff use `MOB-STUDENT-PROFILE`): "Balance ₹5,000", or "Fully paid" → main button "Take payment" (full width, 48 high; hidden when the balance minus `pending_collection_paise` is 0 or `collect_fees` is off). While `pending_collection_paise` is above 0 the card shows a badge "Pending approval" and the line "₹2,000 sent for approval" (D-133); the balance shown does not yet include it. An instructor without `collect_fees` sees the balance only.
  - **Licence** card (instructor only, for a type with a licence; not drawn for Learning): `StepBar`, the licence step bar of five steps with its caption → the next-step button or buttons of `nextLicenceSteps(student, 'instructor')` (`04` section 1): full width, 48 high; after a scheduled test "Test passed" (red) over "Test failed" (outline). When the step is blocked for want of the application number: no step button, and the lines "Needs the application number." and "Ask the office to add the application number."
  - "More" (outline, 48 high; instructor, for a type with a licence) opens a sheet with "Go back one step" (hidden at Enrolled) and "Change step by hand".
  - Then the history list (date, kind, who, note, count after). There is no "Update progress" button (D-116).
- **Actions**

| Action | Endpoint | Request | Feedback |
|---|---|---|---|
| +1 class | `EP-CLS-02` | `{ action: "complete", class_date }` + `Idempotency-Key` | Button disabled with a spinner until the answer. On 200: `M-class-tick` with its haptic (`08`, section 8), toast "Class 13 of 25 saved", new history row |
| Same-day confirmation | `EP-CLS-02` again | Same body plus `confirm: ["SAME_DAY_CLASS"]`, with a new key | Sheet: "A class is already marked for this date. Add another?" with "Go back" and "Continue anyway" (BR-CLS-07) |
| −1 | `EP-CLS-02` | `{ action: "reduce", note }` + key, kept for the same note until a definite answer, also across closing and reopening (D-084) | Sheet with a reason field; its button "Reduce" is enabled at 5 characters (BR-CLS-04). On 200: ring steps back, toast "Reduced to 11 of 25" |
| Answer has `completed_course: true` | — | — | `M-course-complete`, success haptic, banner "Course completed" (BR-CLS-10) |
| Take payment (instructor) | `EP-PAY-09` | `{ amount_paise, method: "cash" \| "upi", reference? }` + one key for the same amount, method and reference, kept until a definite answer, also when the sheet is closed and opened again (D-084) | Sheet "Take payment from Rahul": balance (and "₹2,000 already sent for approval" when there is one), amount (number keypad) with the chip "Full balance" (= the balance minus what is already sent), Cash · UPI; with UPI the branch QR picture (240 wide, "Scan to pay") when one is set, nothing when none is set, and an optional UPI reference; button "Send ₹2,000 for approval", 56 high. On 200 (D-133): success haptic, toast "Sent for approval. ₹2,000 from Rahul will count when the office approves it."; the card shows "Pending approval"; no receipt number, because nothing is recorded yet (BR-FEE-15). `AMOUNT_EXCEEDS_BALANCE` → "This is more than Rahul still owes, counting what is already sent for approval." |
| Add extra classes | `EP-CLS-03` | `{ count }` + one key for the same count, kept until a definite answer, also when the sheet is closed and opened again (D-084) | Sheet "Extra classes for Rahul": a stepper from 1 to 20 (default 1) and the line "₹500 per class · ₹500 added to the fee · new total 26"; button "Add classes". On 200: the ring's total updates, toast "1 extra class added" (BR-CLS-11). The fee per class is never typed on Android |
| Next step (instructor) | `EP-STU-18` | `{ stage }` for "Learner's test applied", "Test passed" and "Test failed", which ask nothing and save on the tap; `{ stage: "learners_passed", passed_on }` after a sheet with "Date passed" (default today); `{ stage: "test_scheduled", test_date }` after a sheet with "Test date", for "Set driving test date" and "Set new test date". One key for the same body, kept until a definite answer (D-084) | The sheets' button is "Save step". The pass does not touch groups (D-113). Soft rule `TEST_BEFORE_30_DAYS` → confirm sheet. On 200: toast "{button label} saved for {name}." ("Learner's test passed saved for Rahul.") with "Undo", for 10 s; the bar and the button move on |
| Licence issued (instructor, at Test passed) | `EP-STU-18` | `{ stage: "licence_issued", licence_no?, licence_issued_on? }` (key) | Sheet with "Licence number" (optional) and "Licence issued on" (default today), button "Save step"; then a confirm sheet "Mark the licence as issued? {name} will leave your list. This cannot be undone here." with "Go back" and "Mark as issued". On 200: toast "Licence issued saved for {name}." with no "Undo"; `past` is true, so back to the list |
| Undo (on the toast; instructor) | `EP-STU-18` | `{ stage }` with the stage the student had before the step (`04` section 1, item 4; a new key) | Toast "Undone." If the call fails, the error is shown and the student is read again; the app never says "Undone." for a call that failed |
| Go back one step (More; instructor) | `EP-STU-18` | The same call as Undo | Confirm sheet "Move {name} back to {earlier stage label}?" with "Go back" and "Move back". Toast "Undone." |
| Change step by hand (More; instructor) | `EP-STU-18` | `{ stage, passed_on?, test_date?, licence_no?, licence_issued_on? }` + one key for the same body, kept until a definite answer (D-084) | The sheet that "Update progress" opened before D-116, titled "Change step by hand": the seven stages as a list of radio rows (names of `STAGE_LABELS`); "Learner's passed" asks "Date passed" (default today). The test stage asks "Test date" (optional), "Licence issued" "Licence number" (optional) and "Licence issued on" (default today) with the note "Rahul will leave your list." and the confirm of the row "Licence issued" above. Button "Save step". Soft rule `TEST_BEFORE_30_DAYS` → confirm sheet. On 200: toast "Stage changed to {label}." and the sheet closes. When `past` is true, back to the list |
| Call / WhatsApp | `tel:` and `https://wa.me/91…` links | — | Opens the phone or WhatsApp |
- **States** "+1 class" is disabled when `completed_classes` = `total_classes`, while a request is pending, and while offline. "−1" is disabled at 0. "Take payment", "Add extra classes" and the licence step buttons are disabled while offline and while their request is pending. `AMOUNT_EXCEEDS_BALANCE`: refetch the balance and show the server message. `CLASS_COUNT_OUT_OF_RANGE`: refetch and show the server message. `FORBIDDEN` (the student was archived or has finished, D-136): back to the list with "This student is no longer in the current list." `FORBIDDEN` on Take payment or Add extra classes (the switch was turned off): toast "You are not allowed to do this. Ask the office.", `EP-AUTH-04` is read again and the control disappears. `APP_NO_REQUIRED` on a licence step (a stage of Learner's passed or later, or a test date, for a student with no application number; D-105): nothing is saved, the Licence card shows its blocked lines, and an open sheet stays open with the warning banner "Ask the office to add the application number." `STUDENT_ARCHIVED`: buttons disabled with a note.
- **Validation** Reason trimmed, 5 to 200 characters. Date limited by the control.
- **Motion** `M-press` on both buttons; `M-class-tick`; `M-course-complete`; `M-sheet`; `M-toast`.

### MOB-STUDENTS
- **Purpose** Find a student. **Roles** staff, super_admin.
- **Data** `EP-STU-01` with `q`, `category`, `past=no`, `payment`, `group_id`, `wa`, `stage`, `limit=50`, `cursor` (no `instructor_id` since D-136). `stage` is set only when the screen is opened from the alert `TEST_FAILED` or `TEST_PASSED` (D-116); it shows as one more chip, "Test failed" or "Test passed", which is cleared by tapping it.
- **Layout** Search field → chips: All, Learning + Licence, Learning, Licence Only, Balance due → list. Row (72): initials avatar 40, name, code and licence class, L-plate badge for the two types with classes, and the black licence-card badge for Licence Only (the licence variant of CMP-LPlate, `07` section 4, `09` Student marker); right side: balance in `colors.red`, or "Paid" in `colors.successText`; rows of a type with classes add a ring 28. Round "+" button (56) bottom right → `MOB-STUDENT-FORM`.
- **Actions** Search (300 ms after typing stops); chip filters; scroll to load the next page; pull down to refetch; tap → `MOB-STUDENT-PROFILE`.
- **States** Skeleton rows; "No students yet. Tap + to add the first one."; "No student matches"; error with Retry. A warning dot marks `wa_invalid`.
- **Motion** `M-list-stagger` on first page only.

### MOB-STUDENT-PROFILE
- **Purpose** Everything about one student, and the actions on them. **Roles** staff, super_admin.
- **Data** `EP-STU-03`; tabs: `EP-PAY-01` with `student_id` and `opening=yes`, `EP-CLS-01`.
- **Layout** (D-116; the pattern of `07` section 5.7) Header card (name, code, type badge, stage for a type with a licence, "Past" badge, call and WhatsApp icons) → three cards, one under the other, each with one main button, 48 high and full width:
  - **Classes** (a type with classes; not drawn for Licence Only): ring 64 and "12 of 25", "48 h done · 13 classes left" → "+1 class" (red; it sends today) → a row of two outline buttons: "−1" and "Add extra classes". When the course is complete, "Add extra classes" is the main button. Tapping the ring opens `MOB-CLASS-TAP`, where another date is chosen and the history is read.
  - **Payment**: "Balance ₹2,500", or "Fully paid"; with a discount, the lines "Standard fee ₹9,500" and "Discount ₹500 · reason"; fee to pay, paid and the status label (BR-FEE-08) → "Take payment" (red) → "Send reminder" (outline; hidden when the balance is 0).
  - **Licence** (a type with a licence; not drawn for Learning): `StepBar` with its caption → the next-step button or buttons of `nextLicenceSteps(student, 'staff')` (`04` section 1); after a scheduled test "Test passed" (red) over "Test failed" (outline). When the step is blocked for want of the application number: no step button, the line "Needs the application number." and the outline button "Add application number" (→ `MOB-STUDENT-FORM`). After Licence issued: the bar full and "Licence issued on {date}."
  - "More" (outline, full width) opens a sheet: "Edit details" · "Give discount" · "Change a test date" (for a type with a licence: "Learner's test date", only while no pass date is recorded, and "Driving test date") · "Go back one step" (a type with a licence; hidden at Enrolled) · "Change step by hand" (a type with a licence) · "Archive" (D-120; in the danger colour) · "Delete student" (D-120; the last item, in the danger colour). For an archived student the sheet holds only "Restore" and "Delete student". Refund and "Do not message" are not on Android, as before. D-116 added no action to the Android app; Archive, Restore and "Delete student" came with D-120.
  - Then details (licence class, enrolled, learner's test date, learner's test passed on, test date, licence number and date when issued, group, Road Safety status BR-SAF-08; no instructor since D-136) → tabs Payments · Classes. The stack of full-width action buttons that stood here before D-116 is gone.
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| Take payment (Payment card) | → `MOB-PAYMENT-FORM` | — |
| +1 class, −1, Add extra classes (Classes card) | `EP-CLS-02`, `EP-CLS-03`, as on `MOB-CLASS-TAP` for staff; "+1 class" sends `class_date` today | The sheets, toasts and motion of `MOB-CLASS-TAP` |
| Give discount (More) | `EP-STU-17` `{ discount_paise, reason }` (key) | Sheet "Discount for Rahul": "Fee before discount ₹9,500", "Paid ₹3,000", the discount (number keypad; 0 removes it), the reason once it is above 0, the line "Fee to pay ₹9,000"; button "Save discount". Toast "Discount saved". `FEE_BELOW_PAID` → the text of `09` SCR-STUDENT-FORM under the field |
| Send reminder (Payment card) | `EP-PAY-07` (key) | Toast by result: queued, `already_today`, `off`, `no_sender`, `blocked`, `invalid_number`. Hidden when the balance is 0 |
| Next step (Licence card) | By the step (`04` section 1): "Learner's test applied" → `EP-STU-21` `{ student_ids: [id], learners_test_date }` (key) after a date sheet (D-106); "Learner's test passed" → `EP-STU-07` `{ student_ids: [id], passed_on }` (key) after a sheet with a date (default today); "Set driving test date" and "Set new test date" → `EP-STU-08` `{ student_ids: [id], test_date }` (key) after a date sheet; "Test passed" and "Test failed" → `EP-STU-04` `{ stage }` on the tap; "Licence issued" → `EP-STU-04` `{ stage, licence_no, licence_issued_on }` after a sheet with the licence number (optional) and the date (default today; D-091) | The sheets' button is "Save step". Soft rule `TEST_BEFORE_30_DAYS` → confirm sheet. On 200: toast "{button label} saved for {name}." ("Learner's test passed saved for Rahul.") with "Undo", for 10 s; the bar, the stage and the button move on. The pass does not place anyone in a group (D-113). A student skipped with `no_app_no`, or `APP_NO_REQUIRED` (D-105): nothing is saved, toast "Add the application number first. Use Edit details.", and the card shows its blocked state |
| Undo (on the toast) | The calls of `04` section 1, item 4: `EP-STU-21` or `EP-STU-08` with `null`, `EP-STU-04` with the earlier `stage` and the cleared date | Toast "Undone." If a call fails, the error is shown and the student is read again; the app never says "Undone." for a call that failed |
| Go back one step (More) | The same calls as Undo | Confirm sheet "Move {name} back to {earlier stage label}?" with "Go back" and "Move back". Toast "Undone." |
| Change a test date (More) | "Learner's test date" → `EP-STU-21`; "Driving test date" → `EP-STU-08` | The date sheets of the next step, which here also offer to clear the date. Toast "Learner's test date saved" or "Test date saved". Soft rule `TEST_BEFORE_30_DAYS` → confirm sheet. `no_app_no`: the toast of the next step |
| Change step by hand (More) | `EP-STU-04` `{ stage }`; choosing Licence issued also asks the licence number and date (D-091); choosing Learner's passed for a student with no pass date asks the pass date and sends `EP-STU-07` instead | The picker sheet that "Change stage" opened before D-116, with the button "Save step"; toast "Stage changed to {label}." `APP_NO_REQUIRED` → toast with the text of `09` SCR-STUDENT-FORM |
| Add application number (Licence card, when blocked) | → `MOB-STUDENT-FORM` (edit) | — |
| Edit details (More) | → `MOB-STUDENT-FORM` (edit) | — |
| Tap a payment | → `MOB-RECEIPT` | — |
| Archive (More; an active student; D-120) | `EP-STU-05` `{ reason }` | Sheet "Archive this student?" with the text of the web's dialog, "Archived students get no messages and cannot take payments or classes.", the field "Reason" (5 to 200 characters) and the buttons "Archive" (danger) and "Go back". Toast "Archived."; the screen shows the archived state |
| Restore (More; an archived student; D-120) | `EP-STU-06` | Saved on the tap. Toast "Restored."; the cards get their buttons back |
| Delete student (More; active, archived and past students; D-120) | `EP-STU-22` `{ reason, code }`, both trimmed; no key (the endpoint is not Idem) | Sheet "Delete {name}?" with the text "This deletes {name} ({code}) for good: {paid} paid, {done} classes, messages and group place. It cannot be undone, and totals and reports for past months will change." (`{paid}` as money, "₹2,500"; one class reads "1 class"; "{done} classes," is left out for a Licence Only student; the text comes from `studentDeleteText` of `packages/shared`, the same on the web); the fields "Reason" (5 to 200 characters) and "Type {code} to confirm" (no auto-correct, capitals); the buttons "Delete student" (danger; disabled until `canConfirmStudentDelete(student.code, typed, reason)` of `packages/shared` is true, and while offline) and "Go back". On 204: toast "Deleted {name}." and the screen is replaced (D-114) by `MOB-PAST-STUDENTS` when the student was a past student, else by `MOB-STUDENTS`, so Back does not return to the deleted profile; the student lists, dues and the home figures are read again. `VALIDATION` on `code` → "The code does not match." under the second field; `CASH_NOT_HANDED_OVER` → its message, "An instructor still holds cash from this student. Record the hand-over first."; `COLLECTION_PENDING` (D-133) → "A collection for this student is waiting for approval. Approve or reject it first."; `NOT_FOUND` (someone else deleted the student) → toast "This record no longer exists." and the same list, as on the web; any other error → section 9, and the sheet stays open |
- **States** Skeleton; `NOT_FOUND` → "Student not found" with Back. Archived student: grey banner "Archived"; the three cards show their facts with no buttons, and "More" holds only "Restore" and "Delete student" (D-120).
- **Motion** `M-ring-draw`; `M-count-up` on the balance once per load.

### MOB-STUDENT-FORM
- **Purpose** Add a student, or edit basic details. **Roles** staff, super_admin.
- **Data** `EP-SET-01` (`licence_classes`, `class_defaults`), `EP-STU-02` (add), `EP-STU-04` (edit).
- **Layout (add)** Type first: three radio cards stacked, "Learning + Licence" (chosen when the screen opens, D-090), "Learning" and "Licence Only", then name → WhatsApp number (number keypad) → gender (Male / Female) → date of birth (required, D-105) → licence class → enrolment date (default today) → the line "Standard fee ₹9,500" (not typed, D-095) → "Discount" (optional, from 0 up to the standard fee) with a required reason once it is above 0 → the line "Fee to pay ₹9,000" → "Amount paid now" with method and reference (optional) → "More details": other phone, address, application number (optional here; needed before the tests, BR-STU-20), notes. No instructor (D-136). Save button fixed at the bottom, 48 high.
- **Layout (edit)** Name, phones, gender, date of birth, address, licence class, application number, notes (BR-STU-07; no instructor since D-136). There is no stage picker (D-116): the stage is moved from the Licence card of `MOB-STUDENT-PROFILE`, and by hand from "More" there. Fee, class totals, type, discount (the profile has "Give discount") and "Do not message" are web only. For a student whose stage is Licence issued, "Licence number" and "Licence issued on" are shown, so that they can be added or corrected (D-091). The date of birth is not required here: a student who has none is saved without it, and once it is filled it cannot be emptied (D-105).
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| Save (add) | `EP-STU-02` (key; no fee is sent, with `discount_paise` and `discount_reason` when a discount is given) | On 200: toast "Student added" plus the message result; then the group sentence of `09` SCR-STUDENTS ("The group at enrolment", D-113): as a toast for a step that needs nothing, as a warning banner on the profile for `limit_reached`, `needs_staff` and an unplaced student; go to `MOB-STUDENT-PROFILE` |
| Duplicate number | `EP-STU-02` again with `confirm: ["DUPLICATE_PHONE"]` | Sheet listing the students who share the number (from `error.confirm[0].data`), with "Go back" and "Continue anyway" |
| Save (edit) | `EP-STU-04` | Toast "Saved"; back to the profile |
- **Validation** Same Zod schema as the API. Shown under each field: name 2 to 80 characters; phone must be a 10-digit Indian mobile (BR-STU-03); date of birth required when adding ("Enter the date of birth."); enrolment date not after today; discount from ₹0 to the standard fee; amount paid now from ₹1 to the fee to pay. The upper limit is checked with `exceedsPaise` from `packages/shared` (D-078, D-088); the server's `AMOUNT_EXCEEDS_BALANCE` stays the final check. A student whose type has classes cannot pick a class whose fee for that type is 0 (those classes are hidden). Server `fields` errors are placed on the same fields.
- **Motion** `M-press`; `M-sheet`.

### MOB-ENROL
- **Purpose** An instructor adds a student with the office's form, without a discount, and records the money taken now; the student waits for the office's approval (D-094, D-136, BR-STU-19). **Roles** instructor, with at least one type in `add_students` (on by default).
- **Data** `EP-SET-01` (`enrol_options`: licence classes, types and standard fees), `EP-STU-19`, the UPI QR as in `MOB-CLASS-TAP`.
- **Layout** Type (radio rows of the allowed types, in the order Learning + Licence, Learning, Licence Only; the first is chosen) → name → WhatsApp number → gender → date of birth (required, D-105) → licence class (the classes offered for the type) → enrolment date (default today) → the line "Fee ₹9,500" and "The office may give a discount when it approves." → "Amount taken now" (optional, from ₹1 to the fee) → when an amount is typed: Cash · UPI (with the QR picture when one is set) and an optional reference → "More details": other phone, address, application number (optional), notes ("Only the office reads this.") → "Send for approval" fixed at the bottom, 56 high.
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| Send for approval | `EP-STU-19` `{ category, name, whatsapp, gender, dob, licence_class, enrol_date, alt_phone?, address?, licence_app_no?, notes?, payment? }` + one key for the same body, kept until a definite answer, also across closing and reopening (D-084) | On 200: success haptic, toast "Rahul sent for approval. The office will check and add them." and, with a payment, "₹2,000 waits for approval too."; no code and no group sentence (D-136: no student exists until approval); back to the list, where Rahul shows under "Waiting for approval" |
- **States** `FORBIDDEN` (the switch was turned off): toast "You are not allowed to do this. Ask the office.", `EP-AUTH-04` is read again and the button disappears. `AMOUNT_EXCEEDS_BALANCE`: the server message. There is no duplicate-number sheet: the office checks the number when it approves (D-136).
- **Validation** The texts of `MOB-STUDENT-FORM`; amount taken now from ₹1 to the fee (`exceedsPaise` of `packages/shared`, D-078).
- **Motion** `M-press`; `M-sheet`; `M-success-check`.

### MOB-PAST-STUDENTS
- **Purpose** Find a finished student years later by licence number, joining date, instructor and other filters (BR-STU-16, D-091). **Roles** staff, super_admin. An instructor never sees it.
- **Data** `EP-STU-16`, `EP-STU-01` with `past=yes`, `q`, `instructor_id`, `category`, `licence_class`, `gender`, `enrol_from`, `enrol_to`, `licence_from`, `licence_to`, `limit=50`, `cursor`.
- **Layout** Search field ("Name, phone, code or licence number") → folder chips scrolling sideways: All, one for each instructor with its count, No instructor → a "Filters" button with a count badge, opening a sheet (type, licence class, gender, joined from and to, licence issued from and to; "Clear") → list. Row (72): initials avatar 40, name, code, "Licence {licence_no}" or "No licence number", "Issued {date} · Joined {date}", instructor name, the balance in `colors.red` when above 0, chevron. Tapping opens `MOB-STUDENT-PROFILE`.
- **Actions** Search (300 ms after typing stops); folder chips; filters; scroll to load the next page; pull down to refetch.
- **States** Skeleton rows; "No past students yet."; "No past student matches"; error with Retry.
- **Motion** `M-list-stagger` on the first page only.

### MOB-PAYMENT-FORM
- **Purpose** Record one payment in under 15 seconds. **Roles** staff, super_admin.
- **Data** `EP-STU-03` (for the balance), `EP-PAY-02`; the UPI QR: `EP-SET-01` (`payment_qr`) and `EP-SET-03`.
- **Layout** Student name and code → "Balance ₹5,000" in Barlow Condensed 32 → amount field (number keypad, 32) with chips "Full balance" and "Half" → method: Cash · UPI · Bank · Other → with UPI and a QR set (BR-FEE-16), the QR picture 240 wide with "Scan to pay"; nothing when none is set → reference (shown for UPI and Bank) → date (default today) → note → button "Save ₹3,000", 56 high.
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| Save | `EP-PAY-02` `{ amount_paise, method, reference?, note?, paid_on }` (key) | Button disabled with spinner. On 200: `M-payment-saved`, success haptic, open `MOB-RECEIPT` |
- **Validation** Amount from ₹1 to the balance; two decimals at most; converted to paise with `toPaise` from `packages/shared`. Date not after today and not before the enrolment date; more than 3 days back needs a note (BR-FEE-02).
- **States** `AMOUNT_EXCEEDS_BALANCE`: refetch the balance and show the message. `BACKDATE_NOTE_REQUIRED`: focus the note. `STUDENT_ARCHIVED`: message and Back.
- **Motion** `M-press`; `M-payment-saved`.

### MOB-RECEIPT
- **Purpose** Show, share, print or cancel one payment. **Roles** staff, super_admin.
- **Data** `EP-PAY-04`.
- **Layout** Receipt card: branch name, address, phone; receipt number; date; student code and name; licence class; amount (Barlow Condensed 36); method and reference; total fee, paid so far, balance; "Recorded by". A cancelled payment shows a red "CANCELLED" band with the reason. Below: one line "WhatsApp: message queued" (or the other results) → buttons Share · Print · Done. Menu: Cancel payment.
- **Actions**

| Action | Does | Feedback |
|---|---|---|
| Share | `receipt.ts` builds the receipt HTML → `expo-print` makes a PDF file → `expo-sharing` opens the share sheet | Spinner on the button |
| Print | `expo-print` print dialog with the same HTML | — |
| Cancel payment | Sheet with a reason (5 characters or more) → `EP-PAY-05` | Card shows CANCELLED; toast with the message result |
- **States** `ALREADY_VOIDED`, `VOID_WOULD_GO_NEGATIVE`: show the server message.
- **Motion** `M-success-check` when opened straight after saving.

### MOB-DUES
- **Purpose** The Payments tab: who owes, and what came in. **Roles** staff, super_admin.
- **Data** Segment "Dues": `EP-PAY-06`. Segment "Received": `EP-PAY-01` (`from` = first of this month, `to` = today, changeable).
- **Layout (Dues)** Totals: students and outstanding amount → button "Remind all" → list ordered as BR-FEE-14. Row: name, code, balance in red; test date with an amber "Test in 3 days" (`test_soon`) or red "Test date passed" (`overdue`); "Reminded 18 Dec 2026" when set; buttons Remind and Pay.
- **Layout (Received)** Totals from `totals` → a card "To approve" (`EP-PAY-13`, only while it has items; D-133): one row for each waiting request, oldest first: student name and code, "Collected by {instructor}", amount, method and reference, the student's balance, and the buttons "Approve" and "Reject" → list of payments; a cancelled one with its amount struck through; refunds marked "Refund". Button "Record payment" → student search → `MOB-PAYMENT-FORM`.
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| Approve (To approve row) | `EP-PAY-14` (key) | Sheet "Approve ₹2,000 from Rahul?" with the text of the web's dialog (`09` SCR-PAYMENTS); on 200 toast "Approved. Receipt {receipt_no}." and the row leaves; `AMOUNT_EXCEEDS_BALANCE`, `WRONG_STATUS` and `STUDENT_ARCHIVED` with the texts of the web |
| Reject (To approve row) | `EP-PAY-15` `{ reason }` (key) | Sheet "Reject ₹2,000 from Rahul?" with a Reason field (5 to 200 characters); on 200 toast "Rejected." |
| Remind (one row) | `EP-PAY-07` (key) | Toast by result |
| Remind all, step 1 | `EP-PAY-08` `{ scope: "all", dry_run: true }` | Sheet: "42 students. About 1 h 30 min, finishing 12:10 pm. 3 left out" with the reasons (BR-WA-38) |
| Remind all, step 2 | `EP-PAY-08` `{ scope: "all", dry_run: false }` (new key) | Toast "42 reminders queued" |
| Pay | → `MOB-PAYMENT-FORM` | — |
| Tap a received payment | → `MOB-RECEIPT` | — |
- **States** Empty dues: "No pending fees". An estimate of `minutes` = −1 shows "Sending is paused".
- **Motion** `M-list-stagger` first load; `M-sheet`.

### MOB-MONEY
- **Purpose** Expenses and other income of the month, and the month's vehicle log (D-110). **Roles** staff, super_admin.
- **Data** `EP-TXN-01` (`from`, `to` of the chosen month, `type`, `category_id`), `EP-TXN-05`. Vehicle log view: `EP-VEH-02` (`from`, `to` of the month).
- **Layout** Month stepper → totals: Expenses, Other income → chips: All, Expenses, Income, Petrol, Vehicle log → list. Row: category, note, date, amount, a clip icon when a bill is attached. Round "+" button → `MOB-TXN-FORM`.
- **Linked rows** (BR-VEH-07, BR-JOB-06) A row whose `link` is set shows a "Vehicle log" or "Paperwork" badge, and its sheet has no "Cancel entry": the line "Cancel it from the vehicle log" or "Cancel it from the paperwork job" stands in its place.
- **Vehicle log view** (the chip "Vehicle log") The totals become Km run, Fuel, Other expenses, Total and Cost per km (`totals`). Under them two cards, "By vehicle" (`by_vehicle`) and "Driver expense" (`by_driver`), one line for each with km and total. Then the entries: vehicle, date, driver, "45,280 to 45,330 km", fuel and litres, other expenses, total. The round "+" button is hidden: only the in-charge adds an entry. Tap an entry: sheet with every field and "Cancel entry" (reason → `EP-VEH-04`; `ALREADY_VOIDED` shows its message). Empty: "No vehicle log entries this month".
- **Actions** Tap a row: sheet with every field, the bill image (`EP-FILE-02`), and "Cancel entry" (reason → `EP-TXN-04`). Editing is web only.
- **States** Empty: "No entries this month". Cancelled entries are hidden (the web list can show them).
- **Motion** `M-count-up` on totals once per load.

### MOB-TXN-FORM
- **Purpose** Enter an expense, a petrol bill or other income, with a photo. **Roles** staff, super_admin.
- **Data** `EP-TXN-05` (active categories), `EP-TXN-08` (vehicles), `EP-FILE-01`, `EP-TXN-02`.
- **Layout** Type: Expense · Other income → category chips (the Salary and Paperwork categories are not offered, BR-TXN-03) → amount → date (default today) → method → note → bill photo: "Take photo" / "Choose photo". Petrol adds: vehicle number (known vehicles as chips, or type a new one), litres, odometer (optional), station (optional).
- **Actions**

| Step | Endpoint | Feedback |
|---|---|---|
| Photo chosen | Compress (section 7) | Thumbnail with a remove button |
| Save, with photo | `EP-FILE-01` (`purpose: bill`), then `EP-TXN-02` with `bill_key` (key) | "Uploading photo…" then "Saved" |
| Save, no photo | `EP-TXN-02` (key) | "Saved" |
| Odometer lower than last reading | `EP-TXN-02` again with `confirm: ["ODOMETER_LOWER"]` | Confirm sheet |
- **Validation** Amount above 0; date not after today; petrol needs a vehicle number (4 to 12 letters and digits, stored upper case without spaces) and litres above 0 (BR-TXN-02). Litres are sent as `litres_milli` = litres × 1000.
- **States** Photo upload failed: "Photo could not be uploaded" with Retry and "Save without photo". Nothing is saved until the user chooses. `FILE_TOO_LARGE`, `FILE_TYPE`: show the message.
- **Motion** `M-success-check` on save.

### MOB-STAFF
- **Purpose** See and pay salaries. **Roles** staff, super_admin.
- **Data** `EP-STF-08` (`month`), `EP-STF-05` (one staff member, `year`), `EP-STF-07`.
- **Layout** Month stepper → totals: payable, paid, pending → rows: name, designation, pending amount. Detail: for an instructor, a card "What {name} may do" with five switches (D-093): "Take fees", "Add extra classes", and "Add students" with "Learning + Licence", "Learning", "Licence Only"; for a new instructor all but "Add extra classes" are on (D-136) (the Super Admin changes them with `EP-STF-04`, `permissions`; staff see "On" / "Off"); then months of the year with payable, paid, pending, bonus and the payments under each. Button "Pay".
- **Actions** Pay: sheet with kind (Salary · Advance · Bonus), month (default current), amount (default the pending amount for Salary), method, date, note → `EP-STF-07` (key). Soft rules `SALARY_EXCEEDS_PAYABLE` and `STAFF_INACTIVE` → confirm sheet.
- **States** No staff: "Add staff on the web app".
- **Motion** `M-sheet`; `M-success-check`.

### MOB-GROUPS
- **Purpose** Batch periods and their WhatsApp groups. **Roles** staff, super_admin.
- **Data** `EP-GRP-01`, `EP-GRP-03`, `EP-GRP-02`, `EP-GRP-08`, `EP-GRP-09`, `EP-GRP-10`, `EP-GRP-11`.
- **Layout** Note "In no group: 4" when `unplaced` > 0 (opens `MOB-STUDENTS` filtered `group_id=none`) → groups by period: name, Boys or Girls badge, dates, status chip (Link pasted; older groups: Not created, Creating, Ready, Failed), "{n} members · {a} in the group", with " · {m} waiting" added when it is above 0. Detail (D-100, D-103): when {m} is above 0, the three lines of `09` SCR-GROUP-DETAIL by the group's status and `direct_add` → buttons "Check who joined" (with "Last checked {date, time}" or "Never checked"), "Save contacts" and "Share link" → two segments, "To add ({m})" (it also holds the members who are being added and those who have the link and have not yet joined) and "In the group ({n})" → member rows (60 high) with a checkbox, name, phone and a badge ("In the group", "Adding", "Link sent 14 Dec", "Waiting for the group" for a group that is not ready, "To add"), and under the name the reason of `09` when `add_error` is set; ticking rows shows a bar at the bottom: "Add on WhatsApp" (primary, only while `direct_add` is true), "Mark as added" (primary when "Add on WhatsApp" is not shown, outline otherwise) and "Send link" for To-add rows, "Mark as not added" for rows in the group.
- **Actions**

| Action | Endpoint | Feedback |
|---|---|---|
| New batch period | `EP-GRP-02` `{ start_date, end_date, male_invite_link, female_invite_link }` (key) | Sheet with two dates, the five lines "How to set up the groups" of `09` SCR-GROUPS, and two required fields "Boys group link" and "Girls group link" (D-113). Toast "2 groups added, 3 students placed". `GROUP_PERIOD_OVERLAP` → message |
| Save contacts | none: the file is built on the phone by `contacts-file.ts` from `GroupMember[]` and `vcardFor` of `packages/shared`, written to the cache folder with `expo-file-system` and offered to the share sheet with `expo-sharing` as `{group name} contacts.vcf` (BR-GRP-11, D-098) | Toast "{n} contacts ready. Open the file on this phone to save them." If sharing is unavailable: "This phone cannot open the file. Use the web app." |
| Add on WhatsApp | `EP-GRP-10` `{ student_ids }` (key) | The rows show "Adding"; toast "{queued} are being added to the WhatsApp group". Members who were left out are listed in a sheet "Not added on WhatsApp", each with the reason of `09` SCR-GROUP-DETAIL, and "Done". `WRONG_STATUS`, `GROUP_NOT_READY` and `WA_NO_SENDER` → a toast with the text of `09` (BR-GRP-13, D-103) |
| Mark as added / not added | `EP-GRP-09` `{ student_ids, added }` | Rows move between the segments; toast "{n} marked as added" |
| Send link | `EP-GRP-08` with `{ student_ids, dry_run: true }`, then with `dry_run: false` | Sheet with count and time estimate, then toast "{queued} links queued". `GROUP_NOT_READY` → message |
| Share link | Android share sheet with `invite_link` | — |
| Check who joined | `EP-GRP-11` (key) | The button shows "Checking…"; the group is refetched every 5 s for up to 2 minutes, until `members_checked_at` changes; toast "Checked: {found} in the group, {missing} still to add." (BR-GRP-14, D-113) |
- **States** Empty: "No batch periods yet". A group with a member who is "Adding" refetches every 15 seconds while the screen is open. The batch form checks only that the end date is on or after the start date: a period has no longest length (D-102).
- **Motion** `M-list-stagger`; `M-sheet`.

### MOB-SAFETY
- **Purpose** Mark who came to a Road Safety Class. **Roles** staff, super_admin.
- **Data** `EP-SAF-01`, `EP-SAF-03`, `EP-SAF-08`.
- **Layout** List: upcoming first; name, date, time, place, counts invited / present / absent, status chip. Detail: class header → search → invitee rows (60 high) with two buttons, Present and Absent (each 44 × 88) → "Mark all present" → "Save attendance" fixed at the bottom.
- **Actions** Tapping Present or Absent changes the row locally. Save sends only the changed rows: `EP-SAF-08` `{ marks }` → toast "Attendance saved". Leaving with unsaved marks asks "Discard changes?".
- **States** Before the class date the buttons are disabled with "Attendance opens on the class date" (`ATTENDANCE_TOO_EARLY`). Cancelled class: read only. Reminder counts from `reminders_sent` are shown as "Reminders: 38 sent, 2 failed".
- **Motion** `M-press` on the two buttons.

### MOB-WA-STATUS
- **Purpose** Is WhatsApp working, and what is waiting or failed. **Roles** staff, super_admin.
- **Data** `EP-WA-01`, `EP-WA-06` (`status`), and for "Connect with a code" `EP-WA-13`, `EP-WA-14` (D-097).
- **Layout** Status card: sender label and number, status chip, pause reason, "42 of 150 today", "7 of 30 this hour", "Added to groups today 3 of 20" (or "Direct adding to groups is off" when `adds_per_day` is 0; D-103; the line of `group-rules.ts`), sending hours, gateway online or offline → queue counts → segments Waiting · Failed · Expired · Sent → message rows (student, kind, time). Tap: sheet with the full text and actions.
- **Actions**

| Action | Endpoint | When |
|---|---|---|
| Open in WhatsApp | Opens `manual_link` | Any row to a phone that is not sent (BR-WA-18) |
| Mark as sent | `EP-WA-09` | After sending by hand |
| Try again | `EP-WA-07` | `failed`, `expired` |
| Cancel | `EP-WA-08` | `pending` |
| Connect with a code | `EP-WA-13` `{ method: "code", phone }`, then `EP-WA-14` every 2 seconds | Shown while there is no sender or its status is Not linked or Logged out. Sheet: the number in digits with 91 in front; then the 8-character code in large type with the steps "Open WhatsApp on this phone → Linked devices → Link with phone number, and type the code"; when connected the sheet shows "Connected" and closes. `WRONG_STATUS` → "A number is already connected. To change it, ask the owner to log it out." The QR is on the web app: a phone cannot scan its own screen |
- **States** No sender: "No WhatsApp number is linked for this branch." with "Connect with a code".
- **Motion** `M-sheet`.

### MOB-VEHICLE-LOG
- **Purpose** The Vehicle In-charge's only screen: enter the day's log for a vehicle, and see own entries (BR-VEH-02 to 05, BR-VEH-08; D-109, D-110). **Roles** vehicle_incharge.
- **Data** `EP-VEH-01` (active vehicles with `last_end_km`, `last_date`), `EP-VEH-02` (`from`, `to` of the chosen month; own entries only), `EP-VEH-03`. No other endpoint: no settings, no search, no alerts.
- **Layout** Header "Vehicle log" with the branch name. Card "Today's entry": date chips "Today" · "Yesterday" → vehicle chips (label and number) → Start km (filled with the vehicle's `last_end_km`, hint "Last entry: 45,280 km on 19 Dec" or "No earlier entry") → End km → "Km run: 50" → switch "Fuel bought today": a Petrol or Diesel badge from the vehicle, amount, litres, method, station (optional) → "Add expense": rows of amount, what for, method, each with a remove button (at most 10) → note → "Total today" → "Save entry", 56 high, full width. Under it "My entries": month stepper → totals: Km run, Fuel, Other expenses, Total → list. Row: vehicle, date, "45,280 to 45,330 km", fuel and litres, other expenses, total; a cancelled entry is muted with "Cancelled" and the office's reason. No row has an action, and the line "To correct an entry, ask the office to cancel it. Then enter it again." stands above the list.
- **Actions**

| Step | Endpoint | Feedback |
|---|---|---|
| Vehicle chosen | — | Start km is filled from the list already loaded |
| Save entry | `EP-VEH-03` (key) | Light vibration, "Entry saved"; the form clears and the entry heads the list |
| Start km is not the last end km | `EP-VEH-03` again with `confirm: ["START_KM_MISMATCH"]` | Confirm sheet "The start km is not the last end km of this vehicle (45,280 km on 19 Dec). Save anyway?" |
- **Validation** A vehicle is chosen; start and end km are whole numbers and the end is not below the start; with fuel, an amount above 0 and litres above 0 (sent as `litres_milli` = litres × 1000); each expense has an amount above 0 and says what it was for.
- **States** No active vehicle: "No vehicles yet. Ask the office to add the vehicles in Settings." in place of the form. `VEHICLE_LOG_EXISTS`: "This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong." A date other than today or yesterday cannot be chosen. No entries: "No entries this month". The keyboard never hides the field being typed.
- **Motion** `M-success-check` on save; `M-list-stagger` on first load.

### MOB-JOBS
- **Purpose** The register of paperwork jobs (BR-JOB-08, D-108). **Roles** staff, super_admin.
- **Data** `EP-JOB-01` (`status`, `q`), `EP-SET-01` (`paperwork_kinds`, for the kind labels).
- **Layout** Header "Paperwork" → search (name, phone, vehicle number) → totals: Received, Balance → status chips: All, Received, Submitted at RTO, Finished, Delivered, Cancelled → list. Row: customer, phone, vehicle number, kind and date, "Paid ₹x of ₹y", balance, status badge. Round "+" button → `MOB-JOB` (add). Tap a row → `MOB-JOB` for that job.
- **States** Empty: "No paperwork jobs yet". No active kind: the "+" button is disabled with "Add a kind of paperwork in Settings on the web app first."
- **Motion** `M-list-stagger` on first load.

### MOB-JOB
- **Purpose** Add a paperwork job; for an existing job: its details, status, payments (BR-JOB-02 to 07, D-108). **Roles** staff, super_admin. One component, two routes (`paperwork/new`, `paperwork/[id]`).
- **Data** Add: `EP-SET-01` (`paperwork_kinds`), `EP-JOB-02`. Existing: `EP-JOB-03`, `EP-JOB-04` (status only), `EP-JOB-05`, `EP-JOB-06`.
- **Layout (add)** Customer name → phone → vehicle number (optional) → kind chips (active kinds) → agreed fee (filled with the kind's fee; it can be changed) → received on (default today) → note → "Payment now" (optional): amount and method → "Save job".
- **Layout (existing)** Customer, phone (tap to call), vehicle number, kind, received on, note → status badge and the figures Agreed, Paid, Balance → the next step as one button ("Mark as submitted at RTO", "Mark as finished", "Mark as delivered"), with "More" for a later step → "Take payment" (hidden when the balance is 0 or the job is cancelled) → payments list (date, method, amount; a cancelled one struck through with its reason) → "Cancel job" (not shown once delivered). A cancelled job shows its reason and is read-only, except "Cancel payment".
- **Actions**

| Step | Endpoint | Feedback |
|---|---|---|
| Save job | `EP-JOB-02` (key) | "Job saved"; opens the job |
| Mark as … | `EP-JOB-04` with `{ status }` | The badge moves; toast |
| Take payment: sheet with amount (default the balance), method, date | `EP-JOB-05` (key) | "₹500 received. Balance ₹500." |
| Tap a payment → "Cancel payment": reason sheet | `EP-JOB-06` | The payment is struck through; the figures update |
| Cancel job: reason sheet "Its payments stay as they are. Cancel a payment only if the money is given back." | `EP-JOB-04` with `{ status: "cancelled", cancel_reason }` | Badge "Cancelled" |
- **Validation** Name 2 to 80 characters; phone as BR-STU-03; a kind is chosen; agreed fee 0 or more; dates not after today; a payment above 0 and not above the balance (`AMOUNT_EXCEEDS_BALANCE`); a reason of at least 5 characters.
- **States** `WRONG_STATUS`: "This job has moved on. Pull to refresh." `ALREADY_VOIDED`: "This payment is already cancelled." No receipt is offered and no WhatsApp message is sent (BR-JOB-07). Editing the details and the agreed fee is web only: "Open the web app to edit this job".
- **Motion** `M-success-check` on a saved job and on a payment.

### MOB-MORE
- **Purpose** Account and the less-used areas. **Roles** all.
- **Layout** Profile (name, email, role, branch; the role reads "Owner", "Branch staff", "Instructor" or "Vehicle In-charge") → for staff and Super Admin only: Staff and salary, Groups, Road Safety Class, Past students, Paperwork, WhatsApp → Super Admin only: Switch branch → for every role (D-115): "Password" and "User ID" → "Reduce animations" switch → "Notifications" row (D-119) → the version card (D-118) → Sign out → the footer, which reads only "Pulikkal Motor". An instructor and a Vehicle In-charge see the profile, "Password", "User ID", the switch, "Notifications", the version card and Sign out, and none of the links (D-109).
- **Version card (D-118)** A card with "Version {version}"; the row "Check for update" with the state text under it; and, once an update is downloaded, "Update ready" with the button "Restart". State texts: "Checking…" · "You have the latest version." · "Update ready. Restart to use it." · "Could not check. Try again." "Restart" starts the app again in the new version; nothing else ever restarts it. When the build has no `EAS_PROJECT_ID` (and in mock mode) the card shows the version only. Behaviour: section 13.
- **Notifications row (D-119)** "Notifications" with "On" or "Off". It reads "On" only when the person chose "Turn on" and Android allows notifications. Tapped while off: when Android can still ask, the permission is asked again and, when given, the token is sent (`EP-PUSH-01`); when Android has blocked it, the text "Notifications are blocked. Turn them on in Android settings." is shown and the app's page of the Android settings opens (`Linking.openSettings()`). Tapped while on: the Android settings of the app open, where each kind can be switched off. The row is hidden when the build has no `EAS_PROJECT_ID`, and in mock mode. Section 15.
- **Data** `EP-AUTH-04` (`username`, `has_password`).
- **Password sheet (D-115)** Title "Set password" when `has_password` is false, "Change password" when it is true. Fields "Current password" (only when `has_password`), "New password", "Repeat new password"; button "Save" → `EP-AUTH-10`. Success: the sheet closes, toast "Password saved.", `EP-AUTH-04` is read again. Errors: "Use at least 8 characters."; "The two passwords are not the same."; `WRONG_PASSWORD`: the server's message under "Current password". While `must_change_password` is true this sheet is not reached: the "Choose your own password" sheet of section 4, item 11 comes first (D-121).
- **User ID sheet (D-115)** Title "User ID". Field "User ID", prefilled (no auto-capitals, no auto-correct); help "4 to 20 characters: small letters, numbers, dot or underscore. You can sign in with it instead of your Gmail."; button "Save" → `EP-AUTH-11` with `{ username }`; "Remove user ID" (secondary, only when one is set) → `EP-AUTH-11` with `{ username: null }`. Success: the sheet closes, toast "User ID saved." or "User ID removed.", `EP-AUTH-04` is read again. Errors: "Use 4 to 20 characters: small letters, numbers, dot or underscore."; `USERNAME_TAKEN`: the server's message under the field.
- **Actions** Sign out: confirm sheet → `EP-PUSH-02` with this phone's token, when it has one (a failure is ignored; D-119) → `EP-AUTH-03` → `MOB-LOGIN`.
- **Mock mode** A "Mock controls" group is added (`17`, section 4).

## 7. Camera and photos

1. Ask for camera permission the first time "Take photo" is pressed, with the reason "To photograph bills". If refused, offer "Choose photo" and a link to the phone's settings.
2. Resize with `expo-image-manipulator` so the longer side is at most 1600, save as JPEG quality 80 (`12`, section 8).
3. Upload as `multipart/form-data` to `EP-FILE-01` with `purpose`. A file over 5 MB (5,242,880 bytes, the limit of `EP-FILE-01` in `05` section 17) after compression is refused before upload.
4. Use the returned `key` in `EP-TXN-02` (`bill_key`).

## 8. No internet

- A request that fails with a network error sets the app "offline". A red banner "No internet connection" appears under the header on every screen.
- While offline, every button that saves money, a class, attendance or a message is disabled. Lists keep showing the last loaded data with "Last updated 10:42 am".
- The app calls `EP-AUTH-06` every 10 seconds and when it returns to the foreground; the first success clears the offline state and refetches the visible screen.
- **Nothing is queued silently.** Mutations use `retry: 0` and `networkMode: "always"`, so a save either reaches the server now or fails with a visible message (NFR-6). Verify this behaviour on a phone in aeroplane mode at build time.

## 9. Requests and errors

| Topic | Rule |
|---|---|
| Query defaults | `staleTime` 30 s; one retry for queries; refetch when the app returns to the foreground |
| Idempotency | Every request marked Idem in `05` sends `Idempotency-Key` and follows the client rule of `05`, section 1. `action-key.ts` makes one UUID when the form opens or the button is first pressed and keeps it for the same body until a definite answer, also across closing and reopening the form (D-084); the same key is sent again only while there is no definite answer (no answer, a time-out, a 408, a 5xx or IDEMPOTENCY_CONFLICT); after a success or a 4xx refusal other than 408 and IDEMPOTENCY_CONFLICT the next submission uses a new key (BR-GEN-07). A changed body always gets a new key (D-082). A key is kept for each unanswered body, so when the body changes and then changes back to an earlier one before any answer, the save reuses the key that body got first. |
| `409 IDEMPOTENCY_CONFLICT` | Wait 1 second and resend with the same key, up to 3 times |
| `409 CONFIRM_REQUIRED` | Confirm sheet with the text for each code and the buttons "Go back" and "Continue anyway". "Continue anyway" resends with `confirm: [codes]` (BR-GEN-04) |
| `400 VALIDATION` | Messages from `error.fields` under the matching fields |
| `401 UNAUTHENTICATED` | Section 4 |
| `403 FORBIDDEN`, `BRANCH_FORBIDDEN` | Toast with the message; go back one screen |
| `503 SERVICE_LIMIT` | Full-screen message "The system has reached today's free usage limit. Contact the owner." with Retry |
| `500 INTERNAL` | Toast "Something went wrong" with the `request_id` |
| Double taps | A saving button is disabled from press until the answer |
| Any other rule code (409 or 422) | The screen's own text for that code when it gives one, otherwise `error.message` |
| Leaving with unsaved changes | A form or sheet whose fields were changed asks "Discard changes?" before it closes or goes back |
| Field limits | Those of the shared schemas and of the same form in `09`. Where a screen here names fewer limits, the others still apply |
| No answer from the server | "No internet connection" only when the request got no answer at all. An answer that cannot be read, or an error of the phone itself (picture, print, alert token), shows "Something went wrong. Try again." |
| `404 NOT_FOUND` on an action | Never shown as a success. After a delete that answers `NOT_FOUND`, the student is read again: gone means the list; still there means "Could not delete. Try again later." in the sheet |
| Alerts cannot be switched on | "Could not turn alerts on. Try again from More."; on a server with no alert routes yet, "Alerts are not switched on yet." The question is then asked again only from More |
| An address that does not exist | A screen "This page does not exist." with the button "Go home" (the role's first tab) |

## 10. Motion on Android

Values (durations, easings, distances) are owned by `08`. Android implements these patterns with Reanimated and the shared `duration` tokens: `M-press`, `M-list-stagger`, `M-count-up`, `M-ring-draw`, `M-gauge-sweep`, `M-success-check`, `M-class-tick`, `M-payment-saved`, `M-course-complete`, `M-sheet`, `M-toast`, `M-skeleton`, `M-login-intro`. The Android form of each is in `08`, section 8.

- Only `transform` and `opacity` are animated, plus the SVG stroke of the ring, the gauge and the check mark (`08`, P-3).
- Haptics as `08`, section 8: medium impact when a class is saved, light when one is reduced, success on a saved payment and on a completed course, error on a refused save.
- Reduced motion: when the phone's "Remove animations" setting is on (Reanimated's reduced-motion hook; verify its name at build time) or the in-app switch is on, every pattern becomes an instant change and count-ups show the final number.
- No animation runs on list rows beyond the first 8.

## 11. Accessibility

- Touch targets at least 44 × 44; the +1 button at least 64 high.
- Every icon-only button has an `accessibilityLabel`.
- Text scales with the phone's font size up to 130% (`maxFontSizeMultiplier={1.3}`); no text is clipped at 130% on a 360-wide phone.
- Contrast at least 4.5:1 for text; red is never the only signal (labels accompany colours).
- Portrait only.

## 12. Testing

| Check | Devices |
|---|---|
| Every screen and sheet | Small phone 360 × 640 and large phone 412 × 915, font size 100% and 130% |
| Instructor flow: open app → student → +1 | Under 10 seconds on a low-cost phone (`01`, section 7) |
| Aeroplane mode | Banner appears; no save is possible; nothing is sent later by itself |
| Session | Expired token returns to `MOB-LOGIN` |
| Isolation | A staff user of one branch sees only that branch after signing in; a request sent with the other branch's slug in `X-Branch` is refused (`BRANCH_FORBIDDEN`) |
| Vehicle In-charge (D-109) | Signs in to the Vehicle log tab; the only tabs are Vehicle log and More; More holds no link to any other screen; a deep link to a staff or instructor route returns to the Vehicle log |

Test cases are listed in `13`.

## 13. Build and release

| Item | Value |
|---|---|
| Package name | `in.pulikkalmotor.erp` (placeholder until the owner confirms) |
| Minimum Android | Android 7 or later (the chosen Expo SDK sets the exact minimum; verify at build time) |
| Development | EAS development build installed on test phones (Google sign-in does not work in Expo Go). Mock mode alone runs in Expo Go (`17`, section 4) |
| Trial | EAS `preview` profile: an APK pointed at staging, shared by link or file |
| First release | A profile copied from `production` with `buildType` `apk` (`15`, section 8) |
| Later | EAS `production` profile: an app bundle for the Play Store |
| Screen changes | EAS Update (`expo-updates`, D-118): `eas update --channel production --message "..."`. Rules below. A new build is needed only when a native library is added or the SDK changes |
| Native changes | A new build through Google Play (the owner has a developer account). The first build with `expo-updates` and `expo-notifications` is one |
| Permissions | `INTERNET` for updates. Push adds the Android 13+ permission to show notifications (`POST_NOTIFICATIONS`), asked in section 15 |
| Google setup | An Android OAuth client with this package name and **each** signing key's SHA-1 must exist: the EAS upload key, the Google Play App Signing key and the debug key (`15`, section 3; D-117) |

**How the app updates itself (D-118).**

| Topic | Rule |
|---|---|
| Runtime version | `runtimeVersion: { policy: "fingerprint" }`: an update reaches only the builds whose native code is the same (V-28) |
| When it checks | When the app starts and when it returns to the foreground, at most once an hour (the time of the last check is kept in memory). Also when "Check for update" is pressed, at any time |
| What it does | Downloads the update in the background. The update is used at the next cold start |
| Never | The app never reloads by itself, so no form and no half-typed payment is lost. Only the "Restart" button of `MOB-MORE` restarts it |
| Expo's own check | `updates.checkAutomatically` is `ON_ERROR_RECOVERY`: Expo's built-in check runs only to recover from a broken update; the app's own check above is the normal one |
| Off | Without `EAS_PROJECT_ID`, in Expo Go, in a development build and in mock mode: no check, and the card shows the version only |
| Code | Throttle and state in `src/lib/app-update.ts` (pure, tested: `T-APP-02`, `T-APP-03`); the `expo-updates` calls in `app-update-native.ts`, loaded lazily |

Commands and profiles: `15`, section 8.

## 14. Verify at build time

| # | Point |
|---|---|
| 1 | Expo SDK version and its New Architecture default (V-3) |
| 2 | Google sign-in: config plugin options for an Android-only build and the shape of the `signIn()` result |
| 3 | Malayalam text renders with the system font when Inter is the app font |
| 4 | Name of Reanimated's reduced-motion hook in the installed version |
| 5 | Mutations do not pause and resend by themselves when the phone is offline |
| 6 | `expo-print` renders the receipt HTML with the right fonts |
| 7 | React Native `Image` sends the bearer header for `EP-FILE-02` |
| 8 | Minimum Android version of the chosen SDK |
| 9 | Google sign-in on the build from Google Play, signed with the Play App Signing key (V-27), and the error text on a build whose SHA-1 has no OAuth client |
| 10 | A screen update published with `eas update` arrives and is used after "Restart" or the next cold start (V-28) |
| 11 | The permission question on Android 13 or later; a real push with the app closed, in the background and open; a tap opening the right screen; a Super Admin's tap changing the branch first (V-29) |

Nothing of D-117 to D-119 has run on a phone or an emulator: the unit tests ran, the device checks above are open (`docs/reports/owner-checklist.md`).

## 15. Push notifications (D-119)

Rules of what is sent, to whom and when: `04` section 13 (BR-PSH). This section is the phone's side.

| Topic | Rule |
|---|---|
| Needs | `extra.eas.projectId` (from `EAS_PROJECT_ID`) for the token, and `google-services.json` in the build. Without the project ID push is off and nothing is asked; the same in mock mode, where no native call is made and the two endpoints answer `{ ok: true }` |
| The question | Once on each phone, after sign-in, a sheet: title "Get alerts about tests, payments and problems?" · body "You can turn each kind off in Android settings." · buttons "Turn on" and "Not now" |
| "Turn on" | Asks the Android 13+ permission, gets the Expo push token, calls `EP-PUSH-01` with `{ token, device_label }`. When no token comes or there is no connection, the question stays so that "Turn on" can be pressed again |
| "Not now" | Remembered, and the question does not come back. `MOB-MORE` → "Notifications" asks again |
| What is remembered | SecureStore `pm.pushAsked`: `on` or `off`. It belongs to the phone, not to the person: a second person who signs in on the same phone is not asked again. SecureStore `pm.pushToken`: the last token sent, so that sign-out can call `EP-PUSH-02` without asking the network for the token |
| Channels | Four Android channels, made at start, at default importance: `students` "Students", `money` "Money", `system` "System", `summary` "Daily summary". The server names one in each push; the person can switch each off in the Android settings |
| While the app is open | A push that arrives is shown as a banner |
| Token refresh | On each start while signed in and allowed, the token is sent again (`EP-PUSH-01` is an upsert). A person who signs in on a phone another person used gets the token moved to them by that call |
| Sign-out | `EP-PUSH-02` with this phone's token, then `EP-AUTH-03`. A failure of the first does not stop the second. A session that ends by expiry (`401`) cannot call `EP-PUSH-02`: the token then stays until the next sign-in moves it or Expo reports it dead (BR-PSH-10, BR-PSH-11) |
| A tap | Opens `data.path` only when `isSafePushPath` says yes: the path is an in-app route allowed for the signed-in person's role, by the rule of back navigation (`isMobileRouteAllowedForRole`, D-114). Dropped, and the app opens where it was: when signed out (sign-in comes first and the path is not kept), when the path is not safe, when it is a route of another role, and for a branch user when `data.branch` is another branch |
| A Super Admin's tap | When `data.branch` is not the branch chosen now, the app chooses it first (`setSelectedBranch`) and empties the branch's query cache, as "Switch branch" does, then opens the path |
| Path form | The app's own route form: `/(staff)/…`, `/(instructor)/…`, `/(vehicle)/…`, `/(admin)/overview`. Any other form is dropped |
| Icon | The notification colour is the brand red. A white-on-transparent 96 px notification icon is still to come from the owner's artwork; until then Android shows its default shape |
| Code | Permission state, safe path and the tap decision in `src/lib/push.ts` (pure, tested: `T-APP-04` to `T-APP-06`); the `expo-notifications` calls in `push-native.ts`, loaded lazily; the question in `src/screens/PushPrompt.tsx` |
