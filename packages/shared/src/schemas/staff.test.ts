import { describe, expect, it } from 'vitest';
import {
  createStaffRequestSchema,
  instructorPermissionsSchema,
  staffSchema,
  updateStaffRequestSchema,
} from './staff';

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
      permissions: { collect_fees: false, add_extra_classes: false, add_students: [] },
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

describe('instructor permissions (BR-STU-18, D-093)', () => {
  const off = { collect_fees: false, add_extra_classes: false, add_students: [] };

  it('describes the five switches as three fields, with the add-student types listed once', () => {
    expect(instructorPermissionsSchema.safeParse(off).success).toBe(true);
    expect(
      instructorPermissionsSchema.safeParse({
        collect_fees: true,
        add_extra_classes: true,
        add_students: ['learning_licence', 'learning', 'licence_only'],
      }).success,
    ).toBe(true);
    expect(instructorPermissionsSchema.safeParse({ ...off, add_students: ['learning', 'learning'] }).success).toBe(
      false,
    );
    expect(instructorPermissionsSchema.safeParse({ ...off, add_students: ['licence'] }).success).toBe(false);
    expect(instructorPermissionsSchema.safeParse({ ...off, extra: true }).success).toBe(false);
    expect(instructorPermissionsSchema.safeParse({ collect_fees: true }).success).toBe(false);
  });

  it('is part of every staff record and may be changed in part on EP-STF-04', () => {
    expect(updateStaffRequestSchema.safeParse({ permissions: { collect_fees: true } }).success).toBe(true);
    expect(updateStaffRequestSchema.safeParse({ permissions: { add_students: ['learning'] } }).success).toBe(true);
    expect(updateStaffRequestSchema.safeParse({ permissions: { collect_fees: 'yes' } }).success).toBe(false);
    expect(updateStaffRequestSchema.safeParse({ permissions: { admin: true } }).success).toBe(false);
  });

  it('is not part of the create request: a new instructor starts with every switch off', () => {
    expect(
      createStaffRequestSchema.safeParse({
        name: 'Divya',
        phone: '9847011230',
        designation: 'Instructor',
        is_instructor: true,
        monthly_salary_paise: 1600000,
        permissions: off,
      }).success,
    ).toBe(false);
  });
});
