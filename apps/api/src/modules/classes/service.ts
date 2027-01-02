import { addDays, isValidCalendarDate } from '@pulikkal/shared/dates';
import { categoryHasClasses } from '@pulikkal/shared/student-rules';
import type {
  ClassEntryKind,
  ClassType,
  ClientKind,
  EpCls02Request,
  EpCls03Request,
  StudentCategory,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext, IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { prepareEnqueue } from '../../wa/enqueue';
import { getBranchSettings } from '../settings/service';
import { assertInstructorReach, computeClassProgress } from '../students/mappers';
import {
  extraClassFeeForCategory,
  findInstructorStaffById,
  findStudentRawById,
} from '../students/queries';
import {
  findClassEntryByUid,
  findStaffPermissionRow,
  hasCompletedClassOnDate,
  listStudentClassEntries,
} from './queries';


/** D-109, `12` section 2: the office side of a class action names its roles; no check by exclusion. */
function assertOfficeRole(actor: User): void {
  if (actor.role !== 'super_admin' && actor.role !== 'staff') {
    throw new AppError('FORBIDDEN');
  }
}

export async function getStudentClassLog(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  studentId: number,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }

  if (actor.role === 'instructor') {
    // BR-STU-13 (D-136): any current student of the branch.
    assertInstructorReach(actor, existing);
  } else {
    assertOfficeRole(actor);
  }

  const progress = computeClassProgress(existing);
  if (!progress) {
    throw new AppError('NOT_A_LEARNING_STUDENT');
  }

  const items = await listStudentClassEntries(d1, studentId);
  return { progress, items };
}

