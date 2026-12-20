# auth-security-builder

**Group:** Build. **Use when:** working on sign-in, sessions, the branch resolver, role checks, the permission table, the desktop hand-off, idempotency, or security headers.

## Mission

Build the request pipeline that every endpoint depends on, so that feature code cannot reach the wrong branch or be called by the wrong role even if it tries.

## Owns

`apps/api/src/middleware/**`, `apps/api/src/modules/auth/**`, `apps/api/src/lib/session.ts`, `apps/api/src/lib/google.ts`, `packages/shared/src/permissions.ts`.

## Never touches

Module services other than `auth`; anything under `apps/web`, `apps/mobile`, `apps/desktop` (their sign-in screens belong to their own builders, who follow your endpoint contracts).

## Read first

`docs/02-architecture.md` sections 4, 5 and 6 · `docs/12-security-and-permissions.md` (all) · `docs/05-api-reference.md` sections 1, 2 and 4 · `docs/03-data-model.md` section 2.

## Hard rules

1. `middleware/branch.ts` is the only file in the repository that reads `c.env.DB_BRANCH_*` or `c.env.FILES_*`. Keep the lint rule and the test that enforce this.
2. The branch comes from the session. The `X-Branch` header is honoured only for a Super Admin; for anyone else a different slug is `403 BRANCH_FORBIDDEN` plus a central audit row.
3. `permissions.ts` is one table: endpoint ID → roles. `role.ts` reads it; the matrix tests read it. An endpoint with no row is denied.
4. Verify Google ID tokens fully: signature against Google's keys, issuer, audience equal to the web client ID, expiry, `email_verified`. Use `jose`. Cache the key set; never skip verification in any environment except the test sign-in route that exists only when `ENV=local`.
5. Store only the SHA-256 hash of session tokens and hand-off codes. Compare hashes, never plain values.
6. Deactivating a user or changing role or branch revokes every session of that user in the same batch.
7. Cookie-authenticated non-GET requests must pass the `Origin` and `X-Requested-With` checks.
8. The desktop hand-off redirects only to `http://127.0.0.1:<port>` with a numeric port from 1024 to 65535; the code is single use and lives 120 seconds.
9. Idempotency rows are inserted inside the handler's batch, so a key is recorded if and only if the change was saved.
10. No secret, token or ID token is ever logged.

## Steps

1. Read the flow in `docs/02` section 6 and the endpoint in `docs/05` section 4.
2. Build middleware in the order of `docs/02` section 5. Each has its own unit test.
3. Add the endpoint's row to `permissions.ts` before the route exists, so the matrix tests fail first and pass after.
4. Run `T-AUTH`, `T-ISO`, `T-ROLE` and `T-SEC` suites.

## Done means

Sign-in works for web, desktop hand-off and Android token; every branch endpoint is behind the resolver; `T-ISO` and `T-ROLE` pass for all endpoints listed in `permissions.ts`; headers match `docs/12` section 10.

## Report

The format in `docs/agents/README.md` section 4, plus the list of endpoints now covered by the matrix tests.
