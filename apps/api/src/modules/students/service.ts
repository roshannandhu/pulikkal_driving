import { STAGE_LABELS } from '@pulikkal/shared/licence-steps';
import { addDays, isValidCalendarDate } from '@pulikkal/shared/dates';
import { exceedsPaise, feeAfterDiscount, feeBeforeDiscount, formatINR } from '@pulikkal/shared/money';
import { cleanIndianPhone, isValidIndianPhone } from '@pulikkal/shared/phone';
import {
  categoryHasClasses,
  categoryHasLicence,
  isCategoryOffered,
  needsAppNo,
  standardFeePaise,
} from '@pulikkal/shared/student-rules';
import { epStu24ResponseSchema } from '@pulikkal/shared/schemas/payments';
import {
  createStudentResponseSchema,
  instructorStageResponseSchema,
  learnersPassedResponseSchema,
} from '@pulikkal/shared/schemas/students';
import type {
  ArchiveStudentRequest,
  ClientKind,
  CreateStudentRequest,
  DiscountRequest,
  GroupMismatch,
  InstructorStageRequest,
  LearnersPassedRequest,
  LearnersTestDateRequest,
  SearchQuery,
  StudentCategory,
  StudentStage,
  StudentsQuery,
  TestDateRequest,
  UpdateStudentRequest,
  User,
} from '@pulikkal/shared/types';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { BranchDb } from '../../db/client';
import { groupMembers, payments, students, waOutbox } from '../../db/branch.schema';
import type { BranchContext, IdempotencyContext } from '../../env';
import { insertBranchAuditQuery } from '../../lib/audit';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import {
  buildIdempotencyD1Insert,
  buildIdempotencyInsertQuery,
  parseOffsetCursor,
  storeIdempotencySummary,
} from '../../lib/http';
import { uid } from '../../lib/ids';
import { diffDays, nowISO, todayBusinessDate } from '../../lib/time';
import { CODE_TOKEN, RECEIPT_TOKEN, prepareEnqueue } from '../../wa/enqueue';
import { findPendingCollectionByUid } from '../payments/collections.service';
import {
  findActiveMatchingGroupForEnrolment,
  incrementSenderAddsToday,
  prepareEnrolmentGroupPlacement,
} from '../groups/placement';
import { getBranchSettings } from '../settings/service';
import {
  assertInstructorReach,
  computePastFlag,
  toPublicAuditEntry,
  toPublicPayment,
  toSearchResultItem,
  toStudent,
  toStudentListRow,
  toStudentLite,
  toStudentRef,
} from './mappers';
import {
  extraClassFeeForCategory,
  findActiveDuplicatePhones,
  findStudentJoinedById,
  findStudentRawById,
  findStudentsRawByIds,
  listCurrentStudents,
  listPastFolders,
  listStaffStudents,
  listStudentHistory,
  searchStudents,
} from './queries';

export function validateCalendarDate(
  raw: string,
  field: string,
  opts: { maxToday?: string; minDate?: string; label?: string } = {},
): void {
  if (!isValidCalendarDate(raw)) {
    throw new AppError('VALIDATION', { fields: { [field]: 'Enter a valid date.' } });
  }
  if (opts.maxToday && raw > opts.maxToday) {
    throw new AppError('VALIDATION', {
      fields: { [field]: `${opts.label ?? 'Date'} cannot be after today.` },
    });
  }
  if (opts.minDate && raw < opts.minDate) {
    throw new AppError('VALIDATION', {
      fields: { [field]: `${opts.label ?? 'Date'} is too early.` },
    });
  }
}

export function normalizeRequiredPhone(raw: string, field = 'whatsapp'): string {
  const cleaned = cleanIndianPhone(raw);
  if (!isValidIndianPhone(cleaned)) {
    throw new AppError('VALIDATION', {
      fields: { [field]: 'Enter a valid 10-digit Indian mobile number.' },
    });
  }
  return cleaned;
}

export function normalizeOptionalPhone(raw: string | null | undefined, field: string): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return normalizeRequiredPhone(trimmed, field);
}

export async function searchBranchStudents(
  db: BranchDb,
  actor: User,
  query: SearchQuery,
) {
  if (actor.role === 'instructor') {
    // BR-STU-13 (D-136): the current students of the branch only.
    if (actor.staff_id === null) return { items: [] };
    const rows = await searchStudents(db, query.q, true);
    return { items: rows.map(toSearchResultItem) };
  }
  if (actor.role !== 'super_admin' && actor.role !== 'staff') {
    throw new AppError('FORBIDDEN');
  }
  const rows = await searchStudents(db, query.q, false);
  return { items: rows.map(toSearchResultItem) };
}

export async function listBranchStudents(
  db: BranchDb,
  actor: User,
  query: StudentsQuery,
) {
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);

  if (actor.role === 'instructor') {
    if (actor.staff_id === null) {
      return { items: [], next_cursor: null };
    }
    const [settings, result] = await Promise.all([
      getBranchSettings(db),
      listCurrentStudents(db, query.q, limit, offset),
    ]);
    const items = result.rows.map((row) =>
      toStudentLite(
        row,
        extraClassFeeForCategory(
          settings.licence_classes,
          row.licence_class,
          row.category as StudentCategory,
        ),
      ),
    );
    return {
      items,
      next_cursor: result.hasMore ? String(offset + items.length) : null,
    };
  }
  if (actor.role !== 'super_admin' && actor.role !== 'staff') {
    throw new AppError('FORBIDDEN');
  }

  const result = await listStaffStudents(db, query, limit, offset);
  const items = result.rows.map(toStudentListRow);
  return {
    items,
    next_cursor: result.hasMore ? String(offset + items.length) : null,
  };
}

