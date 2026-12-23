---
trigger: glob
description: Rules for the WhatsApp gateway service that runs on the VPS
globs: apps/wa-gateway/**
---

# WhatsApp gateway rules

Owner: `gateway-builder`. Brief: `docs/agents/gateway-builder.md`. Specification: `docs/06-whatsapp-automation.md` sections 4, 9, 11, 12.

1. The gateway sends what the API hands it, in order, and reports. It decides nothing about who, when or how many. Limits live in the API.
2. Outbound HTTPS only. No listening port.
3. All WhatsApp calls go through the `WaProvider` interface. Only `baileys-provider.ts` imports `baileys`. Tests use `fake-provider.ts`.
4. `baileys` 7.2.2 or later, Node 22.13 or later, Baileys' SQLite auth state, one file per sender. Never `useMultiFileAuthState`.
5. One socket per sender, one send at a time, a random gap between `gap_min_s` and `gap_max_s` after every attempt.
6. Journal each successful send before acking. A leased `uid` already in the journal is acked `sent` and not sent again.
7. Check `expires_at` before sending. Check a number is on WhatsApp before its first message.
8. Follow the disconnect table in `docs/06` section 4.3. Never reconnect after "logged out" or "replaced".
9. Add a student to a group only in `addToGroup`, for one `add_member` job and one student at a time, after checking that the sender is an admin of the group (BR-WA-52, BR-WA-54, D-103). Never from a list, and never retry an add that WhatsApp refused. Otherwise students join by link.
10. Logs: JSON, no message bodies, phone numbers masked to the last four digits. Session files and the secret are never committed or printed.
