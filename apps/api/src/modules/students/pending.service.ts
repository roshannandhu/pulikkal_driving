import { addDays } from '@pulikkal/shared/dates';
import { exceedsPaise, formatINR } from '@pulikkal/shared/money';
import {
  canAddCategory,
  isCategoryOffered,
  standardFeePaise,
  studentCategoryLabel,
} from '@pulikkal/shared/student-rules';
import { enrolResponseSchema, epStu23ResponseSchema, epStu25ResponseSchema } from '@pulikkal/shared/schemas/students';
import type {
  ClientKind,
  EnrolRequest,
  EpStu23Query,
  EpStu24Request,
  EpStu25Request,
  PendingStudent,
  PendingStudentLite,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, parseOffsetCursor, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { findStaffPermissionRow } from '../classes/queries';
import { getBranchSettings } from '../settings/service';
import {
  createBranchStudent,
  normalizeOptionalPhone,
  normalizeRequiredPhone,
  validateCalendarDate,
} from './service';

// D-136 (docs/03 §3.3, BR-STU-19, BR-STU-23): a student an instructor adds waits in `pending_students` until
// staff or the Super Admin approve it. Until then nothing else is written for it.

interface PendingStudentRow {
  id: number;
  uid: string;
  instructor_staff_id: number;
  instructor_name: string;
  form_json: string;
  requested_at: string;
  status: 'pending' | 'approved' | 'rejected';
  decided_at: string | null;
  decided_by_name: string | null;
  reject_reason: string | null;
  student_id: number | null;
  student_code: string | null;
}

function toPendingStudent(row: PendingStudentRow): PendingStudent {
  return {
    id: row.id,
    uid: row.uid,
    instructor: { id: row.instructor_staff_id, name: row.instructor_name },
    requested_at: row.requested_at,
    form: JSON.parse(row.form_json) as EnrolRequest,
    status: row.status,
    decided_at: row.decided_at,
    decided_by_name: row.decided_by_name,
    reject_reason: row.reject_reason,
    student:
      row.student_id !== null && row.student_code !== null
        ? { id: row.student_id, code: row.student_code }
        : null,
  };
}

/** What an instructor sees of a student they added (EP-STU-19, EP-DASH-02): no phone, notes or fee. */
function toPendingStudentLite(id: number, requestedAt: string, form: EnrolRequest): PendingStudentLite {
  return {
    id,
    name: form.name,
    category: form.category,
    licence_class: form.licence_class,
    requested_at: requestedAt,
    payment: form.payment ? { amount_paise: form.payment.amount_paise, method: form.payment.method } : null,
  };
}

async function findPendingStudentRow(d1: D1Database, id: number): Promise<PendingStudentRow | null> {
  return d1
    .prepare(
      `SELECT ps.id, ps.uid, ps.instructor_staff_id, st.name AS instructor_name, ps.form_json, ps.requested_at,
              ps.status, ps.decided_at, ps.decided_by_name, ps.reject_reason, ps.student_id, s.code AS student_code
         FROM pending_students ps
         INNER JOIN staff st ON st.id = ps.instructor_staff_id
         LEFT JOIN students s ON s.id = ps.student_id
        WHERE ps.id = ?1`,
    )
    .bind(id)
    .first<PendingStudentRow>();
}

/** `pending_students_guard` refuses a second decision: the batch wrote nothing and the answer is WRONG_STATUS. */
function rethrowPendingStudentError(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\bPENDING_STUDENT_IMMUTABLE\b/.test(msg)) {
    throw new AppError('WRONG_STATUS');
  }
  rethrowTriggerAppError(err);
}

