# Stage F18 · Android code review (`code-reviewer`)

Task: `P7-T15` (`docs/10-mobile-app.md`, `docs/agents/code-reviewer.md`).
Scope reviewed: all 32 route files under `apps/mobile/app/` and all support/UI/motion/screen/lib files under `apps/mobile/src/` (16,846 lines total), plus `apps/mobile/package.json`, `apps/mobile/app.config.ts`, `apps/mobile/eas.json`, and `apps/mobile/.env.development`.

## 1. Matches the documents

- **`F18-M-02` (`must fix` — fixed in this step):** `apps/mobile/app/(staff)/(tabs)/index.tsx:61` (`MOB-HOME`) navigated both `NO_INSTRUCTOR` and `WA_INVALID_NUMBERS` alerts to `/(staff)/(tabs)/students` without passing the filter required by `docs/10` §6 (`MOB-HOME` Actions: `NO_INSTRUCTOR, WA_INVALID_NUMBERS → MOB-STUDENTS with that filter`). Fixed to pass `{ instructor_id: 'none' }` and `{ wa: 'invalid' }`, and updated `apps/mobile/app/(staff)/(tabs)/students.tsx` to forward `instructor_id` and `wa` to `EP-STU-01` with clearable chips.
- **`F18-S-01` (`should fix` — open, carried from F15):** `apps/mobile/src/ui/fonts.ts` uses Android system sans/condensed fonts because `@fontsource/*` ships `.woff`/`.woff2` only; place Barlow Condensed and Inter `.ttf` files in `apps/mobile/assets/fonts/` and wire `useFonts` before release (`docs/10` §2).
- **`F18-S-02` (`should fix` — open for `P7-T14`):** `apps/mobile/app.config.ts` does not yet list the `expo-image-picker` plugin with `{ cameraPermission: 'To photograph bills and documents' }` (`docs/10` §7 step 1). Runtime camera permission handling and the Settings fallback text already include that reason; add the config plugin entry when setting up the EAS build profiles in `P7-T14`.
- **All 18 screens present at exact paths (`docs/10` §3 & §6):** `MOB-LOGIN`, `MOB-HOME`, `MOB-ADMIN-OVERVIEW`, `MOB-MY-STUDENTS`, `MOB-CLASS-TAP`, `MOB-STUDENTS`, `MOB-STUDENT-PROFILE`, `MOB-STUDENT-FORM`, `MOB-PAYMENT-FORM`, `MOB-RECEIPT`, `MOB-DUES`, `MOB-MONEY`, `MOB-TXN-FORM`, `MOB-STAFF`, `MOB-GROUPS`, `MOB-SAFETY`, `MOB-WA-STATUS`, `MOB-MORE`. Shared components `ClassTapScreen.tsx`, `StudentFormScreen.tsx`, and `MoreScreen.tsx` serve multi-route screens cleanly (`docs/10` §3).
- **Wording & terminology checks:**
  - `git grep -in "pural" -- apps/mobile` → 0 hits.
  - `git grep -inE "\bexam\b" -- apps/mobile/src apps/mobile/app` → 0 hits.
  - Hardcoded Malayalam (`[\u0D00-\u0D7F]`) in `apps/mobile/app` and `apps/mobile/src` → 0 hits (all Malayalam text comes from API answers).
  - Exact screen texts verified against `docs/10` §6 across empty states (`"Add staff on the web app"`, `"No entries this month"`, `"No pending fees"`, `"No batch periods yet"`, `"No students are assigned to you yet. Ask the office."`, `"No WhatsApp number is linked for this branch. The owner links it on the web app."`), notices (`"Attendance opens on the class date"`, `"No internet connection"`, `"The system has reached today's free usage limit. Contact the owner."`), and prompts (`"Discard changes?"`).

## 2. No more than asked

- **Web-only features (`docs/10` §1 "Web only" column) confirmed absent:**
  - `git grep -nE "epPay03|epPay1[0-2]|epTxn03|epTxn0[67]|epStf0[2-46]|epGrp0[4-6]|epSaf0[245679]|epSaf10|epWa0[234]|epWa1[0-2]|epStu0[569]|epStu1[0345]|epRep01|epAud01|epSet02|epAdm0[1-68]|epAdm1[0-7]" -- apps/mobile/src apps/mobile/app` → **0 hits**.
  - None of the web-only workflows (refunds, cash hand-over office UI, editing transactions, expense categories, adding/editing staff, editing payable, bulk import, archive/restore, editing fee/class-total/category/Do-not-message, PDF viewer/document delete, Messages/History tabs, class correction, typed extra-class fee, group paste-link/rename/archive/member edits, creating/editing/cancelling/copying Road Safety Class, WhatsApp templates/linking/limits/announcements, reports, admin branches/users/settings/audit) are built in `apps/mobile`.
