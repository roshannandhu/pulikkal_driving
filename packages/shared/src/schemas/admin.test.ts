import { describe, expect, it } from 'vitest';
import {
  adminAuditQuerySchema,
  adminCreateBranchRequestSchema,
  adminCreateUserRequestSchema,
  adminUpdateUserRequestSchema,
  adminUsersQuerySchema,
} from './admin';

describe('admin schemas', () => {
  it('validates branch slug and prefix rules (D-063) and rejects unknown keys', () => {
    for (const prefix of ['PLK', 'PM2']) {
      expect(
        adminCreateBranchRequestSchema.safeParse({
          slug: 'branch-2',
          name: 'Branch 2',
          code_prefix: prefix,
          db_binding: 'DB_BRANCH_BRANCH2',
          r2_binding: 'FILES_BRANCH2',
        }).success,
      ).toBe(true);
    }

    for (const badPrefix of ['2PM', 'pm2', 'A', 'ABCDE']) {
      expect(
        adminCreateBranchRequestSchema.safeParse({
          slug: 'branch-2',
          name: 'Branch 2',
          code_prefix: badPrefix,
          db_binding: 'DB_BRANCH_BRANCH2',
          r2_binding: 'FILES_BRANCH2',
        }).success,
      ).toBe(false);
    }

    expect(
      adminCreateBranchRequestSchema.safeParse({
        slug: 'Bad_Slug',
        name: 'Branch 2',
        code_prefix: 'PMB',
        db_binding: 'DB_BRANCH_BRANCH2',
        r2_binding: 'FILES_BRANCH2',
      }).success,
    ).toBe(false);

    expect(
      adminCreateBranchRequestSchema.safeParse({
        slug: 'pulikkal',
        name: 'Pulikkal',
        code_prefix: 'PLK',
        db_binding: 'DB_BRANCH_PULIKKAL',
        r2_binding: 'FILES_PULIKKAL',
        extra: 'nope',
      }).success,
    ).toBe(false);
  });

  it('T-AUTH-13 enforces branch_id and staff_id rules by role and lower-cases email', () => {
    const owner = adminCreateUserRequestSchema.safeParse({
      email: 'OWNER@Example.COM',
      name: 'Owner',
      role: 'super_admin',
    });
    expect(owner.success).toBe(true);
    if (owner.success) {
      expect(owner.data.email).toBe('owner@example.com');
    }

    expect(
      adminCreateUserRequestSchema.safeParse({
        email: 'staff@example.com',
        name: 'Priya',
        role: 'staff',
      }).success,
    ).toBe(false);

    expect(
      adminCreateUserRequestSchema.safeParse({
        email: 'arun@example.com',
        name: 'Arun',
        role: 'instructor',
        branch_id: 1,
      }).success,
    ).toBe(false);

    expect(
      adminCreateUserRequestSchema.safeParse({
        email: 'arun@example.com',
        name: 'Arun',
        role: 'instructor',
        branch_id: 1,
        staff_id: 2,
      }).success,
    ).toBe(true);
  });

  it('T-VAL-04 rejects limit above 200, invalid dates, and branch_id 0', () => {
    expect(adminAuditQuerySchema.safeParse({ limit: '201' }).success).toBe(false);
    expect(adminAuditQuerySchema.safeParse({ limit: '50', from: '2026-02-30' }).success).toBe(
      false,
    );
    expect(adminAuditQuerySchema.safeParse({ limit: '50', from: '2026-12-01' }).success).toBe(true);
    expect(adminUsersQuerySchema.safeParse({ branch_id: '0' }).success).toBe(false);
    expect(adminUsersQuerySchema.safeParse({ branch_id: '1' }).success).toBe(true);
  });

  it('D-109: a Vehicle In-charge needs a branch and a staff record', () => {
    const base = { email: 'ravi@example.com', name: 'Ravi', role: 'vehicle_incharge' as const };
    expect(adminCreateUserRequestSchema.safeParse({ ...base, branch_id: 1, staff_id: 3 }).success).toBe(true);
    expect(adminCreateUserRequestSchema.safeParse({ ...base, branch_id: 1 }).success).toBe(false);
    expect(adminCreateUserRequestSchema.safeParse({ ...base, staff_id: 3 }).success).toBe(false);
    expect(adminUpdateUserRequestSchema.safeParse({ role: 'vehicle_incharge', staff_id: 3 }).success).toBe(true);
    expect(adminUsersQuerySchema.safeParse({ role: 'vehicle_incharge' }).success).toBe(true);
  });
});
