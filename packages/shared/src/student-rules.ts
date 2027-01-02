/**
 * The rules about student types, written once (D-090, D-091; docs/04 BR-STU-02, BR-STU-05,
 * BR-STU-15). Mock API, web and Android all call these functions; none of them re-writes the rules.
 */

import { addDays } from './dates';
import { formatINR } from './money';
import { studentCategorySchema } from './schemas/students';
import type { LicenceClassItem, StudentCategory, StudentStage } from './types';

/** The three types, in the order every screen lists them: Learning + Licence first. */
export const STUDENT_CATEGORIES: readonly StudentCategory[] = studentCategorySchema.options;

/** The type a form starts on: most students come for classes and the licence together. */
export const DEFAULT_STUDENT_CATEGORY: StudentCategory = 'learning_licence';

const CATEGORY_LABELS: Record<StudentCategory, string> = {
  learning_licence: 'Learning + Licence',
  learning: 'Learning',
  licence_only: 'Licence Only',
};

/** The words shown for a type (docs/07 section 8). */
export function studentCategoryLabel(category: StudentCategory): string {
  return CATEGORY_LABELS[category];
}

/** Classes exist only for the two types that take them (BR-CLS-01). */
export function categoryHasClasses(category: StudentCategory): boolean {
  return category !== 'licence_only';
}

/** Stages, the learner's test, the test date and groups belong to the types with a licence. */
export function categoryHasLicence(category: StudentCategory): boolean {
  return category !== 'learning';
}

/**
 * Which mark stands beside a name (docs/07 section 4): the learner's L-plate for the types with
 * classes, the black licence-card badge for Licence Only.
 */
export function studentMarkVariant(category: StudentCategory): 'learning' | 'licence' {
  return categoryHasClasses(category) ? 'learning' : 'licence';
}

type LicenceClassFees = Pick<
  LicenceClassItem,
  'fee_learning_licence_paise' | 'fee_learning_paise' | 'fee_licence_only_paise'
>;

/** The standard fee of a licence class for a type, in paise (BR-STU-05). */
export function standardFeePaise(item: LicenceClassFees, category: StudentCategory): number {
  switch (category) {
    case 'learning_licence':
      return item.fee_learning_licence_paise;
    case 'learning':
      return item.fee_learning_paise;
    case 'licence_only':
      return item.fee_licence_only_paise;
  }
}

/**
 * Whether a licence class is offered for a type (BR-STU-02): the class is active, and a type with
 * classes needs a fee above 0 (0 means "not offered"). Licence Only is offered for every active class.
 */
export function isCategoryOffered(
  item: Pick<LicenceClassItem, 'active'> & LicenceClassFees,
  category: StudentCategory,
): boolean {
  if (!item.active) return false;
  return categoryHasClasses(category) ? standardFeePaise(item, category) > 0 : true;
}

/** The types offered by at least one active licence class, in the standard order. */
export function offeredCategories(
  items: readonly (Pick<LicenceClassItem, 'active'> & LicenceClassFees)[],
): StudentCategory[] {
  return STUDENT_CATEGORIES.filter((category) =>
    items.some((item) => isCategoryOffered(item, category)),
  );
}

/**
 * D-147: the road and ground parts of a student's classes. The totals count both kinds, so
 * road = total − ground, for the total and for the classes done.
 */
export function roadAndGround(progress: {
  total_classes: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
}): { road: { total: number; done: number }; ground: { total: number; done: number } } {
  const groundTotal = Math.max(0, progress.ground_total);
  const groundDone = Math.max(0, progress.ground_completed);
  return {
    road: {
      total: Math.max(0, progress.total_classes - groundTotal),
      done: Math.max(0, progress.completed_classes - groundDone),
    },
    ground: { total: groundTotal, done: groundDone },
  };
}

/** D-147: "Road 12 of 25 · Ground 1 of 5"; the ground part is left out when there are no ground classes. */
export function classSplitLine(progress: Parameters<typeof roadAndGround>[0]): string {
  const { road, ground } = roadAndGround(progress);
  const roadPart = `Road ${road.done} of ${road.total}`;
  return ground.total > 0 ? `${roadPart} · Ground ${ground.done} of ${ground.total}` : roadPart;
}

/**
 * Past student (BR-STU-15, D-091), computed and never stored: a type with a licence whose stage is
 * `licence_issued`, or a Learning student who has finished every class.
 */
export function isPastStudent(input: {
  category: StudentCategory;
  stage: StudentStage;
  classes: { total_classes: number; completed_classes: number } | null;
}): boolean {
  if (categoryHasLicence(input.category) && input.stage === 'licence_issued') return true;
  if (input.category === 'learning' && input.classes !== null) {
    return (
      input.classes.total_classes > 0 &&
      input.classes.completed_classes >= input.classes.total_classes
    );
  }
  return false;
}

/** The switch of an instructor that lets them add a student of this type (BR-STU-18). */
export function canAddCategory(
  permissions: { add_students: readonly StudentCategory[] } | null | undefined,
  category: StudentCategory,
): boolean {
  return permissions?.add_students.includes(category) ?? false;
}

