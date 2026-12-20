# Responsive & Accessibility Check — Stage F04 (`P1-T09` · `/dev/components`)

**Date:** 2026-12-20
**Page:** `http://localhost:5173/dev/components` (mock mode)
**Widths checked:** 360 × 740, 768 × 1024, 1280 × 800

## 1. Initial Pass Findings (fixed)

1. **Double dropdown arrows on native `<select>` controls** (`Licence class (native)`, `Select (error state)`, `Report month` month & year): both Chromium's native triangle and the custom lucide chevron appeared. **Fixed** via `.ui-select-native` (`appearance: none !important`, `::picker-icon { display: none; }`, `::-ms-expand { display: none; }`).
2. **Placeholder alignment in `Select (error state)` at 360 px**: `"Choose a class"` sat near the top of the 48 px box. **Fixed** via `py-0 leading-normal whitespace-nowrap overflow-hidden text-ellipsis`.
3. **Focus ring inconsistencies on Tab**: inner `<input>` showed a rectangular native outline inside `.ui-field-focus`; `dark` buttons used white outline on light backgrounds; `SegmentedControl` stripped outline. **Fixed** via `.ui-input-inner`, removing `focus-ring-on-dark` from default `dark` button variants, and adding `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black` on `SegmentedControl` items and `Motion gallery` link.

## 2. Re-Verification Results (after fixes)

| Check | 360 × 740 | 768 × 1024 | 1280 × 800 | Result |
|---|---|---|---|---|
| Horizontal overflow (`body`/`html` width ≤ viewport + wheel test) | 345 px ≤ 360 px | 753 px ≤ 768 px | 1265 px ≤ 1280 px | PASS |
| Console errors | 0 | 0 | 0 | PASS |
| Failed network requests | 0 / 50 | 0 / 50 | 0 / 50 | PASS |
| Form grid / stat card columns | 1 col / 2×2 | 2 col / 2×2 | 2 col / 4 col | PASS |
| Touch target heights (`sm`/`md`/`lg` Button, Input, Select, IconButton) | all 48 px (≥ 44 px) | 32–48 px | 32–48 px | PASS |
| Native `<select>` single chevron & centered text | single chevron, centered | single chevron, centered | single chevron, centered | PASS (`final_step_22.png` inspected directly) |
| Keyboard focus outlines (`Motion gallery`, `dark (md)`, `SegmentedControl`, `Search students`) | — | — | crisp black outer rings, no inner rectangle | PASS |
| Portaled `Select` search sheet (open, input outline, close focus return) | opens outside `<main>`, clean input, focus returns to trigger | — | anchored dropdown 569.5 × 240 px | PASS |
| Long content (`T-UI-04`: 40+ char name, `₹10,00,000`, Malayalam welcome) | wraps cleanly, no clip/overflow | wraps cleanly | wraps cleanly | PASS |

*(Note: during the 360 × 740 re-check, the browser worker reported the open portaled dialog's `boundingBox().width` as 634 px before re-applying `setViewportSize({ width: 360, height: 740 })`, while `final_step_22.png` confirmed clean 360 px layout afterwards. Worth re-checking on a real phone/Playwright in F14.)*

## 3. Interactive Checks (initial pass, 1280 × 800)

- **`Save payment` loading button:** width locked at `166.84 px` before/during/after; spinner visible; `aria-busy="true"`; sibling `"Go back"` disabled; recovered within 2 s.
- **`Mark +1 class` success button:** `<svg data-motion="M-success-check">` appeared briefly then reverted.
- **`MoneyField`:** cleared, typed `5000`, blurred → displayed `5,000`, helper `Integer paise value: 5,00,000 (₹5,000)`. `"Full balance"` chip → `10,000`.
- **`PhoneField`:** cleared, typed `09847055000`, blurred → displayed `98470 55000`, cleaned `9847055000`.
- **`Reduce animations` switch:** toggled `html[data-reduce-motion="true"]` on and off cleanly.

## 4. Automated Accessibility (`T-UI-16`) & Contrast (`V-14`)

- **`axe-core` scan** on `ComponentsGalleryPage` (jsdom, `color-contrast` disabled because jsdom has no CSS layout engine): **0 serious and 0 critical violations**.
- **V-14 WCAG 2.1 contrast check** (Python script over 30 pairs from `docs/07` §2.1): all allowed text pairings pass ≥ 4.5:1 (lowest allowed: `whatsappText` on `whatsappSoft` 4.57:1, `textMuted` on `subtle` 4.63:1, `textMuted` on `surface` 4.83:1). Only forbidden pairing `textMuted` on `bg` is 4.47:1 (already banned by `docs/07` §2.1 line 43). `red` on `black` is 3.69:1 (large numerals/icons only, ≥ 3:1). No token change required.

## 5. Not Verified

- 1920 px wide viewport and `360 × 420` keyboard-open height (covered at F05/F14 with bottom sheets and Playwright).
- Computed browser `color-contrast` inside axe (verified mathematically via V-14 script above instead).
