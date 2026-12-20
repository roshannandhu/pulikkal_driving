import { PERMISSIONS } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from './controls';
import { handle, handleWithRoutes } from './handle';
import { installMockApi } from './install';
import { ROUTES } from './routes/index';
import type { RouteEntry } from './routes/types';
import { setRememberedUserEmail, setStoreClock } from './store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');

// Endpoints whose modules arrive in later frontend-first stages (F08 to F12).
// This list becomes empty at the end of Stage F12.
const NOT_YET_IMPLEMENTED = new Set<string>([
  // F08: settings, search, students, staff records, files
  'EP-SET-01',
  'EP-SET-02',
  'EP-DASH-04',
  'EP-STU-01',
  'EP-STU-02',
  'EP-STU-03',
  'EP-STU-04',
  'EP-STU-05',
  'EP-STU-06',
  'EP-STU-08',
  'EP-STU-09',
  'EP-STU-10',
  'EP-STU-11',
  'EP-STU-12',
  'EP-STU-13',
  'EP-STU-14',
  'EP-STF-01',
  'EP-STF-02',
  'EP-STF-03',
  'EP-STF-04',
  'EP-FILE-01',
  'EP-FILE-02',
  // F09: classes, payments, dues, dashboards
  'EP-CLS-01',
  'EP-CLS-02',
  'EP-PAY-01',
  'EP-PAY-02',
  'EP-PAY-03',
  'EP-PAY-04',
  'EP-PAY-05',
  'EP-PAY-06',
  'EP-DASH-01',
  'EP-DASH-02',
  // F10: WhatsApp senders, templates, status, outbox, estimate, student messages
  'EP-ADM-10',
  'EP-ADM-11',
  'EP-ADM-12',
  'EP-ADM-13',
  'EP-ADM-14',
  'EP-ADM-15',
  'EP-ADM-16',
  'EP-ADM-17',
  'EP-WA-01',
  'EP-WA-02',
  'EP-WA-03',
  'EP-WA-04',
  'EP-WA-06',
  'EP-WA-07',
  'EP-WA-08',
  'EP-WA-09',
  'EP-WA-12',
  'EP-STU-15',
  // F11: groups, Road Safety Class, learners-passed, reminders, announce, send-template
  'EP-STU-07',
  'EP-PAY-07',
  'EP-PAY-08',
  'EP-GRP-01',
  'EP-GRP-02',
  'EP-GRP-03',
  'EP-GRP-04',
  'EP-GRP-05',
  'EP-GRP-06',
  'EP-GRP-07',
  'EP-GRP-08',
  'EP-SAF-01',
  'EP-SAF-02',
  'EP-SAF-03',
  'EP-SAF-04',
  'EP-SAF-05',
  'EP-SAF-06',
  'EP-SAF-07',
  'EP-SAF-08',
  'EP-SAF-09',
  'EP-SAF-10',
  'EP-WA-10',
  'EP-WA-11',
  // F12: money, salary, reports, alerts, owner overview, branch audit
  'EP-TXN-01',
  'EP-TXN-02',
  'EP-TXN-03',
  'EP-TXN-04',
  'EP-TXN-05',
  'EP-TXN-06',
  'EP-TXN-07',
  'EP-TXN-08',
  'EP-STF-05',
  'EP-STF-06',
  'EP-STF-07',
  'EP-STF-08',
  'EP-REP-01',
  'EP-DASH-03',
  'EP-ADM-07',
  'EP-AUD-01',
]);