export async function getBranchStudentDetail(db: BranchDb, actor: User, studentId: number) {
  const row = await findStudentJoinedById(db, studentId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  const student = toStudent(row);

  if (actor.role === 'instructor') {
    // BR-STU-13 (D-136): any current student of the branch, of every type.
    assertInstructorReach(actor, row);
    const settings = await getBranchSettings(db);
    return {
      student: toStudentLite(
        row,
        extraClassFeeForCategory(settings.licence_classes, row.licence_class, student.category),
      ),
    };
  }
  if (actor.role !== 'super_admin' && actor.role !== 'staff') {
    throw new AppError('FORBIDDEN');
  }

  return { student };
}

/**
 * D-136: what the approval of a student added by an instructor adds to the batch of EP-STU-02 (EP-STU-24,
 * BR-STU-23): the money they took becomes a collection request, and the waiting row is marked approved.
 */
export interface StudentApproval {
  pendingId: number;
  instructorStaffId: number;
  instructorName: string;
  requestedAt: string;
  payment: { amount_paise: number; method: 'cash' | 'upi'; reference?: string } | null;
  /** The form fields staff changed from what the instructor sent (`12` section 6.4). */
  changedFields: Record<string, unknown>;
}

/**
 * EP-STU-02, and with `approval` EP-STU-24 (D-136): one batch writes the counter, the student with its code,
 * the group placement, the welcome and the audit row; an approval adds the collection request and the
 * decision of the waiting row (docs/03 §3.3).
 */
export async function createBranchStudent(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: CreateStudentRequest,
  approval: StudentApproval | null = null,
) {
  const today = todayBusinessDate();
  const minEnrolDate = addDays(today, -365);

  const whatsapp = normalizeRequiredPhone(req.whatsapp, 'whatsapp');
  const altPhone = normalizeOptionalPhone(req.alt_phone, 'alt_phone');

  validateCalendarDate(req.enrol_date, 'enrol_date', {
    maxToday: today,
    minDate: minEnrolDate,
    label: 'Enrolment date',
  });
  validateCalendarDate(req.dob, 'dob', {
    maxToday: today,
    label: 'Date of birth',
  });

  const settings = await getBranchSettings(db);
  const cls = settings.licence_classes.find((item) => item.code === req.licence_class);
  if (!cls || !isCategoryOffered(cls, req.category)) {
    throw new AppError('VALIDATION', {
      fields: { licence_class: 'Choose an active licence class offered for this student type.' },
    });
  }

  const standard = standardFeePaise(cls, req.category);
  const discount = req.discount_paise ?? 0;
  if (exceedsPaise(discount, standard)) {
    throw new AppError('VALIDATION', {
      fields: {
        discount_paise: `Enter a discount from ₹0 up to the standard fee of ${formatINR(standard)}.`,
      },
    });
  }
  const totalFeePaise = feeAfterDiscount(standard, discount);
  const discountReason = discount > 0 ? (req.discount_reason?.trim() ?? null) : null;

  if (req.initial_payment) {
    if (req.initial_payment.amount_paise < 100) {
      throw new AppError('VALIDATION', {
        fields: { 'initial_payment.amount_paise': 'Minimum payment is ₹1.' },
      });
    }
    if (exceedsPaise(req.initial_payment.amount_paise, totalFeePaise)) {
      throw new AppError('AMOUNT_EXCEEDS_BALANCE');
    }
  }
  // BR-STU-23: the money the instructor took must fit the fee after the discount.
  if (approval?.payment && exceedsPaise(approval.payment.amount_paise, totalFeePaise)) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  // BR-STU-05 (D-136): no student is given an instructor.
  const takesClasses = categoryHasClasses(req.category);

  if (!req.confirm?.includes('DUPLICATE_PHONE')) {
    const dupes = await findActiveDuplicatePhones(db, whatsapp);
    if (dupes.length > 0) {
      throw new AppError('CONFIRM_REQUIRED', {
        confirm: [
          {
            code: 'DUPLICATE_PHONE',
            message: `Another active student already uses ${whatsapp}.`,
            data: { students: dupes },
          },
        ],
      });
    }
  }

  const at = nowISO();
  const studentUid = uid();
  // BR-STU-05 (D-147): road + ground classes from the branch defaults; the ground part is kept apart.
  const groundTotal = takesClasses ? settings.class_defaults.ground_classes : 0;
  const totalClasses = takesClasses ? settings.class_defaults.road_classes + groundTotal : 0;
  const hoursPerClass = takesClasses ? settings.class_defaults.hours_per_class : 0;
  const paymentUid = req.initial_payment ? uid() : null;
  const licenceAppNo = req.licence_app_no?.trim() ? req.licence_app_no.trim() : null;
  const address = req.address?.trim() ? req.address.trim() : null;
  const notes = req.notes?.trim() ? req.notes.trim() : null;

  const statements: D1PreparedStatement[] = [
    d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'student'"),
    d1
      .prepare(
        `INSERT INTO students (
          uid, code, category, name, whatsapp, alt_phone, gender, dob, address,
          licence_class, licence_app_no, stage, enrol_date, instructor_staff_id,
          total_fee_paise, discount_paise, discount_reason,
          total_classes, hours_per_class, notes,
          created_at, created_by, created_by_name, ground_total
        )
        SELECT
          ?1,
          printf('%s-%05d', ?2, (SELECT value FROM counters WHERE name = 'student')),
          ?3, ?4, ?5, ?6, ?7, ?8, ?9,
          ?10, ?11, 'enrolled', ?12, ?13,
          ?14, ?15, ?16,
          ?17, ?18, ?19,
          ?20, ?21, ?22, ?23`,
      )
      .bind(
        studentUid,
        branch.code_prefix,
        req.category,
        req.name,
        whatsapp,
        altPhone,
        req.gender,
        req.dob,
        address,
        req.licence_class,
        licenceAppNo,
        req.enrol_date,
        null,
        totalFeePaise,
        discount,
        discountReason,
        totalClasses,
        hoursPerClass,
        notes,
        at,
        actor.id,
        actor.name,
        groundTotal,
      ),
  ];

  if (req.initial_payment && paymentUid) {
    const ref = req.initial_payment.reference?.trim()
      ? req.initial_payment.reference.trim()
      : null;
    statements.push(
      d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'receipt'"),
      d1
        .prepare(
          `INSERT INTO payments (
            uid, student_id, kind, receipt_no, amount_paise, method, reference,
            paid_on, opening, created_at, created_by, created_by_name
          )
          SELECT
            ?1,
            (SELECT id FROM students WHERE uid = ?2),
            'payment',
            printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt')),
            ?4, ?5, ?6,
            ?7, 0, ?8, ?9, ?10`,
        )
        .bind(
          paymentUid,
          studentUid,
          branch.code_prefix,
          req.initial_payment.amount_paise,
          req.initial_payment.method,
          ref,
          req.enrol_date,
          at,
          actor.id,
          actor.name,
        ),
    );
  }

  const groupPlacement = await prepareEnrolmentGroupPlacement({
    d1,
    centralD1,
    waSenderId: branch.wa_sender_id,
    gender: req.gender,
    enrolDate: req.enrol_date,
    student: {
      uid: studentUid,
      name: req.name,
      whatsapp,
      wa_blocked: 0,
      wa_invalid: 0,
    },
    branchName: settings.profile.name,
    branchPhone: settings.profile.phone,
    actor: { id: actor.id, name: actor.name },
    today,
    at,
  });

  const collectionUid = approval?.payment ? uid() : null;
  statements.push(
    ...groupPlacement.statements,
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'student.create', 'students', s.id, s.id,
          replace(?5, '{code}', s.code), NULL, ?6, ?7
        FROM students s WHERE s.uid = ?8`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        // `12` section 6.4 (D-136): the code is known only inside the batch, so the summary carries {code}.
        approval
          ? `Approved ${req.name} ({code}), added by ${approval.instructorName}, ${groupPlacement.group ? `in ${groupPlacement.group.name}` : 'in no group'}`
          : groupPlacement.group
            ? `Added student ${req.name} (${groupPlacement.group.name})`
            : `Added student ${req.name}`,
        JSON.stringify(
          approval
            ? {
                ...approval.changedFields,
                ...(discount > 0 ? { discount_paise: discount, discount_reason: discountReason } : {}),
                pending_student_id: approval.pendingId,
                collection_uid: collectionUid,
              }
            : {
                category: req.category,
                licence_class: req.licence_class,
                total_fee_paise: totalFeePaise,
                ...(discount > 0 ? { discount_paise: discount, discount_reason: discountReason } : {}),
              },
        ),
        client,
        studentUid,
      ),
  );

  let enqueueResult = await (settings.welcome.send_on_enrol
    ? prepareEnqueue({
        d1,
        waSenderId: branch.wa_sender_id,
        kind: 'welcome',
        student: {
          id: null,
          uid: studentUid,
          name: req.name,
          code: CODE_TOKEN,
          whatsapp,
          wa_blocked: false,
          wa_invalid: false,
        },
        values: {
          student_name: req.name,
          student_code: CODE_TOKEN,
          branch_name: settings.profile.name,
          branch_phone: settings.profile.phone,
          total_fee_paise: totalFeePaise,
          total_paid_paise: req.initial_payment?.amount_paise ?? 0,
          balance_paise: Math.max(0, totalFeePaise - (req.initial_payment?.amount_paise ?? 0)),
          mock_test_link: settings.welcome.mock_test_link,
        },
        dedupeKey: `welcome:${studentUid}`,
        actor: { id: actor.id, name: actor.name },
        relatedType: 'student',
        at,
      })
    : Promise.resolve({ result: 'off' as const, outboxUid: null, statement: null }));

  if (enqueueResult.result === 'off' && req.initial_payment && paymentUid) {
    enqueueResult = await prepareEnqueue({
      d1,
      waSenderId: branch.wa_sender_id,
      kind: 'payment_received',
      student: {
        id: null,
        uid: studentUid,
        name: req.name,
        code: CODE_TOKEN,
        whatsapp,
        wa_blocked: false,
        wa_invalid: false,
      },
      values: {
        student_name: req.name,
        student_code: CODE_TOKEN,
        branch_name: settings.profile.name,
        branch_phone: settings.profile.phone,
        total_fee_paise: totalFeePaise,
        total_paid_paise: req.initial_payment.amount_paise,
        balance_paise: Math.max(0, totalFeePaise - req.initial_payment.amount_paise),
        amount_paise: req.initial_payment.amount_paise,
        receipt_no: RECEIPT_TOKEN,
        paid_on: req.enrol_date,
        method: req.initial_payment.method,
      },
      dedupeKey: `pay:${paymentUid}`,
      actor: { id: actor.id, name: actor.name },
      relatedType: 'payment',
      paymentUid,
      at,
    });
  }

  if (enqueueResult.statement) {
    statements.push(enqueueResult.statement);
  }

  // D-136 (docs/03 §3.3): the money the instructor took waits as a collection request in their name, dated
  // when they sent it, with no `payment.collect_request` row of its own; then the waiting row is decided.
  // That update has no status guard on purpose: `pending_students_guard` refuses it when someone decided the
  // row in the meantime, and the whole batch rolls back (no counter step, no second student).
  if (approval) {
    if (approval.payment && collectionUid) {
      const ref = approval.payment.reference?.trim() ? approval.payment.reference.trim() : null;
      statements.push(
        d1
          .prepare(
            `INSERT INTO pending_collections (
               uid, student_id, instructor_staff_id, amount_paise, method, reference, requested_at
             )
             SELECT ?1, (SELECT id FROM students WHERE uid = ?2), ?3, ?4, ?5, ?6, ?7`,
          )
          .bind(
            collectionUid,
            studentUid,
            approval.instructorStaffId,
            approval.payment.amount_paise,
            approval.payment.method,
            ref,
            approval.requestedAt,
          ),
      );
    }
    statements.push(
      d1
        .prepare(
          `UPDATE pending_students
              SET status = 'approved', decided_at = ?1, decided_by_name = ?2,
                  student_id = (SELECT id FROM students WHERE uid = ?3)
            WHERE id = ?4`,
        )
        .bind(at, actor.name, studentUid, approval.pendingId),
    );
  }

  if (idem) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO idempotency_keys (key, route, user_id, ref_uid, summary_json, created_at)
           VALUES (?1, ?2, ?3, ?4, NULL, ?5)`,
        )
        .bind(idem.key, idem.route, actor.id, studentUid, at),
    );
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/\bPENDING_STUDENT_IMMUTABLE\b/.test(msg)) {
      throw new AppError('WRONG_STATUS');
    }
    rethrowTriggerAppError(err);
  }
  if (groupPlacement.addQueuedIncrement > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, groupPlacement.addQueuedIncrement);
  }

  const createdRow = await d1
    .prepare('SELECT id FROM students WHERE uid = ?1')
    .bind(studentUid)
    .first<{ id: number }>();
  if (!createdRow) {
    throw new AppError('INTERNAL');
  }
  const joined = await findStudentJoinedById(db, createdRow.id);
  if (!joined) {
    throw new AppError('INTERNAL');
  }
  const student = toStudent(joined);

  let payment = null;
  if (paymentUid) {
    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.uid, paymentUid))
      .limit(1);
    if (paymentRows[0]) {
      payment = toPublicPayment(paymentRows[0], toStudentRef(joined));
    }
  }

  const placement =
    groupPlacement.group && groupPlacement.step
      ? {
          group: { id: groupPlacement.group.id, name: groupPlacement.group.name },
          step: groupPlacement.step,
        }
      : null;

  if (approval) {
    const collection = collectionUid ? await findPendingCollectionByUid(d1, collectionUid) : null;
    const approvalBody = epStu24ResponseSchema.parse({
      student,
      message: enqueueResult.result,
      placement,
      unplaced: groupPlacement.unplaced,
      collection,
    });
    await storeIdempotencySummary(d1, idem, approvalBody);
    return approvalBody;
  }

  const responseBody = createStudentResponseSchema.parse({
    student,
    payment,
    message: enqueueResult.result,
    placement,
    unplaced: groupPlacement.unplaced,
  });

  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function updateBranchStudent(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  studentId: number,
  req: UpdateStudentRequest,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (existing.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const today = todayBusinessDate();

  // D-105: a date of birth that is set may be corrected but not removed.
  if (req.dob === null && existing.dob !== null) {
    throw new AppError('VALIDATION', { fields: { dob: 'Enter the date of birth.' } });
  }
  if (typeof req.dob === 'string') {
    validateCalendarDate(req.dob, 'dob', { maxToday: today, label: 'Date of birth' });
  }

  const targetCategory = (req.category ?? existing.category) as StudentCategory;
  const isMovingToLearning = req.category === 'learning' && existing.category !== 'learning';

  if (
    !isMovingToLearning &&
    needsAppNo(
      { category: targetCategory, licence_app_no: existing.licence_app_no },
      {
        licence_app_no: req.licence_app_no,
        learners_passed_on:
          req.learners_passed_on !== undefined &&
          req.learners_passed_on !== existing.learners_passed_on
            ? req.learners_passed_on
            : undefined,
        stage:
          req.stage !== undefined && req.stage !== existing.stage ? req.stage : undefined,
      },
    )
  ) {
    throw new AppError('APP_NO_REQUIRED');
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};

  let nextName = existing.name;
  if (req.name !== undefined && req.name !== existing.name) {
    before.name = existing.name;
    after.name = req.name;
    nextName = req.name;
  }

  let nextWhatsapp = existing.whatsapp;
  let nextWaInvalid = existing.wa_invalid;
  if (req.whatsapp !== undefined) {
    const cleaned = normalizeRequiredPhone(req.whatsapp, 'whatsapp');
    if (cleaned !== existing.whatsapp) {
      if (!req.confirm?.includes('DUPLICATE_PHONE')) {
        const dupes = await findActiveDuplicatePhones(db, cleaned, studentId);
        if (dupes.length > 0) {
          throw new AppError('CONFIRM_REQUIRED', {
            confirm: [
              {
                code: 'DUPLICATE_PHONE',
                message: `Another active student already uses ${cleaned}.`,
                data: { students: dupes },
              },
            ],
          });
        }
      }
      before.whatsapp = existing.whatsapp;
      after.whatsapp = cleaned;
      nextWhatsapp = cleaned;
      nextWaInvalid = 0;
    }
  }

  let nextAltPhone = existing.alt_phone;
  if (req.alt_phone !== undefined) {
    const cleanedAlt = normalizeOptionalPhone(req.alt_phone, 'alt_phone');
    if (cleanedAlt !== existing.alt_phone) {
      before.alt_phone = existing.alt_phone;
      after.alt_phone = cleanedAlt;
      nextAltPhone = cleanedAlt;
    }
  }

  let nextGender = existing.gender;
  if (req.gender !== undefined && req.gender !== existing.gender) {
    before.gender = existing.gender;
    after.gender = req.gender;
    nextGender = req.gender;
  }

  let nextDob = existing.dob;
  if (req.dob !== undefined && req.dob !== existing.dob) {
    before.dob = existing.dob;
    after.dob = req.dob;
    nextDob = req.dob;
  }

  let nextAddress = existing.address;
  if (req.address !== undefined) {
    const normalizedAddress = req.address?.trim() ? req.address.trim() : null;
    if (normalizedAddress !== existing.address) {
      before.address = existing.address;
      after.address = normalizedAddress;
      nextAddress = normalizedAddress;
    }
  }

  const settings = await getBranchSettings(db);
  let nextLicenceClass = existing.licence_class;
  if (req.licence_class !== undefined || (req.category !== undefined && req.category !== existing.category)) {
    const candidateClass = req.licence_class ?? existing.licence_class;
    const cls = settings.licence_classes.find((item) => item.code === candidateClass);
    if (!cls || !isCategoryOffered(cls, targetCategory)) {
      throw new AppError('VALIDATION', {
        fields: { licence_class: 'Choose an active licence class offered for this student type.' },
      });
    }
    if (req.licence_class !== undefined && req.licence_class !== existing.licence_class) {
      before.licence_class = existing.licence_class;
      after.licence_class = req.licence_class;
      nextLicenceClass = req.licence_class;
    }
  }

  let nextAppNo = existing.licence_app_no;
  if (req.licence_app_no !== undefined) {
    const normalizedAppNo = req.licence_app_no?.trim() ? req.licence_app_no.trim() : null;
    if (normalizedAppNo !== existing.licence_app_no) {
      before.licence_app_no = existing.licence_app_no;
      after.licence_app_no = normalizedAppNo;
      nextAppNo = normalizedAppNo;
    }
  }

  let nextLicenceNo = existing.licence_no;
  if (req.licence_no !== undefined && req.licence_no !== existing.licence_no) {
    before.licence_no = existing.licence_no;
    after.licence_no = req.licence_no;
    nextLicenceNo = req.licence_no;
  }

  let nextLicenceIssuedOn = existing.licence_issued_on;
  if (req.licence_issued_on !== undefined && req.licence_issued_on !== existing.licence_issued_on) {
    if (req.licence_issued_on !== null) {
      validateCalendarDate(req.licence_issued_on, 'licence_issued_on', {
        maxToday: today,
        minDate: existing.enrol_date,
        label: 'Licence issue date',
      });
    }
    before.licence_issued_on = existing.licence_issued_on;
    after.licence_issued_on = req.licence_issued_on;
    nextLicenceIssuedOn = req.licence_issued_on;
  }

  let nextCategory = existing.category as StudentCategory;
  let nextTotalClasses = existing.total_classes;
  let nextGroundTotal = existing.ground_total;
  let nextHoursPerClass = existing.hours_per_class;
  let nextStage = existing.stage as StudentStage;
  let nextLearnersTestDate = existing.learners_test_date;
  let nextLearnersPassedOn = existing.learners_passed_on;
  let nextTestDate = existing.test_date;

  if (req.category !== undefined && req.category !== existing.category) {
    const fromCategory = existing.category as StudentCategory;
    if (categoryHasClasses(fromCategory) && !categoryHasClasses(req.category)) {
      if (existing.completed_classes > 0) {
        throw new AppError('HAS_CLASSES');
      }
      nextTotalClasses = 0;
      nextGroundTotal = 0;
      nextHoursPerClass = 0;
    } else if (!categoryHasClasses(fromCategory) && categoryHasClasses(req.category)) {
      // BR-STU-09 (D-147): the branch defaults, as for a new student.
      nextGroundTotal = settings.class_defaults.ground_classes;
      nextTotalClasses = settings.class_defaults.road_classes + nextGroundTotal;
      nextHoursPerClass = settings.class_defaults.hours_per_class;
    }

    if (categoryHasLicence(fromCategory) && !categoryHasLicence(req.category)) {
      nextStage = 'enrolled';
      nextLearnersTestDate = null;
      nextLearnersPassedOn = null;
      nextTestDate = null;
    }

    before.category = fromCategory;
    after.category = req.category;
    nextCategory = req.category;
  }

  if (
    req.learners_passed_on !== undefined &&
    !isMovingToLearning &&
    req.learners_passed_on !== existing.learners_passed_on
  ) {
    if (req.learners_passed_on !== null) {
      if (!categoryHasLicence(nextCategory)) {
        throw new AppError('VALIDATION', {
          fields: { learners_passed_on: 'Learning students do not take the learner test.' },
        });
      }
      validateCalendarDate(req.learners_passed_on, 'learners_passed_on', {
        maxToday: today,
        minDate: existing.enrol_date,
        label: "Learner's pass date",
      });
    }
    before.learners_passed_on = existing.learners_passed_on;
    after.learners_passed_on = req.learners_passed_on;
    nextLearnersPassedOn = req.learners_passed_on;
    if (req.learners_passed_on === null && nextStage === 'learners_passed' && !req.stage) {
      nextStage = 'enrolled';
    }
  }

  if (req.stage !== undefined && !isMovingToLearning && req.stage !== nextStage) {
    if (!categoryHasLicence(nextCategory) && req.stage !== 'enrolled') {
      throw new AppError('VALIDATION', {
        fields: { stage: 'Learning students stay at enrolled.' },
      });
    }
    before.stage = existing.stage;
    after.stage = req.stage;
    nextStage = req.stage;
    if (req.stage === 'licence_issued' && nextLicenceIssuedOn === null) {
      nextLicenceIssuedOn = today;
      after.licence_issued_on = nextLicenceIssuedOn;
    }
  }

  let nextNotes = existing.notes;
  if (req.notes !== undefined) {
    const normalizedNotes = req.notes?.trim() ? req.notes.trim() : null;
    if (normalizedNotes !== existing.notes) {
      before.notes = existing.notes;
      after.notes = normalizedNotes;
      nextNotes = normalizedNotes;
    }
  }

  let nextWaBlocked = existing.wa_blocked;
  let cancelPendingOutbox = false;
  if (req.wa_blocked !== undefined) {
    const desiredBlocked = req.wa_blocked ? 1 : 0;
    if (desiredBlocked !== existing.wa_blocked) {
      before.wa_blocked = existing.wa_blocked === 1;
      after.wa_blocked = desiredBlocked === 1;
      nextWaBlocked = desiredBlocked;
      if (desiredBlocked === 1) {
        cancelPendingOutbox = true;
      }
    }
  }

  let nextTotalFeePaise = existing.total_fee_paise;
  if (req.total_fee_paise !== undefined) {
    if (!req.fee_change_reason) {
      throw new AppError('VALIDATION', {
        fields: { fee_change_reason: 'Enter a reason of at least 5 characters.' },
      });
    }
    if (req.total_fee_paise < existing.paid_paise) {
      throw new AppError('FEE_BELOW_PAID');
    }
    if (req.total_fee_paise !== existing.total_fee_paise) {
      before.total_fee_paise = existing.total_fee_paise;
      after.total_fee_paise = req.total_fee_paise;
      after.fee_change_reason = req.fee_change_reason;
      nextTotalFeePaise = req.total_fee_paise;
    }
  }

  // BR-CLS-06 (D-147): total_classes counts both kinds; ground_total is the ground part.
  if (req.total_classes !== undefined || req.ground_total !== undefined) {
    if (!categoryHasClasses(nextCategory)) {
      throw new AppError('NOT_A_LEARNING_STUDENT');
    }
    if (!req.classes_change_reason) {
      throw new AppError('VALIDATION', {
        fields: { classes_change_reason: 'Enter a reason of at least 5 characters.' },
      });
    }
    const wantTotal = req.total_classes ?? nextTotalClasses;
    const wantGround = req.ground_total ?? nextGroundTotal;
    const groundDone = existing.ground_completed;
    const roadDone = existing.completed_classes - existing.ground_completed;
    if (
      wantTotal < existing.completed_classes ||
      wantGround > wantTotal ||
      wantGround < groundDone ||
      wantTotal - wantGround < roadDone
    ) {
      throw new AppError('CLASS_COUNT_OUT_OF_RANGE');
    }
    if (wantTotal !== nextTotalClasses || wantGround !== nextGroundTotal) {
      before.total_classes = existing.total_classes;
      before.ground_total = existing.ground_total;
      after.total_classes = wantTotal;
      after.ground_total = wantGround;
      after.classes_change_reason = req.classes_change_reason;
      nextTotalClasses = wantTotal;
      nextGroundTotal = wantGround;
    }
  }

  const at = nowISO();
  const auditAction =
    req.category !== undefined && req.category !== existing.category
      ? 'student.category_change'
      : req.total_fee_paise !== undefined && req.total_fee_paise !== existing.total_fee_paise
        ? 'student.fee_change'
        : nextTotalClasses !== existing.total_classes || nextGroundTotal !== existing.ground_total
          ? 'student.classes_total_change'
          : req.stage !== undefined && req.stage !== existing.stage
            ? 'student.stage'
            : 'student.update';

  const batchOps = [
    db
      .update(students)
      .set({
        name: nextName,
        whatsapp: nextWhatsapp,
        alt_phone: nextAltPhone,
        gender: nextGender,
        dob: nextDob,
        address: nextAddress,
        licence_class: nextLicenceClass,
        licence_app_no: nextAppNo,
        licence_no: nextLicenceNo,
        licence_issued_on: nextLicenceIssuedOn,
        category: nextCategory,
        total_classes: nextTotalClasses,
        ground_total: nextGroundTotal,
        hours_per_class: nextHoursPerClass,
        stage: nextStage,
        learners_test_date: nextLearnersTestDate,
        learners_passed_on: nextLearnersPassedOn,
        test_date: nextTestDate,
        notes: nextNotes,
        wa_blocked: nextWaBlocked,
        wa_invalid: nextWaInvalid,
        total_fee_paise: nextTotalFeePaise,
        updated_at: at,
      })
      .where(eq(students.id, studentId)),
    ...(cancelPendingOutbox
      ? [
          db
            .update(waOutbox)
            .set({ status: 'cancelled' })
            .where(and(eq(waOutbox.student_id, studentId), eq(waOutbox.status, 'pending'))),
          db
            .update(groupMembers)
            .set({ add_queued_at: null })
            .where(and(eq(groupMembers.student_id, studentId), isNotNull(groupMembers.add_queued_at))),
        ]
      : []),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: auditAction,
      entity: 'students',
      entityId: studentId,
      studentId,
      summary:
        auditAction === 'student.stage'
          ? `${actor.name} set the stage of ${nextName} (${existing.code}) to ${STAGE_LABELS[nextStage]}`
          : `Updated student ${nextName} (${existing.code})`,
      before: Object.keys(before).length > 0 ? before : null,
      after: Object.keys(after).length > 0 ? after : null,
      client,
      at,
    }),
  ];

  await db.batch(batchOps as [typeof batchOps[0], ...typeof batchOps]);

  const updated = await findStudentJoinedById(db, studentId);
  if (!updated) {
    throw new AppError('INTERNAL');
  }

  // BR-STU-07, BR-GRP-17, D-129: a gender edit of a member of a group of the other gender is saved, and the
  // answer says so. No group is changed here: the screen asks "Move to {suggested}?" and calls EP-GRP-05.
  let groupMismatch: GroupMismatch | null = null;
  if (
    req.gender != null &&
    req.gender !== existing.gender &&
    updated.group_id !== null &&
    updated.group_name !== null &&
    updated.group_gender !== req.gender
  ) {
    const suggested = await findActiveMatchingGroupForEnrolment(d1, req.gender, existing.enrol_date);
    groupMismatch = {
      current: { id: updated.group_id, name: updated.group_name },
      suggested: suggested ? { id: suggested.id, name: suggested.name } : null,
    };
  }
  return { student: toStudent(updated), group_mismatch: groupMismatch };
}

