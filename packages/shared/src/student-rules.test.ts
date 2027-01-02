import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDENT_CATEGORY,
  STUDENT_CATEGORIES,
  TEST_DAY_BUCKETS,
  canAddCategory,
  canConfirmStudentDelete,
  categoryHasClasses,
  categoryHasLicence,
  classSplitLine,
  isCategoryOffered,
  isPastStudent,
  needsAppNo,
  offeredCategories,
  standardFeePaise,
  studentCategoryLabel,
  studentDeleteText,
  studentMarkVariant,
  testDayBucket,
  testDayBucketLabel,
  roadAndGround,
  upcomingTests,
} from './student-rules';

const lmv = {
  active: true,
  fee_learning_licence_paise: 950000,
  fee_learning_paise: 700000,
  fee_licence_only_paise: 350000,
};
const renewal = {
  active: true,
  fee_learning_licence_paise: 0,
  fee_learning_paise: 0,
  fee_licence_only_paise: 220000,
};

describe('student types (D-090)', () => {
  it('lists the three types with Learning + Licence first, and starts a form on it', () => {
    expect(STUDENT_CATEGORIES).toEqual(['learning_licence', 'learning', 'licence_only']);
    expect(DEFAULT_STUDENT_CATEGORY).toBe('learning_licence');
  });

  it('labels the types with the words of docs/07 section 8', () => {
    expect(studentCategoryLabel('learning_licence')).toBe('Learning + Licence');
    expect(studentCategoryLabel('learning')).toBe('Learning');
    expect(studentCategoryLabel('licence_only')).toBe('Licence Only');
  });

  it('says which types have classes and which have a licence', () => {
    expect(categoryHasClasses('learning_licence')).toBe(true);
    expect(categoryHasClasses('learning')).toBe(true);
    expect(categoryHasClasses('licence_only')).toBe(false);
    expect(categoryHasLicence('learning_licence')).toBe(true);
    expect(categoryHasLicence('learning')).toBe(false);
    expect(categoryHasLicence('licence_only')).toBe(true);
  });

  it('marks the types with classes with the L-plate and Licence Only with the licence card', () => {
    expect(studentMarkVariant('learning_licence')).toBe('learning');
    expect(studentMarkVariant('learning')).toBe('learning');
    expect(studentMarkVariant('licence_only')).toBe('licence');
  });
});

describe('standard fee and the classes a type is offered for (BR-STU-02, BR-STU-05)', () => {
  it('takes the fee of the type from the licence class', () => {
    expect(standardFeePaise(lmv, 'learning_licence')).toBe(950000);
    expect(standardFeePaise(lmv, 'learning')).toBe(700000);
    expect(standardFeePaise(lmv, 'licence_only')).toBe(350000);
  });

  it('offers a type with classes only where its fee is above 0, and Licence Only for every active class', () => {
    expect(isCategoryOffered(lmv, 'learning_licence')).toBe(true);
    expect(isCategoryOffered(renewal, 'learning_licence')).toBe(false);
    expect(isCategoryOffered(renewal, 'learning')).toBe(false);
    expect(isCategoryOffered(renewal, 'licence_only')).toBe(true);
    expect(isCategoryOffered({ ...lmv, active: false }, 'licence_only')).toBe(false);
  });

  it('lists the types that at least one active class offers', () => {
    expect(offeredCategories([lmv, renewal])).toEqual(['learning_licence', 'learning', 'licence_only']);
    expect(offeredCategories([renewal])).toEqual(['licence_only']);
    expect(offeredCategories([{ ...lmv, active: false }])).toEqual([]);
  });
});

describe('past students (BR-STU-15, D-091)', () => {
  const classes = (done: number) => ({ total_classes: 25, completed_classes: done });

  it('is a type with a licence whose licence is issued', () => {
    expect(isPastStudent({ category: 'learning_licence', stage: 'licence_issued', classes: classes(25) })).toBe(true);
    expect(isPastStudent({ category: 'licence_only', stage: 'licence_issued', classes: null })).toBe(true);
    expect(isPastStudent({ category: 'learning_licence', stage: 'test_passed', classes: classes(25) })).toBe(false);
    expect(isPastStudent({ category: 'licence_only', stage: 'learners_passed', classes: null })).toBe(false);
  });

  it('is a Learning student who finished every class, and no other', () => {
    expect(isPastStudent({ category: 'learning', stage: 'enrolled', classes: classes(25) })).toBe(true);
    expect(isPastStudent({ category: 'learning', stage: 'enrolled', classes: classes(24) })).toBe(false);
    expect(isPastStudent({ category: 'learning', stage: 'enrolled', classes: { total_classes: 0, completed_classes: 0 } })).toBe(false);
    // Finished classes do not make a student with a licence past: the licence does.
    expect(isPastStudent({ category: 'learning_licence', stage: 'enrolled', classes: classes(25) })).toBe(false);
  });

  it('is current again when extra classes are added or the stage moves back', () => {
    expect(isPastStudent({ category: 'learning', stage: 'enrolled', classes: { total_classes: 27, completed_classes: 25 } })).toBe(false);
    expect(isPastStudent({ category: 'learning_licence', stage: 'test_passed', classes: classes(25) })).toBe(false);
  });
});

