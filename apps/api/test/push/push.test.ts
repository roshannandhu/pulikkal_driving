import { SELF, env } from 'cloudflare:test';
import { PERMISSIONS, type EndpointId } from '@pulikkal/shared/permissions';
import { pushTokenDeleteRequestSchema, pushTokenRequestSchema } from '@pulikkal/shared/schemas/auth';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/lib/password';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runBranchPushScan, runCentralPushScan } from '../../src/modules/push/scan';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { SAMPLE_PASSWORD, authHeaders, seedTestDatabases, signInAs } from '../seed';

interface CapturedMessage {
  to: string;
  title: string;
  body: string;
  data: { path: string; channel: string; branch?: string };
  channelId: string;
  sound: string;
}

function makeStubPushFetch(options?: {
  status?: number;
  throwError?: Error;
  ticketOverride?: (msg: CapturedMessage, index: number) => { status: string; details?: { error?: string } };
}) {
  const batches: CapturedMessage[][] = [];
  const fetchFn: typeof fetch = async (_input, init) => {
    if (options?.throwError) {
      throw options.throwError;
    }
    const batch = JSON.parse(String(init?.body ?? '[]')) as CapturedMessage[];
    batches.push(batch);
    if (options?.status && options.status >= 400) {
      return new Response('Expo error', { status: options.status });
    }
    const data = batch.map((msg, idx) =>
      options?.ticketOverride ? options.ticketOverride(msg, idx) : { status: 'ok' },
    );
    return Response.json({ data });
  };
  return {
    fetchFn,
    batches,
    allMessages: () => batches.flat(),
  };
}