// Excluded permanently per T-MOCK-02 (no app calls them directly).
const PERMANENTLY_EXCLUDED = new Set(['EP-GW-01', 'EP-GW-02', 'EP-AUTH-02']);

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock API contract (T-MOCK-01, T-MOCK-02, T-MOCK-04)', () => {
  it('T-MOCK-01 returns valid 2xx responses matching shared schemas across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      setRememberedUserEmail(null);

      // Public routes
      const health = await handle({ method: 'GET', path: '/api/health', query: {}, headers: {} });
      expect(health.status).toBe(200);

      const branchPub = await handle({
        method: 'GET',
        path: '/api/public/branches/pulikkal',
        query: {},
        headers: {},
      });
      expect(branchPub.status).toBe(200);

      const googleWeb = await handle({
        method: 'POST',
        path: '/api/auth/google',
        query: {},
        headers: {},
        body: { credential: 'owner@test', login_slug: 'admin', client: 'web' },
      });
      expect(googleWeb.status).toBe(200);

      const testWeb = await handle({
        method: 'POST',
        path: '/api/test/session',
        query: {},
        headers: {},
        body: { email: 'owner@test', client: 'web' },
      });
      expect(testWeb.status).toBe(200);
      expect((testWeb.body as { home: string }).home).toBe('/admin');

      const testAndroid = await handle({
        method: 'POST',
        path: '/api/test/session',
        query: {},
        headers: {},
        body: { email: 'staff.a@test', client: 'android' },
      });
      expect(testAndroid.status).toBe(200);
      expect((testAndroid.body as { token: string }).token).toBe('mock.staff.a@test');

      // Signed-in as owner@test (web session remembered by testWeb above)
      const me = await handle({ method: 'GET', path: '/api/me', query: {}, headers: {} });
      expect(me.status).toBe(200);

      const branches = await handle({
        method: 'GET',
        path: '/api/admin/branches',
        query: {},
        headers: {},
      });
      expect(branches.status).toBe(200);
      expect((branches.body as { items: unknown[] }).items).toHaveLength(2);

      const createdBranch = await handle({
        method: 'POST',
        path: '/api/admin/branches',
        query: {},
        headers: {},
        body: {
          slug: 'branch3',
          name: 'Branch 3',
          code_prefix: 'PM3',
          db_binding: 'DB_BRANCH_BRANCH3',
          r2_binding: 'FILES_BRANCH3',
        },
      });
      expect(createdBranch.status).toBe(200);

      const updatedBranch = await handle({
        method: 'PATCH',
        path: '/api/admin/branches/1',
        query: {},
        headers: {},
        body: { name: 'Pulikkal Main' },
      });
      expect(updatedBranch.status).toBe(200);

      const users = await handle({
        method: 'GET',
        path: '/api/admin/users',
        query: {},
        headers: {},
      });
      expect(users.status).toBe(200);
      expect((users.body as { items: unknown[] }).items).toHaveLength(6);

      const createdUser = await handle({
        method: 'POST',
        path: '/api/admin/users',
        query: {},
        headers: {},
        body: { email: 'newstaff@test', name: 'New Staff', role: 'staff', branch_id: 1 },
      });
      expect(createdUser.status).toBe(200);

      const updatedUser = await handle({
        method: 'PATCH',
        path: '/api/admin/users/2',
        query: {},
        headers: {},
        body: { name: 'Priya Menon' },
      });
      expect(updatedUser.status).toBe(200);

      const audit = await handle({
        method: 'GET',
        path: '/api/admin/audit',
        query: {},
        headers: {},
      });
      expect(audit.status).toBe(200);

      const logout = await handle({ method: 'POST', path: '/api/auth/logout', query: {}, headers: {} });
      expect(logout.status).toBe(204);
    }
  });

  it('T-MOCK-02 accounts for every endpoint ID in permissions.ts with no stale or duplicate entries', () => {
    const nonNullEps = ROUTES.map((r) => r.ep).filter((ep): ep is NonNullable<typeof ep> => ep !== null);
    const implemented = new Set(nonNullEps);
    expect(nonNullEps.length).toBe(implemented.size);

    const allIds = Object.keys(PERMISSIONS);
    expect(allIds).toHaveLength(104);

    for (const id of NOT_YET_IMPLEMENTED) {
      expect(PERMISSIONS, `Stale NOT_YET_IMPLEMENTED entry: ${id}`).toHaveProperty(id);
    }

    for (const id of allIds) {
      if (PERMISSIONS[id as keyof typeof PERMISSIONS] === 'gateway' || PERMANENTLY_EXCLUDED.has(id)) {
        expect(implemented.has(id as never), `${id} should be excluded`).toBe(false);
        continue;
      }
      const inRoutes = implemented.has(id as never);
      const inLater = NOT_YET_IMPLEMENTED.has(id);
      expect(inRoutes || inLater, `Missing mock route or not-yet entry for ${id}`).toBe(true);
      expect(inRoutes && inLater, `${id} is implemented — remove from NOT_YET_IMPLEMENTED`).toBe(false);
    }
  });

  it('T-MOCK-04 enforces session, role, branch isolation, and instructor shape contract', async () => {
    // 1. No session -> 401
    const noSession = await handle({ method: 'GET', path: '/api/me', query: {}, headers: {} });
    expect(noSession.status).toBe(401);
    expect((noSession.body as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');

    // 2. Inactive user -> 401 on protected endpoint, 403 USER_INACTIVE on test sign-in
    const inactiveSignIn = await handle({
      method: 'POST',
      path: '/api/test/session',
      query: {},
      headers: {},
      body: { email: 'inactive@test', client: 'web' },
    });
    expect(inactiveSignIn.status).toBe(403);
    expect((inactiveSignIn.body as { error: { code: string } }).error.code).toBe('USER_INACTIVE');

    const inactiveMe = await handle({
      method: 'GET',
      path: '/api/me',
      query: {},
      headers: { Authorization: 'Bearer mock.inactive@test' },
    });
    expect(inactiveMe.status).toBe(401);
    expect((inactiveMe.body as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');

    // Invalid Authorization header must NOT fall back to remembered web user
    setRememberedUserEmail('owner@test');
    const badAuth = await handle({
      method: 'GET',
      path: '/api/admin/branches',
      query: {},
      headers: { Authorization: 'Bearer invalid-token' },
    });
    expect(badAuth.status).toBe(401);
    setRememberedUserEmail(null);

    // 3. Branch Staff and Instructor on central admin route -> 403 FORBIDDEN
    const staffAdmin = await handle({
      method: 'GET',
      path: '/api/admin/branches',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test' },
    });
    expect(staffAdmin.status).toBe(403);
    expect((staffAdmin.body as { error: { code: string } }).error.code).toBe('FORBIDDEN');

    const instructorAdmin = await handle({
      method: 'GET',
      path: '/api/admin/branches',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test' },
    });
    expect(instructorAdmin.status).toBe(403);
    expect((instructorAdmin.body as { error: { code: string } }).error.code).toBe('FORBIDDEN');

    // 4. Branch step verification using a synthetic branch-scoped route
    const syntheticBranchRoutes: RouteEntry[] = [
      {
        ep: 'EP-STU-01',
        method: 'GET',
        path: '/api/students',
        branchScoped: true,
        run({ branch, user }) {
          if (user?.role === 'instructor') {
            return { items: [{ id: 1, code: 'PLK-00001' }] };
          }
          return { branch: branch?.slug };
        },
      },
      {
        ep: 'EP-STU-01',
        method: 'POST',
        path: '/api/students-leak-check',
        branchScoped: true,
        run() {
          return { amount_paise: 100 };
        },
      },
    ];

    // Staff A naming branch2 -> 403 BRANCH_FORBIDDEN
    const wrongBranch = await handleWithRoutes(
      {
        method: 'GET',
        path: '/api/students',
        query: {},
        headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'branch2' },
      },
      syntheticBranchRoutes,
    );
    expect(wrongBranch.status).toBe(403);
    expect((wrongBranch.body as { error: { code: string } }).error.code).toBe('BRANCH_FORBIDDEN');

    // Staff A with branch only in query/body still resolves to own branch (pulikkal)
    const ignoredQueryBranch = await handleWithRoutes(
      {
        method: 'GET',
        path: '/api/students',
        query: { branch: 'branch2' },
        headers: { Authorization: 'Bearer mock.staff.a@test' },
      },
      syntheticBranchRoutes,
    );
    expect(ignoredQueryBranch.status).toBe(200);
    expect((ignoredQueryBranch.body as { branch: string }).branch).toBe('pulikkal');

    // Owner without X-Branch or with unknown X-Branch -> 400 BRANCH_REQUIRED
    const missingBranch = await handleWithRoutes(
      {
        method: 'GET',
        path: '/api/students',
        query: {},
        headers: { Authorization: 'Bearer mock.owner@test' },
      },
      syntheticBranchRoutes,
    );
    expect(missingBranch.status).toBe(400);
    expect((missingBranch.body as { error: { code: string } }).error.code).toBe('BRANCH_REQUIRED');

    const unknownBranch = await handleWithRoutes(
      {
        method: 'GET',
        path: '/api/students',
        query: {},
        headers: { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'nonexistent' },
      },
      syntheticBranchRoutes,
    );
    expect(unknownBranch.status).toBe(400);
    expect((unknownBranch.body as { error: { code: string } }).error.code).toBe('BRANCH_REQUIRED');

    // EP-ADM-06: unknown branch_id -> 404, role/active change revokes rememberedUserEmail
    const badBranchUpdate = await handle({
      method: 'PATCH',
      path: '/api/admin/users/2',
      query: {},
      headers: { Authorization: 'Bearer mock.owner@test' },
      body: { branch_id: 999 },
    });
    expect(badBranchUpdate.status).toBe(404);

    setRememberedUserEmail('staff.a@test');
    const deactivate = await handle({
      method: 'PATCH',
      path: '/api/admin/users/2',
      query: {},
      headers: { Authorization: 'Bearer mock.owner@test' },
      body: { active: false },
    });
    expect(deactivate.status).toBe(200);
    const afterDeactivate = await handle({ method: 'GET', path: '/api/me', query: {}, headers: {} });
    expect(afterDeactivate.status).toBe(401);

    // EP-ADM-08: filters by IST date (2026-12-20T19:00:00Z = 2026-12-21 IST)
    setStoreClock(() => new Date('2026-12-20T19:00:00Z'));
    await handle({
      method: 'POST',
      path: '/api/test/session',
      query: {},
      headers: {},
      body: { email: 'owner@test', client: 'web' },
    });
    const istAudit = await handle({
      method: 'GET',
      path: '/api/admin/audit',
      query: { from: '2026-12-21', to: '2026-12-21' },
      headers: { Authorization: 'Bearer mock.owner@test' },
    });
    expect(istAudit.status).toBe(200);
    expect((istAudit.body as { items: unknown[] }).items.length).toBeGreaterThanOrEqual(1);
    const badCursor = await handle({
      method: 'GET',
      path: '/api/admin/audit',
      query: { cursor: 'abc' },
      headers: { Authorization: 'Bearer mock.owner@test' },
    });
    expect(badCursor.status).toBe(400);

    // Instructor leaking *_paise fails loudly inside mock handler
    const leaked = await handleWithRoutes(
      {
        method: 'POST',
        path: '/api/students-leak-check',
        query: {},
        headers: { Authorization: 'Bearer mock.instructor.a@test' },
      },
      syntheticBranchRoutes,
    );
    expect(leaked.status).toBe(500);
  });

  it('supports offline, one-shot failNext, soft CONFIRM_REQUIRED, and installMockApi', async () => {
    const remembered = new Map<string, string>();
    const uninstall = installMockApi({
      remember: {
        get: () => remembered.get('pm.mock.user') ?? null,
        set: (email) => {
          if (email) remembered.set('pm.mock.user', email);
          else remembered.delete('pm.mock.user');
        },
      },
    });

    try {
      // Offline rejects as dropped network
      controls.set({ offline: true });
      await expect(globalThis.fetch('/api/health')).rejects.toThrow(TypeError);
      controls.set({ offline: false });

      // One-shot failNext fires once on load then clears
      controls.set({ failNext: { on: 'load', code: 'SERVICE_LIMIT' } });
      const failedRes = await globalThis.fetch('/api/health');
      expect(failedRes.status).toBe(503);
      const okRes = await globalThis.fetch('/api/health');
      expect(okRes.status).toBe(200);

      // Soft CONFIRM_REQUIRED asks first, succeeds on confirm repeat
      const softRoutes: RouteEntry[] = [
        {
          ep: 'EP-ADM-02',
          method: 'POST',
          path: '/api/soft-check',
          public: true,
          run() {
            return { ok: true };
          },
        },
      ];
      controls.set({
        failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['DUPLICATE_PHONE'] },
      });
      const firstSave = await handleWithRoutes(
        { method: 'POST', path: '/api/soft-check', query: {}, headers: {}, body: {} },
        softRoutes,
      );
      expect(firstSave.status).toBe(409);
      expect((firstSave.body as { error: { confirm: { code: string }[] } }).error.confirm[0].code).toBe(
        'DUPLICATE_PHONE',
      );
      const confirmSave = await handleWithRoutes(
        {
          method: 'POST',
          path: '/api/soft-check',
          query: {},
          headers: {},
          body: { confirm: ['DUPLICATE_PHONE'] },
        },
        softRoutes,
      );
      expect(confirmSave.status).toBe(200);
      expect(controls.get().failNext).toBeNull();
    } finally {
      uninstall();
    }
  });
});
