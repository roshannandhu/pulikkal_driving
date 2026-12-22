import {
  authGoogleRequestSchema,
  authGoogleResponseSchema,
  errorMessage,
  errorStatus,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionRequestSchema,
  testSessionResponseSchema,
} from '@pulikkal/shared';
import type { AuthGoogleRequest, TestSessionRequest } from '@pulikkal/shared';
import { instructorPermissionsOf } from '../derive';
import {
  appendAdminAudit,
  findUserByEmail,
  homeForUser,
  setRememberedUserEmail,
  toBranchRef,
  toPublicUser,
} from '../store';
import { MockHttpError, type RouteEntry } from './types';

export const authRoutes: RouteEntry[] = [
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
      if (!user.active) {
        throw new MockHttpError({
          status: errorStatus('USER_INACTIVE'),
          code: 'USER_INACTIVE',
          message: errorMessage('USER_INACTIVE'),
        });
      }

      if (req.client === 'desktop') {
        return { handoff_code: `mock-handoff-${now.getTime()}` };
      }

      if (req.login_slug === 'admin' && user.role !== 'super_admin') {
        throw new MockHttpError({
          status: errorStatus('WRONG_LOGIN_PAGE'),
          code: 'WRONG_LOGIN_PAGE',
          message: errorMessage('WRONG_LOGIN_PAGE'),
        });
      }
      if (
        req.login_slug !== 'admin' &&
        req.login_slug !== 'app' &&
        user.role !== 'super_admin' &&
        user.branch_slug !== req.login_slug
      ) {
        throw new MockHttpError({
          status: errorStatus('WRONG_BRANCH'),
          code: 'WRONG_BRANCH',
          message: errorMessage('WRONG_BRANCH'),
        });
      }

      user.last_login_at = now.toISOString();
      const home =
        req.login_slug === 'admin' || req.login_slug === 'app'
          ? homeForUser(user)
          : `/b/${req.login_slug}`;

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
