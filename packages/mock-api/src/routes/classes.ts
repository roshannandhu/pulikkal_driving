import {
  epCls01ResponseSchema,
  epCls02RequestSchema,
  epCls02ResponseSchema,
  epCls03RequestSchema,
  categoryHasClasses,
  epCls03ResponseSchema,
  errorMessage,
  errorStatus,
  todayIST,
  type ClassEntry,
  type EpCls02Request,
  type EpCls03Request,
} from '@pulikkal/shared';
import {
  computeClassProgress,
  computeMessageResult,
  computeStudentMoney,
  enqueueMockOutbox,
  findStudentRaw,
  instructorPermissionsOf,
  isCurrentStudent,
  toStudentRef,
  type StoredClassEntry,
} from '../derive';
import { appendBranchActivity } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function parsePositiveId(raw: string, field = 'id'): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { [field]: 'Invalid ID' },
    });
  }
  return Number(raw);
}

function toPublicEntry(row: StoredClassEntry): ClassEntry {
  return {
    id: row.id,
    kind: row.kind,
    class_type: row.class_type ?? 'road',
    delta: row.delta,
    class_date: row.class_date,
    instructor: row.instructor ? { ...row.instructor } : null,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    count_after: row.count_after,
  };
}

/** D-109, `12` section 2: the class routes name the roles they allow; no check by exclusion. */
function assertClassRole(user: { role: string } | null | undefined): void {
  if (user?.role !== 'super_admin' && user?.role !== 'staff' && user?.role !== 'instructor') {
    throw new MockHttpError({
      status: errorStatus('FORBIDDEN'),
      code: 'FORBIDDEN',
      message: errorMessage('FORBIDDEN'),
    });
  }
}

