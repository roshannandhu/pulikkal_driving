import { describe, expect, it } from 'vitest';
import {
  duesListResponseSchema,
  paymentsListResponseSchema,
  receiptResponseSchema,
  recordPaymentRequestSchema,
  recordRefundRequestSchema,
  voidPaymentRequestSchema,
} from './payments';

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
});
