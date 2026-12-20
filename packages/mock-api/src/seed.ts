import type { AdminBranch, AuditEntry, Role } from '@pulikkal/shared';
import type { MockDataSet } from './controls';

export interface StoredUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  branch_id: number | null;
  branch_slug: string | null;
  staff_id: number | null;
  picture_url: string | null;
  active: boolean;
  last_login_at: string | null;
}

export interface BranchSeed {
  slug: string;
  name: string;
}

export interface MockSeedData {
  branches: AdminBranch[];
  users: StoredUser[];
  adminAudit: AuditEntry[];
  branchStores: Record<string, BranchSeed>;
}

const SEED_TIMESTAMP = '2026-12-20T04:30:00Z';

/**
 * Builds the three data sets of docs/17 §2.5 from docs/13 §2.
 * In Stage F02 these hold central branches, users, and central audit entries.
 * Later stages extend branchStores when student, class, payment, WA, group, safety, and money schemas arrive.
 */
export function buildSeedData(dataset: MockDataSet): MockSeedData {
  const branches: AdminBranch[] = [
    {
      id: 1,
      slug: 'pulikkal',
      name: 'Pulikkal Motor Driving School',
      code_prefix: 'PLK',
      db_binding: 'DB_BRANCH_PULIKKAL',
      r2_binding: 'FILES_PULIKKAL',
      wa_sender_id: dataset === 'empty' ? null : 1,
      active: true,
    },
    {
      id: 2,
      slug: 'branch2',
      name: 'Pulikkal Motor Driving School, Branch 2',
      code_prefix: 'PM2',
      db_binding: 'DB_BRANCH_BRANCH2',
      r2_binding: 'FILES_BRANCH2',
      wa_sender_id: null,
      active: true,
    },
  ];

  const users: StoredUser[] = [
    {
      id: 1,
      email: 'owner@test',
      name: 'Owner',
      role: 'super_admin',
      branch_id: null,
      branch_slug: null,
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 2,
      email: 'staff.a@test',
      name: 'Priya',
      role: 'staff',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 3,
      email: 'instructor.a@test',
      name: 'Arun',
      role: 'instructor',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: 1,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 4,
      email: 'staff.b@test',
      name: 'Branch 2 Staff',
      role: 'staff',
      branch_id: 2,
      branch_slug: 'branch2',
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 5,
      email: 'instructor.b@test',
      name: 'Branch 2 Instructor',
      role: 'instructor',
      branch_id: 2,
      branch_slug: 'branch2',
      staff_id: 1,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 6,
      email: 'inactive@test',
      name: 'Inactive Staff',
      role: 'staff',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: null,
      picture_url: null,
      active: false,
      last_login_at: null,
    },
  ];

  const adminAudit: AuditEntry[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            at: SEED_TIMESTAMP,
            actor_name: 'Owner',
            actor_role: 'super_admin',
            action: 'branch.create',
            entity: 'branches',
            entity_id: 1,
            student: null,
            summary: 'Created branch Pulikkal Motor Driving School (PLK)',
            before: null,
            after: { slug: 'pulikkal', code_prefix: 'PLK' },
            client: 'web',
          },
          {
            id: 2,
            at: SEED_TIMESTAMP,
            actor_name: 'Owner',
            actor_role: 'super_admin',
            action: 'user.create',
            entity: 'users',
            entity_id: 2,
            student: null,
            summary: 'Added staff member Priya (staff.a@test) to pulikkal',
            before: null,
            after: { email: 'staff.a@test', role: 'staff', branch_slug: 'pulikkal' },
            client: 'web',
          },
        ];

  return {
    branches,
    users,
    adminAudit,
    branchStores: {
      pulikkal: { slug: 'pulikkal', name: 'Pulikkal Motor Driving School' },
      branch2: { slug: 'branch2', name: 'Pulikkal Motor Driving School, Branch 2' },
    },
  };
}