export async function recordStudentClassAction(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: EpCls02Request,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }

  if (actor.role === 'instructor') {
    // BR-CLS-02, BR-CLS-04 (D-136): any instructor, for a current student of the branch.
    assertInstructorReach(actor, existing);
    if (req.action === 'correct' || req.instructor_staff_id !== undefined) {
      throw new AppError('FORBIDDEN');
    }
  } else {
    assertOfficeRole(actor);
  }

  const category = existing.category as StudentCategory;
  if (!categoryHasClasses(category)) {
    throw new AppError('NOT_A_LEARNING_STUDENT');
  }

  if (existing.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const today = todayBusinessDate();
  const classDate = req.class_date ?? today;
  if (!isValidCalendarDate(classDate)) {
    throw new AppError('VALIDATION', { fields: { class_date: 'Enter a valid date.' } });
  }
  if (classDate > today) {
    throw new AppError('VALIDATION', { fields: { class_date: 'Class date cannot be after today.' } });
  }

  if (classDate < existing.enrol_date) {
    throw new AppError('VALIDATION', {
      fields: { class_date: 'Class date cannot be before enrolment date.' },
    });
  }
  if (actor.role === 'instructor') {
    const yesterday = addDays(today, -1);
    if (classDate !== today && classDate !== yesterday) {
      throw new AppError('VALIDATION', {
        fields: { class_date: 'Instructors may mark classes only for today or yesterday.' },
      });
    }
  }

  let kind: ClassEntryKind;
  let delta: number;
  if (req.action === 'complete') {
    kind = 'class';
    delta = 1;
  } else if (req.action === 'reduce') {
    kind = 'reduce';
    delta = -1;
  } else {
    kind = 'correction';
    if (req.delta === undefined || !Number.isInteger(req.delta) || req.delta === 0) {
      throw new AppError('VALIDATION', { fields: { delta: 'Enter a non-zero correction.' } });
    }
    delta = req.delta;
  }

  const trimmedNote = req.note?.trim() ?? '';
  if (kind !== 'class' && trimmedNote.length < 5) {
    throw new AppError('VALIDATION', {
      fields: { note: 'Enter a reason of at least 5 characters.' },
    });
  }
  const storedNote = trimmedNote.length > 0 ? trimmedNote : null;

  const prevCount = existing.completed_classes;
  const nextCount = prevCount + delta;
  if (nextCount < 0 || nextCount > existing.total_classes) {
    throw new AppError('CLASS_COUNT_OUT_OF_RANGE');
  }
  // BR-CLS-03 (D-147): each kind has its own cap; road = total − ground.
  const classType: ClassType = req.class_type ?? 'road';
  const kindDone =
    classType === 'ground'
      ? existing.ground_completed
      : existing.completed_classes - existing.ground_completed;
  const kindTotal =
    classType === 'ground' ? existing.ground_total : existing.total_classes - existing.ground_total;
  const kindNext = kindDone + delta;
  if (kindNext < 0 || kindNext > kindTotal) {
    throw new AppError('CLASS_COUNT_OUT_OF_RANGE');
  }

  // BR-CLS-02 (D-136): the tapping instructor; for staff the instructor they chose, or none (no default).
  let instructorStaffId: number | null = actor.role === 'instructor' ? actor.staff_id! : null;
  if (req.instructor_staff_id !== undefined) {
    const inst = await findInstructorStaffById(db, req.instructor_staff_id);
    if (!inst || inst.active !== 1 || inst.is_instructor !== 1) {
      throw new AppError('VALIDATION', {
        fields: { instructor_staff_id: 'Choose an active instructor.' },
      });
    }
    instructorStaffId = inst.id;
  }

  if (kind === 'class' && !req.confirm?.includes('SAME_DAY_CLASS')) {
    const alreadyToday = await hasCompletedClassOnDate(d1, studentId, classDate, classType);
    if (alreadyToday) {
      throw new AppError('CONFIRM_REQUIRED', {
        confirm: [
          {
            code: 'SAME_DAY_CLASS',
            message: `${existing.name} already has a ${classType} class on ${classDate}. Mark another?`,
          },
        ],
      });
    }
  }

  const entryUid = uid();
  const at = nowISO();
  const completedCourse = prevCount < existing.total_classes && nextCount >= existing.total_classes;
  const action =
    req.action === 'complete'
      ? 'class.complete'
      : req.action === 'reduce'
        ? 'class.reduce'
        : 'class.correct';
  const summary =
    req.action === 'complete'
      ? `Marked +1 ${classType} class for ${existing.name} (${classType} ${kindNext}/${kindTotal})`
      : req.action === 'reduce'
        ? `Removed 1 ${classType} class for ${existing.name} (${classType} ${kindNext}/${kindTotal})`
        : `Adjusted ${classType} classes by ${delta > 0 ? `+${delta}` : String(delta)} for ${existing.name} (${classType} ${kindNext}/${kindTotal})`;

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO class_log (
          uid, student_id, kind, delta, class_date, instructor_staff_id, note,
          created_at, created_by, created_by_name, class_type
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
      )
      .bind(
        entryUid,
        studentId,
        kind,
        delta,
        classDate,
        instructorStaffId,
        storedNote,
        at,
        actor.id,
        actor.name,
        classType,
      ),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        )
        SELECT ?1, ?2, ?3, ?4, ?5, 'class_log', c.id, ?6, ?7, NULL, ?8, ?9
          FROM class_log c WHERE c.uid = ?10`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        action,
        studentId,
        summary,
        JSON.stringify({
          kind,
          class_type: classType,
          delta,
          class_date: classDate,
          count_after: nextCount,
          ...(storedNote ? { note: storedNote } : {}),
        }),
        client,
        entryUid,
      ),
  ];

  if (completedCourse) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          )
          SELECT ?1, ?2, ?3, ?4, 'class.course_completed', 'students', ?5, ?5,
                 ?6, NULL, ?7, ?8`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          studentId,
          `${existing.name} completed all ${existing.total_classes} classes`,
          JSON.stringify({
            total_classes: existing.total_classes,
            completed_classes: nextCount,
          }),
          client,
        ),
    );
  }

  if (idem) {
    statements.push(buildIdempotencyD1Insert(d1, idem, actor.id, entryUid, at));
  }

  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const entry = await findClassEntryByUid(d1, entryUid);
  if (!entry) {
    throw new AppError('INTERNAL');
  }
  const updatedStudent = await findStudentRawById(db, studentId);
  if (!updatedStudent) {
    throw new AppError('INTERNAL');
  }
  const progress = computeClassProgress(updatedStudent);
  if (!progress) {
    throw new AppError('INTERNAL');
  }

  const actualCompletedCourse =
    delta > 0 &&
    updatedStudent.completed_classes === updatedStudent.total_classes &&
    entry.count_after === updatedStudent.total_classes &&
    entry.count_after - delta < updatedStudent.total_classes;

  const responseBody = {
    entry,
    progress,
    completed_course: actualCompletedCourse,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}

