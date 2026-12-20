# Responsive & Accessibility Check — Stage F05 (`P1-T10` · `/dev/components`)

**Date:** 2026-12-20
**Page:** `http://localhost:5173/dev/components` (mock mode)
**Widths checked:** 360 × 740, 360 × 420 (keyboard-open), 768 × 1024, 1280 × 800, 1920 × 1080

## 1. Initial Pass Findings (fixed)

1. **`Dialog` focus return on `Esc` close (1280 × 800):** Controlled `<Dialog>` dropped focus instead of returning it to `"Open md dialog"`. **Fixed** via explicit `openerRef` restoration in `onCloseAutoFocus` (same added to `Drawer`).
2. **`QrCode` circular countdown ring occluded by square QR corners:** **Fixed** by switching to a rounded-rect `<rect rx="14">` countdown SVG wrapping cleanly outside the white quiet-zone container (`6 px` clearance on all sides).
3. **Dropzone `axe-core` critical/serious violations (`label`, `nested-interactive`):** **Fixed** by moving hidden `<input type="file">` outside `<div role="button">` and adding `aria-label`s.

## 2. Verified Results Across All Widths

| Check | 360 × 740 | 360 × 420 | 768 × 1024 | 1280 × 800 | 1920 × 1080 | Result |
|---|---|---|---|---|---|---|
| Horizontal overflow | 345 ≤ 360 px | 330 ≤ 360 px | 753 ≤ 768 px | 1265 ≤ 1280 px | 1905 ≤ 1920 px | PASS |
| Console errors / failed requests | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 12-student `DataTable` mode | `role="list"` cards | — | `<table>` | `<table>` | `<table>` | PASS |
| Long content (40-char name, `₹10,00,000`, Malayalam) | wraps cleanly | — | wraps cleanly | wraps cleanly | wraps cleanly | PASS |
| Report `scroll` table | internal scroll | — | `<table>` | `<table>` | `<table>` | PASS |
| `Tabs` horizontal scroll | scrolls inside bar | — | fits | fits | fits | PASS |
| `Dropzone` photo buttons at 360 px | `"Take photo"` 131.5×48, `"Choose file"` 131.5×48 | — | drop area | drop area | drop area | PASS |
| `Stepper` mode | `"Step 2 of 4 · Columns"` + bar | — | horizontal circles | horizontal circles | horizontal circles | PASS |
| `Dialog` / `Drawer` focus return | — | — | — | Esc/Close returns focus to trigger | — | PASS |
| Long dirty form sheet (`360 × 420`) | — | internal scroll, `"Save student"` visible | — | — | — | PASS |
| `QrCode` rounded-rect countdown border | zero corner overlap (`final_step_49.png`) | — | — | zero corner overlap | — | PASS |
| `WaPreview` Malayalam wrapping | fits cleanly inside 313 px card | — | — | fits cleanly | — | PASS |
| `axe-core` T-UI-16 (jsdom) | 0 serious / 0 critical | — | — | — | — | PASS |

*(Note: when an undismissed persistent error toast was active at 360 × 420, it overlapped the secondary `"Close"` button under `"Save student"` in the sheet footer, while `"Save student"` remained uncovered and reachable.)*

## 3. Not Verified

- Browser-engine computed `color-contrast` inside axe (jsdom lacks CSS layout; V-14 verified mathematically in F04).
- Physical print preview / PDF output of `print.css` (first used by `SCR-RECEIPT` in F09 and `SCR-REPORTS` in F12).
