import { describe, expect, it } from 'vitest';
import {
  categorySchema,
  epTxn01ResponseSchema,
  epTxn02RequestSchema,
  epTxn03RequestSchema,
  epTxn04RequestSchema,
  epTxn06RequestSchema,
  epTxn07RequestSchema,
  epTxn08ResponseSchema,
  transactionSchema,
} from './money';

const sampleCategory = {
  id: 2,
  name: 'Petrol',
  type: 'expense' as const,
  system_key: 'petrol' as const,
  active: true,
  sort_order: 2,
};

const sampleTransaction = {
  id: 1,
  type: 'expense' as const,
  category: sampleCategory,
  amount_paise: 150000,
  txn_date: '2026-12-10',
  method: 'cash' as const,
  note: 'Full tank',
  bill_key: null,
  staff: null,
  salary_kind: null,
  salary_month: null,
  vehicle_no: 'KL10AB1234',
  litres_milli: 14500,
  odometer_km: 12450,
  station: 'HP Pump',
  created_at: '2026-12-10T06:00:00Z',
  created_by_name: 'Priya',
  updated_at: null,
  voided_at: null,
  voided_by_name: null,
  void_reason: null,
  link: null,
};

describe('money schemas (P6-T01)', () => {
  it('validates Category and Transaction strictly', () => {
    expect(categorySchema.safeParse(sampleCategory).success).toBe(true);
    expect(categorySchema.safeParse({ ...sampleCategory, extra: true }).success).toBe(false);
    expect(transactionSchema.safeParse(sampleTransaction).success).toBe(true);
    expect(transactionSchema.safeParse({ ...sampleTransaction, extra: 1 }).success).toBe(false);
  });

  it('requires whole integers for litres_milli and amount_paise on EP-TXN-02', () => {
    expect(
      epTxn02RequestSchema.safeParse({
        type: 'expense',
        category_id: 2,
        amount_paise: 150000,
        txn_date: '2026-12-10',
        method: 'upi',
        vehicle_no: 'KL10AB1234',
        litres_milli: 14500,
        odometer_km: 12450,
      }).success,
    ).toBe(true);
    expect(
      epTxn02RequestSchema.safeParse({
        type: 'expense',
        category_id: 2,
        amount_paise: 150000,
        txn_date: '2026-12-10',
        method: 'upi',
        litres_milli: 14.5,
      }).success,
    ).toBe(false);
    expect(
      epTxn02RequestSchema.safeParse({
        type: 'expense',
        category_id: 2,
        amount_paise: 1500.5,
        txn_date: '2026-12-10',
        method: 'cash',
      }).success,
    ).toBe(false);
    expect(
      epTxn02RequestSchema.safeParse({
        type: 'expense',
        category_id: 2,
        amount_paise: 10000,
        txn_date: '2026-12-10',
        method: 'cash',
        unknown: true,
      }).success,
    ).toBe(false);
  });

  it('refuses the field `type` on EP-TXN-03', () => {
    expect(epTxn03RequestSchema.safeParse({ amount_paise: 200000 }).success).toBe(true);
    expect(epTxn03RequestSchema.safeParse({ salary_month: '2026-12' }).success).toBe(true);
    expect(epTxn03RequestSchema.safeParse({ type: 'income', amount_paise: 200000 }).success).toBe(
      false,
    );
  });

  it('validates void reason, category requests, list totals and vehicles', () => {
    expect(epTxn04RequestSchema.safeParse({ reason: 'bad' }).success).toBe(false);
    expect(epTxn04RequestSchema.safeParse({ reason: 'Duplicate entry' }).success).toBe(true);
    expect(epTxn06RequestSchema.safeParse({ name: 'Tea', type: 'expense' }).success).toBe(true);
    expect(epTxn07RequestSchema.safeParse({ name: 'Snacks', active: false, sort_order: 5 }).success).toBe(
      true,
    );
    expect(
      epTxn01ResponseSchema.safeParse({
        items: [sampleTransaction],
        next_cursor: null,
        totals: { expense_paise: 150000, income_paise: 0, count: 1 },
      }).success,
    ).toBe(true);
    expect(
      epTxn08ResponseSchema.safeParse({
        items: [{ vehicle_no: 'KL10AB1234', last_odometer_km: 12450, last_date: '2026-12-10' }],
      }).success,
    ).toBe(true);
  });
});
