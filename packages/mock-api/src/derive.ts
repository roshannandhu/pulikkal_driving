import {
  balanceAfter,
  categoryHasClasses,
  deriveGroupState,
  feeAfterDiscount,
  formatTemplateValues,
  isCategoryOffered,
  isGroupUsable,
  isPastStudent,
  STUDENT_CATEGORIES,
  renderTemplate,
  standardFeePaise,
  TEMPLATE_DEFAULTS,
  todayIST,
  type ClassEntry,
  type ClassProgress,
  type ClassStatus,
  type Estimate,
  type Group,
  type GroupGender,
  type GroupMember,
  type GroupStep,
  type InstructorPermissions,
  type MessageResult,
  type OutboxItem,
  type Payment,
  type PaymentStatus,
  type Queued,
  type EnrolOption,
  type Ref,
  type SkipReason,
  type Staff,
  type Student,
  type StudentCategory,
  type StudentGender,
  type StudentListRow,
  type StudentLite,
  type StudentMoney,
  type StudentRef,
  type StudentRow,
  type StudentSafety,
  type TemplateKind,
  type TemplateValueInput,
} from '@pulikkal/shared';
import type {
  StoredGroup,
  StoredGroupMember,
  StoredOutboxItem,
  StoredSafetyClass,
  StoredSender,
  StoredUser,
} from './seed';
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
  if (!categoryHasClasses(student.category) || !student.classes) return null;
  // D-147: the totals count both kinds; the ground part is summed apart.
  let completed = 0;
  let groundCompleted = 0;
  for (const entry of branch.classLog) {
    if (entry.student_id !== student.id) continue;
    completed += entry.delta;
    if (entry.class_type === 'ground') groundCompleted += entry.delta;
  }
  if (completed < 0) completed = 0;
  if (groundCompleted < 0) groundCompleted = 0;
  return {
    total_classes: student.classes.total_classes,
    hours_per_class: student.classes.hours_per_class,
    completed_classes: completed,
    ground_total: student.classes.ground_total ?? 0,
    ground_completed: groundCompleted,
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
  // BR-STU-15: computed from the type, the stage and the class count, never stored.
  cloned.past = isPastStudent({
    category: cloned.category,
    stage: cloned.stage,
    classes: cloned.classes,
  });
  const membership = branch.groupMembers.find((m) => m.student_id === student.id);
  const group = membership ? branch.groups.find((g) => g.id === membership.group_id) : undefined;
  // BR-GRP-17, D-129: the chip and the mark are derived here, from the member's timestamps and the genders.
  cloned.group =
    group && membership && !group.archived
      ? { id: group.id, name: group.name, ...deriveGroupState(membership, student.gender, group.gender) }
      : null;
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
    // D-143, BR-SAF-10: the groups the class tells on WhatsApp, in id order as the server gives them.
    groups: branch.groups
      .filter((g) => cls.group_ids.includes(g.id))
      .map((g) => ({ id: g.id, name: g.name }))
      .sort((a, b) => a.id - b.id),
  };
}

/** The mock keeps no WhatsApp JID: an announcement in a group chat names the chat by this made-up one. */
export function mockGroupJid(branch: BranchStore, groupId: number): string {
  return `${branch.code_prefix}-group-${groupId}@g.us`;
}

export function toPublicOutboxItem(branch: BranchStore, row: StoredOutboxItem): OutboxItem {
  const { related_type: _rt, related_id: _ri, dedupe_key: _dk, ...rest } = row;
  // D-143: for a group row, the group whose link (or made-up JID) is the target. Looked up when read, so
  // it is null once no group has that link any more.
  const group =
    row.target_type === 'group'
      ? branch.groups.find(
          (g) => g.invite_link === row.target || mockGroupJid(branch, g.id) === row.target,
        )
      : undefined;
  return { ...structuredClone(rest), group_name: group?.name ?? null };
}

/** The two timed changes of a group take this long (docs/17 section 2.3 rule 4). */
const SETTLE_MS = 5000;

