# Stage F25 · Groups at enrolment (D-113)

Result: partial.

Built: documents (D-113 and 13 files), shared contracts, mock API, web, Android, backend prompt stage B11.

Commands (2026-12-27): `pnpm lint` clean; typecheck clean for shared, mock-api, web, mobile; tests: shared 239, mock-api 165, web 329, mobile 128, all passed.

Not verified / open:
- `apps/api` and `apps/wa-gateway` still use the old shapes: `pnpm --filter api typecheck` fails (EP-STU-07 group fields and others). This is the backend work of P5-T24 and P5-T25, stage B11 of `backend-prompt.md`.
- No screen was looked at in a browser or on a phone. The screen check at 360 and 1280 px (F25-S07) is not done.
- Playwright specs `e2e/flows/t-e2e-18.spec.ts`, `t-e2e-19.spec.ts` and `e2e/real/phase-5.spec.ts` still drive the removed UI and were not run or changed.
- The mock's "Check who joined" cannot clear a member marked added who is absent from the group (the mock has no real member list); T-GRP-36 and T-GRP-37 are proved only on the real API.
- Warnings after an enrolment are persistent toasts on web, not a warning panel with a "Groups" link as docs/09 says.
- BR-WA-49 changed along the way: a post to the group chat is now allowed for a `manual` group (the gateway finds the chat from the link).
