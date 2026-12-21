import {
  balanceAfter,
  type ClassEntry,
  type ClassProgress,
  type ClassStatus,
  type MessageResult,
  type PaymentStatus,
  type Student,
  type StudentLite,
  type StudentMoney,
  type StudentRef,
  type StudentRow,
} from '@pulikkal/shared';
import type { BranchStore, MockStore } from './store';

export interface StoredClassEntry extends ClassEntry {
  student_id: number;
}

export function computePaymentStatus(totalFeePaise: number, paidPaise: number): PaymentStatus {
  if (totalFeePaise === 0) return 'no_fee';
  if (paidPaise >= totalFeePaise) return 'paid';
  if (paidPaise > 0) return 'partial';
  return 'pending';
}

export function computeClassStatus(completed: number, total: number): ClassStatus {
  if (completed <= 0) return 'not_started';
  if (completed >= total) return 'completed';
  // BR-CLS-09: completed >= 80% of total (rounded down) = "almost"
  if (completed >= Math.floor(total * 0.8)) return 'almost';
  return 'in_progress';
}

export function computeStudentMoney(branch: BranchStore, student: Student): StudentMoney {
  const totalFeePaise = student.money.total_fee_paise;
  let paidPaise = 0;
  for (const p of branch.payments) {
    if (p.student.id !== student.id || p.voided_at !== null) continue;
    if (p.kind === 'payment') paidPaise += p.amount_paise;
    else paidPaise -= p.amount_paise;
  }
  if (paidPaise < 0) paidPaise = 0;
  return {
    total_fee_paise: totalFeePaise,
    paid_paise: paidPaise,
    balance_paise: balanceAfter(totalFeePaise, paidPaise),
    payment_status: computePaymentStatus(totalFeePaise, paidPaise),
  };
}

export function computeClassProgress(
  branch: BranchStore,
  student: Student,
): ClassProgress | null {
  if (student.category !== 'learning' || !student.classes) return null;
  let completed = 0;
  for (const entry of branch.classLog) {
    if (entry.student_id === student.id) completed += entry.delta;
  }
  if (completed < 0) completed = 0;
  return {
    total_classes: student.classes.total_classes,
    hours_per_class: student.classes.hours_per_class,
    completed_classes: completed,
    class_status: computeClassStatus(completed, student.classes.total_classes),
  };
}

export function hydrateStudent(branch: BranchStore, student: Student): Student {
  const cloned = structuredClone(student);
  cloned.money = computeStudentMoney(branch, student);
  cloned.classes = computeClassProgress(branch, student);
  return cloned;
}

export function toStudentRef(s: Student): StudentRef {
  return { id: s.id, code: s.code, name: s.name, whatsapp: s.whatsapp };
}

export function toStudentRow(s: Student): StudentRow {
  return {
    id: s.id,
    code: s.code,
    category: s.category,
    name: s.name,
    whatsapp: s.whatsapp,
    gender: s.gender,
    licence_class: s.licence_class,
    stage: s.stage,
    test_date: s.test_date,
    instructor: s.instructor,
    money: s.money,
    classes: s.classes,
    wa_invalid: s.wa_invalid,
    wa_blocked: s.wa_blocked,
    status: s.status,
    enrol_date: s.enrol_date,
  };
}

export function toStudentLite(s: Student): StudentLite {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    whatsapp: s.whatsapp,
    alt_phone: s.alt_phone,
    gender: s.gender,
    licence_class: s.licence_class,
    stage: s.stage,
    test_date: s.test_date,
    classes: s.classes ?? {
      total_classes: 0,
      hours_per_class: 0,
      completed_classes: 0,
      class_status: 'not_started',
    },
  };
}

export function nextStudentCode(branch: BranchStore): string {
  branch.counters.student += 1;
  return `${branch.code_prefix}-${String(branch.counters.student).padStart(5, '0')}`;
}

export function nextReceiptNo(branch: BranchStore): string {
  branch.counters.receipt += 1;
  return `${branch.code_prefix}-R-${String(branch.counters.receipt).padStart(6, '0')}`;
}

export function computeMessageResult(
  branch: BranchStore,
  store: MockStore,
  student: Student,
  kind: 'welcome' | 'payment' = 'payment',
): MessageResult {
  if (student.wa_invalid) return 'invalid_number';
  if (student.wa_blocked) return 'blocked';
  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  if (!centralBranch || centralBranch.wa_sender_id === null) return 'no_sender';
  if (kind === 'welcome' && !branch.settings.welcome.send_on_enrol) return 'off';
  return 'queued';
}

export function findStudentRaw(branch: BranchStore, id: number): Student | undefined {
  return branch.students.find((x) => x.id === id);
}
