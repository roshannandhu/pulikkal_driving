import {
  authCodeRequestSchema,
  authCodeVerifyRequestSchema,
  authForgotRequestSchema,
  authGoogleAndroidResponseSchema,
  authGoogleDesktopResponseSchema,
  authGoogleRequestSchema,
  authGoogleWebResponseSchema,
  authOkResponseSchema,
  authPasswordRequestSchema,
  authResetRequestSchema,
  mePasswordRequestSchema,
  meResponseSchema,
  meUsernameRequestSchema,
  meUsernameResponseSchema,
  publicBranchResponseSchema,
  pushTokenDeleteRequestSchema,
  pushTokenRequestSchema,
  testSessionAndroidResponseSchema,
  testSessionRequestSchema,
  testSessionWebResponseSchema,
} from '@pulikkal/shared/schemas/auth';
import type { ClientKind, InstructorPermissions, Role, StudentCategory, User } from '@pulikkal/shared/types';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Hono, type Context } from 'hono';
import { staff } from '../../db/branch.schema';
import { branches, desktopHandoffs, loginCodes, pushTokens, sessions, users } from '../../db/central.schema';
import { createCentralDb } from '../../db/client';
import type { AppEnv } from '../../env';
import { insertAdminAuditQuery } from '../../lib/audit';
import { AppError, parseWithSchema } from '../../lib/errors';
import { verifyGoogleIdToken } from '../../lib/google';
import { readJsonBody } from '../../lib/http';
import { uid } from '../../lib/ids';
import {
  generateLoginCode,
  hashLoginCode,
  LOGIN_CODE_MAX_PER_WINDOW,
  LOGIN_CODE_MAX_TRIES,
  LOGIN_CODE_RESEND_MS,
  LOGIN_CODE_TTL_MS,
  LOGIN_CODE_WINDOW_MS,
  newLoginCodeSalt,
  sameHash,
} from '../../lib/login-code';
import { sendMail } from '../../lib/mail';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from '../../lib/password';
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
const PASSWORD_LOCK_MS = 15 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const PASSWORD_RESET_WINDOW_MS = 60 * 60 * 1000;
const MAX_WRONG_PASSWORDS = 5;
const MAX_RESET_EMAILS_PER_HOUR = 3;
const PASSWORD_RESET_SUBJECT = 'Reset your password - Pulikkal Motor Driving School';
const LOGIN_CODE_SUBJECT = 'Your sign-in code - Pulikkal Motor Driving School';

interface UserWithBranchRow {
  id: number;
  email: string;
  name: string;
  role: string;
  branch_id: number | null;
  staff_id: number | null;
  picture_url: string | null;
  active: number;
  last_login_at: string | null;
  username: string | null;
  password_hash: string | null;
  failed_logins: number;
  locked_until: string | null;
  branch_slug: string | null;
}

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

const USER_WITH_BRANCH_SELECT = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  branch_id: users.branch_id,
  staff_id: users.staff_id,
  picture_url: users.picture_url,
  active: users.active,
  last_login_at: users.last_login_at,
  username: users.username,
  password_hash: users.password_hash,
  failed_logins: users.failed_logins,
  locked_until: users.locked_until,
  branch_slug: branches.slug,
};

async function findUserWithBranchByEmail(
  centralDb: ReturnType<typeof createCentralDb>,
  email: string,
): Promise<UserWithBranchRow | null> {
  const found = await centralDb
    .select(USER_WITH_BRANCH_SELECT)
    .from(users)
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(eq(users.email, email))
    .limit(1);
  return found[0] ?? null;
}

async function findUserWithBranchByLogin(
  centralDb: ReturnType<typeof createCentralDb>,
  login: string,
): Promise<UserWithBranchRow | null> {
  if (login.includes('@')) {
    return findUserWithBranchByEmail(centralDb, login);
  }
  const found = await centralDb
    .select(USER_WITH_BRANCH_SELECT)
    .from(users)
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(eq(users.username, login))
    .limit(1);
  return found[0] ?? null;
}

