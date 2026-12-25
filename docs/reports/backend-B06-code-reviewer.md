# Stage B06 Code Review Report

**Stage:** B06 · WhatsApp core, real half (`P4-T11` buildable code, `P4-T12` VPS scripts, `P4-T19` suites)
**Status:** `pass` locally (hardware/VPS/real-phone checks remain open for the owner before `P4-GATE` can close)

## Checks Verified

1. **`baileys-provider.ts` (`docs/06 §4.3, §4.4`):**
   - Uses `useSqliteAuthState({ dbPath, driver: 'node:sqlite' })` at `DATA_DIR/sender-{id}.sqlite` (zero `useMultiFileAuthState`).
   - Disconnect rules implemented accurately: `401` (`loggedOut`) closes & removes `sender-{id}.sqlite` + `-wal`/`-shm` and reports `logged_out`; `440` (`connectionReplaced`), `403`, and `411` stop without reconnect and report `disconnected`; `408`/`428`/`500`/`503` reconnect with backoff `5s -> 15s -> 45s -> 120s`; `515` (`restartRequired`) reconnects immediately.
   - `cachedGroupMetadata` implemented and passed to `makeWASocket`, updated from `groups.upsert`, `groups.update`, `groupCreate`, `groupGetInviteInfo`, and `groupMetadata`.
   - `addToGroup` checks `numberExists`, resolves JID (or `groupGetInviteInfo`), verifies sender admin status in cached/fresh `GroupMetadata`, and maps WhatsApp `200`/`409`/refusal statuses without retrying refused adds.
   - No `body` or raw phone numbers leaked to Baileys/gateway JSON logs (silent Baileys logger bridge + `maskPhone` / `target` redaction in `GatewayLogger`).
2. **Gateway Entrypoint & VPS Bundle (`apps/wa-gateway/src/index.ts`, `scripts/build.mjs`, `ops/vps/`):**
   - `WA_PROVIDER` defaults to `'baileys'` per `docs/15 §5` (`'fake'` remains available for local dev/tests).
   - `pnpm --filter @pulikkal/wa-gateway build` compiles TypeScript and `@pulikkal/shared` into standalone Node 22 ESM JS (`apps/wa-gateway/dist/index.js`).
   - `ops/vps/` service (`User=wagw`, `ufw` SSH-only, nightly `sqlite3 .backup` cron) matches `docs/15 §7`.
3. **Rule compliance:** No changes to `apps/api/migrations/*`, no `DB_BRANCH_*` outside `branch.ts`/`env.ts`, and only documented dependency `baileys@7.3.0` added.