describe('instructor add-student switches (BR-STU-18)', () => {
  it('allows only the types that are switched on', () => {
    const permissions = { add_students: ['learning' as const] };
    expect(canAddCategory(permissions, 'learning')).toBe(true);
    expect(canAddCategory(permissions, 'learning_licence')).toBe(false);
    expect(canAddCategory(null, 'learning')).toBe(false);
    expect(canAddCategory(undefined, 'learning')).toBe(false);
  });
});

describe('application number before the tests (BR-STU-20, D-105)', () => {
  const without = { category: 'licence_only' as const, licence_app_no: null };
  const withNumber = { category: 'licence_only' as const, licence_app_no: 'KL10/123/2026' };

  it('is needed to set a test date, to record a pass and to move to learners_passed or later', () => {
    expect(needsAppNo(without, { learners_test_date: '2026-12-27' })).toBe(true);
    expect(needsAppNo(without, { learners_passed_on: '2026-12-05' })).toBe(true);
    expect(needsAppNo(without, { test_date: '2026-12-27' })).toBe(true);
    for (const stage of ['learners_passed', 'test_scheduled', 'test_failed', 'test_passed', 'licence_issued'] as const) {
      expect(needsAppNo(without, { stage })).toBe(true);
      expect(needsAppNo(withNumber, { stage })).toBe(false);
    }
    expect(needsAppNo(withNumber, { learners_test_date: '2026-12-27', test_date: '2026-12-28' })).toBe(false);
  });

  it('is not needed to clear a date, to move the stage back, or for a change of nothing', () => {
    expect(needsAppNo(without, { learners_test_date: null })).toBe(false);
    expect(needsAppNo(without, { learners_passed_on: null })).toBe(false);
    expect(needsAppNo(without, { test_date: null })).toBe(false);
    expect(needsAppNo(without, { stage: 'enrolled' })).toBe(false);
    expect(needsAppNo(without, { stage: 'learners_applied' })).toBe(false);
    expect(needsAppNo(without, {})).toBe(false);
  });

  it('counts a number of spaces as no number, and a number sent in the same request as a number', () => {
    expect(needsAppNo({ category: 'learning_licence', licence_app_no: '   ' }, { stage: 'test_passed' })).toBe(true);
    expect(needsAppNo(without, { stage: 'test_passed', licence_app_no: 'KL10/9/2026' })).toBe(false);
    expect(needsAppNo(without, { stage: 'test_passed', licence_app_no: ' ' })).toBe(true);
    // An edit that removes the number together with a change that needs it is refused.
    expect(needsAppNo(withNumber, { stage: 'test_passed', licence_app_no: null })).toBe(true);
  });

  it('is never needed by a Learning student', () => {
    const learning = { category: 'learning' as const, licence_app_no: null };
    expect(needsAppNo(learning, { stage: 'test_passed', test_date: '2026-12-27' })).toBe(false);
  });
});

