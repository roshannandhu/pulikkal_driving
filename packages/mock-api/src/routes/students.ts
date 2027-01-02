import {
  archiveStudentRequestSchema,
  deleteStudentRequestSchema,
  balanceAfter,
  bulkCommitRequestSchema,
  bulkCommitResponseSchema,
  bulkValidateRequestSchema,
  bulkValidateResponseSchema,
  categoryHasClasses,
  categoryHasLicence,
  cleanIndianPhone,
  createStudentRequestSchema,
  createStudentResponseSchema,
  discountRequestSchema,
  enrolRequestSchema,
  enrolResponseSchema,
  epStu23QuerySchema,
  epStu23ResponseSchema,
  epStu24RequestSchema,
  epStu24ResponseSchema,
  epStu25RequestSchema,
  epStu25ResponseSchema,
  errorMessage,
  errorStatus,
  exceedsPaise,
  feeAfterDiscount,
  feeBeforeDiscount,
  formatINR,
  instructorStageRequestSchema,
  instructorStageResponseSchema,
  isValidIndianPhone,
  learnersPassedRequestSchema,
  learnersPassedResponseSchema,
  learnersTestDateRequestSchema,
  learnersTestDateResponseSchema,
  needsAppNo,
  pastFoldersResponseSchema,
  searchQuerySchema,
  searchResponseSchema,
  studentCategoryLabel,
  studentDetailResponseSchema,
  studentHistoryListResponseSchema,
  studentMessagesListResponseSchema,
  studentStaffResponseSchema,
  studentsListResponseSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  testDateResponseSchema,
  todayIST,
  updateStudentRequestSchema,
  updateStudentResponseSchema,
  type ArchiveStudentRequest,
  type DeleteStudentRequest,
  type BulkCommitRequest,
  type BulkValidateRequest,
  type ClassStatus,
  type CreateStudentRequest,
  type DiscountRequest,
  type EnrolRequest,
  type EpStu23Query,
  type EpStu24Request,
  type EpStu25Request,
  type PendingCollection,
  type PendingStudent,
  type PendingStudentLite,
  type GroupMismatch,
  type ImportRow,
  type InstructorStageRequest,
  type ImportRowStatus,
  type LearnersPassedRequest,
  type LearnersPassedResponse,
  type LearnersTestDateRequest,
  type LearnersTestDateResponse,
  type Payment,
  type PaymentStatus,
  type SearchQuery,
  type Student,
  type StudentRef,
  type StudentsQuery,
  type TestDateRequest,
  type TestDateResponse,
  type UpdateStudentRequest,
} from '@pulikkal/shared';
import {
  addStudentPayment,
  computeMessageResult,
  computeStudentMoney,
  createStudentRecord,
  enqueueMockOutbox,
  findGroupFor,
  hydrateStudent,
  instructorPermissionsOf,
  isCurrentStudent,
  nextReceiptNo,
  nextStudentCode,
  placeStudentInGroup,
  placementAnswer,
  standardFeeOf,
  toPublicOutboxItem,
  toStudentLite,
  toStudentListRow,
} from '../derive';
import type { StoredPendingCollection } from '../seed';
import type { BranchStore } from '../store';
import { appendBranchActivity } from '../store';
import { MockHttpError, type RouteContext, type RouteEntry } from './types';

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
  if (s.licence_no?.toLowerCase().includes(needle)) return true;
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

function validation(fields: Record<string, string>): MockHttpError {
  return new MockHttpError({
    status: errorStatus('VALIDATION'),
    code: 'VALIDATION',
    message: errorMessage('VALIDATION'),
    fields,
  });
}

// BR-STU-20, D-105: a request for one student that needs the application number saves nothing.
function appNoRequired(): MockHttpError {
  return new MockHttpError({
    status: errorStatus('APP_NO_REQUIRED'),
    code: 'APP_NO_REQUIRED',
    message: errorMessage('APP_NO_REQUIRED'),
  });
}

function mockError(code: Parameters<typeof errorStatus>[0]): MockHttpError {
  return new MockHttpError({ status: errorStatus(code), code, message: errorMessage(code) });
}

/** What an instructor sees of a student they added that waits (D-136): no phone, notes or fee. */
function toPendingStudentLite(p: PendingStudent): PendingStudentLite {
  return {
    id: p.id,
    name: p.form.name,
    category: p.form.category,
    licence_class: p.form.licence_class,
    requested_at: p.requested_at,
    payment: p.form.payment
      ? { amount_paise: p.form.payment.amount_paise, method: p.form.payment.method }
      : null,
  };
}

function findPendingStudent(b: BranchStore, rawId: string): PendingStudent {
  const found = b.pendingStudents.find((p) => p.id === parsePositiveId(rawId));
  if (!found) throw mockError('NOT_FOUND');
  // BR-STU-23: a waiting student is decided once.
  if (found.status !== 'pending') throw mockError('WRONG_STATUS');
  return found;
}

type StudentForm = Omit<CreateStudentRequest, 'initial_payment'>;

