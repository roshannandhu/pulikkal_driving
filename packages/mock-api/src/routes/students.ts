import {
  archiveStudentRequestSchema,
  balanceAfter,
  bulkCommitRequestSchema,
  bulkCommitResponseSchema,
  bulkValidateRequestSchema,
  bulkValidateResponseSchema,
  cleanIndianPhone,
  createStudentDocumentRequestSchema,
  createStudentRequestSchema,
  createStudentResponseSchema,
  errorMessage,
  errorStatus,
  isValidIndianPhone,
  learnersPassedRequestSchema,
  learnersPassedResponseSchema,
  searchQuerySchema,
  searchResponseSchema,
  studentDetailResponseSchema,
  studentDocumentSchema,
  studentDocumentsListResponseSchema,
  studentHistoryListResponseSchema,
  studentMessagesListResponseSchema,
  studentStaffResponseSchema,
  studentsListResponseSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  testDateResponseSchema,
  todayIST,
  updateStudentRequestSchema,
  type ArchiveStudentRequest,
  type BulkCommitRequest,
  type BulkValidateRequest,
  type ClassStatus,
  type CreateStudentDocumentRequest,
  type CreateStudentRequest,
  type ImportRow,
  type ImportRowStatus,
  type LearnersPassedRequest,
  type LearnersPassedResponse,
  type MessageResult,
  type Payment,
  type PaymentStatus,
  type SearchQuery,
  type Student,
  type StudentLite,
  type StudentRef,
  type StudentRow,
  type StudentsQuery,
  type TestDateRequest,
  type UpdateStudentRequest,
} from '@pulikkal/shared';
import {
  enqueueMockOutbox,
  hydrateStudent,
  mockEstimate,
  queueGroupInvites,
  resolveGroupView,
  toPublicOutboxItem,
} from '../derive';
import type { StoredGroupMember } from '../seed';
import type { BranchStore, MockStore } from '../store';
import { appendBranchActivity } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function parsePositiveId(raw: string, field = 'id'): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { [field]: 'Invalid ID' },
    });
  }
  return Number(raw);
}

function computePaymentStatus(totalFeePaise: number, paidPaise: number): PaymentStatus {
  if (totalFeePaise === 0) return 'no_fee';
  if (paidPaise === 0) return 'pending';
  if (paidPaise >= totalFeePaise) return 'paid';
  return 'partial';
}

function computeClassStatus(completed: number, total: number): ClassStatus {
  if (completed <= 0) return 'not_started';
  if (completed >= total) return 'completed';
  if (completed >= Math.floor(total * 0.8)) return 'almost';
  return 'in_progress';
}

function toStudentRef(s: Student): StudentRef {
  return { id: s.id, code: s.code, name: s.name, whatsapp: s.whatsapp };
}

function toStudentRow(s: Student): StudentRow {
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

function toStudentLite(s: Student): StudentLite {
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
    // Neutral until F14B-S02 computes them (D-073).
    balance_paise: 0,
    extra_class_fee_paise: 0,
  };
}

function nextStudentCode(branch: BranchStore): string {
  branch.counters.student += 1;
  return `${branch.code_prefix}-${String(branch.counters.student).padStart(5, '0')}`;
}

function nextReceiptNo(branch: BranchStore): string {
  branch.counters.receipt += 1;
  return `${branch.code_prefix}-R-${String(branch.counters.receipt).padStart(6, '0')}`;
}

function computeMessageResult(branch: BranchStore, store: MockStore, student: Student): MessageResult {
  if (student.wa_invalid) return 'invalid_number';
  if (student.wa_blocked) return 'blocked';
  const centralBranch = store.central.branches.find((b) => b.slug === branch.slug);
  if (!centralBranch || centralBranch.wa_sender_id === null) return 'no_sender';
  if (!branch.settings.welcome.send_on_enrol) return 'off';
  return 'queued';
}

function findStudentOrThrow(branch: BranchStore, id: number): Student {
  const s = branch.students.find((x) => x.id === id);
  if (!s) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: errorMessage('NOT_FOUND'),
    });
  }
  return s;
}

function matchesSearch(s: Student, rawQ: string): boolean {
  const needle = rawQ.trim().toLowerCase();
  if (!needle) return true;
  const digits = needle.replace(/\D/g, '');
  if (s.name.toLowerCase().includes(needle)) return true;
  if (s.code.toLowerCase().includes(needle)) return true;
  if (s.licence_app_no?.toLowerCase().includes(needle)) return true;
  if (digits.length >= 2 && s.whatsapp.includes(digits)) return true;
  return false;
}

