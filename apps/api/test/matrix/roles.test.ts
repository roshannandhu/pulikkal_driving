import { SELF, env } from 'cloudflare:test';
import { PERMISSIONS, type EndpointId } from '@pulikkal/shared/permissions';
import type { Role } from '@pulikkal/shared/types';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { getRegisteredRoutes } from '../../src/middleware/role';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

/**
 * Endpoints scheduled for Stages B02–B08. As each stage registers a route, remove it here.
 * Any registered concrete route outside /api/test/* MUST be in PERMISSIONS and NOT in this set.
 */
const LATER_STAGE_ENDPOINTS = new Set<EndpointId>([
  // B02
  'EP-AUTH-01',
  'EP-AUTH-02',
  // B03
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
  'EP-STU-21', // the learner's test date (D-106); added to permissions.ts in stage F22
  'EP-STU-09',
  'EP-STU-10',
  'EP-STU-14',
  'EP-STU-16',
  'EP-STU-17',
  'EP-STF-01',
  'EP-STF-02',
  'EP-STF-03',
  'EP-STF-04',
  'EP-FILE-01',
  'EP-FILE-02',
  // B04
  'EP-SET-03',
  'EP-DASH-01',
  'EP-DASH-02',
  'EP-CLS-01',
  'EP-CLS-02',
  'EP-CLS-03',
  'EP-PAY-01',
  'EP-PAY-02',
  'EP-PAY-03',
  'EP-PAY-04',
  'EP-PAY-05',
  'EP-PAY-06',
  'EP-PAY-09',
  'EP-PAY-10',
  'EP-PAY-11',
  'EP-PAY-12',
  'EP-STU-18',
  'EP-STU-19',
  // B05
  'EP-ADM-10',
  'EP-ADM-11',
  'EP-ADM-12',
  'EP-ADM-13',
  'EP-ADM-14',
  'EP-ADM-15',
  'EP-ADM-16',
  'EP-ADM-17',
  'EP-GW-01',
  'EP-GW-02',
  'EP-STU-15',
  'EP-WA-01',
  'EP-WA-02',
  'EP-WA-03',
  'EP-WA-04',
  'EP-WA-06',
  'EP-WA-07',
  'EP-WA-08',
  'EP-WA-09',
  'EP-WA-12',
  'EP-WA-13',
  'EP-WA-14',
  // B07
  'EP-STU-07',
  'EP-STU-20',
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
  'EP-GRP-09',
  'EP-GRP-10',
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
  // B08
  'EP-ADM-07',
  'EP-DASH-03',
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
  'EP-AUD-01',
]);

function samplePath(path: string): string {
  return path.replace(':id', '999999').replace(':slug', 'pulikkal');
}

describe('Role matrix (T-ROLE-01, T-ROLE-02, T-ROLE-09)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-ROLE-02 matches every registered route to permissions.ts and leaves no unmapped route', () => {
    const registered = getRegisteredRoutes();
    const concreteAppRoutes = app.routes.filter(
      (r) => !r.path.includes('*') && !r.path.startsWith('/api/test/'),
    );

    const registeredByKey = new Map(registered.map((r) => [`${r.method} ${r.path}`, r]));
    for (const appRoute of concreteAppRoutes) {
      const key = `${appRoute.method.toUpperCase()} ${appRoute.path}`;
      const meta = registeredByKey.get(key);
      expect(meta, `Missing route metadata for ${key}`).toBeDefined();
      expect(meta!.ep, `Missing endpoint ID for ${key}`).not.toBeNull();
      expect(meta!.ep! in PERMISSIONS, `Unknown endpoint ID ${meta!.ep} for ${key}`).toBe(true);
      expect(
        LATER_STAGE_ENDPOINTS.has(meta!.ep!),
        `Implemented endpoint ${meta!.ep} is still listed in LATER_STAGE_ENDPOINTS`,
      ).toBe(false);
    }

    const implementedIds = new Set(registered.map((r) => r.ep).filter((x): x is EndpointId => x !== null));
    for (const ep of Object.keys(PERMISSIONS) as EndpointId[]) {
      const isPresent = implementedIds.has(ep);
      const isLater = LATER_STAGE_ENDPOINTS.has(ep);
      expect(isPresent || isLater, `Endpoint ${ep} in permissions.ts has no route`).toBe(true);
    }
  });

  it('T-ROLE-01 and T-ROLE-09 enforce PERMISSIONS across every registered user-authenticated route', async () => {
    const sessionsByRole: Record<Role, { cookie?: string; token?: string }> = {
      super_admin: await signInAs('owner@test', 'web'),
      staff: await signInAs('staff.a@test', 'web'),
      instructor: await signInAs('instructor.a@test', 'web'),
    };

    const routes = getRegisteredRoutes().filter(
      (r) => r.ep !== null && Array.isArray(PERMISSIONS[r.ep]) && r.ep !== 'EP-AUTH-03',
    );
    expect(routes.length).toBeGreaterThan(0);

    for (const route of routes) {
      const ep = route.ep!;
      const allowedRoles = PERMISSIONS[ep] as readonly Role[];
      const targetUrl = `http://example.com${samplePath(route.path)}`;

      // Unauthenticated request -> 401 UNAUTHENTICATED
      const unauthRes = await SELF.fetch(targetUrl, {
        method: route.method,
        headers: { 'X-Requested-With': 'pulikkal', Origin: 'http://localhost:5173' },
        body: route.method === 'GET' ? undefined : JSON.stringify({}),
      });
      expect(unauthRes.status, `${ep} without session`).toBe(401);

      for (const role of ['super_admin', 'staff', 'instructor'] as const) {
        const res = await SELF.fetch(targetUrl, {
          method: route.method,
          headers: authHeaders(sessionsByRole[role], {
            ...(route.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
            ...(route.branchScoped && role === 'super_admin' ? { 'X-Branch': 'pulikkal' } : {}),
          }),
          body: route.method === 'GET' ? undefined : JSON.stringify({}),
        });

        if (allowedRoles.includes(role)) {
          expect(res.status, `${ep} allowed for ${role}`).not.toBe(401);
          expect(res.status, `${ep} allowed for ${role}`).not.toBe(403);
        } else {
          expect(res.status, `${ep} forbidden for ${role}`).toBe(403);
          const body = (await res.json()) as { error: { code: string } };
          expect(body.error.code).toBe('FORBIDDEN');
        }
      }
    }
  });
});