/**
 * BR-STU-01 to BR-STU-05, BR-GRP-03, BR-WA-40: what EP-STU-02 does, and what EP-STU-24 does for a student
 * an instructor added (D-136): the next code, the student with the discount, the group and the welcome.
 * `approval` (EP-STU-24) names the instructor, the waiting record, the fields staff changed and the uid of the
 * collection request the approval makes, for the audit row (`12` section 6.4). `AMOUNT_EXCEEDS_BALANCE` at an
 * approval comes only through "fail next" (mock rule 17).
 */
function addStudentFromForm(
  ctx: Pick<RouteContext, 'branch' | 'store' | 'user' | 'now' | 'client'>,
  req: StudentForm,
  options: {
    initialPayment?: CreateStudentRequest['initial_payment'];
    approval?: {
      addedBy: string;
      pendingStudentId: number;
      changedFields: Record<string, unknown>;
      collectionUid: string | null;
    };
  } = {},
) {
  const { branch, store, user, now, client } = ctx;
  const b = branch!;
  const phone = cleanIndianPhone(req.whatsapp);
  if (!isValidIndianPhone(phone)) {
    throw validation({ whatsapp: 'Enter a valid 10-digit Indian mobile number.' });
  }
  // BR-STU-02, BR-STU-05, D-095: the fee is the standard fee of the class and type, less the discount.
  const standard = standardFeeOf(b, req.licence_class, req.category);
  if (standard === null) throw validation({ licence_class: 'Choose a licence class.' });
  const discount = req.discount_paise ?? 0;
  if (exceedsPaise(discount, standard)) {
    throw validation({
      discount_paise: `Enter a discount from ₹0 up to the standard fee of ${formatINR(standard)}.`,
    });
  }
  const fee = feeAfterDiscount(standard, discount);
  const paidPaise = options.initialPayment?.amount_paise ?? 0;
  if (exceedsPaise(paidPaise, fee)) throw mockError('AMOUNT_EXCEEDS_BALANCE');

  const actorName = user?.name ?? 'Staff';
  // D-136: no student is given an instructor.
  const student = createStudentRecord(b, now, actorName, {
    category: req.category,
    name: req.name,
    whatsapp: phone,
    gender: req.gender,
    licenceClass: req.licence_class,
    enrolDate: req.enrol_date,
    standardFeePaise: standard,
    discountPaise: discount,
    discountReason: req.discount_reason ?? null,
    instructor: null,
    altPhone: req.alt_phone ? cleanIndianPhone(req.alt_phone) : null,
    dob: req.dob,
    address: req.address ?? null,
    licenceAppNo: req.licence_app_no ?? null,
    notes: req.notes ?? null,
  });

  // BR-GRP-03, D-113: the student joins the group of their gender whose period holds the enrolment date.
  const placed = placeStudentInGroup(b, store, student, req.enrol_date, now, actorName);

  const payment: Payment | null = options.initialPayment
    ? addStudentPayment(b, student, {
        amountPaise: options.initialPayment.amount_paise,
        method: options.initialPayment.method,
        reference: options.initialPayment.reference ?? null,
        paidOn: req.enrol_date,
        now,
        actorName,
        collectedBy: null,
      })
    : null;

  const where = placed.group ? ` to ${placed.group.name}` : '';
  appendBranchActivity(b, {
    actor: user,
    action: 'student.create',
    entity: 'students',
    entity_id: student.id,
    student: toStudentRef(student),
    summary: options.approval
      ? `Approved ${student.name} (${student.code}), added by ${options.approval.addedBy}, ${placed.group ? `in ${placed.group.name}` : 'in no group'}`
      : `Added student ${student.name} (${student.code})${where}`,
    after: options.approval
      ? {
          ...options.approval.changedFields,
          ...(discount > 0 ? { discount_paise: discount, discount_reason: student.discount_reason } : {}),
          pending_student_id: options.approval.pendingStudentId,
          collection_uid: options.approval.collectionUid,
        }
      : {
          code: student.code,
          category: student.category,
          total_fee_paise: fee,
          group: placed.group?.name ?? null,
          ...(discount > 0 ? { discount_paise: discount, discount_reason: student.discount_reason } : {}),
        },
    client,
  });

  const message = computeMessageResult(b, store, student, 'welcome');
  const hydrated = hydrateStudent(b, student);
  if (message === 'queued') {
    enqueueMockOutbox(b, store, {
      kind: 'welcome',
      student,
      values: {
        total_fee_paise: hydrated.money.total_fee_paise,
        total_paid_paise: hydrated.money.paid_paise,
        balance_paise: hydrated.money.balance_paise,
        mock_test_link: b.settings.welcome.mock_test_link,
      },
      actorName: user?.name ?? null,
    });
  }
  return { student, hydrated, payment, message, placed };
}