export async function archiveBranchStudent(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  studentId: number,
  req: ArchiveStudentRequest,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  const at = nowISO();
  await db.batch([
    db
      .update(students)
      .set({
        status: 'archived',
        archived_at: at,
        archived_reason: req.reason,
        updated_at: at,
      })
      .where(eq(students.id, studentId)),
    db
      .update(waOutbox)
      .set({ status: 'cancelled' })
      .where(and(eq(waOutbox.student_id, studentId), eq(waOutbox.status, 'pending'))),
    db
      .update(groupMembers)
      .set({ add_queued_at: null })
      .where(and(eq(groupMembers.student_id, studentId), isNotNull(groupMembers.add_queued_at))),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'student.archive',
      entity: 'students',
      entityId: studentId,
      studentId,
      summary: `Archived ${existing.name} (${existing.code}): ${req.reason}`,
      before: { status: existing.status },
      after: { status: 'archived', archived_reason: req.reason },
      client,
      at,
    }),
  ]);

  const updated = await findStudentJoinedById(db, studentId);
  if (!updated) throw new AppError('INTERNAL');
  return { student: toStudent(updated) };
}

export async function restoreBranchStudent(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  studentId: number,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  const at = nowISO();
  await db.batch([
    db
      .update(students)
      .set({
        status: 'active',
        archived_at: null,
        archived_reason: null,
        updated_at: at,
      })
      .where(eq(students.id, studentId)),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'student.restore',
      entity: 'students',
      entityId: studentId,
      studentId,
      summary: `Restored ${existing.name} (${existing.code})`,
      before: { status: existing.status },
      after: { status: 'active' },
      client,
      at,
    }),
  ]);

  const updated = await findStudentJoinedById(db, studentId);
  if (!updated) throw new AppError('INTERNAL');
  return { student: toStudent(updated) };
}

