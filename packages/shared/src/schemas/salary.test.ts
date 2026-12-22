import { describe, expect, it } from 'vitest';
import {
  epStf05ResponseSchema,
  epStf06RequestSchema,
  epStf07RequestSchema,
  epStf08ResponseSchema,
  salaryMonthSchema,
} from './salary';

const sampleStaff = {
  id: 1,
  name: 'Arun',
  phone: '9847000011',
  designation: 'Instructor',
  is_instructor: true,
  monthly_salary_paise: 1800000,
  join_date: '2025-01-01',
  address: null,
  notes: null,
  user_id: 3,
  active: true,
  permissions: { collect_fees: false, add_extra_classes: false, add_students: [] },
};

const sampleSalaryMonth = {
  month: '2026-12',
  payable_paise: 1800000,
  paid_paise: 500000,
  pending_paise: 1300000,
  bonus_paise: 0,
  note: null,
  payments: [],
};

describe('salary schemas (P6-T01)', () => {
  it('validates SalaryMonth and EP-STF-05/08 responses strictly', () => {
    expect(salaryMonthSchema.safeParse(sampleSalaryMonth).success).toBe(true);
    expect(salaryMonthSchema.safeParse({ ...sampleSalaryMonth, extra: 1 }).success).toBe(false);
    expect(
      epStf05ResponseSchema.safeParse({
        staff: sampleStaff,
        months: [sampleSalaryMonth],
      }).success,
    ).toBe(true);
    expect(
      epStf08ResponseSchema.safeParse({
        month: '2026-12',
        items: [
          {
            staff: sampleStaff,
            payable_paise: 1800000,
            paid_paise: 500000,
            pending_paise: 1300000,
            bonus_paise: 0,
          },
        ],
        totals: {
          payable_paise: 1800000,
          paid_paise: 500000,
          pending_paise: 1300000,
          bonus_paise: 0,
        },
      }).success,
    ).toBe(true);
  });

  it('validates EP-STF-06 and EP-STF-07 requests', () => {
    expect(epStf06RequestSchema.safeParse({ payable_paise: 1900000, note: 'Extra days' }).success).toBe(
      true,
    );
    expect(epStf06RequestSchema.safeParse({ payable_paise: -1 }).success).toBe(false);
    expect(
      epStf07RequestSchema.safeParse({
        salary_kind: 'advance',
        salary_month: '2026-12',
        amount_paise: 500000,
        method: 'cash',
        txn_date: '2026-12-10',
      }).success,
    ).toBe(true);
    expect(
      epStf07RequestSchema.safeParse({
        salary_kind: 'stipend',
        salary_month: '2026-12',
        amount_paise: 500000,
        method: 'cash',
        txn_date: '2026-12-10',
      }).success,
    ).toBe(false);
  });
});
