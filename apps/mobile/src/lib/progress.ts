// Pure logic of the instructor's "Progress" sheet (docs/10 MOB-CLASS-TAP, docs/09 SCR-MY-STUDENTS, BR-STU-17,
// D-092): the body of EP-STU-18 and its field checks. No React and no Expo imports, so Vitest runs it (D-079).
import {
  instructorStageRequestSchema,
  type InstructorStageRequest,
  type Student,
} from '@pulikkal/shared';

export type Stage = Student['stage'];

export const DATE_AFTER_TODAY_TEXT = 'Choose a date that is not after today.';
export const LICENCE_NO_LENGTH_TEXT = 'Use up to 30 characters.';
export const ASK_OFFICE_APP_NO_TEXT = 'Ask the office to add the application number.';

// A refusal that keeps the Progress sheet open with a warning banner, and its text. APP_NO_REQUIRED
// (BR-STU-17, BR-STU-20, D-105): an instructor cannot type the number, so the office is named.
export function progressBlockText(code: string): string | null {
  return code === 'APP_NO_REQUIRED' ? ASK_OFFICE_APP_NO_TEXT : null;
}

export interface ProgressInput {
  stage: Stage;
  passedOn: string;
  testDate: string;
  licenceNo: string;
  licenceIssuedOn: string;
}
export type ProgressErrors = Partial<Record<'passedOn' | 'licenceNo' | 'licenceIssuedOn', string>>;

// Learner's passed asks the date; the test stage the test date (optional); Licence issued the licence number
// (optional, up to 30 characters) and the date it was issued. `confirm` carries a soft rule the instructor
// accepted (TEST_BEFORE_30_DAYS).
export function buildProgressBody(
  input: ProgressInput,
  today: string,
  confirm?: string[],
): { body: InstructorStageRequest } | { errors: ProgressErrors } {
  const errors: ProgressErrors = {};
  const body: InstructorStageRequest = { stage: input.stage };

  if (input.stage === 'learners_passed') {
    if (!input.passedOn || input.passedOn > today) errors.passedOn = DATE_AFTER_TODAY_TEXT;
    else body.passed_on = input.passedOn;
  }
  if (input.stage === 'test_scheduled' && input.testDate) body.test_date = input.testDate;
  if (input.stage === 'licence_issued') {
    const licenceNo = input.licenceNo.trim();
    if (licenceNo.length > 30) errors.licenceNo = LICENCE_NO_LENGTH_TEXT;
    else if (licenceNo) body.licence_no = licenceNo;
    if (!input.licenceIssuedOn || input.licenceIssuedOn > today) errors.licenceIssuedOn = DATE_AFTER_TODAY_TEXT;
    else body.licence_issued_on = input.licenceIssuedOn;
  }
  if (Object.keys(errors).length > 0) return { errors };
  if (confirm && confirm.length > 0) body.confirm = confirm;

  const parsed = instructorStageRequestSchema.safeParse(body);
  return parsed.success ? { body } : { errors: { licenceNo: LICENCE_NO_LENGTH_TEXT } };
}
