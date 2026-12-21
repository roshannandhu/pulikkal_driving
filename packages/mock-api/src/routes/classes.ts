import {
  epCls01ResponseSchema,
  epCls02RequestSchema,
  epCls02ResponseSchema,
  errorMessage,
  errorStatus,
  todayIST,
  type ClassEntry,
  type EpCls02Request,
} from '@pulikkal/shared';
import {
  computeClassProgress,
  findStudentRaw,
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
    delta: row.delta,
    class_date: row.class_date,
    instructor: row.instructor ? { ...row.instructor } : null,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    count_after: row.count_after,
  };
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
      if (user?.role === 'instructor') {
        if (student.category !== 'learning' || student.instructor?.id !== user.staff_id) {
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
      if (user?.role === 'instructor') {
        if (
          req.action === 'correct' ||
          student.category !== 'learning' ||
          student.instructor?.id !== user.staff_id
        ) {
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

      const instructor =
        req.instructor_staff_id != null
          ? (() => {
              const st = branch!.staff.find((x) => x.id === req.instructor_staff_id);
              return st ? { id: st.id, name: st.name } : student.instructor;
            })()
          : student.instructor;

      const row: StoredClassEntry = {
        id: branch!.nextClassEntryId++,
        student_id: student.id,
        kind,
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
];
