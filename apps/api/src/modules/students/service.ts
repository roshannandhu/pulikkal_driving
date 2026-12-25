import { addDays, isValidCalendarDate } from '@pulikkal/shared/dates';
import { exceedsPaise, feeAfterDiscount, feeBeforeDiscount, formatINR } from '@pulikkal/shared/money';
import { cleanIndianPhone, isValidIndianPhone } from '@pulikkal/shared/phone';
import {
  canAddCategory,
  categoryHasClasses,
  categoryHasLicence,
  isCategoryOffered,
  isPastStudent,
  needsAppNo,
  standardFeePaise,
} from '@pulikkal/shared/student-rules';
import {
  learnersPassedResponseSchema,
  passedGroupsResponseSchema,
} from '@pulikkal/shared/schemas/students';
import type {
  ArchiveStudentRequest,
  ClientKind,
  CreateStudentRequest,
  DiscountRequest,
  EnrolRequest,
  GroupStep,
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
import { and, eq } from 'drizzle-orm';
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
import { findStaffPermissionRow } from '../classes/queries';
import {
  incrementSenderAddsToday,
  isGroupUsableStatus,
  loadSenderDirectAddContext,
  prepareBringMemberIntoGroup,
  type GroupRawRow,
} from '../groups/placement';
import { getBranchSettings } from '../settings/service';
import {
  toPublicAuditEntry,
  toPublicPayment,
  toSearchResultItem,
  toStudent,
  toStudentLite,
  toStudentRef,
  toStudentRow,
} from './mappers';
import {
  extraClassFeeForCategory,
  findActiveDuplicatePhones,
  findInstructorStaffById,
  findStudentJoinedById,
  findStudentRawById,
  findStudentsRawByIds,
  listInstructorStudents,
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

function normalizeRequiredPhone(raw: string, field = 'whatsapp'): string {
  const cleaned = cleanIndianPhone(raw);
  if (!isValidIndianPhone(cleaned)) {
    throw new AppError('VALIDATION', {
      fields: { [field]: 'Enter a valid 10-digit Indian mobile number.' },
    });
  }
  return cleaned;
}

function normalizeOptionalPhone(raw: string | null | undefined, field: string): string | null {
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
    if (actor.staff_id === null) return { items: [] };
    const rows = await searchStudents(db, query.q, actor.staff_id);
    return { items: rows.map(toSearchResultItem) };
  }
  const rows = await searchStudents(db, query.q, null);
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
      listInstructorStudents(db, actor.staff_id, query.q, limit, offset),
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

  const result = await listStaffStudents(db, query, limit, offset);
  const items = result.rows.map(toStudentRow);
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
    if (
      actor.staff_id === null ||
      row.status !== 'active' ||
      row.instructor_staff_id !== actor.staff_id ||
      !categoryHasClasses(student.category) ||
      student.past
    ) {
      throw new AppError('FORBIDDEN');
    }
    const settings = await getBranchSettings(db);
    return {
      student: toStudentLite(
        row,
        extraClassFeeForCategory(settings.licence_classes, row.licence_class, student.category),
      ),
    };
  }

  return { student };
}

