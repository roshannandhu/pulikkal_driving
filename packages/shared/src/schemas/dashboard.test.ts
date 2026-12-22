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
      tests_soon: [],
      activity: [],
      trend: [{ month: '2026-12', fee_income_paise: 500000, expenses_paise: 700000 }],
      expense_breakdown: [],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects any _paise field in EP-DASH-02 instructor dashboard response', () => {
    expect(
      epDash02ResponseSchema.safeParse({
        students: 5,
        marked_today: 2,
        marked_this_month: 14,
        almost_done: 2,
        items: [],
      }).success,
    ).toBe(true);

    expect(
      epDash02ResponseSchema.safeParse({
        students: 5,
        marked_today: 2,
        marked_this_month: 14,
        almost_done: 2,
        items: [],
        fee_income_paise: 100000,
      }).success,
    ).toBe(false);
  });
});
