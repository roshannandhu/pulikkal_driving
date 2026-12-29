import {
  authCodeRequestSchema,
  authCodeVerifyRequestSchema,
  authForgotRequestSchema,
  authGoogleRequestSchema,
  authGoogleResponseSchema,
  authOkResponseSchema,
  authPasswordRequestSchema,
  authResetRequestSchema,
  mePasswordRequestSchema,
  meUsernameRequestSchema,
  meUsernameResponseSchema,
  pushTokenDeleteRequestSchema,
  pushTokenRequestSchema,
  errorMessage,
  errorStatus,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionRequestSchema,
  testSessionResponseSchema,
} from '@pulikkal/shared';
import type {
  AuthGoogleRequest,
  AuthResetRequest,
  ErrorCode,
  MePasswordRequest,
  TestSessionRequest,
} from '@pulikkal/shared';
import type { StoredUser } from '../seed';
import { instructorPermissionsOf } from '../derive';
import {
  appendAdminAudit,
  findUserByEmail,
  findUserByLogin,
  homeForUser,
  setRememberedUserEmail,
  toBranchRef,
  toPublicUser,
} from '../store';
import { MockHttpError, type RouteEntry } from './types';

const MAX_WRONG_PASSWORDS = 5;
const LOCK_MS = 15 * 60 * 1000;
const RESET_LINK_MS = 30 * 60 * 1000;
const LOGIN_CODE_MS = 10 * 60 * 1000;
const MAX_WRONG_CODES = 5;
/** The mock sends no email and its code never changes, so the screen can be clicked through (docs/17 §2.3 rule 15). */
export const MOCK_LOGIN_CODE = '123456';

function fail(code: ErrorCode): never {
  throw new MockHttpError({ status: errorStatus(code), code, message: errorMessage(code) });
}

// The checks and the answer that every way of signing in shares (EP-AUTH-01, EP-AUTH-07).
function finishSignIn(
  user: StoredUser,
  req: { login_slug: string; client: string },
  now: Date,
  how: string,
) {
  if (!user.active) fail('USER_INACTIVE');
  if (req.client === 'desktop') return { handoff_code: `mock-handoff-${now.getTime()}` };
  if (req.login_slug === 'admin' && user.role !== 'super_admin') fail('WRONG_LOGIN_PAGE');
  if (
    req.login_slug !== 'admin' &&
    req.login_slug !== 'app' &&
    user.role !== 'super_admin' &&
    user.branch_slug !== req.login_slug
  ) {
    fail('WRONG_BRANCH');
  }

  user.last_login_at = now.toISOString();
  const home =
    req.login_slug === 'admin' || req.login_slug === 'app'
      ? homeForUser(user)
      : `/b/${req.login_slug}`;

  appendAdminAudit({
    actor: user,
    action: how === 'password' ? 'auth.password_login' : how === 'code' ? 'auth.code_login' : 'auth.login',
    entity: 'users',
    entity_id: user.id,
    summary: `${user.name} signed in (mock)`,
    client: req.client,
  });

  if (req.client === 'android') {
    return { user: toPublicUser(user), token: `mock.${user.email}`, home };
  }
  setRememberedUserEmail(user.email);
  return { user: toPublicUser(user), home };
}