export async function createBranchStudent(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  req: CreateStudentRequest,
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

  const takesClasses = categoryHasClasses(req.category);
  let instructorId: number | null = req.instructor_staff_id ?? null;
  if (instructorId !== null) {
    if (!takesClasses) {
      throw new AppError('VALIDATION', {
        fields: { instructor_staff_id: 'Licence Only students cannot have an instructor.' },
      });
    }
    const inst = await findInstructorStaffById(db, instructorId);
    if (!inst || inst.active !== 1 || inst.is_instructor !== 1) {
      throw new AppError('VALIDATION', {
        fields: { instructor_staff_id: 'Choose an active instructor.' },
      });
    }
  } else {
    instructorId = null;
  }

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
  const totalClasses = takesClasses ? settings.class_defaults.total_classes : 0;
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
          created_at, created_by, created_by_name
        )
        SELECT
          ?1,
          printf('%s-%05d', ?2, (SELECT value FROM counters WHERE name = 'student')),
          ?3, ?4, ?5, ?6, ?7, ?8, ?9,
          ?10, ?11, 'enrolled', ?12, ?13,
          ?14, ?15, ?16,
          ?17, ?18, ?19,
          ?20, ?21, ?22`,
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
        instructorId,
        totalFeePaise,
        discount,
        discountReason,
        totalClasses,
        hoursPerClass,
        notes,
        at,
        actor.id,
        actor.name,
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

  statements.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'student.create', 'students', s.id, s.id,
          ?5, NULL, ?6, ?7
        FROM students s WHERE s.uid = ?8`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        `Added student ${req.name}`,
        JSON.stringify({
          category: req.category,
          licence_class: req.licence_class,
          total_fee_paise: totalFeePaise,
          ...(discount > 0 ? { discount_paise: discount, discount_reason: discountReason } : {}),
        }),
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

  await d1.batch(statements);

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

  const responseBody = {
    student,
    payment,
    message: enqueueResult.result,
  };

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
  let nextHoursPerClass = existing.hours_per_class;
  let nextInstructorStaffId = existing.instructor_staff_id;
  let nextStage = existing.stage as StudentStage;
  let nextLearnersTestDate = existing.learners_test_date;
  let nextLearnersPassedOn = existing.learners_passed_on;
  let nextTestDate = existing.test_date;
  let clearGroupMembership = false;

  if (req.category !== undefined && req.category !== existing.category) {
    const fromCategory = existing.category as StudentCategory;
    if (categoryHasClasses(fromCategory) && !categoryHasClasses(req.category)) {
      if (existing.completed_classes > 0) {
        throw new AppError('HAS_CLASSES');
      }
      nextTotalClasses = 0;
      nextHoursPerClass = 0;
      nextInstructorStaffId = null;
    } else if (!categoryHasClasses(fromCategory) && categoryHasClasses(req.category)) {
      nextTotalClasses = settings.class_defaults.total_classes;
      nextHoursPerClass = settings.class_defaults.hours_per_class;
    }

    if (categoryHasLicence(fromCategory) && !categoryHasLicence(req.category)) {
      nextStage = 'enrolled';
      nextLearnersTestDate = null;
      nextLearnersPassedOn = null;
      nextTestDate = null;
      clearGroupMembership = true;
    }

    before.category = fromCategory;
    after.category = req.category;
    nextCategory = req.category;
  }

  if (req.instructor_staff_id !== undefined) {
    if (req.instructor_staff_id === null) {
      if (nextInstructorStaffId !== null) {
        before.instructor_staff_id = existing.instructor_staff_id;
        after.instructor_staff_id = null;
        nextInstructorStaffId = null;
      }
    } else {
      if (!categoryHasClasses(nextCategory)) {
        throw new AppError('VALIDATION', {
          fields: { instructor_staff_id: 'Licence Only students cannot have an instructor.' },
        });
      }
      const inst = await findInstructorStaffById(db, req.instructor_staff_id);
      if (!inst || inst.active !== 1 || inst.is_instructor !== 1) {
        throw new AppError('VALIDATION', {
          fields: { instructor_staff_id: 'Choose an active instructor.' },
        });
      }
      if (req.instructor_staff_id !== existing.instructor_staff_id) {
        before.instructor_staff_id = existing.instructor_staff_id;
        after.instructor_staff_id = req.instructor_staff_id;
        nextInstructorStaffId = req.instructor_staff_id;
      }
    }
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

  if (req.total_classes !== undefined) {
    if (!categoryHasClasses(nextCategory)) {
      throw new AppError('NOT_A_LEARNING_STUDENT');
    }
    if (!req.classes_change_reason) {
      throw new AppError('VALIDATION', {
        fields: { classes_change_reason: 'Enter a reason of at least 5 characters.' },
      });
    }
    if (req.total_classes < existing.completed_classes) {
      throw new AppError('CLASS_COUNT_OUT_OF_RANGE');
    }
    if (req.total_classes !== nextTotalClasses) {
      before.total_classes = existing.total_classes;
      after.total_classes = req.total_classes;
      after.classes_change_reason = req.classes_change_reason;
      nextTotalClasses = req.total_classes;
    }
  }

  const at = nowISO();
  const auditAction =
    req.category !== undefined && req.category !== existing.category
      ? 'student.category_change'
      : req.total_fee_paise !== undefined && req.total_fee_paise !== existing.total_fee_paise
        ? 'student.fee_change'
        : req.total_classes !== undefined && req.total_classes !== existing.total_classes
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
        hours_per_class: nextHoursPerClass,
        instructor_staff_id: nextInstructorStaffId,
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
    ...(clearGroupMembership
      ? [db.delete(groupMembers).where(eq(groupMembers.student_id, studentId))]
      : []),
    ...(cancelPendingOutbox
      ? [
          db
            .update(waOutbox)
            .set({ status: 'cancelled' })
            .where(and(eq(waOutbox.student_id, studentId), eq(waOutbox.status, 'pending'))),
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
      summary: `Updated student ${nextName} (${existing.code})`,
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
  return { student: toStudent(updated) };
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
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  studentId: number,
  req: InstructorStageRequest,
) {
  const existing = await findStudentJoinedById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }
  if (actor.staff_id === null || existing.instructor_staff_id !== actor.staff_id) {
    throw new AppError('FORBIDDEN');
  }
  const category = existing.category as StudentCategory;
  if (!categoryHasLicence(category)) {
    throw new AppError('VALIDATION', {
      fields: { stage: 'Learning students do not have licence stages.' },
    });
  }
  if (existing.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const wasPast = isPastStudent({
    category,
    stage: existing.stage as StudentStage,
    classes: categoryHasClasses(category)
      ? { total_classes: existing.total_classes, completed_classes: existing.completed_classes }
      : null,
  });
  if (wasPast) {
    throw new AppError('FORBIDDEN');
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
      summary: `${actor.name} updated stage of ${existing.name} (${existing.code}) to ${req.stage}`,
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
  const past = isPastStudent({
    category: studentLite.category,
    stage: studentLite.stage,
    classes: categoryHasClasses(studentLite.category)
      ? {
          total_classes: studentLite.classes.total_classes,
          completed_classes: studentLite.classes.completed_classes,
        }
      : null,
  });

  let placement: { group: { id: number; name: string }; step: GroupStep } | null = null;
  let unplaced: 'no_group' | 'no_gender' | null = null;

  const isNewlyRecordedPass =
    req.stage === 'learners_passed' && existing.learners_passed_on === null && nextLearnersPassedOn !== null;
  if (isNewlyRecordedPass) {
    const passRes = await placeSingleStudentOnPass({
      db,
      centralD1,
      d1,
      branch,
      student: {
        id: existing.id,
        uid: existing.uid,
        code: existing.code,
        name: existing.name,
        whatsapp: existing.whatsapp,
        gender: existing.gender,
        status: existing.status,
        wa_blocked: existing.wa_blocked,
        wa_invalid: existing.wa_invalid,
      },
      passedOn: nextLearnersPassedOn,
      actor: { id: actor.id, name: actor.name },
      at,
    });
    placement = passRes.placement;
    unplaced = passRes.unplaced;
  }

  return {
    student: studentLite,
    past,
    placement,
    unplaced,
  };
}

export async function enrolInstructorStudent(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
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

  const today = todayBusinessDate();
  validateCalendarDate(req.dob, 'dob', { maxToday: today, label: 'Date of birth' });
  const whatsapp = normalizeRequiredPhone(req.whatsapp, 'whatsapp');

  const settings = await getBranchSettings(db);
  const licenceClassItem = settings.licence_classes.find((c) => c.code === req.licence_class);
  if (!licenceClassItem || !isCategoryOffered(licenceClassItem, req.category)) {
    throw new AppError('VALIDATION', {
      fields: { licence_class: 'Selected licence class is not offered for this type.' },
    });
  }

  const totalFeePaise = standardFeePaise(licenceClassItem, req.category);
  if (req.payment) {
    if (req.payment.amount_paise < 100) {
      throw new AppError('VALIDATION', {
        fields: { 'payment.amount_paise': 'Minimum payment is ₹1.' },
      });
    }
    if (exceedsPaise(req.payment.amount_paise, totalFeePaise)) {
      throw new AppError('AMOUNT_EXCEEDS_BALANCE');
    }
  }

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

  const takesClasses = categoryHasClasses(req.category);
  const instructorId = takesClasses ? actor.staff_id : null;
  const totalClasses = takesClasses ? settings.class_defaults.total_classes : 0;
  const hoursPerClass = takesClasses ? settings.class_defaults.hours_per_class : 0;
  const studentUid = uid();
  const paymentUid = req.payment ? uid() : null;
  const at = nowISO();

  const statements: D1PreparedStatement[] = [
    d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'student'"),
    d1
      .prepare(
        `INSERT INTO students (
          uid, code, category, name, whatsapp, gender, dob,
          licence_class, stage, enrol_date, instructor_staff_id,
          total_fee_paise, discount_paise, discount_reason,
          total_classes, hours_per_class,
          created_at, created_by, created_by_name
        )
        SELECT
          ?1,
          printf('%s-%05d', ?2, (SELECT value FROM counters WHERE name = 'student')),
          ?3, ?4, ?5, ?6, ?7,
          ?8, 'enrolled', ?9, ?10,
          ?11, 0, NULL,
          ?12, ?13,
          ?14, ?15, ?16`,
      )
      .bind(
        studentUid,
        branch.code_prefix,
        req.category,
        req.name.trim(),
        whatsapp,
        req.gender,
        req.dob,
        req.licence_class,
        today,
        instructorId,
        totalFeePaise,
        totalClasses,
        hoursPerClass,
        at,
        actor.id,
        staffRow.name,
      ),
  ];

  if (req.payment && paymentUid) {
    const ref = req.payment.reference?.trim() ? req.payment.reference.trim() : null;
    statements.push(
      d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'receipt'"),
      d1
        .prepare(
          `INSERT INTO payments (
            uid, student_id, kind, receipt_no, amount_paise, method, reference, note,
            paid_on, opening, created_at, created_by, created_by_name, collected_by_staff_id
          )
          SELECT
            ?1,
            (SELECT id FROM students WHERE uid = ?2),
            'payment',
            printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt')),
            ?4, ?5, ?6, NULL, ?7, 0, ?8, ?9, ?10, ?11`,
        )
        .bind(
          paymentUid,
          studentUid,
          branch.code_prefix,
          req.payment.amount_paise,
          req.payment.method,
          ref,
          today,
          at,
          actor.id,
          staffRow.name,
          actor.staff_id,
        ),
    );
  }

  statements.push(
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT
          ?1, ?2, ?3, ?4, 'student.create', 'students', s.id, s.id,
          ?5, NULL, ?6, ?7
        FROM students s WHERE s.uid = ?8`,
      )
      .bind(
        at,
        actor.id,
        staffRow.name,
        actor.role,
        `${staffRow.name} enrolled ${req.name.trim()}`,
        JSON.stringify({
          category: req.category,
          licence_class: req.licence_class,
          total_fee_paise: totalFeePaise,
        }),
        client,
        studentUid,
      ),
  );

  if (req.payment && paymentUid) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          )
          SELECT
            ?1, ?2, ?3, ?4, 'payment.collect', 'payments', p.id, p.student_id,
            printf('%s collected %s (%s) from %s', ?5, ?6, p.receipt_no, ?7),
            NULL,
            json_object('receipt_no', p.receipt_no, 'amount_paise', p.amount_paise, 'method', p.method, 'collected_by_staff_id', ?8),
            ?9
          FROM payments p WHERE p.uid = ?10`,
        )
        .bind(
          at,
          actor.id,
          staffRow.name,
          actor.role,
          staffRow.name,
          formatINR(req.payment.amount_paise),
          req.name.trim(),
          actor.staff_id,
          client,
          paymentUid,
        ),
    );
  }

  let enqueueResult = await (settings.welcome.send_on_enrol
    ? prepareEnqueue({
        d1,
        waSenderId: branch.wa_sender_id,
        kind: 'welcome',
        student: {
          id: null,
          uid: studentUid,
          name: req.name.trim(),
          code: CODE_TOKEN,
          whatsapp,
          wa_blocked: false,
          wa_invalid: false,
        },
        values: {
          student_name: req.name.trim(),
          student_code: CODE_TOKEN,
          branch_name: settings.profile.name,
          branch_phone: settings.profile.phone,
          total_fee_paise: totalFeePaise,
          total_paid_paise: req.payment?.amount_paise ?? 0,
          balance_paise: Math.max(0, totalFeePaise - (req.payment?.amount_paise ?? 0)),
          mock_test_link: settings.welcome.mock_test_link,
        },
        dedupeKey: `welcome:${studentUid}`,
        actor: { id: actor.id, name: staffRow.name },
        relatedType: 'student',
        at,
      })
    : Promise.resolve({ result: 'off' as const, outboxUid: null, statement: null }));

  if (enqueueResult.result === 'off' && req.payment && paymentUid) {
    enqueueResult = await prepareEnqueue({
      d1,
      waSenderId: branch.wa_sender_id,
      kind: 'payment_received',
      student: {
        id: null,
        uid: studentUid,
        name: req.name.trim(),
        code: CODE_TOKEN,
        whatsapp,
        wa_blocked: false,
        wa_invalid: false,
      },
      values: {
        student_name: req.name.trim(),
        student_code: CODE_TOKEN,
        branch_name: settings.profile.name,
        branch_phone: settings.profile.phone,
        total_fee_paise: totalFeePaise,
        total_paid_paise: req.payment.amount_paise,
        balance_paise: Math.max(0, totalFeePaise - req.payment.amount_paise),
        amount_paise: req.payment.amount_paise,
        receipt_no: RECEIPT_TOKEN,
        paid_on: today,
        method: req.payment.method,
      },
      dedupeKey: `pay:${paymentUid}`,
      actor: { id: actor.id, name: staffRow.name },
      relatedType: 'payment',
      paymentUid,
      at,
    });
  }

  if (enqueueResult.statement) {
    statements.push(enqueueResult.statement);
  }

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, studentUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const createdStudent = await d1
    .prepare('SELECT id, code, name, category, total_fee_paise, paid_paise FROM students WHERE uid = ?1')
    .bind(studentUid)
    .first<{
      id: number;
      code: string;
      name: string;
      category: string;
      total_fee_paise: number;
      paid_paise: number;
    }>();
  if (!createdStudent) {
    throw new AppError('INTERNAL');
  }

  let receipt: { receipt_no: string; amount_paise: number; method: 'cash' | 'upi' } | null = null;
  if (paymentUid) {
    const payRow = await d1
      .prepare('SELECT receipt_no, amount_paise, method FROM payments WHERE uid = ?1')
      .bind(paymentUid)
      .first<{ receipt_no: string; amount_paise: number; method: 'cash' | 'upi' }>();
    if (payRow) {
      receipt = payRow;
    }
  }

  const responseBody = {
    student: {
      id: createdStudent.id,
      code: createdStudent.code,
      name: createdStudent.name,
      category: createdStudent.category as StudentCategory,
    },
    balance_paise: Math.max(0, createdStudent.total_fee_paise - createdStudent.paid_paise),
    receipt,
    message: enqueueResult.result,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

interface ExistingGroupMemberRow {
  group_id: number;
  wa_added_at: string | null;
  add_queued_at: string | null;
  invite_sent_at: string | null;
}

async function placeSingleStudentOnPass(opts: {
  db: BranchDb;
  centralD1: D1Database;
  d1: D1Database;
  branch: BranchContext;
  student: {
    id: number;
    uid: string;
    code: string;
    name: string;
    whatsapp: string;
    gender: string | null;
    status: string;
    wa_blocked: number;
    wa_invalid: number;
  };
  passedOn: string;
  actor: { id: number | null; name: string | null };
  at: string;
}): Promise<{
  placement: { group: { id: number; name: string }; step: GroupStep } | null;
  unplaced: 'no_group' | 'no_gender' | null;
}> {
  const [existingMember, activeGroups, settings, senderCtx, groupInviteTpl] = await Promise.all([
    opts.d1
      .prepare(
        `SELECT group_id, wa_added_at, add_queued_at, invite_sent_at
         FROM group_members
         WHERE student_id = ?1
         LIMIT 1`,
      )
      .bind(opts.student.id)
      .first<ExistingGroupMemberRow>(),
    opts.d1
      .prepare('SELECT * FROM groups WHERE archived = 0 ORDER BY start_date DESC, id ASC')
      .all<GroupRawRow>(),
    getBranchSettings(opts.db),
    loadSenderDirectAddContext(opts.centralD1, opts.branch.wa_sender_id),
    opts.d1
      .prepare("SELECT body, enabled FROM wa_templates WHERE kind = 'group_invite' LIMIT 1")
      .first<{ body: string; enabled: number }>(),
  ]);

  let targetGroup: GroupRawRow | undefined;
  let memberState: ExistingGroupMemberRow;

  if (existingMember) {
    targetGroup = activeGroups.results.find((g) => g.id === existingMember.group_id);
    if (!targetGroup) {
      targetGroup =
        (await opts.d1
          .prepare('SELECT * FROM groups WHERE id = ?1 LIMIT 1')
          .bind(existingMember.group_id)
          .first<GroupRawRow>()) ?? undefined;
    }
    if (!targetGroup) return { placement: null, unplaced: null };
    memberState = existingMember;
  } else {
    if (opts.student.gender !== 'male' && opts.student.gender !== 'female') {
      return { placement: null, unplaced: 'no_gender' };
    }
    targetGroup = activeGroups.results.find(
      (g) =>
        g.gender === opts.student.gender &&
        g.start_date <= opts.passedOn &&
        opts.passedOn <= g.end_date,
    );
    if (!targetGroup) {
      return { placement: null, unplaced: 'no_group' };
    }
    await opts.d1
      .prepare(
        `INSERT OR IGNORE INTO group_members (
          group_id, student_id, source, added_at, added_by, added_by_name
        ) VALUES (?1, ?2, 'learners_passed', ?3, ?4, ?5)`,
      )
      .bind(targetGroup.id, opts.student.id, opts.at, opts.actor.id ?? 0, opts.actor.name ?? 'System')
      .run();
    memberState = {
      group_id: targetGroup.id,
      wa_added_at: null,
      add_queued_at: null,
      invite_sent_at: null,
    };
  }

  const addsState = { addedToday: senderCtx.addedToday };
  const res = await prepareBringMemberIntoGroup({
    d1: opts.d1,
    group: targetGroup,
    member: memberState,
    student: opts.student,
    sender: senderCtx.sender,
    addsState,
    branchName: settings.profile.name,
    branchPhone: settings.profile.phone,
    groupInviteTemplate: groupInviteTpl ?? null,
    actor: opts.actor,
    today: todayBusinessDate(),
    at: opts.at,
  });

  if (res.statements.length > 0) {
    await opts.d1.batch(res.statements);
  }
  if (res.addQueuedIncrement > 0 && opts.branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(opts.centralD1, opts.branch.wa_sender_id, res.addQueuedIncrement);
  }

  return {
    placement: {
      group: { id: targetGroup.id, name: targetGroup.name },
      step: res.step,
    },
    unplaced: null,
  };
}

// EP-STU-20: GET /api/students/learners-passed/groups?passed_on=YYYY-MM-DD
export async function getPassedCandidateGroups(
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  passedOn: string,
) {
  const today = todayBusinessDate();
  validateCalendarDate(passedOn, 'passed_on', {
    maxToday: today,
    label: "Learner's pass date",
  });

  const [groupRows, senderCtx] = await Promise.all([
    d1
      .prepare('SELECT * FROM groups WHERE archived = 0 ORDER BY start_date DESC, id ASC')
      .all<GroupRawRow>(),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
  ]);

  const addsPerDay = senderCtx.sender?.adds_per_day ?? 0;

  const choiceFor = (gender: 'male' | 'female') => {
    const matchingGender = groupRows.results.filter((g) => g.gender === gender);
    const suggested = matchingGender.find(
      (g) => g.start_date <= passedOn && passedOn <= g.end_date,
    );
    const visible =
      actor.role === 'instructor'
        ? matchingGender.filter((g) => g.id === suggested?.id)
        : matchingGender;
    return {
      suggested_id: suggested?.id ?? null,
      options: visible.map((g) => ({
        id: g.id,
        name: g.name,
        start_date: g.start_date,
        end_date: g.end_date,
        wa_status: g.wa_status as 'pending' | 'creating' | 'ready' | 'failed' | 'manual',
        direct_add: isGroupUsableStatus(g.wa_status, g.invite_link) && addsPerDay > 0,
      })),
    };
  };

  return passedGroupsResponseSchema.parse({
    male: choiceFor('male'),
    female: choiceFor('female'),
  });
}

// EP-STU-07: POST /api/students/learners-passed (Idem)
export async function markBranchLearnersPassed(
  db: BranchDb,
  centralD1: D1Database,
  d1: D1Database,
  branch: BranchContext,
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

  const [allGroupsRows, settings, senderCtx, groupInviteTpl] = await Promise.all([
    d1.prepare('SELECT * FROM groups ORDER BY start_date DESC, id ASC').all<GroupRawRow>(),
    getBranchSettings(db),
    loadSenderDirectAddContext(centralD1, branch.wa_sender_id),
    d1
      .prepare("SELECT body, enabled FROM wa_templates WHERE kind = 'group_invite' LIMIT 1")
      .first<{ body: string; enabled: number }>(),
  ]);

  const groupById = new Map(allGroupsRows.results.map((g) => [g.id, g]));
  let chosenMale: GroupRawRow | undefined;
  let chosenFemale: GroupRawRow | undefined;

  if (req.male_group_id !== undefined) {
    chosenMale = groupById.get(req.male_group_id);
    if (!chosenMale || chosenMale.archived === 1 || chosenMale.gender !== 'male') {
      throw new AppError('VALIDATION', {
        fields: { male_group_id: 'Choose an active male group.' },
      });
    }
  }
  if (req.female_group_id !== undefined) {
    chosenFemale = groupById.get(req.female_group_id);
    if (!chosenFemale || chosenFemale.archived === 1 || chosenFemale.gender !== 'female') {
      throw new AppError('VALIDATION', {
        fields: { female_group_id: 'Choose an active female group.' },
      });
    }
  }

  const uniqueIds = Array.from(new Set(req.student_ids));
  const [studentRows, existingMembersRows] = await Promise.all([
    findStudentsRawByIds(db, uniqueIds),
    d1
      .prepare(
        `SELECT student_id, group_id, wa_added_at, add_queued_at, invite_sent_at
         FROM group_members
         WHERE student_id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(uniqueIds))
      .all<ExistingGroupMemberRow & { student_id: number }>(),
  ]);

  const byId = new Map(studentRows.map((r) => [r.id, r]));
  const existingMemberByStudent = new Map(
    existingMembersRows.results.map((m) => [m.student_id, m]),
  );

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
  const activeGroups = allGroupsRows.results.filter((g) => g.archived === 0);
  const placed: Array<{
    student: { id: number; code: string; name: string; whatsapp: string };
    group: { id: number; name: string };
    step: GroupStep;
  }> = [];
  const unplaced: Array<{
    student: { id: number; code: string; name: string; whatsapp: string };
    reason: 'no_group' | 'no_gender';
  }> = [];

  const updateStmts: D1PreparedStatement[] = [];
  const placementPlan: Array<{
    student: (typeof eligible)[number];
    group: GroupRawRow;
    member: ExistingGroupMemberRow;
    isNewMember: boolean;
  }> = [];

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

    const existingMember = existingMemberByStudent.get(s.id);
    if (existingMember) {
      const existingGroup = groupById.get(existingMember.group_id);
      if (existingGroup) {
        placementPlan.push({
          student: s,
          group: existingGroup,
          member: existingMember,
          isNewMember: false,
        });
      }
      continue;
    }

    const ref = toStudentRef(s);
    if (s.gender !== 'male' && s.gender !== 'female') {
      unplaced.push({ student: ref, reason: 'no_gender' });
      continue;
    }

    const chosen = s.gender === 'male' ? chosenMale : chosenFemale;
    const matched =
      chosen ??
      activeGroups.find(
        (g) => g.gender === s.gender && g.start_date <= req.passed_on && req.passed_on <= g.end_date,
      );

    if (!matched) {
      unplaced.push({ student: ref, reason: 'no_group' });
      continue;
    }

    updateStmts.push(
      d1
        .prepare(
          `INSERT OR IGNORE INTO group_members (
            group_id, student_id, source, added_at, added_by, added_by_name
          ) VALUES (?1, ?2, 'learners_passed', ?3, ?4, ?5)`,
        )
        .bind(matched.id, s.id, at, actor.id, actor.name),
    );
    placementPlan.push({
      student: s,
      group: matched,
      member: {
        group_id: matched.id,
        wa_added_at: null,
        add_queued_at: null,
        invite_sent_at: null,
      },
      isNewMember: true,
    });
  }

  if (idem) {
    updateStmts.push(buildIdempotencyD1Insert(d1, idem, actor.id, null, at));
  }
  if (updateStmts.length > 0) {
    await d1.batch(updateStmts);
  }

  const addsState = { addedToday: senderCtx.addedToday };
  const bringStmts: D1PreparedStatement[] = [];
  let totalAddIncrements = 0;

  for (const item of placementPlan) {
    const res = await prepareBringMemberIntoGroup({
      d1,
      group: item.group,
      member: item.member,
      student: {
        id: item.student.id,
        uid: item.student.uid,
        code: item.student.code,
        name: item.student.name,
        whatsapp: item.student.whatsapp,
        status: item.student.status,
        wa_blocked: item.student.wa_blocked,
        wa_invalid: item.student.wa_invalid,
      },
      sender: senderCtx.sender,
      addsState,
      branchName: settings.profile.name,
      branchPhone: settings.profile.phone,
      groupInviteTemplate: groupInviteTpl ?? null,
      actor: { id: actor.id, name: actor.name },
      today,
      at,
    });
    bringStmts.push(...res.statements);
    totalAddIncrements += res.addQueuedIncrement;
    placed.push({
      student: toStudentRef(item.student),
      group: { id: item.group.id, name: item.group.name },
      step: res.step,
    });
  }

  if (bringStmts.length > 0) {
    await d1.batch(bringStmts);
  }
  if (totalAddIncrements > 0 && branch.wa_sender_id !== null) {
    await incrementSenderAddsToday(centralD1, branch.wa_sender_id, totalAddIncrements);
  }

  const responseBody = learnersPassedResponseSchema.parse({
    updated: eligible.length,
    placed,
    unplaced,
    skipped,
  });

  if (idem) {
    await storeIdempotencySummary(d1, idem, responseBody, 200);
  }
  return responseBody;
}
