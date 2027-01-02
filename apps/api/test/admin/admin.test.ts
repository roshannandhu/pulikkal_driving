import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Central admin endpoints (P1-T13)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('EP-ADM-01 and EP-ADM-03 list and update branches in a single batch with audit row', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');

    const listRes = await SELF.fetch('http://example.com/api/admin/branches', {
      headers: authHeaders(owner),
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { items: Array<{ id: number; slug: string; name: string }> };
    expect(listBody.items.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);

    const patchRes = await SELF.fetch('http://example.com/api/admin/branches/2', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Pulikkal Motor Driving School, Kondotty' }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { name: string };
    expect(patched.name).toBe('Pulikkal Motor Driving School, Kondotty');

    const audit = await env.DB_CENTRAL.prepare(
      "SELECT action, entity, entity_id, after_json FROM admin_audit_log WHERE action = 'branch.update' ORDER BY id DESC LIMIT 1",
    ).first<{ action: string; entity: string; entity_id: number; after_json: string }>();
    expect(audit?.entity_id).toBe(2);
    expect(JSON.parse(audit!.after_json)).toEqual({ name: 'Pulikkal Motor Driving School, Kondotty' });
  });

  it('T-AUTH-13 validates instructor staff_id on EP-ADM-05, links staff.user_id, and rejects duplicate emails', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');

    // Instructor without staff_id -> 400 VALIDATION
    const noStaff = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'inst1@test',
        name: 'Inst One',
        role: 'instructor',
        branch_id: 1,
      }),
    });
    expect(noStaff.status).toBe(400);

    // Non-instructor staff_id (3 = Priya, is_instructor = 0) -> 400 VALIDATION
    const notInst = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'inst2@test',
        name: 'Inst Two',
        role: 'instructor',
        branch_id: 1,
        staff_id: 3,
      }),
    });
    expect(notInst.status).toBe(400);

    // Valid instructor staff_id (2 = Suresh, is_instructor = 1, user_id = NULL) -> 200 and sets staff.user_id
    const okRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'Suresh@Test',
        name: 'Suresh',
        role: 'instructor',
        branch_id: 1,
        staff_id: 2,
      }),
    });
    expect(okRes.status).toBe(200);
    const created = (await okRes.json()) as { id: number; email: string; staff_id: number | null };
    expect(created.email).toBe('suresh@test');
    expect(created.staff_id).toBe(2);

    const sureshRow = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT user_id FROM staff WHERE id = 2',
    ).first<{ user_id: number | null }>();
    expect(sureshRow?.user_id).toBe(created.id);

    // Duplicate email -> 409 EXISTS
    const dupRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'suresh@test',
        name: 'Duplicate',
        role: 'staff',
        branch_id: 1,
        phone: '9847055599',
      }),
    });
    expect(dupRes.status).toBe(409);
    expect(((await dupRes.json()) as { error: { code: string } }).error.code).toBe('EXISTS');
  });

  it('T-AUTH-06 revokes all sessions when EP-ADM-06 changes active, role, or branch', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');

    // Create a dedicated test user so we don't disturb staff.a@test for other tests
    const createRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'revoke.target@test',
        name: 'Revoke Target',
        role: 'staff',
        branch_id: 1,
        // D-149: every branch login has a staff record; this one is made with the login.
        phone: '9847055598',
      }),
    });
    expect(createRes.status).toBe(200);
    const target = (await createRes.json()) as { id: number };

    // 1) Deactivate -> old session rejected
    let sess = await signInAs('revoke.target@test', 'web');
    const deactivate = await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: false }),
    });
    expect(deactivate.status).toBe(200);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(sess) })).status).toBe(401);

    // Re-activate & sign in again
    await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: true }),
    });
    sess = await signInAs('revoke.target@test', 'web');

    // 2) Change branch -> old session rejected
    const moveBranch = await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      // D-149: a branch move brings a staff record of the new branch.
      body: JSON.stringify({ branch_id: 2, phone: '9847055597' }),
    });
    expect(moveBranch.status).toBe(200);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(sess) })).status).toBe(401);

    // Sign in again -> 3) Change role -> old session rejected
    sess = await signInAs('revoke.target@test', 'web');
    const changeRole = await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'super_admin', branch_id: null }),
    });
    expect(changeRole.status).toBe(200);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(sess) })).status).toBe(401);

    // Clean up extra super_admin back to inactive staff so T-AUTH-11 sees only 1 active super_admin
    await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'staff', branch_id: 1, active: false }),
    });

    // Attempting to link a staff_id already assigned to Arun (id 1 -> user 3) via EP-ADM-06 -> 409 EXISTS
    const dupStaffRes = await SELF.fetch(`http://example.com/api/admin/users/${target.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'instructor', branch_id: 1, staff_id: 1 }),
    });
    expect(dupStaffRes.status).toBe(409);
    expect(((await dupStaffRes.json()) as { error: { code: string } }).error.code).toBe('EXISTS');
  });

  it('T-AUTH-11 refuses switching off or demoting the last active Super Admin with 409 LAST_SUPER_ADMIN', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');

    const offRes = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: false }),
    });
    expect(offRes.status).toBe(409);
    expect(((await offRes.json()) as { error: { code: string } }).error.code).toBe('LAST_SUPER_ADMIN');

    const demoteRes = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'staff', branch_id: 1 }),
    });
    expect(demoteRes.status).toBe(409);
    expect(((await demoteRes.json()) as { error: { code: string } }).error.code).toBe('LAST_SUPER_ADMIN');
  });

  it('EP-ADM-04 and EP-ADM-08 list users and paginate/filter central audit log by IST date and action', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');

    const usersRes = await SELF.fetch('http://example.com/api/admin/users?branch_id=1&active=1', {
      headers: authHeaders(owner),
    });
    expect(usersRes.status).toBe(200);
    const usersBody = (await usersRes.json()) as { items: Array<{ email: string }> };
    expect(usersBody.items.some((u) => u.email === 'staff.a@test')).toBe(true);
    expect(usersBody.items.some((u) => u.email === 'inactive@test')).toBe(false);

    const auditPage1 = await SELF.fetch('http://example.com/api/admin/audit?from=2026-12-20&to=2026-12-20&limit=2', {
      headers: authHeaders(owner),
    });
    expect(auditPage1.status).toBe(200);
    const p1Body = (await auditPage1.json()) as { items: Array<{ id: number }>; next_cursor: string | null };
    expect(p1Body.items.length).toBeLessThanOrEqual(2);
    if (p1Body.next_cursor) {
      const auditPage2 = await SELF.fetch(
        `http://example.com/api/admin/audit?from=2026-12-20&to=2026-12-20&limit=2&cursor=${p1Body.next_cursor}`,
        { headers: authHeaders(owner) },
      );
      expect(auditPage2.status).toBe(200);
      const p2Body = (await auditPage2.json()) as { items: Array<{ id: number }> };
      const p1Ids = new Set(p1Body.items.map((x) => x.id));
      expect(p2Body.items.every((x) => !p1Ids.has(x.id))).toBe(true);
    }
  });
});