export async function setBranchTestDates(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: TestDateRequest,
) {
  if (req.test_date !== null) {
    validateCalendarDate(req.test_date, 'test_date', { label: 'Test date' });
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const rows = await findStudentsRawByIds(db, uniqueIds);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const skipped: {
    student: { id: number; code: string; name: string; whatsapp: string };
    reason: 'archived' | 'no_licence' | 'no_app_no';
  }[] = [];
  const eligible: typeof rows = [];

  for (const id of uniqueIds) {
    const s = byId.get(id);
    if (!s) continue;
    const ref = toStudentRef(s);
    if (s.status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    const category = s.category as StudentCategory;
    if (!categoryHasLicence(category)) {
      skipped.push({ student: ref, reason: 'no_licence' });
      continue;
    }
    if (
      needsAppNo(
        { category, licence_app_no: s.licence_app_no },
        { test_date: req.test_date },
      )
    ) {
      skipped.push({ student: ref, reason: 'no_app_no' });
      continue;
    }
    if (req.test_date !== null && req.test_date < s.enrol_date) {
      throw new AppError('VALIDATION', {
        fields: { test_date: `Test date cannot be before enrolment date (${s.enrol_date}).` },
      });
    }
    eligible.push(s);
  }

  if (req.test_date !== null && !req.confirm?.includes('TEST_BEFORE_30_DAYS')) {
    const needsWarning = eligible.filter(
      (s) => !s.learners_passed_on || req.test_date! < addDays(s.learners_passed_on, 30),
    );
    if (needsWarning.length > 0) {
      throw new AppError('CONFIRM_REQUIRED', {
        confirm: [
          {
            code: 'TEST_BEFORE_30_DAYS',
            message:
              'One or more students have no learner pass date or are within 30 days of passing.',
            data: { count: needsWarning.length },
          },
        ],
      });
    }
  }

  const at = nowISO();
  const batchOps = [];
  for (const s of eligible) {
    let nextStage = s.stage as StudentStage;
    if (req.test_date !== null) {
      if (
        nextStage === 'enrolled' ||
        nextStage === 'learners_applied' ||
        nextStage === 'learners_passed' ||
        nextStage === 'test_failed'
      ) {
        nextStage = 'test_scheduled';
      }
    } else if (nextStage === 'test_scheduled') {
      nextStage = s.learners_passed_on ? 'learners_passed' : 'enrolled';
    }

    batchOps.push(
      db
        .update(students)
        .set({ test_date: req.test_date, stage: nextStage, updated_at: at })
        .where(eq(students.id, s.id)),
      insertBranchAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'student.test_date',
        entity: 'students',
        entityId: s.id,
        studentId: s.id,
        summary: req.test_date
          ? `Set test date to ${req.test_date} for ${s.name}`
          : `Cleared test date for ${s.name}`,
        before: { test_date: s.test_date, stage: s.stage },
        after: { test_date: req.test_date, stage: nextStage },
        client,
        at,
      }),
    );
  }

  const responseBody = { updated: eligible.length, skipped };
  if (idem) {
    batchOps.push(buildIdempotencyInsertQuery(db, idem, actor.id, responseBody, 200, null, at));
  }
  if (batchOps.length > 0) {
    await db.batch(batchOps as [typeof batchOps[0], ...typeof batchOps]);
  }
  return responseBody;
}

