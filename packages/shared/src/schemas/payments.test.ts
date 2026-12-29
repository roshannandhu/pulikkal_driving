import { describe, expect, it } from 'vitest';
import {
  duesListResponseSchema,
  epPay07ResponseSchema,
  epPay08RequestSchema,
  epPay08ResponseSchema,
  paymentsListResponseSchema,
  receiptResponseSchema,
  recordPaymentRequestSchema,
  recordRefundRequestSchema,
  voidPaymentRequestSchema,
  cashHandoverSchema,
  epPay09RequestSchema,
  epPay09ResponseSchema,
  epPay10ResponseSchema,
  epPay11RequestSchema,
  epPay12ResponseSchema,
  epPay13QuerySchema,
  epPay13ResponseSchema,
  epPay15RequestSchema,
  pendingCollectionSchema,
} from './payments';
import { paymentSchema } from './common';

const samplePayment = {
  id: 1,
  kind: 'payment' as const,
  receipt_no: 'PLK-202612-0001',
  student: { id: 2, code: 'PLK-00002', name: 'Rahul Menon', whatsapp: '9847011202' },
  amount_paise: 300000,
  method: 'cash' as const,
  reference: null,
  note: null,
  paid_on: '2026-12-10',
  opening: false,
  created_at: '2026-12-10T05:00:00Z',
  created_by_name: 'Priya',
  voided_at: null,
  voided_by_name: null,
  void_reason: null,
  collected_by: null,
  handed_over_on: null,
};

const sampleMoney = {
  total_fee_paise: 1000000,
  paid_paise: 500000,
  balance_paise: 500000,
  payment_status: 'partial' as const,
};

describe('payment schemas (P3-T01)', () => {
  it('validates EP-PAY-02 amounts as positive whole integers and rejects floats or extra keys', () => {
    expect(
      recordPaymentRequestSchema.safeParse({
        amount_paise: 500000,
        method: 'upi',
        reference: 'TXN123',
      }).success,
    ).toBe(true);
    expect(
      recordPaymentRequestSchema.safeParse({
        amount_paise: 100.5,
        method: 'cash',
      }).success,
    ).toBe(false);
    expect(
      recordPaymentRequestSchema.safeParse({
        amount_paise: 0,
        method: 'cash',
      }).success,
    ).toBe(false);
    expect(
      recordPaymentRequestSchema.safeParse({
        amount_paise: 10000,
        method: 'cash',
        extra: true,
      }).success,
    ).toBe(false);
  });

  it('requires reason >= 5 characters for refund and void', () => {
    expect(
      recordRefundRequestSchema.safeParse({ amount_paise: 100000, method: 'cash', reason: 'abc' }).success,
    ).toBe(false);
    expect(
      recordRefundRequestSchema.safeParse({
        amount_paise: 100000,
        method: 'cash',
        reason: 'Student withdrew',
      }).success,
    ).toBe(true);
    expect(voidPaymentRequestSchema.safeParse({ reason: 'dup' }).success).toBe(false);
    expect(voidPaymentRequestSchema.safeParse({ reason: 'Entered twice' }).success).toBe(true);
  });

  it('parses EP-PAY-01, EP-PAY-04 and EP-PAY-06 responses', () => {
    expect(
      paymentsListResponseSchema.safeParse({
        items: [samplePayment],
        next_cursor: null,
        totals: {
          received_paise: 300000,
          refunded_paise: 0,
          voided_paise: 0,
          count: 1,
        },
      }).success,
    ).toBe(true);

    expect(
      receiptResponseSchema.safeParse({
        payment: samplePayment,
        money: sampleMoney,
        branch: { name: 'Pulikkal Motor Driving School', address: '', phone: '' },
        student: {
          code: 'PLK-00002',
          name: 'Rahul Menon',
          category: 'learning',
          licence_class: 'LMV',
          whatsapp: '9847011202',
        },
      }).success,
    ).toBe(true);

    expect(
      duesListResponseSchema.safeParse({
        items: [],
        next_cursor: null,
        totals: { students: 0, outstanding_paise: 0 },
      }).success,
    ).toBe(true);
  });

  it('validates EP-PAY-07 and EP-PAY-08 reminders (P5-T01)', () => {
    expect(epPay07ResponseSchema.safeParse({ message: 'queued' }).success).toBe(true);
    expect(epPay07ResponseSchema.safeParse({ message: 'already_today' }).success).toBe(true);
    expect(epPay07ResponseSchema.safeParse({ message: 'sent' }).success).toBe(false);
    expect(epPay07ResponseSchema.safeParse({ message: 'queued', extra: true }).success).toBe(false);

    expect(epPay08RequestSchema.safeParse({ scope: 'all', dry_run: true }).success).toBe(true);
    expect(
      epPay08RequestSchema.safeParse({ scope: 'group', group_id: 1, dry_run: false }).success,
    ).toBe(true);
    expect(
      epPay08RequestSchema.safeParse({ scope: 'students', student_ids: [1, 2], dry_run: false })
        .success,
    ).toBe(true);
    expect(epPay08RequestSchema.safeParse({ scope: 'everyone', dry_run: true }).success).toBe(false);
    expect(
      epPay08RequestSchema.safeParse({ scope: 'all', dry_run: true, extra: true }).success,
    ).toBe(false);

    const estimate = {
      count: 2,
      minutes: 1,
      finishes_at: '2026-12-21T10:02:00.000Z',
      spills_to_next_day: false,
    };
    expect(epPay08ResponseSchema.safeParse({ queued: 2, skipped: [], estimate }).success).toBe(
      true,
    );
    expect(epPay08ResponseSchema.safeParse({ queued: -1, skipped: [], estimate }).success).toBe(
      false,
    );
    expect(
      epPay08ResponseSchema.safeParse({ queued: 2, skipped: [], estimate, extra: true }).success,
    ).toBe(false);
  });
});

