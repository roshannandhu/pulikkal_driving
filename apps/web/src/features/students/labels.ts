import type {
  ConfirmItem,
  LicenceClassItem,
  Method,
  StudentCategory,
  StudentGender,
  StudentStage,
} from '@pulikkal/shared';
import { formatDate, studentCategoryLabel } from '@pulikkal/shared';

export const CATEGORY_LABELS: Record<StudentCategory, string> = {
  learning_licence: studentCategoryLabel('learning_licence'),
  learning: studentCategoryLabel('learning'),
  licence_only: studentCategoryLabel('licence_only'),
};

export const GENDER_LABELS: Record<StudentGender, string> = {
  male: 'Male',
  female: 'Female',
};

export const METHOD_LABELS: Record<Method, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};

export const STAGE_ORDER: readonly StudentStage[] = [
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
] as const;

export const STAGE_LABELS: Record<StudentStage, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_scheduled: 'Test scheduled',
  test_failed: 'Test failed',
  test_passed: 'Test passed',
  licence_issued: 'Licence issued',
};

export const STUDENT_FORM_RULE_MESSAGES: Record<string, string> = {
  FEE_BELOW_PAID: 'The fee cannot be lower than the amount already paid. Record a refund first.',
  HAS_CLASSES: 'This student has completed classes, so the type cannot be changed to Licence Only.',
  CLASS_COUNT_OUT_OF_RANGE:
    'Total classes cannot be lower than the classes already completed, or more than 100.',
  STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
  APP_NO_REQUIRED:
    "Add the licence application number first. It is needed before the learner's test and the driving test.",
};

export const DOB_MESSAGE = 'Enter the date of birth.';

/** "27 Dec": the short date of the test lists and of the Test date column (docs/09 SCR-DASH, SCR-STUDENTS). */
export function formatDayMonth(iso: string): string {
  return formatDate(iso).slice(0, -5);
}

export function licenceClassLabel(code: string, classes?: LicenceClassItem[]): string {
  const match = classes?.find((c) => c.code === code);
  return match?.label ?? code;
}

/** The note of a DUPLICATE_PHONE confirm: who already uses the number (BR-STU-03, D-088). */
export function duplicatePhoneMessages(items: ConfirmItem[]): { code: string; message: string }[] {
  return items.map((item) => {
    const data = item.data as
      | { students?: { code?: string; name?: string; category?: StudentCategory }[] }
      | undefined;
    const matches = data?.students;
    if (Array.isArray(matches) && matches.length > 0) {
      const list = matches
        .map(
          (m) =>
            `${m.code ?? ''} ${m.name ?? ''} (${m.category ? studentCategoryLabel(m.category) : ''})`,
        )
        .join(', ');
      return {
        code: item.code,
        message: `This number is already used by ${list}. Save anyway?`,
      };
    }
    return {
      code: item.code,
      message: item.message || 'This WhatsApp number is already used by another student. Save anyway?',
    };
  });
}
