import {
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionAndroidResponseSchema,
  testSessionRequestSchema,
  testSessionWebResponseSchema,
} from '@pulikkal/shared/schemas/auth';
import type { InstructorPermissions, Role, StudentCategory, User } from '@pulikkal/shared/types';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { staff } from '../../db/branch.schema';
import { branches, sessions, users } from '../../db/central.schema';
import { createCentralDb } from '../../db/client';
import type { AppEnv } from '../../env';
import { AppError, parseWithSchema } from '../../lib/errors';
import { buildClearSessionCookie, buildSessionCookie, createSession } from '../../lib/session';
import { now, nowISO } from '../../lib/time';
import { openBranchDbByBinding } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';

export const authRoutes = new Hono<AppEnv>();

function buildHomePath(role: Role, branchSlug: string | null): string {
  if (role === 'super_admin') {
    return '/admin';
  }
  return `/b/${branchSlug ?? ''}`;
}

function emptyInstructorPermissions(): InstructorPermissions {
  return {
    collect_fees: false,
    add_extra_classes: false,
    add_students: [],
  };
}

// EP-AUTH-03: POST /api/auth/logout
registerRouteMetadata('EP-AUTH-03', 'POST', '/api/auth/logout', false);
authRoutes.post('/api/auth/logout', sessionMiddleware, requireRole('EP-AUTH-03'), async (c) => {
  const session = c.var.session!;
  const centralDb = createCentralDb(c.env.DB_CENTRAL);
  await centralDb
    .update(sessions)
    .set({ revoked_at: nowISO() })
    .where(eq(sessions.id, session.id));

  const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
  c.header('Set-Cookie', buildClearSessionCookie(cookieName));
  return c.body(null, 204);
});

// EP-AUTH-04: GET /api/me
registerRouteMetadata('EP-AUTH-04', 'GET', '/api/me', false);
authRoutes.get('/api/me', sessionMiddleware, requireRole('EP-AUTH-04'), async (c) => {
  const user = c.var.user!;
  const session = c.var.session!;
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const activeBranches = await centralDb
    .select({
      id: branches.id,
      slug: branches.slug,
      name: branches.name,
      code_prefix: branches.code_prefix,
      db_binding: branches.db_binding,
    })
    .from(branches)
    .where(eq(branches.active, 1))
    .orderBy(branches.id);

  const visibleBranches =
    user.role === 'super_admin'
      ? activeBranches.map(({ id, slug, name, code_prefix }) => ({ id, slug, name, code_prefix }))
      : activeBranches
          .filter((b) => b.id === session.branchId)
          .map(({ id, slug, name, code_prefix }) => ({ id, slug, name, code_prefix }));

  let instructor: InstructorPermissions | null = null;
  if (user.role === 'instructor') {
    const ownBranch = activeBranches.find((b) => b.id === session.branchId);
    if (ownBranch && user.staff_id !== null) {
      const branchDb = openBranchDbByBinding(c.env, ownBranch.db_binding);
      if (branchDb) {
        const staffRows = await branchDb
          .select({
            can_collect_fees: staff.can_collect_fees,
            can_add_extra_classes: staff.can_add_extra_classes,
            can_add_learning_licence: staff.can_add_learning_licence,
            can_add_learning: staff.can_add_learning,
            can_add_licence_only: staff.can_add_licence_only,
          })
          .from(staff)
          .where(eq(staff.id, user.staff_id))
          .limit(1);

        const row = staffRows[0];
        if (row) {
          const addStudents: StudentCategory[] = [];
          if (row.can_add_learning_licence === 1) addStudents.push('learning_licence');
          if (row.can_add_learning === 1) addStudents.push('learning');
          if (row.can_add_licence_only === 1) addStudents.push('licence_only');
          instructor = {
            collect_fees: row.can_collect_fees === 1,
            add_extra_classes: row.can_add_extra_classes === 1,
            add_students: addStudents,
          };
        } else {
          instructor = emptyInstructorPermissions();
        }
      } else {
        instructor = emptyInstructorPermissions();
      }
    } else {
      instructor = emptyInstructorPermissions();
    }
  }

  return c.json(
    meResponseSchema.parse({
      user,
      branches: visibleBranches,
      instructor,
    }),
    200,
  );
});

// EP-AUTH-05: GET /api/public/branches/:slug
registerRouteMetadata('EP-AUTH-05', 'GET', '/api/public/branches/:slug', false);
authRoutes.get('/api/public/branches/:slug', requireRole('EP-AUTH-05'), async (c) => {
  const slug = c.req.param('slug');
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const rows = await centralDb
    .select({
      slug: branches.slug,
      name: branches.name,
      active: branches.active,
    })
    .from(branches)
    .where(eq(branches.slug, slug))
    .limit(1);

  const row = rows[0];
  if (!row || row.active !== 1) {
    throw new AppError('NOT_FOUND', { entity: 'branch' });
  }

  return c.json(publicBranchResponseSchema.parse({ slug: row.slug, name: row.name }), 200);
});

// Local-only test sign-in route (docs/05 §4, T-AUTH-14).
authRoutes.post('/api/test/session', async (c) => {
  if (c.env.ENV !== 'local') {
    throw new AppError('NOT_FOUND');
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    throw new AppError('VALIDATION', { fields: { _root: 'Invalid JSON body' } });
  }

  const req = parseWithSchema(testSessionRequestSchema, rawBody);
  const email = req.email.toLowerCase();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const found = await centralDb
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
    .where(eq(users.email, email))
    .limit(1);

  const row = found[0];
  if (!row) {
    throw new AppError('NOT_REGISTERED');
  }
  if (row.active !== 1) {
    throw new AppError('USER_INACTIVE');
  }

  const currentNow = now();
  const loginAt = currentNow.toISOString();
  await centralDb
    .update(users)
    .set({ last_login_at: loginAt })
    .where(eq(users.id, row.id));

  const created = await createSession({
    db: centralDb,
    userId: row.id,
    client: req.client,
    userAgent: c.req.header('User-Agent') ?? null,
    nowDate: currentNow,
  });

  const user: User = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    branch_slug: row.branch_slug ?? null,
    staff_id: row.staff_id ?? null,
    picture_url: row.picture_url ?? null,
    active: true,
    last_login_at: loginAt,
  };
  const home = buildHomePath(user.role, user.branch_slug);

  if (req.client === 'android') {
    return c.json(
      testSessionAndroidResponseSchema.parse({
        user,
        token: created.token,
        home,
      }),
      200,
    );
  }

  const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
  c.header('Set-Cookie', buildSessionCookie(cookieName, created.token, created.maxAgeSeconds));
  return c.json(
    testSessionWebResponseSchema.parse({
      user,
      home,
    }),
    200,
  );
});
