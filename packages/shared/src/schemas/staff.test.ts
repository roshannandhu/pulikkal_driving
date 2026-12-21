import { describe, expect, it } from 'vitest';
import { createStaffRequestSchema, staffSchema } from './staff';

describe('staff schemas (P2-T01)', () => {
  it('parses valid staff and rejects unknown fields or negative salary', () => {
    const valid = {
      id: 1,
      name: 'Arun',
      phone: '9847011223',
      designation: 'Instructor',
      is_instructor: true,
      monthly_salary_paise: 1800000,
      join_date: '2026-08-10',
      address: null,
      notes: null,
      user_id: 3,
      active: true,
    };
    expect(staffSchema.safeParse(valid).success).toBe(true);
    expect(staffSchema.safeParse({ ...valid, extra: 'x' }).success).toBe(false);
    expect(
      createStaffRequestSchema.safeParse({
        name: 'Suresh',
        phone: '9847011299',
        designation: 'Instructor',
        is_instructor: true,
        monthly_salary_paise: -1,
      }).success,
    ).toBe(false);
  });
});
