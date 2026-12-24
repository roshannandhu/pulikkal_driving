# Stage B05 Code Review Report

**Stage:** B05 · WhatsApp core, API half (`P4-T03`–`T09`, `P4-T13`–`T18`, `P4-T21`–`T23`)
**Status:** `pass` (all 6 `must fix` and 6 `should fix` items closed and re-checked; 3 non-blocking `note` items remain)

## Findings & Resolution

### Must-fix items (6 / 6 closed)

1. **MF1 — `EP-GW-01` omitted unreported senders (`T-GW-02`):** Closed in `apps/api/src/wa/gateway.routes.ts` (`reportBySenderId` lookup while iterating every `wa_senders` row sorted by `id`; unreported senders receive `jobs: []`). Verified in `apps/api/test/wa/wa.test.ts`.
2. **MF2 — `EP-GW-01` cleared `desired = 'logout'` while sender still reported `connected`:** Closed in `apps/api/src/wa/gateway.routes.ts` (`nextDesired = existing.desired === 'logout' ? 'logout' : 'idle'`). Verified in `apps/api/test/wa/wa.test.ts`.
3. **MF3 — `TEMPLATE_POLICY` priorities & lifetimes (`docs/06 §5.1`, `BR-WA-35`):** Closed in `apps/api/src/wa/enqueue.ts` (`payment_*` / `refund_issued` priority 1 & 48h; `welcome` / `extra_classes` priority 2 & 48h; `group_invite` priority 2 & 72h; reminders/safety notices priority 3 & 24h; `fee_reminder` priority 4 & 36h).
4. **MF4 — `estimateSendWindow` algorithm (`docs/06 §7.1`, `T-WA-LIM-09`):** Closed in `apps/api/src/wa/limits.ts` with exact hour-by-hour `perHourEffective = min(per_hour, floor(3600 / avgGapSec))` window & cap walk. Verified in `apps/api/test/wa/wa-limits-and-flows.test.ts`.
5. **MF5 — `EP-WA-07` (`retry`) and `EP-WA-09` (`mark-sent`) allowed `'skipped'` rows:** Closed in `apps/api/src/wa/outbox.ts` (`retry` restricted to `failed | expired`; `mark-sent` restricted to `pending | failed | expired`). Verified in `apps/api/test/wa/wa-limits-and-flows.test.ts`.
6. **MF6 — `SessionManager` ignored `qr -> code` switch while already `pairing`:** Closed in `apps/wa-gateway/src/sessions.ts` (`activeLinkKey` comparison restarts `provider.link(...)` when method or phone changes). Verified in `apps/wa-gateway/test/gateway.test.ts`.

### Should-fix items (6 / 6 closed)

1. **SF1 — Bulk import `wa_templates` lookup inside loop (`T-OPS-12`):** Closed via `templateOverride` loaded once before the loop in `apps/api/src/modules/students/import.service.ts` and `apps/api/src/wa/enqueue.ts`.
2. **SF2 — Multi-branch `pendingAhead` in `getBranchWaEstimate` and `toManualLink` `91` prefix:** Closed in `apps/api/src/wa/senders.ts` and `apps/api/src/wa/outbox.ts`.
3. **SF3 — `EP-GW-01` filtered to `o.job = 'message'` in B05:** Closed in `apps/api/src/wa/gateway.routes.ts`.
4. **SF4 — Batched `skipped` updates & per-branch atomic lease cap guard:** Closed in `apps/api/src/wa/gateway.routes.ts`.
5. **SF5 — `listBranchOutbox` `LIKE` escaping:** Closed using `escapeLike` with `ESCAPE '\\'` in `apps/api/src/wa/outbox.ts`.
6. **SF6 — `deleteSenderForAdmin` FK cleanup on `wa_send_counts`:** Closed in `apps/api/src/wa/senders.ts` and verified in `apps/api/test/wa/wa.test.ts`.

### Open notes (3 non-blocking)

1. `wa_outbox.target` stores `91` + 10 digits (`apps/api/src/wa/enqueue.ts`), whereas `docs/03-data-model.md` §3.9 notes a 10-digit phone (`toManualLink` handles both formats cleanly).
2. The single-statement SQL lease guard in `EP-GW-01` prevents concurrent quota overshoot within each branch database; multi-branch shared senders remain coordinated across pulls via `leasedAcrossBranches`.
3. Minor comment text (`72h`) in `apps/api/test/wa/wa.test.ts` above a 96.5h expiry step (payment expiry is 48h).
