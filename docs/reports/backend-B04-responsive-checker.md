# Stage B04 / Phase 3 Gate Responsive, Visual & Accessibility Report (Final)

**Reviewer agent:** `responsive-checker`
**Target:** Stage B04 web screens against the real local API (`e2e/real/phase-3.spec.ts`, `e2e/real/responsive-phase-3.spec.ts`, `apps/web/src/features/payments/components/PaymentsTable.tsx`, `apps/web/src/features/dashboard/pages/{dash,dash-instructor}.page.tsx`, and screenshots `docs/reports/screens/real-B04-SCR-*.png` across `360`, `768`, `1024`, `1280`, and `1920` px)
**Final Verdict:** **Pass** (`0` open `must fix`, `5` open non-blocking `should fix`, `4` open `suggestion`)

---

## Closed `must fix` & `should fix` Fixes

1. **`SCR-PAYMENTS` voided row contrast (`PaymentsTable.tsx`) — Closed.**
   - Removed translucent `bg-surface-muted/40` from voided rows so `#6B7280` (`--color-text-muted`) on `#FFFFFF` (`--color-surface`) achieves `4.83:1` (`>= 4.5:1`) alongside `"Cancelled"` badge (`9.3:1`) and struck-through amount across `360–1920 px`.
2. **`SCR-PAYMENTS` table clipping (`PaymentsTable.tsx:42, 74, 115, 129`) — Closed.**
   - Applied `hideBelow: 'xl'` on `date` and `method`, and `hideBelow: '2xl'` on `kind` and `recorded_by`.
   - Verified in `real-B04-SCR-PAYMENTS-{768,1024,1280,1920}.png`: `Receipt no.`, `Student`, `Amount`, `Status`, and `Actions` (`Receipt`, `Cancel`) render cleanly unclipped at `768 px` and `1024 px`; `Date` and `Method` join cleanly at `1280 px` with unclipped `Cancel`; all 8 columns render at `1920 px` and in `< 768 px` phone cards.
3. **`SCR-DASH` Month `<select>` truncation (`dash.page.tsx:157`) — Closed.**
   - Widened `DateField` wrapper (`w-full sm:w-[270px]`), displaying `"December"` completely without ellipsis across `360–1920 px`.
4. **`SCR-DASH-INSTRUCTOR` tablet StatCard grid (`dash-instructor.page.tsx:91`) — Closed.**
   - Updated `md:grid-cols-4` to `xl:grid-cols-4`, rendering a 2-column StatCard grid at `768 px` and `1024 px` with untruncated labels.

---

## Remaining Open `should fix` (Non-Blocking)

1. **`SCR-DASH` & `SCR-DASH-INSTRUCTOR` (`360 px`):** StatCard labels truncate near the `36 px` icon chip (`"Other inco..."`, `"Marked to..."`, `"Marked thi..."`).
2. **`SCR-DASH` (`360 px`):** Header quick actions (`Add student`, `Record payment`, `Add expense`) stack vertically instead of the horizontal 3-button icon row of `docs/09 §5`.
3. **`SCR-STAFF-DETAIL` (`360 px`):** `"Cash handed in"` mobile card groups `count`, `note`, and `created_by` under unlabelled `meta` rows (`"1  —  Priya"`).
4. **`SCR-PAYMENTS` & `SCR-DUES` (`360 px`):** Search input placeholder clips beside `"Filters"`.
5. **Phone touch-target nuance (`360 px`):** `TopBar.tsx:132` alerts bell and `receipt.page.tsx:108` WhatsApp share fallback use `h-11 w-11` (`44 × 44 px`), and `compactOnPhone` row buttons use `46 px` invisible hit areas rather than `48 px` (`docs/07 §3`).

## Remaining Open `suggestion`

1. **`SCR-RECEIPT` (`360 px`):** `"PAID TO DATE"` wraps onto 2 lines in the 3-column totals strip, lowering `₹2,000` relative to `₹9,500` and `₹7,500`.
2. **`PaymentsTable.tsx:144`:** `void_reason` renders at `11 px` instead of `12 px` meta size.
3. **`SCR-STAFF-DETAIL` (`all`):** `"SALARY LEDGER"` heading alignment against the `"Year"` select control, plus `dash-instructor.page.tsx:77` loading skeleton `md:grid-cols-4` -> `xl:grid-cols-4`.
4. **`e2e/real/responsive-phase-3.spec.ts`:** Re-enable `expectFrameLayout` for `SCR-RECEIPT` and use `1024×700`.

---

## Coverage

All 35 screenshots (`7` screens × `5` widths: `360`, `768`, `1024`, `1280`, `1920 px`) in `docs/reports/screens/real-B04-SCR-*.png` directly inspected (`SCR-DASH`, `SCR-PAYMENTS`, `SCR-DUES`, `SCR-RECEIPT`, `SCR-DASH-INSTRUCTOR`, `SCR-MY-STUDENTS`, `SCR-STAFF-DETAIL`), alongside `e2e/real/phase-3.spec.ts` and `e2e/real/responsive-phase-3.spec.ts` (print chrome hiding, D-073 money hiding, WCAG AA contrast, zero sideways scroll).