/** The stages a student may not be moved to without an application number (BR-STU-20). */
const STAGES_NEEDING_APP_NO: readonly StudentStage[] = [
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
];

/** What one request changes for a student, as far as BR-STU-20 looks at it. Leave out what it does not change. */
export interface AppNoChange {
  /** A learner's test date being set (BR-STU-21). `null` clears it and needs no number. */
  learners_test_date?: string | null;
  /** A pass date being recorded (BR-STU-11). `null` clears it and needs no number. */
  learners_passed_on?: string | null;
  /** A driving test date being set (BR-STU-12). `null` clears it and needs no number. */
  test_date?: string | null;
  /** The stage the student is moved to. */
  stage?: StudentStage;
  /** The application number sent in the same request (`EP-STU-04` only); it counts. */
  licence_app_no?: string | null;
}

/**
 * Application number before the tests (BR-STU-20, D-105): true when this change may not be saved
 * because the student's type has a licence and there is no application number. The caller answers
 * `APP_NO_REQUIRED` for one student, or skips the student with `no_app_no` when many are changed.
 * A Learning student never needs the number; clearing a date and moving the stage back to
 * `enrolled` or `learners_applied` do not need it.
 */
export function needsAppNo(
  student: { category: StudentCategory; licence_app_no: string | null },
  change: AppNoChange,
): boolean {
  if (!categoryHasLicence(student.category)) return false;
  const appNo =
    change.licence_app_no !== undefined ? change.licence_app_no : student.licence_app_no;
  if ((appNo ?? '').trim() !== '') return false;
  return (
    change.learners_test_date != null ||
    change.learners_passed_on != null ||
    change.test_date != null ||
    (change.stage !== undefined && STAGES_NEEDING_APP_NO.includes(change.stage))
  );
}

/** The three headings of a test list, in the order the screens show them (BR-DSH-08, D-107). */
export const TEST_DAY_BUCKETS = ['today', 'tomorrow', 'next_7_days'] as const;
export type TestDayBucket = (typeof TEST_DAY_BUCKETS)[number];

const TEST_DAY_BUCKET_LABELS: Record<TestDayBucket, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  next_7_days: 'Next 7 days',
};

export function testDayBucketLabel(bucket: TestDayBucket): string {
  return TEST_DAY_BUCKET_LABELS[bucket];
}

/**
 * Under which heading a test date stands (BR-DSH-08): today, tomorrow, or today + 2 to today + 7.
 * `null` for no date, a past date and a date after today + 7. `today` is the IST business date.
 */
export function testDayBucket(
  date: string | null | undefined,
  today: string,
): TestDayBucket | null {
  if (!date || date < today || date > addDays(today, 7)) return null;
  if (date === today) return 'today';
  return date === addDays(today, 1) ? 'tomorrow' : 'next_7_days';
}

/**
 * The two test lists (BR-DSH-08): learner's tests from today to today + 7 of students with no pass
 * date, and driving tests from today to today + 7, each by date and then by name. Pass active
 * students only. The apps call it with the `StudentLite` items of `EP-DASH-02` for an instructor.
 */
export function upcomingTests<
  T extends {
    name: string;
    learners_test_date: string | null;
    learners_passed_on: string | null;
    test_date: string | null;
  },
>(students: readonly T[], today: string): { learners: T[]; driving: T[] } {
  const list = (dateOf: (student: T) => string | null): T[] =>
    students
      .filter((student) => testDayBucket(dateOf(student), today) !== null)
      .sort(
        (a, b) =>
          (dateOf(a) ?? '').localeCompare(dateOf(b) ?? '') || a.name.localeCompare(b.name),
      );
  return {
    learners: list((student) => (student.learners_passed_on ? null : student.learners_test_date)),
    driving: list((student) => student.test_date),
  };
}

/**
 * D-120: the "Delete student" button is enabled when the typed text is the student's code
 * (spaces around it and letter case ignored) and the reason has 5 to 200 characters.
 */
export function canConfirmStudentDelete(code: string, typed: string, reason: string): boolean {
  const length = reason.trim().length;
  return typed.trim().toLowerCase() === code.trim().toLowerCase() && length >= 5 && length <= 200;
}

/**
 * D-120: the text of the "Delete student" dialog and sheet, the same on the web and on Android.
 * The classes are left out for a type with no classes (Licence Only).
 */
export function studentDeleteText(student: {
  name: string;
  code: string;
  category: StudentCategory;
  money: { paid_paise: number };
  classes: { completed_classes: number } | null;
}): string {
  const done = student.classes?.completed_classes ?? 0;
  const classes = categoryHasClasses(student.category)
    ? `${done} ${done === 1 ? 'class' : 'classes'}, `
    : '';
  return `This deletes ${student.name} (${student.code}) for good: ${formatINR(student.money.paid_paise)} paid, ${classes}messages and group place. It cannot be undone, and totals and reports for past months will change.`;
}
