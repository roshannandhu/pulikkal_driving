import {
  balanceAfter,
  formatTemplateValues,
  renderTemplate,
  TEMPLATE_DEFAULTS,
  todayIST,
  type ClassEntry,
  type ClassProgress,
  type ClassStatus,
  type Estimate,
  type Group,
  type GroupMember,
  type MessageResult,
  type OutboxItem,
  type PaymentStatus,
  type Queued,
  type SkipReason,
  type Student,
  type StudentLite,
  type StudentMoney,
  type StudentRef,
  type StudentRow,
  type StudentSafety,
  type TemplateKind,
  type TemplateValueInput,
} from '@pulikkal/shared';
import type { StoredGroup, StoredGroupMember, StoredOutboxItem, StoredSafetyClass } from './seed';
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

export function deriveStudentSafety(branch: BranchStore, studentId: number): StudentSafety {
  const rows = branch.attendance.filter((a) => a.student_id === studentId);
  let attendedDate: string | null = null;
  let invitedDate: string | null = null;
  for (const row of rows) {
    const cls = branch.safetyClasses.find((c) => c.id === row.class_id);
    if (!cls || cls.status === 'cancelled') continue;
    if (row.status === 'present') {
      if (!attendedDate || cls.class_date > attendedDate) attendedDate = cls.class_date;
    } else if (row.status === 'invited' && cls.status === 'scheduled') {
      if (!invitedDate || cls.class_date < invitedDate) invitedDate = cls.class_date;
    }
  }
  if (attendedDate) return { state: 'attended', date: attendedDate };
  if (invitedDate) return { state: 'invited', date: invitedDate };
  return { state: 'none', date: null };
}

export function hydrateStudent(branch: BranchStore, student: Student): Student {
  const cloned = structuredClone(student);
  cloned.money = computeStudentMoney(branch, student);
  cloned.classes = computeClassProgress(branch, student);
  const membership = branch.groupMembers.find((m) => m.student_id === student.id);
  const group = membership ? branch.groups.find((g) => g.id === membership.group_id) : undefined;
  cloned.group = group ? { id: group.id, name: group.name } : null;
  cloned.safety = deriveStudentSafety(branch, student.id);
  return cloned;
}

export function resolveSafetyClassView(branch: BranchStore, cls: StoredSafetyClass) {
  const rows = branch.attendance.filter((a) => a.class_id === cls.id);
  return {
    id: cls.id,
    name: cls.name,
    class_date: cls.class_date,
    start_time: cls.start_time,
    place: cls.place,
    note: cls.note,
    reminders: cls.reminders.map((r) => ({ ...r })),
    status: cls.status,
    copied_from_id: cls.copied_from_id,
    counts: {
      invited: rows.length,
      present: rows.filter((r) => r.status === 'present').length,
      absent: rows.filter((r) => r.status === 'absent').length,
    },
  };
}

export function toPublicOutboxItem(row: StoredOutboxItem): OutboxItem {
  const { related_type: _rt, related_id: _ri, ...rest } = row;
  return structuredClone(rest);
}

/**
 * Clock-based group creation state (docs/17 §2.3 rule 4, zero timers):
 * a `creating` group becomes `ready` with an invite link 5 seconds after creation.
 */
export function resolveGroupView(branch: BranchStore, group: StoredGroup, now: Date): Group {
  if (group.wa_status === 'creating') {
    const elapsedMs = now.getTime() - Date.parse(group.created_at);
    if (elapsedMs >= 5000) {
      group.wa_status = 'ready';
      group.wa_error = null;
      group.invite_link = `https://chat.whatsapp.com/mock-${branch.code_prefix.toLowerCase()}-${group.gender}-${group.id}`;
    }
  }
  const members = branch.groupMembers.filter((m) => m.group_id === group.id);
  return {
    id: group.id,
    name: group.name,
    gender: group.gender,
    start_date: group.start_date,
    end_date: group.end_date,
    wa_status: group.wa_status,
    invite_link: group.invite_link,
    wa_error: group.wa_error,
    archived: group.archived,
    member_count: members.length,
    invited_count: members.filter((m) => m.invite_sent_at !== null).length,
  };
}

export function toGroupMember(branch: BranchStore, row: StoredGroupMember): GroupMember | null {
  const student = branch.students.find((s) => s.id === row.student_id);
  if (!student) return null;
  return {
    student: toStudentRef(student),
    source: row.source,
    added_at: row.added_at,
    added_by_name: row.added_by_name,
    invite_sent_at: row.invite_sent_at,
  };
}

export function mockEstimate(count: number, now: Date, paused = false): Estimate {
  if (paused) {
    return {
      count,
      minutes: -1,
      finishes_at: now.toISOString(),
      spills_to_next_day: false,
    };
  }
  const minutes = count === 0 ? 0 : Math.ceil((count * 20) / 60);
  const finishesAt = new Date(now.getTime() + minutes * 60_000);
  return {
    count,
    minutes,
    finishes_at: finishesAt.toISOString(),
    spills_to_next_day: todayIST(finishesAt) !== todayIST(now),
  };
}

