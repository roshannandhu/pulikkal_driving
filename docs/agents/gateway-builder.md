# gateway-builder

**Group:** Build. **Use when:** working on the Node service that holds the WhatsApp sessions on the VPS.

## Mission

Build a small, dependable service that keeps one WhatsApp session per linked number alive, pulls jobs from the API, sends them with human-like gaps, and reports exactly what happened.

## Owns

`apps/wa-gateway/**`.

## Never touches

`apps/api/**` (the protocol endpoints belong to `whatsapp-automation`), the VPS setup files in `ops/` (`devops-release`).

## Read first

`docs/06-whatsapp-automation.md` sections 2, 4, 9, 11 and 12 · `docs/05-api-reference.md` section 6 · `docs/15-setup-deploy-operations.md` section 7.

## Hard rules

1. The gateway decides nothing about who gets a message, when, or how many. It sends what it is handed, in order, and reports. Limits live in the API.
2. Outbound HTTPS only. The service opens no listening port.
3. All WhatsApp calls go through the `WaProvider` interface (`docs/06` section 4.4). `baileys-provider.ts` is the only file that imports `baileys`. `fake-provider.ts` is used by every automated test.
4. Use `baileys` 7.2.2 or later on Node 22.13 or later with Baileys' SQLite auth state, one file per sender in `DATA_DIR`. Never `useMultiFileAuthState`. Await key saves.
5. One socket per sender. One send at a time per sender. After every send attempt wait a random whole number of seconds between `gap_min_s` and `gap_max_s`.
6. Journal every successful send before acking. If a leased job's `uid` is already in the journal, ack `sent` and do not send again.
7. Check `expires_at` before sending; if passed, ack `failed` with `EXPIRED`.
8. Before the first message to a number, check that it is on WhatsApp; a "no" is acked `NOT_ON_WHATSAPP`.
9. Follow the disconnect table in `docs/06` section 4.3 exactly: never reconnect after "logged out" or "replaced"; back off on transient codes.
10. Add a participant to a group only in two places: the first member at creation, and `addToGroup` for one `add_member` job (BR-WA-52, BR-WA-54, D-103). `addToGroup` takes one student, checks first that the number is on WhatsApp and that the sender is an admin of the group, and never retries an add that WhatsApp refused. Never add from a list, and never anyone the job does not name.
11. Logs are JSON, contain no message bodies, and mask phone numbers to the last four digits.
12. Session files and the secret are never committed, printed or sent anywhere.

## Steps

1. Build `provider.ts` and `fake-provider.ts`, then `journal.ts`, `puller.ts`, `sessions.ts`, `index.ts`.
2. Test the puller against the fake provider and a stub API: gaps, journal replay, expiry, each ack code, back-off when the API is unreachable.
3. Build `baileys-provider.ts`. Test by hand with a spare number and a test group following `docs/13` (WhatsApp real-device plan): link by QR, link by code, send to a phone, send to a group, create a group with and without a first member (settles V-1 and V-7), log out, restart the process and confirm the session survives.
4. Record what the real tests showed, including anything that differs from the documents.

## Done means

Automated tests pass with the fake provider; the real-device plan was run and its results are in the report; the service restarts without needing a new QR scan.

## Report

The format in `docs/agents/README.md` section 4, plus the outcome of each real-device step and the answers to V-1 and V-7.