// EP-STU-19: POST /api/students/enrol (Idem). One batch: the waiting row and the audit row `student.request`.
export async function requestInstructorStudent(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: EnrolRequest,
) {
  if (actor.staff_id === null) {
    throw new AppError('FORBIDDEN');
  }
  const staffRow = await findStaffPermissionRow(db, actor.staff_id);
  if (!staffRow || staffRow.active !== 1 || staffRow.is_instructor !== 1) {
    throw new AppError('FORBIDDEN');
  }
  // BR-STU-18, BR-STU-19: only for a type whose switch is on (on by default since D-136).
  const perms = {
    add_students: [
      ...(staffRow.can_add_learning_licence === 1 ? (['learning_licence'] as const) : []),
      ...(staffRow.can_add_learning === 1 ? (['learning'] as const) : []),
      ...(staffRow.can_add_licence_only === 1 ? (['licence_only'] as const) : []),
    ],
  };
  if (!canAddCategory(perms, req.category)) {
    throw new AppError('FORBIDDEN');
  }

  // BR-STU-02, BR-STU-03: the checks of a student added by staff; the duplicate number waits for staff.
  const today = todayBusinessDate();
  validateCalendarDate(req.enrol_date, 'enrol_date', {
    maxToday: today,
    minDate: addDays(today, -365),
    label: 'Enrolment date',
  });
  validateCalendarDate(req.dob, 'dob', { maxToday: today, label: 'Date of birth' });
  normalizeRequiredPhone(req.whatsapp, 'whatsapp');
  normalizeOptionalPhone(req.alt_phone, 'alt_phone');

  const settings = await getBranchSettings(db);
  const cls = settings.licence_classes.find((c) => c.code === req.licence_class);
  if (!cls || !isCategoryOffered(cls, req.category)) {
    throw new AppError('VALIDATION', {
      fields: { licence_class: 'Choose an active licence class offered for this student type.' },
    });
  }
  if (req.payment) {
    if (req.payment.amount_paise < 100) {
      throw new AppError('VALIDATION', { fields: { 'payment.amount_paise': 'Minimum payment is ₹1.' } });
    }
    if (exceedsPaise(req.payment.amount_paise, standardFeePaise(cls, req.category))) {
      throw new AppError('AMOUNT_EXCEEDS_BALANCE');
    }
  }

  const pendingUid = uid();
  const at = nowISO();
  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO pending_students (uid, instructor_staff_id, form_json, requested_at)
         VALUES (?1, ?2, ?3, ?4)`,
      )
      .bind(pendingUid, actor.staff_id, JSON.stringify(req), at),
    d1
      .prepare(
        `INSERT INTO audit_log (
           at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
           summary, before_json, after_json, client
         )
         SELECT ?1, ?2, ?3, ?4, 'student.request', 'pending_students', p.id, NULL, ?5, NULL, ?6, ?7
           FROM pending_students p WHERE p.uid = ?8`,
      )
      .bind(
        at,
        actor.id,
        staffRow.name,
        actor.role,
        // `12` section 6.4 (D-136): no phone number, address or date of birth (they stay in form_json).
        `${staffRow.name} added ${req.name} (${studentCategoryLabel(req.category)}) for approval` +
          (req.payment
            ? `, ${formatINR(req.payment.amount_paise)} taken in ${req.payment.method === 'upi' ? 'UPI' : 'cash'}`
            : ''),
        JSON.stringify({
          category: req.category,
          licence_class: req.licence_class,
          payment_amount_paise: req.payment?.amount_paise ?? null,
          payment_method: req.payment?.method ?? null,
        }),
        client,
        pendingUid,
      ),
  ];
  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, pendingUid, at));
  }
  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const saved = await d1
    .prepare('SELECT id FROM pending_students WHERE uid = ?1')
    .bind(pendingUid)
    .first<{ id: number }>();
  if (!saved) {
    throw new AppError('INTERNAL');
  }
  const responseBody = enrolResponseSchema.parse({
    pending_student: toPendingStudentLite(saved.id, at, req),
  });
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

// EP-STU-23: GET /api/pending-students. Oldest first for the waiting ones, newest first otherwise.
export async function listPendingStudents(d1: D1Database, query: EpStu23Query) {
  const status = query.status ?? 'pending';
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);
  const instructorStaffId = query.instructor_staff_id ? Number(query.instructor_staff_id) : null;
  const res = await d1
    .prepare(
      `SELECT ps.id, ps.uid, ps.instructor_staff_id, st.name AS instructor_name, ps.form_json, ps.requested_at,
              ps.status, ps.decided_at, ps.decided_by_name, ps.reject_reason, ps.student_id, s.code AS student_code
         FROM pending_students ps
         INNER JOIN staff st ON st.id = ps.instructor_staff_id
         LEFT JOIN students s ON s.id = ps.student_id
        WHERE (?1 = 'all' OR ps.status = ?1)
          AND (?2 IS NULL OR ps.instructor_staff_id = ?2)
        ORDER BY CASE WHEN ?1 = 'pending' THEN ps.id ELSE -ps.id END ASC
        LIMIT ?3 OFFSET ?4`,
    )
    .bind(status, instructorStaffId, limit + 1, offset)
    .all<PendingStudentRow>();
  const rows = res.results ?? [];
  const page = rows.slice(0, limit);
  // D-139: the number of waiting students the filter keeps ("To approve" counts it).
  const waiting = await d1
    .prepare(
      `SELECT COUNT(*) AS count FROM pending_students
        WHERE status = 'pending' AND (?1 IS NULL OR instructor_staff_id = ?1)`,
    )
    .bind(instructorStaffId)
    .first<{ count: number }>();
  return epStu23ResponseSchema.parse({
    items: page.map(toPendingStudent),
    next_cursor: rows.length > limit ? String(offset + page.length) : null,
    totals: { count: Number(waiting?.count ?? 0) },
  });
}

/** EP-DASH-02 (BR-DSH-04): the students this instructor added that wait for approval, oldest first. */
export async function listInstructorPendingStudents(
  d1: D1Database,
  staffId: number,
): Promise<PendingStudentLite[]> {
  const res = await d1
    .prepare(
      `SELECT id, requested_at, form_json FROM pending_students
        WHERE status = 'pending' AND instructor_staff_id = ?1
        ORDER BY id ASC`,
    )
    .bind(staffId)
    .all<{ id: number; requested_at: string; form_json: string }>();
  return (res.results ?? []).map((r) =>
    toPendingStudentLite(r.id, r.requested_at, JSON.parse(r.form_json) as EnrolRequest),
  );
}

// EP-STU-24: POST /api/pending-students/:id/approve (Idem). The batch of EP-STU-02 with the collection request
// and the decision of the waiting row (createBranchStudent with an approval, docs/03 §3.3).
export async function approvePendingStudent(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  pendingId: number,
  req: EpStu24Request,
) {
  const row = await findPendingStudentRow(d1, pendingId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'pending_student' });
  }
  if (row.status !== 'pending') {
    throw new AppError('WRONG_STATUS');
  }
  const form = JSON.parse(row.form_json) as EnrolRequest;
  // `12` section 6.4: the approval's audit row holds the fields staff changed from the instructor's form.
  const sent = form as unknown as Record<string, unknown>;
  const changedFields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(req)) {
    if (key === 'confirm' || key === 'discount_paise' || key === 'discount_reason') continue;
    if (JSON.stringify(value ?? null) !== JSON.stringify(sent[key] ?? null)) changedFields[key] = value;
  }
  return createBranchStudent(db, centralD1, d1, branch, actor, client, idem, req, {
    pendingId: row.id,
    instructorStaffId: row.instructor_staff_id,
    instructorName: row.instructor_name,
    requestedAt: row.requested_at,
    payment: form.payment ?? null,
    changedFields,
  });
}

// EP-STU-25: POST /api/pending-students/:id/reject (Idem). The decision, the audit row and the idempotency
// row: no student, no code, no message.
export async function rejectPendingStudent(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  pendingId: number,
  req: EpStu25Request,
) {
  const row = await findPendingStudentRow(d1, pendingId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'pending_student' });
  }
  if (row.status !== 'pending') {
    throw new AppError('WRONG_STATUS');
  }
  const form = JSON.parse(row.form_json) as EnrolRequest;
  const reason = req.reason.trim();
  const at = nowISO();
  const statements: D1PreparedStatement[] = [
    // Refused by `pending_students_guard` when someone decided it in the meantime.
    d1
      .prepare(
        `UPDATE pending_students
            SET status = 'rejected', decided_at = ?1, decided_by_name = ?2, reject_reason = ?3
          WHERE id = ?4`,
      )
      .bind(at, actor.name, reason, pendingId),
    d1
      .prepare(
        `INSERT INTO audit_log (
           at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
           summary, before_json, after_json, client
         ) VALUES (?1, ?2, ?3, ?4, 'student.reject', 'pending_students', ?5, NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        pendingId,
        `Rejected ${form.name}, added by ${row.instructor_name}: ${reason}`,
        // BR-PSH-05: the push finds the instructor through the pending_students row, not through this row.
        JSON.stringify({ reason }),
        client,
      ),
  ];
  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, row.uid, at));
  }
  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowPendingStudentError(err);
  }

  const updated = await findPendingStudentRow(d1, pendingId);
  if (!updated) {
    throw new AppError('INTERNAL');
  }
  const responseBody = epStu25ResponseSchema.parse({ pending_student: toPendingStudent(updated) });
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}