async function writeRefusalAndMaybeResetLock(
  centralDb: ReturnType<typeof createCentralDb>,
  method: 'google' | 'password' | 'code',
  row: UserWithBranchRow,
  auditStmt: ReturnType<typeof insertAdminAuditQuery>,
): Promise<void> {
  if (method === 'password' && (row.failed_logins > 0 || row.locked_until !== null)) {
    await centralDb.batch([
      centralDb
        .update(users)
        .set({ failed_logins: 0, locked_until: null })
        .where(eq(users.id, row.id)),
      auditStmt,
    ]);
    return;
  }
  await auditStmt;
}

async function completeSignIn(args: {
  c: Context<AppEnv>;
  centralDb: ReturnType<typeof createCentralDb>;
  row: UserWithBranchRow;
  req: { login_slug: string; client: ClientKind; state?: string };
  currentNow: Date;
  method: 'google' | 'password' | 'code';
  verifiedPicture?: string | null;
  /** Written in the same batch as the sign-in and only when it succeeds (D-131: marks the code used). */
  extra?: BatchItem<'sqlite'>[];
}): Promise<Response> {
  const { c, centralDb, row, req, currentNow, method, verifiedPicture, extra = [] } = args;
  const loginAt = currentNow.toISOString();

  if (row.active !== 1) {
    await writeRefusalAndMaybeResetLock(
      centralDb,
      method,
      row,
      insertAdminAuditQuery(centralDb, {
        actorId: row.id,
        actorName: row.name,
        action: 'auth.login_refused',
        entity: 'user',
        entityId: row.id,
        summary: `Refused sign-in for inactive user ${row.email}`,
        after: { reason: 'USER_INACTIVE', login_slug: req.login_slug, client: req.client },
        at: loginAt,
      }),
    );
    throw new AppError('USER_INACTIVE');
  }

  const role = row.role as Role;
  let home: string;

  if (req.login_slug === 'admin') {
    if (role !== 'super_admin') {
      await writeRefusalAndMaybeResetLock(
        centralDb,
        method,
        row,
        insertAdminAuditQuery(centralDb, {
          actorId: row.id,
          actorName: row.name,
          action: 'auth.login_refused',
          entity: 'user',
          entityId: row.id,
          summary: `Refused admin login attempt by non-owner ${row.email}`,
          after: { reason: 'WRONG_LOGIN_PAGE', login_slug: req.login_slug, client: req.client },
          at: loginAt,
        }),
      );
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
        await writeRefusalAndMaybeResetLock(
          centralDb,
          method,
          row,
          insertAdminAuditQuery(centralDb, {
            actorId: row.id,
            actorName: row.name,
            action: 'auth.login_refused',
            entity: 'user',
            entityId: row.id,
            summary: `Refused branch login attempt on ${req.login_slug} by ${row.email}`,
            after: { reason: 'WRONG_BRANCH', login_slug: req.login_slug, client: req.client },
            at: loginAt,
          }),
        );
        throw new AppError('WRONG_BRANCH');
      }
      if (method === 'password' && (row.failed_logins > 0 || row.locked_until !== null)) {
        await centralDb
          .update(users)
          .set({ failed_logins: 0, locked_until: null })
          .where(eq(users.id, row.id));
      }
      throw new AppError('NOT_FOUND', { entity: 'branch' });
    }

    if (role !== 'super_admin' && row.branch_id !== targetBranch.id) {
      await writeRefusalAndMaybeResetLock(
        centralDb,
        method,
        row,
        insertAdminAuditQuery(centralDb, {
          actorId: row.id,
          actorName: row.name,
          action: 'auth.login_refused',
          entity: 'user',
          entityId: row.id,
          summary: `Refused cross-branch login attempt on ${req.login_slug} by ${row.email}`,
          after: { reason: 'WRONG_BRANCH', login_slug: req.login_slug, client: req.client },
          at: loginAt,
        }),
      );
      throw new AppError('WRONG_BRANCH');
    }

    home = `/b/${targetBranch.slug}`;
  }

  const nextPictureUrl =
    method === 'google' ? (verifiedPicture ?? row.picture_url ?? null) : (row.picture_url ?? null);

  const updateUserStmt =
    method === 'password'
      ? centralDb
          .update(users)
          .set({
            last_login_at: loginAt,
            failed_logins: 0,
            locked_until: null,
          })
          .where(eq(users.id, row.id))
      : centralDb
          .update(users)
          .set({
            last_login_at: loginAt,
            picture_url: nextPictureUrl,
          })
          .where(eq(users.id, row.id));

  const loginAuditStmt = insertAdminAuditQuery(centralDb, {
    actorId: row.id,
    actorName: row.name,
    action: method === 'password' ? 'auth.password_login' : method === 'code' ? 'auth.code_login' : 'auth.login',
    entity: 'user',
    entityId: row.id,
    summary:
      method === 'password'
        ? `${row.name} signed in with password (${req.client})`
        : method === 'code'
          ? `${row.name} signed in with an emailed code (${req.client})`
          : `${row.name} signed in via Google (${req.client})`,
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
      ...extra,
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

  await centralDb.batch([updateUserStmt, preparedSession.statement, loginAuditStmt, ...extra]);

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
}

// EP-AUTH-01: POST /api/auth/google
registerRouteMetadata('EP-AUTH-01', 'POST', '/api/auth/google', false);
authRoutes.post('/api/auth/google', requireRole('EP-AUTH-01'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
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
      after: {
        reason: 'NOT_REGISTERED',
        email: verified.email,
        login_slug: req.login_slug,
        client: req.client,
      },
      at: loginAt,
    });
    throw new AppError('NOT_REGISTERED');
  }

  return completeSignIn({
    c,
    centralDb,
    row,
    req,
    currentNow,
    method: 'google',
    verifiedPicture: verified.picture,
  });
});

