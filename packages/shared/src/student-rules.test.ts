import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDENT_CATEGORY,
  STUDENT_CATEGORIES,
  canAddCategory,
  categoryHasClasses,
  categoryHasLicence,
  isCategoryOffered,
  isPastStudent,
  offeredCategories,
  standardFeePaise,
  studentCategoryLabel,
  studentMarkVariant,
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