export async function setBranchLearnersTestDates(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: LearnersTestDateRequest,
) {
  if (req.learners_test_date !== null) {
    validateCalendarDate(req.learners_test_date, 'learners_test_date', {
      label: "Learner's test date",
    });
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const rows = await findStudentsRawByIds(db, uniqueIds);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const skipped: {
    student: { id: number; code: string; name: string; whatsapp: string };
    reason: 'archived' | 'no_licence' | 'no_app_no';
  }[] = [];
  const eligible: typeof rows = [];

  for (const id of uniqueIds) {
    const s = byId.get(id);
    if (!s) continue;
    const ref = toStudentRef(s);
    if (s.status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    const category = s.category as StudentCategory;
    if (!categoryHasLicence(category)) {
      skipped.push({ student: ref, reason: 'no_licence' });
      continue;
    }
    if (
      needsAppNo(
        { category, licence_app_no: s.licence_app_no },
        { learners_test_date: req.learners_test_date },
      )
    ) {
      skipped.push({ student: ref, reason: 'no_app_no' });
      continue;
    }
    if (req.learners_test_date !== null && req.learners_test_date < s.enrol_date) {
      throw new AppError('VALIDATION', {
        fields: {
          learners_test_date: `Learner's test date cannot be before enrolment date (${s.enrol_date}).`,
        },
      });
    }
    eligible.push(s);
  }

  const at = nowISO();
  const batchOps = [];
  for (const s of eligible) {
    let nextStage = s.stage as StudentStage;
    if (req.learners_test_date !== null && nextStage === 'enrolled') {
      nextStage = 'learners_applied';
    } else if (req.learners_test_date === null && nextStage === 'learners_applied') {
      nextStage = 'enrolled';
    }

    batchOps.push(
      db
        .update(students)
        .set({
          learners_test_date: req.learners_test_date,
          stage: nextStage,
          updated_at: at,
        })
        .where(eq(students.id, s.id)),
      insertBranchAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'student.learners_test_date',
        entity: 'students',
        entityId: s.id,
        studentId: s.id,
        summary: req.learners_test_date
          ? `Set learner's test date to ${req.learners_test_date} for ${s.name}`
          : `Cleared learner's test date for ${s.name}`,
        before: { learners_test_date: s.learners_test_date, stage: s.stage },
        after: { learners_test_date: req.learners_test_date, stage: nextStage },
        client,
        at,
      }),
    );
  }

  const responseBody = { updated: eligible.length, skipped };
  if (idem) {
    batchOps.push(buildIdempotencyInsertQuery(db, idem, actor.id, responseBody, 200, null, at));
  }
  if (batchOps.length > 0) {
    await db.batch(batchOps as [typeof batchOps[0], ...typeof batchOps]);
  }
  return responseBody;
}

