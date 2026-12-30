import { and, eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { adminAuditLog, branches } from '../db/central.schema';
import { createBranchDb, createCentralDb, type BranchDb } from '../db/client';
import type { AppEnv, Env } from '../env';
import { AppError } from '../lib/errors';
import { nowISO } from '../lib/time';

function resolveD1Binding(env: Env, dbBinding: string): D1Database | null {
  switch (dbBinding) {
    case 'DB_BRANCH_PULIKKAL':
      return env.DB_BRANCH_PULIKKAL ?? null;
    case 'DB_BRANCH_BRANCH2':
      return env.DB_BRANCH_BRANCH2 ?? null;
    default:
      return null;
  }
}

function resolveR2Binding(env: Env, r2Binding: string): R2Bucket | null {
  switch (r2Binding) {
    case 'FILES_PULIKKAL':
      return env.FILES_PULIKKAL ?? null;
    case 'FILES_BRANCH2':
      return env.FILES_BRANCH2 ?? null;
    default:
      return null;
  }
}

export function hasWorkerBindings(env: Env, dbBinding: string, r2Binding: string): boolean {
  return resolveD1Binding(env, dbBinding) !== null && resolveR2Binding(env, r2Binding) !== null;
}

export function openBranchD1ByBinding(env: Env, dbBinding: string): D1Database | null {
  return resolveD1Binding(env, dbBinding);
}

/** The branch's file bucket for EP-GW-05 (D-138), a gateway route with no user session and so no branchMiddleware. */
export function openBranchFilesByBinding(env: Env, r2Binding: string): R2Bucket | null {
  return resolveR2Binding(env, r2Binding);
}

export function openBranchDbByBinding(env: Env, dbBinding: string): BranchDb | null {
  const d1 = resolveD1Binding(env, dbBinding);
  return d1 ? createBranchDb(d1) : null;
}

export const branchMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.var.user;
  const session = c.var.session;
  if (!user || !session) {
    throw new AppError('UNAUTHENTICATED');
  }

  const centralDb = createCentralDb(c.env.DB_CENTRAL);
  const headerSlug = c.req.header('X-Branch')?.trim() || null;

  let targetBranch: typeof branches.$inferSelect | undefined;

  if (user.role === 'super_admin') {
    if (!headerSlug) {
      throw new AppError('BRANCH_REQUIRED');
    }
    const found = await centralDb
      .select()
      .from(branches)
      .where(and(eq(branches.slug, headerSlug), eq(branches.active, 1)))
      .limit(1);
    targetBranch = found[0];
    if (!targetBranch) {
      throw new AppError('BRANCH_REQUIRED');
    }
  } else {
    if (!session.branchId) {
      throw new AppError('BRANCH_FORBIDDEN');
    }
    const ownRows = await centralDb
      .select()
      .from(branches)
      .where(and(eq(branches.id, session.branchId), eq(branches.active, 1)))
      .limit(1);
    const ownBranch = ownRows[0];
    if (!ownBranch) {
      throw new AppError('BRANCH_FORBIDDEN');
    }

    if (headerSlug && headerSlug !== ownBranch.slug) {
      await centralDb.insert(adminAuditLog).values({
        at: nowISO(),
        actor_id: user.id,
        actor_name: user.name,
        action: 'branch.forbidden_attempt',
        entity: 'branch',
        entity_id: ownBranch.id,
        summary: `${user.name} attempted to access branch ${headerSlug}`,
        before_json: null,
        after_json: JSON.stringify({
          requested_slug: headerSlug,
          own_slug: ownBranch.slug,
        }),
      });
      throw new AppError('BRANCH_FORBIDDEN');
    }

    targetBranch = ownBranch;
  }

  const d1 = resolveD1Binding(c.env, targetBranch.db_binding);
  const r2 = resolveR2Binding(c.env, targetBranch.r2_binding);
  if (!d1 || !r2) {
    throw new AppError('UNKNOWN_BINDING');
  }

  c.set('branch', {
    id: targetBranch.id,
    slug: targetBranch.slug,
    name: targetBranch.name,
    code_prefix: targetBranch.code_prefix,
    db_binding: targetBranch.db_binding,
    r2_binding: targetBranch.r2_binding,
    wa_sender_id: targetBranch.wa_sender_id ?? null,
  });
  c.set('d1', d1);
  c.set('db', createBranchDb(d1));
  c.set('files', r2);

  await next();
};