function forbidden(): MockHttpError {
  return new MockHttpError({
    status: errorStatus('FORBIDDEN'),
    code: 'FORBIDDEN',
    message: errorMessage('FORBIDDEN'),
  });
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
      // BR-STU-13, D-136: an instructor finds the current students of the branch. Staff also find past
      // students (D-091).
      const items = branch!.students
        .filter((s) => (user?.role === 'instructor' ? isCurrentStudent(branch!, s) : true))
        .filter((s) => matchesSearch(s, q))
        .slice(0, 8)
        .map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          whatsapp: s.whatsapp,
          category: s.category,
          status: s.status,
          past: hydrateStudent(branch!, s).past,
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
        // BR-STU-13, D-136: every current student of the branch; `past` and the filters do not apply.
        const own = branch!.students
          .filter((s) => isCurrentStudent(branch!, s))
          .map((s) => hydrateStudent(branch!, s))
          .filter((s) => (q.q ? matchesSearch(s, q.q) : true))
          .sort((a, b) => a.name.localeCompare(b.name));
        const page = own.slice(offset, offset + limit).map((s) => toStudentLite(branch!, s));
        const nextCursor = offset + limit < own.length ? String(offset + limit) : null;
        return { items: page, next_cursor: nextCursor };
      }

      const statusFilter = q.status ?? 'active';
      const pastFilter = q.past ?? 'no';
      let filtered = branch!.students
        .map((s) => hydrateStudent(branch!, s))
        .filter((s) => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (pastFilter === 'no' && s.past) return false;
        if (pastFilter === 'yes' && !s.past) return false;
        if (q.category && s.category !== q.category) return false;
        if (q.licence_class && s.licence_class !== q.licence_class) return false;
        if (q.gender && s.gender !== q.gender) return false;
        if (q.enrol_from && s.enrol_date < q.enrol_from) return false;
        if (q.enrol_to && s.enrol_date > q.enrol_to) return false;
        if (q.licence_from && (!s.licence_issued_on || s.licence_issued_on < q.licence_from)) return false;
        if (q.licence_to && (!s.licence_issued_on || s.licence_issued_on > q.licence_to)) return false;
        if (q.q && !matchesSearch(s, q.q)) return false;
        if (q.stage && s.stage !== q.stage) return false;
        if (q.instructor_id === 'none' && s.instructor !== null) return false;
        if (q.instructor_id && q.instructor_id !== 'none' && s.instructor?.id !== Number(q.instructor_id)) {
          return false;
        }
        if (q.payment === 'due' && s.money.balance_paise <= 0) return false;
        if (q.payment && q.payment !== 'due' && s.money.payment_status !== q.payment) return false;
        if (q.group_id === 'none' && s.group !== null) return false;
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
        if (sortKey === 'licence_date') {
          const byDate = (b.licence_issued_on ?? '').localeCompare(a.licence_issued_on ?? '');
          return byDate !== 0 ? byDate : a.name.localeCompare(b.name);
        }
        if (sortKey === 'test_date') {
          if (!a.test_date && !b.test_date) return a.id - b.id;
          if (!a.test_date) return 1;
          if (!b.test_date) return -1;
          return a.test_date.localeCompare(b.test_date);
        }
        return b.id - a.id;
      });

      const items = filtered.slice(offset, offset + limit).map(toStudentListRow);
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
    run(ctx) {
      const { initial_payment, ...form } = ctx.body as CreateStudentRequest;
      const added = addStudentFromForm(ctx, form, { initialPayment: initial_payment });
      return {
        student: added.hydrated,
        payment: added.payment,
        message: added.message,
        ...placementAnswer(added.placed),
      };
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
        // BR-STU-13, D-136: a current student of the branch; a past or archived one is FORBIDDEN.
        if (!isCurrentStudent(branch!, student)) throw forbidden();
        return { student: toStudentLite(branch!, student) };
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
    response: updateStudentResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(branch!, id);
      const req = body as UpdateStudentRequest;
      const genderBefore = student.gender;
      // D-105: a date of birth that is set may be corrected but not removed.
      if (req.dob === null && student.dob !== null) {
        throw validation({ dob: 'Enter the date of birth.' });
      }
      // BR-STU-20: a pass date, or a move to Learner's passed or a later stage, needs the application
      // number, which may come in the same request.
      if (
        needsAppNo(student, {
          licence_app_no: req.licence_app_no,
          learners_passed_on:
            req.learners_passed_on !== student.learners_passed_on ? req.learners_passed_on : undefined,
          stage: req.stage !== student.stage ? req.stage : undefined,
        })
      ) {
        throw appNoRequired();
      }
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
      if (req.licence_no !== undefined && req.licence_no !== student.licence_no) {
        before.licence_no = student.licence_no;
        after.licence_no = req.licence_no;
        student.licence_no = req.licence_no;
      }
      if (req.licence_issued_on !== undefined && req.licence_issued_on !== student.licence_issued_on) {
        before.licence_issued_on = student.licence_issued_on;
        after.licence_issued_on = req.licence_issued_on;
        student.licence_issued_on = req.licence_issued_on;
      }
      if (req.stage !== undefined && req.stage !== student.stage) {
        before.stage = student.stage;
        after.stage = req.stage;
        student.stage = req.stage;
        // BR-STU-12: the licence date is today when the stage is set to Licence issued without one.
        if (req.stage === 'licence_issued' && student.licence_issued_on === null) {
          student.licence_issued_on = todayIST(now);
          after.licence_issued_on = student.licence_issued_on;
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
        // BR-STU-09, D-090: classes come and go with the type; the licence side goes with Learning.
        const from = student.category;
        before.category = from;
        after.category = req.category;
        student.category = req.category;
        if (categoryHasClasses(req.category)) {
          if (!categoryHasClasses(from)) {
            const defs = branch!.settings.class_defaults;
            student.classes = {
              total_classes: defs.road_classes + defs.ground_classes,
              hours_per_class: defs.hours_per_class,
              completed_classes: 0,
              ground_total: defs.ground_classes,
              ground_completed: 0,
              class_status: 'not_started',
            };
          }
        } else {
          student.classes = null;
          student.instructor = null;
        }
        if (!categoryHasLicence(req.category)) {
          student.stage = 'enrolled';
          student.learners_test_date = null;
          student.learners_passed_on = null;
          student.test_date = null;
          branch!.groupMembers = branch!.groupMembers.filter((m) => m.student_id !== student.id);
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
      if ((req.total_classes !== undefined || req.ground_total !== undefined) && student.classes) {
        // Rule 20 (D-147): total_classes counts both kinds; ground_total is the ground part.
        const nextTotal = req.total_classes ?? student.classes.total_classes;
        const nextGround = req.ground_total ?? student.classes.ground_total ?? 0;
        before.total_classes = student.classes.total_classes;
        before.ground_total = student.classes.ground_total ?? 0;
        after.total_classes = nextTotal;
        after.ground_total = nextGround;
        student.classes = {
          ...student.classes,
          total_classes: nextTotal,
          ground_total: nextGround,
          class_status: computeClassStatus(student.classes.completed_classes, nextTotal),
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

      // BR-GRP-17, D-129: a gender edit of a member of a group of the other gender is saved, and the answer
      // says so. Nothing is moved: the screen asks "Move to {suggested}?" and calls EP-GRP-05.
      let groupMismatch: GroupMismatch | null = null;
      if (req.gender != null && req.gender !== genderBefore) {
        const membership = branch!.groupMembers.find((m) => m.student_id === student.id);
        const current = membership ? branch!.groups.find((g) => g.id === membership.group_id) : undefined;
        if (current && !current.archived && current.gender !== req.gender) {
          const suggested = findGroupFor(branch!, req.gender, student.enrol_date);
          groupMismatch = {
            current: { id: current.id, name: current.name },
            suggested: suggested ? { id: suggested.id, name: suggested.name } : null,
          };
        }
      }

      return { student: hydrateStudent(branch!, student), group_mismatch: groupMismatch };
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
    // D-120: the student goes with every row that belongs to them. The audit row stays.
    ep: 'EP-STU-22',
    method: 'DELETE',
    path: '/api/students/:id',
    branchScoped: true,
    request: deleteStudentRequestSchema,
    status: 204,
    run({ params, body, branch, user, client }) {
      const b = branch!;
      const id = parsePositiveId(params.id);
      const student = findStudentOrThrow(b, id);
      const req = body as DeleteStudentRequest;
      if (req.code.toLowerCase() !== student.code.toLowerCase()) {
        throw validation({ code: 'The code does not match.' });
      }
      const payments = b.payments.filter((p) => p.student.id === id);
      const cashWithInstructor = payments.some(
        (p) =>
          p.voided_at === null &&
          p.kind === 'payment' &&
          p.method === 'cash' &&
          p.collected_by !== null &&
          p.handed_over_on === null,
      );
      if (cashWithInstructor) {
        throw new MockHttpError({
          status: errorStatus('CASH_NOT_HANDED_OVER'),
          code: 'CASH_NOT_HANDED_OVER',
          message: errorMessage('CASH_NOT_HANDED_OVER'),
        });
      }
      // D-133: a request that waits blocks the delete; the decided ones go with the student.
      if (b.pendingCollections.some((c) => c.student.id === id && c.status === 'pending')) {
        throw new MockHttpError({
          status: errorStatus('COLLECTION_PENDING'),
          code: 'COLLECTION_PENDING',
          message: errorMessage('COLLECTION_PENDING'),
        });
      }
      const classEntries = b.classLog.filter((e) => e.student_id === id).length;

      // A hand-over keeps its amount (BR-FEE-17): the deleted payments leave its count and show
      // as `deleted_paise`. The mock has no hand-over items, so it matches by instructor and day.
      for (const p of payments) {
        if (p.collected_by === null || p.handed_over_on === null) continue;
        const handover = b.cashHandovers.find(
          (h) =>
            h.instructor.id === p.collected_by!.id && h.received_on === p.handed_over_on && h.count > 0,
        );
        if (!handover) continue;
        handover.count -= 1;
        handover.deleted_paise = (handover.deleted_paise ?? 0) + p.amount_paise;
      }
      // The older audit rows stay, but no longer name a student that does not exist.
      for (const row of b.activity) {
        if (row.student?.id === id) row.student = null;
      }

      b.pendingCollections = b.pendingCollections.filter((c) => c.student.id !== id);
      // D-136 step 7a: the approved waiting record the student came from goes with them.
      b.pendingStudents = b.pendingStudents.filter((p) => p.student?.id !== id);
      b.payments = b.payments.filter((p) => p.student.id !== id);
      b.classLog = b.classLog.filter((e) => e.student_id !== id);
      b.groupMembers = b.groupMembers.filter((m) => m.student_id !== id);
      b.attendance = b.attendance.filter((a) => a.student_id !== id);
      b.outbox = b.outbox.filter((o) => o.student?.id !== id);
      b.lastRemindedOn.delete(id);
      b.students = b.students.filter((s) => s.id !== id);

      appendBranchActivity(b, {
        actor: user,
        action: 'student.delete',
        entity: 'students',
        entity_id: id,
        student: null,
        summary: `Deleted ${student.name} (${student.code}): ${req.reason}`,
        before: {
          code: student.code,
          name: student.name,
          category: student.category,
          total_fee_paise: student.money.total_fee_paise,
          paid_paise: student.money.paid_paise,
          payments: payments.filter((p) => p.kind === 'payment').length,
          refunds: payments.filter((p) => p.kind === 'refund').length,
          class_entries: classEntries,
        },
        after: { reason: req.reason },
        client,
      });
      return undefined;
    },
  },
  {
    ep: 'EP-STU-07',
    method: 'POST',
    path: '/api/students/learners-passed',
    branchScoped: true,
    request: learnersPassedRequestSchema,
    response: learnersPassedResponseSchema,
    run({ body, branch, user, client }) {
      const b = branch!;
      const req = body as LearnersPassedRequest;
      let updated = 0;
      const skipped: LearnersPassedResponse['skipped'] = [];

      for (const id of req.student_ids) {
        const student = b.students.find((s) => s.id === id);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (!categoryHasLicence(student.category)) {
          skipped.push({ student: toStudentRef(student), reason: 'no_licence' });
          continue;
        }
        if (student.learners_passed_on !== null) {
          skipped.push({ student: toStudentRef(student), reason: 'already_passed' });
          continue;
        }
        // BR-STU-20: no application number, no pass. Nothing of the student changes.
        if (needsAppNo(student, { learners_passed_on: req.passed_on })) {
          skipped.push({ student: toStudentRef(student), reason: 'no_app_no' });
          continue;
        }
        const prevStage = student.stage;
        student.learners_passed_on = req.passed_on;
        if (student.stage === 'enrolled' || student.stage === 'learners_applied') {
          student.stage = 'learners_passed';
        }
        updated += 1;

        appendBranchActivity(b, {
          actor: user,
          action: 'student.learners_passed',
          entity: 'students',
          entity_id: student.id,
          student: toStudentRef(student),
          summary: `Marked ${student.name} as passed on ${req.passed_on}`,
          before: { learners_passed_on: null, stage: prevStage },
          after: { learners_passed_on: req.passed_on, stage: student.stage },
          client,
        });
      }

      return { updated, skipped };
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
      const skipped: TestDateResponse['skipped'] = [];

      for (const id of req.student_ids) {
        const student = branch!.students.find((s) => s.id === id);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (!categoryHasLicence(student.category)) {
          skipped.push({ student: toStudentRef(student), reason: 'no_licence' });
          continue;
        }
        // BR-STU-20: setting a date needs the application number; clearing it does not.
        if (needsAppNo(student, { test_date: req.test_date })) {
          skipped.push({ student: toStudentRef(student), reason: 'no_app_no' });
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
        // BR-IMP-03: no fee in the row = the standard fee of the class for the file's type (BR-STU-05).
        const defaultFee = standardFeeOf(branch!, licenceClass, req.category) ?? 0;
        const totalFeePaise = row.total_fee ? parseRupeesToPaise(row.total_fee) : defaultFee;
        const paidPaise = req.opening && row.amount_paid ? parseRupeesToPaise(row.amount_paid) : 0;
        const takesClasses = categoryHasClasses(req.category);
        const classesDone =
          req.opening && takesClasses && row.classes_done
            ? Math.max(0, Number(row.classes_done) || 0)
            : 0;
        const defs = branch!.settings.class_defaults;
        const groundTotal = takesClasses ? defs.ground_classes : 0;
        const totalClasses = takesClasses ? defs.road_classes + groundTotal : null;
        const hoursPerClass = takesClasses ? branch!.settings.class_defaults.hours_per_class : null;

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
          learners_test_date: null,
          learners_passed_on: row.learners_passed_on || null,
          test_date: row.test_date || null,
          instructor: null,
          licence_no: null,
          licence_issued_on: null,
          money: {
            total_fee_paise: totalFeePaise,
            paid_paise: paidPaise,
            balance_paise: balanceAfter(totalFeePaise, paidPaise),
            payment_status: computePaymentStatus(totalFeePaise, paidPaise),
          },
          discount_paise: 0,
          discount_reason: null,
          past: false,
          classes:
            totalClasses !== null && hoursPerClass !== null
              ? {
                  total_classes: totalClasses,
                  hours_per_class: hoursPerClass,
                  completed_classes: Math.min(classesDone, totalClasses - groundTotal),
                  ground_total: groundTotal,
                  ground_completed: 0,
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
          // BR-IMP-07 (D-147): the classes done before are road classes.
          const capped = Math.min(classesDone, totalClasses - groundTotal);
          branch!.classLog.push({
            id: branch!.nextClassEntryId++,
            student_id: student.id,
            kind: 'opening',
            class_type: 'road',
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

        if (req.send_welcome && computeMessageResult(branch!, store, student, 'welcome') === 'queued') {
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
      const items = filtered
        .slice(offset, offset + limit)
        .map((m) => toPublicOutboxItem(branch!, m));
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
  {
    ep: 'EP-STU-16',
    method: 'GET',
    path: '/api/students/past/folders',
    branchScoped: true,
    response: pastFoldersResponseSchema,
    run({ branch }) {
      // BR-STU-16: past students that are not archived, counted by instructor; the last folder is
      // the students without one.
      const counts = new Map<number | null, { name: string | null; count: number }>();
      for (const raw of branch!.students) {
        if (raw.status !== 'active') continue;
        const s = hydrateStudent(branch!, raw);
        if (!s.past) continue;
        const key = s.instructor?.id ?? null;
        const row = counts.get(key) ?? { name: s.instructor?.name ?? null, count: 0 };
        row.count += 1;
        counts.set(key, row);
      }
      const items = [...counts.entries()]
        .map(([id, row]) => ({
          instructor: id === null ? null : { id, name: row.name ?? '' },
          count: row.count,
        }))
        .sort((a, b) => {
          if (a.instructor === null) return 1;
          if (b.instructor === null) return -1;
          return a.instructor.name.localeCompare(b.instructor.name);
        });
      return { items, total: items.reduce((sum, row) => sum + row.count, 0) };
    },
  },
  {
    ep: 'EP-STU-17',
    method: 'POST',
    path: '/api/students/:id/discount',
    branchScoped: true,
    request: discountRequestSchema,
    response: studentStaffResponseSchema,
    run({ params, body, branch, user, client }) {
      const b = branch!;
      const student = findStudentOrThrow(b, parsePositiveId(params.id));
      const req = body as DiscountRequest;
      // BR-FEE-18: the new discount replaces the old one; the fee to pay moves by the difference.
      const feeBefore = feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise);
      if (exceedsPaise(req.discount_paise, feeBefore)) {
        throw validation({
          discount_paise: `Enter a discount from ₹0 up to ${formatINR(feeBefore)}.`,
        });
      }
      const newFee = feeAfterDiscount(feeBefore, req.discount_paise);
      const paid = computeStudentMoney(b, student).paid_paise;
      if (exceedsPaise(paid, newFee)) {
        throw new MockHttpError({
          status: errorStatus('FEE_BELOW_PAID'),
          code: 'FEE_BELOW_PAID',
          message: errorMessage('FEE_BELOW_PAID'),
        });
      }
      const before = {
        discount_paise: student.discount_paise,
        total_fee_paise: student.money.total_fee_paise,
      };
      student.money.total_fee_paise = newFee;
      student.discount_paise = req.discount_paise;
      student.discount_reason = req.discount_paise > 0 ? (req.reason ?? null) : null;

      appendBranchActivity(b, {
        actor: user,
        action: 'student.discount',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary:
          req.discount_paise > 0
            ? `Gave ${student.name} a discount of ${formatINR(req.discount_paise)}`
            : `Removed the discount of ${student.name}`,
        before,
        after: {
          discount_paise: student.discount_paise,
          discount_reason: student.discount_reason,
          total_fee_paise: newFee,
        },
        client,
      });
      return { student: hydrateStudent(b, student) };
    },
  },
  {
    ep: 'EP-STU-18',
    method: 'POST',
    path: '/api/students/:id/stage',
    branchScoped: true,
    request: instructorStageRequestSchema,
    response: instructorStageResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const b = branch!;
      const student = findStudentOrThrow(b, parsePositiveId(params.id));
      const req = body as InstructorStageRequest;
      // BR-STU-17, D-092, D-136: a current student of the branch whose type has a licence.
      if (!isCurrentStudent(b, student) || !categoryHasLicence(student.category)) {
        throw forbidden();
      }
      // BR-STU-20: a stage of Learner's passed or later, and a test date, need the application number.
      // The body cannot carry it: only the office adds it.
      if (
        needsAppNo(student, {
          stage: req.stage !== student.stage ? req.stage : undefined,
          learners_passed_on:
            req.stage === 'learners_passed' && student.learners_passed_on === null
              ? req.passed_on
              : undefined,
          test_date: req.stage === 'test_scheduled' ? req.test_date : undefined,
        })
      ) {
        throw appNoRequired();
      }
      const actorName = user?.name ?? 'Instructor';
      const before = {
        stage: student.stage,
        learners_passed_on: student.learners_passed_on,
        test_date: student.test_date,
        licence_no: student.licence_no,
        licence_issued_on: student.licence_issued_on,
      };

      // D-113: the pass does not touch groups.
      if (req.stage === 'learners_passed' && student.learners_passed_on === null) {
        if (!req.passed_on) {
          throw validation({ passed_on: 'Choose the date the student passed (not after today).' });
        }
        student.learners_passed_on = req.passed_on;
      }
      if (req.stage === 'test_scheduled' && req.test_date) student.test_date = req.test_date;
      if (req.stage === 'licence_issued') {
        if (req.licence_no !== undefined) student.licence_no = req.licence_no;
        student.licence_issued_on = req.licence_issued_on ?? student.licence_issued_on ?? todayIST(now);
      }
      student.stage = req.stage;

      appendBranchActivity(b, {
        actor: user,
        action: 'student.stage',
        entity: 'students',
        entity_id: student.id,
        student: toStudentRef(student),
        summary: `${actorName} set the stage of ${student.name} to ${req.stage}`,
        before,
        after: {
          stage: student.stage,
          learners_passed_on: student.learners_passed_on,
          test_date: student.test_date,
          licence_no: student.licence_no,
          licence_issued_on: student.licence_issued_on,
        },
        client,
      });

      const current = hydrateStudent(b, student);
      return {
        student: toStudentLite(b, current),
        past: current.past,
      };
    },
  },
  {
    ep: 'EP-STU-19',
    method: 'POST',
    path: '/api/students/enrol',
    branchScoped: true,
    request: enrolRequestSchema,
    response: enrolResponseSchema,
    run({ body, branch, user, now, client }) {
      const b = branch!;
      const req = body as EnrolRequest;
      // BR-STU-19, D-093: only for a type whose switch is on (on by default since D-136).
      const allowed = instructorPermissionsOf(b, user).add_students;
      if (!allowed.includes(req.category)) throw forbidden();

      const phone = cleanIndianPhone(req.whatsapp);
      if (!isValidIndianPhone(phone)) {
        throw validation({ whatsapp: 'Enter a valid 10-digit Indian mobile number.' });
      }
      const standard = standardFeeOf(b, req.licence_class, req.category);
      if (standard === null) throw validation({ licence_class: 'Choose a licence class.' });
      if (req.payment && exceedsPaise(req.payment.amount_paise, standard)) {
        throw mockError('AMOUNT_EXCEEDS_BALANCE');
      }

      const staffRow = b.staff.find((x) => x.id === user?.staff_id);
      const instructor = staffRow
        ? { id: staffRow.id, name: staffRow.name }
        : { id: user?.staff_id ?? 1, name: user?.name ?? 'Instructor' };
      // D-136: the student is not created. One waiting record holds the form as sent, and nothing else
      // changes: no student, no code, no group, no message, no collection request (mock rule 17).
      const id = b.nextPendingStudentId++;
      const record: PendingStudent = {
        id,
        uid: `${b.slug}-ps-${id}`,
        instructor,
        requested_at: now.toISOString(),
        form: structuredClone(req),
        status: 'pending',
        decided_at: null,
        decided_by_name: null,
        reject_reason: null,
        student: null,
      };
      b.pendingStudents.push(record);
      appendBranchActivity(b, {
        actor: user,
        action: 'student.request',
        entity: 'pending_students',
        entity_id: record.id,
        summary:
          `${instructor.name} added ${req.name} (${studentCategoryLabel(req.category)}) for approval` +
          (req.payment
            ? `, ${formatINR(req.payment.amount_paise)} taken in ${req.payment.method === 'upi' ? 'UPI' : 'cash'}`
            : ''),
        after: {
          category: req.category,
          licence_class: req.licence_class,
          payment_amount_paise: req.payment?.amount_paise ?? null,
          payment_method: req.payment?.method ?? null,
        },
        client,
      });
      return { pending_student: toPendingStudentLite(record) };
    },
  },
  {
    // D-136, BR-STU-23: the students added by instructors. Staff and the Super Admin only.
    ep: 'EP-STU-23',
    method: 'GET',
    path: '/api/pending-students',
    branchScoped: true,
    query: epStu23QuerySchema,
    response: epStu23ResponseSchema,
    run({ query, branch }) {
      const b = branch!;
      const q = query as EpStu23Query;
      const status = q.status ?? 'pending';
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const filtered = b.pendingStudents
        .filter((p) => status === 'all' || p.status === status)
        .filter((p) => !q.instructor_staff_id || p.instructor.id === Number(q.instructor_staff_id))
        // Oldest first for the waiting ones, newest first otherwise.
        .sort((a, z) => (status === 'pending' ? a.id - z.id : z.id - a.id));
      const waiting = b.pendingStudents.filter(
        (p) => p.status === 'pending' && (!q.instructor_staff_id || p.instructor.id === Number(q.instructor_staff_id)),
      );
      return {
        items: filtered.slice(offset, offset + limit).map((p) => structuredClone(p)),
        next_cursor: offset + limit < filtered.length ? String(offset + limit) : null,
        totals: { count: waiting.length },
      };
    },
  },
  {
    // One step: what EP-STU-02 does (code, student, group, welcome), the collection request for the money
    // the instructor took, and the record marked approved (mock rule 17).
    ep: 'EP-STU-24',
    method: 'POST',
    path: '/api/pending-students/:id/approve',
    branchScoped: true,
    request: epStu24RequestSchema,
    response: epStu24ResponseSchema,
    run(ctx) {
      const b = ctx.branch!;
      const record = findPendingStudent(b, ctx.params.id);
      const req = ctx.body as EpStu24Request;
      const taken = record.form.payment;
      const sent = record.form as unknown as Record<string, unknown>;
      const changedFields: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(req)) {
        if (key === 'confirm' || key === 'discount_paise' || key === 'discount_reason') continue;
        if (JSON.stringify(value ?? null) !== JSON.stringify(sent[key] ?? null)) changedFields[key] = value;
      }
      const added = addStudentFromForm(ctx, req, {
        approval: {
          addedBy: record.instructor.name,
          pendingStudentId: record.id,
          changedFields,
          collectionUid: taken ? `${b.slug}-pc-${b.nextPendingCollectionId}` : null,
        },
      });

      let collection: PendingCollection | null = null;
      if (taken) {
        const requestId = b.nextPendingCollectionId++;
        const stored: StoredPendingCollection = {
          id: requestId,
          uid: `${b.slug}-pc-${requestId}`,
          student: toStudentRef(added.student),
          instructor: { ...record.instructor },
          amount_paise: taken.amount_paise,
          method: taken.method,
          reference: taken.reference?.trim() ? taken.reference.trim() : null,
          // Dated the moment the instructor sent the student (BR-FEE-19).
          requested_at: record.requested_at,
          status: 'pending',
          decided_at: null,
          decided_by_name: null,
          reject_reason: null,
          payment: null,
        };
        b.pendingCollections.push(stored);
        collection = {
          ...structuredClone(stored),
          balance_paise: computeStudentMoney(b, added.student).balance_paise,
        };
      }

      record.status = 'approved';
      record.decided_at = ctx.now.toISOString();
      record.decided_by_name = ctx.user?.name ?? 'Staff';
      record.student = { id: added.student.id, code: added.student.code };

      return {
        student: added.hydrated,
        message: added.message,
        ...placementAnswer(added.placed),
        collection,
      };
    },
  },
  {
    ep: 'EP-STU-25',
    method: 'POST',
    path: '/api/pending-students/:id/reject',
    branchScoped: true,
    request: epStu25RequestSchema,
    response: epStu25ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const b = branch!;
      const record = findPendingStudent(b, params.id);
      const req = body as EpStu25Request;
      record.status = 'rejected';
      record.decided_at = now.toISOString();
      record.decided_by_name = user?.name ?? 'Staff';
      record.reject_reason = req.reason.trim();
      appendBranchActivity(b, {
        actor: user,
        action: 'student.reject',
        entity: 'pending_students',
        entity_id: record.id,
        summary: `Rejected ${record.form.name}, added by ${record.instructor.name}: ${record.reject_reason}`,
        after: { reason: record.reject_reason },
        client,
      });
      return { pending_student: structuredClone(record) };
    },
  },
  {
    // The learner's test date (BR-STU-21, D-106): set or cleared for one or many students. Setting it
    // needs the application number (BR-STU-20) and moves `enrolled` to `learners_applied`; clearing it
    // moves `learners_applied` back to `enrolled`. Nothing is sent.
    ep: 'EP-STU-21',
    method: 'POST',
    path: '/api/students/learners-test-date',
    branchScoped: true,
    request: learnersTestDateRequestSchema,
    response: learnersTestDateResponseSchema,
    run({ body, branch, user, client }) {
      const req = body as LearnersTestDateRequest;
      const date = req.learners_test_date;
      let updated = 0;
      const skipped: LearnersTestDateResponse['skipped'] = [];

      for (const id of req.student_ids) {
        const student = branch!.students.find((s) => s.id === id);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (!categoryHasLicence(student.category)) {
          skipped.push({ student: toStudentRef(student), reason: 'no_licence' });
          continue;
        }
        if (needsAppNo(student, { learners_test_date: date })) {
          skipped.push({ student: toStudentRef(student), reason: 'no_app_no' });
          continue;
        }
        const before = { learners_test_date: student.learners_test_date, stage: student.stage };
        student.learners_test_date = date;
        if (date && student.stage === 'enrolled') student.stage = 'learners_applied';
        else if (!date && student.stage === 'learners_applied') student.stage = 'enrolled';
        updated += 1;

        appendBranchActivity(branch!, {
          actor: user,
          action: 'student.learners_test_date',
          entity: 'students',
          entity_id: student.id,
          student: toStudentRef(student),
          summary: date
            ? `Set learner's test date to ${date} for ${student.name}`
            : `Cleared learner's test date for ${student.name}`,
          before,
          after: { learners_test_date: date, stage: student.stage },
          client,
        });
      }

      return { updated, skipped };
    },
  },
];
