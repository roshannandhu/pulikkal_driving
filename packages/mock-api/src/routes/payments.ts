import {
  addDays,
  duesListResponseSchema,
  duesQuerySchema,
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
  type DuesItem,
  type DuesQuery,
  type Payment,
  type PaymentsQuery,
  type RecordPaymentRequest,
  type RecordRefundRequest,
  type VoidPaymentRequest,
} from '@pulikkal/shared';
import {
  computeMessageResult,
  computeStudentMoney,
  enqueueMockOutbox,
  findStudentRaw,
  hydrateStudent,
  nextReceiptNo,
  toStudentRef,
  toStudentRow,
} from '../derive';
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

function diffDays(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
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
            last_reminded_on: null,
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
];
