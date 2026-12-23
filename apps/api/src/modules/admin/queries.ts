import type { Role } from '@pulikkal/shared/types';
import { and, desc, eq, gte, lt, or, sql } from 'drizzle-orm';
import { adminAuditLog, branches, users, waSenders } from '../../db/central.schema';
import type { CentralDb } from '../../db/client';

export async function listBranches(db: CentralDb) {
  return db.select().from(branches).orderBy(branches.id);
}

export async function findBranchById(db: CentralDb, id: number) {
  const rows = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findBranchConflicts(
  db: CentralDb,
  args: { slug: string; codePrefix: string; dbBinding: string; r2Binding: string },
) {
  return db
    .select({
      slug: branches.slug,
      code_prefix: branches.code_prefix,
      db_binding: branches.db_binding,
      r2_binding: branches.r2_binding,
    })
    .from(branches)
    .where(
      or(
        eq(branches.slug, args.slug),
        eq(branches.code_prefix, args.codePrefix),
        eq(branches.db_binding, args.dbBinding),
        eq(branches.r2_binding, args.r2Binding),
      ),
    );
}

export async function findSenderById(db: CentralDb, id: number) {
  const rows = await db.select({ id: waSenders.id }).from(waSenders).where(eq(waSenders.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function listUsers(
  db: CentralDb,
  filters: { branchId?: number; role?: Role; active?: number },
) {
  const conditions = [];
  if (filters.branchId !== undefined) {
    conditions.push(eq(users.branch_id, filters.branchId));
  }
  if (filters.role !== undefined) {
    conditions.push(eq(users.role, filters.role));
  }
  if (filters.active !== undefined) {
    conditions.push(eq(users.active, filters.active));
  }

  return db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      branch_id: users.branch_id,
      staff_id: users.staff_id,
      picture_url: users.picture_url,
      active: users.active,
      last_login_at: users.last_login_at,
      branch_slug: branches.slug,
    })
    .from(users)
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(users.id);
}

export async function findUserById(db: CentralDb, id: number) {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      branch_id: users.branch_id,
      staff_id: users.staff_id,
      picture_url: users.picture_url,
      active: users.active,
      last_login_at: users.last_login_at,
      branch_slug: branches.slug,
    })
    .from(users)
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(eq(users.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function findUserByEmail(db: CentralDb, email: string) {
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

export async function countActiveSuperAdmins(db: CentralDb): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .where(and(eq(users.role, 'super_admin'), eq(users.active, 1)));
  return Number(rows[0]?.count ?? 0);
}

export async function listAdminAuditRows(
  db: CentralDb,
  filters: {
    fromUtcStart?: string;
    toUtcEnd?: string;
    action?: string;
    cursorId?: number;
    limit: number;
  },
) {
  const conditions = [];
  if (filters.fromUtcStart) {
    conditions.push(gte(adminAuditLog.at, filters.fromUtcStart));
  }
  if (filters.toUtcEnd) {
    conditions.push(lt(adminAuditLog.at, filters.toUtcEnd));
  }
  if (filters.action) {
    conditions.push(eq(adminAuditLog.action, filters.action));
  }
  if (filters.cursorId !== undefined) {
    conditions.push(lt(adminAuditLog.id, filters.cursorId));
  }

  return db
    .select({
      id: adminAuditLog.id,
      at: adminAuditLog.at,
      actor_id: adminAuditLog.actor_id,
      actor_name: adminAuditLog.actor_name,
      actor_role: users.role,
      action: adminAuditLog.action,
      entity: adminAuditLog.entity,
      entity_id: adminAuditLog.entity_id,
      summary: adminAuditLog.summary,
      before_json: adminAuditLog.before_json,
      after_json: adminAuditLog.after_json,
    })
    .from(adminAuditLog)
    .leftJoin(users, eq(adminAuditLog.actor_id, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(adminAuditLog.id))
    .limit(filters.limit + 1);
}
