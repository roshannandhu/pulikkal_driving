/**
 * The rules about student types, written once (D-090, D-091; docs/04 BR-STU-02, BR-STU-05,
 * BR-STU-15). Mock API, web and Android all call these functions; none of them re-writes the rules.
 */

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
