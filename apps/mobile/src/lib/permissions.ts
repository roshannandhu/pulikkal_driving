// Pure logic of the owner's "What {name} may do" card (docs/10 MOB-STAFF, BR-STU-18, D-093): the patch that
// EP-STF-04 takes and the toast after it. No React and no Expo imports, so Vitest runs it (D-079).
import {
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  type InstructorPermissions,
  type StudentCategory,
} from '@pulikkal/shared';

export type PermissionChange =
  | { kind: 'collect_fees' | 'add_extra_classes'; on: boolean }
  | { kind: 'type'; category: StudentCategory; on: boolean };

// `add_students` is sent whole, in the order of docs/07 section 8, with the changed type switched.
export function permissionPatch(
  current: InstructorPermissions,
  change: PermissionChange,
): Partial<InstructorPermissions> {
  if (change.kind === 'type') {
    return {
      add_students: STUDENT_CATEGORIES.filter((category) =>
        category === change.category ? change.on : current.add_students.includes(category),
      ),
    };
  }
  return { [change.kind]: change.on };
}

export function permissionNotice(change: PermissionChange, name: string): string {
  const what =
    change.kind === 'type'
      ? `Adding ${studentCategoryLabel(change.category)} students`
      : change.kind === 'collect_fees'
        ? 'Taking fees'
        : 'Adding extra classes';
  return `${what} is now ${change.on ? 'on' : 'off'} for ${name}`;
}
