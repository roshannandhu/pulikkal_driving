import {
  authGoogleAndroidResponseSchema,
  authGoogleDesktopResponseSchema,
  authGoogleRequestSchema,
  authGoogleWebResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionAndroidResponseSchema,
  testSessionRequestSchema,
  testSessionWebResponseSchema,
} from '@pulikkal/shared/schemas/auth';
import type { InstructorPermissions, Role, StudentCategory, User } from '@pulikkal/shared/types';
import { and, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { staff } from '../../db/branch.schema';
import { branches, desktopHandoffs, sessions, users } from '../../db/central.schema';
import { createCentralDb } from '../../db/client';
import type { AppEnv } from '../../env';
import { insertAdminAuditQuery } from '../../lib/audit';
import { AppError, parseWithSchema } from '../../lib/errors';
import { verifyGoogleIdToken } from '../../lib/google';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
  generateRandomToken,
  prepareSessionInsert,
  sha256Hex,
} from '../../lib/session';
import { now, nowISO } from '../../lib/time';
import { openBranchDbByBinding } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';

export const authRoutes = new Hono<AppEnv>();

const DESKTOP_HANDOFF_TTL_MS = 120 * 1000;

function buildHomePath(role: Role, branchSlug: string | null): string {
  if (role === 'super_admin') {
    return '/admin';
  }
  return `/b/${branchSlug ?? ''}`;
}

async function enforceAuthRateLimit(c: Context<AppEnv>): Promise<void> {
  if (!c.env.AUTH_RATE_LIMIT) return;
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown';
  const { success } = await c.env.AUTH_RATE_LIMIT.limit({ key: `auth:${ip}` });
  if (!success) {
    throw new AppError('RATE_LIMITED');
  }
}

function emptyInstructorPermissions(): InstructorPermissions {
  return {
    collect_fees: false,
    add_extra_classes: false,
    add_students: [],
  };
}

async function findUserWithBranchByEmail(centralDb: ReturnType<typeof createCentralDb>, email: string) {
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
  return found[0] ?? null;
}

// EP-AUTH-01: POST /api/auth/google
registerRouteMetadata('EP-AUTH-01', 'POST', '/api/auth/google', false);
authRoutes.post('/api/auth/google', requireRole('EP-AUTH-01'), async (c) => {
  await enforceAuthRateLimit(c);

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    throw new AppError('VALIDATION', { fields: { _root: 'Invalid JSON body' } });
  }

  const req = parseWithSchema(authGoogleRequestSchema, rawBody);
  const currentNow = now();
  const loginAt = currentNow.toISOString();
  const verified = await verifyGoogleIdToken(
    req.credential,
    c.env.GOOGLE_WEB_CLIENT_ID ?? '',
    currentNow,
  );

  const centralDb = createCentralDb(c.env.DB_CENTRAL);
  const row = await findUserWithBranchByEmail(centralDb, verified.email);

  if (!row) {
    await insertAdminAuditQuery(centralDb, {
      actorId: null,
      actorName: verified.email,
      action: 'auth.login_refused',
      entity: 'user',
      entityId: null,
      summary: `Refused sign-in for unlisted email ${verified.email}`,
      after: { reason: 'NOT_REGISTERED', email: verified.email, login_slug: req.login_slug, client: req.client },
      at: loginAt,
    });
    throw new AppError('NOT_REGISTERED');
  }

  if (row.active !== 1) {
    await insertAdminAuditQuery(centralDb, {
      actorId: row.id,
      actorName: row.name,
      action: 'auth.login_refused',
      entity: 'user',
      entityId: row.id,
      summary: `Refused sign-in for inactive user ${row.email}`,
      after: { reason: 'USER_INACTIVE', login_slug: req.login_slug, client: req.client },
      at: loginAt,
    });
    throw new AppError('USER_INACTIVE');
  }

  const role = row.role as Role;
  let home: string;

  if (req.login_slug === 'admin') {
    if (role !== 'super_admin') {
      await insertAdminAuditQuery(centralDb, {
        actorId: row.id,
        actorName: row.name,
        action: 'auth.login_refused',
        entity: 'user',
        entityId: row.id,
        summary: `Refused admin login attempt by non-owner ${row.email}`,
        after: { reason: 'WRONG_LOGIN_PAGE', login_slug: req.login_slug, client: req.client },
        at: loginAt,
      });
      throw new AppError('WRONG_LOGIN_PAGE');
    }
    home = '/admin';
  } else if (req.login_slug === 'app') {
    home = buildHomePath(role, row.branch_slug ?? null);
  } else {
    const branchRows = await centralDb
      .select({ id: branches.id, slug: branches.slug })
      .from(branches)
      .where(and(eq(branches.slug, req.login_slug), eq(branches.active, 1)))
      .limit(1);
    const targetBranch = branchRows[0];

    if (!targetBranch) {
      if (role !== 'super_admin') {
        await insertAdminAuditQuery(centralDb, {
          actorId: row.id,
          actorName: row.name,
          action: 'auth.login_refused',
          entity: 'user',
          entityId: row.id,
          summary: `Refused branch login attempt on ${req.login_slug} by ${row.email}`,
          after: { reason: 'WRONG_BRANCH', login_slug: req.login_slug, client: req.client },
          at: loginAt,
        });
        throw new AppError('WRONG_BRANCH');
      }
      throw new AppError('NOT_FOUND', { entity: 'branch' });
    }

    if (role !== 'super_admin' && row.branch_id !== targetBranch.id) {
      await insertAdminAuditQuery(centralDb, {
        actorId: row.id,
        actorName: row.name,
        action: 'auth.login_refused',
        entity: 'user',
        entityId: row.id,
        summary: `Refused cross-branch login attempt on ${req.login_slug} by ${row.email}`,
        after: { reason: 'WRONG_BRANCH', login_slug: req.login_slug, client: req.client },
        at: loginAt,
      });
      throw new AppError('WRONG_BRANCH');
    }

    home = `/b/${targetBranch.slug}`;
  }

  const nextPictureUrl = verified.picture ?? row.picture_url ?? null;
  const updateUserStmt = centralDb
    .update(users)
    .set({
      last_login_at: loginAt,
      picture_url: nextPictureUrl,
    })
    .where(eq(users.id, row.id));

  const loginAuditStmt = insertAdminAuditQuery(centralDb, {
    actorId: row.id,
    actorName: row.name,
    action: 'auth.login',
    entity: 'user',
    entityId: row.id,
    summary: `${row.name} signed in via Google (${req.client})`,
    after: { login_slug: req.login_slug, client: req.client },
    at: loginAt,
  });

  if (req.client === 'desktop') {
    const handoffCode = generateRandomToken(32);
    const codeHash = await sha256Hex(handoffCode);
    const stateHash = await sha256Hex(req.state!);
    const expiresAt = new Date(currentNow.getTime() + DESKTOP_HANDOFF_TTL_MS).toISOString();

    await centralDb.batch([
      updateUserStmt,
      centralDb.insert(desktopHandoffs).values({
        code_hash: codeHash,
        state_hash: stateHash,
        user_id: row.id,
        created_at: loginAt,
        expires_at: expiresAt,
        used_at: null,
      }),
      loginAuditStmt,
    ]);

    return c.json(authGoogleDesktopResponseSchema.parse({ handoff_code: handoffCode }), 200);
  }

  const preparedSession = await prepareSessionInsert({
    db: centralDb,
    userId: row.id,
    client: req.client,
    userAgent: c.req.header('User-Agent') ?? null,
    nowDate: currentNow,
  });

  await centralDb.batch([updateUserStmt, preparedSession.statement, loginAuditStmt]);

  const user: User = {
    id: row.id,
    email: row.email,
    name: row.name,
    role,
    branch_slug: row.branch_slug ?? null,
    staff_id: row.staff_id ?? null,
    picture_url: nextPictureUrl,
    active: true,
    last_login_at: loginAt,
  };

  if (req.client === 'android') {
    return c.json(
      authGoogleAndroidResponseSchema.parse({
        user,
        token: preparedSession.token,
        home,
      }),
      200,
    );
  }

  const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
  c.header(
    'Set-Cookie',
    buildSessionCookie(cookieName, preparedSession.token, preparedSession.maxAgeSeconds),
  );
  return c.json(
    authGoogleWebResponseSchema.parse({
      user,
      home,
    }),
    200,
  );
});