export const authRoutes: RouteEntry[] = [
  {
    ep: 'EP-AUTH-07',
    method: 'POST',
    path: '/api/auth/password',
    public: true,
    request: authPasswordRequestSchema,
    response: authGoogleResponseSchema,
    run({ body, now }) {
      const req = body as { login: string; password: string; login_slug: string; client: string };
      const user = findUserByLogin(req.login);
      // An unknown login and a wrong password give the same answer.
      if (!user || !user.password) fail('BAD_CREDENTIALS');
      if ((user.locked_until ?? 0) > now.getTime()) fail('ACCOUNT_LOCKED');
      if (user.password !== req.password) {
        user.failed_logins = (user.failed_logins ?? 0) + 1;
        if (user.failed_logins >= MAX_WRONG_PASSWORDS) {
          user.failed_logins = 0;
          user.locked_until = now.getTime() + LOCK_MS;
        }
        fail('BAD_CREDENTIALS');
      }
      user.failed_logins = 0;
      user.locked_until = null;
      return finishSignIn(user, req, now, 'password');
    },
  },
  {
    ep: 'EP-AUTH-08',
    method: 'POST',
    path: '/api/auth/forgot',
    public: true,
    request: authForgotRequestSchema,
    response: authOkResponseSchema,
    run({ body, now }) {
      const user = findUserByLogin((body as { login: string }).login);
      if (user?.active) {
        user.reset_token = `mock-reset-${user.id}-${now.getTime()}`;
        user.reset_expires = now.getTime() + RESET_LINK_MS;
        // The mock sends no email: the link is printed so the flow can be clicked through.
        console.info(`[mock mail] to ${user.email}: /reset-password?token=${user.reset_token}`);
      }
      // The same answer whether the account exists or not.
      return { ok: true };
    },
  },
  {
    ep: 'EP-AUTH-12',
    method: 'POST',
    path: '/api/auth/code',
    public: true,
    request: authCodeRequestSchema,
    response: authOkResponseSchema,
    run({ body, now }) {
      const user = findUserByEmail((body as { email: string }).email);
      if (user?.active) {
        user.login_code_expires = now.getTime() + LOGIN_CODE_MS;
        user.login_code_tries = 0;
        // The mock sends no email: the code is printed so the flow can be clicked through.
        console.info(`[mock mail] to ${user.email}: sign-in code ${MOCK_LOGIN_CODE}`);
      }
      // The same answer whether the address is listed or not.
      return { ok: true };
    },
  },
  {
    ep: 'EP-AUTH-13',
    method: 'POST',
    path: '/api/auth/code/verify',
    public: true,
    request: authCodeVerifyRequestSchema,
    response: authGoogleResponseSchema,
    run({ body, now }) {
      const req = body as { email: string; code: string; login_slug: string; client: string };
      const user = findUserByEmail(req.email);
      const live =
        user && (user.login_code_expires ?? 0) > now.getTime() && (user.login_code_tries ?? 0) < MAX_WRONG_CODES;
      if (!user || !live) fail('CODE_INVALID');
      if (req.code !== MOCK_LOGIN_CODE) {
        user.login_code_tries = (user.login_code_tries ?? 0) + 1;
        fail('CODE_INVALID');
      }
      const answer = finishSignIn(user, req, now, 'code');
      // Used up only when the sign-in itself was allowed (a refusal throws before this line).
      user.login_code_expires = null;
      return answer;
    },
  },
  {
    ep: 'EP-AUTH-09',
    method: 'POST',
    path: '/api/auth/reset',
    public: true,
    request: authResetRequestSchema,
    response: authOkResponseSchema,
    run({ body, now, store }) {
      const req = body as AuthResetRequest;
      const user = store.central.users.find((u) => u.reset_token === req.token);
      if (!user || !user.active || (user.reset_expires ?? 0) < now.getTime()) {
        fail('RESET_LINK_INVALID');
      }
      user.password = req.new_password;
      user.must_change_password = false;
      user.reset_token = null;
      user.reset_expires = null;
      user.failed_logins = 0;
      user.locked_until = null;
      appendAdminAudit({
        actor: user,
        action: 'auth.password_set',
        entity: 'users',
        entity_id: user.id,
        summary: `${user.name} set a new password with an emailed link`,
        client: 'web',
      });
      return { ok: true };
    },
  },
  {
    ep: 'EP-AUTH-10',
    method: 'PUT',
    path: '/api/me/password',
    request: mePasswordRequestSchema,
    response: authOkResponseSchema,
    run({ body, user, client }) {
      const req = body as MePasswordRequest;
      const current = user!;
      // The current password is asked for whenever one is set.
      // D-121: not after the admin set it, because then the person is choosing their own.
      if (current.password && !current.must_change_password && current.password !== req.current_password) {
        fail('WRONG_PASSWORD');
      }
      current.password = req.new_password;
      current.must_change_password = false;
      appendAdminAudit({
        actor: current,
        action: 'auth.password_set',
        entity: 'users',
        entity_id: current.id,
        summary: `${current.name} changed their password`,
        client: client ?? 'web',
      });
      return { ok: true };
    },
  },
  {
    ep: 'EP-AUTH-11',
    method: 'PUT',
    path: '/api/me/username',
    request: meUsernameRequestSchema,
    response: meUsernameResponseSchema,
    run({ body, user, store, client }) {
      const username = (body as { username: string | null }).username;
      const current = user!;
      if (
        username !== null &&
        store.central.users.some((u) => u.id !== current.id && (u.username ?? null) === username)
      ) {
        fail('USERNAME_TAKEN');
      }
      current.username = username;
      appendAdminAudit({
        actor: current,
        action: 'auth.username_set',
        entity: 'users',
        entity_id: current.id,
        summary: `${current.name} ${username ? `set the user ID ${username}` : 'removed their user ID'}`,
        client: client ?? 'web',
      });
      return { username };
    },
  },
  // D-119: the mock sends no push; it only accepts the phone's token.
  {
    ep: 'EP-PUSH-01',
    method: 'PUT',
    path: '/api/me/push-token',
    request: pushTokenRequestSchema,
    response: authOkResponseSchema,
    run: () => ({ ok: true }),
  },
  {
    ep: 'EP-PUSH-02',
    method: 'DELETE',
    path: '/api/me/push-token',
    request: pushTokenDeleteRequestSchema,
    response: authOkResponseSchema,
    run: () => ({ ok: true }),
  },
  {
    ep: 'EP-AUTH-01',
    method: 'POST',
    path: '/api/auth/google',
    public: true,
    request: authGoogleRequestSchema,
    response: authGoogleResponseSchema,
    run({ body, now }) {
      const req = body as AuthGoogleRequest;
      // Mock mode does not verify Google JWTs; credential carries the sample user email.
      const user = findUserByEmail(req.credential);
      if (!user) {
        throw new MockHttpError({
          status: errorStatus('NOT_REGISTERED'),
          code: 'NOT_REGISTERED',
          message: errorMessage('NOT_REGISTERED'),
        });
      }
      return finishSignIn(user, req, now, 'google');
    },
  },
  {
    ep: null,
    method: 'POST',
    path: '/api/test/session',
    public: true,
    request: testSessionRequestSchema,
    response: testSessionResponseSchema,
    run({ body, store }) {
      const req = body as TestSessionRequest;
      const user = findUserByEmail(req.email);
      if (!user) {
        throw new MockHttpError({
          status: errorStatus('NOT_REGISTERED'),
          code: 'NOT_REGISTERED',
          message: errorMessage('NOT_REGISTERED'),
        });
      }
      if (!user.active) {
        throw new MockHttpError({
          status: errorStatus('USER_INACTIVE'),
          code: 'USER_INACTIVE',
          message: errorMessage('USER_INACTIVE'),
        });
      }

      user.last_login_at = store.clock().toISOString();
      const home = homeForUser(user);

      appendAdminAudit({
        actor: user,
        action: 'auth.login',
        entity: 'users',
        entity_id: user.id,
        summary: `${user.name} signed in (mock)`,
        client: req.client,
      });

      if (req.client === 'android') {
        return { user: toPublicUser(user), token: `mock.${user.email}`, home };
      }
      setRememberedUserEmail(user.email);
      return { user: toPublicUser(user), home };
    },
  },
  {
    ep: 'EP-AUTH-03',
    method: 'POST',
    path: '/api/auth/logout',
    status: 204,
    run() {
      setRememberedUserEmail(null);
      return undefined;
    },
  },
  {
    ep: 'EP-AUTH-04',
    method: 'GET',
    path: '/api/me',
    response: meResponseSchema,
    run({ user, store }) {
      const current = user!;
      const branches =
        current.role === 'super_admin'
          ? store.central.branches.filter((b) => b.active).map(toBranchRef)
          : store.central.branches
              .filter((b) => b.active && b.slug === current.branch_slug)
              .map(toBranchRef);
      const branchStore = current.branch_slug ? (store.branches.get(current.branch_slug) ?? null) : null;
      return {
        user: toPublicUser(current),
        branches,
        // BR-STU-18: the instructor's switches; null for the other roles.
        instructor:
          current.role === 'instructor' ? instructorPermissionsOf(branchStore, current) : null,
        username: current.username ?? null,
        has_password: Boolean(current.password),
        must_change_password: Boolean(current.must_change_password),
      };
    },
  },
  {
    ep: 'EP-AUTH-05',
    method: 'GET',
    path: '/api/public/branches/:slug',
    public: true,
    response: publicBranchResponseSchema,
    run({ params, store }) {
      const branch = store.central.branches.find((b) => b.slug === params.slug && b.active);
      if (!branch) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      return {
        slug: branch.slug,
        name: branch.name,
      };
    },
  },
  {
    ep: 'EP-AUTH-06',
    method: 'GET',
    path: '/api/health',
    public: true,
    response: healthResponseSchema,
    run({ now }) {
      return {
        ok: true,
        time: now.toISOString(),
      };
    },
  },
];
