import {
  addDays,
  duesListResponseSchema,
  duesQuerySchema,
  epPay07ResponseSchema,
  epPay08RequestSchema,
  epPay08ResponseSchema,
  epPay09RequestSchema,
  epPay09ResponseSchema,
  epPay10ResponseSchema,
  epPay11RequestSchema,
  epPay11ResponseSchema,
  epPay12QuerySchema,
  epPay12ResponseSchema,
  epPay13QuerySchema,
  epPay13ResponseSchema,
  epPay14ResponseSchema,
  epPay15RequestSchema,
  epPay15ResponseSchema,
  exceedsPaise,
  formatINR,
  errorMessage,
  errorStatus,
  paymentsListResponseSchema,
  paymentsQuerySchema,
  receiptResponseSchema,
  recordPaymentRequestSchema,
  recordPaymentResponseSchema,
  recordRefundRequestSchema,
  todayIST,
  voidPaymentRequestSchema,
  voidPaymentResponseSchema,
  type CashHandover,
  type CashWithInstructor,
  type DuesItem,
  type DuesQuery,
  type EpPay08Request,
  type EpPay09Request,
  type EpPay11Request,
  type EpPay12Query,
  type EpPay13Query,
  type EpPay15Request,
  type PendingCollection,
  type Payment,
  type PaymentsQuery,
  type RecordPaymentRequest,
  type RecordRefundRequest,
  type SkipReason,
  type StudentRef,
  type VoidPaymentRequest,
} from '@pulikkal/shared';
import {
  computeMessageResult,
  computeStudentMoney,
  enqueueMockOutbox,
  findStudentRaw,
  hydrateStudent,
  instructorPermissionsOf,
  isBranchSenderPaused,
  isCurrentStudent,
  mockEstimate,
  nextReceiptNo,
  pendingCollectionPaise,
  toStudentRef,
  toStudentRow,
} from '../derive';
import type { StoredPendingCollection } from '../seed';
import { appendBranchActivity, type BranchStore } from '../store';
import { MockHttpError, isBlobLike, isFormDataLike, type RouteEntry } from './types';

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

