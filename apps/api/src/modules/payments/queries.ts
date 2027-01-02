import { addDays } from '@pulikkal/shared/dates';
import type { CashHandover, Payment, PaymentStatus, StudentCategory, StudentGender, StudentRow, StudentStage, StudentStatus } from '@pulikkal/shared/types';
import { eq, inArray } from 'drizzle-orm';
import { cashHandoverItems, cashHandovers, payments } from '../../db/branch.schema';
import type { BranchDb } from '../../db/client';
import { escapeLike } from '../../lib/http';
import { computeClassProgress, computePastFlag, computeStudentMoney } from '../students/mappers';

export interface JoinedPaymentRow {
  id: number;
  uid: string;
  student_id: number;
  student_code: string;
  student_name: string;
  student_whatsapp: string;
  kind: string;
  receipt_no: string;
  amount_paise: number;
  method: string;
  reference: string | null;
  note: string | null;
  paid_on: string;
  opening: number;
  created_at: string;
  created_by_name: string;
  collected_by_staff_id: number | null;
  collected_by_name: string | null;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
  handed_over_on: string | null;
}

export function mapJoinedPayment(row: JoinedPaymentRow): Payment {
  return {
    id: row.id,
    kind: row.kind as 'payment' | 'refund',
    receipt_no: row.receipt_no,
    student: {
      id: row.student_id,
      code: row.student_code,
      name: row.student_name,
      whatsapp: row.student_whatsapp,
    },
    amount_paise: row.amount_paise,
    method: row.method as Payment['method'],
    reference: row.reference,
    note: row.note,
    paid_on: row.paid_on,
    opening: row.opening === 1,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    voided_at: row.voided_at,
    voided_by_name: row.voided_by_name,
    void_reason: row.void_reason,
    collected_by:
      row.collected_by_staff_id !== null && row.collected_by_name !== null
        ? { id: row.collected_by_staff_id, name: row.collected_by_name }
        : null,
    handed_over_on: row.handed_over_on,
  };
}

export interface PaymentListFilters {
  from?: string;
  to?: string;
  method?: string;
  kind?: string;
  voided?: 'yes' | 'no' | 'all';
  opening?: 'yes' | 'no';
  q?: string;
  studentId?: number;
  collectedByStaffId?: number;
}

