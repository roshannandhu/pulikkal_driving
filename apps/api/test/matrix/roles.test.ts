import { SELF, env } from 'cloudflare:test';
import { PERMISSIONS, type EndpointId } from '@pulikkal/shared/permissions';
import type { Role } from '@pulikkal/shared/types';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { getRegisteredRoutes } from '../../src/middleware/role';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

/**
 * All 150 endpoints in PERMISSIONS are implemented; any unmapped route or unimplemented EP fails T-ROLE-02.
 */
const LATER_STAGE_ENDPOINTS = new Set<EndpointId>();

function samplePath(path: string): string {
  return path
    .replace(':id', '999999')
    .replace(':studentId', '999999')
    .replace(':slug', 'pulikkal')
    .replace(':key', 'profile')
    .replace(':month', '2026-12')
    .replace(':txnId', '999999')
    .replace(':kind', 'expenses')
    .replace('*', 'bill/test.jpg');
}

describe('Role matrix (T-ROLE-01, T-ROLE-02, T-ROLE-09, T-ROLE-18)', () => {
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
    // D-133, D-134: EP-PAY-13 to 15 and EP-GW-05 added; D-136: EP-STU-23 to 25 added; D-138: EP-PAY-16; D-148: EP-WA-15 and 16 (150 endpoint IDs).
    // EP-GRP-12 and EP-GRP-13 each have a route and two roles.
    expect(Object.keys(PERMISSIONS)).toHaveLength(150);
    expect(implementedIds.size).toBe(150);
    expect(PERMISSIONS['EP-GRP-12']).toEqual(['super_admin', 'staff']);
    expect(PERMISSIONS['EP-GRP-13']).toEqual(['super_admin', 'staff']);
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
      vehicle_incharge: await signInAs('vehicle.a@test', 'web'),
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
      await unauthRes.arrayBuffer();
      expect(unauthRes.status, `${ep} without session`).toBe(401);

      for (const role of ['super_admin', 'staff', 'instructor', 'vehicle_incharge'] as const) {
        const res = await SELF.fetch(targetUrl, {
          method: route.method,
          headers: authHeaders(sessionsByRole[role], {
            ...(route.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
            ...(route.branchScoped && role === 'super_admin' ? { 'X-Branch': 'pulikkal' } : {}),
          }),
          body: route.method === 'GET' ? undefined : JSON.stringify({}),
        });

        if (allowedRoles.includes(role)) {
          await res.arrayBuffer();
          expect(res.status, `${ep} allowed for ${role}`).not.toBe(401);
          expect(res.status, `${ep} allowed for ${role}`).not.toBe(403);
        } else {
          expect(res.status, `${ep} forbidden for ${role}`).toBe(403);
          const body = (await res.json()) as { error: { code: string } };
          expect(body.error.code).toBe('FORBIDDEN');
        }
      }
    }
  }, 240_000); // CI: every route for four roles takes over 90 s on the GitHub runner since D-133/D-136

  it('T-ROLE-18 lets a Vehicle In-charge reach /api/me, logout, password/username, and vehicle log only, refusing every other registered route', async () => {
    const session = await signInAs('vehicle.a@test', 'web');
    const allowed = (Object.keys(PERMISSIONS) as EndpointId[]).filter((ep) => {
      if (LATER_STAGE_ENDPOINTS.has(ep)) return false;
      const perm = PERMISSIONS[ep];
      return Array.isArray(perm) && perm.includes('vehicle_incharge');
    });
    expect(allowed.sort()).toEqual([
      'EP-AUTH-03',
      'EP-AUTH-04',
      'EP-AUTH-10',
      'EP-AUTH-11',
      'EP-PUSH-01',
      'EP-PUSH-02',
      'EP-VEH-01',
      'EP-VEH-02',
      'EP-VEH-03',
    ]);

    const meRes = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(session) });
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as {
      user: { role: string; branch_slug: string | null; staff_id: number | null };
      branches: { slug: string }[];
      instructor: unknown;
    };
    expect(me.user).toMatchObject({ role: 'vehicle_incharge', branch_slug: 'pulikkal', staff_id: 4 });
    expect(me.branches.map((b) => b.slug)).toEqual(['pulikkal']);
    expect(me.instructor).toBeNull();

    const usersBefore = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>();
    const routes = getRegisteredRoutes().filter(
      (r) => r.ep !== null && Array.isArray(PERMISSIONS[r.ep]) && !allowed.includes(r.ep),
    );
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      const res = await SELF.fetch(`http://example.com${samplePath(route.path)}`, {
        method: route.method,
        headers: authHeaders(session, route.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
        body: route.method === 'GET' ? undefined : JSON.stringify({}),
      });
      expect(res.status, `${route.ep} forbidden for vehicle_incharge`).toBe(403);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    }
    const usersAfter = await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>();
    expect(usersAfter?.c).toBe(usersBefore?.c);

    // The owner's sign-out works for this role too (EP-AUTH-03 is one of the five).
    const logout = await SELF.fetch('http://example.com/api/auth/logout', {
      method: 'POST',
      headers: authHeaders(session),
    });
    expect(logout.status).toBe(204);
  }, 240_000);

  it('T-ROLE-12 refuses gateway routes without valid GATEWAY_SECRET (including signed-in user sessions)', async () => {
    const owner = await signInAs('owner@test', 'web');
    for (const [method, path] of [
      ['POST', '/api/gateway/pull'],
      ['POST', '/api/gateway/ack'],
      ['GET', '/api/gateway/state'],
      ['PUT', '/api/gateway/state/1'],
    ] as const) {
      const body = method === 'GET' ? undefined : JSON.stringify({});
      const noAuth = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      expect(noAuth.status, `${path} no auth`).toBe(401);

      const userSession = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body,
      });
      expect(userSession.status, `${path} user session`).toBe(401);

      const badSecret = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer wrong-gateway-secret',
        },
        body,
      });
      expect(badSecret.status, `${path} wrong secret`).toBe(401);
    }
  });
});