// EP-AUTH-07: POST /api/auth/password
registerRouteMetadata('EP-AUTH-07', 'POST', '/api/auth/password', false);
authRoutes.post('/api/auth/password', requireRole('EP-AUTH-07'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(authPasswordRequestSchema, rawBody);
  const currentNow = now();
  const loginAt = currentNow.toISOString();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const row = await findUserWithBranchByLogin(centralDb, req.login);

  if (!row || !row.password_hash) {
    await verifyPassword(req.password, DUMMY_PASSWORD_HASH);
    await insertAdminAuditQuery(centralDb, {
      actorId: row?.id ?? null,
      actorName: row?.name ?? 'Unknown',
      action: 'auth.login_refused',
      entity: 'user',
      entityId: row?.id ?? null,
      summary: row ? `Refused password sign-in for ${row.email}` : 'Refused password sign-in for unknown login',
      after: { reason: 'BAD_CREDENTIALS', login_slug: req.login_slug, client: req.client },
      at: loginAt,
    });
    throw new AppError('BAD_CREDENTIALS');
  }

  if (row.locked_until !== null && row.locked_until > loginAt) {
    await insertAdminAuditQuery(centralDb, {
      actorId: row.id,
      actorName: row.name,
      action: 'auth.login_refused',
      entity: 'user',
      entityId: row.id,
      summary: `Refused password sign-in while locked for ${row.email}`,
      after: { reason: 'ACCOUNT_LOCKED', login_slug: req.login_slug, client: req.client },
      at: loginAt,
    });
    throw new AppError('ACCOUNT_LOCKED');
  }

  const passwordValid = await verifyPassword(req.password, row.password_hash);
  if (!passwordValid) {
    const lockUntilIso = new Date(currentNow.getTime() + PASSWORD_LOCK_MS).toISOString();
    const lockedAfterJson = JSON.stringify({
      reason: 'BAD_CREDENTIALS',
      locked: true,
      login_slug: req.login_slug,
      client: req.client,
    });
    const alreadyLockedAfterJson = JSON.stringify({
      reason: 'ACCOUNT_LOCKED',
      login_slug: req.login_slug,
      client: req.client,
    });
    const normalAfterJson = JSON.stringify({
      reason: 'BAD_CREDENTIALS',
      login_slug: req.login_slug,
      client: req.client,
    });

    const batchResults = await c.env.DB_CENTRAL.batch([
      c.env.DB_CENTRAL.prepare(
        `UPDATE users
         SET
           locked_until = CASE WHEN failed_logins + 1 >= ? THEN ? ELSE NULL END,
           failed_logins = CASE WHEN failed_logins + 1 >= ? THEN 0 ELSE failed_logins + 1 END
         WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)`,
      ).bind(MAX_WRONG_PASSWORDS, lockUntilIso, MAX_WRONG_PASSWORDS, row.id, loginAt),
      c.env.DB_CENTRAL.prepare(
        `INSERT INTO admin_audit_log (at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json)
         SELECT ?, ?, ?, 'auth.login_refused', 'user', ?, ?, NULL,
           CASE
             WHEN changes() = 0 THEN ?
             WHEN locked_until = ? THEN ?
             ELSE ?
           END
         FROM users
         WHERE id = ?`,
      ).bind(
        loginAt,
        row.id,
        row.name,
        row.id,
        `Refused password sign-in for ${row.email}`,
        alreadyLockedAfterJson,
        lockUntilIso,
        lockedAfterJson,
        normalAfterJson,
        row.id,
      ),
    ]);

    if ((batchResults[0]?.meta?.changes ?? 0) === 0) {
      throw new AppError('ACCOUNT_LOCKED');
    }

    throw new AppError('BAD_CREDENTIALS');
  }

  return completeSignIn({
    c,
    centralDb,
    row,
    req,
    currentNow,
    method: 'password',
  });
});

