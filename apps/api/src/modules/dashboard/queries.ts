import type { AuditEntry, ClientKind, StudentRow } from '@pulikkal/shared/types';
import { addDays } from '@pulikkal/shared/dates';
import { desc, eq, inArray } from 'drizzle-orm';
import { auditLog, students } from '../../db/branch.schema';
import type { BranchDb } from '../../db/client';
import { toStudentRow, type StudentJoinedRow } from '../students/mappers';
import { listCurrentStudents } from '../students/queries';

export const VISIBLE_ACTIVITY_ACTIONS: readonly string[] = [
  'student.create',
  'student.request',
  'student.reject',
  'student.archive',
  'student.delete',
  'student.learners_passed',
  'student.stage',
  'student.discount',
  'student.extra_classes',
  'class.complete',
  'class.course_completed',
  'payment.create',
  'payment.collect_request',
  'payment.collect',
  'payment.collect_reject',
  'payment.void',
  'refund.create',
  'cash.handover',
  'transaction.create',
  'salary.payment',
  'group.batch_create',
  'safety.create',
  'import.commit',
];

export async function listFeeIncomeByMonth(
  d1: D1Database,
  months: readonly string[],
): Promise<Map<string, number>> {
  if (months.length === 0) return new Map();
  const minMonth = months.reduce((a, b) => (a < b ? a : b));
  const maxMonth = months.reduce((a, b) => (a > b ? a : b));
  const wanted = new Set(months);

  const res = await d1
    .prepare(
      `SELECT substr(paid_on, 1, 7) AS m,
              COALESCE(SUM(CASE kind WHEN 'payment' THEN amount_paise ELSE -amount_paise END), 0) AS total
         FROM payments
        WHERE voided_at IS NULL
          AND opening = 0
          AND substr(paid_on, 1, 7) >= ?1
          AND substr(paid_on, 1, 7) <= ?2
        GROUP BY m`,
    )
    .bind(minMonth, maxMonth)
    .all<{ m: string; total: number }>();

  const map = new Map<string, number>();
  for (const row of res.results ?? []) {
    if (wanted.has(row.m)) {
      map.set(row.m, Number(row.total));
    }
  }
  return map;
}

export async function listTransactionsByMonth(
  d1: D1Database,
  months: readonly string[],
): Promise<Map<string, { income: number; expense: number }>> {
  if (months.length === 0) return new Map();
  const minMonth = months.reduce((a, b) => (a < b ? a : b));
  const maxMonth = months.reduce((a, b) => (a > b ? a : b));
  const wanted = new Set(months);

  const res = await d1
    .prepare(
      `SELECT substr(txn_date, 1, 7) AS m,
              type,
              COALESCE(SUM(amount_paise), 0) AS total
         FROM transactions
        WHERE voided_at IS NULL
          AND substr(txn_date, 1, 7) >= ?1
          AND substr(txn_date, 1, 7) <= ?2
        GROUP BY m, type`,
    )
    .bind(minMonth, maxMonth)
    .all<{ m: string; type: string; total: number }>();

  const map = new Map<string, { income: number; expense: number }>();
  for (const row of res.results ?? []) {
    if (!wanted.has(row.m)) continue;
    const entry = map.get(row.m) ?? { income: 0, expense: 0 };
    if (row.type === 'income') entry.income = Number(row.total);
    else if (row.type === 'expense') entry.expense = Number(row.total);
    map.set(row.m, entry);
  }
  return map;
}

export async function getExpenseBreakdownForMonth(
  d1: D1Database,
  month: string,
): Promise<{ category: string; amount_paise: number }[]> {
  const res = await d1
    .prepare(
      `SELECT ec.name AS category,
              COALESCE(SUM(t.amount_paise), 0) AS amount_paise
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
        WHERE t.voided_at IS NULL
          AND t.type = 'expense'
          AND substr(t.txn_date, 1, 7) = ?1
        GROUP BY ec.id, ec.name
        ORDER BY amount_paise DESC, ec.name ASC`,
    )
    .bind(month)
    .all<{ category: string; amount_paise: number }>();

  const rows = (res.results ?? []).map((r) => ({
    category: r.category,
    amount_paise: Number(r.amount_paise),
  }));
  if (rows.length <= 5) return rows;
  const top5 = rows.slice(0, 5);
  const other = rows.slice(5).reduce((sum, item) => sum + item.amount_paise, 0);
  return other > 0 ? [...top5, { category: 'Other', amount_paise: other }] : top5;
}

