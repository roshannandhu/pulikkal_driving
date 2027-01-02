import { deriveGroupState } from '../../lib/group-rules';
import { isPastStudent } from '@pulikkal/shared/student-rules';
import type {
  AuditEntry,
  ClassProgress,
  ClassStatus,
  GroupGender,
  Payment,
  PaymentStatus,
  Ref,
  SearchResultItem,
  Student,
  StudentCategory,
  StudentGender,
  StudentGroup,
  StudentListRow,
  StudentLite,
  StudentMoney,
  StudentRef,
  StudentRow,
  StudentSafety,
  StudentStage,
  StudentStatus,
} from '@pulikkal/shared/types';
import type { auditLog, payments } from '../../db/branch.schema';
import { AppError } from '../../lib/errors';

export interface StudentJoinedRow {
  id: number;
  uid: string;
  code: string;
  category: string;
  name: string;
  whatsapp: string;
  alt_phone: string | null;
  gender: string | null;
  dob: string | null;
  address: string | null;
  licence_class: string;
  licence_app_no: string | null;
  stage: string;
  enrol_date: string;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  licence_no: string | null;
  licence_issued_on: string | null;
  instructor_staff_id: number | null;
  total_fee_paise: number;
  discount_paise: number;
  discount_reason: string | null;
  paid_paise: number;
  total_classes: number;
  hours_per_class: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
  wa_blocked: number;
  wa_invalid: number;
  notes: string | null;
  status: string;
  archived_at: string | null;
  archived_reason: string | null;
  created_at: string;
  created_by_name: string;
  instructor_name: string | null;
  group_id: number | null;
  group_name: string | null;
  group_gender: string | null;
  gm_wa_added_at: string | null;
  gm_add_queued_at: string | null;
  gm_invite_sent_at: string | null;
  safety_state: 'attended' | 'invited' | 'none';
  safety_date: string | null;
  // D-133: the total of the student's collection requests that wait for approval. Only the student
  // queries select it; a row built elsewhere (the dashboard test lists) has none, which reads as 0.
  pending_collection_paise?: number;
}

export function computePaymentStatus(totalFeePaise: number, paidPaise: number): PaymentStatus {
  if (totalFeePaise === 0) return 'no_fee';
  if (paidPaise === 0) return 'pending';
  if (paidPaise >= totalFeePaise) return 'paid';
  return 'partial';
}

export function computeClassStatus(completed: number, total: number): ClassStatus {
  if (completed <= 0) return 'not_started';
  if (completed >= total) return 'completed';
  if (completed >= Math.floor(total * 0.8)) return 'almost';
  return 'in_progress';
}

export function computeStudentMoney(totalFeePaise: number, paidPaise: number): StudentMoney {
  const balancePaise = Math.max(0, totalFeePaise - paidPaise);
  return {
    total_fee_paise: totalFeePaise,
    paid_paise: paidPaise,
    balance_paise: balancePaise,
    payment_status: computePaymentStatus(totalFeePaise, paidPaise),
  };
}

/** The class figures of a student row; D-147 adds the ground part of the two counts. */
export interface ClassFiguresRow {
  category: string;
  total_classes: number;
  hours_per_class: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
}

export function computeClassProgress(row: ClassFiguresRow): ClassProgress | null {
  if ((row.category as StudentCategory) === 'licence_only') {
    return null;
  }
  return {
    total_classes: row.total_classes,
    hours_per_class: row.hours_per_class,
    completed_classes: row.completed_classes,
    ground_total: row.ground_total,
    ground_completed: row.ground_completed,
    class_status: computeClassStatus(row.completed_classes, row.total_classes),
  };
}

export function computePastFlag(row: {
  category: string;
  stage: string;
  total_classes: number;
  completed_classes: number;
}): boolean {
  const category = row.category as StudentCategory;
  const stage = row.stage as StudentStage;
  const classes =
    category === 'licence_only'
      ? null
      : { total_classes: row.total_classes, completed_classes: row.completed_classes };
  return isPastStudent({ category, stage, classes });
}

/**
 * BR-STU-13 (D-136): an instructor reaches every current student of the branch, of every type: active and
 * not a past student. A past or an archived student, or a user with no staff record, is FORBIDDEN.
 */
export function assertInstructorReach(
  actor: { staff_id: number | null },
  row: { status: string; category: string; stage: string; total_classes: number; completed_classes: number },
): void {
  if (actor.staff_id === null || row.status !== 'active' || computePastFlag(row)) {
    throw new AppError('FORBIDDEN');
  }
}

export function toInstructorRef(staffId: number | null, staffName: string | null): Ref | null {
  if (staffId === null || staffName === null) return null;
  return { id: staffId, name: staffName };
}

export function toStudentRef(row: Pick<StudentJoinedRow, 'id' | 'code' | 'name' | 'whatsapp'>): StudentRef {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    whatsapp: row.whatsapp,
  };
}

/**
 * The student's group with its chip and the "Wrong group" mark (BR-GRP-17, D-129), for staff rows only: an
 * instructor's `StudentLite` has no group. A group that is archived reads as no group, as before.
 */
export function toStudentGroup(row: StudentJoinedRow): StudentGroup | null {
  if (row.group_id === null || row.group_name === null) return null;
  return {
    id: row.group_id,
    name: row.group_name,
    ...deriveGroupState(
      { wa_added_at: row.gm_wa_added_at, add_queued_at: row.gm_add_queued_at, invite_sent_at: row.gm_invite_sent_at },
      row.gender as GroupGender | null,
      row.group_gender as GroupGender | null,
    ),
  };
}