// EP-AUTH-08: POST /api/auth/forgot
registerRouteMetadata('EP-AUTH-08', 'POST', '/api/auth/forgot', false);
authRoutes.post('/api/auth/forgot', requireRole('EP-AUTH-08'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(authForgotRequestSchema, rawBody);
  const currentNow = now();
  const currentIso = currentNow.toISOString();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const row = await findUserWithBranchByLogin(centralDb, req.login);
  if (row && row.active === 1) {
    const windowStartIso = new Date(currentNow.getTime() - PASSWORD_RESET_WINDOW_MS).toISOString();
    const rawToken = generateRandomToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(currentNow.getTime() + PASSWORD_RESET_TTL_MS).toISOString();

    const batchResults = await c.env.DB_CENTRAL.batch([
      c.env.DB_CENTRAL.prepare(
        `INSERT INTO password_resets (user_id, token_hash, created_at, expires_at, used_at)
         SELECT ?, ?, ?, ?, NULL
         WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND active = 1)
           AND (SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND created_at > ?) < ?`,
      ).bind(
        row.id,
        tokenHash,
        currentIso,
        expiresAt,
        row.id,
        row.id,
        windowStartIso,
        MAX_RESET_EMAILS_PER_HOUR,
      ),
      c.env.DB_CENTRAL.prepare(
        `INSERT INTO admin_audit_log (at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json)
         SELECT ?, ?, ?, 'auth.password_reset_requested', 'user', ?, ?, NULL, NULL
         WHERE changes() = 1`,
      ).bind(currentIso, row.id, row.name, row.id, `${row.name} requested a password reset`),
    ]);

    if ((batchResults[0]?.meta?.changes ?? 0) === 1) {
      const origin = (c.env.APP_ORIGIN ?? '').replace(/\/+$/, '');
      const resetLink = `${origin}/reset-password?token=${rawToken}`;
      const text = [
        `Hello ${row.name},`,
        '',
        'We received a request to reset your password for Pulikkal Motor Driving School.',
        'Open the link below within 30 minutes to set a new password (it can be used once):',
        '',
        resetLink,
        '',
        'If you did not request this, you can ignore this email.',
      ].join('\n');

      await sendMail(c.env, {
        to: row.email,
        subject: PASSWORD_RESET_SUBJECT,
        text,
        requestId: uid(),
      });
    }
  }

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
});