export const classRoutes: RouteEntry[] = [
  {
    ep: 'EP-CLS-01',
    method: 'GET',
    path: '/api/students/:id/classes',
    branchScoped: true,
    response: epCls01ResponseSchema,
    run({ params, branch, user }) {
      const id = parsePositiveId(params.id);
      const student = findStudentRaw(branch!, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      assertClassRole(user);
      if (user?.role === 'instructor') {
        // BR-STU-13, D-136: any current student of the branch.
        if (!isCurrentStudent(branch!, student)) {
          throw new MockHttpError({
            status: errorStatus('FORBIDDEN'),
            code: 'FORBIDDEN',
            message: errorMessage('FORBIDDEN'),
          });
        }
      }
      const progress = computeClassProgress(branch!, student);
      if (!progress) {
        throw new MockHttpError({
          status: errorStatus('NOT_A_LEARNING_STUDENT'),
          code: 'NOT_A_LEARNING_STUDENT',
          message: errorMessage('NOT_A_LEARNING_STUDENT'),
        });
      }
      const items = branch!.classLog
        .filter((e) => e.student_id === id)
        .sort((a, b) => b.id - a.id)
        .map(toPublicEntry);
      return { progress, items };
    },
  },
  {
    ep: 'EP-CLS-02',
    method: 'POST',
    path: '/api/students/:id/classes',
    branchScoped: true,
    request: epCls02RequestSchema,
    response: epCls02ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const req = body as EpCls02Request;
      const student = findStudentRaw(branch!, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      assertClassRole(user);
      if (user?.role === 'instructor') {
        if (req.action === 'correct' || !isCurrentStudent(branch!, student)) {
          throw new MockHttpError({
            status: errorStatus('FORBIDDEN'),
            code: 'FORBIDDEN',
            message: errorMessage('FORBIDDEN'),
          });
        }
      }
      const currentProgress = computeClassProgress(branch!, student);
      if (!currentProgress) {
        throw new MockHttpError({
          status: errorStatus('NOT_A_LEARNING_STUDENT'),
          code: 'NOT_A_LEARNING_STUDENT',
          message: errorMessage('NOT_A_LEARNING_STUDENT'),
        });
      }

      const delta =
        req.action === 'complete'
          ? 1
          : req.action === 'reduce'
            ? -1
            : (req.delta ?? 0);

      const kind =
        req.action === 'complete'
          ? 'class'
          : req.action === 'reduce'
            ? 'reduce'
            : 'correction';

      const prevCount = currentProgress.completed_classes;
      const countAfter = Math.max(0, Math.min(currentProgress.total_classes, prevCount + delta));
      const classDate = req.class_date ?? todayIST(now);

      // BR-CLS-02 (D-136): the tapping instructor; for staff the instructor they chose, or none.
      const chosenId = user?.role === 'instructor' ? user.staff_id : (req.instructor_staff_id ?? null);
      const chosen = chosenId !== null ? branch!.staff.find((x) => x.id === chosenId) : undefined;
      const instructor = chosen
        ? { id: chosen.id, name: chosen.name }
        : user?.role === 'instructor'
          ? { id: user.staff_id ?? 0, name: user.name }
          : null;

      // Rule 20 (D-147): the entry names its kind; the caps of each kind are the screens' (rule 1).
      const row: StoredClassEntry = {
        id: branch!.nextClassEntryId++,
        student_id: student.id,
        kind,
        class_type: req.class_type ?? 'road',
        delta,
        class_date: classDate,
        instructor: instructor ? { ...instructor } : null,
        note: req.note?.trim() ? req.note.trim() : null,
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
        count_after: countAfter,
      };
      branch!.classLog.push(row);

      const progress = computeClassProgress(branch!, student)!;
      const completedCourse =
        prevCount < progress.total_classes && progress.completed_classes >= progress.total_classes;

      appendBranchActivity(branch!, {
        actor: user,
        action: completedCourse
          ? 'class.course_completed'
          : req.action === 'complete'
            ? 'class.complete'
            : req.action === 'reduce'
              ? 'class.reduce'
              : 'class.correct',
        entity: 'class_log',
        entity_id: row.id,
        student: toStudentRef(student),
        summary: completedCourse
          ? `${student.name} completed all ${progress.total_classes} classes`
          : `${req.action === 'complete' ? 'Marked +1 class' : req.action === 'reduce' ? 'Removed 1 class' : `Adjusted classes by ${delta > 0 ? `+${delta}` : delta}`} for ${student.name} (${progress.completed_classes}/${progress.total_classes})`,
        after: { delta, count_after: progress.completed_classes, class_date: classDate },
        client,
      });

      return {
        entry: toPublicEntry(row),
        progress,
        completed_course: completedCourse,
      };
    },
  },
  {
    ep: 'EP-CLS-03',
    method: 'POST',
    path: '/api/students/:id/extra-classes',
    branchScoped: true,
    request: epCls03RequestSchema,
    response: epCls03ResponseSchema,
    run({ params, body, branch, store, user, client }) {
      const id = parsePositiveId(params.id);
      const req = body as EpCls03Request;
      const student = findStudentRaw(branch!, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      assertClassRole(user);
      if (user?.role === 'instructor') {
        // BR-CLS-11, BR-STU-18: a current student of the branch, no fee typed, and the instructor's switch on.
        if (
          !isCurrentStudent(branch!, student) ||
          req.fee_per_class_paise !== undefined ||
          !instructorPermissionsOf(branch!, user).add_extra_classes
        ) {
          throw new MockHttpError({
            status: errorStatus('FORBIDDEN'),
            code: 'FORBIDDEN',
            message: errorMessage('FORBIDDEN'),
          });
        }
      }
      if (!categoryHasClasses(student.category) || !student.classes) {
        throw new MockHttpError({
          status: errorStatus('NOT_A_LEARNING_STUDENT'),
          code: 'NOT_A_LEARNING_STUDENT',
          message: errorMessage('NOT_A_LEARNING_STUDENT'),
        });
      }

      const defaultFee =
        branch!.settings.licence_classes.find((c) => c.code === student.licence_class)
          ?.extra_class_fee_paise ?? 0;
      const feePerClass = req.fee_per_class_paise ?? defaultFee;
      const addedFeePaise = req.count * feePerClass;

      const prevTotalClasses = student.classes.total_classes;
      const prevGroundTotal = student.classes.ground_total ?? 0;
      const prevTotalFee = student.money.total_fee_paise;
      student.classes.total_classes = prevTotalClasses + req.count;
      // Rule 20 (D-147): extra ground classes raise the ground part of the total too.
      if (req.class_type === 'ground') student.classes.ground_total = prevGroundTotal + req.count;
      student.money.total_fee_paise = prevTotalFee + addedFeePaise;

      const progress = computeClassProgress(branch!, student)!;
      const money = computeStudentMoney(branch!, student);

      const tpl = branch!.templates.find((t) => t.kind === 'extra_classes');
      const message =
        tpl && !tpl.enabled
          ? ('off' as const)
          : computeMessageResult(branch!, store, student, 'payment');
      if (message === 'queued') {
        enqueueMockOutbox(branch!, store, {
          kind: 'extra_classes',
          student,
          values: {
            extra_classes: req.count,
            extra_fee_paise: addedFeePaise,
            total_classes: progress.total_classes,
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
          },
          actorName: user?.name ?? null,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.extra_classes',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `Added ${req.count} extra class(es) for ${student.name} (new total ${progress.total_classes})`,
        before: { total_classes: prevTotalClasses, total_fee_paise: prevTotalFee },
        after: {
          total_classes: progress.total_classes,
          total_fee_paise: money.total_fee_paise,
          count: req.count,
          fee_per_class_paise: feePerClass,
        },
        client,
      });

      // D-087: staff and the Super Admin get the fee after this change; an instructor's answer omits it (D-073).
      const seesTotal = user?.role === 'staff' || user?.role === 'super_admin';
      return {
        progress,
        added_fee_paise: addedFeePaise,
        balance_paise: money.balance_paise,
        ...(seesTotal ? { total_fee_paise: money.total_fee_paise } : {}),
        message,
      };
    },
  },
];