function diffDays(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function mockError(code: Parameters<typeof errorStatus>[0]): MockHttpError {
  return new MockHttpError({ status: errorStatus(code), code, message: errorMessage(code) });
}

/** A request as staff read it (D-133): with the student's balance now, so a stale one is visible. */
function toPendingCollection(b: BranchStore, c: StoredPendingCollection): PendingCollection {
  const student = findStudentRaw(b, c.student.id);
  return {
    ...structuredClone(c),
    balance_paise: student ? computeStudentMoney(b, student).balance_paise : 0,
  };
}

function findPendingCollection(b: BranchStore, rawId: string): StoredPendingCollection {
  const found = b.pendingCollections.find((c) => c.id === parsePositiveId(rawId));
  if (!found) throw mockError('NOT_FOUND');
  // BR-FEE-19: a request is decided once.
  if (found.status !== 'pending') throw mockError('WRONG_STATUS');
  return found;
}

export const paymentRoutes: RouteEntry[] = [
  {
    ep: 'EP-PAY-01',
    method: 'GET',
    path: '/api/payments',
    branchScoped: true,
    query: paymentsQuerySchema,
    response: paymentsListResponseSchema,
    run({ query, branch }) {
      const q = query as PaymentsQuery;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const voidedFilter = q.voided ?? 'all';
      const openingFilter = q.opening ?? 'no';
      const needle = q.q?.trim().toLowerCase() ?? '';

      const filtered = branch!.payments
        .filter((p) => {
          if (openingFilter === 'no' && p.opening) return false;
          if (voidedFilter === 'yes' && p.voided_at === null) return false;
          if (voidedFilter === 'no' && p.voided_at !== null) return false;
          if (q.from && p.paid_on < q.from) return false;
          if (q.to && p.paid_on > q.to) return false;
          if (q.method && p.method !== q.method) return false;
          if (q.kind && p.kind !== q.kind) return false;
          if (q.student_id && p.student.id !== Number(q.student_id)) return false;
          if (
            q.collected_by_staff_id &&
            p.collected_by?.id !== Number(q.collected_by_staff_id)
          ) {
            return false;
          }
          if (needle) {
            const hay = `${p.receipt_no} ${p.student.name} ${p.student.code} ${p.student.whatsapp} ${p.reference ?? ''}`.toLowerCase();
            if (!hay.includes(needle)) return false;
          }
          return true;
        })
        .sort((a, b) => b.id - a.id);

      let received_paise = 0;
      let refunded_paise = 0;
      let voided_paise = 0;
      for (const p of filtered) {
        if (p.voided_at !== null) {
          voided_paise += p.amount_paise;
        } else if (p.kind === 'payment') {
          received_paise += p.amount_paise;
        } else {
          refunded_paise += p.amount_paise;
        }
      }

      const items = filtered.slice(offset, offset + limit).map((p) => structuredClone(p));
      const next_cursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return {
        items,
        next_cursor,
        totals: {
          received_paise,
          refunded_paise,
          voided_paise,
          count: filtered.length,
        },
      };
    },
  },
  {
    ep: 'EP-PAY-02',
    method: 'POST',
    path: '/api/students/:id/payments',
    branchScoped: true,
    request: recordPaymentRequestSchema,
    response: recordPaymentResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const id = parsePositiveId(params.id);
      const req = body as RecordPaymentRequest;
      const student = findStudentRaw(branch!, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const paidOn = req.paid_on ?? todayIST(now);
      const payment: Payment = {
        id: branch!.nextPaymentId++,
        kind: 'payment',
        receipt_no: nextReceiptNo(branch!),
        student: toStudentRef(student),
        amount_paise: req.amount_paise,
        method: req.method,
        reference: req.reference?.trim() ? req.reference.trim() : null,
        note: req.note?.trim() ? req.note.trim() : null,
        paid_on: paidOn,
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

      const money = computeStudentMoney(branch!, student);
      const message = computeMessageResult(branch!, store, student, 'payment');
      if (message === 'queued') {
        enqueueMockOutbox(branch!, store, {
          kind: 'payment_received',
          student,
          values: {
            amount_paise: payment.amount_paise,
            receipt_no: payment.receipt_no,
            paid_on: payment.paid_on,
            method: payment.method,
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
          },
          actorName: user?.name ?? null,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'payment.create',
        entity: 'payments',
        entity_id: payment.id,
        student: toStudentRef(student),
        summary: `Recorded payment ${payment.receipt_no} for ${student.name}`,
        after: { receipt_no: payment.receipt_no, amount_paise: payment.amount_paise, method: payment.method },
        client,
      });

      return { payment: structuredClone(payment), money, message };
    },
  },
  {
    ep: 'EP-PAY-03',
    method: 'POST',
    path: '/api/students/:id/refunds',
    branchScoped: true,
    request: recordRefundRequestSchema,
    response: recordPaymentResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const id = parsePositiveId(params.id);
      const req = body as RecordRefundRequest;
      const student = findStudentRaw(branch!, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const paidOn = req.paid_on ?? todayIST(now);
      const payment: Payment = {
        id: branch!.nextPaymentId++,
        kind: 'refund',
        receipt_no: nextReceiptNo(branch!),
        student: toStudentRef(student),
        amount_paise: req.amount_paise,
        method: req.method,
        reference: req.reference?.trim() ? req.reference.trim() : null,
        note: req.reason.trim(),
        paid_on: paidOn,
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

      const money = computeStudentMoney(branch!, student);
      const message = computeMessageResult(branch!, store, student, 'payment');
      if (message === 'queued') {
        enqueueMockOutbox(branch!, store, {
          kind: 'refund_issued',
          student,
          values: {
            amount_paise: payment.amount_paise,
            receipt_no: payment.receipt_no,
            paid_on: payment.paid_on,
            method: payment.method,
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
          },
          actorName: user?.name ?? null,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'payment.refund',
        entity: 'payments',
        entity_id: payment.id,
        student: toStudentRef(student),
        summary: `Recorded refund ${payment.receipt_no} for ${student.name}: ${req.reason.trim()}`,
        after: { receipt_no: payment.receipt_no, amount_paise: payment.amount_paise, method: payment.method },
        client,
      });

      return { payment: structuredClone(payment), money, message };
    },
  },
  {
    ep: 'EP-PAY-04',
    method: 'GET',
    path: '/api/payments/:id',
    branchScoped: true,
    response: receiptResponseSchema,
    run({ params, branch }) {
      const id = parsePositiveId(params.id);
      const payment = branch!.payments.find((p) => p.id === id);
      if (!payment) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const student = findStudentRaw(branch!, payment.student.id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const money = computeStudentMoney(branch!, student);
      return {
        payment: structuredClone(payment),
        money,
        branch: {
          name: branch!.settings.profile.name,
          address: branch!.settings.profile.address,
          phone: branch!.settings.profile.phone,
        },
        student: {
          code: student.code,
          name: student.name,
          category: student.category,
          licence_class: student.licence_class,
          whatsapp: student.whatsapp,
        },
      };
    },
  },
  {
    ep: 'EP-PAY-05',
    method: 'POST',
    path: '/api/payments/:id/void',
    branchScoped: true,
    request: voidPaymentRequestSchema,
    response: voidPaymentResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const id = parsePositiveId(params.id);
      const req = body as VoidPaymentRequest;
      const payment = branch!.payments.find((p) => p.id === id);
      if (!payment) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const student = findStudentRaw(branch!, payment.student.id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      payment.voided_at = now.toISOString();
      payment.voided_by_name = user?.name ?? 'Staff';
      payment.void_reason = req.reason.trim();

      const money = computeStudentMoney(branch!, student);
      const message = payment.opening
        ? ('none' as const)
        : computeMessageResult(branch!, store, student, 'payment');
      if (message === 'queued') {
        enqueueMockOutbox(branch!, store, {
          kind: 'payment_cancelled',
          student,
          values: {
            amount_paise: payment.amount_paise,
            receipt_no: payment.receipt_no,
            paid_on: payment.paid_on,
            method: payment.method,
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
          },
          actorName: user?.name ?? null,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'payment.void',
        entity: 'payments',
        entity_id: payment.id,
        student: toStudentRef(student),
        summary: `Cancelled ${payment.receipt_no} for ${student.name}: ${payment.void_reason}`,
        after: { voided_at: payment.voided_at, void_reason: payment.void_reason },
        client,
      });

      return { payment: structuredClone(payment), money, message };
    },
  },
  {
    ep: 'EP-PAY-06',
    method: 'GET',
    path: '/api/dues',
    branchScoped: true,
    query: duesQuerySchema,
    response: duesListResponseSchema,
    run({ query, branch, now }) {
      const q = query as DuesQuery;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const today = todayIST(now);
      const needle = q.q?.trim().toLowerCase() ?? '';
      const withinDays = q.test_within_days !== undefined ? Number(q.test_within_days) : null;
      const maxTestDate = withinDays !== null ? addDays(today, withinDays) : null;

      const allDues: DuesItem[] = branch!.students
        .filter((s) => s.status === 'active')
        .map((raw) => hydrateStudent(branch!, raw))
        .filter((s) => s.money.balance_paise > 0)
        .filter((s) => {
          if (q.category && s.category !== q.category) return false;
          if (q.group_id === 'none' && s.group !== null) return false;
          if (q.group_id && q.group_id !== 'none' && s.group?.id !== Number(q.group_id)) return false;
          if (maxTestDate !== null) {
            if (!s.test_date || s.test_date > maxTestDate) return false;
          }
          if (needle) {
            const digits = needle.replace(/\D/g, '');
            const matches =
              s.name.toLowerCase().includes(needle) ||
              s.code.toLowerCase().includes(needle) ||
              (digits.length >= 2 && s.whatsapp.includes(digits));
            if (!matches) return false;
          }
          return true;
        })
        .map((s) => {
          const days = s.test_date ? diffDays(today, s.test_date) : null;
          return {
            ...toStudentRow(s),
            test_soon: days !== null && days >= 0 && days <= 7,
            overdue: days !== null && days < 0,
            last_reminded_on: branch!.lastRemindedOn.get(s.id) ?? null,
          };
        })
        // BR-FEE-14: earliest test_date first, no date last, then largest balance first
        .sort((a, b) => {
          if (a.test_date && !b.test_date) return -1;
          if (!a.test_date && b.test_date) return 1;
          if (a.test_date && b.test_date && a.test_date !== b.test_date) {
            return a.test_date.localeCompare(b.test_date);
          }
          return b.money.balance_paise - a.money.balance_paise;
        });

      const outstanding_paise = allDues.reduce((sum, s) => sum + s.money.balance_paise, 0);
      const items = allDues.slice(offset, offset + limit);
      const next_cursor = offset + limit < allDues.length ? String(offset + limit) : null;

      return {
        items,
        next_cursor,
        totals: {
          students: allDues.length,
          outstanding_paise,
        },
      };
    },
  },
  {
    ep: 'EP-PAY-07',
    method: 'POST',
    path: '/api/students/:id/remind',
    branchScoped: true,
    response: epPay07ResponseSchema,
    run({ params, branch, store, user, now, client }) {
      const b = branch!;
      const student = findStudentRaw(b, parsePositiveId(params.id));
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const today = todayIST(now);
      if (b.lastRemindedOn.get(student.id) === today) {
        return { message: 'already_today' as const };
      }
      const result = computeMessageResult(b, store, student, 'fee_reminder');
      if (result === 'queued') {
        const money = computeStudentMoney(b, student);
        enqueueMockOutbox(b, store, {
          kind: 'fee_reminder',
          student,
          values: {
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
            test_date: student.test_date,
          },
          actorName: user?.name ?? null,
          related_type: 'student',
          related_id: student.id,
        });
        b.lastRemindedOn.set(student.id, today);
        appendBranchActivity(b, {
          actor: user,
          action: 'payment.remind',
          entity: 'students',
          entity_id: student.id,
          student: toStudentRef(student),
          summary: `Queued balance reminder for ${student.name}`,
          client,
        });
      }
      return { message: result };
    },
  },
  {
    ep: 'EP-PAY-08',
    method: 'POST',
    path: '/api/dues/remind',
    branchScoped: true,
    request: epPay08RequestSchema,
    response: epPay08ResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const b = branch!;
      const req = body as EpPay08Request;
      const today = todayIST(now);
      let audienceIds: number[] = [];

      if (req.scope === 'all') {
        audienceIds = b.students
          .filter((s) => s.status === 'active' && computeStudentMoney(b, s).balance_paise > 0)
          .map((s) => s.id);
      } else if (req.scope === 'group' && req.group_id) {
        const memberIds = b.groupMembers
          .filter((m) => m.group_id === req.group_id)
          .map((m) => m.student_id);
        audienceIds = memberIds;
      } else if (req.scope === 'students' && req.student_ids) {
        audienceIds = req.student_ids;
      }

      const skipped: { student: StudentRef; reason: SkipReason }[] = [];
      let eligible = 0;

      for (const sid of new Set(audienceIds)) {
        const student = findStudentRaw(b, sid);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        const money = computeStudentMoney(b, student);
        if (money.balance_paise <= 0) {
          skipped.push({ student: toStudentRef(student), reason: 'no_balance' });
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
        if (b.lastRemindedOn.get(student.id) === today) {
          skipped.push({ student: toStudentRef(student), reason: 'already_today' });
          continue;
        }
        eligible += 1;
        if (!req.dry_run) {
          enqueueMockOutbox(b, store, {
            kind: 'fee_reminder',
            student,
            values: {
              total_fee_paise: money.total_fee_paise,
              total_paid_paise: money.paid_paise,
              balance_paise: money.balance_paise,
              test_date: student.test_date,
            },
            actorName: user?.name ?? null,
            related_type: 'student',
            related_id: student.id,
          });
          b.lastRemindedOn.set(student.id, today);
        }
      }

      if (!req.dry_run && eligible > 0) {
        appendBranchActivity(b, {
          actor: user,
          action: 'dues.remind',
          entity: 'students',
          entity_id: null,
          summary: `Queued ${eligible} balance reminder(s)`,
          after: { scope: req.scope, queued: eligible, skipped: skipped.length },
          client,
        });
      }

      return {
        queued: req.dry_run ? 0 : eligible,
        skipped,
        estimate: mockEstimate(eligible, now, isBranchSenderPaused(b, store)),
      };
    },
  },
  {
    ep: 'EP-PAY-09',
    method: 'POST',
    path: '/api/students/:id/collect',
    branchScoped: true,
    request: epPay09RequestSchema,
    response: epPay09ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const b = branch!;
      const id = parsePositiveId(params.id);
      const req = body as EpPay09Request;
      const student = findStudentRaw(b, id);
      if (!student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      // BR-FEE-15, BR-STU-18, D-136: an instructor (the route's only role, named here: D-109), for any
      // current student of the branch, of every type, and only while the instructor's switch is on.
      if (
        user?.role !== 'instructor' ||
        !isCurrentStudent(b, student) ||
        !instructorPermissionsOf(b, user).collect_fees
      ) {
        throw new MockHttpError({
          status: errorStatus('FORBIDDEN'),
          code: 'FORBIDDEN',
          message: errorMessage('FORBIDDEN'),
        });
      }

      const staffRow = b.staff.find((s) => s.id === user?.staff_id);
      const instructorRef = staffRow
        ? { id: staffRow.id, name: staffRow.name }
        : { id: user?.staff_id ?? 1, name: user?.name ?? 'Instructor' };

      // As the server: under ₹1 is a VALIDATION error. The cap of BR-FEE-15 comes only through "fail next"
      // (mock rules 1 and 16; the approval still checks the balance).
      const balance = computeStudentMoney(b, student).balance_paise;
      const waiting = pendingCollectionPaise(b, student.id);
      if (req.amount_paise < 100) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { amount_paise: 'Minimum payment is ₹1.' },
        });
      }

      // A request, not a payment: no receipt number, no message, the balance stays (mock rule 16).
      const requestId = b.nextPendingCollectionId++;
      const record: StoredPendingCollection = {
        id: requestId,
        uid: `${b.slug}-pc-${requestId}`,
        student: toStudentRef(student),
        instructor: instructorRef,
        amount_paise: req.amount_paise,
        method: req.method,
        reference: req.reference?.trim() ? req.reference.trim() : null,
        requested_at: now.toISOString(),
        status: 'pending',
        decided_at: null,
        decided_by_name: null,
        reject_reason: null,
        payment: null,
      };
      b.pendingCollections.push(record);

      appendBranchActivity(b, {
        actor: user,
        action: 'payment.collect_request',
        entity: 'pending_collection',
        entity_id: requestId,
        student: toStudentRef(student),
        summary: `${instructorRef.name} sent ${formatINR(record.amount_paise)} from ${student.name} for approval`,
        after: {
          amount_paise: record.amount_paise,
          method: record.method,
          collected_by_staff_id: instructorRef.id,
        },
        client,
      });

      return {
        request: {
          uid: record.uid,
          amount_paise: record.amount_paise,
          method: record.method,
          requested_at: record.requested_at,
        },
        pending_collection_paise: waiting + record.amount_paise,
        balance_paise: balance,
      };
    },
  },
  {
    ep: 'EP-PAY-10',
    method: 'GET',
    path: '/api/cash-with-instructors',
    branchScoped: true,
    response: epPay10ResponseSchema,
    run({ branch }) {
      const b = branch!;
      const byInstructor = new Map<
        number,
        { instructor: { id: number; name: string }; amount_paise: number; payments: Payment[] }
      >();

      for (const p of b.payments) {
        if (
          p.voided_at !== null ||
          p.kind !== 'payment' ||
          p.method !== 'cash' ||
          p.collected_by === null ||
          p.handed_over_on !== null
        ) {
          continue;
        }
        const entry = byInstructor.get(p.collected_by.id) ?? {
          instructor: { ...p.collected_by },
          amount_paise: 0,
          payments: [],
        };
        entry.amount_paise += p.amount_paise;
        entry.payments.push(structuredClone(p));
        byInstructor.set(p.collected_by.id, entry);
      }

      const items: CashWithInstructor[] = [...byInstructor.values()]
        .map((entry) => ({
          instructor: entry.instructor,
          amount_paise: entry.amount_paise,
          count: entry.payments.length,
          payments: entry.payments.sort((a, z) => z.id - a.id),
        }))
        .sort((a, z) => a.instructor.name.localeCompare(z.instructor.name));

      const total_paise = items.reduce((sum, item) => sum + item.amount_paise, 0);
      return { items, total_paise };
    },
  },
  {
    ep: 'EP-PAY-11',
    method: 'POST',
    path: '/api/cash-handovers',
    branchScoped: true,
    request: epPay11RequestSchema,
    response: epPay11ResponseSchema,
    run({ body, branch, user, now, client }) {
      const b = branch!;
      const req = body as EpPay11Request;
      const staffRow = b.staff.find((s) => s.id === req.instructor_staff_id);
      if (!staffRow) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const idSet = new Set(req.payment_ids);
      const matched = b.payments.filter((p) => idSet.has(p.id));
      if (matched.length === 0) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const receivedOn = req.received_on ?? todayIST(now);
      let amount_paise = 0;
      for (const p of matched) {
        p.handed_over_on = receivedOn;
        amount_paise += p.amount_paise;
      }

      const handover: CashHandover = {
        id: b.nextHandoverId++,
        instructor: { id: staffRow.id, name: staffRow.name },
        amount_paise,
        count: matched.length,
        received_on: receivedOn,
        note: req.note?.trim() ? req.note.trim() : null,
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
        deleted_paise: 0,
      };
      b.cashHandovers.unshift(handover);

      appendBranchActivity(b, {
        actor: user,
        action: 'cash.handover',
        entity: 'cash_handovers',
        entity_id: handover.id,
        summary: `Received cash from ${staffRow.name} (${matched.length} receipt(s))`,
        after: {
          instructor_staff_id: staffRow.id,
          amount_paise,
          count: matched.length,
          received_on: receivedOn,
        },
        client,
      });

      return { handover: structuredClone(handover) };
    },
  },
  {
    ep: 'EP-PAY-12',
    method: 'GET',
    path: '/api/cash-handovers',
    branchScoped: true,
    query: epPay12QuerySchema,
    response: epPay12ResponseSchema,
    run({ query, branch }) {
      const b = branch!;
      const q = query as EpPay12Query;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;

      const filtered = b.cashHandovers
        .filter((h) => {
          if (q.instructor_staff_id && h.instructor.id !== Number(q.instructor_staff_id)) {
            return false;
          }
          if (q.from && h.received_on < q.from) return false;
          if (q.to && h.received_on > q.to) return false;
          return true;
        })
        .sort((a, z) => z.id - a.id);

      const items = filtered.slice(offset, offset + limit).map((h) => structuredClone(h));
      const next_cursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor };
    },
  },
  {
    // D-133, BR-FEE-19: the collections of instructors that wait for approval. Staff and Super Admin only.
    ep: 'EP-PAY-13',
    method: 'GET',
    path: '/api/pending-collections',
    branchScoped: true,
    query: epPay13QuerySchema,
    response: epPay13ResponseSchema,
    run({ query, branch }) {
      const b = branch!;
      const q = query as EpPay13Query;
      const status = q.status ?? 'pending';
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const filtered = b.pendingCollections
        .filter((c) => status === 'all' || c.status === status)
        .filter((c) => !q.instructor_staff_id || c.instructor.id === Number(q.instructor_staff_id))
        // Oldest first for the waiting ones, newest first otherwise, by when each was sent (D-139).
        .sort((a, z) => {
          const byTime = a.requested_at < z.requested_at ? -1 : a.requested_at > z.requested_at ? 1 : a.id - z.id;
          return status === 'pending' ? byTime : -byTime;
        });
      const items = filtered.slice(offset, offset + limit).map((c) => toPendingCollection(b, c));
      // D-139: with an instructor filter the totals are that instructor's waiting requests.
      const waiting = b.pendingCollections.filter(
        (c) => c.status === 'pending' && (!q.instructor_staff_id || c.instructor.id === Number(q.instructor_staff_id)),
      );
      return {
        items,
        next_cursor: offset + limit < filtered.length ? String(offset + limit) : null,
        totals: {
          count: waiting.length,
          amount_paise: waiting.reduce((sum, c) => sum + c.amount_paise, 0),
        },
      };
    },
  },
  {
    // One step: the payment with the next receipt number, its message, for cash the hand-over, and the
    // request marked approved (mock rule 16).
    ep: 'EP-PAY-14',
    method: 'POST',
    path: '/api/pending-collections/:id/approve',
    branchScoped: true,
    response: epPay14ResponseSchema,
    run({ params, branch, store, user, now, client }) {
      const b = branch!;
      const record = findPendingCollection(b, params.id);
      const student = findStudentRaw(b, record.student.id);
      if (!student) throw mockError('NOT_FOUND');
      if (student.status === 'archived') throw mockError('STUDENT_ARCHIVED');
      // The balance is checked again: it may have fallen since the request.
      if (exceedsPaise(record.amount_paise, computeStudentMoney(b, student).balance_paise)) {
        throw mockError('AMOUNT_EXCEEDS_BALANCE');
      }

      const approver = user?.name ?? 'Staff';
      const today = todayIST(now);
      const payment: Payment = {
        id: b.nextPaymentId++,
        kind: 'payment',
        receipt_no: nextReceiptNo(b),
        student: toStudentRef(student),
        amount_paise: record.amount_paise,
        method: record.method,
        reference: record.reference,
        note: null,
        paid_on: today,
        opening: false,
        created_at: now.toISOString(),
        created_by_name: approver,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
        collected_by: { ...record.instructor },
        // The office has the cash: it is never "with the instructor" (BR-FEE-17).
        handed_over_on: record.method === 'cash' ? today : null,
      };
      b.payments.unshift(payment);

      let handover: CashHandover | null = null;
      if (record.method === 'cash') {
        handover = {
          id: b.nextHandoverId++,
          instructor: { ...record.instructor },
          amount_paise: record.amount_paise,
          count: 1,
          received_on: today,
          note: null,
          created_at: now.toISOString(),
          created_by_name: approver,
          deleted_paise: 0,
        };
        b.cashHandovers.unshift(handover);
      }

      record.status = 'approved';
      record.decided_at = now.toISOString();
      record.decided_by_name = approver;
      record.payment = { id: payment.id, receipt_no: payment.receipt_no };

      const money = computeStudentMoney(b, student);
      const message = computeMessageResult(b, store, student, 'payment');
      if (message === 'queued') {
        enqueueMockOutbox(b, store, {
          kind: 'payment_received',
          student,
          values: {
            amount_paise: payment.amount_paise,
            receipt_no: payment.receipt_no,
            paid_on: payment.paid_on,
            method: payment.method,
            total_fee_paise: money.total_fee_paise,
            total_paid_paise: money.paid_paise,
            balance_paise: money.balance_paise,
          },
          actorName: approver,
        });
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'payment.collect',
        entity: 'payments',
        entity_id: payment.id,
        student: toStudentRef(student),
        summary: `${approver} approved ${formatINR(payment.amount_paise)} (${payment.receipt_no}) collected by ${record.instructor.name} from ${student.name}`,
        after: {
          receipt_no: payment.receipt_no,
          amount_paise: payment.amount_paise,
          method: payment.method,
          collected_by_staff_id: record.instructor.id,
        },
        client,
      });

      return {
        collection: toPendingCollection(b, record),
        payment: structuredClone(payment),
        money,
        handover: handover ? structuredClone(handover) : null,
        message,
      };
    },
  },
  {
    // The reason and nothing else: no payment, no receipt number, no message.
    ep: 'EP-PAY-15',
    method: 'POST',
    path: '/api/pending-collections/:id/reject',
    branchScoped: true,
    request: epPay15RequestSchema,
    response: epPay15ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const b = branch!;
      const req = body as EpPay15Request;
      const record = findPendingCollection(b, params.id);
      const decider = user?.name ?? 'Staff';
      record.status = 'rejected';
      record.decided_at = now.toISOString();
      record.decided_by_name = decider;
      record.reject_reason = req.reason;

      appendBranchActivity(b, {
        actor: user,
        action: 'payment.collect_reject',
        entity: 'pending_collection',
        entity_id: record.id,
        student: { ...record.student },
        summary: `${decider} rejected ${formatINR(record.amount_paise)} collected by ${record.instructor.name} from ${record.student.name}`,
        after: {
          amount_paise: record.amount_paise,
          method: record.method,
          collected_by_staff_id: record.instructor.id,
          reason: req.reason,
        },
        client,
      });

      return { collection: toPendingCollection(b, record) };
    },
  },
  {
    // D-138, mock rule 18: the browser's receipt PDF for the payment's WhatsApp. The first file is kept.
    ep: 'EP-PAY-16',
    method: 'POST',
    path: '/api/payments/:id/receipt-pdf',
    branchScoped: true,
    status: 204,
    run({ params, body, branch }) {
      const b = branch!;
      const fail = (code: 'NOT_FOUND' | 'WRONG_STATUS' | 'VALIDATION' | 'FILE_TYPE' | 'FILE_TOO_LARGE') => {
        throw new MockHttpError({ status: errorStatus(code), code, message: errorMessage(code) });
      };
      const payment = b.payments.find((p) => p.id === parsePositiveId(params.id));
      if (!payment) fail('NOT_FOUND');
      if (payment!.kind !== 'payment' || payment!.voided_at !== null) fail('WRONG_STATUS');
      const file = isFormDataLike(body) ? body.get('file') : null;
      if (!isBlobLike(file)) fail('VALIDATION');
      const blob = file as Blob;
      if (blob.type !== 'application/pdf') fail('FILE_TYPE');
      if (blob.size > 2 * 1024 * 1024) fail('FILE_TOO_LARGE');
      const key = `receipts/payment-${payment!.id}.pdf`;
      if (!b.files.has(key)) b.files.set(key, blob);
      return undefined;
    },
  },
];