- **Dependencies (`apps/mobile/package.json` vs `docs/10` §2 & `D-085`):** Every installed package is explicitly named in `docs/10` §2 (`expo ~58.1.4`, `expo-router`, `@tanstack/react-query`, `react-native-reanimated`, `react-native-worklets`, `react-native-svg`, `expo-haptics`, `expo-secure-store`, `expo-image-picker`, `expo-image-manipulator`, `expo-print`, `expo-sharing`, `expo-crypto`, `@react-native-community/datetimepicker`, `expo-font`, plus router peers `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`, `expo-linking`, `expo-constants`, `expo-status-bar`) and workspace packages (`@pulikkal/shared`, `@pulikkal/mock-api`).
- **Disallowed libraries & mock-mode rules:**
  - `git grep -nE "nativewind|\bmoti\b|@shopify/react-native-skia|zustand|redux|formik" -- apps/mobile` → 0 hits.
  - `git grep -n "google-signin" -- apps/mobile` → 0 hits (`docs/17` §4).
  - `apps/mobile/eas.json` contains no `EXPO_PUBLIC_API_MODE` in any build profile (`docs/10` §2).
- **Zero code copied from `packages/shared`:** All API calls, schemas, `formatINR`, `toPaise`, `balanceAfter`, `balanceAfterNotBelowZero`, `exceedsPaise`, `extraClassesSummary`, `cleanIndianPhone`, `isValidIndianPhone`, `formatPhoneDisplay`, `todayIST`, `addDays`, `monthOf`, `formatDate`, `formatTimeForMessage`, `ApiError`, `ERRORS`, and `@pulikkal/shared/tokens` are imported directly from `@pulikkal/shared`.

## 3. Structure

- Plain `StyleSheet` + `@pulikkal/shared/tokens` everywhere; `git grep -nE "#[0-9a-fA-F]{6}\b" -- apps/mobile/src apps/mobile/app` → **0 hits** (only `#111318` adaptive icon background in `app.config.ts`).
- `apps/mobile/app/_layout.tsx` configures TanStack Query per `docs/10` §8–§9 (`staleTime: 30_000`, `retry: 1` for queries; `retry: 0`, `networkMode: 'always'` for mutations).
- Portrait orientation locked in `apps/mobile/app.config.ts` (`orientation: 'portrait'`, `userInterfaceStyle: 'light'`, `android.package: 'in.pulikkalmotor.erp'`).

## 4. Correctness and care

- All form submissions validate through shared Zod schemas (`createStudentRequestSchema`, `updateStudentRequestSchema`, `recordPaymentRequestSchema`, `epTxn02RequestSchema`, `epStf07RequestSchema`, `epGrp02RequestSchema`) before calling the API.
- Unsaved-change `usePreventRemove` / `"Discard changes?"` guards exist on `StudentFormScreen`, `MOB-PAYMENT-FORM`, `MOB-TXN-FORM`, `MOB-SAFETY` detail, and editable sheets (`MOB-MONEY` cancel, `MOB-STAFF` pay, `MOB-GROUPS` new batch period, `MOB-STUDENT-PROFILE` sheets).
- `git grep -nE "console\.log|debugger" -- apps/mobile/src apps/mobile/app` → 0 hits.
- `git grep -nE "\.(skip|only)\(" -- apps/mobile` → 0 hits.
- `apps/mobile/src/lib/` pure Vitest suites (`D-079`): `action-key.test.ts`, `online.test.ts`, `image.test.ts`, `student-form.test.ts`, `receipt.test.ts`.

## 5. Readability

- Clear screen-level comments map every route file to its `MOB-*` ID and governing business rules; helpers in `src/lib/` are small and single-purpose.

## Left out / not verified by static review

- Runtime UI rendering, font scaling at 130% on 360 × 640 and 412 × 915 phones, keyboard behaviour, native camera/gallery/print/share dialogs, and system Malayalam font rendering await the owner's filled device script sheet (`docs/reports/frontend-F18-qa-tester.md`).