export async function getBranchNowStats(d1: D1Database, month: string) {
  // D-130: the three queries go out together; one after the other tripled the wait for the database.
  const [row, classesRow, salaryRow] = await Promise.all([
    d1
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN NOT ((category IN ('learning_licence','licence_only') AND stage = 'licence_issued')
                                        OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes))
                             THEN 1 ELSE 0 END), 0) AS students_active,
           COALESCE(SUM(CASE WHEN category = 'learning_licence' AND stage <> 'licence_issued' THEN 1 ELSE 0 END), 0) AS students_learning_licence,
           COALESCE(SUM(CASE WHEN category = 'learning' AND NOT (total_classes > 0 AND completed_classes >= total_classes) THEN 1 ELSE 0 END), 0) AS students_learning,
           COALESCE(SUM(CASE WHEN category = 'licence_only' AND stage <> 'licence_issued' THEN 1 ELSE 0 END), 0) AS students_licence_only,
           COALESCE(SUM(MAX(0, total_fee_paise - paid_paise)), 0) AS outstanding_paise,
           COALESCE(SUM(total_fee_paise), 0) AS total_fees_paise,
           COALESCE(SUM(paid_paise), 0) AS total_paid_paise
         FROM students
         WHERE status = 'active'`,
      )
      .first<{
        students_active: number;
        students_learning_licence: number;
        students_learning: number;
        students_licence_only: number;
        outstanding_paise: number;
        total_fees_paise: number;
        total_paid_paise: number;
      }>(),
    d1
      .prepare(
        `SELECT COALESCE(SUM(delta), 0) AS total
           FROM class_log
          WHERE substr(class_date, 1, 7) = ?1`,
      )
      .bind(month)
      .first<{ total: number }>(),
    d1
      .prepare(
        `SELECT COALESCE(SUM(MAX(0, COALESCE(sm.payable_paise, s.monthly_salary_paise) - COALESCE(p.paid, 0))), 0) AS pending
           FROM staff s
           LEFT JOIN salary_months sm ON sm.staff_id = s.id AND sm.month = ?1
           LEFT JOIN (
             SELECT staff_id, SUM(amount_paise) AS paid
               FROM transactions
              WHERE voided_at IS NULL
                AND salary_month = ?1
                AND salary_kind IN ('salary', 'advance')
              GROUP BY staff_id
           ) p ON p.staff_id = s.id
          WHERE s.active = 1
            AND (s.join_date IS NULL OR substr(s.join_date, 1, 7) <= ?1)`,
      )
      .bind(month)
      .first<{ pending: number }>(),
  ]);

  const totalFees = Number(row?.total_fees_paise ?? 0);
  const totalPaid = Number(row?.total_paid_paise ?? 0);
  const collection_ratio =
    totalFees > 0 ? Math.min(1, Math.max(0, totalPaid / totalFees)) : 0;

  return {
    students_active: Number(row?.students_active ?? 0),
    students_learning_licence: Number(row?.students_learning_licence ?? 0),
    students_learning: Number(row?.students_learning ?? 0),
    students_licence_only: Number(row?.students_licence_only ?? 0),
    outstanding_paise: Number(row?.outstanding_paise ?? 0),
    collection_ratio,
    classes_this_month: Math.max(0, Number(classesRow?.total ?? 0)),
    salary_pending_paise: Number(salaryRow?.pending ?? 0),
  };
}

interface DashboardStudentRowRaw {
  id: number;
  uid: string;
  code: string;
  category: string;
  name: string;
  whatsapp: string;
  alt_phone: string | null;
  gender: string | null;
  dob: string | null;
  address: string | null;
  licence_class: string;
  licence_app_no: string | null;
  stage: string;
  enrol_date: string;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  licence_no: string | null;
  licence_issued_on: string | null;
  instructor_staff_id: number | null;
  total_fee_paise: number;
  discount_paise: number;
  discount_reason: string | null;
  paid_paise: number;
  total_classes: number;
  hours_per_class: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
  wa_blocked: number;
  wa_invalid: number;
  notes: string | null;
  status: string;
  archived_at: string | null;
  archived_reason: string | null;
  created_at: string;
  created_by_name: string;
  instructor_name: string | null;
}

function mapRawToStudentRow(r: DashboardStudentRowRaw): StudentRow {
  const joined: StudentJoinedRow = {
    ...r,
    group_id: null,
    group_name: null,
    group_gender: null,
    gm_wa_added_at: null,
    gm_add_queued_at: null,
    gm_invite_sent_at: null,
    safety_state: 'none',
    safety_date: null,
  };
  return toStudentRow(joined);
}

export async function listUpcomingTestsForDashboard(
  d1: D1Database,
  today: string,
): Promise<{ learners: StudentRow[]; driving: StudentRow[] }> {
  const weekEnd = addDays(today, 7);

  const [learnersRes, drivingRes] = await Promise.all([
    d1
      .prepare(
        `SELECT s.id, s.uid, s.code, s.category, s.name, s.whatsapp, s.alt_phone, s.gender, s.dob, s.address,
                s.licence_class, s.licence_app_no, s.stage, s.enrol_date,
                s.learners_test_date, s.learners_passed_on, s.test_date,
                s.licence_no, s.licence_issued_on, s.instructor_staff_id,
                s.total_fee_paise, s.discount_paise, s.discount_reason, s.paid_paise,
                s.total_classes, s.hours_per_class, s.completed_classes, s.ground_total, s.ground_completed,
                s.wa_blocked, s.wa_invalid, s.notes, s.status,
                s.archived_at, s.archived_reason, s.created_at, s.created_by_name,
                st.name AS instructor_name
           FROM students s
           LEFT JOIN staff st ON st.id = s.instructor_staff_id
          WHERE s.status = 'active'
            AND s.learners_passed_on IS NULL
            AND s.learners_test_date IS NOT NULL
            AND s.learners_test_date >= ?1
            AND s.learners_test_date <= ?2
          ORDER BY s.learners_test_date ASC, s.name COLLATE NOCASE ASC`,
      )
      .bind(today, weekEnd)
      .all<DashboardStudentRowRaw>(),
    d1
      .prepare(
        `SELECT s.id, s.uid, s.code, s.category, s.name, s.whatsapp, s.alt_phone, s.gender, s.dob, s.address,
                s.licence_class, s.licence_app_no, s.stage, s.enrol_date,
                s.learners_test_date, s.learners_passed_on, s.test_date,
                s.licence_no, s.licence_issued_on, s.instructor_staff_id,
                s.total_fee_paise, s.discount_paise, s.discount_reason, s.paid_paise,
                s.total_classes, s.hours_per_class, s.completed_classes, s.ground_total, s.ground_completed,
                s.wa_blocked, s.wa_invalid, s.notes, s.status,
                s.archived_at, s.archived_reason, s.created_at, s.created_by_name,
                st.name AS instructor_name
           FROM students s
           LEFT JOIN staff st ON st.id = s.instructor_staff_id
          WHERE s.status = 'active'
            AND s.test_date IS NOT NULL
            AND s.test_date >= ?1
            AND s.test_date <= ?2
          ORDER BY s.test_date ASC, s.name COLLATE NOCASE ASC`,
      )
      .bind(today, weekEnd)
      .all<DashboardStudentRowRaw>(),
  ]);

  return {
    learners: (learnersRes.results ?? []).map(mapRawToStudentRow),
    driving: (drivingRes.results ?? []).map(mapRawToStudentRow),
  };
}

export async function listVisibleRecentActivity(db: BranchDb): Promise<AuditEntry[]> {
  const rows = await db
    .select({
      id: auditLog.id,
      at: auditLog.at,
      actor_name: auditLog.actor_name,
      actor_role: auditLog.actor_role,
      action: auditLog.action,
      entity: auditLog.entity,
      entity_id: auditLog.entity_id,
      student_id: auditLog.student_id,
      student_code: students.code,
      student_name: students.name,
      student_whatsapp: students.whatsapp,
      summary: auditLog.summary,
      before_json: auditLog.before_json,
      after_json: auditLog.after_json,
      client: auditLog.client,
    })
    .from(auditLog)
    .leftJoin(students, eq(students.id, auditLog.student_id))
    .where(inArray(auditLog.action, [...VISIBLE_ACTIVITY_ACTIONS]))
    .orderBy(desc(auditLog.id))
    .limit(15);

  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    actor_name: row.actor_name,
    actor_role: row.actor_role as AuditEntry['actor_role'],
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    student:
      row.student_id !== null &&
      row.student_code !== null &&
      row.student_name !== null &&
      row.student_whatsapp !== null
        ? {
            id: row.student_id,
            code: row.student_code,
            name: row.student_name,
            whatsapp: row.student_whatsapp,
          }
        : null,
    summary: row.summary,
    before: row.before_json ? (JSON.parse(row.before_json) as Record<string, unknown>) : null,
    after: row.after_json ? (JSON.parse(row.after_json) as Record<string, unknown>) : null,
    client: (row.client as ClientKind | null) ?? null,
  }));
}

export async function getInstructorClassCounts(
  d1: D1Database,
  instructorStaffId: number,
  today: string,
  month: string,
): Promise<{ marked_today: number; marked_this_month: number }> {
  const row = await d1
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN class_date = ?2 THEN delta ELSE 0 END), 0) AS marked_today,
         COALESCE(SUM(CASE WHEN substr(class_date, 1, 7) = ?3 THEN delta ELSE 0 END), 0) AS marked_this_month
       FROM class_log
       WHERE instructor_staff_id = ?1`,
    )
    .bind(instructorStaffId, today, month)
    .first<{ marked_today: number; marked_this_month: number }>();

  return {
    marked_today: Math.max(0, Number(row?.marked_today ?? 0)),
    marked_this_month: Math.max(0, Number(row?.marked_this_month ?? 0)),
  };
}

/** BR-DSH-04 (D-136): every current student of the branch, page by page, with no silent cap (D-139). */
export async function listInstructorDashboardStudents(db: BranchDb): Promise<StudentJoinedRow[]> {
  const rows: StudentJoinedRow[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await listCurrentStudents(db, '', 500, offset);
    rows.push(...page.rows);
    if (!page.hasMore) return rows;
  }
}