function parseRupeesToPaise(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[,₹\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return 0;
  const [rupees, paisePart = ''] = cleaned.split('.');
  return Number(rupees) * 100 + Number(paisePart.padEnd(2, '0'));
}

export const studentRoutes: RouteEntry[] = [
  {
    ep: 'EP-DASH-04',
    method: 'GET',
    path: '/api/search',
    branchScoped: true,
    query: searchQuerySchema,
    response: searchResponseSchema,
    run({ query, branch, user }) {
      const { q } = query as SearchQuery;
      const items = branch!.students
        .filter((s) =>
          user?.role === 'instructor' ? s.instructor?.id === user.staff_id && s.status === 'active' : true,
        )
        .filter((s) => matchesSearch(s, q))
        .slice(0, 8)
        .map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          whatsapp: s.whatsapp,
          category: s.category,
          status: s.status,
        }));
      return { items };
    },
  },
  {
    ep: 'EP-STU-01',
    method: 'GET',
    path: '/api/students',
    branchScoped: true,
    query: studentsQuerySchema,
    response: studentsListResponseSchema,
    run({ query, branch, user }) {
      const q = query as StudentsQuery;
      const limit = q.limit ? Number(q.limit) : 50;
      if (q.cursor !== undefined && !/^\d+$/.test(q.cursor)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { cursor: 'Invalid cursor' },
        });
      }
      const offset = q.cursor ? Number(q.cursor) : 0;

      if (user?.role === 'instructor') {
        const own = branch!.students
          .map((s) => hydrateStudent(branch!, s))
          .filter(
            (s) =>
              s.status === 'active' &&
              s.category === 'learning' &&
              s.instructor?.id === user.staff_id,
          )
          .filter((s) => (q.q ? matchesSearch(s, q.q) : true))
          .sort((a, b) => a.name.localeCompare(b.name));
        const page = own.slice(offset, offset + limit).map(toStudentLite);
        const nextCursor = offset + limit < own.length ? String(offset + limit) : null;
        return { items: page, next_cursor: nextCursor };
      }

      const statusFilter = q.status ?? 'active';
      let filtered = branch!.students
        .map((s) => hydrateStudent(branch!, s))
        .filter((s) => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (q.category && s.category !== q.category) return false;
        if (q.q && !matchesSearch(s, q.q)) return false;
        if (q.stage && s.stage !== q.stage) return false;
        if (q.instructor_id === 'none' && s.instructor !== null) return false;
        if (q.instructor_id && q.instructor_id !== 'none' && s.instructor?.id !== Number(q.instructor_id)) {
          return false;
        }
        if (q.payment === 'due' && s.money.balance_paise <= 0) return false;
        if (q.payment && q.payment !== 'due' && s.money.payment_status !== q.payment) return false;
        if (q.group_id === 'none' && !(s.learners_passed_on !== null && s.group === null)) return false;
        if (q.group_id && q.group_id !== 'none' && s.group?.id !== Number(q.group_id)) return false;
        if (q.learners === 'passed' && s.learners_passed_on === null) return false;
        if (q.learners === 'pending' && s.learners_passed_on !== null) return false;
        if (q.safety === 'attended' && s.safety.state !== 'attended') return false;
        if (q.safety === 'pending' && s.safety.state === 'attended') return false;
        if (q.test_from && (!s.test_date || s.test_date < q.test_from)) return false;
        if (q.test_to && (!s.test_date || s.test_date > q.test_to)) return false;
        if (q.wa === 'invalid' && !s.wa_invalid) return false;
        if (q.wa === 'blocked' && !s.wa_blocked) return false;
        return true;
      });

      const sortKey = q.sort ?? 'recent';
      filtered = [...filtered].sort((a, b) => {
        if (sortKey === 'name') return a.name.localeCompare(b.name);
        if (sortKey === 'balance') return b.money.balance_paise - a.money.balance_paise;
        if (sortKey === 'test_date') {
          if (!a.test_date && !b.test_date) return a.id - b.id;
          if (!a.test_date) return 1;
          if (!b.test_date) return -1;
          return a.test_date.localeCompare(b.test_date);
        }
        return b.id - a.id;
      });

      const items = filtered.slice(offset, offset + limit).map(toStudentRow);
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
  {
    ep: 'EP-STU-02',
    method: 'POST',
    path: '/api/students',
    branchScoped: true,
    request: createStudentRequestSchema,
    response: createStudentResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const req = body as CreateStudentRequest;
      const phone = cleanIndianPhone(req.whatsapp);
      if (!isValidIndianPhone(phone)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { whatsapp: 'Enter a valid 10-digit Indian mobile number.' },
        });
      }

      const instructor =
        req.instructor_staff_id != null
          ? (() => {
              const st = branch!.staff.find((x) => x.id === req.instructor_staff_id);
              return st ? { id: st.id, name: st.name } : null;
            })()
          : null;

      const paidPaise = req.initial_payment?.amount_paise ?? 0;
      const totalClasses =
        req.category === 'learning' ? branch!.settings.class_defaults.total_classes : null;
      const hoursPerClass =
        req.category === 'learning' ? branch!.settings.class_defaults.hours_per_class : null;

      const student: Student = {
        id: branch!.nextStudentId++,
        code: nextStudentCode(branch!),
        category: req.category,
        name: req.name,
        whatsapp: phone,
        alt_phone: req.alt_phone ? cleanIndianPhone(req.alt_phone) : null,
        gender: req.gender,
        dob: req.dob ?? null,
        address: req.address ?? null,
        licence_class: req.licence_class,
        licence_app_no: req.licence_app_no ?? null,
        stage: 'enrolled',
        enrol_date: req.enrol_date,
        learners_passed_on: null,
        test_date: null,
        instructor,
        money: {
          total_fee_paise: req.total_fee_paise,
          paid_paise: paidPaise,
          balance_paise: balanceAfter(req.total_fee_paise, paidPaise),
          payment_status: computePaymentStatus(req.total_fee_paise, paidPaise),
        },
        classes:
          totalClasses !== null && hoursPerClass !== null
            ? {
                total_classes: totalClasses,
                hours_per_class: hoursPerClass,
                completed_classes: 0,
                class_status: 'not_started',
              }
            : null,
        wa_blocked: false,
        wa_invalid: false,
        notes: req.notes ?? null,
        status: 'active',
        archived_at: null,
        archived_reason: null,
        group: null,
        safety: { state: 'none', date: null },
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
      };
      branch!.students.push(student);

      let payment: Payment | null = null;
      if (req.initial_payment) {
        payment = {
          id: branch!.nextPaymentId++,
          kind: 'payment',
          receipt_no: nextReceiptNo(branch!),
          student: toStudentRef(student),
          amount_paise: req.initial_payment.amount_paise,
          method: req.initial_payment.method,
          reference: req.initial_payment.reference ?? null,
          note: null,
          paid_on: req.enrol_date,
          opening: false,
          created_at: now.toISOString(),
          created_by_name: user?.name ?? 'Staff',
          voided_at: null,
          voided_by_name: null,
          void_reason: null,
          collected_by: null,
          handed_over_on: null,
        };
        branch!.payments.unshift(payment);
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.create',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `Added student ${student.name} (${student.code})`,
        after: { code: student.code, category: student.category, total_fee_paise: student.money.total_fee_paise },
        client,
      });

      const message = computeMessageResult(branch!, store, student);
      const hydrated = hydrateStudent(branch!, student);
      if (message === 'queued') {
        enqueueMockOutbox(branch!, store, {
          kind: 'welcome',
          student,
          values: {
            total_fee_paise: hydrated.money.total_fee_paise,
            total_paid_paise: hydrated.money.paid_paise,
            balance_paise: hydrated.money.balance_paise,
            mock_test_link: branch!.settings.welcome.mock_test_link,
          },
          actorName: user?.name ?? null,
        });
      }
      return { student: hydrated, payment, message };
    },
  },
  {
    ep: 'EP-STU-03',
    method: 'GET',
    path: '/api/students/:id',
    branchScoped: true,
    response: studentDetailResponseSchema,
    run({ params, branch, user }) {
      const id = parsePositiveId(params.id);
      const student = hydrateStudent(branch!, findStudentOrThrow(branch!, id));
      if (user?.role === 'instructor') {
        if (student.instructor?.id !== user.staff_id || student.category !== 'learning') {
          throw new MockHttpError({
            status: errorStatus('FORBIDDEN'),
            code: 'FORBIDDEN',
            message: errorMessage('FORBIDDEN'),
          });
        }
        return { student: toStudentLite(student) };
      }
      return { student };
    },
  },
  {
    ep: 'EP-STU-04',
    method: 'PATCH',
    path: '/api/students/:id',
    branchScoped: true,
    request: updateStudentRequestSchema,
    response: studentStaffResponseSchema,
    run({ params, body, branch, user, client }) {
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(branch!, id);
      const req = body as UpdateStudentRequest;
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};

      if (req.name !== undefined && req.name !== student.name) {
        before.name = student.name;
        after.name = req.name;
        student.name = req.name;
      }
      if (req.whatsapp !== undefined) {
        const cleaned = cleanIndianPhone(req.whatsapp);
        if (!isValidIndianPhone(cleaned)) {
          throw new MockHttpError({
            status: errorStatus('VALIDATION'),
            code: 'VALIDATION',
            message: errorMessage('VALIDATION'),
            fields: { whatsapp: 'Enter a valid 10-digit Indian mobile number.' },
          });
        }
        if (cleaned !== student.whatsapp) {
          before.whatsapp = student.whatsapp;
          after.whatsapp = cleaned;
          student.whatsapp = cleaned;
          student.wa_invalid = false;
        }
      }
      if (req.alt_phone !== undefined) {
        student.alt_phone = req.alt_phone ? cleanIndianPhone(req.alt_phone) : null;
      }
      if (req.gender !== undefined) {
        before.gender = student.gender;
        after.gender = req.gender;
        student.gender = req.gender;
      }
      if (req.dob !== undefined) student.dob = req.dob;
      if (req.address !== undefined) student.address = req.address;
      if (req.licence_class !== undefined) {
        before.licence_class = student.licence_class;
        after.licence_class = req.licence_class;
        student.licence_class = req.licence_class;
      }
      if (req.licence_app_no !== undefined) student.licence_app_no = req.licence_app_no;
      if (req.stage !== undefined && req.stage !== student.stage) {
        before.stage = student.stage;
        after.stage = req.stage;
        student.stage = req.stage;
      }
      if (req.instructor_staff_id !== undefined) {
        if (req.instructor_staff_id === null) {
          before.instructor = student.instructor?.name ?? null;
          after.instructor = null;
          student.instructor = null;
        } else {
          const st = branch!.staff.find((x) => x.id === req.instructor_staff_id);
          if (st) {
            before.instructor = student.instructor?.name ?? null;
            after.instructor = st.name;
            student.instructor = { id: st.id, name: st.name };
          }
        }
      }
      if (req.notes !== undefined) student.notes = req.notes;
      if (req.wa_blocked !== undefined) {
        before.wa_blocked = student.wa_blocked;
        after.wa_blocked = req.wa_blocked;
        student.wa_blocked = req.wa_blocked;
      }
      if (req.learners_passed_on !== undefined) {
        before.learners_passed_on = student.learners_passed_on;
        after.learners_passed_on = req.learners_passed_on;
        student.learners_passed_on = req.learners_passed_on;
        if (req.learners_passed_on === null && student.stage === 'learners_passed') {
          student.stage = 'enrolled';
        }
      }
      if (req.category !== undefined && req.category !== student.category) {
        before.category = student.category;
        after.category = req.category;
        student.category = req.category;
        if (req.category === 'learning') {
          const defs = branch!.settings.class_defaults;
          student.classes = {
            total_classes: defs.total_classes,
            hours_per_class: defs.hours_per_class,
            completed_classes: 0,
            class_status: 'not_started',
          };
        } else {
          student.classes = null;
          student.instructor = null;
        }
      }
      if (req.total_fee_paise !== undefined && req.total_fee_paise !== student.money.total_fee_paise) {
        before.total_fee_paise = student.money.total_fee_paise;
        after.total_fee_paise = req.total_fee_paise;
        student.money = {
          ...student.money,
          total_fee_paise: req.total_fee_paise,
          balance_paise: balanceAfter(req.total_fee_paise, student.money.paid_paise),
          payment_status: computePaymentStatus(req.total_fee_paise, student.money.paid_paise),
        };
      }
      if (req.total_classes !== undefined && student.classes) {
        before.total_classes = student.classes.total_classes;
        after.total_classes = req.total_classes;
        student.classes = {
          ...student.classes,
          total_classes: req.total_classes,
          class_status: computeClassStatus(student.classes.completed_classes, req.total_classes),
        };
      }

      appendBranchActivity(branch!, {
        actor: user,
        action:
          req.total_fee_paise !== undefined
            ? 'student.fee_change'
            : req.stage !== undefined
              ? 'student.stage'
              : 'student.update',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `Updated student ${student.name} (${student.code})`,
        before: Object.keys(before).length > 0 ? before : null,
        after: Object.keys(after).length > 0 ? after : null,
        client,
      });

      return { student: hydrateStudent(branch!, student) };
    },
  },
  {
    ep: 'EP-STU-05',
    method: 'POST',
    path: '/api/students/:id/archive',
    branchScoped: true,
    request: archiveStudentRequestSchema,
    response: studentStaffResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(branch!, id);
      const req = body as ArchiveStudentRequest;
      student.status = 'archived';
      student.archived_at = now.toISOString();
      student.archived_reason = req.reason;

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.archive',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `Archived ${student.name} (${student.code}): ${req.reason}`,
        after: { status: 'archived', archived_reason: req.reason },
        client,
      });

      return { student: hydrateStudent(branch!, student) };
    },
  },
  {
    ep: 'EP-STU-06',
    method: 'POST',
    path: '/api/students/:id/restore',
    branchScoped: true,
    response: studentStaffResponseSchema,
    run({ params, branch, user, client }) {
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(branch!, id);
      student.status = 'active';
      student.archived_at = null;
      student.archived_reason = null;

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.restore',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `Restored ${student.name} (${student.code})`,
        after: { status: 'active' },
        client,
      });

      return { student: hydrateStudent(branch!, student) };
    },
  },
  {
    ep: 'EP-STU-07',
    method: 'POST',
    path: '/api/students/learners-passed',
    branchScoped: true,
    request: learnersPassedRequestSchema,
    response: learnersPassedResponseSchema,
    run({ body, branch, user, store, now, client }) {
      const b = branch!;
      const req = body as LearnersPassedRequest;
      const actorName = user?.name ?? 'Staff';
      let updated = 0;
      const placed: LearnersPassedResponse['placed'] = [];
      const unplaced: LearnersPassedResponse['unplaced'] = [];
      const skipped: LearnersPassedResponse['skipped'] = [];
      const newlyAddedByGroup = new Map<number, StoredGroupMember[]>();

      for (const id of req.student_ids) {
        const student = b.students.find((s) => s.id === id);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (student.learners_passed_on !== null) {
          skipped.push({ student: toStudentRef(student), reason: 'already_passed' });
          continue;
        }
        const prevStage = student.stage;
        student.learners_passed_on = req.passed_on;
        if (student.stage === 'enrolled' || student.stage === 'learners_applied') {
          student.stage = 'learners_passed';
        }
        updated += 1;

        const existing = b.groupMembers.find((m) => m.student_id === student.id);
        let placedGroupName: string | null = null;
        if (existing) {
          const group = b.groups.find((g) => g.id === existing.group_id);
          if (group) {
            placed.push({
              student: toStudentRef(student),
              group: { id: group.id, name: group.name },
            });
            placedGroupName = group.name;
          }
        } else if (student.gender === null) {
          unplaced.push({ student: toStudentRef(student), reason: 'no_gender' });
        } else {
          const group = b.groups.find(
            (g) =>
              !g.archived &&
              g.gender === student.gender &&
              g.start_date <= req.passed_on &&
              req.passed_on <= g.end_date,
          );
          if (!group) {
            unplaced.push({ student: toStudentRef(student), reason: 'no_group' });
          } else {
            const row: StoredGroupMember = {
              id: b.nextGroupMemberId++,
              group_id: group.id,
              student_id: student.id,
              source: 'learners_passed',
              added_at: now.toISOString(),
              added_by_name: actorName,
              invite_sent_at: null,
            };
            b.groupMembers.push(row);
            const rows = newlyAddedByGroup.get(group.id) ?? [];
            rows.push(row);
            newlyAddedByGroup.set(group.id, rows);
            placed.push({
              student: toStudentRef(student),
              group: { id: group.id, name: group.name },
            });
            placedGroupName = group.name;
          }
        }

        appendBranchActivity(b, {
          actor: user,
          action: 'student.learners_passed',
          entity: 'students',
          entity_id: student.id,
          student: toStudentRef(student),
          summary: `Marked ${student.name} as passed on ${req.passed_on}`,
          before: { learners_passed_on: null, stage: prevStage },
          after: {
            learners_passed_on: req.passed_on,
            stage: student.stage,
            group: placedGroupName,
          },
          client,
        });
      }

      let queued = 0;
      const inviteSkipped: LearnersPassedResponse['invites']['skipped'] = [];
      for (const [groupId, members] of newlyAddedByGroup) {
        const group = b.groups.find((g) => g.id === groupId);
        if (!group) continue;
        const view = resolveGroupView(b, group, now);
        if (view.wa_status !== 'ready' && view.wa_status !== 'manual') continue;
        const result = queueGroupInvites(b, store, group, members, actorName, false);
        queued += result.queued;
        inviteSkipped.push(...result.skipped);
      }

      return {
        updated,
        placed,
        unplaced,
        skipped,
        invites: { queued, skipped: inviteSkipped, estimate: mockEstimate(queued, now) },
      };
    },
  },
  {
    ep: 'EP-STU-08',
    method: 'POST',
    path: '/api/students/test-date',
    branchScoped: true,
    request: testDateRequestSchema,
    response: testDateResponseSchema,
    run({ body, branch, user, client }) {
      const req = body as TestDateRequest;
      let updated = 0;
      const skipped: { student: StudentRef; reason: string }[] = [];

      for (const id of req.student_ids) {
        const student = branch!.students.find((s) => s.id === id);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        const prev = student.test_date;
        student.test_date = req.test_date;
        if (req.test_date) {
          if (
            student.stage === 'enrolled' ||
            student.stage === 'learners_applied' ||
            student.stage === 'learners_passed' ||
            student.stage === 'test_failed'
          ) {
            student.stage = 'test_scheduled';
          }
        } else if (student.stage === 'test_scheduled') {
          student.stage = student.learners_passed_on ? 'learners_passed' : 'enrolled';
        }
        updated += 1;

        appendBranchActivity(branch!, {
          actor: user,
          action: 'student.test_date',
          entity: 'students',
          entity_id: student.id,
          student: toStudentRef(student),
          summary: req.test_date
            ? `Set test date to ${req.test_date} for ${student.name}`
            : `Cleared test date for ${student.name}`,
          before: { test_date: prev },
          after: { test_date: req.test_date },
          client,
        });
      }

      return { updated, skipped };
    },
  },
  {
    ep: 'EP-STU-09',
    method: 'POST',
    path: '/api/students/bulk/validate',
    branchScoped: true,
    request: bulkValidateRequestSchema,
    response: bulkValidateResponseSchema,
    run({ body, branch }) {
      const req = body as BulkValidateRequest;
      const existingPhones = new Set(branch!.students.map((s) => s.whatsapp));
      const seenPhones = new Set<string>();

      const defaultLicenceClass =
        branch!.settings.licence_classes.find((c) => c.active)?.code ?? 'LMV';
      const summary = { valid: 0, warning: 0, duplicate: 0, invalid: 0 };
      const rows = req.rows.map((row) => {
        const messages: string[] = [];
        const cleanedPhone = cleanIndianPhone(row.whatsapp);
        const normalised: ImportRow = {
          ...row,
          name: row.name.trim(),
          whatsapp: cleanedPhone,
          licence_class: row.licence_class?.trim() || defaultLicenceClass,
        };

        let status: ImportRowStatus = 'valid';
        if (normalised.name.length < 2) {
          status = 'invalid';
          messages.push('Name is required (at least 2 characters).');
        }
        if (!isValidIndianPhone(cleanedPhone)) {
          status = 'invalid';
          messages.push('Enter a valid 10-digit Indian mobile number.');
        }

        if (status !== 'invalid') {
          if (existingPhones.has(cleanedPhone) || seenPhones.has(cleanedPhone)) {
            status = 'duplicate';
            messages.push('A student with this WhatsApp number already exists.');
          } else {
            seenPhones.add(cleanedPhone);
            // Applying the default licence class keeps the row valid (BR-IMP-03, D-074).
            if (!row.gender) {
              status = 'warning';
              messages.push('Gender is missing.');
            }
          }
        }

        summary[status] += 1;
        return {
          row_no: row.row_no,
          status,
          messages,
          normalised,
        };
      });

      return { rows, summary };
    },
  },
  {
    ep: 'EP-STU-10',
    method: 'POST',
    path: '/api/students/bulk/commit',
    branchScoped: true,
    request: bulkCommitRequestSchema,
    response: bulkCommitResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const req = body as BulkCommitRequest;
      const existingPhones = new Set(branch!.students.map((s) => s.whatsapp));
      let imported = 0;
      let queued = 0;
      const skipped: { row_no: number; reason: string }[] = [];

      for (const row of req.rows) {
        const name = row.name.trim();
        const phone = cleanIndianPhone(row.whatsapp);
        if (name.length < 2 || !isValidIndianPhone(phone)) {
          skipped.push({ row_no: row.row_no, reason: 'invalid' });
          continue;
        }
        if (existingPhones.has(phone) && !req.include_duplicates) {
          skipped.push({ row_no: row.row_no, reason: 'duplicate' });
          continue;
        }

        const licenceClass = row.licence_class?.trim().toUpperCase() || 'LMV';
        const classDef = branch!.settings.licence_classes.find((c) => c.code === licenceClass);
        const defaultFee =
          req.category === 'learning'
            ? (classDef?.fee_learning_paise ?? 950000)
            : (classDef?.fee_licence_only_paise ?? 350000);
        const totalFeePaise = row.total_fee ? parseRupeesToPaise(row.total_fee) : defaultFee;
        const paidPaise = req.opening && row.amount_paid ? parseRupeesToPaise(row.amount_paid) : 0;
        const classesDone =
          req.opening && req.category === 'learning' && row.classes_done
            ? Math.max(0, Number(row.classes_done) || 0)
            : 0;
        const totalClasses =
          req.category === 'learning' ? branch!.settings.class_defaults.total_classes : null;
        const hoursPerClass =
          req.category === 'learning' ? branch!.settings.class_defaults.hours_per_class : null;

        const student: Student = {
          id: branch!.nextStudentId++,
          code: nextStudentCode(branch!),
          category: req.category,
          name,
          whatsapp: phone,
          alt_phone: row.alt_phone ? cleanIndianPhone(row.alt_phone) : null,
          gender: row.gender === 'male' || row.gender === 'female' ? row.gender : null,
          dob: row.dob || null,
          address: row.address || null,
          licence_class: licenceClass,
          licence_app_no: row.licence_app_no || null,
          stage: 'enrolled',
          enrol_date: row.enrol_date || todayIST(now),
          learners_passed_on: row.learners_passed_on || null,
          test_date: row.test_date || null,
          instructor: null,
          money: {
            total_fee_paise: totalFeePaise,
            paid_paise: paidPaise,
            balance_paise: balanceAfter(totalFeePaise, paidPaise),
            payment_status: computePaymentStatus(totalFeePaise, paidPaise),
          },
          classes:
            totalClasses !== null && hoursPerClass !== null
              ? {
                  total_classes: totalClasses,
                  hours_per_class: hoursPerClass,
                  completed_classes: Math.min(classesDone, totalClasses),
                  class_status: computeClassStatus(Math.min(classesDone, totalClasses), totalClasses),
                }
              : null,
          wa_blocked: false,
          wa_invalid: false,
          notes: row.notes || null,
          status: 'active',
          archived_at: null,
          archived_reason: null,
          group: null,
          safety: { state: 'none', date: null },
          created_at: now.toISOString(),
          created_by_name: user?.name ?? 'Staff',
        };
        branch!.students.push(student);
        if (paidPaise > 0) {
          branch!.payments.unshift({
            id: branch!.nextPaymentId++,
            kind: 'payment',
            receipt_no: nextReceiptNo(branch!),
            student: toStudentRef(student),
            amount_paise: paidPaise,
            method: 'other',
            reference: null,
            note: 'Opening balance',
            paid_on: student.enrol_date,
            opening: true,
            created_at: now.toISOString(),
            created_by_name: user?.name ?? 'Staff',
            voided_at: null,
            voided_by_name: null,
            void_reason: null,
            collected_by: null,
            handed_over_on: null,
          });
        }
        if (totalClasses !== null && classesDone > 0) {
          const capped = Math.min(classesDone, totalClasses);
          branch!.classLog.push({
            id: branch!.nextClassEntryId++,
            student_id: student.id,
            kind: 'opening',
            delta: capped,
            class_date: student.enrol_date,
            instructor: null,
            note: 'Opening classes',
            created_at: now.toISOString(),
            created_by_name: user?.name ?? 'Staff',
            count_after: capped,
          });
        }
        existingPhones.add(phone);
        imported += 1;

        if (req.send_welcome && computeMessageResult(branch!, store, student) === 'queued') {
          queued += 1;
        }
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.bulk_import',
        entity: 'students',
        entity_id: null,
        summary: `Imported ${imported} students from ${req.file_name}`,
        after: { imported, skipped: skipped.length, queued, import_uid: req.import_uid },
        client,
      });

      return { imported, skipped, queued };
    },
  },
  {
    ep: 'EP-STU-11',
    method: 'GET',
    path: '/api/students/:id/documents',
    branchScoped: true,
    response: studentDocumentsListResponseSchema,
    run({ params, branch }) {
      const id = parsePositiveId(params.id);
      findStudentOrThrow(branch!, id);
      const items = branch!.documents
        .filter((d) => d.student_id === id && d.deleted_at === null)
        .map(({ student_id: _s, deleted_at: _d, ...doc }) => doc);
      return { items };
    },
  },
  {
    ep: 'EP-STU-12',
    method: 'POST',
    path: '/api/students/:id/documents',
    branchScoped: true,
    request: createStudentDocumentRequestSchema,
    response: studentDocumentSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(branch!, id);
      const req = body as CreateStudentDocumentRequest;
      const storedBlob = branch!.files.get(req.key);
      const doc = {
        id: branch!.nextDocumentId++,
        student_id: id,
        kind: req.kind,
        file_name: req.file_name,
        mime: storedBlob?.type || 'application/octet-stream',
        size_bytes: storedBlob?.size ?? 0,
        key: req.key,
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
        deleted_at: null,
      };
      branch!.documents.unshift(doc);

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.document_add',
        entity: 'student_documents',
        entity_id: doc.id,
        student: toStudentRef(student),
        summary: `Added document ${req.file_name} (${req.kind})`,
        after: { kind: req.kind, file_name: req.file_name },
        client,
      });

      const { student_id: _s, deleted_at: _d, ...publicDoc } = doc;
      return publicDoc;
    },
  },
  {
    ep: 'EP-STU-13',
    method: 'DELETE',
    path: '/api/students/:id/documents/:docId',
    branchScoped: true,
    status: 204,
    run({ params, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const docId = parsePositiveId(params.docId, 'docId');
      const student = findStudentOrThrow(branch!, id);
      const doc = branch!.documents.find(
        (d) => d.id === docId && d.student_id === id && d.deleted_at === null,
      );
      if (!doc) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      doc.deleted_at = now.toISOString();

      appendBranchActivity(branch!, {
        actor: user,
        action: 'student.document_delete',
        entity: 'student_documents',
        entity_id: doc.id,
        student: toStudentRef(student),
        summary: `Deleted document ${doc.file_name}`,
        client,
      });

      return null;
    },
  },
  {
    ep: 'EP-STU-14',
    method: 'GET',
    path: '/api/students/:id/history',
    branchScoped: true,
    response: studentHistoryListResponseSchema,
    run({ params, query, branch }) {
      const id = parsePositiveId(params.id);
      findStudentOrThrow(branch!, id);
      const q = query as { limit?: string; cursor?: string };
      const limit = q.limit && /^\d+$/.test(q.limit) ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;

      const filtered = branch!.activity.filter(
        (a) => a.student?.id === id || (a.entity === 'students' && a.entity_id === id),
      );
      const items = filtered.slice(offset, offset + limit);
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
  {
    ep: 'EP-STU-15',
    method: 'GET',
    path: '/api/students/:id/messages',
    branchScoped: true,
    response: studentMessagesListResponseSchema,
    run({ params, query, branch }) {
      const id = parsePositiveId(params.id);
      findStudentOrThrow(branch!, id);
      const q = query as { limit?: string; cursor?: string };
      const limit = q.limit && /^\d+$/.test(q.limit) ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;

      const filtered = branch!.outbox
        .filter((m) => m.student?.id === id)
        .sort((a, b) => b.id - a.id);
      const items = filtered.slice(offset, offset + limit).map(toPublicOutboxItem);
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
];
