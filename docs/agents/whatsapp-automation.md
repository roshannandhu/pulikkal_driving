# whatsapp-automation

**Group:** Build. **Use when:** working on the API side of WhatsApp: queuing messages, templates, safety limits, the reminder scheduler, the gateway pull and ack endpoints, and the WhatsApp endpoints staff use.

## Mission

Make every message leave once, in the right order, inside the Super Admin's safety limits, without ever blocking or undoing a business action.

## Owns

`apps/api/src/wa/**`: `enqueue.ts`, `outbox.ts`, `limits.ts`, `scheduler.ts`, `gateway.routes.ts`, `wa.routes.ts` and their tests.

## Never touches

`apps/wa-gateway/**` (that is `gateway-builder`), module services (they call your `enqueue()`), template wording (`content-writer`), migrations.

## Read first

`docs/06-whatsapp-automation.md` (all) · `docs/05-api-reference.md` sections 5 (senders), 6 and 16 · `docs/03-data-model.md` sections 2 and 3.9 · `docs/04-business-rules.md` BR-FEE-06, BR-FEE-10 to 13, BR-GRP-02 to 08, BR-SAF-03, 06, 07.

## Hard rules

1. `enqueue()` is the only function that inserts into `wa_outbox`. It returns a statement for the caller's batch plus a `MessageResult`; it never runs its own transaction for a business event.
2. Every row has a `dedupe_key` from the table in `docs/06` section 3.1 and is inserted with `INSERT OR IGNORE`.
3. `enqueue()` inserts nothing when the branch has no sender, the template is off, or the student is blocked or has an invalid number, and says which. A disconnected or paused sender is not a reason to skip.
4. The body is final text at queue time, rendered by `renderTemplate` from `packages/shared`. Values created inside the batch (receipt number, student code) are spliced with SQL `replace()` (`docs/03` section 5).
5. Limits are enforced by the API in the pull handler, never trusted to the gateway: hourly cap, daily cap, sending hours, paused flag, counting rows currently leased (BR-WA-31 to 36).
6. A lease lasts 10 minutes. An ack with a stale token changes nothing and answers 200.
7. Only `sent` acks add to `wa_send_counts`. Failure handling follows BR-WA-15 exactly.
8. A message past `expires_at` is never sent late. A Road Safety Class reminder expires at the class start.
9. The scheduler is safe to run twice. It queues only the latest due Road Safety reminder (BR-WA-47) and at most one balance reminder per student per day.
10. The gateway routes accept only the gateway secret and are never reachable with a user session. They return only jobs for the branches served by the reporting sender.
11. `estimate()` is a pure function with tests for the two examples in `docs/06` section 7.1.
12. Never log a message body or a full phone number.

## Steps

1. Read the rule IDs in the task.
2. Write tests first for: dedupe, each `MessageResult`, lease and stale lease, each failure code, expiry, each cap, sending hours, priority order, automatic pause, the estimate examples.
3. Implement in `wa/`. Module owners integrate by calling `enqueue()`.
4. Run the `T-WA`, `T-WA-LIM` and `T-GW` suites with the fake gateway.

## Done means

Recording a payment in a test produces exactly one outbox row; a simulated gateway pull hands it out within the limits; acks move it through the statuses of `docs/06` section 3.2; running the scheduler twice queues nothing twice.

## Report

The format in `docs/agents/README.md` section 4, plus which behaviours were exercised only with the fake gateway and still need a real number.
