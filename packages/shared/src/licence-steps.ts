import type { StudentCategory, StudentStage } from './types';
import { categoryHasLicence, needsAppNo } from './student-rules';

// D-116: the one copy of the stage names, the five-step licence bar, and "what is the next step".
// Every screen (staff and instructor, web and Android) reads them from here.

export const STAGE_LABELS: Record<StudentStage, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_scheduled: 'Test scheduled',
  test_failed: 'Test failed',
  test_passed: 'Test passed',
  licence_issued: 'Licence issued',
};

/** The licence bar. "Test failed" is a mark on "Driving test", not a step of its own. */
export const LICENCE_BAR = [
  'Enrolled',
  "Learner's applied",
  "Learner's passed",
  'Driving test',
  'Licence',
] as const;

const BAR_INDEX: Record<StudentStage, number> = {
  enrolled: 0,
  learners_applied: 1,
  learners_passed: 2,
  test_scheduled: 3,
  test_failed: 3,
  test_passed: 3,
  licence_issued: 4,
};

/** The step of LICENCE_BAR the student stands on. */
export function licenceBarIndex(stage: StudentStage): number {
  return BAR_INDEX[stage];
}

/** What the screen asks for before it saves a step. */
export type LicenceStepAsks = 'none' | 'learners_test_date' | 'passed_on' | 'test_date' | 'licence';

export interface LicenceStep {
  /** The stage the student has after the step. */
  stage: StudentStage;
  /** The button text. */
  label: string;
  asks: LicenceStepAsks;
  /** True when the application number is missing and the step cannot be saved (BR-STU-20). */
  blocked: boolean;
}

export type LicenceStepRole = 'staff' | 'instructor';

/**
 * The next step or steps of a student's licence (two after a scheduled test: passed or failed).
 * Empty for a type with no licence and after the licence is issued. Staff record the learner's test
 * date when the test is applied for (BR-STU-21); an instructor only moves the stage (BR-STU-17).
 */
export function nextLicenceSteps(
  student: { category: StudentCategory; stage: StudentStage; licence_app_no: string | null },
  role: LicenceStepRole,
): LicenceStep[] {
  if (!categoryHasLicence(student.category)) return [];
  const step = (stage: StudentStage, label: string, asks: LicenceStepAsks): LicenceStep => ({
    stage,
    label,
    asks,
    blocked: needsAppNo(
      student,
      asks === 'learners_test_date' ? { learners_test_date: 'set' } : { stage },
    ),
  });
  switch (student.stage) {
    case 'enrolled':
      return [
        step(
          'learners_applied',
          "Learner's test applied",
          role === 'staff' ? 'learners_test_date' : 'none',
        ),
      ];
    case 'learners_applied':
      return [step('learners_passed', "Learner's test passed", 'passed_on')];
    case 'learners_passed':
      return [step('test_scheduled', 'Set driving test date', 'test_date')];
    case 'test_scheduled':
      return [step('test_passed', 'Test passed', 'none'), step('test_failed', 'Test failed', 'none')];
    case 'test_failed':
      return [step('test_scheduled', 'Set new test date', 'test_date')];
    case 'test_passed':
      return [step('licence_issued', 'Licence issued', 'licence')];
    case 'licence_issued':
      return [];
  }
}

const PREVIOUS: Record<StudentStage, StudentStage | null> = {
  enrolled: null,
  learners_applied: 'enrolled',
  learners_passed: 'learners_applied',
  test_scheduled: 'learners_passed',
  test_failed: 'test_scheduled',
  test_passed: 'test_scheduled',
  licence_issued: 'test_passed',
};

/** The stage "Go back one step" moves to; null at the start. */
export function previousStage(stage: StudentStage): StudentStage | null {
  return PREVIOUS[stage];
}
