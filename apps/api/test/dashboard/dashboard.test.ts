import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 3 Dashboards & Instructor Stage/Enrol (EP-DASH-01/02, EP-STU-18/19, EP-STF-04)', () => {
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

  it('T-DSH-01..03, T-DSH-13..15: staff & instructor dashboards with month/previous/tests/activity', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const arunCookie = await signInAs('instructor.a@test');

    // Add a settings.update row & a visible audit row to verify T-DSH-03 filtering
    await SELF.fetch('http://localhost/api/settings/class_defaults', {
      method: 'PUT',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ total_classes: 25, hours_per_class: 4 }),
    });
    await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'dsh-cls-1' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'dsh-cls-2' }),
      body: JSON.stringify({ action: 'complete', confirm: ['SAME_DAY_CLASS'] }),
    });

    const dashRes = await SELF.fetch('http://localhost/api/dashboard?month=2026-12', {
      headers: authHeaders(staffCookie),
    });
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as {
      month: {
        fee_income_paise: number;
        previous: { fee_income_paise: number };
      };
      now: {
        students_active: number;
        students_learning_licence: number;
        students_learning: number;
        students_licence_only: number;
      };
      tests: {
        learners: { id: number }[];
        driving: { id: number }[];
      };
      activity: { action: string }[];
      tests_soon?: unknown;
    };
    expect(dash.tests_soon).toBeUndefined();
    // Dec 2026 seed fee income: pay2 (200k) + pay5 (350k) + pay6 (200k) + pay9 (800k) - refund10 (200k) = 1,350,000
    expect(dash.month.fee_income_paise).toBe(1350000);
    // Nov 2026 seed fee income: pay1 (300k) + pay3 (950k) + pay4 (400k) + pay7 (200k) + pay8 (100k) = 1,950,000
    expect(dash.month.previous.fee_income_paise).toBe(1950000);
    // Current active students exclude A09 (archived) & A14/A15/A16 (past) -> 12
    expect(dash.now.students_active).toBe(12);
    expect(
      dash.now.students_learning_licence +
        dash.now.students_learning +
        dash.now.students_licence_only,
    ).toBe(dash.now.students_active);
    // T-DSH-02 / T-DSH-14 test lists: learners A12 (today+1), A07 (today+5); driving A05 (+1), A04 (+7) & A03/A10 (+3)
    expect(dash.tests.learners.map((s) => s.id)).toEqual([12, 7]);
    expect(dash.tests.driving.map((s) => s.id)).toEqual([5, 3, 10, 4]);
    // T-DSH-03: settings.update is absent from recent activity
    expect(dash.activity.some((a) => a.action === 'settings.update')).toBe(false);
    expect(dash.activity.length).toBeGreaterThanOrEqual(2);

    // T-DSH-04 + T-DSH-15: Instructor dashboard
    const instRes = await SELF.fetch('http://localhost/api/dashboard/instructor', {
      headers: authHeaders(arunCookie),
    });
    expect(instRes.status).toBe(200);
    const inst = (await instRes.json()) as {
      students: number;
      marked_today: number;
      almost_done: number;
      items: Record<string, unknown>[];
      pending: unknown[];
    };
    // D-136: every current student of pulikkal, A01 to A08 and A10 to A13.
    expect(inst.students).toBe(12);
    expect(inst.marked_today).toBe(2);
    expect(inst.almost_done).toBe(2); // A03 (24/25) & A04 (25/25)
    expect(inst.pending).toEqual([]);
    for (const item of inst.items) {
      expect(item).not.toHaveProperty('total_fee_paise');
      expect(item).not.toHaveProperty('discount_paise');
      expect(item).not.toHaveProperty('notes');
    }
  });

  it('T-STU-29, T-STU-30, T-STU-31, T-ROLE-14..17: EP-STU-18, EP-STU-19, EP-AUTH-04 & EP-STF-04 switches', async () => {
    const ownerCookie = await signInAs('owner@test');
    const staffCookie = await signInAs('staff.a@test');
    const arunCookie = await signInAs('instructor.a@test');

    // T-ROLE-14: Staff cannot change instructor permission switches on EP-STF-04
    const rStaffPerm = await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ permissions: { collect_fees: false } }),
    });
    expect(rStaffPerm.status).toBe(403);

    // Owner flips switches -> EP-AUTH-04 reflects them and audit logs staff.permissions
    const rOwnerPerm = await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(ownerCookie, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ permissions: { add_students: ['learning_licence'] } }),
    });
    expect(rOwnerPerm.status).toBe(200);

    const meRes = await SELF.fetch('http://localhost/api/me', { headers: authHeaders(arunCookie) });
    const me = (await meRes.json()) as {
      instructor: { add_students: string[]; collect_fees: boolean; add_extra_classes: boolean };
    };
    expect(me.instructor.add_students).toEqual(['learning_licence']);

    // Switched-off type refused with 403 on EP-STU-19
    expect(
      (
        await SELF.fetch('http://localhost/api/students/enrol', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-16-off' }),
          body: JSON.stringify({
            category: 'licence_only',
            name: 'Disallowed Type',
            whatsapp: '9847066111',
            gender: 'male',
            dob: '2001-01-01',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
          }),
        })
      ).status,
    ).toBe(403);

    // Turn all 3 types back on for Arun
    await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(ownerCookie, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({
        permissions: { add_students: ['learning_licence', 'learning', 'licence_only'] },
      }),
    });

    // T-STU-29 & T-ROLE-17: EP-STU-18 passed_on required, placement/unplaced null in B04, 30-day rule (including when pass date is null)
    expect(
      (
        await SELF.fetch('http://localhost/api/students/1/stage', {
          method: 'POST',
          headers: authHeaders(arunCookie),
          body: JSON.stringify({ stage: 'learners_passed' }),
        })
      ).status,
    ).toBe(400);

    // test_scheduled with null learners_passed_on must trigger 409 TEST_BEFORE_30_DAYS
    const rNullPassTest = await SELF.fetch('http://localhost/api/students/1/stage', {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({ stage: 'test_scheduled', test_date: '2026-12-25' }),
    });
    expect(rNullPassTest.status).toBe(409);

    // T-ROLE-17 (D-136): any current student with a licence, A07 (Suresh recorded) and A05 (Licence Only) too.
    expect(
      (
        await SELF.fetch('http://localhost/api/students/7/stage', {
          method: 'POST',
          headers: authHeaders(arunCookie),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/5/stage', {
          method: 'POST',
          headers: authHeaders(arunCookie),
          body: JSON.stringify({ stage: 'test_failed' }),
        })
      ).status,
    ).toBe(200);

    const rPass = await SELF.fetch('http://localhost/api/students/1/stage', {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-05' }),
    });
    expect(rPass.status).toBe(200);
    const dPass = (await rPass.json()) as Record<string, unknown> & {
      student: { stage: string };
    };
    expect(dPass.student.stage).toBe('learners_passed');
    expect(dPass).not.toHaveProperty('placement');
    expect(dPass).not.toHaveProperty('unplaced');

    const rEarlyTest = await SELF.fetch('http://localhost/api/students/1/stage', {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({ stage: 'test_scheduled', test_date: '2026-12-15' }),
    });
    expect(rEarlyTest.status).toBe(409);

    const rEarlyConfirmed = await SELF.fetch('http://localhost/api/students/1/stage', {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({
        stage: 'test_scheduled',
        test_date: '2026-12-15',
        confirm: ['TEST_BEFORE_30_DAYS'],
      }),
    });
    expect(rEarlyConfirmed.status).toBe(200);

    // Moving A03 (id=3) to licence_issued marks past: true and removes from Arun's EP-STU-01 list
    const rIssued = await SELF.fetch('http://localhost/api/students/3/stage', {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({ stage: 'licence_issued', licence_no: 'KL1020260003333' }),
    });
    expect(rIssued.status).toBe(200);
    expect(((await rIssued.json()) as { past: boolean }).past).toBe(true);
    const arunListAfterIssued = (await (
      await SELF.fetch('http://localhost/api/students', { headers: authHeaders(arunCookie) })
    ).json()) as { items: { id: number }[] };
    expect(arunListAfterIssued.items.some((s) => s.id === 3)).toBe(false);

    // T-STU-30 + T-STU-31 (D-136): EP-STU-19 writes a waiting student; the approval gives the code, the
    // standard fee, no instructor, the placement, and the request for the money taken; APP_NO_REQUIRED stays.
    const llForm = {
      category: 'learning_licence',
      name: 'Enrolled By Arun',
      whatsapp: '9847088201',
      gender: 'female',
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    const rEnrolLL = await SELF.fetch('http://localhost/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'stu-30-ll' }),
      body: JSON.stringify({ ...llForm, payment: { amount_paise: 200000, method: 'cash' } }),
    });
    expect(rEnrolLL.status).toBe(200);
    const dEnrolLL = (await rEnrolLL.json()) as {
      pending_student: { id: number; name: string; payment: { amount_paise: number; method: string } | null };
    };
    expect(dEnrolLL.pending_student).toMatchObject({ name: 'Enrolled By Arun', payment: { amount_paise: 200000, method: 'cash' } });

    const rApproveLL = await SELF.fetch(`http://localhost/api/pending-students/${dEnrolLL.pending_student.id}/approve`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'stu-30-ll-ok' }),
      body: JSON.stringify(llForm),
    });
    expect(rApproveLL.status).toBe(200);
    const approvedLL = (await rApproveLL.json()) as {
      student: { id: number; instructor: unknown; money: { balance_paise: number; total_fee_paise: number } };
      placement: unknown;
      collection: { amount_paise: number; method: string } | null;
    };
    expect(approvedLL.student.money.total_fee_paise).toBe(950000);
    expect(approvedLL.student.money.balance_paise).toBe(950000);
    expect(approvedLL.student.instructor).toBeNull();
    expect(approvedLL.collection).toMatchObject({ amount_paise: 200000, method: 'cash' });
    expect(approvedLL.placement).toEqual({
      group: { id: 2, name: 'Pulikkal Girls Dec 2026' },
      step: 'adding',
    });

    // Verify new student has no licence_app_no -> moving stage to learners_passed gives APP_NO_REQUIRED
    const rNeedApp = await SELF.fetch(`http://localhost/api/students/${approvedLL.student.id}/stage`, {
      method: 'POST',
      headers: authHeaders(arunCookie),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-20' }),
    });
    expect(rNeedApp.status).toBe(422);
    expect(((await rNeedApp.json()) as { error: { code: string } }).error.code).toBe('APP_NO_REQUIRED');

    // D-136: the duplicate number is not asked of the instructor (a waiting student is saved) but of staff at
    // approval, with CONFIRM_REQUIRED and then confirm.
    const loForm = {
      category: 'licence_only',
      name: 'Licence Only Student',
      whatsapp: '9847088201',
      gender: 'male',
      dob: '2000-01-01',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    const rDup = await SELF.fetch('http://localhost/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'stu-30-dup' }),
      body: JSON.stringify(loForm),
    });
    expect(rDup.status).toBe(200);
    const dupId = ((await rDup.json()) as { pending_student: { id: number } }).pending_student.id;
    const approveLo = (key: string, body: object) =>
      SELF.fetch(`http://localhost/api/pending-students/${dupId}/approve`, {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
        body: JSON.stringify(body),
      });
    expect((await approveLo('stu-30-dup-1', loForm)).status).toBe(409);
    const rDupConf = await approveLo('stu-30-dup-2', { ...loForm, confirm: ['DUPLICATE_PHONE'] });
    expect(rDupConf.status).toBe(200);
    const loId = ((await rDupConf.json()) as { student: { id: number } }).student.id;
    const loRow = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT instructor_staff_id FROM students WHERE id = ?1',
    )
      .bind(loId)
      .first<{ instructor_staff_id: number | null }>();
    expect(loRow?.instructor_staff_id).toBeNull();
    // D-136: the Licence Only student is in every instructor's list.
    const arunList = (await (
      await SELF.fetch('http://localhost/api/students', { headers: authHeaders(arunCookie) })
    ).json()) as { items: { id: number }[] };
    expect(arunList.items.some((s) => s.id === loId)).toBe(true);
  });

  it('T-DSH-05, T-DSH-07, T-DSH-11, T-ISO-08: alerts, branch audit and Super Admin overview', async () => {
    const owner = await signInAs('owner@test');
    const staffA = await signInAs('staff.a@test');
    const arun = await signInAs('instructor.a@test');

    // Record a visible audit row within this isolated test so EP-AUD-01 can filter it
    await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arun, { 'Content-Type': 'application/json', 'Idempotency-Key': 'dsh-aud-cls-1' }),
      body: JSON.stringify({ action: 'complete' }),
    });

    // T-DSH-11: EP-AUD-01 owner only, filterable by action and date
    const staffAudit = await SELF.fetch('http://localhost/api/audit', {
      headers: authHeaders(staffA),
    });
    expect(staffAudit.status).toBe(403);

    const ownerAudit = await SELF.fetch(
      'http://localhost/api/audit?action=class.complete&from=2026-12-20&to=2026-12-20',
      { headers: authHeaders(owner, { 'X-Branch': 'pulikkal' }) },
    );
    expect(ownerAudit.status).toBe(200);
    const auditBody = (await ownerAudit.json()) as { items: { action: string }[] };
    expect(auditBody.items.length).toBeGreaterThanOrEqual(1);
    expect(auditBody.items.every((a) => a.action === 'class.complete')).toBe(true);

    // T-DSH-07: Alerts on pulikkal + branch2 + owner-only RECONCILE_MISMATCH
    await env.DB_BRANCH_PULIKKAL.batch([
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary)
         VALUES ('2026-12-20T04:30:00Z', NULL, 'System', 'system', 'reconcile.mismatch', 'students', 1, 1, 'Mismatch check')`,
      ),
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name, invite_sent_at, wa_added_at)
         VALUES (2, 10, 'learners_passed', '2026-12-20T04:30:00Z', 1, 'Owner', NULL, NULL)`,
      ),
    ]);

    const staffAlerts = (await (
      await SELF.fetch('http://localhost/api/alerts', { headers: authHeaders(staffA) })
    ).json()) as { items: { code: string; count: number | null; link: string | null }[] };
    const staffCodes = staffAlerts.items.map((i) => i.code);
    expect(staffCodes).toContain('GROUP_TO_ADD');
    // D-136: NO_INSTRUCTOR is removed and never appears.
    expect(staffCodes).not.toContain('NO_INSTRUCTOR');
    expect(staffCodes).toContain('TEST_SOON_DUE');
    expect(staffCodes).toContain('STUDENT_NO_GROUP');
    expect(staffCodes).toContain('WA_INVALID_NUMBERS');
    expect(staffCodes).toContain('WA_GATEWAY_OFFLINE');
    expect(staffCodes).not.toContain('RECONCILE_MISMATCH');

    const ownerAlerts = (await (
      await SELF.fetch('http://localhost/api/alerts', {
        headers: authHeaders(owner, { 'X-Branch': 'pulikkal' }),
      })
    ).json()) as { items: { code: string }[] };
    expect(ownerAlerts.items.map((i) => i.code)).toContain('RECONCILE_MISMATCH');

    const b2Alerts = (await (
      await SELF.fetch('http://localhost/api/alerts', {
        headers: authHeaders(owner, { 'X-Branch': 'branch2' }),
      })
    ).json()) as { items: { code: string }[] };
    expect(b2Alerts.items.map((i) => i.code)).toContain('WA_NO_SENDER');

    // T-DSH-05 & T-ISO-08: EP-ADM-07 reads both branches with no writes and sums figures
    await env.DB_BRANCH_BRANCH2.prepare(
      `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, created_at, created_by, created_by_name, voided_at, voided_by, voided_by_name, void_reason)
       VALUES ('PM2-pay-void-dsh', 1, 'payment', 'PM2-R-990001', 200000, 'cash', '2026-12-10', '2026-12-10T04:30:00Z', 1, 'Owner', '2026-12-10T05:00:00Z', 1, 'Owner', 'Void test')`,
    ).run();

    const centralCountBefore = await env.DB_CENTRAL.prepare(
      'SELECT COUNT(*) AS c FROM admin_audit_log',
    ).first<{ c: number }>();
    const branchAuditBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM audit_log',
    ).first<{ c: number }>();

    const dashA = (await (
      await SELF.fetch('http://localhost/api/dashboard?month=2026-12', {
        headers: authHeaders(staffA),
      })
    ).json()) as { month: { fee_income_paise: number; net_paise: number } };

    const ovRes = await SELF.fetch('http://localhost/api/admin/overview?month=2026-12', {
      headers: authHeaders(owner),
    });
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      branches: {
        branch: { slug: string };
        month: { fee_income_paise: number; expenses_paise: number; net_paise: number };
        now: { students_active: number; outstanding_paise: number };
      }[];
      combined: {
        month: { fee_income_paise: number; expenses_paise: number; net_paise: number };
        now: { students_active: number; outstanding_paise: number };
      };
      senders: unknown[];
      voids: { count: number; amount_paise: number };
    };

    expect(ov.branches).toHaveLength(2);
    const ovA = ov.branches.find((b) => b.branch.slug === 'pulikkal')!;
    const ovB = ov.branches.find((b) => b.branch.slug === 'branch2')!;
    expect(ovA.month.fee_income_paise).toBe(dashA.month.fee_income_paise);
    expect(ovA.month.net_paise).toBe(dashA.month.net_paise);
    expect(ov.combined.month.fee_income_paise).toBe(
      ovA.month.fee_income_paise + ovB.month.fee_income_paise,
    );
    expect(ov.combined.now.students_active).toBe(
      ovA.now.students_active + ovB.now.students_active,
    );
    expect(ov.voids).toEqual({ count: 1, amount_paise: 200000 });
    expect(ov.senders).toHaveLength(1);

    const centralCountAfter = await env.DB_CENTRAL.prepare(
      'SELECT COUNT(*) AS c FROM admin_audit_log',
    ).first<{ c: number }>();
    const branchAuditAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM audit_log',
    ).first<{ c: number }>();
    expect(centralCountAfter?.c).toBe(centralCountBefore?.c);
    expect(branchAuditAfter?.c).toBe(branchAuditBefore?.c);
  });
});
