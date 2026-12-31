import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 5 Reminders, Announcements & Scheduler Steps 1..5 (T-FEE-15..17, T-ISO-09, T-WA-24, 25, 28, 33..35)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_BRANCH2.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_class_attendance').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_class_groups').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_classes').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
    await env.DB_CENTRAL.prepare(
      "UPDATE wa_senders SET status = 'connected', desired = 'idle', paused = 0 WHERE id IN (1, 2)",
    ).run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-FEE-15, 16, T-WA-25: EP-PAY-07, EP-PAY-08 dry run & send, already_today dedupe, and EP-WA-10 announcements including to_group_chat', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');

    // Create a ready group (#3 Meera, #5 Kiran) + a manual group.
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (10, 'grp-ready', 'Pulikkal Ready Group', 'male', '2026-12-01', '2026-12-31', 'ready', '120363999@g.us', 'https://chat.whatsapp.com/READY', 0, '2026-12-01T00:00:00Z', 1, 'Owner')`,
    ).run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (11, 'grp-manual', 'Pulikkal Manual Group', 'female', '2027-01-01', '2027-01-31', 'manual', NULL, 'https://chat.whatsapp.com/MANUAL', 0, '2026-12-01T00:00:00Z', 1, 'Owner')`,
    ).run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, wa_group_jid, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (12, 'grp-nolink', 'Pulikkal Pending Group', 'male', '2027-02-01', '2027-02-28', 'pending', NULL, NULL, 0, '2026-12-01T00:00:00Z', 1, 'Owner')`,
    ).run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name)
       VALUES (10, 5, 'manual', '2026-12-05T00:00:00Z', 1, 'Owner'), (10, 3, 'manual', '2026-12-05T00:00:00Z', 1, 'Owner')`,
    ).run();

    // T-FEE-15: EP-PAY-07 single student remind -> queued, then second call -> already_today!
    const rem1 = await SELF.fetch('http://example.com/api/students/1/remind', {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Idempotency-Key': 'pay-rem-1' }),
    });
    expect(rem1.status).toBe(200);
    expect(await rem1.json()).toEqual({ message: 'queued' });

    const rem2 = await SELF.fetch('http://example.com/api/students/1/remind', {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Idempotency-Key': 'pay-rem-2' }),
    });
    expect(rem2.status).toBe(200);
    expect(await rem2.json()).toEqual({ message: 'already_today' });

    // T-FEE-16: EP-PAY-08 dry run & bulk send (students [1, 5, 10] -> #1 skipped already_today, #10 skipped blocked, #5 queued!).
    const dryRes = await SELF.fetch('http://example.com/api/dues/remind', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'dues-rem-dry',
      }),
      body: JSON.stringify({ scope: 'students', student_ids: [1, 5, 10], dry_run: true }),
    });
    expect(dryRes.status).toBe(200);
    const dryJson = (await dryRes.json()) as {
      queued: number;
      estimate: { count: number };
      skipped: Array<{ reason: string }>;
    };
    expect(dryJson.queued).toBe(0);
    expect(dryJson.estimate.count).toBe(1);
    expect(dryJson.skipped.map((s) => s.reason).sort()).toEqual(['already_today', 'blocked']);

    const bulkRes = await SELF.fetch('http://example.com/api/dues/remind', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'bulk-rem-1',
      }),
      body: JSON.stringify({ scope: 'students', student_ids: [1, 5, 10], dry_run: false }),
    });
    expect(bulkRes.status).toBe(200);
    expect(((await bulkRes.json()) as { queued: number }).queued).toBe(1);

    // T-WA-25: EP-WA-10 announcement to_group_chat fails on unlinked group (`GROUP_NOT_READY`) and succeeds on `manual` & `ready` groups (`BR-WA-49`)!
    const badChat = await SELF.fetch('http://example.com/api/wa/announce', {
      method: 'POST',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'ann-bad-chat',
      }),
      body: JSON.stringify({
        body: 'Holiday tomorrow {branch_name}',
        scope: 'group',
        group_id: 12,
        to_group_chat: true,
        dry_run: false,
      }),
    });
    expect(badChat.status).toBe(422);

    const manualChat = await SELF.fetch('http://example.com/api/wa/announce', {
      method: 'POST',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'ann-manual-chat',
      }),
      body: JSON.stringify({
        body: 'Manual group notice',
        scope: 'group',
        group_id: 11,
        to_group_chat: true,
        dry_run: false,
      }),
    });
    expect(manualChat.status).toBe(200);
    expect(((await manualChat.json()) as { queued: number }).queued).toBe(1);

    const groupChat = await SELF.fetch('http://example.com/api/wa/announce', {
      method: 'POST',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'ann-good-chat',
      }),
      body: JSON.stringify({
        body: 'Office closes at 5 PM today',
        scope: 'group',
        group_id: 10,
        to_group_chat: true,
        dry_run: false,
      }),
    });
    expect(groupChat.status).toBe(200);
    expect(((await groupChat.json()) as { queued: number }).queued).toBe(1);

    const chatOutbox = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT target_type, target, priority FROM wa_outbox WHERE template_kind = 'announcement' ORDER BY id ASC",
    ).all<{ target_type: string; target: string; priority: number }>();
    expect(chatOutbox.results).toEqual([
      { target_type: 'group', target: 'https://chat.whatsapp.com/MANUAL', priority: 5 },
      { target_type: 'group', target: '120363999@g.us', priority: 5 },
    ]);
  });

  it('T-FEE-17, T-ISO-09, T-WA-24, T-WA-28, T-WA-33..35: full 5-step scheduler, test reminders (ltest/dtest keys + 09:00 IST expiry), and branch settings isolation', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');

    // Only Super Admin can update test_reminder setting (T-WA-35):
    const staffDenied = await SELF.fetch('http://example.com/api/settings/test_reminder', {
      method: 'PUT',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: true, send_time: '18:00' }),
    });
    expect(staffDenied.status).toBe(403);

    const adminOk = await SELF.fetch('http://example.com/api/settings/test_reminder', {
      method: 'PUT',
      headers: authHeaders(owner, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: true, send_time: '18:00' }),
    });
    expect(adminOk.status).toBe(200);

    // Disable fee_reminder on branch2 to verify T-ISO-09 branch independence.
    await SELF.fetch('http://example.com/api/settings/fee_reminder', {
      method: 'PUT',
      headers: authHeaders(owner, { 'X-Branch': 'branch2', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled: false, days_before: [7, 3, 1], send_time: '10:00' }),
    });

    // Insert 1 stale lease + 1 expired pending row + 1 Road Safety Class with due reminder.
    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, body, priority, send_after, expires_at, status, dedupe_key, lease_token, leased_at, created_at)
         VALUES ('stale-1', 'message', 'welcome', 'phone', '919847011201', 'hi', 2, '2026-12-20T04:00:00Z', '2026-12-22T04:00:00Z', 'leased', 'test-stale-1', 'tok-1', '2026-12-20T04:00:00Z', '2026-12-20T04:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, body, priority, send_after, expires_at, status, dedupe_key, created_at)
         VALUES ('exp-1', 'message', 'welcome', 'phone', '919847011201', 'hi', 2, '2026-12-20T04:00:00Z', '2026-12-20T12:00:00Z', 'pending', 'test-exp-1', '2026-12-20T04:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO safety_classes (id, uid, name, class_date, start_time, reminders_json, status, change_stamp, created_at, created_by, created_by_name, updated_at)
         VALUES (50, 'saf-50', 'Safety Tomorrow', '2026-12-21', '10:00', '[{"days_before":1,"time":"18:00"}]', 'scheduled', 0, '2026-12-19T00:00:00Z', 1, 'Owner', '2026-12-19T00:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO safety_class_attendance (safety_class_id, student_id, status) VALUES (50, 1, 'invited')`,
      ),
      // D-143: the reminder goes to the class's group, linked the day before, and never to the invited student.
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, archived, created_at, created_by, created_by_name)
         VALUES (950, 'g-950', 'Pulikkal Boys Dec 2026', 'male', '2026-12-01', '2026-12-31', 'manual', 'https://chat.whatsapp.com/Link950', 0, '2026-12-01T00:00:00Z', 1, 'Owner')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO safety_class_groups (safety_class_id, group_id, created_at) VALUES (50, 950, '2026-12-19T00:00:00Z')`,
      ),
    ]);

    // Clock = 2026-12-20 18:10 IST = 2026-12-20T12:40:00Z (after fee_reminder 10:00, safety reminder 18:00, AND test_reminder 18:00!)
    const runAt = new Date('2026-12-20T12:40:00.000Z');
    setTestClock(runAt);
    await runScheduledWaHousekeeping(env, runAt);
    // Run twice to confirm full idempotency (`BR-WA-60`):
    await runScheduledWaHousekeeping(env, runAt);

    // Step 1: stale-1 returned to pending
    const staleAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT status FROM wa_outbox WHERE uid = 'stale-1'",
    ).first<{ status: string }>();
    expect(staleAfter?.status).toBe('pending');

    // Step 2: exp-1 marked expired
    const expAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT status FROM wa_outbox WHERE uid = 'exp-1'",
    ).first<{ status: string }>();
    expect(expAfter?.status).toBe('expired');

    // Step 3: fee_reminder queued for pulikkal (#4, #5 have unpaid fees & upcoming tests; #3 has 0 balance; #10 is blocked; branch2 disabled -> 0).
    const pulikkalFeeRows = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT student_id FROM wa_outbox WHERE template_kind = 'fee_reminder'",
    ).all<{ student_id: number }>();
    expect(pulikkalFeeRows.results.map((r) => r.student_id)).toEqual(expect.arrayContaining([4, 5]));
    expect(pulikkalFeeRows.results.map((r) => r.student_id)).not.toContain(10);

    const branch2FeeCount = await env.DB_BRANCH_BRANCH2.prepare(
      "SELECT COUNT(*) AS c FROM wa_outbox WHERE template_kind = 'fee_reminder'",
    ).first<{ c: number }>();
    expect(branch2FeeCount?.c).toBe(0);

    // Step 4 (D-143): safety_class_reminder queued once for the class's group, and not for invited student #1
    const safetyRows = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT dedupe_key, target_type, target, student_id FROM wa_outbox WHERE template_kind = 'safety_class_reminder'",
    ).all<{ dedupe_key: string; target_type: string; target: string; student_id: number | null }>();
    expect(safetyRows.results).toEqual([
      {
        dedupe_key: 'safety:50:0:0:g950',
        target_type: 'group',
        target: 'https://chat.whatsapp.com/Link950',
        student_id: null,
      },
    ]);

    // Step 5 (D-107): learners_test_reminder for #12 (learners_test_date = 2026-12-21) & driving_test_reminder for #5 (test_date = 2026-12-21, stage = test_scheduled), expiring 09:00 IST on 2026-12-21 (`2026-12-21T03:30:00.000Z`).
    const ltest = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT student_id, dedupe_key, expires_at, priority FROM wa_outbox WHERE template_kind = 'learners_test_reminder'",
    ).first<{ student_id: number; dedupe_key: string; expires_at: string; priority: number }>();
    expect(ltest).toEqual({
      student_id: 12,
      dedupe_key: 'ltest:12:2026-12-21',
      expires_at: '2026-12-21T03:30:00.000Z',
      priority: 3,
    });

    const dtest = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT student_id, dedupe_key, expires_at, priority FROM wa_outbox WHERE template_kind = 'driving_test_reminder'",
    ).first<{ student_id: number; dedupe_key: string; expires_at: string; priority: number }>();
    expect(dtest).toEqual({
      student_id: 5,
      dedupe_key: 'dtest:5:2026-12-21',
      expires_at: '2026-12-21T03:30:00.000Z',
      priority: 3,
    });
  });

  it('T-WA-36 isolates per-branch failures in the scheduler so branch2 reminders and 03:00 reconcile still run', async () => {
    // Enable branch2 sender and set an upcoming test tomorrow so branch2 has a due fee reminder.
    await env.DB_CENTRAL.batch([
      env.DB_CENTRAL.prepare(
        `INSERT OR IGNORE INTO wa_senders (id, label, phone, status, desired, connected_at, created_at)
         VALUES (2, 'Sender 2', '919847000002', 'connected', 'idle', '2026-12-20T04:30:00Z', '2026-12-20T04:30:00Z')`,
      ),
      env.DB_CENTRAL.prepare('UPDATE branches SET wa_sender_id = 2 WHERE id = 2'),
    ]);
    await env.DB_BRANCH_BRANCH2.prepare(
      "UPDATE students SET test_date = '2026-12-28' WHERE id = 4",
    ).run();

    // Seed settings for fee_reminder so 03:00 IST triggers due fee reminder in both branches when send_time <= '03:00'.
    const feeCfg = JSON.stringify({
      enabled: true,
      days_before: [7, 3, 1],
      send_time: '00:00',
    });
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE settings SET value_json = ?1 WHERE key = 'fee_reminder'",
    )
      .bind(feeCfg)
      .run();
    await env.DB_BRANCH_BRANCH2.prepare(
      "UPDATE settings SET value_json = ?1 WHERE key = 'fee_reminder'",
    )
      .bind(feeCfg)
      .run();

    const errors: Array<{ event: string; fields: Record<string, unknown> }> = [];
    // 2026-12-20T21:30:00.000Z == 2026-12-21 03:00:00 IST.
    const clock0300 = new Date('2026-12-20T21:30:00.000Z');
    setTestClock(clock0300);

    await expect(
      runScheduledWaHousekeeping(env, clock0300, {
        onBranchPass: (slug) => {
          if (slug === 'pulikkal') {
            throw new Error('simulated pulikkal failure');
          }
        },
        logError: (event, fields) => {
          errors.push({ event, fields });
        },
      }),
    ).resolves.toBeUndefined();

    // branch2 fee reminder queued despite pulikkal throwing.
    const b2Count = await env.DB_BRANCH_BRANCH2.prepare(
      "SELECT COUNT(*) AS c FROM wa_outbox WHERE template_kind = 'fee_reminder'",
    ).first<{ c: number }>();
    expect(b2Count?.c).toBeGreaterThan(0);

    // 03:00 reconcile ran and recorded reconcile.last_day = '2026-12-21'.
    const recKv = await env.DB_CENTRAL.prepare(
      "SELECT value FROM system_kv WHERE key = 'reconcile.last_day'",
    ).first<{ value: string }>();
    expect(recKv?.value).toBe('2026-12-21');

    // Error was logged with the failing branch's slug.
    expect(errors.some((e) => e.fields.branch === 'pulikkal')).toBe(true);
  });
});
