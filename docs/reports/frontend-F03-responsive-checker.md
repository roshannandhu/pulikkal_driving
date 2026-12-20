# Stage F03 — Responsive Check (`responsive-checker`)

**Screen:** `/dev/motion` (`MotionGalleryPage`)  
**Checked via:** browser subagent at `360×740`, `768×1024`, and `1280×800` (mock mode).

## Findings
| Screen | Role | Width | Problem | Severity | Screenshot |
|---|---|---|---|---|---|
| — | dev | 360 / 768 / 1280 | No overflow, clipping, or overlap observed | none | — |

## Coverage table
| Screen | Width | Horizontal overflow | Fonts (Inter / Barlow Condensed / Malayalam) | Replay & Reduce animations | Console / Network errors |
|---|---|---|---|---|---|
| `/dev/motion` | 360×740 | None (`345px` inside `360px`) | All 3 visible and readable | Replay targets `92.4×44px`; label `179.2×44px`; 1 flat lane | 0 / 0 |
| `/dev/motion` | 768×1024 | None (`753px` inside `768px`) | All 3 visible and readable | 3-lane perspective active | 0 / 0 |
| `/dev/motion` | 1280×800 | None (`1265px` inside `1280px`) | All 3 visible and readable | Replayed M-page, CountUp, LoginIntro; Reduce animations ON → no layout shift | 0 / 0 (50/50 OK) |

## Not checked
- OS-level `prefers-reduced-motion: reduce` inside a real OS toggle (covered by jsdom tests in `motion.test.tsx`).
- 4× CPU trace (scheduled for signature moments in Stage F06).
