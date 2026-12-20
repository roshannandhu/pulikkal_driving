import type { AdminBranch, AuditEntry, BranchRef, User } from '@pulikkal/shared';
import { type MockDataSet, controls, registerStoreReloader } from './controls';
import { type BranchSeed, type StoredUser, buildSeedData } from './seed';

export interface CentralStore {
  branches: AdminBranch[];
  users: StoredUser[];
  adminAudit: AuditEntry[];
  nextBranchId: number;
  nextUserId: number;
  nextAuditId: number;
}

export interface BranchStore {
  slug: string;
  name: string;
}

export interface MockStore {
  central: CentralStore;
  branches: Map<string, BranchStore>;
  rememberedUserEmail: string | null;
  clock: () => Date;
}

function createStore(dataset: MockDataSet, rememberedUserEmail: string | null, clock: () => Date): MockStore {
  const seed = buildSeedData(dataset);
  const branches = new Map<string, BranchStore>();
  for (const [slug, b] of Object.entries(seed.branchStores) as [string, BranchSeed][]) {
    branches.set(slug, { ...b });
  }
  return {
    central: {
      branches: seed.branches.map((b) => ({ ...b })),
      users: seed.users.map((u) => ({ ...u })),
      adminAudit: seed.adminAudit.map((a) => ({ ...a })),
      nextBranchId: seed.branches.length + 1,
      nextUserId: seed.users.length + 1,
      nextAuditId: seed.adminAudit.length + 1,
    },
    branches,
    rememberedUserEmail,
    clock,
  };
}

let currentStore: MockStore = createStore(controls.get().data, null, () => new Date());

let onRememberChange: ((email: string | null) => void) | null = null;

export function setRememberSync(callback: ((email: string | null) => void) | null): void {
  onRememberChange = callback;
}

export function setRememberedUserEmail(email: string | null): void {
  currentStore.rememberedUserEmail = email ? email.trim().toLowerCase() : null;
  onRememberChange?.(currentStore.rememberedUserEmail);
}

export function setStoreClock(clock: () => Date): void {
  currentStore.clock = clock;
}

export function getStore(): MockStore {
  return currentStore;
}

export function resetStore(dataset: MockDataSet = controls.get().data): MockStore {
  const prevEmail = currentStore.rememberedUserEmail;
  const prevClock = currentStore.clock;
  currentStore = createStore(dataset, prevEmail, prevClock);
  return currentStore;
}

registerStoreReloader((dataset) => {
  resetStore(dataset);
});

export function toPublicUser(user: StoredUser): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    branch_slug: user.branch_slug,
    staff_id: user.staff_id,
    picture_url: user.picture_url,
    active: user.active,
    last_login_at: user.last_login_at,
  };
}

export function toBranchRef(branch: AdminBranch): BranchRef {
  return {
    id: branch.id,
    slug: branch.slug,
    name: branch.name,
    code_prefix: branch.code_prefix,
  };
}

export function findUserByEmail(email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  return currentStore.central.users.find((u) => u.email.toLowerCase() === normalized);
}

export function homeForUser(user: StoredUser): string {
  if (user.role === 'super_admin') return '/admin';
  return `/b/${user.branch_slug ?? 'pulikkal'}`;
}

export function appendAdminAudit(entry: {
  actor: StoredUser | null;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  client?: string | null;
}): AuditEntry {
  const row: AuditEntry = {
    id: currentStore.central.nextAuditId++,
    at: currentStore.clock().toISOString(),
    actor_name: entry.actor?.name ?? 'System',
    actor_role: entry.actor?.role ?? 'system',
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entity_id,
    student: null,
    summary: entry.summary,
    before: entry.before ?? null,
    after: entry.after ?? null,
    client: entry.client ?? null,
  };
  currentStore.central.adminAudit.unshift(row);
  return row;
}
