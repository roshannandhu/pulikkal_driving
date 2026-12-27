// Pure logic of the one-tap licence step, its Undo and "Go back one step" (D-116): what is sent for
// each step and for the way back, for staff and for an instructor. The steps themselves come from
// `nextLicenceSteps` of `packages/shared`. No React and no Expo imports, so Vitest runs it (D-079).
import {
  STAGE_LABELS,
  formatDate,
  nextLicenceSteps,
  type InstructorStageRequest,
  type LearnersTestDateRequest,
  type LicenceStep,
  type LicenceStepRole,
  type StudentCategory,
  type StudentStage,
  type TestDateRequest,
  type UpdateStudentRequest,
} from '@pulikkal/shared';
import {
  ASK_OFFICE_APP_NO_TEXT,
  buildProgressBody,
  type ProgressErrors,
  type ProgressInput,
} from './progress';

export const NEEDS_APP_NO_TEXT = 'Needs the application number.';
export const ADD_APP_NO_LABEL = 'Add application number';
export const UNDONE_TEXT = 'Undone.';
export const TEST_DATE_TEXT = 'Choose the test date.';

/** "Learner's test passed saved for Rahul." */
export function stepSavedText(label: string, name: string): string {
  return `${label} saved for ${name}.`;
}

export function backConfirmText(name: string, back: StudentStage): string {
  return `Move ${name} back to ${STAGE_LABELS[back]}?`;
}

/** The instructor's "Licence issued": the student leaves the list and the API refuses a way back. */
export function issuedConfirmText(name: string): string {
  return `Mark the licence as issued? ${name} will leave your list. This cannot be undone here.`;
}

/** The line under the step bar: only the three driving-test stages have one. */
export function stepBarCaption(student: { stage: StudentStage; test_date: string | null }): string | null {
  if (student.stage === 'test_failed') return 'Test failed';
  if (student.stage === 'test_passed') return 'Test passed';
  if (student.stage !== 'test_scheduled') return null;
  // Day and month only: the year is cut from the screen date ("27 Dec 2026" -> "27 Dec").
  return `Test on ${student.test_date ? formatDate(student.test_date).replace(/ \d{4}$/, '') : '—'}`;
}

export interface LicenceCard {
  /** The next-step buttons; the first is the main one. Empty when blocked, issued or no licence. */
  steps: LicenceStep[];
  /** The application number is missing (BR-STU-20): no button, the card says so. */
  blocked: boolean;
  /** What the role reads under "Needs the application number."; staff get a button instead. */
  blockedHelp: string | null;
}

/**
 * What the Licence card shows. The instructor shape of a student carries no application number
 * (BR-STU-13), so for an instructor `licence_app_no` is `undefined` until the API has refused a step
 * with APP_NO_REQUIRED; the screen then passes `null`.
 */
export function licenceCard(
  student: { category: StudentCategory; stage: StudentStage; licence_app_no?: string | null },
  role: LicenceStepRole,
): LicenceCard {
  const appNo = student.licence_app_no === undefined ? 'not sent' : student.licence_app_no;
  const steps = nextLicenceSteps({ ...student, licence_app_no: appNo }, role);
  const blocked = steps.some((step) => step.blocked);
  return {
    steps: blocked ? [] : steps,
    blocked,
    blockedHelp: blocked && role === 'instructor' ? ASK_OFFICE_APP_NO_TEXT : null,
  };
}

/** Undo is offered after every step except the instructor's "Licence issued". */
export function stepHasUndo(step: Pick<LicenceStep, 'stage'>, role: LicenceStepRole): boolean {
  return !(role === 'instructor' && step.stage === 'licence_issued');
}

// ---- Staff ----

/** EP-STU-04 for a step that asks nothing (Test passed, Test failed); null when a sheet is opened. */
export function staffTapBody(step: LicenceStep): UpdateStudentRequest | null {
  return step.asks === 'none' ? { stage: step.stage } : null;
}

export type StaffCall =
  | { ep: 'stu04'; body: UpdateStudentRequest }
  | { ep: 'stu08'; body: TestDateRequest }
  | { ep: 'stu21'; body: LearnersTestDateRequest };

/**
 * The calls, in order, that move a student from `current` back to `back` and clear what the step
 * to `current` had set (Undo, and "Go back one step"). `back` is the stage before the step:
 * Test scheduled goes back to Learner's passed or to Test failed.
 */
export function staffBackCalls(studentId: number, current: StudentStage, back: StudentStage): StaffCall[] {
  const ids = [studentId];
  switch (current) {
    case 'enrolled':
      return [];
    case 'learners_applied':
      // BR-STU-21: clearing the learner's test date moves Learner's applied back to Enrolled.
      return [{ ep: 'stu21', body: { student_ids: ids, learners_test_date: null } }];
    case 'learners_passed':
      return [{ ep: 'stu04', body: { stage: back, learners_passed_on: null } }];
    case 'test_scheduled':
      // The stage first, so that clearing the date does not move it again (BR-STU-12).
      return [
        { ep: 'stu04', body: { stage: back } },
        { ep: 'stu08', body: { student_ids: ids, test_date: null } },
      ];
    case 'test_failed':
    case 'test_passed':
      return [{ ep: 'stu04', body: { stage: back } }];
    case 'licence_issued':
      return [{ ep: 'stu04', body: { stage: back, licence_no: null, licence_issued_on: null } }];
  }
}

// ---- Instructor (EP-STU-18) ----

export type StepErrors = ProgressErrors & { testDate?: string };

/**
 * The body of EP-STU-18 for a next step. A step that asks for the test date needs one; the rest is
 * the Progress sheet's own check.
 */
export function instructorStepBody(
  step: LicenceStep,
  input: Omit<ProgressInput, 'stage'>,
  today: string,
  confirm?: string[],
): { body: InstructorStageRequest } | { errors: StepErrors } {
  if (step.asks === 'test_date' && !input.testDate) return { errors: { testDate: TEST_DATE_TEXT } };
  return buildProgressBody({ ...input, stage: step.stage }, today, confirm);
}

/** The way back for an instructor: the previous stage, nothing else. */
export function instructorBackBody(back: StudentStage): InstructorStageRequest {
  return { stage: back };
}
