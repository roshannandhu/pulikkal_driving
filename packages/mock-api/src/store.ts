import type {
  AdminBranch,
  AuditEntry,
  BranchRef,
  CashHandover,
  Category,
  Payment,
  PendingStudent,
  Staff,
  Student,
  StudentRef,
  Transaction,
  User,
  VehicleLog,
  WaTemplate,
} from '@pulikkal/shared';
import { type MockDataSet, controls, registerStoreReloader } from './controls';
import type { StoredClassEntry } from './derive';
import {
  type BranchSeed,
  type BranchSettings,
  type StoredAttendance,
  type StoredGroup,
  type StoredGroupMember,
  type StoredJob,
  type StoredOutboxItem,
  type StoredPendingCollection,
  type StoredSafetyClass,
  type StoredSender,
  type StoredUser,
  SAMPLE_PASSWORD,
  buildSeedData,
} from './seed';

export interface CentralStore {
  branches: AdminBranch[];
  users: StoredUser[];
  senders: StoredSender[];
  adminAudit: AuditEntry[];
  nextBranchId: number;
  nextUserId: number;
  nextSenderId: number;
  nextAuditId: number;
}

export interface BranchStore {
  slug: string;
  name: string;
  code_prefix: string;
  students: Student[];
  staff: Staff[];
  settings: BranchSettings;
  groups: StoredGroup[];
  groupMembers: StoredGroupMember[];
  safetyClasses: StoredSafetyClass[];
  attendance: StoredAttendance[];
  lastRemindedOn: Map<number, string>;
  payments: Payment[];
  cashHandovers: CashHandover[];
  pendingCollections: StoredPendingCollection[];
  pendingStudents: PendingStudent[];
  categories: Category[];
  transactions: Transaction[];
  vehicleLogs: VehicleLog[];
  jobs: StoredJob[];
  salaryOverrides: Map<string, { payable_paise: number; note: string | null }>;
  classLog: StoredClassEntry[];
  activity: AuditEntry[];
  templates: WaTemplate[];
  outbox: StoredOutboxItem[];
  files: Map<string, Blob>;
  counters: {
    student: number;
    receipt: number;
  };
  nextVehicleLogId: number;
  nextJobId: number;
  nextStudentId: number;
  nextStaffId: number;
  nextGroupId: number;
  nextGroupMemberId: number;
  nextSafetyClassId: number;
  nextPaymentId: number;
  nextHandoverId: number;
  nextPendingCollectionId: number;
  nextPendingStudentId: number;
  nextCategoryId: number;
  nextTransactionId: number;
  nextClassEntryId: number;
  nextActivityId: number;
  nextOutboxId: number;
}

export interface MockStore {
  central: CentralStore;
  branches: Map<string, BranchStore>;
  rememberedUserEmail: string | null;
  clock: () => Date;
}

function cloneBranchSeed(b: BranchSeed): BranchStore {
  return {
    slug: b.slug,
    name: b.name,
    code_prefix: b.code_prefix,
    students: structuredClone(b.students),
    staff: structuredClone(b.staff),
    settings: structuredClone(b.settings),
    groups: structuredClone(b.groups),
    groupMembers: structuredClone(b.groupMembers),
    safetyClasses: structuredClone(b.safetyClasses),
    attendance: structuredClone(b.attendance),
    lastRemindedOn: new Map(b.lastRemindedOn),
    payments: structuredClone(b.payments),
    cashHandovers: structuredClone(b.cashHandovers),
    pendingCollections: structuredClone(b.pendingCollections),
    pendingStudents: structuredClone(b.pendingStudents),
    categories: structuredClone(b.categories),
    transactions: structuredClone(b.transactions),
    vehicleLogs: structuredClone(b.vehicleLogs),
    jobs: structuredClone(b.jobs),
    salaryOverrides: new Map(
      [...b.salaryOverrides.entries()].map(([k, v]) => [k, { ...v }]),
    ),
    classLog: structuredClone(b.classLog),
    activity: structuredClone(b.activity),
    templates: structuredClone(b.templates),
    outbox: structuredClone(b.outbox),
    files: new Map(b.files),
    counters: { ...b.counters },
    nextVehicleLogId: b.nextVehicleLogId,
    nextJobId: b.nextJobId,
    nextStudentId: b.nextStudentId,
    nextStaffId: b.nextStaffId,
    nextGroupId: b.nextGroupId,
    nextGroupMemberId: b.nextGroupMemberId,
    nextSafetyClassId: b.nextSafetyClassId,
    nextPaymentId: b.nextPaymentId,
    nextHandoverId: b.nextHandoverId,
    nextPendingCollectionId: b.nextPendingCollectionId,
    nextPendingStudentId: b.nextPendingStudentId,
    nextCategoryId: b.nextCategoryId,
    nextTransactionId: b.nextTransactionId,
    nextClassEntryId: b.nextClassEntryId,
    nextActivityId: b.nextActivityId,
    nextOutboxId: b.nextOutboxId,
  };
}

function createStore(dataset: MockDataSet, rememberedUserEmail: string | null, clock: () => Date): MockStore {
  const seed = buildSeedData(dataset, clock);
  const branches = new Map<string, BranchStore>();
  for (const [slug, b] of Object.entries(seed.branchStores)) {
    branches.set(slug, cloneBranchSeed(b));
  }
  return {
    central: {
      branches: seed.branches.map((b) => ({ ...b })),
      // D-115: every sample user has the sample password and a user ID.
      users: seed.users.map((u) => ({
        username: u.email.split('@')[0] ?? null,
        password: SAMPLE_PASSWORD,
        ...u,
      })),
      senders: seed.senders.map((s) => ({ ...s, branches: [...s.branches] })),
      adminAudit: seed.adminAudit.map((a) => ({ ...a })),
      nextBranchId: seed.branches.length + 1,
      nextUserId: seed.users.length + 1,
      nextSenderId: seed.senders.length + 1,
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

// D-115: `login` is the Gmail address or the user ID.
export function findUserByLogin(login: string): StoredUser | undefined {
  const normalized = login.trim().toLowerCase();
  return currentStore.central.users.find(
    (u) => u.email.toLowerCase() === normalized || (u.username ?? null) === normalized,
  );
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

export function appendBranchActivity(
  branch: BranchStore,
  entry: {
    actor: StoredUser | null;
    action: string;
    entity: string;
    entity_id: number | null;
    student?: StudentRef | null;
    summary: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    client?: string | null;
  },
): AuditEntry {
  const row: AuditEntry = {
    id: branch.nextActivityId++,
    at: currentStore.clock().toISOString(),
    actor_name: entry.actor?.name ?? 'System',
    actor_role: entry.actor?.role ?? 'system',
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entity_id,
    student: entry.student ?? null,
    summary: entry.summary,
    before: entry.before ?? null,
    after: entry.after ?? null,
    client: entry.client ?? null,
  };
  branch.activity.unshift(row);
  return row;
}