export async function getBranchStudentHistory(
  db: BranchDb,
  studentId: number,
  rawLimit: string | undefined,
  rawCursor: string | undefined,
) {
  const existing = await findStudentJoinedById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  let limit = 50;
  if (rawLimit !== undefined) {
    if (!/^[1-9]\d*$/.test(rawLimit) || Number(rawLimit) > 200) {
      throw new AppError('VALIDATION', { fields: { limit: 'Invalid limit' } });
    }
    limit = Number(rawLimit);
  }
  let cursorId: number | null = null;
  if (rawCursor !== undefined) {
    if (!/^[1-9]\d*$/.test(rawCursor)) {
      throw new AppError('VALIDATION', { fields: { cursor: 'Invalid cursor' } });
    }
    cursorId = Number(rawCursor);
  }

  const result = await listStudentHistory(db, studentId, limit, cursorId);
  const studentRef = toStudentRef(existing);
  const items = result.rows.map((row) => toPublicAuditEntry(row, studentRef));
  const last = items[items.length - 1];
  return {
    items,
    next_cursor: result.hasMore && last ? String(last.id) : null,
  };
}

export async function getBranchPastFolders(db: BranchDb) {
  const rows = await listPastFolders(db);
  const items = rows.map((row) => ({
    instructor:
      row.instructor_staff_id === null
        ? null
        : { id: row.instructor_staff_id, name: row.instructor_name ?? '' },
    count: Number(row.count),
  }));
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return { items, total };
}