describe('fees taken by instructors and cash hand-overs (D-073)', () => {
  it('EP-PAY-09 takes only cash or UPI, a whole amount and an optional reference, never a date or a note', () => {
    expect(epPay09RequestSchema.safeParse({ amount_paise: 200000, method: 'cash' }).success).toBe(true);
    expect(
      epPay09RequestSchema.safeParse({ amount_paise: 200000, method: 'upi', reference: 'UPI123' }).success,
    ).toBe(true);
    expect(epPay09RequestSchema.safeParse({ amount_paise: 200000, method: 'bank' }).success).toBe(false);
    expect(
      epPay09RequestSchema.safeParse({ amount_paise: 200000, method: 'cash', paid_on: '2026-12-10' })
        .success,
    ).toBe(false);
    expect(
      epPay09RequestSchema.safeParse({ amount_paise: 200000, method: 'cash', note: 'Gift' }).success,
    ).toBe(false);
    expect(epPay09RequestSchema.safeParse({ amount_paise: 0, method: 'cash' }).success).toBe(false);
  });

  it('EP-PAY-09 answers with the request and no receipt, payment date or message (D-133)', () => {
    const answer = {
      request: { uid: 'pc-1', amount_paise: 200000, method: 'cash', requested_at: '2026-12-21T05:00:00Z' },
      pending_collection_paise: 200000,
      balance_paise: 500000,
    };
    expect(epPay09ResponseSchema.safeParse(answer).success).toBe(true);
    expect(epPay09ResponseSchema.safeParse({ ...answer, receipt_no: 'PLK-R-000124' }).success).toBe(false);
    expect(epPay09ResponseSchema.safeParse({ ...answer, message: 'queued' }).success).toBe(false);
  });

  it('a PendingCollection is strict, and EP-PAY-13 to 15 take what docs/05 says (D-133)', () => {
    const collection = {
      id: 7,
      uid: 'pc-7',
      student: { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '9847000002' },
      instructor: { id: 1, name: 'Arun' },
      amount_paise: 200000,
      method: 'upi',
      reference: 'UPI123',
      requested_at: '2026-12-21T05:00:00Z',
      status: 'pending',
      decided_at: null,
      decided_by_name: null,
      reject_reason: null,
      payment: null,
      balance_paise: 500000,
    };
    expect(pendingCollectionSchema.safeParse(collection).success).toBe(true);
    expect(pendingCollectionSchema.safeParse({ ...collection, method: 'bank' }).success).toBe(false);
    expect(pendingCollectionSchema.safeParse({ ...collection, total_fee_paise: 1 }).success).toBe(false);
    expect(
      epPay13ResponseSchema.safeParse({
        items: [collection],
        next_cursor: null,
        totals: { count: 1, amount_paise: 200000 },
      }).success,
    ).toBe(true);
    expect(epPay13QuerySchema.safeParse({ status: 'all', instructor_staff_id: '3' }).success).toBe(true);
    expect(epPay13QuerySchema.safeParse({ status: 'waiting' }).success).toBe(false);
    // A reason of 5 to 200 characters after trimming.
    expect(epPay15RequestSchema.safeParse({ reason: ' abc  ' }).success).toBe(false);
    expect(epPay15RequestSchema.safeParse({ reason: 'Wrong' }).success).toBe(true);
    expect(epPay15RequestSchema.safeParse({ reason: 'x'.repeat(201) }).success).toBe(false);
    expect(epPay15RequestSchema.safeParse({ reason: 'Wrong amount', note: 'x' }).success).toBe(false);
  });

  it('EP-PAY-11 needs one to 200 payment IDs', () => {
    expect(epPay11RequestSchema.safeParse({ instructor_staff_id: 1, payment_ids: [] }).success).toBe(false);
    expect(epPay11RequestSchema.safeParse({ instructor_staff_id: 1, payment_ids: [7] }).success).toBe(true);
    expect(
      epPay11RequestSchema.safeParse({
        instructor_staff_id: 1,
        payment_ids: Array.from({ length: 201 }, (_, i) => i + 1),
      }).success,
    ).toBe(false);
  });

  it('a hand-over has a positive amount, and the list keeps its items and next_cursor', () => {
    const handover = {
      id: 1,
      instructor: { id: 1, name: 'Arun' },
      amount_paise: 300000,
      count: 2,
      received_on: '2026-12-21',
      note: null,
      created_at: '2026-12-21T05:00:00Z',
      created_by_name: 'Priya',
      deleted_paise: 0,
    };
    expect(cashHandoverSchema.safeParse(handover).success).toBe(true);
    expect(cashHandoverSchema.safeParse({ ...handover, amount_paise: 0 }).success).toBe(false);
    expect(epPay12ResponseSchema.safeParse({ items: [handover], next_cursor: null }).success).toBe(true);
    expect(epPay12ResponseSchema.safeParse({ items: [handover] }).success).toBe(false);
  });

  it('EP-PAY-10 lists the cash each instructor still holds, with its payments and the total', () => {
    expect(epPay10ResponseSchema.safeParse({ items: [], total_paise: 0 }).success).toBe(true);
    expect(
      epPay10ResponseSchema.safeParse({
        items: [
          {
            instructor: { id: 1, name: 'Arun' },
            amount_paise: 200000,
            count: 1,
            payments: [{ ...samplePayment, method: 'cash', collected_by: { id: 1, name: 'Arun' } }],
          },
        ],
        total_paise: 200000,
      }).success,
    ).toBe(true);
  });

  it('a payment row always carries collected_by and handed_over_on, null when they do not apply', () => {
    expect(
      paymentSchema.safeParse({ ...samplePayment, collected_by: null, handed_over_on: null }).success,
    ).toBe(true);
    expect(
      paymentSchema.safeParse({
        ...samplePayment,
        collected_by: { id: 1, name: 'Arun' },
        handed_over_on: '2026-12-22',
      }).success,
    ).toBe(true);
    expect(paymentSchema.safeParse({ ...samplePayment, collected_by: undefined }).success).toBe(false);
  });
});