export async function listPaymentsWithTotals(
  d1: D1Database,
  filters: PaymentListFilters,
  limit: number,
  cursorId: number | null,
) {
  const fromDate = filters.from ?? null;
  const toDate = filters.to ?? null;
  const method = filters.method ?? null;
  const kind = filters.kind ?? null;
  const voided = filters.voided ?? 'all';
  const opening = filters.opening ?? 'no';
  const studentId = filters.studentId ?? null;
  const collectedByStaffId = filters.collectedByStaffId ?? null;
  const qPattern =
    filters.q && filters.q.trim().length > 0
      ? `%${escapeLike(filters.q.trim().toLowerCase())}%`
      : null;

  const totalsRow = await d1
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN p.voided_at IS NULL AND p.kind = 'payment' THEN p.amount_paise ELSE 0 END), 0) AS received_paise,
         COALESCE(SUM(CASE WHEN p.voided_at IS NULL AND p.kind = 'refund' THEN p.amount_paise ELSE 0 END), 0) AS refunded_paise,
         COALESCE(SUM(CASE WHEN p.voided_at IS NOT NULL THEN p.amount_paise ELSE 0 END), 0) AS voided_paise,
         COUNT(*) AS count
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
         LEFT JOIN staff col ON col.id = p.collected_by_staff_id
         LEFT JOIN cash_handover_items chi ON chi.payment_id = p.id
         LEFT JOIN cash_handovers ch ON ch.id = chi.handover_id
        WHERE (?1 = 'yes' OR p.opening = 0)
          AND (?2 = 'all' OR (?2 = 'yes' AND p.voided_at IS NOT NULL) OR (?2 = 'no' AND p.voided_at IS NULL))
          AND (?3 IS NULL OR p.paid_on >= ?3)
          AND (?4 IS NULL OR p.paid_on <= ?4)
          AND (?5 IS NULL OR p.method = ?5)
          AND (?6 IS NULL OR p.kind = ?6)
          AND (?7 IS NULL OR p.student_id = ?7)
          AND (?8 IS NULL OR p.collected_by_staff_id = ?8)
          AND (?9 IS NULL OR (
            LOWER(p.receipt_no) LIKE ?9 ESCAPE '\\' OR
            LOWER(COALESCE(p.reference, '')) LIKE ?9 ESCAPE '\\' OR
            LOWER(s.name) LIKE ?9 ESCAPE '\\' OR
            LOWER(s.code) LIKE ?9 ESCAPE '\\' OR
            s.whatsapp LIKE ?9 ESCAPE '\\'
          ))`,
    )
    .bind(
      opening,
      voided,
      fromDate,
      toDate,
      method,
      kind,
      studentId,
      collectedByStaffId,
      qPattern,
    )
    .first<{
      received_paise: number;
      refunded_paise: number;
      voided_paise: number;
      count: number;
    }>();

  const rowsRes = await d1
    .prepare(
      `SELECT p.id, p.uid, p.student_id,
              s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              p.kind, p.receipt_no, p.amount_paise, p.method, p.reference, p.note, p.paid_on, p.opening,
              p.created_at, p.created_by_name,
              p.collected_by_staff_id, col.name AS collected_by_name,
              p.voided_at, p.voided_by_name, p.void_reason,
              ch.received_on AS handed_over_on
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
         LEFT JOIN staff col ON col.id = p.collected_by_staff_id
         LEFT JOIN cash_handover_items chi ON chi.payment_id = p.id
         LEFT JOIN cash_handovers ch ON ch.id = chi.handover_id
        WHERE (?1 = 'yes' OR p.opening = 0)
          AND (?2 = 'all' OR (?2 = 'yes' AND p.voided_at IS NOT NULL) OR (?2 = 'no' AND p.voided_at IS NULL))
          AND (?3 IS NULL OR p.paid_on >= ?3)
          AND (?4 IS NULL OR p.paid_on <= ?4)
          AND (?5 IS NULL OR p.method = ?5)
          AND (?6 IS NULL OR p.kind = ?6)
          AND (?7 IS NULL OR p.student_id = ?7)
          AND (?8 IS NULL OR p.collected_by_staff_id = ?8)
          AND (?9 IS NULL OR (
            LOWER(p.receipt_no) LIKE ?9 ESCAPE '\\' OR
            LOWER(COALESCE(p.reference, '')) LIKE ?9 ESCAPE '\\' OR
            LOWER(s.name) LIKE ?9 ESCAPE '\\' OR
            LOWER(s.code) LIKE ?9 ESCAPE '\\' OR
            s.whatsapp LIKE ?9 ESCAPE '\\'
          ))
          AND (?10 IS NULL OR p.id < ?10)
        ORDER BY p.id DESC
        LIMIT ?11`,
    )
    .bind(
      opening,
      voided,
      fromDate,
      toDate,
      method,
      kind,
      studentId,
      collectedByStaffId,
      qPattern,
      cursorId,
      limit + 1,
    )
    .all<JoinedPaymentRow>();

  const rows = rowsRes.results ?? [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const items = pageRows.map(mapJoinedPayment);
  const last = items[items.length - 1];

  return {
    items,
    next_cursor: hasMore && last ? String(last.id) : null,
    totals: {
      received_paise: Number(totalsRow?.received_paise ?? 0),
      refunded_paise: Number(totalsRow?.refunded_paise ?? 0),
      voided_paise: Number(totalsRow?.voided_paise ?? 0),
      count: Number(totalsRow?.count ?? 0),
    },
  };
}

export async function findJoinedPaymentByUid(d1: D1Database, paymentUid: string): Promise<Payment | null> {
  const row = await d1
    .prepare(
      `SELECT p.id, p.uid, p.student_id,
              s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              p.kind, p.receipt_no, p.amount_paise, p.method, p.reference, p.note, p.paid_on, p.opening,
              p.created_at, p.created_by_name,
              p.collected_by_staff_id, col.name AS collected_by_name,
              p.voided_at, p.voided_by_name, p.void_reason,
              ch.received_on AS handed_over_on
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
         LEFT JOIN staff col ON col.id = p.collected_by_staff_id
         LEFT JOIN cash_handover_items chi ON chi.payment_id = p.id
         LEFT JOIN cash_handovers ch ON ch.id = chi.handover_id
        WHERE p.uid = ?1
        LIMIT 1`,
    )
    .bind(paymentUid)
    .first<JoinedPaymentRow>();
  return row ? mapJoinedPayment(row) : null;
}

export async function findJoinedPaymentById(d1: D1Database, paymentId: number): Promise<Payment | null> {
  const row = await d1
    .prepare(
      `SELECT p.id, p.uid, p.student_id,
              s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              p.kind, p.receipt_no, p.amount_paise, p.method, p.reference, p.note, p.paid_on, p.opening,
              p.created_at, p.created_by_name,
              p.collected_by_staff_id, col.name AS collected_by_name,
              p.voided_at, p.voided_by_name, p.void_reason,
              ch.received_on AS handed_over_on
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
         LEFT JOIN staff col ON col.id = p.collected_by_staff_id
         LEFT JOIN cash_handover_items chi ON chi.payment_id = p.id
         LEFT JOIN cash_handovers ch ON ch.id = chi.handover_id
        WHERE p.id = ?1
        LIMIT 1`,
    )
    .bind(paymentId)
    .first<JoinedPaymentRow>();
  return row ? mapJoinedPayment(row) : null;
}

export async function findPendingPaymentOutboxIds(d1: D1Database, paymentId: number): Promise<number[]> {
  const res = await d1
    .prepare(
      `SELECT id FROM wa_outbox WHERE related_type = 'payment' AND related_id = ?1 AND status = 'pending'`,
    )
    .bind(paymentId)
    .all<{ id: number }>();
  return (res.results ?? []).map((r) => r.id);
}

export async function listUnsettledCashPayments(d1: D1Database): Promise<JoinedPaymentRow[]> {
  const res = await d1
    .prepare(
      `SELECT p.id, p.uid, p.student_id,
              s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              p.kind, p.receipt_no, p.amount_paise, p.method, p.reference, p.note, p.paid_on, p.opening,
              p.created_at, p.created_by_name,
              p.collected_by_staff_id, col.name AS collected_by_name,
              p.voided_at, p.voided_by_name, p.void_reason,
              ch.received_on AS handed_over_on
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
         LEFT JOIN staff col ON col.id = p.collected_by_staff_id
         LEFT JOIN cash_handover_items chi ON chi.payment_id = p.id
         LEFT JOIN cash_handovers ch ON ch.id = chi.handover_id
        WHERE p.kind = 'payment'
          AND p.method = 'cash'
          AND p.voided_at IS NULL
          AND p.collected_by_staff_id IS NOT NULL
          AND chi.payment_id IS NULL
        ORDER BY col.name COLLATE NOCASE ASC, p.id DESC`,
    )
    .all<JoinedPaymentRow>();
  return res.results ?? [];
}

interface RawHandoverPaymentCheck {
  id: number;
  kind: string;
  method: string;
  amount_paise: number;
  voided_at: string | null;
  collected_by_staff_id: number | null;
  handed_over_on: string | null;
}

export async function findPaymentsForHandover(
  db: BranchDb,
  paymentIds: readonly number[],
): Promise<RawHandoverPaymentCheck[]> {
  if (paymentIds.length === 0) return [];
  return db
    .select({
      id: payments.id,
      kind: payments.kind,
      method: payments.method,
      amount_paise: payments.amount_paise,
      voided_at: payments.voided_at,
      collected_by_staff_id: payments.collected_by_staff_id,
      handed_over_on: cashHandovers.received_on,
    })
    .from(payments)
    .leftJoin(cashHandoverItems, eq(cashHandoverItems.payment_id, payments.id))
    .leftJoin(cashHandovers, eq(cashHandovers.id, cashHandoverItems.handover_id))
    .where(inArray(payments.id, [...paymentIds]));
}

interface RawCashHandoverJoined {
  id: number;
  instructor_staff_id: number;
  instructor_name: string;
  amount_paise: number;
  item_count: number;
  remaining_paise: number;
  received_on: string;
  note: string | null;
  created_at: string;
  created_by_name: string;
}

function mapCashHandover(row: RawCashHandoverJoined): CashHandover {
  const remainingPaise = Number(row.remaining_paise ?? 0);
  return {
    id: row.id,
    instructor: { id: row.instructor_staff_id, name: row.instructor_name },
    amount_paise: row.amount_paise,
    count: Number(row.item_count),
    deleted_paise: Math.max(0, Number(row.amount_paise) - remainingPaise),
    received_on: row.received_on,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
  };
}

export async function findCashHandoverByUid(
  d1: D1Database,
  handoverUid: string,
): Promise<CashHandover | null> {
  const row = await d1
    .prepare(
      `SELECT ch.id, ch.instructor_staff_id, st.name AS instructor_name,
              ch.amount_paise,
              (SELECT COUNT(*) FROM cash_handover_items chi WHERE chi.handover_id = ch.id) AS item_count,
              (SELECT COALESCE(SUM(p.amount_paise), 0)
                 FROM cash_handover_items chi
                 INNER JOIN payments p ON p.id = chi.payment_id
                WHERE chi.handover_id = ch.id) AS remaining_paise,
              ch.received_on, ch.note, ch.created_at, ch.created_by_name
         FROM cash_handovers ch
         INNER JOIN staff st ON st.id = ch.instructor_staff_id
        WHERE ch.uid = ?1
        LIMIT 1`,
    )
    .bind(handoverUid)
    .first<RawCashHandoverJoined>();
  return row ? mapCashHandover(row) : null;
}

export async function listCashHandovers(
  d1: D1Database,
  filters: { instructorStaffId?: number; from?: string; to?: string },
  limit: number,
  cursorId: number | null,
) {
  const instructorStaffId = filters.instructorStaffId ?? null;
  const fromDate = filters.from ?? null;
  const toDate = filters.to ?? null;

  const res = await d1
    .prepare(
      `SELECT ch.id, ch.instructor_staff_id, st.name AS instructor_name,
              ch.amount_paise,
              (SELECT COUNT(*) FROM cash_handover_items chi WHERE chi.handover_id = ch.id) AS item_count,
              (SELECT COALESCE(SUM(p.amount_paise), 0)
                 FROM cash_handover_items chi
                 INNER JOIN payments p ON p.id = chi.payment_id
                WHERE chi.handover_id = ch.id) AS remaining_paise,
              ch.received_on, ch.note, ch.created_at, ch.created_by_name
         FROM cash_handovers ch
         INNER JOIN staff st ON st.id = ch.instructor_staff_id
        WHERE (?1 IS NULL OR ch.instructor_staff_id = ?1)
          AND (?2 IS NULL OR ch.received_on >= ?2)
          AND (?3 IS NULL OR ch.received_on <= ?3)
          AND (?4 IS NULL OR ch.id < ?4)
        ORDER BY ch.id DESC
        LIMIT ?5`,
    )
    .bind(instructorStaffId, fromDate, toDate, cursorId, limit + 1)
    .all<RawCashHandoverJoined>();

  const rows = res.results ?? [];
  const hasMore = rows.length > limit;
  const items = (hasMore ? rows.slice(0, limit) : rows).map(mapCashHandover);
  const last = items[items.length - 1];
  return {
    items,
    next_cursor: hasMore && last ? String(last.id) : null,
  };
}

interface RawDueJoinedRow {
  id: number;
  code: string;
  category: string;
  name: string;
  whatsapp: string;
  gender: string | null;
  licence_class: string;
  stage: string;
  test_date: string | null;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  instructor_staff_id: number | null;
  instructor_name: string | null;
  licence_no: string | null;
  licence_issued_on: string | null;
  total_fee_paise: number;
  paid_paise: number;
  total_classes: number;
  hours_per_class: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
  wa_invalid: number;
  wa_blocked: number;
  status: string;
  enrol_date: string;
  last_reminded_on: string | null;
}

export interface DuesFilters {
  category?: string;
  groupId?: string;
  testWithinDays?: number;
  q?: string;
}

export async function listDuesWithTotals(
  d1: D1Database,
  today: string,
  filters: DuesFilters,
  limit: number,
  offset: number,
) {
  const category = filters.category ?? null;
  const groupFilterMode = filters.groupId === 'none' ? 'none' : filters.groupId ? 'id' : 'all';
  const groupIdNum = filters.groupId && filters.groupId !== 'none' ? Number(filters.groupId) : null;
  const maxTestDate =
    filters.testWithinDays !== undefined ? addDays(today, filters.testWithinDays) : null;
  const trimmedQ = filters.q?.trim().toLowerCase() ?? '';
  const qPattern = trimmedQ.length > 0 ? `%${escapeLike(trimmedQ)}%` : null;
  const digits = trimmedQ.replace(/\D/g, '');
  const qDigitsPattern = trimmedQ.length > 0 && digits.length >= 2 ? `%${escapeLike(digits)}%` : null;

  const totalsRow = await d1
    .prepare(
      `SELECT COUNT(*) AS students,
              COALESCE(SUM(s.total_fee_paise - s.paid_paise), 0) AS outstanding_paise
         FROM students s
        WHERE s.status = 'active'
          AND (s.total_fee_paise - s.paid_paise) > 0
          AND (?1 IS NULL OR s.category = ?1)
          AND (
            ?2 = 'all'
            OR (?2 = 'none' AND NOT EXISTS (
              SELECT 1 FROM group_members gm INNER JOIN groups g ON g.id = gm.group_id
               WHERE gm.student_id = s.id AND g.archived = 0
            ))
            OR (?2 = 'id' AND EXISTS (
              SELECT 1 FROM group_members gm INNER JOIN groups g ON g.id = gm.group_id
               WHERE gm.student_id = s.id AND g.archived = 0 AND g.id = ?3
            ))
          )
          AND (?4 IS NULL OR (s.test_date IS NOT NULL AND s.test_date <= ?4))
          AND (
            ?5 IS NULL OR (
              LOWER(s.name) LIKE ?5 ESCAPE '\\' OR
              LOWER(s.code) LIKE ?5 ESCAPE '\\' OR
              (?6 IS NOT NULL AND s.whatsapp LIKE ?6 ESCAPE '\\')
            )
          )`,
    )
    .bind(category, groupFilterMode, groupIdNum, maxTestDate, qPattern, qDigitsPattern)
    .first<{ students: number; outstanding_paise: number }>();

  const res = await d1
    .prepare(
      `SELECT s.id, s.code, s.category, s.name, s.whatsapp, s.gender, s.licence_class, s.stage,
              s.test_date, s.learners_test_date, s.learners_passed_on,
              s.instructor_staff_id, st.name AS instructor_name,
              s.licence_no, s.licence_issued_on,
              s.total_fee_paise, s.paid_paise,
              s.total_classes, s.hours_per_class, s.completed_classes, s.ground_total, s.ground_completed,
              s.wa_invalid, s.wa_blocked, s.status, s.enrol_date,
              (SELECT MAX(date(o.created_at, '+330 minutes'))
                 FROM wa_outbox o
                WHERE o.student_id = s.id
                  AND o.template_kind = 'fee_reminder'
                  AND o.status NOT IN ('cancelled', 'expired')) AS last_reminded_on
         FROM students s
         LEFT JOIN staff st ON st.id = s.instructor_staff_id
        WHERE s.status = 'active'
          AND (s.total_fee_paise - s.paid_paise) > 0
          AND (?1 IS NULL OR s.category = ?1)
          AND (
            ?2 = 'all'
            OR (?2 = 'none' AND NOT EXISTS (
              SELECT 1 FROM group_members gm INNER JOIN groups g ON g.id = gm.group_id
               WHERE gm.student_id = s.id AND g.archived = 0
            ))
            OR (?2 = 'id' AND EXISTS (
              SELECT 1 FROM group_members gm INNER JOIN groups g ON g.id = gm.group_id
               WHERE gm.student_id = s.id AND g.archived = 0 AND g.id = ?3
            ))
          )
          AND (?4 IS NULL OR (s.test_date IS NOT NULL AND s.test_date <= ?4))
          AND (
            ?5 IS NULL OR (
              LOWER(s.name) LIKE ?5 ESCAPE '\\' OR
              LOWER(s.code) LIKE ?5 ESCAPE '\\' OR
              (?6 IS NOT NULL AND s.whatsapp LIKE ?6 ESCAPE '\\')
            )
          )
        ORDER BY CASE WHEN s.test_date IS NULL THEN 1 ELSE 0 END ASC,
                 s.test_date ASC,
                 (s.total_fee_paise - s.paid_paise) DESC,
                 s.id ASC
        LIMIT ?7 OFFSET ?8`,
    )
    .bind(
      category,
      groupFilterMode,
      groupIdNum,
      maxTestDate,
      qPattern,
      qDigitsPattern,
      limit + 1,
      offset,
    )
    .all<RawDueJoinedRow>();

  const rows = res.results ?? [];
  const hasMore = rows.length > limit;
  const weekEnd = addDays(today, 7);

  const items = (hasMore ? rows.slice(0, limit) : rows).map((r) => {
    const category = r.category as StudentCategory;
    const stage = r.stage as StudentStage;
    const classes = computeClassProgress(r);
    const past = computePastFlag({
      category,
      stage,
      total_classes: r.total_classes,
      completed_classes: r.completed_classes,
    });
    const baseRow: StudentRow = {
      id: r.id,
      code: r.code,
      category,
      name: r.name,
      whatsapp: r.whatsapp,
      gender: r.gender as StudentGender | null,
      licence_class: r.licence_class,
      stage,
      test_date: r.test_date,
      learners_test_date: r.learners_test_date,
      learners_passed_on: r.learners_passed_on,
      instructor:
        r.instructor_staff_id !== null && r.instructor_name !== null
          ? { id: r.instructor_staff_id, name: r.instructor_name }
          : null,
      licence_no: r.licence_no,
      licence_issued_on: r.licence_issued_on,
      money: computeStudentMoney(r.total_fee_paise, r.paid_paise),
      classes,
      past,
      wa_invalid: r.wa_invalid === 1,
      wa_blocked: r.wa_blocked === 1,
      status: r.status as StudentStatus,
      enrol_date: r.enrol_date,
    };
    const testSoon = r.test_date !== null && r.test_date >= today && r.test_date <= weekEnd;
    const overdue = r.test_date !== null && r.test_date < today;
    return {
      ...baseRow,
      test_soon: testSoon,
      overdue,
      last_reminded_on: r.last_reminded_on,
    };
  });

  return {
    items,
    next_cursor: hasMore ? String(offset + limit) : null,
    totals: {
      students: Number(totalsRow?.students ?? 0),
      outstanding_paise: Number(totalsRow?.outstanding_paise ?? 0),
    },
  };
}

export type PaymentStatusHelper = PaymentStatus;

export async function countOverdueDues(d1: D1Database, today: string): Promise<number> {
  const row = await d1
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM students s
        WHERE s.status = 'active'
          AND (s.total_fee_paise - s.paid_paise) > 0
          AND s.test_date IS NOT NULL
          AND s.test_date < ?1`,
    )
    .bind(today)
    .first<{ cnt: number }>();
  return Number(row?.cnt ?? 0);
}