export function toStudent(row: StudentJoinedRow): Student {
  const category = row.category as StudentCategory;
  const stage = row.stage as StudentStage;
  const classes = computeClassProgress(row);
  const safety: StudentSafety = {
    state: row.safety_state,
    date: row.safety_date,
  };

  return {
    id: row.id,
    code: row.code,
    category,
    name: row.name,
    whatsapp: row.whatsapp,
    alt_phone: row.alt_phone,
    gender: row.gender as StudentGender | null,
    dob: row.dob,
    address: row.address,
    licence_class: row.licence_class,
    licence_app_no: row.licence_app_no,
    stage,
    enrol_date: row.enrol_date,
    learners_test_date: row.learners_test_date,
    learners_passed_on: row.learners_passed_on,
    test_date: row.test_date,
    instructor: toInstructorRef(row.instructor_staff_id, row.instructor_name),
    licence_no: row.licence_no,
    licence_issued_on: row.licence_issued_on,
    money: computeStudentMoney(row.total_fee_paise, row.paid_paise),
    discount_paise: row.discount_paise,
    discount_reason: row.discount_reason,
    classes,
    past: computePastFlag(row),
    wa_blocked: row.wa_blocked === 1,
    wa_invalid: row.wa_invalid === 1,
    notes: row.notes,
    status: row.status as StudentStatus,
    archived_at: row.archived_at,
    archived_reason: row.archived_reason,
    group: toStudentGroup(row),
    safety,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
  };
}

export function toStudentRow(row: StudentJoinedRow): StudentRow {
  const category = row.category as StudentCategory;
  const stage = row.stage as StudentStage;
  return {
    id: row.id,
    code: row.code,
    category,
    name: row.name,
    whatsapp: row.whatsapp,
    gender: row.gender as StudentGender | null,
    licence_class: row.licence_class,
    stage,
    test_date: row.test_date,
    learners_test_date: row.learners_test_date,
    learners_passed_on: row.learners_passed_on,
    instructor: toInstructorRef(row.instructor_staff_id, row.instructor_name),
    licence_no: row.licence_no,
    licence_issued_on: row.licence_issued_on,
    money: computeStudentMoney(row.total_fee_paise, row.paid_paise),
    classes: computeClassProgress(row),
    past: computePastFlag(row),
    wa_invalid: row.wa_invalid === 1,
    wa_blocked: row.wa_blocked === 1,
    status: row.status as StudentStatus,
    enrol_date: row.enrol_date,
  };
}

/** The rows of EP-STU-01 for staff and the Super Admin (D-129): a `StudentRow` with the group. */
export function toStudentListRow(row: StudentJoinedRow): StudentListRow {
  return { ...toStudentRow(row), group: toStudentGroup(row) };
}

export function toStudentLite(row: StudentJoinedRow, extraClassFeePaise: number): StudentLite {
  // Null for a Licence Only student (D-136: instructors see those students too).
  const classes = computeClassProgress(row);
  return {
    id: row.id,
    code: row.code,
    category: row.category as StudentCategory,
    name: row.name,
    whatsapp: row.whatsapp,
    alt_phone: row.alt_phone,
    gender: row.gender as StudentGender | null,
    licence_class: row.licence_class,
    stage: row.stage as StudentStage,
    learners_test_date: row.learners_test_date,
    learners_passed_on: row.learners_passed_on,
    test_date: row.test_date,
    classes,
    balance_paise: Math.max(0, row.total_fee_paise - row.paid_paise),
    extra_class_fee_paise: extraClassFeePaise,
    pending_collection_paise: Number(row.pending_collection_paise ?? 0),
  };
}

export function toSearchResultItem(row: StudentJoinedRow): SearchResultItem {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    whatsapp: row.whatsapp,
    category: row.category as StudentCategory,
    status: row.status as StudentStatus,
    past: computePastFlag(row),
  };
}

export function toPublicPayment(
  row: typeof payments.$inferSelect,
  student: StudentRef,
  collectedBy: Ref | null = null,
): Payment {
  return {
    id: row.id,
    kind: row.kind as 'payment' | 'refund',
    receipt_no: row.receipt_no,
    student,
    amount_paise: row.amount_paise,
    method: row.method as Payment['method'],
    reference: row.reference,
    note: row.note,
    paid_on: row.paid_on,
    opening: row.opening === 1,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    voided_at: row.voided_at,
    voided_by_name: row.voided_by_name,
    void_reason: row.void_reason,
    collected_by: collectedBy,
    handed_over_on: null,
  };
}

export function toPublicAuditEntry(
  row: typeof auditLog.$inferSelect,
  student: StudentRef | null,
): AuditEntry {
  return {
    id: row.id,
    at: row.at,
    actor_name: row.actor_name,
    actor_role: row.actor_role as AuditEntry['actor_role'],
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    student,
    summary: row.summary,
    before: row.before_json ? (JSON.parse(row.before_json) as Record<string, unknown>) : null,
    after: row.after_json ? (JSON.parse(row.after_json) as Record<string, unknown>) : null,
    client: (row.client as AuditEntry['client']) ?? null,
  };
}
