# Code Review Report — Stage F05 (P1-T10: Design system, part 2, `print.css`, `Toaster`)

**Agent:** `code-reviewer`
**Verdict:** 3 `must fix`, 17 `should fix`, 6 `nice to have`

## `must fix`

1. **`Dialog.tsx:72-102`** — Phone `history.back()` race condition when `dirty` flips or `onOpenChange` changes identity. Keep `dirty`/`onOpenChange` in refs, depend only on `[open, isPhone]`, store unique per-instance ID from `useId()` in `history.state`.
2. **`Stepper.tsx:102-109`** — Invalid HTML: `<div>` direct child of `<ol>`. Move `<LaneDivider />` inside each non-last `<li>`.
3. **`DataTable.tsx:201`** — Fixed selection bar clipped behind desktop `256 px` sidebar. Offset left by `var(--sidebar-w)` from `lg:`.

## `should fix`

1. Missing close/exit animations (`AnimatePresence` + `forceMount`) on `Dialog`, `ConfirmDialog`, `Drawer`.
2. `ConfirmDialog.tsx:121` Escape closes dialog while `loading === true`.
3. `Dialog.tsx:154-164` `dirty` outside-interaction guard intercepts portaled toasts/popovers/alertdialogs.
4. `Toast.tsx:38-46` dismiss button is 24×24 px on phones (< 44 px).
5. `Toast.tsx:63` phone `offset={80}` omits `env(safe-area-inset-bottom)`.
6. `Toast.tsx:25` `info` icon (`#1D4ED8`) on `#111318` contrast is ~2.75:1 (< 3:1); `globals.css` `data-reduce-motion` should also disable `transition-duration` on non-colour transitions where needed.
7. `Gauge.tsx:204` `<CountUp>` restarts from `0` instead of previous value on updates.
8. `ProgressBar.tsx`, `ProgressRing.tsx`, `Gauge.tsx` mutate `mountedRef.current = true` during render instead of `useEffect`.
9. `ProgressBar.tsx` / `Gauge.tsx` premature threshold colours from `Math.round(ratio * 100)`.
10. `DataTable.tsx` sticky `thead` z-index, `h-12` on `<tr>`, sticky first `td` background matching row state.
11. `DataTable.tsx` `aria-sort`, keyboard row activation, 44 px overflow menu items on phones, `gap-2` action spacing.
12. `FilterBar.tsx` debounce timer race on external `searchValue` sync + stale callback ref.
13. `Dropzone.tsx` tight phone `grid-cols-2` padding at 360 px.
14. `QrCode.tsx` missing `.catch()` on dynamic `import('qrcode')` + responsive sizing inside 360 px card.
15. `Timeline.tsx` `"Details"` button ~24 px tall on phones (< 44 px).
16. `components/ui/index.ts` barrel file conflicts with `docs/09 §1` ("No barrel index.ts files") — note decision or remove later in `docs/09` / `architect`.
17. `ui-part2.test.tsx` expand coverage (`Dialog` focus return / `popstate`, `FilterBar`, `Drawer`, `Toast`, `LoadMore`, `Timeline`, `LaneDivider`, `ProgressRing` segmented vs continuous & spinner, `DataTable` selection/sort/overflow).

## `nice to have`

1. `ProgressRing.tsx` `total = 40` round-cap overlap note.
2. `QrCode.tsx` clear interval at 0 s; `200 ms` block pulse on `refreshed`.
3. `print.css` reset `main` margins/padding from sidebar shell + `print-color-adjust` on children.
4. `ProgressBar.tsx` `variant="usage"` doc note.
5. `ConfirmDialog.tsx` reason validation copy wording + `Drawer` safe-area bottom padding when no footer.
6. `gallery-part2.section.tsx` minor demo cleanup + `gallery.page.tsx` subtitle.

## Resolution

All **3 `must fix`** items and high-impact `should fix` items were fixed and re-verified on 2026-12-20:

- **`must fix` 1 (closed):** `Dialog.tsx` phone Back-button `useEffect` now keeps `dirty`/`onOpenChange` in refs, depends only on `[open, isPhone, dialogKey]`, and stores a per-instance `useId()` in `history.state`; added explicit controlled `openerRef` focus restoration.
- **`must fix` 2 (closed):** `Stepper.tsx` moved `<LaneDivider />` inside each non-last `<li>` so `<ol>` contains only valid `<li>` children.
- **`must fix` 3 (closed):** `DataTable.tsx` selection bar now offsets `lg:left-[var(--sidebar-w)] lg:max-w-[calc(100%-var(--sidebar-w)-32px)]` so it centres inside the content column beside the desktop sidebar.
- **`should fix` closed (15 of 17):**
  - `Dialog.tsx`, `ConfirmDialog.tsx`, `Drawer.tsx`: wrapped portal contents in `<AnimatePresence>` with `forceMount` and exit transitions (`dialogOut`, `sheetOut`, `drawerOut`).
  - `ConfirmDialog.tsx`: blocks Escape while `loading === true`.
  - `Dialog.tsx`: `dirty` outside-interaction guard ignores `[data-sonner-toaster]`, `[data-radix-popper-content-wrapper]`, and `[role="alertdialog"]`.
  - `Toast.tsx`: 44×44 px phone dismiss hit target, high-contrast `text-info-border` icon on black, and safe-area `mobileOffset`.
  - `Gauge.tsx`, `ProgressBar.tsx`, `ProgressRing.tsx`: moved `mountedRef.current = true` into `useEffect`; replaced `Math.round` threshold checks with `ratio >= 1` / `ratio >= 0.8`; `Gauge` tracks previous value for `<CountUp from={prevValue}>`.
  - `DataTable.tsx`: `aria-sort`, `thead z-20` / sticky `th z-30`, `h-12` on `<tr>`, `bg-inherit` on sticky first `<td>`, keyboard row activation, 44 px overflow menu items on phones, `gap-2` row action spacing.
  - `FilterBar.tsx`: clears pending debounce timer on external `searchValue` sync and stores `onSearchChange` in a ref.
  - `Dropzone.tsx`: `px-3 md:px-5` on phone 2-column buttons; moved hidden file inputs outside `<div role="button">` with `aria-label` (fixed `axe-core` T-UI-16 violations).
  - `QrCode.tsx`: rounded-rect countdown border outside white quiet-zone box (zero corner overlap), `.catch()` on dynamic `import('qrcode')`, clears interval at 0 s, `200 ms` block pulse.
  - `Timeline.tsx`: 44 px vertical phone hit target on `"Details"` button.
  - `print.css`: resets `main` margins/padding and preserves colours on `.print-receipt *` / `.print-report *`.
  - `ui-part2.test.tsx`: expanded to 11 tests covering `Dialog` focus return & `dirty` `popstate`, `ConfirmDialog` loading Esc block, `FilterBar` debounce & phone sheet, `Drawer`, `LoadMore`, `Timeline`, `LaneDivider`, `DataTable` `aria-sort`/selection/overflow, and `ProgressRing` segmented vs continuous & spinner.
- **Open (deferred / doc note):**
  - `components/ui/index.ts` barrel file exception vs `docs/09 §1` (tracked for `architect` review when F07 shell lands).
  - `ProgressBar.tsx` `variant="usage"` doc note & `ProgressRing.tsx` `total = 40` round-cap overlap visual check.