/**
 * The one sample student whom WhatsApp does not let be added (the person's own setting): a direct add
 * for them ends `refused` and the link is queued, so that the case can be seen (docs/17 section 2.3).
 */
export const MOCK_ADD_REFUSED_CODE = 'PLK-00012';

/**
 * Clock-based group state (docs/17 section 2.3 rule 4, zero timers). A `creating` group becomes `ready`
 * with an invite link 5 seconds after creation, and the members waiting for it are brought in at that
 * moment (BR-WA-50). A direct add is settled 5 seconds after it was queued (BR-WA-54, D-103).
 */
export function resolveGroupView(
  branch: BranchStore,
  group: StoredGroup,
  now: Date,
  store: MockStore,
): Group {
  if (group.wa_status === 'creating') {
    const elapsedMs = now.getTime() - Date.parse(group.created_at);
    if (elapsedMs >= SETTLE_MS) {
      group.wa_status = 'ready';
      group.wa_error = null;
      group.invite_link = `https://chat.whatsapp.com/mock-${branch.code_prefix.toLowerCase()}-${group.gender}-${group.id}`;
      bringWaitingIn(branch, store, group, null);
    }
  }
  settleAdds(branch, store, group, now);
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
    members_checked_at: group.members_checked_at,
    archived: group.archived,
    member_count: members.length,
    invited_count: members.filter((m) => m.invite_sent_at !== null).length,
    added_count: members.filter((m) => m.wa_added_at !== null).length,
    // BR-GRP-04: members who need a person: not added, no add queued and no link sent.
    waiting_count: members.filter(needsAPerson).length,
    direct_add: groupDirectAdd(branch, store, group),
  };
}

/** BR-GRP-04: not added, no add queued and no link sent: the members who need a person (`waiting_count`). */
export function needsAPerson(m: StoredGroupMember): boolean {
  return m.wa_added_at === null && m.add_queued_at === null && m.invite_sent_at === null;
}

/**
 * BR-GRP-17, D-129: the member has not joined: `to_add` or `link_sent`. These are the members the alert
 * `GROUP_TO_ADD` counts and "Bring in" takes (BR-GRP-16).
 */
export function hasNotJoined(m: StoredGroupMember): boolean {
  return m.wa_added_at === null && m.add_queued_at === null;
}

/**
 * BR-WA-54: a queued add ends. The member is in the group; for the sample student whom WhatsApp does
 * not let be added it ends `refused`, and the link is queued instead (BR-WA-46).
 */
function settleAdds(branch: BranchStore, store: MockStore, group: StoredGroup, now: Date): void {
  for (const member of branch.groupMembers) {
    if (member.group_id !== group.id || member.add_queued_at === null) continue;
    if (now.getTime() - Date.parse(member.add_queued_at) < SETTLE_MS) continue;
    member.add_queued_at = null;
    const student = findStudentRaw(branch, member.student_id);
    if (student?.code === MOCK_ADD_REFUSED_CODE) {
      member.add_error = 'refused';
      queueGroupInvites(branch, store, group, [member], null, false);
    } else {
      member.add_error = null;
      member.wa_added_at = now.toISOString();
    }
  }
}