// EP-AUTH-12: POST /api/auth/code (D-131)
registerRouteMetadata('EP-AUTH-12', 'POST', '/api/auth/code', false);
authRoutes.post('/api/auth/code', requireRole('EP-AUTH-12'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(authCodeRequestSchema, rawBody);
  const currentNow = now();
  const currentIso = currentNow.toISOString();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const row = await findUserWithBranchByEmail(centralDb, req.email);
  if (row && row.active === 1) {
    const code = generateLoginCode();
    const salt = newLoginCodeSalt();
    const codeHash = await hashLoginCode(salt, code);
    const expiresAt = new Date(currentNow.getTime() + LOGIN_CODE_TTL_MS).toISOString();
    const sinceResend = new Date(currentNow.getTime() - LOGIN_CODE_RESEND_MS).toISOString();
    const sinceWindow = new Date(currentNow.getTime() - LOGIN_CODE_WINDOW_MS).toISOString();
    // Both statements run only when no code was made in the last 30 seconds and fewer than 5 in the last hour.
    const results = await c.env.DB_CENTRAL.batch([
      // The older codes die first, in the same batch and under the same condition as the new one.
      c.env.DB_CENTRAL.prepare(
        `UPDATE login_codes SET used_at = ?5 WHERE user_id = ?1 AND used_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM login_codes WHERE user_id = ?1 AND created_at > ?2)
           AND (SELECT COUNT(*) FROM login_codes WHERE user_id = ?1 AND created_at > ?3) < ?4`,
      ).bind(row.id, sinceResend, sinceWindow, LOGIN_CODE_MAX_PER_WINDOW, currentIso),
      c.env.DB_CENTRAL.prepare(
        `INSERT INTO login_codes (user_id, salt, code_hash, created_at, expires_at, tries, used_at)
         SELECT ?1, ?5, ?6, ?7, ?8, 0, NULL
         WHERE NOT EXISTS (SELECT 1 FROM login_codes WHERE user_id = ?1 AND created_at > ?2)
           AND (SELECT COUNT(*) FROM login_codes WHERE user_id = ?1 AND created_at > ?3) < ?4`,
      ).bind(
        row.id,
        sinceResend,
        sinceWindow,
        LOGIN_CODE_MAX_PER_WINDOW,
        salt,
        codeHash,
        currentIso,
        expiresAt,
      ),
      c.env.DB_CENTRAL.prepare(
        `INSERT INTO admin_audit_log (at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json)
         SELECT ?, ?, ?, 'auth.code_requested', 'user', ?, ?, NULL, ?
         WHERE changes() = 1`,
      ).bind(
        currentIso,
        row.id,
        row.name,
        row.id,
        `${row.name} asked for a sign-in code`,
        JSON.stringify({ client: c.req.header('X-Client') ?? null }),
      ),
    ]);

    if ((results[1]?.meta?.changes ?? 0) === 1) {
      const text = [
        `Hello ${row.name},`,
        '',
        'Your sign-in code for Pulikkal Motor Driving School is:',
        '',
        code,
        '',
        'It works once and for 10 minutes.',
        'If you did not ask for it, ignore this email.',
      ].join('\n');

      await sendMail(c.env, {
        to: row.email,
        subject: LOGIN_CODE_SUBJECT,
        text,
        requestId: uid(),
      });
    }
  }

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
});

// EP-AUTH-13: POST /api/auth/code/verify (D-131)
registerRouteMetadata('EP-AUTH-13', 'POST', '/api/auth/code/verify', false);
authRoutes.post('/api/auth/code/verify', requireRole('EP-AUTH-13'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(authCodeVerifyRequestSchema, rawBody);
  const currentNow = now();
  const loginAt = currentNow.toISOString();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const row = await findUserWithBranchByEmail(centralDb, req.email);
  const codeRow = row
    ? await c.env.DB_CENTRAL.prepare(
        `SELECT id, salt, code_hash FROM login_codes
         WHERE user_id = ? AND used_at IS NULL AND expires_at > ? AND tries < ?
         ORDER BY id DESC LIMIT 1`,
      )
        .bind(row.id, loginAt, LOGIN_CODE_MAX_TRIES)
        .first<{ id: number; salt: string; code_hash: string }>()
    : null;

  // A wrong code, no code, a used, expired or dead code, an unknown address: one answer for all of them.
  const right = codeRow ? sameHash(await hashLoginCode(codeRow.salt, req.code), codeRow.code_hash) : false;
  if (!row || !codeRow || !right) {
    const refuse = [
      insertAdminAuditQuery(centralDb, {
        actorId: row?.id ?? null,
        actorName: row?.name ?? 'Unknown',
        action: 'auth.login_refused',
        entity: 'user',
        entityId: row?.id ?? null,
        summary: row ? `Refused code sign-in for ${row.email}` : 'Refused code sign-in for unknown address',
        after: { reason: 'CODE_INVALID', login_slug: req.login_slug, client: req.client },
        at: loginAt,
      }),
    ] as const;
    if (codeRow) {
      await centralDb.batch([
        centralDb
          .update(loginCodes)
          .set({ tries: sql`${loginCodes.tries} + 1` })
          .where(eq(loginCodes.id, codeRow.id)),
        ...refuse,
      ]);
    } else {
      await refuse[0];
    }
    throw new AppError('CODE_INVALID');
  }

  // The code is claimed first, by one conditional update: of two requests with the same right code at the
  // same instant only one changes a row, the other is refused like a wrong code.
  const claim = await c.env.DB_CENTRAL.prepare(
    'UPDATE login_codes SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL',
  )
    .bind(loginAt, codeRow.id)
    .run();
  if ((claim.meta?.changes ?? 0) !== 1) throw new AppError('CODE_INVALID');

  try {
    return await completeSignIn({
      c,
      centralDb,
      row,
      req,
      currentNow,
      method: 'code',
      extra: [centralDb.update(loginCodes).set({ used_at: loginAt }).where(eq(loginCodes.id, codeRow.id))],
    });
  } catch (err) {
    // The login-page rules refused a right code (wrong page or branch): the code stays usable, as for a password.
    await c.env.DB_CENTRAL.prepare('UPDATE login_codes SET used_at = NULL WHERE id = ?1').bind(codeRow.id).run();
    throw err;
  }
});

