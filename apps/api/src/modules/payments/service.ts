import { isValidCalendarDate } from '@pulikkal/shared/dates';
import { exceedsPaise, formatINR } from '@pulikkal/shared/money';
import { categoryHasClasses, isPastStudent } from '@pulikkal/shared/student-rules';
import type {
  ClientKind,
  DuesQuery,
  EpPay09Request,
  EpPay11Request,
  EpPay12Query,
  PaymentsQuery,
  RecordPaymentRequest,
  RecordRefundRequest,
  StudentCategory,
  StudentStage,
  User,
  VoidPaymentRequest,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import {
  buildIdempotencyD1Insert,
  decodeIdCursor,
  parseOffsetCursor,
  storeIdempotencySummary,
} from '../../lib/http';
import { uid } from '../../lib/ids';
import { diffDays, nowISO, todayBusinessDate } from '../../lib/time';
import { RECEIPT_TOKEN, prepareEnqueue } from '../../wa/enqueue';
import { findStaffPermissionRow } from '../classes/queries';
import { getBranchSettings } from '../settings/service';
import { findStaffById } from '../staff/queries';
import { computeStudentMoney } from '../students/mappers';
import { findStudentRawById } from '../students/queries';
import {
  findCashHandoverByUid,
  findJoinedPaymentById,
  findJoinedPaymentByUid,
  findPaymentsForHandover,
  findPendingPaymentOutboxIds,
  listCashHandovers,
  listDuesWithTotals,
  listPaymentsWithTotals,
  listUnsettledCashPayments,
  mapJoinedPayment,
} from './queries';

function validatePaymentDate(
  paidOn: string,
  today: string,
  enrolDate: string,
  field = 'paid_on',
): void {
  if (!isValidCalendarDate(paidOn)) {
    throw new AppError('VALIDATION', { fields: { [field]: 'Enter a valid date.' } });
  }
  if (paidOn > today) {
    throw new AppError('VALIDATION', { fields: { [field]: 'Date cannot be after today.' } });
  }
  if (paidOn < enrolDate) {
    throw new AppError('VALIDATION', {
      fields: { [field]: 'Payment date cannot be before enrolment date.' },
    });
  }
}

export async function listBranchPayments(d1: D1Database, query: PaymentsQuery) {
  const limit = query.limit ? Number(query.limit) : 50;
  const cursorId = decodeIdCursor(query.cursor);
  return listPaymentsWithTotals(
    d1,
    {
      from: query.from,
      to: query.to,
      method: query.method,
      kind: query.kind,
      voided: query.voided,
      opening: query.opening,
      q: query.q,
      studentId: query.student_id ? Number(query.student_id) : undefined,
      collectedByStaffId: query.collected_by_staff_id ? Number(query.collected_by_staff_id) : undefined,
    },
    limit,
    cursorId,
  );
}

export async function recordStudentPayment(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: RecordPaymentRequest,
) {
  if (req.amount_paise < 100) {
    throw new AppError('VALIDATION', {
      fields: { amount_paise: 'Minimum payment is ₹1.' },
    });
  }

  const student = await findStudentRawById(db, studentId);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (student.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const balance = Math.max(0, student.total_fee_paise - student.paid_paise);
  if (exceedsPaise(req.amount_paise, balance)) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const today = todayBusinessDate();
  const paidOn = req.paid_on ?? today;
  validatePaymentDate(paidOn, today, student.enrol_date);

  const note = req.note?.trim() ? req.note.trim() : null;
  if (diffDays(paidOn, today) > 3 && !note) {
    throw new AppError('BACKDATE_NOTE_REQUIRED');
  }
  const reference = req.reference?.trim() ? req.reference.trim() : null;

  const paymentUid = uid();
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'receipt'"),
    d1
      .prepare(
        `INSERT INTO payments (
          uid, student_id, kind, receipt_no, amount_paise, method, reference, note,
          paid_on, opening, created_at, created_by, created_by_name
        )
        SELECT
          ?1, ?2, 'payment',
          printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt')),
          ?4, ?5, ?6, ?7, ?8, 0, ?9, ?10, ?11`,
      )
      .bind(
        paymentUid,
        studentId,
        branch.code_prefix,
        req.amount_paise,
        req.method,
        reference,
        note,
        paidOn,
        at,
        actor.id,
        actor.name,
      ),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'payment.create', 'payments', p.id, ?5,
          printf('Recorded payment %s (%s) for %s', ?6, p.receipt_no, ?7),
          NULL,
          json_object('receipt_no', p.receipt_no, 'amount_paise', p.amount_paise, 'method', p.method, 'paid_on', p.paid_on),
          ?8
        FROM payments p WHERE p.uid = ?9`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        studentId,
        formatINR(req.amount_paise),
        student.name,
        client,
        paymentUid,
      ),
  ];

  const settings = await getBranchSettings(db);
  const nextPaidPaise = student.paid_paise + req.amount_paise;
  const waPrep = await prepareEnqueue({
    d1,
    waSenderId: branch.wa_sender_id,
    kind: 'payment_received',
    student,
    values: {
      student_name: student.name,
      student_code: student.code,
      branch_name: settings.profile.name,
      branch_phone: settings.profile.phone,
      total_fee_paise: student.total_fee_paise,
      total_paid_paise: nextPaidPaise,
      balance_paise: Math.max(0, student.total_fee_paise - nextPaidPaise),
      amount_paise: req.amount_paise,
      receipt_no: RECEIPT_TOKEN,
      paid_on: paidOn,
      method: req.method,
    },
    dedupeKey: `pay:${paymentUid}`,
    actor: { id: actor.id, name: actor.name },
    relatedType: 'payment',
    paymentUid,
    at,
  });
  if (waPrep.statement) {
    statements.push(waPrep.statement);
  }

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, paymentUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPAYMENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('ALREADY_VOIDED');
    }
    rethrowTriggerAppError(err);
  }

  const savedPayment = await findJoinedPaymentByUid(d1, paymentUid);
  const updatedStudent = await findStudentRawById(db, studentId);
  if (!savedPayment || !updatedStudent) {
    throw new AppError('INTERNAL');
  }

  const responseBody = {
    payment: savedPayment,
    money: computeStudentMoney(updatedStudent.total_fee_paise, updatedStudent.paid_paise),
    message: waPrep.result,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function recordStudentRefund(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: RecordRefundRequest,
) {
  if (req.amount_paise < 100) {
    throw new AppError('VALIDATION', {
      fields: { amount_paise: 'Minimum refund is ₹1.' },
    });
  }

  const student = await findStudentRawById(db, studentId);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (exceedsPaise(req.amount_paise, student.paid_paise)) {
    throw new AppError('REFUND_EXCEEDS_PAID');
  }

  const today = todayBusinessDate();
  const paidOn = req.paid_on ?? today;
  validatePaymentDate(paidOn, today, student.enrol_date);

  const reason = req.reason.trim();
  const reference = req.reference?.trim() ? req.reference.trim() : null;
  const paymentUid = uid();
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'receipt'"),
    d1
      .prepare(
        `INSERT INTO payments (
          uid, student_id, kind, receipt_no, amount_paise, method, reference, note,
          paid_on, opening, created_at, created_by, created_by_name
        )
        SELECT
          ?1, ?2, 'refund',
          printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt')),
          ?4, ?5, ?6, ?7, ?8, 0, ?9, ?10, ?11`,
      )
      .bind(
        paymentUid,
        studentId,
        branch.code_prefix,
        req.amount_paise,
        req.method,
        reference,
        reason,
        paidOn,
        at,
        actor.id,
        actor.name,
      ),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'refund.create', 'payments', p.id, ?5,
          printf('Issued refund %s (%s) for %s', ?6, p.receipt_no, ?7),
          NULL,
          json_object('receipt_no', p.receipt_no, 'amount_paise', p.amount_paise, 'method', p.method, 'reason', ?8),
          ?9
        FROM payments p WHERE p.uid = ?10`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        studentId,
        formatINR(req.amount_paise),
        student.name,
        reason,
        client,
        paymentUid,
      ),
  ];

  const settings = await getBranchSettings(db);
  const nextPaidPaise = Math.max(0, student.paid_paise - req.amount_paise);
  const waPrep = await prepareEnqueue({
    d1,
    waSenderId: branch.wa_sender_id,
    kind: 'refund_issued',
    student,
    values: {
      student_name: student.name,
      student_code: student.code,
      branch_name: settings.profile.name,
      branch_phone: settings.profile.phone,
      total_fee_paise: student.total_fee_paise,
      total_paid_paise: nextPaidPaise,
      balance_paise: Math.max(0, student.total_fee_paise - nextPaidPaise),
      amount_paise: req.amount_paise,
      receipt_no: RECEIPT_TOKEN,
      paid_on: paidOn,
      method: req.method,
    },
    dedupeKey: `refund:${paymentUid}`,
    actor: { id: actor.id, name: actor.name },
    relatedType: 'payment',
    paymentUid,
    at,
  });
  if (waPrep.statement) {
    statements.push(waPrep.statement);
  }

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, paymentUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPAYMENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('ALREADY_VOIDED');
    }
    rethrowTriggerAppError(err);
  }

  const savedPayment = await findJoinedPaymentByUid(d1, paymentUid);
  const updatedStudent = await findStudentRawById(db, studentId);
  if (!savedPayment || !updatedStudent) {
    throw new AppError('INTERNAL');
  }

  const responseBody = {
    payment: savedPayment,
    money: computeStudentMoney(updatedStudent.total_fee_paise, updatedStudent.paid_paise),
    message: waPrep.result,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function getPaymentReceipt(db: BranchDb, d1: D1Database, paymentId: number) {
  const payment = await findJoinedPaymentById(d1, paymentId);
  if (!payment) {
    throw new AppError('NOT_FOUND', { entity: 'payment' });
  }
  const student = await findStudentRawById(db, payment.student.id);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  const settings = await getBranchSettings(db);
  return {
    payment,
    money: computeStudentMoney(student.total_fee_paise, student.paid_paise),
    branch: {
      name: settings.profile.name,
      address: settings.profile.address,
      phone: settings.profile.phone,
    },
    student: {
      code: student.code,
      name: student.name,
      category: student.category as StudentCategory,
      licence_class: student.licence_class,
      whatsapp: student.whatsapp,
    },
  };
}

export async function voidBranchPayment(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  paymentId: number,
  req: VoidPaymentRequest,
) {
  const payment = await findJoinedPaymentById(d1, paymentId);
  if (!payment) {
    throw new AppError('NOT_FOUND', { entity: 'payment' });
  }
  if (payment.voided_at !== null) {
    throw new AppError('ALREADY_VOIDED');
  }

  const student = await findStudentRawById(db, payment.student.id);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }

  if (payment.kind === 'payment' && student.paid_paise < payment.amount_paise) {
    throw new AppError('VOID_WOULD_GO_NEGATIVE');
  }
  if (payment.kind === 'refund' && student.paid_paise + payment.amount_paise > student.total_fee_paise) {
    throw new AppError('VOID_WOULD_EXCEED_FEE');
  }

  const pendingOutboxIds = payment.opening ? [] : await findPendingPaymentOutboxIds(d1, paymentId);
  const reason = req.reason.trim();
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `UPDATE payments
            SET voided_at = ?1,
                voided_by = ?2,
                voided_by_name = ?3,
                void_reason = ?4
          WHERE id = ?5`,
      )
      .bind(at, actor.id, actor.name, reason, paymentId),
  ];

  if (pendingOutboxIds.length > 0) {
    statements.push(
      d1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'cancelled'
            WHERE related_type = 'payment' AND related_id = ?1 AND status = 'pending'`,
        )
        .bind(paymentId),
    );
  }

  statements.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'payment.void', 'payments', ?5, ?6, ?7, NULL, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        paymentId,
        student.id,
        `Cancelled ${payment.kind} ${payment.receipt_no} for ${student.name}`,
        JSON.stringify({ receipt_no: payment.receipt_no, void_reason: reason }),
        client,
      ),
  );

  let voidWaResult: 'queued' | 'blocked' | 'invalid_number' | 'off' | 'no_sender' = 'off';
  if (!payment.opening && pendingOutboxIds.length === 0) {
    const paymentUidRow = await d1
      .prepare('SELECT uid FROM payments WHERE id = ?1')
      .bind(paymentId)
      .first<{ uid: string }>();
    const settings = await getBranchSettings(db);
    const nextPaidPaise =
      payment.kind === 'payment'
        ? Math.max(0, student.paid_paise - payment.amount_paise)
        : student.paid_paise + payment.amount_paise;
    const waPrep = await prepareEnqueue({
      d1,
      waSenderId: branch.wa_sender_id,
      kind: 'payment_cancelled',
      student,
      values: {
        student_name: student.name,
        student_code: student.code,
        branch_name: settings.profile.name,
        branch_phone: settings.profile.phone,
        total_fee_paise: student.total_fee_paise,
        total_paid_paise: nextPaidPaise,
        balance_paise: Math.max(0, student.total_fee_paise - nextPaidPaise),
        amount_paise: payment.amount_paise,
        receipt_no: payment.receipt_no,
        paid_on: payment.paid_on,
        method: payment.method,
      },
      dedupeKey: `void:${paymentUidRow?.uid ?? paymentId}`,
      actor: { id: actor.id, name: actor.name },
      relatedType: 'payment',
      relatedId: paymentId,
      at,
    });
    voidWaResult = waPrep.result;
    if (waPrep.statement) {
      statements.push(waPrep.statement);
    }
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPAYMENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('ALREADY_VOIDED');
    }
    rethrowTriggerAppError(err);
  }

  const updatedPayment = await findJoinedPaymentById(d1, paymentId);
  const updatedStudent = await findStudentRawById(db, student.id);
  if (!updatedPayment || !updatedStudent) {
    throw new AppError('INTERNAL');
  }

  const message = payment.opening
    ? ('none' as const)
    : pendingOutboxIds.length > 0
      ? ('original_cancelled' as const)
      : voidWaResult;

  return {
    payment: updatedPayment,
    money: computeStudentMoney(updatedStudent.total_fee_paise, updatedStudent.paid_paise),
    message,
  };
}

export async function listBranchDues(d1: D1Database, query: DuesQuery) {
  const today = todayBusinessDate();
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);
  return listDuesWithTotals(
    d1,
    today,
    {
      category: query.category,
      groupId: query.group_id,
      testWithinDays: query.test_within_days !== undefined ? Number(query.test_within_days) : undefined,
      q: query.q,
    },
    limit,
    offset,
  );
}

export async function collectInstructorFee(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: EpPay09Request,
) {
  if (req.amount_paise < 100) {
    throw new AppError('VALIDATION', {
      fields: { amount_paise: 'Minimum payment is ₹1.' },
    });
  }

  const student = await findStudentRawById(db, studentId);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }

  if (actor.staff_id === null || student.instructor_staff_id !== actor.staff_id) {
    throw new AppError('FORBIDDEN');
  }

  const staffRow = await findStaffPermissionRow(db, actor.staff_id);
  if (!staffRow || staffRow.active !== 1 || staffRow.can_collect_fees !== 1) {
    throw new AppError('FORBIDDEN');
  }

  const category = student.category as StudentCategory;
  if (!categoryHasClasses(category)) {
    throw new AppError('NOT_A_LEARNING_STUDENT');
  }

  if (student.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const isPast = isPastStudent({
    category,
    stage: student.stage as StudentStage,
    classes: { total_classes: student.total_classes, completed_classes: student.completed_classes },
  });
  if (isPast) {
    throw new AppError('FORBIDDEN');
  }

  const balance = Math.max(0, student.total_fee_paise - student.paid_paise);
  if (exceedsPaise(req.amount_paise, balance)) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const today = todayBusinessDate();
  const reference = req.reference?.trim() ? req.reference.trim() : null;
  const paymentUid = uid();
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'receipt'"),
    d1
      .prepare(
        `INSERT INTO payments (
          uid, student_id, kind, receipt_no, amount_paise, method, reference, note,
          paid_on, opening, created_at, created_by, created_by_name, collected_by_staff_id
        )
        SELECT
          ?1, ?2, 'payment',
          printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt')),
          ?4, ?5, ?6, NULL, ?7, 0, ?8, ?9, ?10, ?11`,
      )
      .bind(
        paymentUid,
        studentId,
        branch.code_prefix,
        req.amount_paise,
        req.method,
        reference,
        today,
        at,
        actor.id,
        staffRow.name,
        actor.staff_id,
      ),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'payment.collect', 'payments', p.id, ?5,
          printf('%s collected %s (%s) from %s', ?6, ?7, p.receipt_no, ?8),
          NULL,
          json_object('receipt_no', p.receipt_no, 'amount_paise', p.amount_paise, 'method', p.method, 'collected_by_staff_id', ?9),
          ?10
        FROM payments p WHERE p.uid = ?11`,
      )
      .bind(
        at,
        actor.id,
        staffRow.name,
        actor.role,
        studentId,
        staffRow.name,
        formatINR(req.amount_paise),
        student.name,
        actor.staff_id,
        client,
        paymentUid,
      ),
  ];

  const settings = await getBranchSettings(db);
  const nextPaidPaise = student.paid_paise + req.amount_paise;
  const waPrep = await prepareEnqueue({
    d1,
    waSenderId: branch.wa_sender_id,
    kind: 'payment_received',
    student,
    values: {
      student_name: student.name,
      student_code: student.code,
      branch_name: settings.profile.name,
      branch_phone: settings.profile.phone,
      total_fee_paise: student.total_fee_paise,
      total_paid_paise: nextPaidPaise,
      balance_paise: Math.max(0, student.total_fee_paise - nextPaidPaise),
      amount_paise: req.amount_paise,
      receipt_no: RECEIPT_TOKEN,
      paid_on: today,
      method: req.method,
    },
    dedupeKey: `pay:${paymentUid}`,
    actor: { id: actor.id, name: staffRow.name },
    relatedType: 'payment',
    paymentUid,
    at,
  });
  if (waPrep.statement) {
    statements.push(waPrep.statement);
  }

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, paymentUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPAYMENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('ALREADY_VOIDED');
    }
    rethrowTriggerAppError(err);
  }

  const savedPayment = await findJoinedPaymentByUid(d1, paymentUid);
  const updatedStudent = await findStudentRawById(db, studentId);
  if (!savedPayment || !updatedStudent) {
    throw new AppError('INTERNAL');
  }

  const responseBody = {
    receipt_no: savedPayment.receipt_no,
    amount_paise: savedPayment.amount_paise,
    method: req.method,
    paid_on: savedPayment.paid_on,
    balance_paise: Math.max(0, updatedStudent.total_fee_paise - updatedStudent.paid_paise),
    message: waPrep.result,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function getCashWithInstructors(d1: D1Database) {
  const rows = await listUnsettledCashPayments(d1);
  const grouped = new Map<
    number,
    { instructor: { id: number; name: string }; amount_paise: number; payments: ReturnType<typeof mapJoinedPayment>[] }
  >();

  for (const row of rows) {
    const instId = row.collected_by_staff_id;
    const instName = row.collected_by_name;
    if (instId === null || instName === null) continue;
    const entry = grouped.get(instId) ?? {
      instructor: { id: instId, name: instName },
      amount_paise: 0,
      payments: [],
    };
    entry.amount_paise += row.amount_paise;
    entry.payments.push(mapJoinedPayment(row));
    grouped.set(instId, entry);
  }

  const items = Array.from(grouped.values()).map((entry) => ({
    instructor: entry.instructor,
    amount_paise: entry.amount_paise,
    count: entry.payments.length,
    payments: entry.payments,
  }));
  const total_paise = items.reduce((sum, item) => sum + item.amount_paise, 0);
  return { items, total_paise };
}

export async function recordCashHandover(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EpPay11Request,
) {
  const staffRow = await findStaffById(db, req.instructor_staff_id);
  if (!staffRow) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }

  const today = todayBusinessDate();
  const receivedOn = req.received_on ?? today;
  if (!isValidCalendarDate(receivedOn) || receivedOn > today) {
    throw new AppError('VALIDATION', {
      fields: { received_on: 'Received date cannot be after today.' },
    });
  }

  const uniquePaymentIds = Array.from(new Set(req.payment_ids));
  const foundRows = await findPaymentsForHandover(db, uniquePaymentIds);
  if (foundRows.length !== uniquePaymentIds.length) {
    throw new AppError('NOT_FOUND', { entity: 'payment' });
  }

  let amountPaise = 0;
  for (const row of foundRows) {
    if (
      row.kind !== 'payment' ||
      row.method !== 'cash' ||
      row.voided_at !== null ||
      row.collected_by_staff_id !== req.instructor_staff_id ||
      row.handed_over_on !== null
    ) {
      throw new AppError('WRONG_STATUS');
    }
    amountPaise += row.amount_paise;
  }

  const handoverUid = uid();
  const at = nowISO();
  const note = req.note?.trim() ? req.note.trim() : null;

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO cash_handovers (
          uid, instructor_staff_id, amount_paise, received_on, note,
          created_at, created_by, created_by_name
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
      )
      .bind(
        handoverUid,
        req.instructor_staff_id,
        amountPaise,
        receivedOn,
        note,
        at,
        actor.id,
        actor.name,
      ),
    ...uniquePaymentIds.map((paymentId) =>
      d1
        .prepare(
          `INSERT INTO cash_handover_items (handover_id, payment_id)
           SELECT id, ?1 FROM cash_handovers WHERE uid = ?2`,
        )
        .bind(paymentId, handoverUid),
    ),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT ?1, ?2, ?3, ?4, 'cash.handover', 'cash_handovers', id, NULL,
               ?5, NULL, ?6, ?7
          FROM cash_handovers WHERE uid = ?8`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        `Received ${formatINR(amountPaise)} cash from ${staffRow.name} (${uniquePaymentIds.length} receipt(s))`,
        JSON.stringify({
          instructor_staff_id: req.instructor_staff_id,
          amount_paise: amountPaise,
          count: uniquePaymentIds.length,
          received_on: receivedOn,
        }),
        client,
        handoverUid,
      ),
  ];

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, handoverUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPAYMENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('ALREADY_VOIDED');
    }
    rethrowTriggerAppError(err);
  }

  const handover = await findCashHandoverByUid(d1, handoverUid);
  if (!handover) {
    throw new AppError('INTERNAL');
  }

  const responseBody = { handover };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function listBranchCashHandovers(d1: D1Database, query: EpPay12Query) {
  const limit = query.limit ? Number(query.limit) : 50;
  const cursorId = decodeIdCursor(query.cursor);
  return listCashHandovers(
    d1,
    {
      instructorStaffId: query.instructor_staff_id ? Number(query.instructor_staff_id) : undefined,
      from: query.from,
      to: query.to,
    },
    limit,
    cursorId,
  );
}
