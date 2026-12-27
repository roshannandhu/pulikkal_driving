import {
  formatDate,
  previousStage,
  type InstructorStageRequest,
  type LearnersTestDateRequest,
  type StudentStage,
  type TestDateRequest,
  type UpdateStudentRequest,
} from '@pulikkal/shared';

// D-116: what is sent to put a student back after a licence step ("Undo" on the toast and
// "Go back one step" under More), for staff and for an instructor. No screen code in here.

/** What a licence step can change: enough to put a student back as they were. */
export interface LicenceSnapshot {
  stage: StudentStage;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  licence_no: string | null;
  licence_issued_on: string | null;
}

/** The instructor's list item carries no licence number or date: they count as empty. */
export function snapshotOf(student: {
  stage: StudentStage;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  licence_no?: string | null;
  licence_issued_on?: string | null;
}): LicenceSnapshot {
  return {
    stage: student.stage,
    learners_test_date: student.learners_test_date,
    learners_passed_on: student.learners_passed_on,
    test_date: student.test_date,
    licence_no: student.licence_no ?? null,
    licence_issued_on: student.licence_issued_on ?? null,
  };
}

/**
 * Where "Go back one step" puts a student: the stage before, with the date the present stage set
 * cleared. `null` at Enrolled, where there is nothing to go back to.
 */
export function oneStepBack(now: LicenceSnapshot): LicenceSnapshot | null {
  const stage = previousStage(now.stage);
  if (stage === null) return null;
  const back: LicenceSnapshot = { ...now, stage };
  if (now.stage === 'learners_applied') back.learners_test_date = null;
  if (now.stage === 'learners_passed') back.learners_passed_on = null;
  if (now.stage === 'test_scheduled') back.test_date = null;
  if (now.stage === 'licence_issued') {
    back.licence_no = null;
    back.licence_issued_on = null;
  }
  return back;
}

export type StaffRestoreCall =
  | { call: 'learners_test_date'; body: LearnersTestDateRequest } // EP-STU-21
  | { call: 'test_date'; body: TestDateRequest } // EP-STU-08
  | { call: 'update'; body: UpdateStudentRequest }; // EP-STU-04

/**
 * Staff: the calls, in order, that move a student from the stage `from` back to `before`.
 * EP-STU-04 cannot write the two test dates, so those go through their own endpoints; when clearing
 * the date already puts the stage back (BR-STU-21, BR-STU-12) no second call is made.
 */
export function staffRestoreCalls(
  studentId: number,
  from: StudentStage,
  before: LicenceSnapshot,
): StaffRestoreCall[] {
  const calls: StaffRestoreCall[] = [];
  const body: UpdateStudentRequest = { stage: before.stage };
  let stageDone = false;

  if (from === 'learners_applied') {
    calls.push({
      call: 'learners_test_date',
      body: { student_ids: [studentId], learners_test_date: before.learners_test_date },
    });
    stageDone = before.learners_test_date === null && before.stage === 'enrolled';
  }
  if (from === 'test_scheduled') {
    calls.push({
      call: 'test_date',
      body: {
        student_ids: [studentId],
        test_date: before.test_date,
        // An earlier date that comes back was confirmed when it was first saved.
        ...(before.test_date ? { confirm: ['TEST_BEFORE_30_DAYS'] } : {}),
      },
    });
    stageDone =
      before.test_date === null &&
      before.stage === (before.learners_passed_on ? 'learners_passed' : 'enrolled');
  }
  if (from === 'learners_passed') body.learners_passed_on = before.learners_passed_on;
  if (from === 'licence_issued') {
    body.licence_no = before.licence_no;
    body.licence_issued_on = before.licence_issued_on;
  }
  if (!stageDone) calls.push({ call: 'update', body });
  return calls;
}

/** Instructor: EP-STU-18 with the earlier stage. An instructor cannot clear a date. */
export function instructorRestoreBody(before: LicenceSnapshot): InstructorStageRequest {
  return { stage: before.stage };
}

/** An instructor's "Licence issued" cannot be undone: the student leaves the instructor's reach. */
export function canUndoStep(role: 'staff' | 'instructor', stage: StudentStage): boolean {
  return !(role === 'instructor' && stage === 'licence_issued');
}

/** "Learner's test passed saved for Rahul." */
export function stepSavedMessage(label: string, name: string): string {
  return `${label} saved for ${name}.`;
}

/** The line under the licence bar. */
export function licenceCaption(student: {
  stage: StudentStage;
  test_date: string | null;
  licence_issued_on?: string | null;
}): string | null {
  switch (student.stage) {
    case 'test_scheduled':
      return student.test_date ? `Test on ${formatDate(student.test_date)}` : null;
    case 'test_failed':
      return 'Test failed';
    case 'test_passed':
      return 'Test passed';
    case 'licence_issued':
      return student.licence_issued_on
        ? `Licence issued on ${formatDate(student.licence_issued_on)}.`
        : 'Licence issued.';
    default:
      return null;
  }
}
