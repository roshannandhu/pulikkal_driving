import { SELF, env } from 'cloudflare:test';
import { ERRORS } from '@pulikkal/shared/errors';
import { PERMISSIONS } from '@pulikkal/shared/permissions';
import type { User } from '@pulikkal/shared/types';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runDailyReconcileAndCleanup } from '../../src/db/reconcile';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runBranchPushScan } from '../../src/modules/push/scan';
import { deleteBranchStudent } from '../../src/modules/students/delete.service';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

const BRANCH_TABLES = [
  'settings',
  'counters',
  'idempotency_keys',
  'staff',
  'students',
  'bulk_imports',
  'payments',
  'cash_handovers',
  'cash_handover_items',
  'class_log',
  'groups',
  'group_members',
  'safety_classes',
  'safety_class_attendance',
  'expense_categories',
  'transactions',
  'salary_months',
  'wa_templates',
  'wa_outbox',
  'audit_log',
  'vehicle_logs',
  'paperwork_jobs',
] as const;

async function snapshotTableCounts(db: D1Database): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of BRANCH_TABLES) {
    const row = await db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).first<{ c: number }>();
    counts[table] = Number(row?.c ?? 0);
  }
  return counts;
}

async function createStudentForTest(
  session: { cookie?: string; token?: string },
  opts: {
    name: string;
    whatsapp: string;
    category?: 'learning_licence' | 'learning' | 'licence_only';
    instructor_staff_id?: number | null;
    enrol_date?: string;
    initial_payment?: { amount_paise: number; method: 'cash' | 'upi' | 'bank' };
    idemKey: string;
  },
) {
  const res = await SELF.fetch('http://example.com/api/students', {
    method: 'POST',
    headers: authHeaders(session, {
      'Content-Type': 'application/json',
      'Idempotency-Key': opts.idemKey,
    }),
    body: JSON.stringify({
      category: opts.category ?? 'learning_licence',
      name: opts.name,
      whatsapp: opts.whatsapp,
      gender: 'male',
      dob: '1999-05-14',
      address: '12 Private Lane, Pulikkal',
      licence_class: 'LMV',
      enrol_date: opts.enrol_date ?? '2026-12-20',
      ...(opts.instructor_staff_id !== undefined
        ? { instructor_staff_id: opts.instructor_staff_id }
        : {}),
      ...(opts.initial_payment ? { initial_payment: opts.initial_payment } : {}),
    }),
  });
  expect(res.status, await res.clone().text()).toBe(200);
  const body = (await res.json()) as {
    student: { id: number; code: string; name: string; whatsapp: string };
  };
  return body.student;
}