export function toGroupMember(branch: BranchStore, row: StoredGroupMember): GroupMember | null {
  const student = branch.students.find((s) => s.id === row.student_id);
  if (!student) return null;
  const group = branch.groups.find((g) => g.id === row.group_id);
  return {
    student: toStudentRef(student),
    source: row.source,
    added_at: row.added_at,
    added_by_name: row.added_by_name,
    invite_sent_at: row.invite_sent_at,
    wa_added_at: row.wa_added_at,
    add_queued_at: row.add_queued_at,
    add_error: row.add_error,
    ...deriveGroupState(row, student.gender, group?.gender ?? null),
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

/** BR-WA-04: the WhatsApp number this branch uses, when it has one. */
export function branchSender(branch: BranchStore, store: MockStore): StoredSender | undefined {
  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  return centralBranch?.wa_sender_id != null
    ? store.central.senders.find((s) => s.id === centralBranch.wa_sender_id)
    : undefined;
}

/** BR-GRP-01: whether the branch has a connected WhatsApp sender, so a group can be created now. */
export function branchHasConnectedSender(branch: BranchStore, store: MockStore): boolean {
  return branchSender(branch, store)?.status === 'connected';
}

export function isBranchSenderPaused(branch: BranchStore, store: MockStore): boolean {
  return Boolean(branchSender(branch, store)?.paused);
}

/** BR-WA-52: the group has a link and the branch's number adds students directly. */
export function groupDirectAdd(branch: BranchStore, store: MockStore, group: StoredGroup): boolean {
  return (
    isGroupUsable(group.wa_status) &&
    group.invite_link !== null &&
    (branchSender(branch, store)?.adds_per_day ?? 0) > 0
  );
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
    // BR-GRP-06: a student gets at most one link on a business date.
    if (member.invite_sent_at !== null && todayIST(new Date(member.invite_sent_at)) === todayIST(now)) {
      skipped.push({ student: toStudentRef(student), reason: 'already_today' });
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

/**
 * BR-GRP-04 (D-103): brings one member into the WhatsApp group and names the step taken, the first of
 * these that applies: the group has no link yet (wait); the software may not or cannot reach the student
 * (staff); direct adding is switched off (the link, as under D-100); the day's adds are used up (staff);
 * otherwise a direct add is queued. A member who is added, being added or already has the link is left
 * as they are.
 */
export function bringIntoGroup(
  branch: BranchStore,
  store: MockStore,
  group: StoredGroup,
  member: StoredGroupMember,
  actorName: string | null,
): GroupStep {
  if (member.wa_added_at !== null) return 'in_group';
  if (member.add_queued_at !== null) return 'adding';
  if (member.invite_sent_at !== null) return 'link_sent';
  if (!isGroupUsable(group.wa_status) || group.invite_link === null) return 'waiting_for_group';

  const student = findStudentRaw(branch, member.student_id);
  const sender = branchSender(branch, store);
  if (!student || student.status === 'archived' || student.wa_invalid || student.wa_blocked || !sender) {
    return 'needs_staff';
  }
  if (sender.adds_per_day === 0) {
    queueGroupInvites(branch, store, group, [member], actorName, false);
    return 'link_sent';
  }
  // BR-WA-52: the count is raised when the add is queued, not when it is done.
  if (sender.added_today >= sender.adds_per_day) return 'limit_reached';
  sender.added_today += 1;
  member.add_queued_at = store.clock().toISOString();
  member.add_error = null;
  return 'adding';
}

/**
 * BR-GRP-04: when a group becomes usable, the members who need a person are brought in. Returns the
 * number for whom an add or the link was queued (`brought_in` of EP-GRP-04).
 */
export function bringWaitingIn(
  branch: BranchStore,
  store: MockStore,
  group: StoredGroup,
  actorName: string | null,
): number {
  if (!isGroupUsable(group.wa_status) || group.invite_link === null) return 0;
  return branch.groupMembers
    .filter((m) => m.group_id === group.id && needsAPerson(m))
    .sort((a, c) => a.id - c.id)
    .map((m) => bringIntoGroup(branch, store, group, m, actorName))
    .filter((step) => step === 'adding' || step === 'link_sent').length;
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
    learners_test_date: s.learners_test_date,
    learners_passed_on: s.learners_passed_on,
    instructor: s.instructor,
    licence_no: s.licence_no,
    licence_issued_on: s.licence_issued_on,
    money: s.money,
    classes: s.classes,
    past: s.past,
    wa_invalid: s.wa_invalid,
    wa_blocked: s.wa_blocked,
    status: s.status,
    enrol_date: s.enrol_date,
  };
}

/** The rows of EP-STU-01 for staff and the Super Admin (D-129): a `StudentRow` with the group. */
export function toStudentListRow(s: Student): StudentListRow {
  return { ...toStudentRow(s), group: s.group };
}

export function toStudentLite(branch: BranchStore, s: Student): StudentLite {
  const extraClassFee =
    branch.settings.licence_classes.find((c) => c.code === s.licence_class)
      ?.extra_class_fee_paise ?? 0;
  return {
    id: s.id,
    code: s.code,
    category: s.category,
    name: s.name,
    whatsapp: s.whatsapp,
    alt_phone: s.alt_phone,
    gender: s.gender,
    licence_class: s.licence_class,
    stage: s.stage,
    learners_test_date: s.learners_test_date,
    learners_passed_on: s.learners_passed_on,
    test_date: s.test_date,
    // Null for a Licence Only student (D-136).
    classes: s.classes,
    balance_paise: s.money.balance_paise,
    // 0 for Licence Only, which takes no classes (BR-STU-13).
    extra_class_fee_paise: categoryHasClasses(s.category) ? extraClassFee : 0,
    pending_collection_paise: pendingCollectionPaise(branch, s.id),
  };
}

/** D-133: the total of a student's collection requests that wait for approval. */
export function pendingCollectionPaise(branch: BranchStore, studentId: number): number {
  return branch.pendingCollections
    .filter((c) => c.student.id === studentId && c.status === 'pending')
    .reduce((sum, c) => sum + c.amount_paise, 0);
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
  learners_test_reminder: 3,
  driving_test_reminder: 3,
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

/**
 * D-143 (BR-WA-47, BR-WA-48): a message posted in a group chat. The row of `enqueueMockOutbox`, but to the
 * group's link: it has no student, so no manual link, and its text is rendered by the caller.
 */
export function enqueueMockGroupOutbox(
  branch: BranchStore,
  store: MockStore,
  args: {
    kind: TemplateKind;
    /** The group's invite link. */
    target: string;
    body: string;
    actorName?: string | null;
    related_type?: string | null;
    related_id?: number | null;
    dedupe_key?: string;
  },
): StoredOutboxItem {
  const id = branch.nextOutboxId++;
  const nowIso = store.clock().toISOString();
  const row: StoredOutboxItem = {
    id,
    uid: `${branch.code_prefix.toLowerCase()}-msg-${id}`,
    template_kind: args.kind,
    target_type: 'group',
    target: args.target,
    student: null,
    body: args.body,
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
    manual_link: null,
    ...(args.related_type ? { related_type: args.related_type } : {}),
    ...(args.related_id != null ? { related_id: args.related_id } : {}),
    ...(args.dedupe_key ? { dedupe_key: args.dedupe_key } : {}),
  };
  branch.outbox.unshift(row);
  return row;
}

// ---------------------------------------------------------------------------
// Stage F20 (D-090 to D-097): permissions, the instructor's reach, standard fee, new students, groups.
// ---------------------------------------------------------------------------

const NO_PERMISSIONS: InstructorPermissions = {
  collect_fees: false,
  add_extra_classes: false,
  add_students: [],
};

/** BR-STU-18: the switches of the signed-in user's staff record while it is an active instructor; else all off. */
export function instructorPermissionsOf(
  branch: BranchStore | null,
  user: Pick<StoredUser, 'role' | 'staff_id'> | null,
): InstructorPermissions {
  if (!branch || user?.role !== 'instructor') return { ...NO_PERMISSIONS, add_students: [] };
  const staff: Staff | undefined = branch.staff.find((s) => s.id === user.staff_id);
  const p = staff && staff.active && staff.is_instructor ? staff.permissions : NO_PERMISSIONS;
  return { ...p, add_students: [...p.add_students] };
}

/**
 * BR-STU-13 (D-136): an instructor reaches every current student of the branch, of every type: active and
 * not a past student. Everything else answers FORBIDDEN to an instructor.
 */
export function isCurrentStudent(branch: BranchStore, student: Student): boolean {
  return student.status === 'active' && !hydrateStudent(branch, student).past;
}

/** BR-STU-05: the standard fee of a licence class for a type, or null when it is not offered (BR-STU-02). */
export function standardFeeOf(
  branch: BranchStore,
  licenceClass: string,
  category: StudentCategory,
): number | null {
  const item = branch.settings.licence_classes.find((c) => c.code === licenceClass);
  if (!item || !isCategoryOffered(item, category)) return null;
  return standardFeePaise(item, category);
}

export interface NewStudentInput {
  category: StudentCategory;
  name: string;
  /** Already cleaned to 10 digits (BR-STU-03). */
  whatsapp: string;
  gender: StudentGender;
  licenceClass: string;
  enrolDate: string;
  standardFeePaise: number;
  discountPaise: number;
  discountReason: string | null;
  /** Only a type with classes may have one (BR-STU-05). */
  instructor: Ref | null;
  altPhone?: string | null;
  /** Required when a student is added by hand (BR-STU-02, D-105). */
  dob: string;
  address?: string | null;
  licenceAppNo?: string | null;
  notes?: string | null;
}

/**
 * Builds and stores a new student (BR-STU-05, D-095): the fee is the standard fee less the discount,
 * and a type with classes gets the class defaults. Shared by EP-STU-02 and EP-STU-19.
 */
export function createStudentRecord(
  branch: BranchStore,
  now: Date,
  actorName: string,
  input: NewStudentInput,
): Student {
  const fee = feeAfterDiscount(input.standardFeePaise, input.discountPaise);
  const defaults = branch.settings.class_defaults;
  const takesClasses = categoryHasClasses(input.category);
  const student: Student = {
    id: branch.nextStudentId++,
    code: nextStudentCode(branch),
    category: input.category,
    name: input.name,
    whatsapp: input.whatsapp,
    alt_phone: input.altPhone ?? null,
    gender: input.gender,
    dob: input.dob,
    address: input.address ?? null,
    licence_class: input.licenceClass,
    licence_app_no: input.licenceAppNo ?? null,
    stage: 'enrolled',
    enrol_date: input.enrolDate,
    learners_test_date: null,
    learners_passed_on: null,
    test_date: null,
    instructor: takesClasses ? input.instructor : null,
    licence_no: null,
    licence_issued_on: null,
    money: {
      total_fee_paise: fee,
      paid_paise: 0,
      balance_paise: fee,
      payment_status: computePaymentStatus(fee, 0),
    },
    discount_paise: input.discountPaise,
    discount_reason: input.discountPaise > 0 ? input.discountReason : null,
    classes: takesClasses
      ? {
          total_classes: defaults.road_classes + defaults.ground_classes,
          hours_per_class: defaults.hours_per_class,
          completed_classes: 0,
          ground_total: defaults.ground_classes,
          ground_completed: 0,
          class_status: 'not_started',
        }
      : null,
    past: false,
    wa_blocked: false,
    wa_invalid: false,
    notes: input.notes ?? null,
    status: 'active',
    archived_at: null,
    archived_reason: null,
    group: null,
    safety: { state: 'none', date: null },
    created_at: now.toISOString(),
    created_by_name: actorName,
  };
  branch.students.push(student);
  return student;
}

/** Records a first payment for a student, with the next receipt number (BR-STU-06, BR-FEE-15). */
export function addStudentPayment(
  branch: BranchStore,
  student: Student,
  input: {
    amountPaise: number;
    method: Payment['method'];
    reference: string | null;
    paidOn: string;
    now: Date;
    actorName: string;
    collectedBy: Ref | null;
  },
): Payment {
  const payment: Payment = {
    id: branch.nextPaymentId++,
    kind: 'payment',
    receipt_no: nextReceiptNo(branch),
    student: toStudentRef(student),
    amount_paise: input.amountPaise,
    method: input.method,
    reference: input.reference,
    note: null,
    paid_on: input.paidOn,
    opening: false,
    created_at: input.now.toISOString(),
    created_by_name: input.actorName,
    voided_at: null,
    voided_by_name: null,
    void_reason: null,
    collected_by: input.collectedBy,
    handed_over_on: null,
  };
  branch.payments.unshift(payment);
  return payment;
}

/** BR-GRP-03 (D-113): the group of this gender, not archived, whose period holds the date. */
export function findGroupFor(
  branch: BranchStore,
  gender: GroupGender,
  onDate: string,
): StoredGroup | undefined {
  return branch.groups.find(
    (g) => !g.archived && g.gender === gender && g.start_date <= onDate && onDate <= g.end_date,
  );
}

export interface Placement {
  group: Ref | null;
  /** How the student is brought into the group (BR-GRP-04); null when they are in no group. */
  step: GroupStep | null;
  reason: 'no_group' | 'no_gender' | null;
}

/**
 * BR-GRP-03 (D-113): a student who is enrolled joins the group of their gender whose period holds the
 * enrolment date, and is brought into it (BR-GRP-04). A student already in a group stays there.
 */
export function placeStudentInGroup(
  branch: BranchStore,
  store: MockStore,
  student: Student,
  onDate: string,
  now: Date,
  actorName: string,
): Placement {
  const existing = branch.groupMembers.find((m) => m.student_id === student.id);
  if (existing) {
    const group = branch.groups.find((g) => g.id === existing.group_id);
    if (!group) return { group: null, step: null, reason: null };
    return {
      group: { id: group.id, name: group.name },
      step: bringIntoGroup(branch, store, group, existing, actorName),
      reason: null,
    };
  }
  if (student.gender === null) return { group: null, step: null, reason: 'no_gender' };
  const group = findGroupFor(branch, student.gender, onDate);
  if (!group) return { group: null, step: null, reason: 'no_group' };
  const { step } = addGroupMember(branch, store, group.id, student.id, 'enrolment', now, actorName);
  return { group: { id: group.id, name: group.name }, step, reason: null };
}

/** The `placement` and `unplaced` of the answers of EP-STU-02 and EP-STU-19 (D-113). */
export function placementAnswer(p: Placement): {
  placement: { group: Ref; step: GroupStep } | null;
  unplaced: 'no_group' | 'no_gender' | null;
} {
  return { placement: p.group && p.step ? { group: p.group, step: p.step } : null, unplaced: p.reason };
}

/** A new member is "To add" and is brought into the group at once (BR-GRP-04, D-103). */
export function addGroupMember(
  branch: BranchStore,
  store: MockStore,
  groupId: number,
  studentId: number,
  source: StoredGroupMember['source'],
  now: Date,
  actorName: string,
): { member: StoredGroupMember; step: GroupStep } {
  const member: StoredGroupMember = {
    id: branch.nextGroupMemberId++,
    group_id: groupId,
    student_id: studentId,
    source,
    added_at: now.toISOString(),
    added_by_name: actorName,
    invite_sent_at: null,
    wa_added_at: null,
    add_queued_at: null,
    add_error: null,
  };
  branch.groupMembers.push(member);
  const group = branch.groups.find((g) => g.id === groupId);
  const step = group ? bringIntoGroup(branch, store, group, member, actorName) : 'waiting_for_group';
  return { member, step };
}

/**
 * BR-STU-19: what an instructor who may add students sees in the settings: one row for each active
 * licence class and each type they may add, with the standard fee. A type with classes is left out
 * where its fee is 0.
 */
export function enrolOptionsFor(
  branch: BranchStore,
  allowed: readonly StudentCategory[],
): EnrolOption[] {
  const rows: EnrolOption[] = [];
  for (const item of branch.settings.licence_classes) {
    for (const category of STUDENT_CATEGORIES) {
      if (!allowed.includes(category) || !isCategoryOffered(item, category)) continue;
      rows.push({
        licence_class: item.code,
        label: item.label,
        category,
        standard_fee_paise: standardFeePaise(item, category),
      });
    }
  }
  return rows;
}
