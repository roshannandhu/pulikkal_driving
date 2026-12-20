# Responsive & Interactive Check — Stage F06 (`P3-T08`, `P6-T14` · `/dev/motion`)

**Date:** 2026-12-20
**Page:** `http://localhost:5173/dev/motion` (mock mode)
**Widths checked:** 1280 × 800, 360 × 740

## Results

| Check | 1280 × 800 | 360 × 740 | Result |
|---|---|---|---|
| Console errors / failed requests | 0 / 0 (50 requests, HTTP 200) | 0 / 0 | PASS |
| Horizontal overflow | 1265 ≤ 1280 px | 345 ≤ 360 px | PASS |
| `M-class-tick`: `+1` (12→13), rapid double-tap (13→15), `−1` (15→14) | unblocked, accurate | — | PASS |
| `M-class-tick`: `Simulate failure` | error alert shown, count stays 14 / 25 | — | PASS |
| `M-course-complete`: `Jump to 24/25` → `+1 class` | green ring, `COMPLETED` stamp, toast notice | clean, zero clip | PASS |
| `M-payment-saved`: `Save payment` → `PLK-R-000142` | ₹3,000, Paid ₹8,000, Balance ₹2,000, replay resets | clean | PASS |
| `P6-T14` refetch vs month change | refetch keeps `runKey: 0`; month switch increments `runKey: 1` | — | PASS |
| `Recharts isAnimationActive` | `true` | `false` | PASS |
| `Reduce animations` switch ON | — | `html[data-reduce-motion="true"]`, `data-reduced="true"` | PASS |

## Minor Finding Fixed

- `"1 classes left"` at `24 / 25` fixed to `"1 class left"` in `gallery.page.tsx`.

## Not Verified

- 4× CPU-throttled Chrome DevTools Performance frame-drop trace (`docs/08` §9 item 2) cannot be captured inside the sandboxed browser worker; recommended for the owner or F14 Playwright/manual desktop check.
- Post-fix visual re-open in browser was skipped because the only visual change was pluralizing `"1 class left"` and internal animation timing/overlap fixes verified via `motion.test.tsx`.