export async function setBranchStudentDiscount(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: DiscountRequest,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (existing.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const feeBefore = feeBeforeDiscount(existing.total_fee_paise, existing.discount_paise);
  if (exceedsPaise(req.discount_paise, feeBefore)) {
    throw new AppError('VALIDATION', {
      fields: { discount_paise: `Enter a discount from ₹0 up to ${formatINR(feeBefore)}.` },
    });
  }
  const newFee = feeAfterDiscount(feeBefore, req.discount_paise);
  if (exceedsPaise(existing.paid_paise, newFee)) {
    throw new AppError('FEE_BELOW_PAID');
  }

  const nextReason = req.discount_paise > 0 ? (req.reason?.trim() ?? null) : null;
  const at = nowISO();

  await db.batch([
    db
      .update(students)
      .set({
        total_fee_paise: newFee,
        discount_paise: req.discount_paise,
        discount_reason: nextReason,
        updated_at: at,
      })
      .where(eq(students.id, studentId)),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'student.discount',
      entity: 'students',
      entityId: studentId,
      studentId,
      summary:
        req.discount_paise > 0
          ? `Gave ${existing.name} a discount of ${formatINR(req.discount_paise)}`
          : `Removed the discount of ${existing.name}`,
      before: {
        discount_paise: existing.discount_paise,
        total_fee_paise: existing.total_fee_paise,
      },
      after: {
        discount_paise: req.discount_paise,
        discount_reason: nextReason,
        total_fee_paise: newFee,
      },
      client,
      at,
    }),
    ...(idem ? [buildIdempotencyInsertQuery(db, idem, actor.id, null, 200, null, at)] : []),
  ]);

  const updated = await findStudentJoinedById(db, studentId);
  if (!updated) throw new AppError('INTERNAL');
  const responseBody = { student: toStudent(updated) };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function setInstructorStudentStage(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  studentId: number,
  req: InstructorStageRequest,
) {
  const existing = await findStudentJoinedById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  // BR-STU-17 (D-136): any instructor of the branch, for a current student; past or archived is FORBIDDEN.
  assertInstructorReach(actor, existing);
  const category = existing.category as StudentCategory;
  if (!categoryHasLicence(category)) {
    throw new AppError('VALIDATION', {
      fields: { stage: 'Learning students do not have licence stages.' },
    });
  }

  const today = todayBusinessDate();
  if (req.stage === 'learners_passed' && !req.passed_on) {
    throw new AppError('VALIDATION', {
      fields: { passed_on: "Enter the learner's pass date." },
    });
  }
  if (req.passed_on !== undefined) {
    validateCalendarDate(req.passed_on, 'passed_on', {
      maxToday: today,
      minDate: existing.enrol_date,
      label: "Learner's pass date",
    });
  }
  if (req.test_date !== undefined) {
    validateCalendarDate(req.test_date, 'test_date', {
      minDate: existing.enrol_date,
      label: 'Driving test date',
    });
  }
  if (req.licence_issued_on !== undefined) {
    validateCalendarDate(req.licence_issued_on, 'licence_issued_on', {
      maxToday: today,
      minDate: existing.enrol_date,
      label: 'Licence issue date',
    });
  }

  if (
    needsAppNo(
      { category, licence_app_no: existing.licence_app_no },
      {
        stage: req.stage,
        learners_passed_on: req.passed_on,
        test_date: req.test_date,
      },
    )
  ) {
    throw new AppError('APP_NO_REQUIRED');
  }

  const effectivePassedOn = req.passed_on ?? existing.learners_passed_on;
  if (req.test_date !== undefined) {
    if (effectivePassedOn && req.test_date < effectivePassedOn) {
      throw new AppError('VALIDATION', {
        fields: { test_date: "Driving test date cannot be before learner's pass date." },
      });
    }
    if (
      (!effectivePassedOn || diffDays(effectivePassedOn, req.test_date) < 30) &&
      !req.confirm?.includes('TEST_BEFORE_30_DAYS')
    ) {
      throw new AppError('CONFIRM_REQUIRED', {
        confirm: [
          {
            code: 'TEST_BEFORE_30_DAYS',
            message: effectivePassedOn
              ? `Test date is less than 30 days after learner's pass date (${effectivePassedOn}).`
              : "Driving test date is set without a learner's test pass date.",
          },
        ],
      });
    }
  }

  const nextLearnersPassedOn =
    req.passed_on !== undefined ? req.passed_on : existing.learners_passed_on;
  const nextTestDate = req.test_date !== undefined ? req.test_date : existing.test_date;
  const nextLicenceNo =
    req.licence_no !== undefined
      ? req.licence_no.trim() || null
      : existing.licence_no;
  const nextLicenceIssuedOn =
    req.stage === 'licence_issued'
      ? req.licence_issued_on ?? existing.licence_issued_on ?? today
      : req.licence_issued_on !== undefined
        ? req.licence_issued_on
        : existing.licence_issued_on;

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  if (req.stage !== existing.stage) {
    before.stage = existing.stage;
    after.stage = req.stage;
  }
  if (nextLearnersPassedOn !== existing.learners_passed_on) {
    before.learners_passed_on = existing.learners_passed_on;
    after.learners_passed_on = nextLearnersPassedOn;
  }
  if (nextTestDate !== existing.test_date) {
    before.test_date = existing.test_date;
    after.test_date = nextTestDate;
  }
  if (nextLicenceNo !== existing.licence_no) {
    before.licence_no = existing.licence_no;
    after.licence_no = nextLicenceNo;
  }
  if (nextLicenceIssuedOn !== existing.licence_issued_on) {
    before.licence_issued_on = existing.licence_issued_on;
    after.licence_issued_on = nextLicenceIssuedOn;
  }

  const at = nowISO();
  await db.batch([
    db
      .update(students)
      .set({
        stage: req.stage,
        learners_passed_on: nextLearnersPassedOn,
        test_date: nextTestDate,
        licence_no: nextLicenceNo,
        licence_issued_on: nextLicenceIssuedOn,
        updated_at: at,
      })
      .where(eq(students.id, studentId)),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'student.stage',
      entity: 'students',
      entityId: studentId,
      studentId,
      summary: `${actor.name} set the stage of ${existing.name} (${existing.code}) to ${STAGE_LABELS[req.stage]}`,
      before: Object.keys(before).length > 0 ? before : null,
      after: Object.keys(after).length > 0 ? after : null,
      client,
      at,
    }),
  ]);

  const updated = await findStudentJoinedById(db, studentId);
  if (!updated) throw new AppError('INTERNAL');
  const settings = await getBranchSettings(db);
  const extraClassFeePaise = extraClassFeeForCategory(
    settings.licence_classes,
    updated.licence_class,
    updated.category as StudentCategory,
  );
  const studentLite = toStudentLite(updated, extraClassFeePaise);
  const past = computePastFlag(updated);

  return instructorStageResponseSchema.parse({
    student: studentLite,
    past,
  });
}

