import type {
  InstructorPermissions,
  Role,
  Staff,
  StaffListItem,
  StaffLoginInfo,
  StudentCategory,
} from '@pulikkal/shared/types';
import type { StaffDbRow } from './queries';

export function buildInstructorPermissions(row: {
  can_collect_fees: number;
  can_add_extra_classes: number;
  can_add_learning_licence: number;
  can_add_learning: number;
  can_add_licence_only: number;
}): InstructorPermissions {
  const addStudents: StudentCategory[] = [];
  if (row.can_add_learning_licence === 1) addStudents.push('learning_licence');
  if (row.can_add_learning === 1) addStudents.push('learning');
  if (row.can_add_licence_only === 1) addStudents.push('licence_only');

  return {
    collect_fees: row.can_collect_fees === 1,
    add_extra_classes: row.can_add_extra_classes === 1,
    add_students: addStudents,
  };
}

export function toPublicStaff(row: StaffDbRow): Staff {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    designation: row.designation,
    is_instructor: row.is_instructor === 1,
    monthly_salary_paise: row.monthly_salary_paise,
    join_date: row.join_date,
    address: row.address,
    notes: row.notes,
    user_id: row.user_id,
    active: row.active === 1,
    permissions: buildInstructorPermissions(row),
  };
}

export function toPublicStaffListItem(row: StaffDbRow, studentsAssigned: number): StaffListItem {
  return {
    ...toPublicStaff(row),
    students_assigned: studentsAssigned,
  };
}

export function toStaffLoginInfo(
  row: { email: string; role: string; active: number } | null,
): StaffLoginInfo | null {
  if (!row) return null;
  return {
    email: row.email,
    role: row.role as Role,
    active: row.active === 1,
  };
}