// EP-AUTH-09: POST /api/auth/reset
registerRouteMetadata('EP-AUTH-09', 'POST', '/api/auth/reset', false);
authRoutes.post('/api/auth/reset', requireRole('EP-AUTH-09'), async (c) => {
  await enforceAuthRateLimit(c);

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(authResetRequestSchema, rawBody);
  const currentNow = now();
  const currentIso = currentNow.toISOString();
  const tokenHash = await sha256Hex(req.token);

  const resetRow = await c.env.DB_CENTRAL.prepare(
    `SELECT pr.id, pr.user_id, pr.expires_at, pr.used_at, u.name AS user_name, u.active AS user_active
     FROM password_resets pr
     INNER JOIN users u ON u.id = pr.user_id
     WHERE pr.token_hash = ?
     LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      id: number;
      user_id: number;
      expires_at: string;
      used_at: string | null;
      user_name: string;
      user_active: number;
    }>();

  if (
    !resetRow ||
    resetRow.used_at !== null ||
    resetRow.expires_at <= currentIso ||
    resetRow.user_active !== 1
  ) {
    throw new AppError('RESET_LINK_INVALID');
  }

  const nextHash = await hashPassword(req.new_password);

  const results = await c.env.DB_CENTRAL.batch([
    c.env.DB_CENTRAL.prepare(
      `UPDATE password_resets
       SET used_at = ?
       WHERE id = ? AND used_at IS NULL AND expires_at > ?
         AND EXISTS (SELECT 1 FROM users WHERE id = password_resets.user_id AND active = 1)`,
    ).bind(currentIso, resetRow.id, currentIso),
    c.env.DB_CENTRAL.prepare(
      // must_change_password = 0 (D-121): a password set through the link is the person's own.
      `UPDATE users
       SET password_hash = ?, password_set_at = ?, failed_logins = 0, locked_until = NULL,
           must_change_password = 0
       WHERE id = ? AND active = 1 AND changes() = 1`,
    ).bind(nextHash, currentIso, resetRow.user_id),
    c.env.DB_CENTRAL.prepare(
      `UPDATE sessions
       SET revoked_at = ?
       WHERE user_id = ? AND revoked_at IS NULL
         AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`,
    ).bind(currentIso, resetRow.user_id, resetRow.user_id, nextHash),
    c.env.DB_CENTRAL.prepare(
      `INSERT INTO admin_audit_log (at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json)
       SELECT ?, ?, ?, 'auth.password_set', 'user', ?, ?, NULL, NULL
       WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`,
    ).bind(
      currentIso,
      resetRow.user_id,
      resetRow.user_name,
      resetRow.user_id,
      `${resetRow.user_name} set a new password with a reset link`,
      resetRow.user_id,
      nextHash,
    ),
  ]);

  const tokenClaimed = (results[0]?.meta?.changes ?? 0) === 1;
  const userUpdated = (results[1]?.meta?.changes ?? 0) === 1;
  if (!tokenClaimed || !userUpdated) {
    throw new AppError('RESET_LINK_INVALID');
  }

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
});

// EP-AUTH-10: PUT /api/me/password
registerRouteMetadata('EP-AUTH-10', 'PUT', '/api/me/password', false);
authRoutes.put('/api/me/password', sessionMiddleware, requireRole('EP-AUTH-10'), async (c) => {
  const user = c.var.user!;
  const session = c.var.session!;
  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(mePasswordRequestSchema, rawBody);
  const currentIso = nowISO();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const rows = await centralDb
    .select({
      password_hash: users.password_hash,
      must_change_password: users.must_change_password,
    })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const existingHash = rows[0]?.password_hash ?? null;
  // D-121: while the password is one the Super Admin set, the person is choosing their own, so the
  // current password is neither required nor checked. A hash that changed since this read fails
  // the `password_hash IS ?` guard of the update below.
  const choosingOwn = rows[0]?.must_change_password === 1;

  if (existingHash !== null && !choosingOwn) {
    if (!req.current_password) {
      throw new AppError('WRONG_PASSWORD');
    }
    const ok = await verifyPassword(req.current_password, existingHash);
    if (!ok) {
      throw new AppError('WRONG_PASSWORD');
    }
  }

  const nextHash = await hashPassword(req.new_password);
  const summary = existingHash
    ? `${user.name} changed their password`
    : `${user.name} set their password`;

  const results = await c.env.DB_CENTRAL.batch([
    c.env.DB_CENTRAL.prepare(
      `UPDATE users
       SET password_hash = ?, password_set_at = ?, must_change_password = 0
       WHERE id = ? AND active = 1 AND password_hash IS ?
         AND EXISTS (SELECT 1 FROM sessions WHERE id = ? AND revoked_at IS NULL)`,
    ).bind(nextHash, currentIso, user.id, existingHash, session.id),
    c.env.DB_CENTRAL.prepare(
      `UPDATE sessions
       SET revoked_at = ?
       WHERE user_id = ? AND id <> ? AND revoked_at IS NULL
         AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`,
    ).bind(currentIso, user.id, session.id, user.id, nextHash),
    c.env.DB_CENTRAL.prepare(
      `INSERT INTO admin_audit_log (at, actor_id, actor_name, action, entity, entity_id, summary, before_json, after_json)
       SELECT ?, ?, ?, 'auth.password_set', 'user', ?, ?, NULL, NULL
       WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`,
    ).bind(currentIso, user.id, user.name, user.id, summary, user.id, nextHash),
  ]);

  if ((results[0]?.meta?.changes ?? 0) !== 1) {
    throw new AppError('UNAUTHENTICATED');
  }

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
});

// EP-AUTH-11: PUT /api/me/username
registerRouteMetadata('EP-AUTH-11', 'PUT', '/api/me/username', false);
authRoutes.put('/api/me/username', sessionMiddleware, requireRole('EP-AUTH-11'), async (c) => {
  const user = c.var.user!;
  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(meUsernameRequestSchema, rawBody);
  const currentIso = nowISO();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const currentRows = await centralDb
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const previousUsername = currentRows[0]?.username ?? null;

  if (req.username !== null) {
    const taken = await centralDb
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, req.username), ne(users.id, user.id)))
      .limit(1);
    if (taken.length > 0) {
      throw new AppError('USERNAME_TAKEN');
    }
  }

  try {
    await centralDb.batch([
      centralDb.update(users).set({ username: req.username }).where(eq(users.id, user.id)),
      insertAdminAuditQuery(centralDb, {
        actorId: user.id,
        actorName: user.name,
        action: 'auth.username_set',
        entity: 'user',
        entityId: user.id,
        summary: req.username
          ? `${user.name} set their user ID to ${req.username}`
          : `${user.name} removed their user ID`,
        before: { username: previousUsername },
        after: { username: req.username },
        at: currentIso,
      }),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/UNIQUE constraint failed:\s*users\.username/i.test(msg)) {
      throw new AppError('USERNAME_TAKEN');
    }
    throw err;
  }

  return c.json(meUsernameResponseSchema.parse({ username: req.username }), 200);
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

  const [meAuthRows, activeBranches] = await Promise.all([
    centralDb
      .select({
        username: users.username,
        password_hash: users.password_hash,
        must_change_password: users.must_change_password,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1),
    centralDb
      .select({
        id: branches.id,
        slug: branches.slug,
        name: branches.name,
        code_prefix: branches.code_prefix,
        db_binding: branches.db_binding,
      })
      .from(branches)
      .where(eq(branches.active, 1))
      .orderBy(branches.id),
  ]);

  const meAuth = meAuthRows[0];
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
            active: staff.active,
            is_instructor: staff.is_instructor,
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
        // BR-STU-18: the switches count only for an active staff row that is an instructor (D-139).
        if (row && row.active === 1 && row.is_instructor === 1) {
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
      username: meAuth?.username ?? null,
      has_password: Boolean(meAuth?.password_hash),
      // D-121: the apps ask for a new password while this is true. No endpoint is refused for it.
      must_change_password: meAuth?.must_change_password === 1,
    }),
    200,
  );
});

// EP-PUSH-01: PUT /api/me/push-token (D-119)
registerRouteMetadata('EP-PUSH-01', 'PUT', '/api/me/push-token', false);
authRoutes.put('/api/me/push-token', sessionMiddleware, requireRole('EP-PUSH-01'), async (c) => {
  const user = c.var.user!;
  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(pushTokenRequestSchema, rawBody);
  const at = nowISO();

  await c.env.DB_CENTRAL.prepare(
    `INSERT INTO push_tokens (user_id, token, device_label, created_at, last_seen_at, disabled_at)
     VALUES (?1, ?2, ?3, ?4, ?4, NULL)
     ON CONFLICT(token) DO UPDATE SET
       user_id = excluded.user_id,
       device_label = excluded.device_label,
       last_seen_at = excluded.last_seen_at,
       disabled_at = NULL`,
  )
    .bind(user.id, req.token, req.device_label ?? null, at)
    .run();

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
});

// EP-PUSH-02: DELETE /api/me/push-token (D-119)
registerRouteMetadata('EP-PUSH-02', 'DELETE', '/api/me/push-token', false);
authRoutes.delete('/api/me/push-token', sessionMiddleware, requireRole('EP-PUSH-02'), async (c) => {
  const user = c.var.user!;
  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(pushTokenDeleteRequestSchema, rawBody);
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  await centralDb
    .delete(pushTokens)
    .where(and(eq(pushTokens.token, req.token), eq(pushTokens.user_id, user.id)));

  return c.json(authOkResponseSchema.parse({ ok: true }), 200);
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

  const rawBody = await readJsonBody(c);
  const req = parseWithSchema(testSessionRequestSchema, rawBody);
  const email = req.email.toLowerCase();
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const row = await findUserWithBranchByEmail(centralDb, email);
  if (!row) {
    throw new AppError('NOT_REGISTERED');
  }
  if (row.active !== 1) {
    throw new AppError('USER_INACTIVE');
  }

  const currentNow = now();
  const loginAt = currentNow.toISOString();
  const preparedSession = await prepareSessionInsert({
    db: centralDb,
    userId: row.id,
    client: req.client,
    userAgent: c.req.header('User-Agent') ?? null,
    nowDate: currentNow,
  });

  await centralDb.batch([
    centralDb.update(users).set({ last_login_at: loginAt }).where(eq(users.id, row.id)),
    preparedSession.statement,
  ]);

  const role = row.role as Role;
  const home = buildHomePath(role, row.branch_slug ?? null);
  const user: User = {
    id: row.id,
    email: row.email,
    name: row.name,
    role,
    branch_slug: row.branch_slug ?? null,
    staff_id: row.staff_id ?? null,
    picture_url: row.picture_url ?? null,
    active: true,
    last_login_at: loginAt,
  };

  if (req.client === 'android') {
    return c.json(
      testSessionAndroidResponseSchema.parse({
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
    testSessionWebResponseSchema.parse({
      user,
      home,
    }),
    200,
  );
});