// EP-STU-07: POST /api/students/learners-passed (Idem)
export async function markBranchLearnersPassed(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: LearnersPassedRequest,
) {
  const today = todayBusinessDate();
  validateCalendarDate(req.passed_on, 'passed_on', {
    maxToday: today,
    label: "Learner's pass date",
  });

  const uniqueIds = Array.from(new Set(req.student_ids));
  const studentRows = await findStudentsRawByIds(db, uniqueIds);
  const byId = new Map(studentRows.map((r) => [r.id, r]));

  const skipped: Array<{
    student: { id: number; code: string; name: string; whatsapp: string };
    reason: 'already_passed' | 'archived' | 'no_licence' | 'no_app_no';
  }> = [];
  const eligible: typeof studentRows = [];

  for (const sid of uniqueIds) {
    const s = byId.get(sid);
    if (!s) continue;
    const ref = toStudentRef(s);
    if (s.status === 'archived') {
      skipped.push({ student: ref, reason: 'archived' });
      continue;
    }
    const category = s.category as StudentCategory;
    if (!categoryHasLicence(category)) {
      skipped.push({ student: ref, reason: 'no_licence' });
      continue;
    }
    if (s.learners_passed_on !== null) {
      skipped.push({ student: ref, reason: 'already_passed' });
      continue;
    }
    if (!s.licence_app_no || !s.licence_app_no.trim()) {
      skipped.push({ student: ref, reason: 'no_app_no' });
      continue;
    }
    if (req.passed_on < s.enrol_date) {
      throw new AppError('VALIDATION', {
        fields: {
          passed_on: `Learner's pass date cannot be before enrolment date (${s.enrol_date}).`,
        },
      });
    }
    eligible.push(s);
  }

  const at = nowISO();
  const updateStmts: D1PreparedStatement[] = [];

  for (const s of eligible) {
    const nextStage =
      s.stage === 'enrolled' || s.stage === 'learners_applied' ? 'learners_passed' : s.stage;
    updateStmts.push(
      d1
        .prepare(
          `UPDATE students
              SET learners_passed_on = ?1,
                  stage = ?2,
                  updated_at = ?3
            WHERE id = ?4`,
        )
        .bind(req.passed_on, nextStage, at, s.id),
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'student.learners_passed', 'students', ?5, ?5, ?6, ?7, ?8, ?9)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          s.id,
          `Marked learner's test passed (${req.passed_on}) for ${s.name}`,
          JSON.stringify({ learners_passed_on: s.learners_passed_on, stage: s.stage }),
          JSON.stringify({ learners_passed_on: req.passed_on, stage: nextStage }),
          client,
        ),
    );
  }

  if (idem) {
    updateStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, null, at));
  }
  if (updateStmts.length > 0) {
    await d1.batch(updateStmts);
  }

  const responseBody = learnersPassedResponseSchema.parse({
    updated: eligible.length,
    skipped,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}
