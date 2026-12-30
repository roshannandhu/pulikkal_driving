import { exceedsPaise, formatINR } from '@pulikkal/shared/money';
import type {
  ClientKind,
  EpPay09Request,
  EpPay13Query,
  EpPay15Request,
  PendingCollection,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, parseOffsetCursor, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { RECEIPT_TOKEN, prepareEnqueue } from '../../wa/enqueue';
import { findStaffPermissionRow } from '../classes/queries';
import { getBranchSettings } from '../settings/service';
import { assertInstructorReach, computeStudentMoney } from '../students/mappers';
import { findStudentRawById } from '../students/queries';
import { findCashHandoverByUid, findJoinedPaymentByUid } from './queries';

// Collections of instructors that wait for approval (BR-FEE-15, BR-FEE-19, D-133; docs/03 section 3.4).
// A request is one `pending_collections` row. The `payments` row is written only by the approval.

interface PendingCollectionRow {
  id: number;
  uid: string;
  student_id: number;
  student_code: string;
  student_name: string;
  student_whatsapp: string;
  instructor_staff_id: number;
  instructor_name: string;
  amount_paise: number;
  method: 'cash' | 'upi';
  reference: string | null;
  requested_at: string;
  status: 'pending' | 'approved' | 'rejected';
  decided_at: string | null;
  decided_by_name: string | null;
  reject_reason: string | null;
  payment_id: number | null;
  receipt_no: string | null;
  total_fee_paise: number;
  paid_paise: number;
}

function mapPendingCollection(row: PendingCollectionRow): PendingCollection {
  return {
    id: row.id,
    uid: row.uid,
    student: {
      id: row.student_id,
      code: row.student_code,
      name: row.student_name,
      whatsapp: row.student_whatsapp,
    },
    instructor: { id: row.instructor_staff_id, name: row.instructor_name },
    amount_paise: row.amount_paise,
    method: row.method,
    reference: row.reference,
    requested_at: row.requested_at,
    status: row.status,
    decided_at: row.decided_at,
    decided_by_name: row.decided_by_name,
    reject_reason: row.reject_reason,
    payment:
      row.payment_id !== null && row.receipt_no !== null
        ? { id: row.payment_id, receipt_no: row.receipt_no }
        : null,
    // The student's balance now, so a request that has gone stale is visible.
    balance_paise: Math.max(0, row.total_fee_paise - row.paid_paise),
  };
}

/**
 * The requests with their student, instructor and payment: one statement for the list and for one row.
 * Oldest first for the waiting ones, newest first otherwise, by the moment each was sent (D-139): a
 * request made by a student's approval carries the instructor's earlier `requested_at` (BR-STU-23).
 */
async function selectPendingCollections(
  d1: D1Database,
  filter: { id?: number; status: string; instructorStaffId?: number | null; limit: number; offset: number },
): Promise<PendingCollectionRow[]> {
  const res = await d1
    .prepare(
      `SELECT pc.id, pc.uid, pc.student_id,
              s.code AS student_code, s.name AS student_name, s.whatsapp AS student_whatsapp,
              pc.instructor_staff_id, st.name AS instructor_name,
              pc.amount_paise, pc.method, pc.reference, pc.requested_at, pc.status,
              pc.decided_at, pc.decided_by_name, pc.reject_reason,
              pc.payment_id, p.receipt_no,
              s.total_fee_paise, s.paid_paise
         FROM pending_collections pc
         INNER JOIN students s ON s.id = pc.student_id
         INNER JOIN staff st ON st.id = pc.instructor_staff_id
         LEFT JOIN payments p ON p.id = pc.payment_id
        WHERE (?1 IS NULL OR pc.id = ?1)
          AND (?2 = 'all' OR pc.status = ?2)
          AND (?3 IS NULL OR pc.instructor_staff_id = ?3)
        ORDER BY CASE WHEN ?2 = 'pending' THEN pc.requested_at END ASC,
                 CASE WHEN ?2 = 'pending' THEN pc.id END ASC,
                 pc.requested_at DESC, pc.id DESC
        LIMIT ?4 OFFSET ?5`,
    )
    .bind(filter.id ?? null, filter.status, filter.instructorStaffId ?? null, filter.limit, filter.offset)
    .all<PendingCollectionRow>();
  return res.results ?? [];
}

async function findPendingCollectionRow(d1: D1Database, id: number): Promise<PendingCollectionRow | null> {
  const rows = await selectPendingCollections(d1, { id, status: 'all', limit: 1, offset: 0 });
  return rows[0] ?? null;
}

/** A request by its uid, as staff read it (the answer of EP-STU-24, D-136). */
export async function findPendingCollectionByUid(d1: D1Database, requestUid: string): Promise<PendingCollection | null> {
  const found = await d1
    .prepare('SELECT id FROM pending_collections WHERE uid = ?1')
    .bind(requestUid)
    .first<{ id: number }>();
  if (!found) return null;
  const row = await findPendingCollectionRow(d1, found.id);
  return row ? mapPendingCollection(row) : null;
}

/** The total of a student's requests that wait for approval. */
async function waitingPaiseOf(d1: D1Database, studentId: number): Promise<number> {
  const row = await d1
    .prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS total
         FROM pending_collections
        WHERE student_id = ?1 AND status = 'pending'`,
    )
    .bind(studentId)
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

/**
 * A trigger or CHECK that refuses the status change means the request was decided in the meantime
 * (`pending_collections_guard`): the batch wrote nothing and the answer is WRONG_STATUS.
 */
function rethrowCollectionError(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\bCOLLECTION_IMMUTABLE\b/.test(msg)) {
    throw new AppError('WRONG_STATUS');
  }
  rethrowTriggerAppError(err);
}

// EP-PAY-09: POST /api/students/:id/collect (Idem). A request: no payment, no receipt number, no
// counter, no message, no change of paid_paise (BR-FEE-15).
export async function requestInstructorCollection(
  db: BranchDb,
  d1: D1Database,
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

  // BR-FEE-15, BR-STU-13 (D-136): any instructor of the branch, for any current student, of every type.
  assertInstructorReach(actor, student);

  const staffRow = await findStaffPermissionRow(db, actor.staff_id!);
  // BR-STU-18: the switch counts only for an active staff row that is an instructor.
  if (!staffRow || staffRow.active !== 1 || staffRow.is_instructor !== 1 || staffRow.can_collect_fees !== 1) {
    throw new AppError('FORBIDDEN');
  }

  // Up to the balance minus what already waits, so requests together cannot pass the balance.
  const balance = Math.max(0, student.total_fee_paise - student.paid_paise);
  const waiting = await waitingPaiseOf(d1, studentId);
  if (exceedsPaise(req.amount_paise, Math.max(0, balance - waiting))) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const reference = req.reference?.trim() ? req.reference.trim() : null;
  const requestUid = uid();
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    // D-133 (1), D-139: the cap is checked again by the insert itself, so two requests sent at the same
    // moment cannot together pass the balance; the check above only gives the usual answer quickly.
    d1
      .prepare(
        `INSERT INTO pending_collections (
           uid, student_id, instructor_staff_id, amount_paise, method, reference, requested_at
         )
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
          WHERE ?4 <= (SELECT MAX(0, total_fee_paise - paid_paise) FROM students WHERE id = ?2)
                    - (SELECT COALESCE(SUM(amount_paise), 0) FROM pending_collections
                        WHERE student_id = ?2 AND status = 'pending')`,
      )
      .bind(requestUid, studentId, actor.staff_id, req.amount_paise, req.method, reference, at),
    prepareCollectRequestAudit(d1, {
      at,
      actorId: actor.id,
      actorName: staffRow.name,
      actorRole: actor.role,
      summary: `${staffRow.name} sent ${formatINR(req.amount_paise)} from ${student.name} for approval`,
      client,
      requestUid,
    }),
  ];
  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, requestUid, at));
  }

  let results: D1Result[];
  try {
    results = await d1.batch(statements);
  } catch (err) {
    rethrowTriggerAppError(err);
  }
  if ((results[0]?.meta?.changes ?? 0) === 0) {
    // Another request for this student landed first: nothing was written but the key of this one.
    if (idem) {
      await d1.prepare('DELETE FROM idempotency_keys WHERE key = ?1 AND summary_json IS NULL').bind(idem.key).run();
    }
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const responseBody = {
    request: { uid: requestUid, amount_paise: req.amount_paise, method: req.method, requested_at: at },
    pending_collection_paise: waiting + req.amount_paise,
    balance_paise: balance,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

/** The audit row `payment.collect_request` of a request, written in the request's own batch (by its uid). */
function prepareCollectRequestAudit(
  d1: D1Database,
  input: {
    at: string;
    actorId: number;
    actorName: string;
    actorRole: string;
    summary: string;
    client: ClientKind | null;
    requestUid: string;
  },
): D1PreparedStatement {
  return d1
    .prepare(
      `INSERT INTO audit_log (
         at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
         summary, before_json, after_json, client
       )
       SELECT ?1, ?2, ?3, ?4, 'payment.collect_request', 'pending_collection', pc.id, pc.student_id,
              ?5, NULL,
              json_object('amount_paise', pc.amount_paise, 'method', pc.method, 'collected_by_staff_id', pc.instructor_staff_id),
              ?6
         FROM pending_collections pc WHERE pc.uid = ?7`,
    )
    .bind(
      input.at,
      input.actorId,
      input.actorName,
      input.actorRole,
      input.summary,
      input.client,
      input.requestUid,
    );
}

// EP-PAY-13: GET /api/pending-collections. Oldest first for the waiting ones, newest first otherwise.
export async function listPendingCollections(d1: D1Database, query: EpPay13Query) {
  const status = query.status ?? 'pending';
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);
  const instructorStaffId = query.instructor_staff_id ? Number(query.instructor_staff_id) : null;

  const [rows, totals] = await Promise.all([
    selectPendingCollections(d1, { status, instructorStaffId, limit: limit + 1, offset }),
    d1
      .prepare(
        // D-139: with an instructor filter the totals are that instructor's waiting requests.
        `SELECT COUNT(*) AS count, COALESCE(SUM(amount_paise), 0) AS amount_paise
           FROM pending_collections
          WHERE status = 'pending' AND (?1 IS NULL OR instructor_staff_id = ?1)`,
      )
      .bind(instructorStaffId)
      .first<{ count: number; amount_paise: number }>(),
  ]);

  const page = rows.slice(0, limit);
  return {
    items: page.map(mapPendingCollection),
    next_cursor: rows.length > limit ? String(offset + page.length) : null,
    totals: {
      count: Number(totals?.count ?? 0),
      amount_paise: Number(totals?.amount_paise ?? 0),
    },
  };
}

// EP-PAY-14: POST /api/pending-collections/:id/approve (Idem). One batch (BR-FEE-19): the receipt
// number, the payment, for cash its hand-over, the audit row, the message, the request marked
// approved, the idempotency row.
export async function approvePendingCollection(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  collectionId: number,
) {
  const row = await findPendingCollectionRow(d1, collectionId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'pending_collection' });
  }
  if (row.status !== 'pending') {
    throw new AppError('WRONG_STATUS');
  }

  const student = await findStudentRawById(db, row.student_id);
  if (!student) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (student.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }
  // The balance may have fallen since the request (a payment by the office, a fee change).
  const balance = Math.max(0, student.total_fee_paise - student.paid_paise);
  if (exceedsPaise(row.amount_paise, balance)) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const today = todayBusinessDate();
  const at = nowISO();
  const paymentUid = uid();
  const handoverUid = row.method === 'cash' ? uid() : null;

  // Statements 1 to 4 write only while the request is still `pending`. Statement 6 is refused by the
  // trigger `pending_collections_guard` when it is not, which rolls the whole batch back: a second
  // approval, or one that lost the race against a rejection, writes nothing.
  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `UPDATE counters SET value = value + 1
          WHERE name = 'receipt'
            AND EXISTS (SELECT 1 FROM pending_collections WHERE id = ?1 AND status = 'pending')`,
      )
      .bind(collectionId),
    d1
      .prepare(
        `INSERT INTO payments (
           uid, student_id, kind, receipt_no, amount_paise, method, reference, note,
           paid_on, opening, created_at, created_by, created_by_name, collected_by_staff_id
         )
         SELECT ?1, pc.student_id, 'payment',
                printf('%s-R-%06d', ?2, (SELECT value FROM counters WHERE name = 'receipt')),
                pc.amount_paise, pc.method, pc.reference, NULL,
                ?3, 0, ?4, ?5, ?6, pc.instructor_staff_id
           FROM pending_collections pc
          WHERE pc.id = ?7 AND pc.status = 'pending'`,
      )
      .bind(paymentUid, branch.code_prefix, today, at, actor.id, actor.name, collectionId),
  ];

  if (handoverUid) {
    // The office has the cash, so it is never "with the instructor" (BR-FEE-17).
    statements.push(
      d1
        .prepare(
          `INSERT INTO cash_handovers (
             uid, instructor_staff_id, amount_paise, received_on, note,
             created_at, created_by, created_by_name
           )
           SELECT ?1, pc.instructor_staff_id, pc.amount_paise, ?2, NULL, ?3, ?4, ?5
             FROM pending_collections pc
            WHERE pc.id = ?6 AND pc.status = 'pending'`,
        )
        .bind(handoverUid, today, at, actor.id, actor.name, collectionId),
      d1
        .prepare(
          `INSERT INTO cash_handover_items (handover_id, payment_id)
           SELECT h.id, p.id FROM cash_handovers h, payments p WHERE h.uid = ?1 AND p.uid = ?2`,
        )
        .bind(handoverUid, paymentUid),
    );
  }

  statements.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
           at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
           summary, before_json, after_json, client
         )
         SELECT ?1, ?2, ?3, ?4, 'payment.collect', 'payments', p.id, p.student_id,
                printf('%s approved %s (%s) collected by %s from %s', ?3, ?5, p.receipt_no, ?6, ?7),
                NULL,
                json_object('receipt_no', p.receipt_no, 'amount_paise', p.amount_paise, 'method', p.method,
                            'paid_on', p.paid_on, 'collected_by_staff_id', p.collected_by_staff_id),
                ?8
           FROM payments p WHERE p.uid = ?9`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        formatINR(row.amount_paise),
        row.instructor_name,
        student.name,
        client,
        paymentUid,
      ),
  );

  const settings = await getBranchSettings(db);
  const nextPaidPaise = student.paid_paise + row.amount_paise;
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
      amount_paise: row.amount_paise,
      receipt_no: RECEIPT_TOKEN,
      paid_on: today,
      method: row.method,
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

  statements.push(
    d1
      .prepare(
        `UPDATE pending_collections
            SET status = 'approved', decided_at = ?1, decided_by_name = ?2,
                payment_id = (SELECT id FROM payments WHERE uid = ?3)
          WHERE id = ?4`,
      )
      .bind(at, actor.name, paymentUid, collectionId),
  );
  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, paymentUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowCollectionError(err);
  }

  const [collection, payment, updatedStudent, handover] = await Promise.all([
    findPendingCollectionRow(d1, collectionId),
    findJoinedPaymentByUid(d1, paymentUid),
    findStudentRawById(db, row.student_id),
    handoverUid ? findCashHandoverByUid(d1, handoverUid) : Promise.resolve(null),
  ]);
  if (!collection || !payment || !updatedStudent || (handoverUid && !handover)) {
    throw new AppError('INTERNAL');
  }

  const responseBody = {
    collection: mapPendingCollection(collection),
    payment,
    money: computeStudentMoney(updatedStudent.total_fee_paise, updatedStudent.paid_paise),
    handover,
    message: waPrep.result,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

// EP-PAY-15: POST /api/pending-collections/:id/reject (Idem). The status, the audit row and the
// idempotency row: no payment, no counter, no message.
export async function rejectPendingCollection(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  collectionId: number,
  req: EpPay15Request,
) {
  const row = await findPendingCollectionRow(d1, collectionId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'pending_collection' });
  }
  if (row.status !== 'pending') {
    throw new AppError('WRONG_STATUS');
  }

  const reason = req.reason.trim();
  const at = nowISO();
  const statements: D1PreparedStatement[] = [
    // Refused by `pending_collections_guard` when someone decided it in the meantime.
    d1
      .prepare(
        `UPDATE pending_collections
            SET status = 'rejected', decided_at = ?1, decided_by_name = ?2, reject_reason = ?3
          WHERE id = ?4`,
      )
      .bind(at, actor.name, reason, collectionId),
    d1
      .prepare(
        `INSERT INTO audit_log (
           at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
           summary, before_json, after_json, client
         ) VALUES (?1, ?2, ?3, ?4, 'payment.collect_reject', 'pending_collection', ?5, ?6, ?7, NULL, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        collectionId,
        row.student_id,
        `${actor.name} rejected ${formatINR(row.amount_paise)} collected by ${row.instructor_name} from ${row.student_name}`,
        JSON.stringify({
          amount_paise: row.amount_paise,
          method: row.method,
          collected_by_staff_id: row.instructor_staff_id,
          reason,
        }),
        client,
      ),
  ];
  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, row.uid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowCollectionError(err);
  }

  const updated = await findPendingCollectionRow(d1, collectionId);
  if (!updated) {
    throw new AppError('INTERNAL');
  }
  const responseBody = { collection: mapPendingCollection(updated) };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}