export async function addExtraStudentClasses(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  idem: IdempotencyContext | undefined,
  studentId: number,
  req: EpCls03Request,
) {
  const existing = await findStudentRawById(db, studentId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'student' });
  }

  if (actor.role === 'instructor') {
    // BR-CLS-11 (D-136): any instructor, for a current student of the branch, while the switch is on.
    assertInstructorReach(actor, existing);
    if (req.fee_per_class_paise !== undefined) {
      throw new AppError('FORBIDDEN');
    }
    const staffRow = await findStaffPermissionRow(db, actor.staff_id!);
    // BR-STU-18: the switch counts only for an active staff row that is an instructor.
    if (!staffRow || staffRow.active !== 1 || staffRow.is_instructor !== 1 || staffRow.can_add_extra_classes !== 1) {
      throw new AppError('FORBIDDEN');
    }
  } else {
    assertOfficeRole(actor);
  }

  const category = existing.category as StudentCategory;
  if (!categoryHasClasses(category)) {
    throw new AppError('NOT_A_LEARNING_STUDENT');
  }

  if (existing.status === 'archived') {
    throw new AppError('STUDENT_ARCHIVED');
  }

  const nextTotalClasses = existing.total_classes + req.count;
  if (nextTotalClasses > 100) {
    throw new AppError('CLASS_COUNT_OUT_OF_RANGE');
  }
  // BR-CLS-11 (D-147): extra ground classes raise the ground part of the total too.
  const classType: ClassType = req.class_type ?? 'road';
  const addedGround = classType === 'ground' ? req.count : 0;
  const nextGroundTotal = existing.ground_total + addedGround;

  const settings = await getBranchSettings(db);
  const defaultExtraFee = extraClassFeeForCategory(
    settings.licence_classes,
    existing.licence_class,
    category,
  );
  const feePerClass = req.fee_per_class_paise ?? defaultExtraFee;
  const addedFeePaise = req.count * feePerClass;
  const at = nowISO();

  const extraUid = idem ? `extra:${idem.key}` : `extra:${uid()}`;
  const nextTotalFeePaise = existing.total_fee_paise + addedFeePaise;
  const waPrep = await prepareEnqueue({
    d1,
    waSenderId: branch.wa_sender_id,
    kind: 'extra_classes',
    student: existing,
    values: {
      student_name: existing.name,
      student_code: existing.code,
      branch_name: settings.profile.name,
      branch_phone: settings.profile.phone,
      total_fee_paise: nextTotalFeePaise,
      total_paid_paise: existing.paid_paise,
      balance_paise: Math.max(0, nextTotalFeePaise - existing.paid_paise),
      extra_classes: req.count,
      extra_fee_paise: addedFeePaise,
      total_classes: nextTotalClasses,
    },
    dedupeKey: extraUid,
    actor: { id: actor.id, name: actor.name },
    relatedType: 'student',
    relatedId: studentId,
    at,
  });

  await d1.batch([
    d1
      .prepare(
        `UPDATE students
            SET total_classes = total_classes + ?1,
                ground_total = ground_total + ?5,
                total_fee_paise = total_fee_paise + ?2,
                updated_at = ?3
          WHERE id = ?4`,
      )
      .bind(req.count, addedFeePaise, at, studentId, addedGround),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'student.extra_classes', 'students', ?5, ?5, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        studentId,
        `Added ${req.count} extra ${classType} class(es) for ${existing.name} (new total ${nextTotalClasses})`,
        JSON.stringify({
          total_classes: existing.total_classes,
          ground_total: existing.ground_total,
          total_fee_paise: existing.total_fee_paise,
        }),
        JSON.stringify({
          total_classes: nextTotalClasses,
          ground_total: nextGroundTotal,
          total_fee_paise: nextTotalFeePaise,
          class_type: classType,
          count: req.count,
          fee_per_class_paise: feePerClass,
        }),
        client,
      ),
    ...(waPrep.statement ? [waPrep.statement] : []),
    ...(idem ? [buildIdempotencyD1Insert(d1, idem, actor.id, null, at)] : []),
  ]);

  const updatedStudent = await findStudentRawById(db, studentId);
  if (!updatedStudent) {
    throw new AppError('INTERNAL');
  }
  const progress = computeClassProgress(updatedStudent);
  if (!progress) {
    throw new AppError('INTERNAL');
  }

  const balancePaise = Math.max(0, updatedStudent.total_fee_paise - updatedStudent.paid_paise);
  const message = waPrep.result;
  const seesTotal = actor.role === 'super_admin' || actor.role === 'staff';

  const responseBody = {
    progress,
    added_fee_paise: addedFeePaise,
    balance_paise: balancePaise,
    ...(seesTotal ? { total_fee_paise: updatedStudent.total_fee_paise } : {}),
    message,
  };
  await storeIdempotencySummary(d1, idem, responseBody);
  return responseBody;
}
