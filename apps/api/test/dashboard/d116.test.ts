import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

interface AlertItem {
  code: string;
  level: 'info' | 'warning' | 'danger';
  count: number | null;
  message: string;
  link: string | null;
}

describe('Stage B13 / D-116: three staff alerts, stage labels in activity log, and Undo flows', () => {
  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-DSH-07: the alert codes appear under their conditions (D-136: NO_INSTRUCTOR never), RECONCILE_MISMATCH is owner-only, and GROUP_FAILED never appears', async () => {
    const owner = await signInAs('owner@test');
    const staffA = await signInAs('staff.a@test');

    const seenCodes = new Set<string>();

    // 1. branch2 has no sender -> WA_NO_SENDER
    const b2Res = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(owner, { 'X-Branch': 'branch2' }),
    });
    expect(b2Res.status).toBe(200);
    const b2Alerts = ((await b2Res.json()) as { items: AlertItem[] }).items;
    expect(b2Alerts.map((a) => a.code)).toContain('WA_NO_SENDER');
    for (const a of b2Alerts) seenCodes.add(a.code);

    // 2. pulikkal baseline has WA_GATEWAY_OFFLINE, WA_INVALID_NUMBERS, TEST_SOON_DUE, STUDENT_NO_GROUP (D-136: no NO_INSTRUCTOR)
    // Add conditions for WA_DISCONNECTED, WA_PAUSED, WA_FAILED, WA_EXPIRED, WA_QUEUE_LONG, GROUP_TO_ADD,
    // GROUP_WRONG_GENDER, TEST_FAILED, TEST_PASSED, LICENCE_ISSUED_RECENT, RECONCILE_MISMATCH.
    // D-129: the seed's A04 was sent the link and has not joined, so since D-129 she raises GROUP_TO_ADD by herself.
    // She is marked added first, so that code appears under its own condition only (docs/13 T-DSH-07).
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE group_members SET wa_added_at = ?1 WHERE student_id = 4')
      .bind('2026-12-20T04:30:00Z')
      .run();
    const baseline = await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) });
    expect(((await baseline.json()) as { items: AlertItem[] }).items.map((a) => a.code)).not.toContain(
      'GROUP_TO_ADD',
    );
    await env.DB_CENTRAL.prepare(
      `UPDATE wa_senders SET status = 'disconnected', paused = 1, paused_reason = 'manual', per_day = 1 WHERE id = 1`,
    ).run();

    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, priority, target_type, target, student_id, body, status, send_after, created_at, expires_at)
         VALUES ('b13-fail-1', 'b13:fail:1', 'message', 'welcome', 2, 'phone', '9847011201', 1, 'hi', 'failed', '2026-12-20T01:00:00Z', '2026-12-20T01:00:00Z', '2026-12-22T01:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, priority, target_type, target, student_id, body, status, send_after, created_at, expires_at)
         VALUES ('b13-exp-1', 'b13:exp:1', 'message', 'welcome', 2, 'phone', '9847011201', 1, 'hi', 'expired', '2026-12-20T01:00:00Z', '2026-12-20T01:00:00Z', '2026-12-20T02:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, priority, target_type, target, student_id, body, status, send_after, created_at, expires_at)
         VALUES ('b13-pend-1', 'b13:pend:1', 'message', 'welcome', 2, 'phone', '9847011201', 1, 'hi', 'pending', '2026-12-20T01:00:00Z', '2026-12-20T01:00:00Z', '2026-12-22T01:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, priority, target_type, target, student_id, body, status, send_after, created_at, expires_at)
         VALUES ('b13-pend-2', 'b13:pend:2', 'message', 'welcome', 2, 'phone', '9847011202', 2, 'hi', 'pending', '2026-12-20T01:00:00Z', '2026-12-20T01:00:00Z', '2026-12-22T01:00:00Z')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (2, 10, 'learners_passed', '2026-12-20T04:30:00Z', 1, 'Owner', NULL, NULL)`,
      ),
      // GROUP_WRONG_GENDER: a current male student (A01) in the Girls group.
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (2, 1, 'manual', '2026-12-20T04:30:00Z', 1, 'Owner', NULL, NULL)`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary)
         VALUES ('2026-12-20T04:30:00Z', NULL, 'System', 'system', 'reconcile.mismatch', 'students', 1, 1, 'Mismatch check')`,
      ),
    ]);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'licence_issued', licence_issued_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(200);

    const staffRes = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(staffA),
    });
    expect(staffRes.status).toBe(200);
    const staffAlerts = ((await staffRes.json()) as { items: AlertItem[] }).items;
    const staffCodes = staffAlerts.map((a) => a.code);
    expect(staffCodes).not.toContain('RECONCILE_MISMATCH');
    expect(staffCodes).not.toContain('GROUP_FAILED');

    const ownerRes = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(owner, { 'X-Branch': 'pulikkal' }),
    });
    expect(ownerRes.status).toBe(200);
    const ownerAlerts = ((await ownerRes.json()) as { items: AlertItem[] }).items;
    const ownerCodes = ownerAlerts.map((a) => a.code);
    expect(ownerCodes).toContain('RECONCILE_MISMATCH');
    expect(ownerCodes).not.toContain('GROUP_FAILED');

    // Ordering check: TEST_FAILED, TEST_PASSED, LICENCE_ISSUED_RECENT appear after STUDENT_NO_GROUP and before
    // RECONCILE_MISMATCH. D-136: NO_INSTRUCTOR is removed and never appears.
    expect(ownerCodes).not.toContain('NO_INSTRUCTOR');
    const idxNoInst = ownerCodes.indexOf('STUDENT_NO_GROUP');
    const idxFailed = ownerCodes.indexOf('TEST_FAILED');
    const idxPassed = ownerCodes.indexOf('TEST_PASSED');
    const idxIssued = ownerCodes.indexOf('LICENCE_ISSUED_RECENT');
    const idxReconcile = ownerCodes.indexOf('RECONCILE_MISMATCH');
    expect(idxNoInst).toBeGreaterThan(-1);
    expect(idxFailed).toBeGreaterThan(idxNoInst);
    expect(idxPassed).toBeGreaterThan(idxFailed);
    expect(idxIssued).toBeGreaterThan(idxPassed);
    expect(idxReconcile).toBeGreaterThan(idxIssued);

    for (const code of ownerCodes) seenCodes.add(code);

    // D-136: NO_INSTRUCTOR is removed. COLLECTIONS_TO_APPROVE (T-DSH-19) and STUDENTS_TO_APPROVE (T-DSH-20) are
    // proved in their own tests, so this test sees 16 of the 18 codes.
    const expected16 = [
      'WA_NO_SENDER',
      'WA_DISCONNECTED',
      'WA_GATEWAY_OFFLINE',
      'WA_PAUSED',
      'WA_FAILED',
      'WA_EXPIRED',
      'WA_QUEUE_LONG',
      'WA_INVALID_NUMBERS',
      'TEST_SOON_DUE',
      'STUDENT_NO_GROUP',
      'GROUP_TO_ADD',
      'GROUP_WRONG_GENDER',
      'TEST_FAILED',
      'TEST_PASSED',
      'LICENCE_ISSUED_RECENT',
      'RECONCILE_MISMATCH',
    ];
    expect(Array.from(seenCodes).sort()).toEqual(expected16.sort());
    expect(seenCodes.size).toBe(16);
  });

  it('T-DSH-17: three D-116 alerts appear with exact text/links/levels, clear on action/date/archive, obey IST midnight, isolate branches, and refuse instructor/VI', async () => {
    const owner = await signInAs('owner@test');
    const staffA = await signInAs('staff.a@test');
    const staffB = await signInAs('staff.b@test');
    const instructor = await signInAs('instructor.a@test');
    const vehicleIncharge = await signInAs('vehicle.a@test');

    // Baseline seed: none of the three codes appear (A14 & A15 licences are months old)
    const baseRes = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(staffA),
    });
    expect(baseRes.status).toBe(200);
    const baseCodes = ((await baseRes.json()) as { items: AlertItem[] }).items.map((a) => a.code);
    expect(baseCodes).not.toContain('TEST_FAILED');
    expect(baseCodes).not.toContain('TEST_PASSED');
    expect(baseCodes).not.toContain('LICENCE_ISSUED_RECENT');

    // Trigger each of the three in pulikkal
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/6', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'licence_issued', licence_issued_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(200);

    // Put DIFFERENT counts in branch2 (2 test_failed, 0 test_passed, 0 licence_issued_recent) to prove isolation
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffB),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4', {
          method: 'PATCH',
          headers: authHeaders(staffB),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);

    // Check pulikkal as staff and as owner
    for (const headers of [
      authHeaders(staffA),
      authHeaders(owner, { 'X-Branch': 'pulikkal' }),
    ]) {
      const res = await SELF.fetch('http://localhost/api/alerts', { headers });
      expect(res.status).toBe(200);
      const items = ((await res.json()) as { items: AlertItem[] }).items;
      expect(items.find((i) => i.code === 'TEST_FAILED')).toEqual({
        code: 'TEST_FAILED',
        level: 'warning',
        count: 1,
        message: '1 student failed the driving test. Set a new test date.',
        link: '/b/pulikkal/students?stage=test_failed',
      });
      expect(items.find((i) => i.code === 'TEST_PASSED')).toEqual({
        code: 'TEST_PASSED',
        level: 'info',
        count: 1,
        message: '1 student passed the driving test. Record the licence when it is issued.',
        link: '/b/pulikkal/students?stage=test_passed',
      });
      expect(items.find((i) => i.code === 'LICENCE_ISSUED_RECENT')).toEqual({
        code: 'LICENCE_ISSUED_RECENT',
        level: 'info',
        count: 1,
        message: '1 licence was issued in the last 7 days. Check the balance and close the file.',
        link: '/b/pulikkal/past-students',
      });
    }

    // Check branch2 has its own counts (plural wording for 2) and none of pulikkal's
    const b2Res = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(staffB),
    });
    expect(b2Res.status).toBe(200);
    const b2Items = ((await b2Res.json()) as { items: AlertItem[] }).items;
    expect(b2Items.find((i) => i.code === 'TEST_FAILED')).toEqual({
      code: 'TEST_FAILED',
      level: 'warning',
      count: 2,
      message: '2 students failed the driving test. Set a new test date.',
      link: '/b/branch2/students?stage=test_failed',
    });
    expect(b2Items.find((i) => i.code === 'TEST_PASSED')).toBeUndefined();
    expect(b2Items.find((i) => i.code === 'LICENCE_ISSUED_RECENT')).toBeUndefined();

    // Check EP-ADM-07 overview exposes the same per-branch alerts
    const ovRes = await SELF.fetch('http://localhost/api/admin/overview?month=2026-12', {
      headers: authHeaders(owner),
    });
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      branches: { branch: { slug: string }; alerts: AlertItem[] }[];
    };
    const ovPulikkal = ov.branches.find((b) => b.branch.slug === 'pulikkal')!;
    const ovBranch2 = ov.branches.find((b) => b.branch.slug === 'branch2')!;
    expect(ovPulikkal.alerts.find((a) => a.code === 'TEST_FAILED')?.count).toBe(1);
    expect(ovPulikkal.alerts.find((a) => a.code === 'TEST_PASSED')?.count).toBe(1);
    expect(ovPulikkal.alerts.find((a) => a.code === 'LICENCE_ISSUED_RECENT')?.count).toBe(1);
    expect(ovBranch2.alerts.find((a) => a.code === 'TEST_FAILED')?.count).toBe(2);
    expect(ovBranch2.alerts.find((a) => a.code === 'TEST_PASSED')).toBeUndefined();
    expect(ovBranch2.alerts.find((a) => a.code === 'LICENCE_ISSUED_RECENT')).toBeUndefined();

    // Instructor and Vehicle In-charge get 403 FORBIDDEN on EP-DASH-03
    const instAlertRes = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(instructor),
    });
    expect(instAlertRes.status).toBe(403);
    expect(((await instAlertRes.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    const viAlertRes = await SELF.fetch('http://localhost/api/alerts', {
      headers: authHeaders(vehicleIncharge),
    });
    expect(viAlertRes.status).toBe(403);
    expect(((await viAlertRes.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');

    // Clear all three in pulikkal:
    // 1. Set new test date for A03 -> TEST_FAILED clears
    expect(
      (
        await SELF.fetch('http://localhost/api/students/test-date', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'b13-td-clear-3',
          }),
          body: JSON.stringify({
            student_ids: [3],
            test_date: '2026-12-28',
            confirm: ['TEST_BEFORE_30_DAYS'],
          }),
        })
      ).status,
    ).toBe(200);
    // 2. Record A04 licence with 2026-12-13 (8th day back from 2026-12-20) -> TEST_PASSED clears, does NOT count as recent
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'licence_issued', licence_issued_on: '2026-12-13' }),
        })
      ).status,
    ).toBe(200);
    // 3. Archive A06 -> LICENCE_ISSUED_RECENT clears
    expect(
      (
        await SELF.fetch('http://localhost/api/students/6/archive', {
          method: 'POST',
          headers: authHeaders(staffA),
          body: JSON.stringify({ reason: 'Closed student file' }),
        })
      ).status,
    ).toBe(200);

    const clearedItems = ((await (
      await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) })
    ).json()) as { items: AlertItem[] }).items;
    expect(clearedItems.find((i) => i.code === 'TEST_FAILED')).toBeUndefined();
    expect(clearedItems.find((i) => i.code === 'TEST_PASSED')).toBeUndefined();
    expect(clearedItems.find((i) => i.code === 'LICENCE_ISSUED_RECENT')).toBeUndefined();

    // 7th day back (2026-12-14) counts on 2026-12-20 IST
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ licence_issued_on: '2026-12-14' }),
        })
      ).status,
    ).toBe(200);
    const day7Items = ((await (
      await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) })
    ).json()) as { items: AlertItem[] }).items;
    expect(day7Items.find((i) => i.code === 'LICENCE_ISSUED_RECENT')?.count).toBe(1);

    // Plural wording check for TEST_PASSED (2 students: A02 & A03) and LICENCE_ISSUED_RECENT (2 students: A04 & A05)
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/5', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'licence_issued', licence_issued_on: '2026-12-15' }),
        })
      ).status,
    ).toBe(200);
    const twoIssuedItems = ((await (
      await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) })
    ).json()) as { items: AlertItem[] }).items;
    expect(twoIssuedItems.find((i) => i.code === 'TEST_PASSED')).toMatchObject({
      count: 2,
      message: '2 students passed the driving test. Record the licence when it is issued.',
    });
    expect(twoIssuedItems.find((i) => i.code === 'LICENCE_ISSUED_RECENT')).toMatchObject({
      count: 2,
      message: '2 licences were issued in the last 7 days. Check the balance and close the file.',
    });

    // IST boundary test: 2026-12-20T19:00:00Z = 2026-12-21 00:30 IST.
    // On 2026-12-21 IST: 2026-12-15 counts (A05), 2026-12-14 does NOT (A04).
    setTestClock('2026-12-20T19:00:00Z');
    const istItems = ((await (
      await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) })
    ).json()) as { items: AlertItem[] }).items;
    expect(istItems.find((i) => i.code === 'LICENCE_ISSUED_RECENT')).toEqual({
      code: 'LICENCE_ISSUED_RECENT',
      level: 'info',
      count: 1,
      message: '1 licence was issued in the last 7 days. Check the balance and close the file.',
      link: '/b/pulikkal/past-students',
    });
  });

  it('T-DSH-18: student.stage summaries from EP-STU-04 and EP-STU-18 use STAGE_LABELS and appear in activity and students report', async () => {
    const staffA = await signInAs('staff.a@test');
    const arun = await signInAs('instructor.a@test');

    // 1. Staff sets A02 to test_failed via EP-STU-04
    const staffPatch = await SELF.fetch('http://localhost/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staffA),
      body: JSON.stringify({ stage: 'test_failed' }),
    });
    expect(staffPatch.status).toBe(200);
    const a2Name = ((await staffPatch.json()) as { student: { name: string } }).student.name;

    // Verify EP-REP-01 students report shows 'Test failed' from shared STAGE_LABELS (no stale copy)
    const repRes = await SELF.fetch(
      'http://localhost/api/reports/students?from=2026-01-01&to=2026-12-31',
      {
        headers: authHeaders(staffA),
      },
    );
    expect(repRes.status).toBe(200);
    const rep = (await repRes.json()) as { rows: { code: string; stage: string }[] };
    expect(rep.rows.find((r) => r.code === 'PLK-00002')?.stage).toBe('Test failed');

    // 2. Instructor Arun sets A02 to test_scheduled via EP-STU-18
    const instStage = await SELF.fetch('http://localhost/api/students/2/stage', {
      method: 'POST',
      headers: authHeaders(arun),
      body: JSON.stringify({ stage: 'test_scheduled' }),
    });
    expect(instStage.status).toBe(200);

    // 3. Check EP-DASH-01 activity
    const dashRes = await SELF.fetch('http://localhost/api/dashboard?month=2026-12', {
      headers: authHeaders(staffA),
    });
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as {
      activity: { action: string; actor_name: string; summary: string }[];
    };
    const stageRows = dash.activity.filter((a) => a.action === 'student.stage');
    expect(stageRows.length).toBeGreaterThanOrEqual(2);

    const arunRow = stageRows[0];
    const staffRow = stageRows[1];
    expect(arunRow.summary).toBe(`Arun set the stage of ${a2Name} (PLK-00002) to Test scheduled`);
    expect(arunRow.summary).not.toContain('test_scheduled');
    expect(staffRow.summary).toBe(`Priya set the stage of ${a2Name} (PLK-00002) to Test failed`);
    expect(staffRow.summary).not.toContain('test_failed');
  });

  it('T-STU-38: staff forward and back steps clear dates, restore active status, audit every step, and write no outbox rows', async () => {
    const staffA = await signInAs('staff.a@test');

    const [outboxBefore, paymentsBefore, classLogBefore, cachesBefore] = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM wa_outbox').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM payments').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM class_log').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        'SELECT COALESCE(SUM(paid_paise), 0) AS paid, COALESCE(SUM(completed_classes), 0) AS cls FROM students',
      ).first<{ paid: number; cls: number }>(),
    ]);

    // Read A12 initial learners_test_date
    const a12Init = (await (
      await SELF.fetch('http://localhost/api/students/12', { headers: authHeaders(staffA) })
    ).json()) as { student: { stage: string; learners_test_date: string | null } };
    expect(a12Init.student.stage).toBe('learners_applied');
    expect(a12Init.student.learners_test_date).not.toBeNull();

    // A12: EP-STU-07 with today, then Undo via EP-STU-04 { stage: 'learners_applied', learners_passed_on: null }
    expect(
      (
        await SELF.fetch('http://localhost/api/students/learners-passed', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'stu38-a12-pass',
          }),
          body: JSON.stringify({ student_ids: [12], passed_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(200);
    const a12Undo = await SELF.fetch('http://localhost/api/students/12', {
      method: 'PATCH',
      headers: authHeaders(staffA),
      body: JSON.stringify({ stage: 'learners_applied', learners_passed_on: null }),
    });
    expect(a12Undo.status).toBe(200);
    const a12After = ((await a12Undo.json()) as {
      student: { stage: string; learners_passed_on: string | null; learners_test_date: string | null };
    }).student;
    expect(a12After.stage).toBe('learners_applied');
    expect(a12After.learners_passed_on).toBeNull();
    expect(a12After.learners_test_date).toBe(a12Init.student.learners_test_date);

    // A02: EP-STU-08 with date 40 days after 2026-12-05 (2027-01-14), then EP-STU-08 with null
    expect(
      (
        await SELF.fetch('http://localhost/api/students/test-date', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'stu38-a02-set',
          }),
          body: JSON.stringify({ student_ids: [2], test_date: '2027-01-14' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/test-date', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'stu38-a02-clear',
          }),
          body: JSON.stringify({ student_ids: [2], test_date: null }),
        })
      ).status,
    ).toBe(200);
    const a02After = ((await (
      await SELF.fetch('http://localhost/api/students/2', { headers: authHeaders(staffA) })
    ).json()) as { student: { stage: string; test_date: string | null } }).student;
    expect(a02After.stage).toBe('learners_passed');
    expect(a02After.test_date).toBeNull();

    // A03: test_scheduled -> test_failed -> test_scheduled (keeps test_date) -> test_passed -> licence_issued -> test_passed (clears date & no, past=false)
    const a03Init = ((await (
      await SELF.fetch('http://localhost/api/students/3', { headers: authHeaders(staffA) })
    ).json()) as { student: { test_date: string | null } }).student;
    expect(a03Init.test_date).not.toBeNull();

    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    const a03BackSched = ((await (
      await SELF.fetch('http://localhost/api/students/3', {
        method: 'PATCH',
        headers: authHeaders(staffA),
        body: JSON.stringify({ stage: 'test_scheduled' }),
      })
    ).json()) as { student: { stage: string; test_date: string | null } }).student;
    expect(a03BackSched.stage).toBe('test_scheduled');
    expect(a03BackSched.test_date).toBe(a03Init.test_date);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/3', {
          method: 'PATCH',
          headers: authHeaders(staffA),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const a03Issued = ((await (
      await SELF.fetch('http://localhost/api/students/3', {
        method: 'PATCH',
        headers: authHeaders(staffA),
        body: JSON.stringify({
          stage: 'licence_issued',
          licence_no: 'KL1020260003999',
          licence_issued_on: '2026-12-20',
        }),
      })
    ).json()) as { student: { stage: string; past: boolean } }).student;
    expect(a03Issued.stage).toBe('licence_issued');
    expect(a03Issued.past).toBe(true);

    const a03UndoLic = ((await (
      await SELF.fetch('http://localhost/api/students/3', {
        method: 'PATCH',
        headers: authHeaders(staffA),
        body: JSON.stringify({ stage: 'test_passed', licence_issued_on: null, licence_no: null }),
      })
    ).json()) as {
      student: {
        stage: string;
        licence_issued_on: string | null;
        licence_no: string | null;
        past: boolean;
      };
    }).student;
    expect(a03UndoLic.stage).toBe('test_passed');
    expect(a03UndoLic.licence_issued_on).toBeNull();
    expect(a03UndoLic.licence_no).toBeNull();
    expect(a03UndoLic.past).toBe(false);

    // A01: EP-STU-21 set date, then null -> enrolled with no learners_test_date
    expect(
      (
        await SELF.fetch('http://localhost/api/students/learners-test-date', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'stu38-a01-set',
          }),
          body: JSON.stringify({ student_ids: [1], learners_test_date: '2026-12-28' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/learners-test-date', {
          method: 'POST',
          headers: authHeaders(staffA, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'stu38-a01-clear',
          }),
          body: JSON.stringify({ student_ids: [1], learners_test_date: null }),
        })
      ).status,
    ).toBe(200);
    const a01After = ((await (
      await SELF.fetch('http://localhost/api/students/1', { headers: authHeaders(staffA) })
    ).json()) as { student: { stage: string; learners_test_date: string | null } }).student;
    expect(a01After.stage).toBe('enrolled');
    expect(a01After.learners_test_date).toBeNull();

    // Every step audited (A12: 2, A02: 2, A03: 5, A01: 2 = 11 rows)
    const auditRows = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT student_id, action, summary FROM audit_log ORDER BY id ASC`,
    ).all<{ student_id: number | null; action: string; summary: string }>();
    const rows = auditRows.results ?? [];
    expect(rows.filter((r) => r.student_id === 12)).toHaveLength(2);
    expect(rows.filter((r) => r.student_id === 2)).toHaveLength(2);
    expect(rows.filter((r) => r.student_id === 3)).toHaveLength(5);
    expect(rows.filter((r) => r.student_id === 1)).toHaveLength(2);
    for (const r of rows.filter((x) => x.action === 'student.stage')) {
      expect(r.summary).toContain(' set the stage of ');
      expect(r.summary).not.toMatch(/learners_applied|test_failed|test_scheduled|test_passed|licence_issued/);
    }

    // No WhatsApp outbox row, money row, class row, or cache column modified by any stage change or undo
    const [outboxAfter, paymentsAfter, classLogAfter, cachesAfter] = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM wa_outbox').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM payments').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM class_log').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        'SELECT COALESCE(SUM(paid_paise), 0) AS paid, COALESCE(SUM(completed_classes), 0) AS cls FROM students',
      ).first<{ paid: number; cls: number }>(),
    ]);
    expect(outboxAfter?.c).toBe(outboxBefore?.c);
    expect(paymentsAfter?.c).toBe(paymentsBefore?.c);
    expect(classLogAfter?.c).toBe(classLogBefore?.c);
    expect(cachesAfter).toEqual(cachesBefore);
  });

  it('T-STU-39: instructor undo via EP-STU-18 keeps date, forbids changes after licence_issued, audits every accepted call, and writes no outbox rows', async () => {
    const arun = await signInAs('instructor.a@test');
    const staffA = await signInAs('staff.a@test');

    const [outboxBefore, paymentsBefore, classLogBefore, cachesBefore] = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM wa_outbox').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM payments').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM class_log').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        'SELECT COALESCE(SUM(paid_paise), 0) AS paid, COALESCE(SUM(completed_classes), 0) AS cls FROM students',
      ).first<{ paid: number; cls: number }>(),
    ]);

    // A12: learners_passed -> learners_applied (learners_passed_on stays!)
    const r1 = await SELF.fetch('http://localhost/api/students/12/stage', {
      method: 'POST',
      headers: authHeaders(arun),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-20' }),
    });
    expect(r1.status).toBe(200);
    const r2 = await SELF.fetch('http://localhost/api/students/12/stage', {
      method: 'POST',
      headers: authHeaders(arun),
      body: JSON.stringify({ stage: 'learners_applied' }),
    });
    expect(r2.status).toBe(200);
    const a12After = ((await r2.json()) as {
      student: { stage: string; learners_passed_on: string | null };
    }).student;
    expect(a12After.stage).toBe('learners_applied');
    expect(a12After.learners_passed_on).toBe('2026-12-20');

    // A03: test_passed -> test_scheduled -> test_passed -> licence_issued (past: true) -> test_passed (403 FORBIDDEN)
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3/stage', {
          method: 'POST',
          headers: authHeaders(arun),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3/stage', {
          method: 'POST',
          headers: authHeaders(arun),
          body: JSON.stringify({ stage: 'test_scheduled' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3/stage', {
          method: 'POST',
          headers: authHeaders(arun),
          body: JSON.stringify({ stage: 'test_passed' }),
        })
      ).status,
    ).toBe(200);
    const rLic = await SELF.fetch('http://localhost/api/students/3/stage', {
      method: 'POST',
      headers: authHeaders(arun),
      body: JSON.stringify({ stage: 'licence_issued' }),
    });
    expect(rLic.status).toBe(200);
    expect(((await rLic.json()) as { past: boolean }).past).toBe(true);

    // Next call after licence_issued is 403 FORBIDDEN and leaves A03 unchanged
    const rBlocked = await SELF.fetch('http://localhost/api/students/3/stage', {
      method: 'POST',
      headers: authHeaders(arun),
      body: JSON.stringify({ stage: 'test_passed' }),
    });
    expect(rBlocked.status).toBe(403);
    const a03StaffCheck = ((await (
      await SELF.fetch('http://localhost/api/students/3', { headers: authHeaders(staffA) })
    ).json()) as { student: { stage: string } }).student;
    expect(a03StaffCheck.stage).toBe('licence_issued');

    // Every accepted call (2 on A12 + 4 on A03 = 6) has a student.stage audit row with Arun's name & STAGE_LABELS
    const auditRows = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT actor_name, action, summary FROM audit_log WHERE action = 'student.stage' ORDER BY id ASC`,
    ).all<{ actor_name: string; action: string; summary: string }>();
    const rows = auditRows.results ?? [];
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.actor_name).toBe('Arun');
      expect(row.summary).toContain('Arun set the stage of ');
      expect(row.summary).not.toMatch(/learners_passed|learners_applied|test_passed|test_scheduled|licence_issued/);
    }

    const [outboxAfter, paymentsAfter, classLogAfter, cachesAfter] = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM wa_outbox').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM payments').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM class_log').first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        'SELECT COALESCE(SUM(paid_paise), 0) AS paid, COALESCE(SUM(completed_classes), 0) AS cls FROM students',
      ).first<{ paid: number; cls: number }>(),
    ]);
    expect(outboxAfter?.c).toBe(outboxBefore?.c);
    expect(paymentsAfter?.c).toBe(paymentsBefore?.c);
    expect(classLogAfter?.c).toBe(classLogBefore?.c);
    expect(cachesAfter).toEqual(cachesBefore);
  });
});