// EP-AUTH-02: GET /api/auth/desktop/finish?code=&state=
registerRouteMetadata('EP-AUTH-02', 'GET', '/api/auth/desktop/finish', false);
authRoutes.get('/api/auth/desktop/finish', requireRole('EP-AUTH-02'), async (c) => {
  await enforceAuthRateLimit(c);

  const code = c.req.query('code')?.trim() ?? '';
  const state = c.req.query('state')?.trim() ?? '';
  if (!code || !state) {
    return c.redirect('/admin/login?error=HANDOFF_INVALID', 302);
  }

  const currentNow = now();
  const currentIso = currentNow.toISOString();
  const codeHash = await sha256Hex(code);
  const stateHash = await sha256Hex(state);

  const claimed = await c.env.DB_CENTRAL.prepare(
    `UPDATE desktop_handoffs
     SET used_at = ?
     WHERE code_hash = ? AND used_at IS NULL AND state_hash = ? AND expires_at > ?
     RETURNING user_id`,
  )
    .bind(currentIso, codeHash, stateHash, currentIso)
    .first<{ user_id: number }>();

  if (!claimed) {
    return c.redirect('/admin/login?error=HANDOFF_INVALID', 302);
  }

  const centralDb = createCentralDb(c.env.DB_CENTRAL);
  const userRows = await centralDb
    .select({
      id: users.id,
      role: users.role,
      active: users.active,
      branch_slug: branches.slug,
    })
    .from(users)
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(eq(users.id, claimed.user_id))
    .limit(1);

  const userRow = userRows[0];
  if (!userRow || userRow.active !== 1) {
    return c.redirect('/admin/login?error=HANDOFF_INVALID', 302);
  }

  const created = await createSession({
    db: centralDb,
    userId: userRow.id,
    client: 'desktop',
    userAgent: c.req.header('User-Agent') ?? null,
    nowDate: currentNow,
  });

  const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
  c.header('Set-Cookie', buildSessionCookie(cookieName, created.token, created.maxAgeSeconds));
  return c.redirect(buildHomePath(userRow.role as Role, userRow.branch_slug ?? null), 302);
});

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