describe('test lists by day (BR-DSH-08, D-107)', () => {
  const today = '2026-12-20';

  it('T-DSH-16: puts a date under Today, Tomorrow, Next 7 days or no heading', () => {
    expect(testDayBucket('2026-12-19', today)).toBeNull();
    expect(testDayBucket('2026-12-20', today)).toBe('today');
    expect(testDayBucket('2026-12-21', today)).toBe('tomorrow');
    expect(testDayBucket('2026-12-22', today)).toBe('next_7_days');
    expect(testDayBucket('2026-12-27', today)).toBe('next_7_days');
    expect(testDayBucket('2026-12-28', today)).toBeNull();
    expect(testDayBucket(null, today)).toBeNull();
    expect(testDayBucket(undefined, today)).toBeNull();
  });

  it('counts the days across a month end and a year end', () => {
    expect(testDayBucket('2027-01-01', '2026-12-31')).toBe('tomorrow');
    expect(testDayBucket('2027-01-07', '2026-12-31')).toBe('next_7_days');
    expect(testDayBucket('2027-01-08', '2026-12-31')).toBeNull();
    expect(testDayBucket('2028-03-01', '2028-02-28')).toBe('next_7_days');
    expect(testDayBucket('2028-02-29', '2028-02-28')).toBe('tomorrow');
  });

  it('names the three headings in the order the screens show them', () => {
    expect(TEST_DAY_BUCKETS.map(testDayBucketLabel)).toEqual(['Today', 'Tomorrow', 'Next 7 days']);
  });

  it('builds the two lists by date and then by name, leaving out a passed learner and a far date', () => {
    const student = (
      name: string,
      learners_test_date: string | null,
      test_date: string | null,
      learners_passed_on: string | null = null,
    ) => ({ name, learners_test_date, learners_passed_on, test_date });
    const items = [
      student('Zara', '2026-12-25', null),
      student('Manu', '2026-12-21', null),
      student('Passed', '2026-12-20', null, '2026-12-20'),
      student('Old', '2026-12-19', '2026-12-28'),
      student('Sneha', null, '2026-12-23', '2026-11-08'),
      student('Fathima', null, '2026-12-23'),
      student('Faisal', null, '2026-12-21', '2026-11-12'),
      student('Both', '2026-12-20', '2026-12-27'),
    ];
    const lists = upcomingTests(items, today);
    expect(lists.learners.map((s) => s.name)).toEqual(['Both', 'Manu', 'Zara']);
    expect(lists.driving.map((s) => s.name)).toEqual(['Faisal', 'Fathima', 'Sneha', 'Both']);
    expect(upcomingTests([], today)).toEqual({ learners: [], driving: [] });
    // The list given is not reordered.
    expect(items[0].name).toBe('Zara');
  });
});

describe('canConfirmStudentDelete (D-120)', () => {
  it('needs the typed code and a reason of 5 to 200 characters', () => {
    expect(canConfirmStudentDelete('PLK-0042', 'PLK-0042', 'Entered twice')).toBe(true);
    expect(canConfirmStudentDelete('PLK-0042', '  plk-0042 ', 'Entered twice')).toBe(true);
    expect(canConfirmStudentDelete('PLK-0042', 'PLK-0043', 'Entered twice')).toBe(false);
    expect(canConfirmStudentDelete('PLK-0042', '', 'Entered twice')).toBe(false);
    expect(canConfirmStudentDelete('PLK-0042', 'PLK-0042', ' abc  ')).toBe(false);
    expect(canConfirmStudentDelete('PLK-0042', 'PLK-0042', 'x'.repeat(201))).toBe(false);
  });
});

describe('studentDeleteText (D-120)', () => {
  const rahul = {
    name: 'Rahul',
    code: 'PLK-00042',
    category: 'learning_licence' as const,
    money: { paid_paise: 250000 },
    classes: { completed_classes: 12 },
  };

  it('names the student, the money paid and the classes done', () => {
    expect(studentDeleteText(rahul)).toBe(
      'This deletes Rahul (PLK-00042) for good: ₹2,500 paid, 12 classes, messages and group place. It cannot be undone, and totals and reports for past months will change.',
    );
    expect(studentDeleteText({ ...rahul, classes: { completed_classes: 1 } })).toContain(
      '₹2,500 paid, 1 class, messages',
    );
    expect(
      studentDeleteText({ ...rahul, money: { paid_paise: 0 }, classes: { completed_classes: 0 } }),
    ).toContain('₹0 paid, 0 classes, messages');
  });

  it('leaves the classes out for Licence Only', () => {
    expect(studentDeleteText({ ...rahul, category: 'licence_only', classes: null })).toBe(
      'This deletes Rahul (PLK-00042) for good: ₹2,500 paid, messages and group place. It cannot be undone, and totals and reports for past months will change.',
    );
  });
});

describe('road and ground classes (D-147)', () => {
  it('splits the totals into road and ground, and leaves the ground part out when there is none', () => {
    const progress = { total_classes: 30, completed_classes: 13, ground_total: 5, ground_completed: 1 };
    expect(roadAndGround(progress)).toEqual({ road: { total: 25, done: 12 }, ground: { total: 5, done: 1 } });
    expect(classSplitLine(progress)).toBe('Road 12 of 25 · Ground 1 of 5');
    expect(classSplitLine({ total_classes: 25, completed_classes: 12, ground_total: 0, ground_completed: 0 })).toBe(
      'Road 12 of 25',
    );
  });
});