async function initAllCursorsToCurrentMax(at = DEFAULT_TEST_CLOCK): Promise<void> {
  const [pMax, b2Max, cMax] = await Promise.all([
    env.DB_BRANCH_PULIKKAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM audit_log').first<{ m: number }>(),
    env.DB_BRANCH_BRANCH2.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM audit_log').first<{ m: number }>(),
    env.DB_CENTRAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM admin_audit_log').first<{ m: number }>(),
  ]);
  await env.DB_CENTRAL.batch([
    env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES ('push.cursor.pulikkal', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(String(pMax?.m ?? 0), at),
    env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES ('push.cursor.branch2', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(String(b2Max?.m ?? 0), at),
    env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES ('push.cursor.central', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(String(cMax?.m ?? 0), at),
    env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES ('push.wa.pulikkal', 'ok', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(at),
  ]);
}

async function registerToken(
  session: { cookie?: string; token?: string },
  token: string,
  deviceLabel?: string,
) {
  return SELF.fetch('http://example.com/api/me/push-token', {
    method: 'PUT',
    headers: authHeaders(session, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(deviceLabel !== undefined ? { token, device_label: deviceLabel } : { token }),
  });
}

describe('Push notifications & D-119 (T-PSH-01..14, T-MOCK-06 parity)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
    const pwHash = await hashPassword(SAMPLE_PASSWORD);
    await env.DB_CENTRAL.prepare(
      `INSERT OR IGNORE INTO users (id, email, name, role, branch_id, staff_id, active, created_at, username, password_hash, password_set_at)
       VALUES
         (8, 'staff.a2@test', 'Priya Two', 'staff', 1, 3, 1, '2026-12-20T04:30:00Z', 'staff.a2', ?1, '2026-12-20T04:30:00Z'),
         (9, 'instructor.a2@test', 'Suresh', 'instructor', 1, 2, 1, '2026-12-20T04:30:00Z', 'instructor.a2', ?1, '2026-12-20T04:30:00Z'),
         (10, 'owner2@test', 'Owner Two', 'super_admin', NULL, NULL, 1, '2026-12-20T04:30:00Z', 'owner2', ?1, '2026-12-20T04:30:00Z')`,
    )
      .bind(pwHash)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE staff SET user_id = 9 WHERE id = 2').run();
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare('DELETE FROM push_tokens'),
      env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key LIKE 'push.%'"),
      env.DB_CENTRAL.prepare(
        "UPDATE wa_senders SET status = 'connected', paused = 0, consecutive_failures = 0 WHERE id = 1",
      ),
      env.DB_CENTRAL.prepare(
        "UPDATE users SET failed_logins = 0, locked_until = NULL, branch_id = 1, staff_id = 3, active = 1 WHERE email IN ('staff.a@test', 'staff.a2@test')",
      ),
      env.DB_CENTRAL.prepare('DELETE FROM password_resets'),
    ]);
    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare("DELETE FROM wa_outbox WHERE uid IN ('fail-t09', 't10-exp-p')"),
      env.DB_BRANCH_PULIKKAL.prepare(
        "UPDATE students SET stage = 'test_scheduled', test_date = '2026-12-23' WHERE id = 3",
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        "UPDATE students SET stage = 'test_scheduled', test_date = '2026-12-27' WHERE id = 4",
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        "UPDATE students SET stage = 'enrolled', test_date = NULL, licence_no = NULL, licence_issued_on = NULL WHERE id = 6",
      ),
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE students SET instructor_staff_id = NULL WHERE id = 8'),
      env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET test_date = NULL WHERE id IN (1, 2)"),
      // D-129 (docs/13 section 2): the seed's A04 has not joined its group, which raises the daily push "WhatsApp
      // group" from 10:00. Only T-PSH-16 (groups-not-joined.test.ts) wants it; here A04 is marked added.
      env.DB_BRANCH_PULIKKAL.prepare("UPDATE group_members SET wa_added_at = '2026-12-20T04:30:00Z' WHERE id = 3"),
    ]);
    await env.DB_BRANCH_BRANCH2.batch([
      env.DB_BRANCH_BRANCH2.prepare("UPDATE group_members SET wa_added_at = '2026-12-20T04:30:00Z' WHERE id = 3"),
      env.DB_BRANCH_BRANCH2.prepare("DELETE FROM wa_outbox WHERE uid = 't10-exp-b2'"),
      env.DB_BRANCH_BRANCH2.prepare('UPDATE students SET test_date = NULL WHERE id = 1'),
      env.DB_BRANCH_BRANCH2.prepare("UPDATE students SET test_date = '2026-12-21' WHERE id = 5"),
    ]);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-PSH-01 & T-MOCK-06: EP-PUSH-01 upserts, moves token across users, validates inputs, allows all 4 roles, writes no audit or branch rows', async () => {
    const owner = await signInAs('owner@test', 'android');
    const staff = await signInAs('staff.a@test', 'android');
    const instructor = await signInAs('instructor.a@test', 'android');
    const vehicle = await signInAs('vehicle.a@test', 'android');

    const auditBefore = await env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM audit_log').first<{ c: number }>();
    const adminAuditBefore = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM admin_audit_log').first<{ c: number }>();

    const tokenX = 'ExponentPushToken[token-x-device-001]';
    const r1 = await registerToken(staff, tokenX, 'Pixel 7');
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ ok: true });

    const row1 = await env.DB_CENTRAL.prepare(
      'SELECT user_id, device_label, created_at, last_seen_at, disabled_at FROM push_tokens WHERE token = ?1',
    )
      .bind(tokenX)
      .first<{ user_id: number; device_label: string; created_at: string; last_seen_at: string; disabled_at: string | null }>();
    expect(row1).toEqual({
      user_id: 2,
      device_label: 'Pixel 7',
      created_at: new Date(DEFAULT_TEST_CLOCK).toISOString(),
      last_seen_at: new Date(DEFAULT_TEST_CLOCK).toISOString(),
      disabled_at: null,
    });

    // Advance clock 5 min, re-register same token with new label.
    setTestClock('2026-12-20T04:35:00.000Z');
    const r2 = await registerToken(staff, tokenX, 'Pixel 7 Pro');
    expect(r2.status).toBe(200);
    const row2 = await env.DB_CENTRAL.prepare(
      'SELECT COUNT(*) AS c, MAX(user_id) AS uid, MAX(device_label) AS lbl, MAX(last_seen_at) AS seen FROM push_tokens WHERE token = ?1',
    )
      .bind(tokenX)
      .first<{ c: number; uid: number; lbl: string; seen: string }>();
    expect(row2).toEqual({
      c: 1,
      uid: 2,
      lbl: 'Pixel 7 Pro',
      seen: '2026-12-20T04:35:00.000Z',
    });

    // Instructor registers the same token X: moves from staff.a to instructor.a!
    const r3 = await registerToken(instructor, tokenX, 'Arun Phone');
    expect(r3.status).toBe(200);
    const staffTokens = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM push_tokens WHERE user_id = 2').first<{ c: number }>();
    expect(staffTokens?.c).toBe(0);
    const instRow = await env.DB_CENTRAL.prepare('SELECT user_id, device_label FROM push_tokens WHERE token = ?1')
      .bind(tokenX)
      .first<{ user_id: number; device_label: string }>();
    expect(instRow).toEqual({ user_id: 3, device_label: 'Arun Phone' });

    // Owner and Vehicle In-charge can register tokens too (T-MOCK-06 parity).
    expect((await registerToken(owner, 'ExponentPushToken[owner-001]')).status).toBe(200);
    expect((await registerToken(vehicle, 'ExponentPushToken[vehicle-001]')).status).toBe(200);

    // Validation errors: 9 chars, 201 chars, label 61 chars -> 400 VALIDATION.
    expect((await registerToken(staff, '123456789')).status).toBe(400);
    expect((await registerToken(staff, 'x'.repeat(201))).status).toBe(400);
    expect((await registerToken(staff, 'ExponentPushToken[valid-token]', 'l'.repeat(61))).status).toBe(400);

    // Unauthenticated -> 401 UNAUTHENTICATED.
    const unauth = await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenX }),
    });
    expect(unauth.status).toBe(401);

    const auditAfter = await env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM audit_log').first<{ c: number }>();
    const adminAuditAfter = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM admin_audit_log').first<{ c: number }>();
    expect(auditAfter?.c).toBe(auditBefore?.c);
    expect(adminAuditAfter?.c).toBe(adminAuditBefore?.c);
  });

  it('T-PSH-02: EP-PUSH-02 deletes caller token, ignores foreign tokens, and EP-AUTH-03 alone preserves tokens', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const staffB = await signInAs('staff.b@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');

    const tokenX = 'ExponentPushToken[staff-a-phone-x]';
    const tokenY = 'ExponentPushToken[staff-a-phone-y]';
    const tokenZ = 'ExponentPushToken[staff-b-phone-z]';
    await registerToken(staffA, tokenX);
    await registerToken(staffA, tokenY);
    await registerToken(staffB, tokenZ);
    await initAllCursorsToCurrentMax();

    // Remove X, then logout session, then attempt to delete Z (owned by staff.b).
    const delX = await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token: tokenX }),
    });
    expect(delX.status).toBe(200);
    expect(await delX.json()).toEqual({ ok: true });

    const delZ = await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token: tokenZ }),
    });
    expect(delZ.status).toBe(200);
    expect(await delZ.json()).toEqual({ ok: true });

    const logoutRes = await SELF.fetch('http://example.com/api/auth/logout', {
      method: 'POST',
      headers: authHeaders(staffA),
    });
    expect(logoutRes.status).toBe(204);

    // X deleted, Y & Z intact.
    const remaining = await env.DB_CENTRAL.prepare('SELECT token FROM push_tokens ORDER BY id ASC').all<{ token: string }>();
    expect(remaining.results.map((r) => r.token)).toEqual([tokenY, tokenZ]);

    // Trigger event by staff.a2 -> only Y receives push.
    const stageRes = await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'test_failed' }),
    });
    expect(stageRes.status).toBe(200);

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });
    expect(stub.allMessages().map((m) => m.to)).toEqual([tokenY]);
  });

  it('T-PSH-03, T-PSH-04, T-PSH-05: branch isolation, role reach, own-action exclusion, and multi-device delivery', async () => {
    const owner = await signInAs('owner@test', 'android');
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const staffB = await signInAs('staff.b@test', 'android');

    const tOwner = 'ExponentPushToken[owner-psh03]';
    const tStaffAx = 'ExponentPushToken[staffa-x-psh03]';
    const tStaffAy = 'ExponentPushToken[staffa-y-psh03]';
    const tStaffA2 = 'ExponentPushToken[staffa2-psh03]';
    const tStaffB = 'ExponentPushToken[staffb-psh03]';

    await registerToken(owner, tOwner);
    await registerToken(staffA, tStaffAx);
    await registerToken(staffA, tStaffAy);
    await registerToken(staffA2, tStaffA2);
    await registerToken(staffB, tStaffB);
    await initAllCursorsToCurrentMax();

    // staff.a2 sets student #6 to test_failed (notifies staff.a on both phones, NOT staff.a2, NOT staff.b).
    const sRes = await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'test_failed' }),
    });
    expect(sRes.status).toBe(200);

    // staff.a records a refund in pulikkal (notifies owner only, NOT staff.a, NOT staff.b).
    const refRes = await SELF.fetch('http://example.com/api/students/2/refunds', {
      method: 'POST',
      headers: authHeaders(staffA, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'psh-03-refund',
      }),
      body: JSON.stringify({ amount_paise: 100000, method: 'cash', reason: 'Schedule change' }),
    });
    expect(refRes.status).toBe(200);

    // staff.a sets student #6 back to test_passed (notifies staff.a2, NOT staff.a).
    const pRes = await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staffA, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'test_passed' }),
    });
    expect(pRes.status).toBe(200);

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });

    const msgs = stub.allMessages();
    expect(msgs.filter((m) => m.to === tStaffB)).toEqual([]);
    expect(msgs.filter((m) => m.to === tOwner)).toEqual([
      {
        to: tOwner,
        title: 'Refund recorded',
        body: '1 refund. Open the app.',
        data: { path: '/(staff)/(tabs)/payments', branch: 'pulikkal', channel: 'money' },
        channelId: 'money',
        sound: 'default',
      },
    ]);
    // Both phones of staff.a get "Test failed", neither gets "Test passed".
    expect(msgs.filter((m) => m.to === tStaffAx || m.to === tStaffAy)).toEqual([
      {
        to: tStaffAx,
        title: 'Test failed',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/students', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
      {
        to: tStaffAy,
        title: 'Test failed',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/students', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);
    // staff.a2 gets "Test passed" from staff.a's action, NOT "Test failed" from own action.
    expect(msgs.filter((m) => m.to === tStaffA2)).toEqual([
      {
        to: tStaffA2,
        title: 'Test passed',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/students', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);
  });

  it('T-PSH-06: quiet hours 21:00..07:00 IST suppress pushes and hold cursors until 07:00 While you were away summary', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const tStaffA = 'ExponentPushToken[staffa-quiet]';
    await registerToken(staffA, tStaffA);
    await initAllCursorsToCurrentMax();
    const initialCursorRow = await env.DB_CENTRAL.prepare(
      "SELECT value FROM system_kv WHERE key = 'push.cursor.pulikkal'",
    ).first<{ value: string }>();

    // 22:30 IST on 2026-12-20 == 2026-12-20T17:00:00Z
    setTestClock('2026-12-20T17:00:00.000Z');
    for (const sId of [6, 3, 4]) {
      const r = await SELF.fetch(`http://example.com/api/students/${sId}`, {
        method: 'PATCH',
        headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
        body: JSON.stringify({ stage: 'test_failed' }),
      });
      expect(r.status).toBe(200);
    }

    // Scans at 22:35 IST and 06:55 IST next day send nothing and keep cursor unchanged.
    const quietStub1 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T17:05:00.000Z'), { pushFetch: quietStub1.fetchFn });
    const quietStub2 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-21T01:25:00.000Z'), { pushFetch: quietStub2.fetchFn });
    expect(quietStub1.allMessages()).toEqual([]);
    expect(quietStub2.allMessages()).toEqual([]);

    const cursorAfterQuiet = await env.DB_CENTRAL.prepare(
      "SELECT value FROM system_kv WHERE key = 'push.cursor.pulikkal'",
    ).first<{ value: string }>();
    expect(cursorAfterQuiet?.value).toBe(initialCursorRow?.value);

    // Scan at 07:00 IST (2026-12-21T01:30:00Z) sends ONE "While you were away · 3 updates" and advances cursor.
    const morningStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-21T01:30:00.000Z'), { pushFetch: morningStub.fetchFn });
    expect(morningStub.allMessages()).toEqual([
      {
        to: tStaffA,
        title: 'While you were away',
        body: '3 updates. Open the app.',
        data: { path: '/(staff)/(tabs)', branch: 'pulikkal', channel: 'summary' },
        channelId: 'summary',
        sound: 'default',
      },
    ]);

    // Daytime event at 07:02 IST -> scan at 07:05 IST sends normal item push.
    setTestClock('2026-12-21T01:32:00.000Z');
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const dayStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-21T01:35:00.000Z'), { pushFetch: dayStub.fetchFn });
    expect(dayStub.allMessages()).toEqual([
      {
        to: tStaffA,
        title: 'Test passed',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/students', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);
  });

  it('T-PSH-07: DeviceNotRegistered sets disabled_at on the dead token, stops future sends, and clears on re-register', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const tokenX = 'ExponentPushToken[dead-x-007]';
    const tokenY = 'ExponentPushToken[live-y-007]';
    await registerToken(staffA, tokenX);
    await registerToken(staffA, tokenY);
    await initAllCursorsToCurrentMax();

    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);

    const stub1 = makeStubPushFetch({
      ticketOverride: (msg) =>
        msg.to === tokenX
          ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok' },
    });
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub1.fetchFn });
    expect(stub1.allMessages().map((m) => m.to)).toEqual([tokenX, tokenY]);

    const xRow = await env.DB_CENTRAL.prepare('SELECT disabled_at FROM push_tokens WHERE token = ?1')
      .bind(tokenX)
      .first<{ disabled_at: string | null }>();
    expect(xRow?.disabled_at).toBe(new Date(DEFAULT_TEST_CLOCK).toISOString());

    // Second event skips disabled X and sends only to Y.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const stub2 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:35:00.000Z'), { pushFetch: stub2.fetchFn });
    expect(stub2.allMessages().map((m) => m.to)).toEqual([tokenY]);

    // Re-registering X clears disabled_at.
    expect((await registerToken(staffA, tokenX)).status).toBe(200);
    const xReenabled = await env.DB_CENTRAL.prepare('SELECT disabled_at FROM push_tokens WHERE token = ?1')
      .bind(tokenX)
      .first<{ disabled_at: string | null }>();
    expect(xReenabled?.disabled_at).toBeNull();
  });

  it('T-PSH-08: initial cursor avoids flood, events and state/daily items fire once per transition/day', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const tStaffA = 'ExponentPushToken[once-008]';
    await registerToken(staffA, tStaffA);

    // First scan with missing cursor initializes cursor without flooding historical audit rows;
    // disconnect is intentionally done right after cursor initialization so T-PSH-08 starts clean.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    const initStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:30:00.000Z'), { pushFetch: initStub.fetchFn });
    expect(initStub.allMessages()).toEqual([]);

    // Now trigger one event, disconnect sender, and run scan at 18:00 IST three times in a row.
    setTestClock('2026-12-20T12:30:00.000Z');
    await env.DB_CENTRAL.prepare("UPDATE wa_senders SET status = 'logged_out' WHERE id = 1").run();
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);

    const threeRunMsgs: CapturedMessage[] = [];
    for (let i = 0; i < 3; i += 1) {
      const stub = makeStubPushFetch();
      await runScheduledWaHousekeeping(env, new Date('2026-12-20T12:30:00.000Z'), { pushFetch: stub.fetchFn });
      threeRunMsgs.push(...stub.allMessages());
    }
    expect(threeRunMsgs.map((m) => m.title).sort()).toEqual([
      'Driving tests tomorrow',
      'Test passed',
      'WhatsApp is disconnected',
    ]);

    const kvRows = await env.DB_CENTRAL.prepare(
      "SELECT key, value FROM system_kv WHERE key IN ('push.cursor.pulikkal', 'push.daily.tests_tomorrow.pulikkal')",
    ).all<{ key: string; value: string }>();
    const kvMap = new Map(kvRows.results.map((r) => [r.key, r.value]));
    const maxAudit = await env.DB_BRANCH_PULIKKAL.prepare('SELECT MAX(id) AS m FROM audit_log').first<{ m: number }>();
    expect(kvMap.get('push.cursor.pulikkal')).toBe(String(maxAudit?.m));
    expect(kvMap.get('push.daily.tests_tomorrow.pulikkal')).toBe('2026-12-20');

    // Reconnect then disconnect -> one more "WhatsApp is disconnected".
    await env.DB_CENTRAL.prepare("UPDATE wa_senders SET status = 'connected' WHERE id = 1").run();
    const okStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T12:35:00.000Z'), { pushFetch: okStub.fetchFn });
    expect(okStub.allMessages()).toEqual([]);

    await env.DB_CENTRAL.prepare("UPDATE wa_senders SET status = 'logged_out' WHERE id = 1").run();
    const dcStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T12:40:00.000Z'), { pushFetch: dcStub.fetchFn });
    expect(dcStub.allMessages().map((m) => m.title)).toEqual(['WhatsApp is disconnected']);
  });

  it('T-PSH-09: verifies all text specs, zero PII/money leaks, exact data shape, and <=100 batching', async () => {
    const owner = await signInAs('owner@test', 'android');
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const instructorA = await signInAs('instructor.a@test', 'android');
    const vehicleA = await signInAs('vehicle.a@test', 'android');

    const tOwner = 'ExponentPushToken[t09-owner]';
    const tStaffA = 'ExponentPushToken[t09-staff]';
    const tArun = 'ExponentPushToken[t09-arun]';
    const tRavi = 'ExponentPushToken[t09-ravi]';
    await registerToken(owner, tOwner);
    await registerToken(staffA, tStaffA);
    await registerToken(instructorA, tArun);
    await registerToken(vehicleA, tRavi);
    await initAllCursorsToCurrentMax();

    // 1. Trigger staff & instructor events with known named students and amounts.
    // Student #1 Rahul Kumar (payment), #3 licence issued, #4 extra classes + overdue fee.
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET test_date = '2026-12-19' WHERE id = 4").run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, student_id, body, priority, send_after, status, dedupe_key, created_at, created_by_name)
       VALUES ('fail-t09', 'message', 'fee_reminder', 'phone', '9847011201', 1, 'x', 3, '2026-12-20T04:00:00Z', 'failed', 'fail-t09-k', '2026-12-20T04:00:00Z', 'Sys')`,
    ).run();
    await env.DB_CENTRAL.prepare('UPDATE wa_senders SET paused = 1 WHERE id = 1').run();

    // Create a new student (no instructor since D-136) + staff events (licence_issued, test_failed, test_passed).
    await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staffA2, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't09-stu',
      }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Vikram Menon',
        whatsapp: '9847998877',
        gender: 'male',
        dob: '2001-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'licence_issued', licence_no: 'KL1020260009999', licence_issued_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/1/extra-classes', {
          method: 'POST',
          headers: authHeaders(staffA2, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-ext',
          }),
          body: JSON.stringify({ count: 1 }),
        })
      ).status,
    ).toBe(200);
    const t09PayRes = await SELF.fetch('http://example.com/api/students/1/payments', {
      method: 'POST',
      headers: authHeaders(staffA2, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't09-pay',
      }),
      body: JSON.stringify({ amount_paise: 500000, method: 'upi', paid_on: '2026-12-20' }),
    });
    expect(t09PayRes.status).toBe(200);
    const t09PayJson = (await t09PayRes.json()) as { payment: { id: number } };
    expect(
      (
        await SELF.fetch('http://example.com/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(instructorA, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-col-cash',
          }),
          body: JSON.stringify({ amount_paise: 50000, method: 'cash' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(instructorA, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-col-upi',
          }),
          body: JSON.stringify({ amount_paise: 50000, method: 'upi' }),
        })
      ).status,
    ).toBe(200);
    // D-133: both are requests ("Collection to approve"); staff approve the first and reject the second,
    // which tells the instructor "Collection approved" and "Collection rejected".
    const t09Requests = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT id FROM pending_collections WHERE status = 'pending' ORDER BY id",
    ).all<{ id: number }>();
    expect(t09Requests.results).toHaveLength(2);
    expect(
      (
        await SELF.fetch(`http://example.com/api/pending-collections/${t09Requests.results[0].id}/approve`, {
          method: 'POST',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Idempotency-Key': 't09-col-approve' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch(`http://example.com/api/pending-collections/${t09Requests.results[1].id}/reject`, {
          method: 'POST',
          headers: authHeaders(staffA2, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-col-reject',
          }),
          body: JSON.stringify({ reason: 'Not received by the office' }),
        })
      ).status,
    ).toBe(200);
    // D-136: Arun adds a student (EP-STU-19, "Student to approve" to staff and the Super Admin) and staff reject it
    // ("Student rejected" to Arun).
    const t09Req = await SELF.fetch('http://example.com/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(instructorA, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't09-req',
      }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Kiran Waiting',
        whatsapp: '9847998866',
        gender: 'male',
        dob: '2001-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(t09Req.status).toBe(200);
    const t09PendingId = ((await t09Req.json()) as { pending_student: { id: number } }).pending_student.id;
    expect(
      (
        await SELF.fetch(`http://example.com/api/pending-students/${t09PendingId}/reject`, {
          method: 'POST',
          headers: authHeaders(staffA2, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-req-reject',
          }),
          body: JSON.stringify({ reason: 'Not joining this month' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/2/refunds', {
          method: 'POST',
          headers: authHeaders(staffA2, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 't09-ref',
          }),
          body: JSON.stringify({ amount_paise: 50000, method: 'cash', reason: 'Test refund' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch(`http://example.com/api/payments/${t09PayJson.payment.id}/void`, {
          method: 'POST',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Entered in error' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/auth/forgot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.9' },
          body: JSON.stringify({ login: 'staff.a@test' }),
        })
      ).status,
    ).toBe(200);
    for (let i = 0; i < 5; i += 1) {
      expect(
        (
          await SELF.fetch('http://example.com/api/auth/password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.9' },
            body: JSON.stringify({ login: 'staff.a', password: 'wrong-password-1', client: 'web', login_slug: 'pulikkal' }),
          })
        ).status,
      ).toBe(401);
    }
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET test_date = '2026-12-21' WHERE id = 1").run();

    // Run at 20:00 IST so all event + state + daily (09:00, 18:00, 20:00) + central items run!
    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T14:30:00.000Z'), { pushFetch: stub.fetchFn });

    // Also trigger wa_disconnected (sender logged out) and while_away (quiet-hour event scanned at 07:00).
    await env.DB_CENTRAL.prepare("UPDATE wa_senders SET status = 'logged_out', paused = 0 WHERE id = 1").run();
    const dcStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T14:35:00.000Z'), { pushFetch: dcStub.fetchFn });

    setTestClock('2026-12-20T17:00:00.000Z');
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    const awayStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-21T01:30:00.000Z'), { pushFetch: awayStub.fetchFn });

    const allT09Msgs = [...stub.allMessages(), ...dcStub.allMessages(), ...awayStub.allMessages()];
    const forbiddenFragments = ['Rahul', 'Vikram', 'Meera', 'Anjali', 'Kiran', 'Divya', 'PLK-', '9847', '₹', '5,000', '5000', 'KL10', 'Priya', 'Arun', 'Ravi'];
    const assertCleanMsg = (msg: CapturedMessage) => {
      expect(msg.sound).toBe('default');
      expect(msg.channelId).toBe(msg.data.channel);
      expect(Object.keys(msg.data).every((k) => k === 'path' || k === 'channel' || k === 'branch')).toBe(true);
      expect(
        msg.data.path.startsWith('/(staff)/') ||
          msg.data.path.startsWith('/(instructor)/') ||
          msg.data.path.startsWith('/(vehicle)/') ||
          msg.data.path === '/(admin)/overview',
      ).toBe(true);
      for (const bad of forbiddenFragments) {
        expect(`${msg.title} ${msg.body} ${JSON.stringify(msg.data)}`).not.toContain(bad);
      }
    };
    for (const msg of allT09Msgs) {
      assertCleanMsg(msg);
    }

    const expectedPairs: Array<[string, string]> = [
      ['Test failed', '1 student. Open the app.'],
      ['Test passed', '1 student. Open the app.'],
      ['Licence issued', '1 student. Open the app.'],
      ['WhatsApp is paused', 'Messages are waiting. Open the app.'],
      ['WhatsApp is disconnected', 'Messages are waiting. Open the app.'],
      ['WhatsApp messages failed', '1 message. Open the app.'],
      ['Collection to approve', '2 collections. Open the app.'],
      ['Collection approved', '1 collection. Open the app.'],
      ['Collection rejected', '1 collection. Open the app.'],
      ['Driving tests tomorrow', '2 students. Open the app.'],
      ['Fees overdue', '1 student. Open the app.'],
      ['Student to approve', '1 student. Open the app.'],
      ['Student rejected', '1 student. Open the app.'],
      ['Test tomorrow', '2 students. Open the app.'],
      ['Daily summary', "Today's figures of both branches are ready. Open the app."],
      ['Refund recorded', '1 refund. Open the app.'],
      ['Payment cancelled', '1 payment. Open the app.'],
      ['Password reset asked', '1 account. Open the app.'],
      ['Account locked', '1 account. Open the app.'],
      ['Vehicle log', 'No entry for today yet. Open the app.'],
      ['While you were away', '1 update. Open the app.'],
    ];
    for (const [title, body] of expectedPairs) {
      expect(allT09Msgs.some((m) => m.title === title && m.body === body), `Missing T-PSH-09 item: ${title}`).toBe(true);
    }
    expect(allT09Msgs.some((m) => m.title === 'Daily summary' && m.data.branch === undefined)).toBe(true);

    // Check 100-message Expo batch limit: register 105 phones on staff.a and trigger one event.
    setTestClock('2026-12-20T14:35:00.000Z');
    const batchStmts: D1PreparedStatement[] = [];
    for (let i = 1; i <= 105; i += 1) {
      batchStmts.push(
        env.DB_CENTRAL.prepare(
          `INSERT INTO push_tokens (user_id, token, created_at, last_seen_at)
           VALUES (2, ?1, '2026-12-20T14:30:00Z', '2026-12-20T14:30:00Z')`,
        ).bind(`ExponentPushToken[batch-105-${i}]`),
      );
    }
    await env.DB_CENTRAL.batch(batchStmts);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const batchStub = makeStubPushFetch();
    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-21T01:40:00.000Z'),
      { pushFetch: batchStub.fetchFn },
    );
    expect(batchStub.batches.map((b) => b.length)).toEqual([100, 6]);
    for (const msg of batchStub.allMessages()) {
      assertCleanMsg(msg);
    }
  });

  it('T-PSH-10: failed or throwing Expo push and failing branch push scan never block requests, cursors, WA steps, or branch2', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const staffB = await signInAs('staff.b@test', 'android');
    const secretToken = 'ExponentPushToken[secret-t10-never-log]';
    await registerToken(staffA, secretToken);
    await registerToken(staffB, 'ExponentPushToken[b2-t10]');
    await initAllCursorsToCurrentMax();

    // Requests during failing push never block and never send pushes themselves.
    const payRes = await SELF.fetch('http://example.com/api/students/1/payments', {
      method: 'POST',
      headers: authHeaders(staffA2, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't10-pay',
      }),
      body: JSON.stringify({ amount_paise: 100000, method: 'cash', paid_on: '2026-12-20' }),
    });
    expect(payRes.status).toBe(200);
    const stageRes = await SELF.fetch('http://example.com/api/students/6', {
      method: 'PATCH',
      headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'test_failed' }),
    });
    expect(stageRes.status).toBe(200);

    const logs: string[] = [];
    const stub500 = makeStubPushFetch({ status: 500 });
    await expect(
      runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), {
        pushFetch: stub500.fetchFn,
        logError: (event, fields) => logs.push(JSON.stringify({ event, ...fields })),
      }),
    ).resolves.toBeUndefined();

    // Second event during throwing fetch: cursor STILL advances and does not resend.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA2, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const stubThrow = makeStubPushFetch({ throwError: new Error('network unreachable') });
    await expect(
      runScheduledWaHousekeeping(env, new Date('2026-12-20T04:35:00.000Z'), {
        pushFetch: stubThrow.fetchFn,
        logError: (event, fields) => logs.push(JSON.stringify({ event, ...fields })),
      }),
    ).resolves.toBeUndefined();

    const maxAudit = await env.DB_BRANCH_PULIKKAL.prepare('SELECT MAX(id) AS m FROM audit_log').first<{ m: number }>();
    const kv = await env.DB_CENTRAL.prepare(
      "SELECT value FROM system_kv WHERE key = 'push.cursor.pulikkal'",
    ).first<{ value: string }>();
    expect(kv?.value).toBe(String(maxAudit?.m));
    expect(logs.join('\n')).not.toContain(secretToken);

    // Next scan sends nothing (lost push is not retried).
    const okStub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:40:00.000Z'), { pushFetch: okStub.fetchFn });
    expect(okStub.allMessages()).toEqual([]);

    // When pulikkal's push scan throws, WA steps in BOTH branches and branch2 push scan STILL run!
    await env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key = 'push.daily.fees_overdue.branch2'").run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, student_id, body, priority, send_after, expires_at, status, dedupe_key, created_at, created_by_name)
       VALUES ('t10-exp-p', 'message', 'fee_reminder', 'phone', '9847011201', 1, 'x', 3, '2026-12-20T04:00:00Z', '2026-12-20T04:10:00Z', 'pending', 't10-exp-p-k', '2026-12-20T04:00:00Z', 'Sys')`,
    ).run();
    await env.DB_BRANCH_BRANCH2.prepare(
      `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, student_id, body, priority, send_after, expires_at, status, dedupe_key, created_at, created_by_name)
       VALUES ('t10-exp-b2', 'message', 'fee_reminder', 'phone', '9847011201', 1, 'x', 3, '2026-12-20T04:00:00Z', '2026-12-20T04:10:00Z', 'pending', 't10-exp-b2-k', '2026-12-20T04:00:00Z', 'Sys')`,
    ).run();
    await env.DB_BRANCH_BRANCH2.prepare("UPDATE students SET test_date = '2026-12-19' WHERE id = 1").run();
    const b2Stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:45:00.000Z'), {
      pushFetch: b2Stub.fetchFn,
      onBranchPushScan: (slug) => {
        if (slug === 'pulikkal') throw new Error('push scan exploded');
      },
      logError: (event, fields) => logs.push(JSON.stringify({ event, ...fields })),
    });
    const expP = await env.DB_BRANCH_PULIKKAL.prepare("SELECT status FROM wa_outbox WHERE uid = 't10-exp-p'").first<{ status: string }>();
    const expB2 = await env.DB_BRANCH_BRANCH2.prepare("SELECT status FROM wa_outbox WHERE uid = 't10-exp-b2'").first<{ status: string }>();
    expect(expP?.status).toBe('expired');
    expect(expB2?.status).toBe('expired');
    expect(b2Stub.allMessages()).toEqual([
      {
        to: 'ExponentPushToken[b2-t10]',
        title: 'Fees overdue',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/payments', branch: 'branch2', channel: 'money' },
        channelId: 'money',
        sound: 'default',
      },
    ]);
  });

  it('T-PSH-11 (D-136): an instructor is told only "Student rejected" for a student they added; New student, Extra classes added and Payment recorded are never sent', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const arun = await signInAs('instructor.a@test', 'android');
    const suresh = await signInAs('instructor.a2@test', 'android');

    const tStaffA = 'ExponentPushToken[t11-staffa]';
    const tArun = 'ExponentPushToken[t11-arun]';
    const tSuresh = 'ExponentPushToken[t11-suresh]';
    await registerToken(staffA, tStaffA);
    await registerToken(arun, tArun);
    await registerToken(suresh, tSuresh);

    // Arun adds a student before the cursors are set, so its "Student to approve" is not part of this scan (T-PSH-19).
    const requested = await SELF.fetch('http://example.com/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(arun, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': 't11-req' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Waiting Student',
        whatsapp: '9847998855',
        gender: 'male',
        dob: '2001-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(requested.status).toBe(200);
    const pendingId = ((await requested.json()) as { pending_student: { id: number } }).pending_student.id;
    await initAllCursorsToCurrentMax();

    // Staff add a student, add extra classes for A02 and record payments for A02 and A07; Arun sends cash on A02 for
    // approval (D-133); staff reject the student Arun added.
    const staffPost = (path: string, key: string, body: unknown) =>
      SELF.fetch(`http://example.com${path}`, {
        method: 'POST',
        headers: authHeaders(staffA, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': key }),
        body: JSON.stringify(body),
      });
    expect(
      (
        await staffPost('/api/students', 't11-stu', {
          category: 'learning_licence',
          name: 'Office Student',
          whatsapp: '9847998844',
          gender: 'female',
          dob: '2001-01-01',
          licence_class: 'LMV',
          enrol_date: '2026-12-20',
        })
      ).status,
    ).toBe(200);
    expect((await staffPost('/api/students/2/extra-classes', 't11-ext', { count: 1 })).status).toBe(200);
    for (const id of [2, 7]) {
      const paid = await staffPost(`/api/students/${id}/payments`, `t11-p${id}`, {
        amount_paise: 100000,
        method: 'cash',
        paid_on: '2026-12-20',
      });
      expect(paid.status).toBe(200);
    }
    const collected = await SELF.fetch('http://example.com/api/students/2/collect', {
      method: 'POST',
      headers: authHeaders(arun, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': 't11-col' }),
      body: JSON.stringify({ amount_paise: 100000, method: 'cash' }),
    });
    expect(collected.status).toBe(200);
    expect((await staffPost(`/api/pending-students/${pendingId}/reject`, 't11-reject', { reason: 'Not joining this month' })).status).toBe(200);

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });

    const msgs = stub.allMessages();
    expect(msgs.filter((m) => m.to === tArun)).toEqual([
      {
        to: tArun,
        title: 'Student rejected',
        body: '1 student. Open the app.',
        data: { path: '/(instructor)/(tabs)', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);
    expect(msgs.filter((m) => m.to === tSuresh)).toEqual([]);
    expect(msgs.filter((m) => m.to === tStaffA)).toEqual([
      {
        to: tStaffA,
        title: 'Collection to approve',
        body: '1 collection. Open the app.',
        data: { path: '/(staff)/(tabs)/payments', branch: 'pulikkal', channel: 'money' },
        channelId: 'money',
        sound: 'default',
      },
    ]);
    // No message to an instructor holds an amount; the removed items and the old "Cash to receive" are never sent.
    expect(JSON.stringify(msgs)).not.toMatch(/Cash to receive|New student|Extra classes added|Payment recorded|1,000|100000/);
  });

  it('T-PSH-17: "Collection to approve" goes to the staff of the branch and every Super Admin, once for the scan', async () => {
    const sessions = {
      staffA: await signInAs('staff.a@test', 'android'),
      staffA2: await signInAs('staff.a2@test', 'android'),
      staffB: await signInAs('staff.b@test', 'android'),
      owner: await signInAs('owner@test', 'android'),
      arun: await signInAs('instructor.a@test', 'android'),
    };
    for (const [name, session] of Object.entries(sessions)) {
      await registerToken(session, `ExponentPushToken[t17-${name}]`);
    }
    await initAllCursorsToCurrentMax();

    for (const [i, amount] of [100000, 50000].entries()) {
      const res = await SELF.fetch('http://example.com/api/students/2/collect', {
        method: 'POST',
        headers: authHeaders(sessions.arun, {
          'X-Branch': 'pulikkal',
          'Content-Type': 'application/json',
          'Idempotency-Key': `t17-col-${i}`,
        }),
        body: JSON.stringify({ amount_paise: amount, method: i === 0 ? 'cash' : 'upi' }),
      });
      expect(res.status).toBe(200);
    }

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });
    const msgs = stub.allMessages();
    const expected = (to: string) => ({
      to,
      title: 'Collection to approve',
      body: '2 collections. Open the app.',
      data: { path: '/(staff)/(tabs)/payments', branch: 'pulikkal', channel: 'money' },
      channelId: 'money',
      sound: 'default',
    });
    for (const name of ['staffA', 'staffA2', 'owner']) {
      const to = `ExponentPushToken[t17-${name}]`;
      expect(msgs.filter((m) => m.to === to)).toEqual([expected(to)]);
    }
    // Not the other branch's staff, and not the instructor who asked.
    expect(msgs.filter((m) => m.to === 'ExponentPushToken[t17-staffB]')).toEqual([]);
    expect(msgs.filter((m) => m.to === 'ExponentPushToken[t17-arun]')).toEqual([]);
    // No name, code or amount in any push (BR-PSH-03).
    expect(JSON.stringify(msgs)).not.toMatch(/Arun|PLK-|1,000|100000|50000|Cash to receive/);
  });

  it('T-PSH-18: the instructor who asked is told "Collection approved" or "Collection rejected", and nobody else', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const arun = await signInAs('instructor.a@test', 'android');
    const suresh = await signInAs('instructor.a2@test', 'android');
    const tStaffA = 'ExponentPushToken[t18-staffa]';
    const tArun = 'ExponentPushToken[t18-arun]';
    const tSuresh = 'ExponentPushToken[t18-suresh]';
    await registerToken(staffA, tStaffA);
    await registerToken(arun, tArun);
    await registerToken(suresh, tSuresh);

    // Arun asks through the endpoint; Suresh's request (his switch is off in the seed) is written directly.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(arun, { 'Content-Type': 'application/json', 'Idempotency-Key': 't18-col' }),
          body: JSON.stringify({ amount_paise: 100000, method: 'cash' }),
        })
      ).status,
    ).toBe(200);
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO pending_collections (uid, student_id, instructor_staff_id, amount_paise, method, requested_at)
       VALUES ('t18-suresh', 7, 2, 50000, 'upi', '2026-12-20T04:30:00Z')`,
    ).run();
    const rows = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT id, instructor_staff_id FROM pending_collections WHERE status = 'pending'",
    ).all<{ id: number; instructor_staff_id: number }>();
    const arunRequest = rows.results.find((r) => r.instructor_staff_id === 1)!.id;
    const sureshRequest = rows.results.find((r) => r.instructor_staff_id === 2)!.id;
    // The requests themselves are not part of this scan.
    await initAllCursorsToCurrentMax();

    expect(
      (
        await SELF.fetch(`http://example.com/api/pending-collections/${arunRequest}/approve`, {
          method: 'POST',
          headers: authHeaders(staffA, { 'Idempotency-Key': 't18-approve' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch(`http://example.com/api/pending-collections/${sureshRequest}/reject`, {
          method: 'POST',
          headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 't18-reject' }),
          body: JSON.stringify({ reason: 'SECRET-REASON not in the push' }),
        })
      ).status,
    ).toBe(200);

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });
    const msgs = stub.allMessages();
    const answer = (to: string, title: string) => ({
      to,
      title,
      body: '1 collection. Open the app.',
      data: { path: '/(instructor)/(tabs)', branch: 'pulikkal', channel: 'money' },
      channelId: 'money',
      sound: 'default',
    });
    expect(msgs.filter((m) => m.to === tArun)).toEqual([answer(tArun, 'Collection approved')]);
    expect(msgs.filter((m) => m.to === tSuresh)).toEqual([answer(tSuresh, 'Collection rejected')]);
    // The approver is not told, and neither the reason nor an amount is in any push.
    expect(msgs.filter((m) => m.to === tStaffA)).toEqual([]);
    expect(JSON.stringify(msgs)).not.toMatch(/SECRET-REASON|1,000|100000|50000/);
  });

  it('T-PSH-19 (D-136): "Student to approve" goes to the staff of the branch and every Super Admin, once for the scan; the approval adds no "Collection to approve"', async () => {
    const sessions = {
      staffA: await signInAs('staff.a@test', 'android'),
      staffA2: await signInAs('staff.a2@test', 'android'),
      staffB: await signInAs('staff.b@test', 'android'),
      owner: await signInAs('owner@test', 'android'),
      arun: await signInAs('instructor.a@test', 'android'),
    };
    for (const [name, session] of Object.entries(sessions)) {
      await registerToken(session, `ExponentPushToken[t19-${name}]`);
    }
    await initAllCursorsToCurrentMax();

    const form = (name: string, whatsapp: string) => ({
      category: 'learning_licence',
      name,
      whatsapp,
      gender: 'male',
      dob: '2001-01-01',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    });
    const forms = [form('Waiting One', '9847998801'), form('Waiting Two', '9847998802')];
    const ids: number[] = [];
    for (const [i, f] of forms.entries()) {
      const res = await SELF.fetch('http://example.com/api/students/enrol', {
        method: 'POST',
        headers: authHeaders(sessions.arun, {
          'X-Branch': 'pulikkal',
          'Content-Type': 'application/json',
          'Idempotency-Key': `t19-req-${i}`,
        }),
        // The first comes with ₹1,000 Arun took.
        body: JSON.stringify(i === 0 ? { ...f, payment: { amount_paise: 100000, method: 'cash' } } : f),
      });
      expect(res.status).toBe(200);
      ids.push(((await res.json()) as { pending_student: { id: number } }).pending_student.id);
    }

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });
    const msgs = stub.allMessages();
    const expected = (to: string) => ({
      to,
      title: 'Student to approve',
      body: '2 students. Open the app.',
      data: { path: '/(staff)/(tabs)', branch: 'pulikkal', channel: 'students' },
      channelId: 'students',
      sound: 'default',
    });
    for (const name of ['staffA', 'staffA2', 'owner']) {
      const to = `ExponentPushToken[t19-${name}]`;
      expect(msgs.filter((m) => m.to === to)).toEqual([expected(to)]);
    }
    expect(msgs.filter((m) => m.to === 'ExponentPushToken[t19-staffB]')).toEqual([]);
    expect(msgs.filter((m) => m.to === 'ExponentPushToken[t19-arun]')).toEqual([]);
    expect(JSON.stringify(msgs)).not.toMatch(/Waiting|PLK-|9847|1,000|100000/);

    // staff.a approves the first: its collection waits for EP-PAY-14 (BR-STU-23) but writes no
    // `payment.collect_request`, so the next scan sends no "Collection to approve", and nothing to Arun.
    const approved = await SELF.fetch(`http://example.com/api/pending-students/${ids[0]}/approve`, {
      method: 'POST',
      headers: authHeaders(sessions.staffA, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't19-approve',
      }),
      body: JSON.stringify(forms[0]),
    });
    expect(approved.status).toBe(200);
    expect(((await approved.json()) as { collection: { amount_paise: number } | null }).collection?.amount_paise).toBe(100000);
    const after = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:35:00.000Z'), { pushFetch: after.fetchFn });
    expect(after.allMessages().some((m) => m.title === 'Collection to approve')).toBe(false);
    expect(after.allMessages().filter((m) => m.to === 'ExponentPushToken[t19-arun]')).toEqual([]);
  });

  it('T-PSH-20 (D-136): "Student rejected" goes to the instructor who added the student, and nobody else', async () => {
    const staffA = await signInAs('staff.a@test', 'android');
    const arun = await signInAs('instructor.a@test', 'android');
    const suresh = await signInAs('instructor.a2@test', 'android');
    const tStaffA = 'ExponentPushToken[t20-staffa]';
    const tArun = 'ExponentPushToken[t20-arun]';
    const tSuresh = 'ExponentPushToken[t20-suresh]';
    await registerToken(staffA, tStaffA);
    await registerToken(arun, tArun);
    await registerToken(suresh, tSuresh);

    // Arun adds through the endpoint; Suresh's waiting student (his switches are off in the seed) is written directly.
    const arunForm = {
      category: 'learning_licence',
      name: 'Rejected Student',
      whatsapp: '9847998803',
      gender: 'male',
      dob: '2001-01-01',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    const sent = await SELF.fetch('http://example.com/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(arun, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': 't20-req' }),
      body: JSON.stringify(arunForm),
    });
    expect(sent.status).toBe(200);
    const arunPending = ((await sent.json()) as { pending_student: { id: number } }).pending_student.id;
    const sureshForm = { ...arunForm, name: 'Approved Student', whatsapp: '9847998804' };
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO pending_students (uid, instructor_staff_id, form_json, requested_at)
       VALUES ('t20-suresh', 2, ?1, '2026-12-20T04:30:00Z')`,
    )
      .bind(JSON.stringify(sureshForm))
      .run();
    const sureshPending = (await env.DB_BRANCH_PULIKKAL.prepare("SELECT id FROM pending_students WHERE uid = 't20-suresh'").first<{
      id: number;
    }>())!.id;
    // The requests themselves are not part of this scan.
    await initAllCursorsToCurrentMax();

    const decide = (path: string, key: string, body: unknown) =>
      SELF.fetch(`http://example.com/api/pending-students/${path}`, {
        method: 'POST',
        headers: authHeaders(staffA, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': key }),
        body: JSON.stringify(body),
      });
    expect((await decide(`${arunPending}/reject`, 't20-reject', { reason: 'SECRET-REASON not in the push' })).status).toBe(200);
    expect((await decide(`${sureshPending}/approve`, 't20-approve', sureshForm)).status).toBe(200);

    const stub = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });
    const msgs = stub.allMessages();
    expect(msgs.filter((m) => m.to === tArun)).toEqual([
      {
        to: tArun,
        title: 'Student rejected',
        body: '1 student. Open the app.',
        data: { path: '/(instructor)/(tabs)', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);
    // Nothing for the approval, and the staff member who decided is not told.
    expect(msgs.filter((m) => m.to === tSuresh)).toEqual([]);
    expect(msgs.filter((m) => m.to === tStaffA)).toEqual([]);
    expect(JSON.stringify(msgs)).not.toMatch(/SECRET-REASON|Rejected Student|Approved Student|PLK-/);
  });

  it('T-PSH-12: daily schedules (08:55, 09:00, 18:00, 20:00, 21:05 IST and UTC-midnight IST boundary)', async () => {
    const owner = await signInAs('owner@test', 'android');
    const staffA = await signInAs('staff.a@test', 'android');
    const staffB = await signInAs('staff.b@test', 'android');
    const arun = await signInAs('instructor.a@test', 'android');
    const ravi = await signInAs('vehicle.a@test', 'android');

    await registerToken(owner, 'ExponentPushToken[t12-owner]');
    await registerToken(staffA, 'ExponentPushToken[t12-staffa]');
    await registerToken(staffB, 'ExponentPushToken[t12-staffb]');
    await registerToken(arun, 'ExponentPushToken[t12-arun]');
    await registerToken(await signInAs('instructor.a2@test', 'android'), 'ExponentPushToken[t12-suresh]');
    await registerToken(ravi, 'ExponentPushToken[t12-ravi]');
    await initAllCursorsToCurrentMax();

    // Two overdue students in pulikkal (#1 and #2), none in branch2.
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET test_date = '2026-12-19' WHERE id IN (1, 2)").run();
    // A05 has its test tomorrow (`2026-12-21`, seed); keep branch2 without tomorrow tests.
    await env.DB_BRANCH_BRANCH2.prepare('UPDATE students SET test_date = NULL WHERE id = 5').run();

    // 08:55 IST (2026-12-20T03:25:00Z): nothing yet.
    const stub0855 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T03:25:00.000Z'), { pushFetch: stub0855.fetchFn });
    expect(stub0855.allMessages()).toEqual([]);

    // 09:00 IST (2026-12-20T03:30:00Z): Fees overdue with count 2 to pulikkal staff only.
    const stub0900 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T03:30:00.000Z'), { pushFetch: stub0900.fetchFn });
    expect(stub0900.allMessages()).toEqual([
      {
        to: 'ExponentPushToken[t12-staffa]',
        title: 'Fees overdue',
        body: '2 students. Open the app.',
        data: { path: '/(staff)/(tabs)/payments', branch: 'pulikkal', channel: 'money' },
        channelId: 'money',
        sound: 'default',
      },
    ]);

    // 18:00 IST (2026-12-20T12:30:00Z): Driving tests tomorrow, Test tomorrow, and Vehicle log.
    const stub1800 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T12:30:00.000Z'), { pushFetch: stub1800.fetchFn });
    expect(stub1800.allMessages().map((m) => [m.to, m.title, m.body])).toEqual(
      expect.arrayContaining([
        ['ExponentPushToken[t12-staffa]', 'Driving tests tomorrow', '1 student. Open the app.'],
        // D-136: every active instructor of the branch, with the branch's count.
        ['ExponentPushToken[t12-arun]', 'Test tomorrow', '1 student. Open the app.'],
        ['ExponentPushToken[t12-suresh]', 'Test tomorrow', '1 student. Open the app.'],
        ['ExponentPushToken[t12-ravi]', 'Vehicle log', 'No entry for today yet. Open the app.'],
      ]),
    );
    expect(stub1800.allMessages().some((m) => m.to === 'ExponentPushToken[t12-staffb]')).toBe(false);

    // After Ravi logs a vehicle entry for 2026-12-20, resetting the daily vehicle key does NOT re-send Vehicle log.
    setTestClock('2026-12-20T12:32:00.000Z');
    const vlogRes = await SELF.fetch('http://example.com/api/vehicle-log', {
      method: 'POST',
      headers: authHeaders(ravi, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 't12-vlog',
      }),
      body: JSON.stringify({ log_date: '2026-12-20', vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45320 }),
    });
    expect(vlogRes.status).toBe(200);
    await env.DB_CENTRAL.prepare("DELETE FROM system_kv WHERE key = 'push.daily.vehicle_log.pulikkal'").run();
    const stubAfterLog = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T12:35:00.000Z'), { pushFetch: stubAfterLog.fetchFn });
    expect(stubAfterLog.allMessages().some((m) => m.title === 'Vehicle log')).toBe(false);

    // 20:00 IST (2026-12-20T14:30:00Z): one Daily summary to owner with no figure and no branch.
    const stub2000 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T14:30:00.000Z'), { pushFetch: stub2000.fetchFn });
    expect(stub2000.allMessages()).toEqual([
      {
        to: 'ExponentPushToken[t12-owner]',
        title: 'Daily summary',
        body: "Today's figures of both branches are ready. Open the app.",
        data: { path: '/(admin)/overview', channel: 'summary' },
        channelId: 'summary',
        sound: 'default',
      },
    ]);

    // UTC-midnight IST boundary: 2026-12-20T18:30:00Z == 2026-12-21 00:00 IST (quiet hours -> nothing).
    const stubMidnight = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-20T18:30:00.000Z'), { pushFetch: stubMidnight.fetchFn });
    expect(stubMidnight.allMessages()).toEqual([]);

    // Day 2 21:05 IST (2026-12-21T15:35:00Z): missed 18:00 items do NOT fire after 21:00.
    const stub2105 = makeStubPushFetch();
    await runScheduledWaHousekeeping(env, new Date('2026-12-21T15:35:00.000Z'), { pushFetch: stub2105.fetchFn });
    expect(stub2105.allMessages()).toEqual([]);
  });

  it('T-PSH-13: central Password reset asked and Account locked go to Super Admins excluding the target account', async () => {
    const owner1 = await signInAs('owner@test', 'android');
    const owner2 = await signInAs('owner2@test', 'android');
    const tOwner1 = 'ExponentPushToken[t13-owner1]';
    const tOwner2 = 'ExponentPushToken[t13-owner2]';
    await registerToken(owner1, tOwner1);
    await registerToken(owner2, tOwner2);
    await initAllCursorsToCurrentMax();

    // staff.a requests password reset.
    const forgotStaff = await SELF.fetch('http://example.com/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.13' },
      body: JSON.stringify({ login: 'staff.a@test' }),
    });
    expect(forgotStaff.status).toBe(200);

    // 5 wrong passwords for staff.a lock the account and log { locked: true }.
    for (let i = 0; i < 5; i += 1) {
      const bad = await SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.13' },
        body: JSON.stringify({ login: 'staff.a', password: 'wrong-password-1', client: 'web', login_slug: 'pulikkal' }),
      });
      expect(bad.status).toBe(401);
    }
    const lockedLog = await env.DB_CENTRAL.prepare(
      "SELECT after_json FROM admin_audit_log WHERE action = 'auth.login_refused' ORDER BY id DESC LIMIT 1",
    ).first<{ after_json: string }>();
    expect(JSON.parse(lockedLog!.after_json)).toMatchObject({ locked: true });

    // owner2 requests password reset for their own account: only owner1 should be notified!
    const forgotOwner2 = await SELF.fetch('http://example.com/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.13' },
      body: JSON.stringify({ login: 'owner2@test' }),
    });
    expect(forgotOwner2.status).toBe(200);

    const stub = makeStubPushFetch();
    await runCentralPushScan(env.DB_CENTRAL, new Date(DEFAULT_TEST_CLOCK), { pushFetch: stub.fetchFn });

    const msgs = stub.allMessages();
    expect(msgs.filter((m) => m.to === tOwner1)).toEqual([
      {
        to: tOwner1,
        title: 'Password reset asked',
        body: '2 accounts. Open the app.',
        data: { path: '/(admin)/overview', channel: 'system' },
        channelId: 'system',
        sound: 'default',
      },
      {
        to: tOwner1,
        title: 'Account locked',
        body: '1 account. Open the app.',
        data: { path: '/(admin)/overview', channel: 'system' },
        channelId: 'system',
        sound: 'default',
      },
    ]);
    expect(msgs.filter((m) => m.to === tOwner2)).toEqual([
      {
        to: tOwner2,
        title: 'Password reset asked',
        body: '1 account. Open the app.',
        data: { path: '/(admin)/overview', channel: 'system' },
        channelId: 'system',
        sound: 'default',
      },
      {
        to: tOwner2,
        title: 'Account locked',
        body: '1 account. Open the app.',
        data: { path: '/(admin)/overview', channel: 'system' },
        channelId: 'system',
        sound: 'default',
      },
    ]);

    const cCursor = await env.DB_CENTRAL.prepare(
      "SELECT value FROM system_kv WHERE key = 'push.cursor.central'",
    ).first<{ value: string }>();
    const maxCentral = await env.DB_CENTRAL.prepare('SELECT MAX(id) AS m FROM admin_audit_log').first<{ m: number }>();
    expect(cCursor?.value).toBe(String(maxCentral?.m));
  });

  it('T-PSH-14: strict push schemas & 150 endpoint IDs in PERMISSIONS including all 4 roles on EP-PUSH-01/02', () => {
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(10) }).success).toBe(true);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(200) }).success).toBe(true);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(9) }).success).toBe(false);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(201) }).success).toBe(false);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(10), device_label: 'd'.repeat(60) }).success).toBe(true);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(10), device_label: 'd'.repeat(61) }).success).toBe(false);
    expect(pushTokenRequestSchema.safeParse({ token: 't'.repeat(10), extra: true }).success).toBe(false);
    expect(pushTokenDeleteRequestSchema.safeParse({ token: 't'.repeat(10), extra: 1 }).success).toBe(false);

    const allIds = Object.keys(PERMISSIONS) as EndpointId[];
    expect(allIds).toHaveLength(150);
    expect(PERMISSIONS['EP-PUSH-01']).toEqual(['super_admin', 'staff', 'instructor', 'vehicle_incharge']);
    expect(PERMISSIONS['EP-PUSH-02']).toEqual(['super_admin', 'staff', 'instructor', 'vehicle_incharge']);
  });

  it('T-PSH-BR: deactivated/moved users receive nothing from pulikkal, past students are left out of "Test tomorrow", and central quiet hours roll over', async () => {
    const owner = await signInAs('owner@test', 'android');
    const staffA = await signInAs('staff.a@test', 'android');
    const staffA2 = await signInAs('staff.a2@test', 'android');
    const arun = await signInAs('instructor.a@test', 'android');

    const tOwner = 'ExponentPushToken[b14-extra-owner]';
    const tStaffA = 'ExponentPushToken[b14-extra-staffa]';
    const tStaffA2 = 'ExponentPushToken[b14-extra-staffa2]';
    const tArun = 'ExponentPushToken[b14-extra-arun]';
    await registerToken(owner, tOwner);
    await registerToken(staffA, tStaffA);
    await registerToken(staffA2, tStaffA2);
    await registerToken(arun, tArun);
    // Give past student #14 a fee balance first so EP-PAY-02 succeeds cleanly, then init cursors.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/14', {
          method: 'PATCH',
          headers: authHeaders(owner, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ total_fee_paise: 1150000, fee_change_reason: 'Additional balance for B14 test' }),
        })
      ).status,
    ).toBe(200);
    await initAllCursorsToCurrentMax();

    // Deactivate staff.a -> receives nothing; move staff.a2 to branch 2 -> receives nothing from pulikkal!
    expect(
      (
        await SELF.fetch('http://example.com/api/admin/users/2', {
          method: 'PATCH',
          headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ active: false }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://example.com/api/admin/users/8', {
          method: 'PATCH',
          headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
          // D-149: a move brings a staff record of the new branch.
          body: JSON.stringify({ branch_id: 2, phone: '9847055545' }),
        })
      ).status,
    ).toBe(200);

    // EP-STU-04 marks #8 test_failed (that push goes to staff, who are switched off or moved); past student #14 gets a
    // test tomorrow and a payment, and neither reaches Arun.
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET test_date = '2026-12-21' WHERE id = 14").run();
    const adminSignedStaff = owner; // super_admin acts so neither deactivated staff.a nor moved staff.a2 is actor
    expect(
      (
        await SELF.fetch('http://example.com/api/students/8', {
          method: 'PATCH',
          headers: authHeaders(adminSignedStaff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    // Past student #14 balance payment: no instructor push exists for payments since D-136.
    expect(
      (
        await SELF.fetch('http://example.com/api/students/14/payments', {
          method: 'POST',
          headers: authHeaders(adminSignedStaff, {
            'X-Branch': 'pulikkal',
            'Content-Type': 'application/json',
            'Idempotency-Key': 'b14-past-pay',
          }),
          body: JSON.stringify({ amount_paise: 100000, method: 'cash', paid_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(200);

    const stub1 = makeStubPushFetch();
    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-20T12:30:00.000Z'),
      { pushFetch: stub1.fetchFn },
    );
    const msgs1 = stub1.allMessages();
    expect(msgs1.filter((m) => m.to === tStaffA || m.to === tStaffA2)).toEqual([]);
    // D-136: the 18:00 "Test tomorrow" counts A05 (current) and leaves out past #14.
    expect(msgs1.filter((m) => m.to === tArun)).toEqual([
      {
        to: tArun,
        title: 'Test tomorrow',
        body: '1 student. Open the app.',
        data: { path: '/(instructor)/(tabs)', branch: 'pulikkal', channel: 'students' },
        channelId: 'students',
        sound: 'default',
      },
    ]);

    // Central quiet-hours rollover: forgot password at 22:30 IST holds cursor, sends "While you were away" at 07:00 IST with no branch.
    setTestClock('2026-12-20T17:00:00.000Z');
    expect(
      (
        await SELF.fetch('http://example.com/api/auth/forgot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.14' },
          body: JSON.stringify({ login: 'instructor.a@test' }),
        })
      ).status,
    ).toBe(200);
    const qStub = makeStubPushFetch();
    await runCentralPushScan(env.DB_CENTRAL, new Date('2026-12-20T17:05:00.000Z'), { pushFetch: qStub.fetchFn });
    expect(qStub.allMessages()).toEqual([]);

    const cMorningStub = makeStubPushFetch();
    await runCentralPushScan(env.DB_CENTRAL, new Date('2026-12-21T01:30:00.000Z'), { pushFetch: cMorningStub.fetchFn });
    expect(cMorningStub.allMessages()).toEqual([
      {
        to: tOwner,
        title: 'While you were away',
        body: '1 update. Open the app.',
        data: { path: '/(admin)/overview', channel: 'summary' },
        channelId: 'summary',
        sound: 'default',
      },
    ]);
  });
});
