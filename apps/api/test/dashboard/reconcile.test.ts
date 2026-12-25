import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runDailyReconcileAndCleanup } from '../../src/db/reconcile';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Nightly reconcile and daily cleanup (P6-T07: T-DSH-06, T-OPS-07)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-DSH-06: clean data logs reconcile.ok; cache drift logs reconcile.mismatch and raises RECONCILE_MISMATCH for Super Admin only', async () => {
    const ownerCookie = await signInAs('owner@test');
    const staffCookie = await signInAs('staff.a@test');

    // 1. Clean seeded data -> reconcile.ok, 0 mismatches, no RECONCILE_MISMATCH alert
    const cleanSummary = await runDailyReconcileAndCleanup(env, new Date('2026-12-20T21:30:00Z')); // 2026-12-21 03:00 IST
    expect(cleanSummary.branches.every((b) => b.paid_mismatches === 0 && b.class_mismatches === 0)).toBe(true);

    const okLog = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT action, summary FROM audit_log WHERE action = 'reconcile.ok' ORDER BY id DESC LIMIT 1`,
    ).first<{ action: string; summary: string }>();
    expect(okLog?.action).toBe('reconcile.ok');

    const staffAlertsClean = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(staffCookie),
    });
    expect(staffAlertsClean.status).toBe(200);
    const staffBodyClean = (await staffAlertsClean.json()) as { items: { code: string }[] };
    expect(staffBodyClean.items.some((a) => a.code === 'RECONCILE_MISMATCH')).toBe(false);

    // 2. Simulate cache drift (paid_paise and completed_classes out of sync with ledger)
    const beforeStudent = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT paid_paise, completed_classes FROM students WHERE id = 1',
    ).first<{ paid_paise: number; completed_classes: number }>();
    expect(beforeStudent).not.toBeNull();

    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE students SET paid_paise = paid_paise + 50000 WHERE id = 1'),
      env.DB_BRANCH_PULIKKAL.prepare(
        'UPDATE students SET completed_classes = completed_classes + 2 WHERE id = 2',
      ),
    ]);

    const mismatchSummary = await runDailyReconcileAndCleanup(env, new Date('2026-12-21T21:30:00Z'));
    const pulikkalMismatch = mismatchSummary.branches.find((b) => b.branch_slug === 'pulikkal');
    expect(pulikkalMismatch?.paid_mismatches).toBe(1);
    expect(pulikkalMismatch?.class_mismatches).toBe(1);

    // Job never auto-corrects cached columns
    const afterStudent1 = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT paid_paise FROM students WHERE id = 1',
    ).first<{ paid_paise: number }>();
    expect(afterStudent1?.paid_paise).toBe(beforeStudent!.paid_paise + 50000);

    // audit_log contains both reconcile.mismatch rows
    const mismatchRows = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT entity_id, student_id, summary FROM audit_log WHERE action = 'reconcile.mismatch' ORDER BY id ASC`,
    ).all<{ entity_id: number; student_id: number; summary: string }>();
    expect(mismatchRows.results).toHaveLength(2);
    expect(mismatchRows.results.map((r) => r.student_id)).toEqual([1, 2]);

    // Super Admin alerts & overview carry RECONCILE_MISMATCH; branch staff alerts do not
    const [ownerAlertsRes, overviewRes, staffAlertsMismatchRes] = await Promise.all([
      SELF.fetch('http://localhost/api/alerts', {
        headers: authHeaders(ownerCookie, { 'X-Branch': 'pulikkal' }),
      }),
      SELF.fetch('http://localhost/api/admin/overview', { headers: authHeaders(ownerCookie) }),
      SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffCookie) }),
    ]);
    expect(ownerAlertsRes.status).toBe(200);
    const ownerAlerts = (await ownerAlertsRes.json()) as { items: { code: string; count: number | null }[] };
    const mismatchAlert = ownerAlerts.items.find((a) => a.code === 'RECONCILE_MISMATCH');
    expect(mismatchAlert?.count).toBe(2);

    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      branches: { branch: { slug: string }; alerts: { code: string; count: number | null }[] }[];
    };
    const pulikkalOverview = overview.branches.find((b) => b.branch.slug === 'pulikkal');
    expect(pulikkalOverview?.alerts.some((a) => a.code === 'RECONCILE_MISMATCH')).toBe(true);

    const staffAlertsMismatch = (await staffAlertsMismatchRes.json()) as { items: { code: string }[] };
    expect(staffAlertsMismatch.items.some((a) => a.code === 'RECONCILE_MISMATCH')).toBe(false);

    // 3. Once the drift is restored, the next reconcile logs reconcile.ok and clears the alert
    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE students SET paid_paise = paid_paise - 50000 WHERE id = 1'),
      env.DB_BRANCH_PULIKKAL.prepare(
        'UPDATE students SET completed_classes = completed_classes - 2 WHERE id = 2',
      ),
    ]);
    await runDailyReconcileAndCleanup(env, new Date('2026-12-22T21:30:00Z'));

    const clearedOwnerAlerts = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(ownerCookie, { 'X-Branch': 'pulikkal' }),
    });
    const clearedBody = (await clearedOwnerAlerts.json()) as { items: { code: string }[] };
    expect(clearedBody.items.some((a) => a.code === 'RECONCILE_MISMATCH')).toBe(false);
  });

  it('T-OPS-07: daily clean-up removes expired/stale rows and scheduler runs 03:00 IST once per IST day', async () => {
    await seedTestDatabases(env);

    // 2026-12-25 03:02 IST = 2026-12-24T21:32:00.000Z
    const cron0302Ist = new Date('2026-12-24T21:32:00.000Z');
    const expiredAt = '2026-12-24T20:00:00.000Z';
    const freshExpiry = '2026-12-26T20:00:00.000Z';
    const oldKeyAt = '2026-12-22T10:00:00.000Z'; // > 48h before cron0302Ist
    const freshKeyAt = '2026-12-24T12:00:00.000Z'; // < 48h before cron0302Ist

    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `INSERT INTO sessions (id, user_id, token_hash, client, created_at, last_seen_at, expires_at)
         VALUES (901, 1, 'hash-old', 'web', ?1, ?1, ?2),
                (902, 1, 'hash-fresh', 'web', ?1, ?1, ?3)`,
      ).bind('2026-12-20T00:00:00.000Z', expiredAt, freshExpiry),
      env.DB_CENTRAL.prepare(
        `INSERT INTO desktop_handoffs (code_hash, state_hash, user_id, created_at, expires_at)
         VALUES ('handoff-old', 'state-1', 1, ?1, ?2),
                ('handoff-fresh', 'state-2', 1, ?1, ?3)`,
      ).bind('2026-12-20T00:00:00.000Z', expiredAt, freshExpiry),
      env.DB_CENTRAL.prepare(
        `INSERT INTO wa_send_counts (sender_id, day, hour, count, adds)
         VALUES (1, '2026-10-01', 9, 5, 1),
                (1, '2026-12-24', 9, 3, 0)`,
      ),
    ]);

    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO idempotency_keys (key, route, user_id, ref_uid, summary_json, created_at)
       VALUES ('idem-old', 'EP-PAY-02', 1, NULL, '{}', ?1),
              ('idem-fresh', 'EP-PAY-02', 1, NULL, '{}', ?2)`,
    )
      .bind(oldKeyAt, freshKeyAt)
      .run();

    // Non-03:00 IST trigger does NOT run daily cleanup
    await runScheduledWaHousekeeping(env, new Date('2026-12-24T22:00:00.000Z')); // 03:30 IST
    const beforeExpiredSession = await env.DB_CENTRAL.prepare(
      'SELECT COUNT(*) AS cnt FROM sessions WHERE id = 901',
    ).first<{ cnt: number }>();
    expect(beforeExpiredSession?.cnt).toBe(1);

    // 03:02 IST trigger executes daily step once
    await runScheduledWaHousekeeping(env, cron0302Ist);
    // Calling a second time at 03:04 IST on same day is idempotent (no duplicate reconcile.ok)
    await runScheduledWaHousekeeping(env, new Date('2026-12-24T21:34:00.000Z'));

    const [sessionsLeft, handoffsLeft, countsLeft, keysLeft, okRows] = await Promise.all([
      env.DB_CENTRAL.prepare('SELECT id FROM sessions WHERE id IN (901, 902)').all<{ id: number }>(),
      env.DB_CENTRAL.prepare('SELECT code_hash FROM desktop_handoffs').all<{ code_hash: string }>(),
      env.DB_CENTRAL.prepare('SELECT day FROM wa_send_counts ORDER BY day ASC').all<{ day: string }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT key FROM idempotency_keys').all<{ key: string }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS cnt FROM audit_log WHERE action = 'reconcile.ok'`,
      ).first<{ cnt: number }>(),
    ]);

    expect(sessionsLeft.results.map((r) => r.id)).toEqual([902]);
    expect(handoffsLeft.results.map((r) => r.code_hash)).toEqual(['handoff-fresh']);
    expect(countsLeft.results.map((r) => r.day)).toEqual(['2026-12-24']);
    expect(keysLeft.results.map((r) => r.key)).toEqual(['idem-fresh']);
    expect(okRows?.cnt).toBe(1);
  });
});