describe('Delete student EP-STU-22 (D-120: T-STU-40..45, T-PSH-15, T-MOCK-07)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    resetTestClock();
    setTestClock(DEFAULT_TEST_CLOCK);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-STU-40 deletes active, archived, and past students with all owned records while keeping handovers, audit history, counters, other students, and branch2 untouched', async () => {
    const staffA = await signInAs('staff.a@test', 'web');
    const owner = await signInAs('owner@test', 'web');
    const instA = await signInAs('instructor.a@test', 'web');

    const stu = await createStudentForTest(staffA, {
      name: 'B15 Full Delete Target',
      whatsapp: '9847815001',
      category: 'learning_licence',
      instructor_staff_id: 1,
      initial_payment: { amount_paise: 200000, method: 'upi' },
      idemKey: 'del-t40-stu-1',
    });

    // Instructor collects cash, then staff marks handed over via EP-PAY-10 + EP-PAY-11.
    const instCollect = await SELF.fetch(`http://example.com/api/students/${stu.id}/collect`, {
      method: 'POST',
      headers: authHeaders(instA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-inst-cash',
      }),
      body: JSON.stringify({ amount_paise: 50000, method: 'cash', reference: 'Road cash' }),
    });
    expect(instCollect.status, await instCollect.clone().text()).toBe(200);

    const pendingRes = await SELF.fetch('http://example.com/api/cash-with-instructors', {
      headers: authHeaders(staffA),
    });
    expect(pendingRes.status).toBe(200);
    const pendingBody = (await pendingRes.json()) as {
      items: Array<{
        instructor: { id: number };
        payments: Array<{ id: number; student: { id: number } }>;
      }>;
    };
    const instPaymentIds =
      pendingBody.items
        .find((g) => g.instructor.id === 1)
        ?.payments.filter((p) => p.student.id === stu.id)
        .map((p) => p.id) ?? [];
    expect(instPaymentIds.length).toBeGreaterThanOrEqual(1);

    const handoverRes = await SELF.fetch('http://example.com/api/cash-handovers', {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-ho-1',
      }),
      body: JSON.stringify({
        instructor_staff_id: 1,
        payment_ids: instPaymentIds,
        received_on: '2026-12-20',
      }),
    });
    expect(handoverRes.status, await handoverRes.clone().text()).toBe(200);
    const createdHo = (await handoverRes.json()) as {
      handover: { id: number; amount_paise: number; count: number; deleted_paise?: number };
    };
    expect(createdHo.handover).toMatchObject({
      amount_paise: 50000,
      count: instPaymentIds.length,
      deleted_paise: 0,
    });

    // Record another office payment then void it, plus an active refund and a voided refund.
    const pay2Res = await SELF.fetch(`http://example.com/api/students/${stu.id}/payments`, {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-pay-void',
      }),
      body: JSON.stringify({ amount_paise: 100000, method: 'cash', paid_on: '2026-12-20' }),
    });
    expect(pay2Res.status).toBe(200);
    const pay2Id = ((await pay2Res.json()) as { payment: { id: number } }).payment.id;

    const voidPayRes = await SELF.fetch(`http://example.com/api/payments/${pay2Id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Wrong amount entered' }),
    });
    expect(voidPayRes.status).toBe(200);

    const ref1Res = await SELF.fetch(`http://example.com/api/students/${stu.id}/refunds`, {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-ref-1',
      }),
      body: JSON.stringify({
        amount_paise: 25000,
        method: 'cash',
        paid_on: '2026-12-20',
        reason: 'Partial fee return',
      }),
    });
    expect(ref1Res.status).toBe(200);

    const ref2Res = await SELF.fetch(`http://example.com/api/students/${stu.id}/refunds`, {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-ref-2',
      }),
      body: JSON.stringify({
        amount_paise: 10000,
        method: 'cash',
        paid_on: '2026-12-20',
        reason: 'Duplicate refund',
      }),
    });
    expect(ref2Res.status).toBe(200);
    const ref2Id = ((await ref2Res.json()) as { payment: { id: number } }).payment.id;

    const voidRefRes = await SELF.fetch(`http://example.com/api/payments/${ref2Id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Voided duplicate refund' }),
    });
    expect(voidRefRes.status).toBe(200);

    // Record 1 class entry.
    const clsRes = await SELF.fetch(`http://example.com/api/students/${stu.id}/classes`, {
      method: 'POST',
      headers: authHeaders(instA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t40-cls-1',
      }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-12-20' }),
    });
    expect(clsRes.status).toBe(200);

    // Seed group membership, pending add_member outbox row, safety attendance, and sent outbox row.
    let groupRow = await env.DB_BRANCH_PULIKKAL.prepare('SELECT id FROM groups LIMIT 1').first<{ id: number }>();
    if (!groupRow) {
      await env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO groups (uid, name, gender, start_date, end_date, wa_status, invite_link, created_at, created_by, created_by_name)
         VALUES ('grp-del-test-1', 'Del Test Group', 'male', '2026-12-01', '2026-12-31', 'manual', 'https://chat.whatsapp.com/TestInvite123', '2026-12-20T04:30:00Z', 2, 'Priya')`,
      ).run();
      groupRow = await env.DB_BRANCH_PULIKKAL.prepare(`SELECT id FROM groups WHERE uid = 'grp-del-test-1'`).first<{
        id: number;
      }>();
    }
    let safetyRow = await env.DB_BRANCH_PULIKKAL.prepare('SELECT id FROM safety_classes LIMIT 1').first<{
      id: number;
    }>();
    if (!safetyRow) {
      await env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO safety_classes (uid, name, class_date, start_time, reminders_json, status, created_at, created_by, created_by_name)
         VALUES ('saf-del-test-1', 'Del Safety Class', '2026-12-25', '09:00', '[]', 'scheduled', '2026-12-20T04:30:00Z', 2, 'Priya')`,
      ).run();
      safetyRow = await env.DB_BRANCH_PULIKKAL.prepare(`SELECT id FROM safety_classes WHERE uid = 'saf-del-test-1'`).first<{
        id: number;
      }>();
    }
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT OR IGNORE INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name, add_queued_at)
       VALUES (?1, ?2, 'manual', '2026-12-20T04:30:00Z', 2, 'Priya', '2026-12-20T04:30:00Z')`,
    )
      .bind(groupRow!.id, stu.id)
      .run();
    const gmCountBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM group_members WHERE student_id = ?1',
    )
      .bind(stu.id)
      .first<{ c: number }>();
    expect(gmCountBefore?.c).toBe(1);
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, target_type, target, student_id, related_type, related_id, body, status, priority, send_after, created_at)
       VALUES ('out-del-add-1', ?1, 'add_member', 'custom', 'group', '120363000000000000@g.us', ?2, 'group', ?3, 'add', 'pending', 2, '2026-12-20T04:30:00Z', '2026-12-20T04:30:00Z')`,
    )
      .bind(`add_member:${groupRow!.id}:${stu.id}:deltest`, stu.id, groupRow!.id)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO safety_class_attendance (safety_class_id, student_id, status, marked_at, marked_by, marked_by_name)
       VALUES (?1, ?2, 'present', '2026-12-20T04:30:00Z', 2, 'Priya')`,
    )
      .bind(safetyRow!.id, stu.id)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, target_type, target, student_id, body, status, priority, send_after, sent_at, created_at)
       VALUES ('out-del-sent-1', ?1, 'message', 'custom', 'phone', '9847815001', ?2, 'Hello', 'sent', 3, '2026-12-20T04:00:00Z', '2026-12-20T04:01:00Z', '2026-12-20T04:00:00Z')`,
    )
      .bind(`del-sent:${stu.id}`, stu.id)
      .run();

    const otherStudentBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id, paid_paise, completed_classes FROM students WHERE id <> ?1 LIMIT 1`,
    )
      .bind(stu.id)
      .first<{ id: number; paid_paise: number; completed_classes: number }>();
    const countersBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT name, value FROM counters ORDER BY name`,
    ).all<{ name: string; value: number }>();
    const nonTargetPulikkalBefore = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM staff`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM groups`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM safety_classes`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM expense_categories`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM transactions`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM vehicle_logs`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM paperwork_jobs`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM payments WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM class_log WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM group_members WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS c FROM safety_class_attendance WHERE student_id <> ?1`,
      )
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS c FROM wa_outbox WHERE student_id IS NULL OR student_id <> ?1`,
      )
        .bind(stu.id)
        .first<{ c: number }>(),
    ]);
    const branch2Before = await snapshotTableCounts(env.DB_BRANCH_BRANCH2);

    const delRes = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        code: stu.code,
        reason: 'Entered twice in Pulikkal branch',
      }),
    });
    expect(delRes.status).toBe(204);
    expect(await delRes.text()).toBe('');

    for (const [sql, param] of [
      [`SELECT COUNT(*) AS c FROM students WHERE id = ?1`, stu.id],
      [`SELECT COUNT(*) AS c FROM payments WHERE student_id = ?1`, stu.id],
      [`SELECT COUNT(*) AS c FROM cash_handover_items WHERE payment_id IN (?1)`, instPaymentIds[0]],
      [`SELECT COUNT(*) AS c FROM class_log WHERE student_id = ?1`, stu.id],
      [`SELECT COUNT(*) AS c FROM group_members WHERE student_id = ?1`, stu.id],
      [`SELECT COUNT(*) AS c FROM safety_class_attendance WHERE student_id = ?1`, stu.id],
      [`SELECT COUNT(*) AS c FROM wa_outbox WHERE student_id = ?1`, stu.id],
    ] as const) {
      const row = await env.DB_BRANCH_PULIKKAL.prepare(sql).bind(param).first<{ c: number }>();
      expect(row?.c, sql).toBe(0);
    }

    const countersAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT name, value FROM counters ORDER BY name`,
    ).all<{ name: string; value: number }>();
    expect(countersAfter.results).toEqual(countersBefore.results);
    const otherStudentAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id, paid_paise, completed_classes FROM students WHERE id = ?1`,
    )
      .bind(otherStudentBefore!.id)
      .first<{ id: number; paid_paise: number; completed_classes: number }>();
    expect(otherStudentAfter).toEqual(otherStudentBefore);
    const nonTargetPulikkalAfter = await Promise.all([
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM staff`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM groups`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM safety_classes`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM expense_categories`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM transactions`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM vehicle_logs`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM paperwork_jobs`).first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM payments WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM class_log WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(`SELECT COUNT(*) AS c FROM group_members WHERE student_id <> ?1`)
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS c FROM safety_class_attendance WHERE student_id <> ?1`,
      )
        .bind(stu.id)
        .first<{ c: number }>(),
      env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS c FROM wa_outbox WHERE student_id IS NULL OR student_id <> ?1`,
      )
        .bind(stu.id)
        .first<{ c: number }>(),
    ]);
    expect(nonTargetPulikkalAfter).toEqual(nonTargetPulikkalBefore);
    expect(await snapshotTableCounts(env.DB_BRANCH_BRANCH2)).toEqual(branch2Before);

    // Cash handover keeps amount_paise, reduces count to 0, sets deleted_paise = 50000.
    const hoListRes = await SELF.fetch('http://example.com/api/cash-handovers', {
      headers: authHeaders(staffA),
    });
    expect(hoListRes.status).toBe(200);
    const hoList = (await hoListRes.json()) as {
      items: Array<{ id: number; amount_paise: number; count: number; deleted_paise: number }>;
    };
    expect(hoList.items.find((h) => h.id === createdHo.handover.id)).toMatchObject({
      id: createdHo.handover.id,
      amount_paise: 50000,
      count: 0,
      deleted_paise: 50000,
    });

    const deleteAuditRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT entity, entity_id, student_id, summary, before_json, after_json
         FROM audit_log
        WHERE action = 'student.delete' AND entity_id = ?1`,
    )
      .bind(stu.id)
      .first<{
        entity: string;
        entity_id: number;
        student_id: number;
        summary: string;
        before_json: string;
        after_json: string;
      }>();
    expect(deleteAuditRow).toBeDefined();
    expect(deleteAuditRow!.entity).toBe('students');
    expect(deleteAuditRow!.entity_id).toBe(stu.id);
    expect(deleteAuditRow!.student_id).toBe(stu.id);
    expect(deleteAuditRow!.summary).toBe(
      `Deleted ${stu.name} (${stu.code}): Entered twice in Pulikkal branch`,
    );
    expect(JSON.parse(deleteAuditRow!.before_json)).toEqual({
      code: stu.code,
      name: stu.name,
      category: 'learning_licence',
      total_fee_paise: 950000,
      paid_paise: 225000,
      payments: 3,
      refunds: 2,
      class_entries: 1,
    });
    expect(JSON.parse(deleteAuditRow!.after_json)).toEqual({
      reason: 'Entered twice in Pulikkal branch',
    });
    const combinedAuditText =
      deleteAuditRow!.summary + deleteAuditRow!.before_json + deleteAuditRow!.after_json;
    expect(combinedAuditText).not.toContain('9847815001');
    expect(combinedAuditText).not.toContain('12 Private Lane');
    expect(combinedAuditText).not.toContain('1999-05-14');

    // Audit API (EP-AUD-01) and Dashboard Recent Activity (EP-DASH-01) keep rows with student: null.
    const audRes = await SELF.fetch('http://example.com/api/audit?limit=30', {
      headers: authHeaders(owner, { 'X-Branch': 'pulikkal' }),
    });
    expect(audRes.status).toBe(200);
    const audBody = (await audRes.json()) as {
      items: Array<{ action: string; entity_id: number | null; student: unknown }>;
    };
    const audDelete = audBody.items.find(
      (i) => i.action === 'student.delete' && i.entity_id === stu.id,
    );
    expect(audDelete).toBeDefined();
    expect(audDelete!.student).toBeNull();
    const audPriorCreate = audBody.items.find(
      (i) => i.action === 'student.create' && i.entity_id === stu.id,
    );
    expect(audPriorCreate?.student).toBeNull();

    const dashRes = await SELF.fetch('http://example.com/api/dashboard', {
      headers: authHeaders(staffA),
    });
    expect(dashRes.status).toBe(200);
    const dashBody = (await dashRes.json()) as {
      activity?: Array<{ action: string; summary: string; student: unknown }>;
    };
    const dashDeleteEntry = dashBody.activity?.find(
      (a) => a.action === 'student.delete' && a.summary.includes(stu.code),
    );
    expect(dashDeleteEntry).toBeDefined();
    expect(dashDeleteEntry!.student).toBeNull();

    // Repeat DELETE -> 404 NOT_FOUND with NO second audit row; EP-STU-14 -> 404 NOT_FOUND.
    const repeatDel = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: stu.code, reason: 'Try deleting twice' }),
    });
    expect(repeatDel.status).toBe(404);
    const deleteAuditCount = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM audit_log WHERE action = 'student.delete' AND entity_id = ?1`,
    )
      .bind(stu.id)
      .first<{ c: number }>();
    expect(deleteAuditCount?.c).toBe(1);
    const histRes = await SELF.fetch(`http://example.com/api/students/${stu.id}/history`, {
      headers: authHeaders(staffA),
    });
    expect(histRes.status).toBe(404);

    // Archived and past students are both deletable (no STUDENT_ARCHIVED).
    const archStu = await createStudentForTest(staffA, {
      name: 'Archived Delete Target',
      whatsapp: '9847815002',
      idemKey: 'del-t40-arch',
    });
    const archRes = await SELF.fetch(`http://example.com/api/students/${archStu.id}/archive`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Archiving before delete test' }),
    });
    expect(archRes.status).toBe(200);
    const delArch = await SELF.fetch(`http://example.com/api/students/${archStu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: archStu.code, reason: 'Remove archived test row' }),
    });
    expect(delArch.status).toBe(204);

    const pastStu = await createStudentForTest(staffA, {
      name: 'Past Delete Target',
      whatsapp: '9847815003',
      category: 'licence_only',
      idemKey: 'del-t40-past',
    });
    const issueRes = await SELF.fetch(`http://example.com/api/students/${pastStu.id}`, {
      method: 'PATCH',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        licence_app_no: 'KL10202699003',
        stage: 'licence_issued',
        licence_no: 'KL10/2026/00999',
        licence_issued_on: '2026-12-20',
      }),
    });
    expect(issueRes.status, await issueRes.clone().text()).toBe(200);
    const delPast = await SELF.fetch(`http://example.com/api/students/${pastStu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: pastStu.code, reason: 'Remove past test row' }),
    });
    expect(delPast.status).toBe(204);
  });

  it('T-STU-41, T-STU-42 & T-STU-43 check permissions, isolation, case-insensitive trimmed code, validation, no idempotency, and CASH_NOT_HANDED_OVER', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');
    const staffB = await signInAs('staff.b@test', 'web');
    const instA = await signInAs('instructor.a@test', 'web');
    const vehA = await signInAs('vehicle.a@test', 'web');

    const stu = await createStudentForTest(staffA, {
      name: 'Guarded Delete Student',
      whatsapp: '9847815010',
      instructor_staff_id: 1,
      idemKey: 'del-t41-stu',
    });

    for (const badSess of [instA, vehA]) {
      const r = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
        method: 'DELETE',
        headers: authHeaders(badSess, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ code: stu.code, reason: 'Should be forbidden' }),
      });
      expect(r.status).toBe(403);
    }

    const crossHeader = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'X-Branch': 'branch2',
      }),
      body: JSON.stringify({ code: stu.code, reason: 'Wrong branch header' }),
    });
    expect(crossHeader.status).toBe(403);
    expect(((await crossHeader.json()) as { error: { code: string } }).error.code).toBe(
      'BRANCH_FORBIDDEN',
    );

    const staffBOnPulikkalId = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffB, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: stu.code, reason: 'Wrong branch lookup' }),
    });
    expect(staffBOnPulikkalId.status).toBe(404);

    for (const mismatchCode of [`${stu.code}X`, stu.code.replace(/^[A-Z]+-/, 'OTH-')]) {
      const wrongCode = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
        method: 'DELETE',
        headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ code: mismatchCode, reason: 'Wrong code provided' }),
      });
      expect(wrongCode.status).toBe(400);
      expect(await wrongCode.json()).toMatchObject({
        error: {
          code: 'VALIDATION',
          fields: { code: 'The code does not match.' },
        },
      });
    }

    for (const badBody of [
      { code: '', reason: 'Valid reason here' },
      { reason: 'Valid reason here' },
      { code: stu.code, reason: 'abc' },
      { code: stu.code, reason: ' abcd ' },
      { code: stu.code },
      { code: stu.code, reason: 'x'.repeat(201) },
      { code: stu.code, reason: 'Valid reason here', unexpected: true },
    ]) {
      const r = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
        method: 'DELETE',
        headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(badBody),
      });
      expect(r.status).toBe(400);
    }

    // Exact 5-character trimmed lower boundary succeeds on a disposable student.
    const minReasonStu = await createStudentForTest(staffA, {
      name: 'Min Reason Delete Student',
      whatsapp: '9847815011',
      idemKey: 'del-t42-min-reason',
    });
    const minReasonRes = await SELF.fetch(`http://example.com/api/students/${minReasonStu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: minReasonStu.code, reason: '12345' }),
    });
    expect(minReasonRes.status).toBe(204);

    // Instructor cash collection blocks until voided OR handed over.
    const c1 = await SELF.fetch(`http://example.com/api/students/${stu.id}/collect`, {
      method: 'POST',
      headers: authHeaders(instA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t43-c1',
      }),
      body: JSON.stringify({ amount_paise: 40000, method: 'cash' }),
    });
    expect(c1.status).toBe(200);

    const blocked1 = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(owner, {
        'Content-Type': 'application/json',
        'X-Branch': 'pulikkal',
      }),
      body: JSON.stringify({ code: ` ${stu.code.toLowerCase()} `, reason: 'Cash still with instructor' }),
    });
    expect(blocked1.status).toBe(409);
    expect(((await blocked1.json()) as { error: { code: string } }).error.code).toBe(
      'CASH_NOT_HANDED_OVER',
    );

    const pay1Row = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id FROM payments WHERE student_id = ?1 AND collected_by_staff_id = 1 AND voided_at IS NULL ORDER BY id DESC LIMIT 1`,
    )
      .bind(stu.id)
      .first<{ id: number }>();

    // Voided cash collection does NOT block.
    const stuVoidOnly = await createStudentForTest(staffA, {
      name: 'Void Unblocks Delete',
      whatsapp: '9847815011',
      instructor_staff_id: 1,
      idemKey: 'del-t43-stu-void',
    });
    const cv = await SELF.fetch(`http://example.com/api/students/${stuVoidOnly.id}/collect`, {
      method: 'POST',
      headers: authHeaders(instA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t43-cv',
      }),
      body: JSON.stringify({ amount_paise: 30000, method: 'cash' }),
    });
    expect(cv.status).toBe(200);
    const cvRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id FROM payments WHERE student_id = ?1 AND collected_by_staff_id = 1 LIMIT 1`,
    )
      .bind(stuVoidOnly.id)
      .first<{ id: number }>();
    await SELF.fetch(`http://example.com/api/payments/${cvRow!.id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Voided cash allows delete' }),
    });
    const delVoided = await SELF.fetch(`http://example.com/api/students/${stuVoidOnly.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: stuVoidOnly.code, reason: 'Deleted after void' }),
    });
    expect(delVoided.status).toBe(204);

    // Hand over pay1Row -> unblocks delete, no idempotency key saved, second call returns 404.
    const hoRes = await SELF.fetch('http://example.com/api/cash-handovers', {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t43-ho2',
      }),
      body: JSON.stringify({
        instructor_staff_id: 1,
        payment_ids: [pay1Row!.id],
        received_on: '2026-12-20',
      }),
    });
    expect(hoRes.status).toBe(200);
    const ho2Id = ((await hoRes.json()) as { handover: { id: number } }).handover.id;

    const idemHeaderKey = 'del-should-not-replay-key';
    const delOk = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(owner, {
        'Content-Type': 'application/json',
        'X-Branch': 'pulikkal',
        'Idempotency-Key': idemHeaderKey,
      }),
      body: JSON.stringify({
        code: `  ${stu.code.toLowerCase()}  `,
        reason: 'Approved by owner deletion',
      }),
    });
    expect(delOk.status).toBe(204);

    const idemStored = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM idempotency_keys WHERE key = ?1`,
    )
      .bind(idemHeaderKey)
      .first<{ c: number }>();
    expect(idemStored?.c).toBe(0);

    const secondSameIdem = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(owner, {
        'Content-Type': 'application/json',
        'X-Branch': 'pulikkal',
        'Idempotency-Key': idemHeaderKey,
      }),
      body: JSON.stringify({
        code: stu.code,
        reason: 'Approved by owner deletion',
      }),
    });
    expect(secondSameIdem.status).toBe(404);

    const hoCheck = await SELF.fetch('http://example.com/api/cash-handovers', {
      headers: authHeaders(staffA),
    });
    const hoItems = ((await hoCheck.json()) as { items: Array<{ id: number; count: number; deleted_paise: number }> })
      .items;
    expect(hoItems.find((h) => h.id === ho2Id)).toMatchObject({
      id: ho2Id,
      count: 0,
      deleted_paise: 40000,
    });
  });

  it('T-STU-44 & T-STU-45 verify trigger protection, deleting = 0 invariant, nightly reconcile clean, and EP-GW-01/02 missing-uid tolerance', async () => {
    const staffA = await signInAs('staff.a@test', 'web');
    const stu = await createStudentForTest(staffA, {
      name: 'Gateway Outbox Delete',
      whatsapp: '9847815020',
      idemKey: 'del-t45-stu',
    });
    const keepStu = await createStudentForTest(staffA, {
      name: 'Other Protected Student',
      whatsapp: '9847815021',
      initial_payment: { amount_paise: 100000, method: 'cash' },
      idemKey: 'del-t45-keep',
    });

    // T-STU-44 direct SQL guard: setting deleting = 1 on stu does NOT allow deleting keepStu's payment.
    await expect(
      env.DB_BRANCH_PULIKKAL.batch([
        env.DB_BRANCH_PULIKKAL.prepare('UPDATE students SET deleting = 1 WHERE id = ?1').bind(stu.id),
        env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM payments WHERE student_id = ?1').bind(keepStu.id),
      ]),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    // T-STU-44: exact 9-statement delete batch on a student with unhanded instructor cash aborts cleanly.
    const instA = await signInAs('instructor.a@test', 'web');
    const unhandedStu = await createStudentForTest(staffA, {
      name: 'Direct Batch Unhanded Student',
      whatsapp: '9847815022',
      instructor_staff_id: 1,
      idemKey: 'del-t44-unhanded',
    });
    const unhandedCollect = await SELF.fetch(`http://example.com/api/students/${unhandedStu.id}/collect`, {
      method: 'POST',
      headers: authHeaders(instA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t44-collect-1',
      }),
      body: JSON.stringify({ amount_paise: 30000, method: 'cash' }),
    });
    expect(unhandedCollect.status).toBe(200);

    await expect(
      env.DB_BRANCH_PULIKKAL.batch([
        env.DB_BRANCH_PULIKKAL.prepare(
          `UPDATE students
              SET deleting = 1
            WHERE id = ?1
              AND NOT EXISTS (
                SELECT 1 FROM payments p
                 WHERE p.student_id = students.id
                   AND p.kind = 'payment' AND p.method = 'cash'
                   AND p.collected_by_staff_id IS NOT NULL
                   AND p.voided_at IS NULL
                   AND NOT EXISTS (SELECT 1 FROM cash_handover_items chi WHERE chi.payment_id = p.id)
              )`,
        ).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(
          `DELETE FROM cash_handover_items
            WHERE payment_id IN (SELECT id FROM payments WHERE student_id = ?1)`,
        ).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM payments WHERE student_id = ?1`).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM class_log WHERE student_id = ?1`).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM group_members WHERE student_id = ?1`).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM safety_class_attendance WHERE student_id = ?1`).bind(
          unhandedStu.id,
        ),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM wa_outbox WHERE student_id = ?1`).bind(unhandedStu.id),
        env.DB_BRANCH_PULIKKAL.prepare(`DELETE FROM students WHERE id = ?1 AND deleting = 1`).bind(
          unhandedStu.id,
        ),
        env.DB_BRANCH_PULIKKAL.prepare(
          `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary)
           SELECT '2026-12-20T04:30:00Z', 2, 'Priya', 'staff', 'student.delete', 'students', ?1, ?1, 'Rollback check'
            WHERE changes() = 1`,
        ).bind(unhandedStu.id),
      ]),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);
    const unhandedRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id, deleting FROM students WHERE id = ?1`,
    )
      .bind(unhandedStu.id)
      .first<{ id: number; deleting: number }>();
    expect(unhandedRow).toEqual({ id: unhandedStu.id, deleting: 0 });

    // Concurrent instructor cash race between precheck and batch triggers PAYMENT_IMMUTABLE -> CASH_NOT_HANDED_OVER.
    const raceStu = await createStudentForTest(staffA, {
      name: 'Concurrent Race Student',
      whatsapp: '9847815023',
      instructor_staff_id: 1,
      idemKey: 'del-t44-race-stu',
    });
    const meRes = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staffA) });
    expect(meRes.status).toBe(200);
    const { user: staffActor } = (await meRes.json()) as { user: User };
    let raceInjected = false;
    const raceDb = {
      prepare: (sql: string) => env.DB_BRANCH_PULIKKAL.prepare(sql),
      batch: async (stmts: D1PreparedStatement[]) => {
        if (!raceInjected) {
          raceInjected = true;
          const collectRace = await SELF.fetch(`http://example.com/api/students/${raceStu.id}/collect`, {
            method: 'POST',
            headers: authHeaders(instA, {
              'Content-Type': 'application/json',
              'Idempotency-Key': 'del-t44-race-collect',
            }),
            body: JSON.stringify({ amount_paise: 25000, method: 'cash' }),
          });
          expect(collectRace.status).toBe(200);
        }
        return env.DB_BRANCH_PULIKKAL.batch(stmts);
      },
    } as unknown as D1Database;
    await expect(
      deleteBranchStudent(raceDb, staffActor, 'web', raceStu.id, {
        code: raceStu.code,
        reason: 'Concurrent handover trigger guard test',
      }),
    ).rejects.toMatchObject({ code: 'CASH_NOT_HANDED_OVER', status: 409 });
    const raceDeleting = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT deleting FROM students WHERE id = ?1`,
    )
      .bind(raceStu.id)
      .first<{ deleting: number }>();
    expect(raceDeleting?.deleting).toBe(0);

    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (uid, dedupe_key, job, template_kind, target_type, target, student_id, body, status, priority, send_after, lease_token, leased_at, created_at)
       VALUES ('out-del-leased-1', ?1, 'message', 'custom', 'phone', '9847815020', ?2, 'Msg', 'leased', 3, '2026-12-20T04:00:00Z', 'lease-del-1', '2026-12-20T04:29:00Z', '2026-12-20T04:00:00Z')`,
    )
      .bind(`leased-del:${stu.id}`, stu.id)
      .run();

    const senderBefore = await env.DB_CENTRAL.prepare(
      `SELECT consecutive_failures FROM wa_senders WHERE id = 1`,
    ).first<{ consecutive_failures: number }>();

    const delRes = await SELF.fetch(`http://example.com/api/students/${stu.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: stu.code, reason: 'Testing gateway ack after delete' }),
    });
    expect(delRes.status).toBe(204);

    // EP-GW-02 for the deleted outbox row returns 200 { ok: true } and increments no failure count.
    const ackRes = await SELF.fetch('http://example.com/api/gateway/ack', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GW_SECRET()}`,
      },
      body: JSON.stringify({
        uid: 'out-del-leased-1',
        branch: 'pulikkal',
        lease_token: 'lease-del-1',
        result: 'failed',
        error: 'Student removed mid-flight',
      }),
    });
    expect(ackRes.status).toBe(200);
    expect(await ackRes.json()).toEqual({ ok: true });

    // EP-GW-01 receipt for the deleted outbox row skips cleanly without throwing.
    const pullRes = await SELF.fetch('http://example.com/api/gateway/pull', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GW_SECRET()}`,
      },
      body: JSON.stringify({
        version: '1.0.0',
        max_jobs: 5,
        senders: [{ sender_id: 1, state: 'connected', ready: true }],
        receipts: [{ uid: 'out-del-leased-1', branch: 'pulikkal', at: '2026-12-20T04:30:00Z' }],
      }),
    });
    expect(pullRes.status).toBe(200);

    const senderAfter = await env.DB_CENTRAL.prepare(
      `SELECT consecutive_failures FROM wa_senders WHERE id = 1`,
    ).first<{ consecutive_failures: number }>();
    expect(senderAfter?.consecutive_failures).toBe(senderBefore?.consecutive_failures);

    const lingeringDeleting = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM students WHERE deleting <> 0`,
    ).first<{ c: number }>();
    expect(lingeringDeleting?.c).toBe(0);

    const rec = await runDailyReconcileAndCleanup(env, new Date('2026-12-20T04:30:00Z'));
    for (const b of rec.branches) {
      expect(b.paid_mismatches).toBe(0);
      expect(b.class_mismatches).toBe(0);
    }
  });

  it('T-STU-45 updates EP-DASH-01 totals, EP-REP-01 income-statement, and EP-ADM-07 combined overview after deleting students with payments, refunds, and classes with zero reconcile mismatches', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');
    const instA = await signInAs('instructor.a@test', 'web');

    // Student 1: payment 200000 + refund 50000 => net fee income 150000 paise.
    const feeStu = await createStudentForTest(staffA, {
      name: 'B15 Report Delta Fee Student',
      whatsapp: '9847815031',
      category: 'learning_licence',
      initial_payment: { amount_paise: 200000, method: 'upi' },
      idemKey: 'del-t45-rep-fee',
    });
    const feeRefundRes = await SELF.fetch(`http://example.com/api/students/${feeStu.id}/refunds`, {
      method: 'POST',
      headers: authHeaders(staffA, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'del-t45-rep-ref',
      }),
      body: JSON.stringify({
        amount_paise: 50000,
        method: 'cash',
        paid_on: '2026-12-20',
        reason: 'Partial refund before delete',
      }),
    });
    expect(feeRefundRes.status).toBe(200);

    // Student 2: payment 100000 + 2 class entries (total net fee income drop = 250000, class drop = 2).
    const clsStu = await createStudentForTest(staffA, {
      name: 'B15 Report Delta Class Student',
      whatsapp: '9847815032',
      category: 'learning',
      instructor_staff_id: 1,
      enrol_date: '2026-12-19',
      initial_payment: { amount_paise: 100000, method: 'cash' },
      idemKey: 'del-t45-rep-cls',
    });
    for (let i = 1; i <= 2; i += 1) {
      const cRes = await SELF.fetch(`http://example.com/api/students/${clsStu.id}/classes`, {
        method: 'POST',
        headers: authHeaders(instA, {
          'Content-Type': 'application/json',
          'Idempotency-Key': `del-t45-rep-c${i}`,
        }),
        body: JSON.stringify({
          action: 'complete',
          class_date: i === 1 ? '2026-12-19' : '2026-12-20',
        }),
      });
      expect(cRes.status, await cRes.clone().text()).toBe(200);
      await cRes.arrayBuffer();
    }

    const [feeDetailRes, clsDetailRes] = await Promise.all([
      SELF.fetch(`http://example.com/api/students/${feeStu.id}`, { headers: authHeaders(staffA) }),
      SELF.fetch(`http://example.com/api/students/${clsStu.id}`, { headers: authHeaders(staffA) }),
    ]);
    expect(feeDetailRes.status).toBe(200);
    expect(clsDetailRes.status).toBe(200);
    const feeDetail = (await feeDetailRes.json()) as { student: { money: { balance_paise: number } } };
    const clsDetail = (await clsDetailRes.json()) as { student: { money: { balance_paise: number } } };
    const expectedOutstandingDrop =
      feeDetail.student.money.balance_paise + clsDetail.student.money.balance_paise;

    type DashShape = {
      month: { fee_income_paise: number };
      now: { students_active: number; outstanding_paise: number; classes_this_month: number };
    };
    type RepShape = {
      rows: Array<{ month: string; fee_income_paise: number; net_paise: number }>;
      totals: { fee_income_paise: number; net_paise: number } | null;
    };
    type OverviewShape = {
      branches: Array<{
        branch: { slug: string };
        month: { fee_income_paise: number; other_income_paise: number; expenses_paise: number; net_paise: number };
        now: { students_active: number; outstanding_paise: number; classes_this_month: number };
      }>;
      combined: {
        month: { fee_income_paise: number; other_income_paise: number; expenses_paise: number; net_paise: number };
        now: { students_active: number; outstanding_paise: number; classes_this_month: number };
      };
    };

    const [dashBeforeRes, repBeforeRes, overBeforeRes] = await Promise.all([
      SELF.fetch('http://example.com/api/dashboard?month=2026-12', { headers: authHeaders(staffA) }),
      SELF.fetch('http://example.com/api/reports/income-statement?from=2026-12-01&to=2026-12-31', {
        headers: authHeaders(staffA),
      }),
      SELF.fetch('http://example.com/api/admin/overview?month=2026-12', { headers: authHeaders(owner) }),
    ]);
    expect(dashBeforeRes.status).toBe(200);
    expect(repBeforeRes.status).toBe(200);
    expect(overBeforeRes.status).toBe(200);
    const dashBefore = (await dashBeforeRes.json()) as DashShape;
    const repBefore = (await repBeforeRes.json()) as RepShape;
    const overBefore = (await overBeforeRes.json()) as OverviewShape;
    const branch2Before = overBefore.branches.find((b) => b.branch.slug === 'branch2')!;
    const pulikkalBefore = overBefore.branches.find((b) => b.branch.slug === 'pulikkal')!;

    for (const target of [feeStu, clsStu]) {
      const delRes = await SELF.fetch(`http://example.com/api/students/${target.id}`, {
        method: 'DELETE',
        headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ code: target.code, reason: 'Report & overview verification delete' }),
      });
      expect(delRes.status).toBe(204);
    }

    const [dashAfterRes, repAfterRes, overAfterRes] = await Promise.all([
      SELF.fetch('http://example.com/api/dashboard?month=2026-12', { headers: authHeaders(staffA) }),
      SELF.fetch('http://example.com/api/reports/income-statement?from=2026-12-01&to=2026-12-31', {
        headers: authHeaders(staffA),
      }),
      SELF.fetch('http://example.com/api/admin/overview?month=2026-12', { headers: authHeaders(owner) }),
    ]);
    expect(dashAfterRes.status).toBe(200);
    expect(repAfterRes.status).toBe(200);
    expect(overAfterRes.status).toBe(200);
    const dashAfter = (await dashAfterRes.json()) as DashShape;
    const repAfter = (await repAfterRes.json()) as RepShape;
    const overAfter = (await overAfterRes.json()) as OverviewShape;
    const branch2After = overAfter.branches.find((b) => b.branch.slug === 'branch2')!;
    const pulikkalAfter = overAfter.branches.find((b) => b.branch.slug === 'pulikkal')!;

    expect(dashBefore.month.fee_income_paise - dashAfter.month.fee_income_paise).toBe(250000);
    expect(dashBefore.now.students_active - dashAfter.now.students_active).toBe(2);
    expect(dashBefore.now.outstanding_paise - dashAfter.now.outstanding_paise).toBe(
      expectedOutstandingDrop,
    );
    expect(dashBefore.now.classes_this_month - dashAfter.now.classes_this_month).toBe(2);

    expect(repBefore.rows[0]!.fee_income_paise - repAfter.rows[0]!.fee_income_paise).toBe(250000);
    expect(repBefore.totals!.fee_income_paise - repAfter.totals!.fee_income_paise).toBe(250000);

    expect(pulikkalBefore.month.fee_income_paise - pulikkalAfter.month.fee_income_paise).toBe(250000);
    expect(pulikkalBefore.now.students_active - pulikkalAfter.now.students_active).toBe(2);
    expect(pulikkalBefore.now.outstanding_paise - pulikkalAfter.now.outstanding_paise).toBe(
      expectedOutstandingDrop,
    );
    expect(pulikkalBefore.now.classes_this_month - pulikkalAfter.now.classes_this_month).toBe(2);
    expect(branch2After).toEqual(branch2Before);
    expect(overAfter.combined.month.fee_income_paise).toBe(
      pulikkalAfter.month.fee_income_paise + branch2After.month.fee_income_paise,
    );
    expect(overAfter.combined.now.students_active).toBe(
      pulikkalAfter.now.students_active + branch2After.now.students_active,
    );
    expect(overAfter.combined.now.outstanding_paise).toBe(
      pulikkalAfter.now.outstanding_paise + branch2After.now.outstanding_paise,
    );
    expect(overAfter.combined.now.classes_this_month).toBe(
      pulikkalAfter.now.classes_this_month + branch2After.now.classes_this_month,
    );

    const rec = await runDailyReconcileAndCleanup(env, new Date('2026-12-20T04:30:00Z'));
    for (const b of rec.branches) {
      expect(b.paid_mismatches).toBe(0);
      expect(b.class_mismatches).toBe(0);
    }
    const mismatchRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM audit_log WHERE action = 'reconcile.mismatch'`,
    ).first<{ c: number }>();
    expect(mismatchRow?.c).toBe(0);

    const alertsRes = await SELF.fetch('http://example.com/api/alerts', {
      headers: authHeaders(staffA),
    });
    expect(alertsRes.status).toBe(200);
    const alertsBody = (await alertsRes.json()) as { items: Array<{ code: string }> };
    expect(alertsBody.items.some((a) => a.code === 'RECONCILE_MISMATCH')).toBe(false);
  });

  it('T-PSH-15 delivers Student deleted push only to non-actor Super Admins (singular, plural, and quiet-hours summary)', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');

    const createSaRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'owner2.b15@test',
        name: 'Second Owner',
        role: 'super_admin',
      }),
    });
    expect(createSaRes.status).toBe(200);
    const owner2 = await signInAs('owner2.b15@test', 'android');

    await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'PUT',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token: 'ExponentPushToken[b15-owner1]', device_label: 'Owner1 Phone' }),
    });
    await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'PUT',
      headers: authHeaders(owner2, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token: 'ExponentPushToken[b15-owner2]', device_label: 'Owner2 Phone' }),
    });
    await SELF.fetch('http://example.com/api/me/push-token', {
      method: 'PUT',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token: 'ExponentPushToken[b15-staffA]', device_label: 'StaffA Phone' }),
    });

    const s1 = await createStudentForTest(staffA, {
      name: 'Push Del 1',
      whatsapp: '9847815031',
      idemKey: 'del-psh-1',
    });
    const s2 = await createStudentForTest(staffA, {
      name: 'Push Del 2',
      whatsapp: '9847815032',
      idemKey: 'del-psh-2',
    });
    const s3 = await createStudentForTest(staffA, {
      name: 'Push Del 3',
      whatsapp: '9847815033',
      idemKey: 'del-psh-3',
    });
    const s4 = await createStudentForTest(staffA, {
      name: 'Push Del 4',
      whatsapp: '9847815034',
      idemKey: 'del-psh-4',
    });

    // D-129: a member who has not joined their group raises the daily push "WhatsApp group" from 10:00
    // (T-PSH-16 tests it). This test wants the "Student deleted" push alone, so every member is marked added.
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE group_members SET wa_added_at = '2026-12-20T04:30:00Z' WHERE wa_added_at IS NULL",
    ).run();

    // Align cursor past all creations so scan evaluates only deletes.
    const afterCreateMax = await env.DB_BRANCH_PULIKKAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM audit_log').first<{
      m: number;
    }>();
    await env.DB_CENTRAL.prepare(
      `INSERT INTO system_kv (key, value, updated_at) VALUES ('push.cursor.pulikkal', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
      .bind(String(afterCreateMax!.m), '2026-12-20T04:30:00Z')
      .run();

    // 1. Delete s1 as owner@test -> only owner2 gets "1 student. Open the app."
    await SELF.fetch(`http://example.com/api/students/${s1.id}`, {
      method: 'DELETE',
      headers: authHeaders(owner, {
        'Content-Type': 'application/json',
        'X-Branch': 'pulikkal',
      }),
      body: JSON.stringify({ code: s1.code, reason: 'Owner deleted student one' }),
    });

    const sent1: Array<{ to: string; title: string; body: string; data: Record<string, string> }> = [];
    const captureFetch = (out: typeof sent1): typeof fetch => async (_u, init) => {
      const msgs = JSON.parse(String(init?.body ?? '[]')) as typeof sent1;
      out.push(...msgs);
      return Response.json({ data: msgs.map(() => ({ status: 'ok' })) });
    };

    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-20T04:35:00Z'), // 10:05 IST
      { pushFetch: captureFetch(sent1) },
    );
    expect(sent1).toEqual([
      {
        to: 'ExponentPushToken[b15-owner2]',
        title: 'Student deleted',
        body: '1 student. Open the app.',
        data: { path: '/(staff)/(tabs)/students', channel: 'system', branch: 'pulikkal' },
        channelId: 'system',
        sound: 'default',
      },
    ]);

    // 2. Delete s2 and s3 as staffA -> both owners get "2 students. Open the app.", staff gets nothing.
    await SELF.fetch(`http://example.com/api/students/${s2.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: s2.code, reason: 'Staff deleted student two' }),
    });
    await SELF.fetch(`http://example.com/api/students/${s3.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: s3.code, reason: 'Staff deleted student three' }),
    });

    const sent2: typeof sent1 = [];
    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-20T04:40:00Z'), // 10:10 IST
      { pushFetch: captureFetch(sent2) },
    );
    expect(sent2.map((m) => m.to).sort()).toEqual([
      'ExponentPushToken[b15-owner1]',
      'ExponentPushToken[b15-owner2]',
    ]);
    for (const msg of sent2) {
      expect(msg.title).toBe('Student deleted');
      expect(msg.body).toBe('2 students. Open the app.');
      expect(msg.data).toEqual({ path: '/(staff)/(tabs)/students', channel: 'system', branch: 'pulikkal' });
    }

    // 3. Quiet hours (22:00 IST): delete s4 as staffA -> scan sends nothing; at 07:05 IST summary holds "While you were away".
    setTestClock('2026-12-20T16:30:00Z'); // 22:00 IST
    await SELF.fetch(`http://example.com/api/students/${s4.id}`, {
      method: 'DELETE',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: s4.code, reason: 'Deleted during quiet hours' }),
    });
    const sentQuiet: typeof sent1 = [];
    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-20T16:30:00Z'),
      { pushFetch: captureFetch(sentQuiet) },
    );
    expect(sentQuiet).toEqual([]);

    const sentMorning: typeof sent1 = [];
    await runBranchPushScan(
      env.DB_CENTRAL,
      env.DB_BRANCH_PULIKKAL,
      { id: 1, slug: 'pulikkal', wa_sender_id: 1 },
      new Date('2026-12-21T01:35:00Z'), // 07:05 IST next day
      { pushFetch: captureFetch(sentMorning) },
    );
    const quietSummaries = sentMorning.filter((m) => m.title === 'While you were away');
    expect(quietSummaries.map((m) => m.to).sort()).toEqual([
      'ExponentPushToken[b15-owner1]',
      'ExponentPushToken[b15-owner2]',
    ]);
    for (const msg of quietSummaries) {
      expect(msg.body).toBe('1 update. Open the app.');
    }
  });

  it('matches T-MOCK-07 shared/error/permission contracts (140 endpoints, 61 errors)', () => {
    expect(Object.keys(PERMISSIONS)).toHaveLength(140);
    expect(Object.keys(ERRORS)).toHaveLength(61);
    expect(PERMISSIONS['EP-STU-22']).toEqual(['super_admin', 'staff']);
    expect(ERRORS.CASH_NOT_HANDED_OVER.status).toBe(409);
  });
});
