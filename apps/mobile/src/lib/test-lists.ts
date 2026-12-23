// Pure logic of the two test lists, "Learner's tests" and "Driving tests" (docs/10 MOB-HOME and
// MOB-MY-STUDENTS, BR-DSH-08, D-107). The day rule is `testDayBucket` of `packages/shared`. No React and
// no Expo imports, so Vitest runs it (D-079).
import { TEST_DAY_BUCKETS, testDayBucket, testDayBucketLabel, type TestDayBucket } from '@pulikkal/shared';

export const NO_LEARNERS_TESTS_TEXT = "No learner's tests in the next 7 days.";
export const NO_DRIVING_TESTS_TEXT = 'No driving tests in the next 7 days.';

export interface TestDayGroup<T> {
  bucket: TestDayBucket;
  label: string;
  students: T[];
}

/**
 * The students of one list under "Today", "Tomorrow" and "Next 7 days", in the order they came. A
 * heading with no student is left out; a student whose date is outside today to today + 7 is in none.
 */
export function groupByTestDay<T>(
  students: readonly T[],
  dateOf: (student: T) => string | null,
  today: string,
): TestDayGroup<T>[] {
  return TEST_DAY_BUCKETS.map((bucket) => ({
    bucket,
    label: testDayBucketLabel(bucket),
    students: students.filter((student) => testDayBucket(dateOf(student), today) === bucket),
  })).filter((group) => group.students.length > 0);
}