export function isBranchSenderPaused(branch: BranchStore, store: MockStore): boolean {
  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  const sender =
    centralBranch?.wa_sender_id != null
      ? store.central.senders.find((s) => s.id === centralBranch.wa_sender_id)
      : undefined;
  return Boolean(sender?.paused);
}

export function queueGroupInvites(
  branch: BranchStore,
  store: MockStore,
  group: StoredGroup,
  members: StoredGroupMember[],
  actorName: string | null,
  dryRun: boolean,
): Queued {
  const now = store.clock();
  const skipped: { student: StudentRef; reason: SkipReason }[] = [];
  let eligible = 0;

  for (const member of members) {
    const student = findStudentRaw(branch, member.student_id);
    if (!student) continue;
    if (student.status === 'archived') {
      skipped.push({ student: toStudentRef(student), reason: 'archived' });
      continue;
    }
    if (student.wa_invalid) {
      skipped.push({ student: toStudentRef(student), reason: 'invalid_number' });
      continue;
    }
    if (student.wa_blocked) {
      skipped.push({ student: toStudentRef(student), reason: 'blocked' });
      continue;
    }
    eligible += 1;
    if (!dryRun) {
      enqueueMockOutbox(branch, store, {
        kind: 'group_invite',
        student,
        values: { group_name: group.name, group_link: group.invite_link ?? '' },
        actorName,
      });
      member.invite_sent_at = now.toISOString();
    }
  }

  return {
    queued: dryRun ? 0 : eligible,
    skipped,
    estimate: mockEstimate(eligible, now),
  };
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

export function toStudentLite(branch: BranchStore, s: Student): StudentLite {
  const extraClassFee =
    branch.settings.licence_classes.find((c) => c.code === s.licence_class)
      ?.extra_class_fee_paise ?? 0;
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
    balance_paise: s.money.balance_paise,
    extra_class_fee_paise: extraClassFee,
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
  kind: 'welcome' | 'payment' | 'fee_reminder' = 'payment',
): MessageResult {
  if (student.wa_invalid) return 'invalid_number';
  if (student.wa_blocked) return 'blocked';
  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  if (!centralBranch || centralBranch.wa_sender_id === null) return 'no_sender';
  if (kind === 'welcome' && !branch.settings.welcome.send_on_enrol) return 'off';
  if (kind === 'fee_reminder' && !branch.settings.fee_reminder.enabled) return 'off';
  return 'queued';
}

export function findStudentRaw(branch: BranchStore, id: number): Student | undefined {
  return branch.students.find((x) => x.id === id);
}

const TEMPLATE_PRIORITY: Record<TemplateKind, number> = {
  payment_received: 1,
  payment_cancelled: 1,
  refund_issued: 1,
  welcome: 2,
  group_invite: 2,
  extra_classes: 2,
  safety_class_reminder: 3,
  safety_class_changed: 3,
  safety_class_cancelled: 3,
  fee_reminder: 4,
};

export function enqueueMockOutbox(
  branch: BranchStore,
  store: MockStore,
  args: {
    kind: TemplateKind;
    student: Student;
    values: TemplateValueInput;
    actorName?: string | null;
    related_type?: string | null;
    related_id?: number | null;
  },
): StoredOutboxItem {
  const tpl = branch.templates.find((t) => t.kind === args.kind);
  const bodyTemplate = tpl?.body ?? TEMPLATE_DEFAULTS[args.kind];
  const body = renderTemplate(
    bodyTemplate,
    formatTemplateValues({
      student_name: args.student.name,
      student_code: args.student.code,
      branch_name: branch.settings.profile.name,
      branch_phone: branch.settings.profile.phone,
      ...args.values,
    }),
  );
  const id = branch.nextOutboxId++;
  const nowIso = store.clock().toISOString();
  const row: StoredOutboxItem = {
    id,
    uid: `${branch.code_prefix.toLowerCase()}-msg-${id}`,
    template_kind: args.kind,
    target_type: 'phone',
    target: args.student.whatsapp,
    student: toStudentRef(args.student),
    body,
    priority: TEMPLATE_PRIORITY[args.kind],
    status: 'pending',
    attempts: 0,
    last_error: null,
    send_after: nowIso,
    expires_at: null,
    sent_at: null,
    delivered_at: null,
    created_at: nowIso,
    created_by_name: args.actorName ?? null,
    manual_link: `https://wa.me/91${args.student.whatsapp}?text=${encodeURIComponent(body)}`,
    ...(args.related_type ? { related_type: args.related_type } : {}),
    ...(args.related_id != null ? { related_id: args.related_id } : {}),
  };
  branch.outbox.unshift(row);
  return row;
}
