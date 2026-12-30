import { describe, expect, it } from 'vitest';
import { epDash01ResponseSchema, epDash02ResponseSchema } from './dashboard';

describe('dashboard schemas (P3-T01)', () => {
  it('parses valid EP-DASH-01 response including negative net_paise', () => {
    const parsed = epDash01ResponseSchema.safeParse({
      month: {
        fee_income_paise: 500000,
        other_income_paise: 0,
        expenses_paise: 700000,
        net_paise: -200000,
        previous: {
          fee_income_paise: 400000,
          other_income_paise: 0,
          expenses_paise: 300000,
          net_paise: 100000,
        },
      },
      now: {
        students_active: 11,
        students_learning_licence: 5,
        students_learning: 3,
        students_licence_only: 3,
        outstanding_paise: 4880000,
        collection_ratio: 0.35,
        classes_this_month: 20,
        salary_pending_paise: 0,
      },
      tests: { learners: [], driving: [] },
      activity: [],
      trend: [{ month: '2026-12', fee_income_paise: 500000, expenses_paise: 700000 }],
      expense_breakdown: [],
    });
    expect(parsed.success).toBe(true);
  });

  it('has the two test lists in place of tests_soon (BR-DSH-08, D-107)', () => {
    const base = {
      month: {
        fee_income_paise: 0,
        other_income_paise: 0,
        expenses_paise: 0,
        net_paise: 0,
        previous: { fee_income_paise: 0, other_income_paise: 0, expenses_paise: 0, net_paise: 0 },
      },
      now: {
        students_active: 0,
        students_learning_licence: 0,
        students_learning: 0,
        students_licence_only: 0,
        outstanding_paise: 0,
        collection_ratio: 0,
        classes_this_month: 0,
        salary_pending_paise: 0,
      },
      activity: [],
      trend: [],
      expense_breakdown: [],
    };
    const tests = { learners: [], driving: [] };
    expect(epDash01ResponseSchema.safeParse({ ...base, tests }).success).toBe(true);
    expect(epDash01ResponseSchema.safeParse({ ...base, tests, tests_soon: [] }).success).toBe(false);
    expect(epDash01ResponseSchema.safeParse({ ...base, tests_soon: [] }).success).toBe(false);
    expect(epDash01ResponseSchema.safeParse({ ...base, tests: { learners: [] } }).success).toBe(false);
    // No longest length: nothing is cut at 10.
    const row = {
      id: 5, code: 'PLK-00005', category: 'licence_only', name: 'Faisal', whatsapp: '9847011005', gender: 'male',
      licence_class: 'LMV', stage: 'test_scheduled', test_date: '2026-12-21', learners_test_date: null,
      learners_passed_on: '2026-11-12', instructor: null, licence_no: null, licence_issued_on: null,
      money: { total_fee_paise: 350000, paid_paise: 0, balance_paise: 350000, payment_status: 'pending' },
      classes: null, past: false, wa_invalid: false, wa_blocked: false, status: 'active', enrol_date: '2026-11-01',
    };
    const many = Array.from({ length: 12 }, (_, i) => ({ ...row, id: i + 1 }));
    expect(epDash01ResponseSchema.safeParse({ ...base, tests: { learners: [], driving: many } }).success).toBe(true);
  });

  it('rejects any _paise field in EP-DASH-02 instructor dashboard response', () => {
    expect(
      epDash02ResponseSchema.safeParse({
        students: 5,
        marked_today: 2,
        marked_this_month: 14,
        almost_done: 2,
        items: [],
        pending: [],
      }).success,
    ).toBe(true);

    expect(
      epDash02ResponseSchema.safeParse({
        students: 5,
        marked_today: 2,
        marked_this_month: 14,
        almost_done: 2,
        items: [],
        pending: [],
        fee_income_paise: 100000,
      }).success,
    ).toBe(false);
  });

  it('EP-DASH-02 carries the waiting students of this instructor, with no phone, notes or fee (D-136)', () => {
    const waiting = {
      id: 4,
      name: 'Rahul Kumar',
      category: 'learning_licence',
      licence_class: 'LMV',
      requested_at: '2026-12-19T04:30:00Z',
      payment: { amount_paise: 100000, method: 'cash' },
    };
    const base = { students: 12, marked_today: 0, marked_this_month: 3, almost_done: 1, items: [] };
    expect(epDash02ResponseSchema.safeParse({ ...base, pending: [waiting] }).success).toBe(true);
    expect(epDash02ResponseSchema.safeParse(base).success).toBe(false);
    expect(
      epDash02ResponseSchema.safeParse({ ...base, pending: [{ ...waiting, whatsapp: '9847011223' }] }).success,
    ).toBe(false);
    expect(
      epDash02ResponseSchema.safeParse({ ...base, pending: [{ ...waiting, notes: 'Pays on Monday' }] }).success,
    ).toBe(false);
  });
});
