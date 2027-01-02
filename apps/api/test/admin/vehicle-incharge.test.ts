import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// The fourth role in the API that is already built (D-109, D-112; task P1-T21).
// Staff rows of `pulikkal` in the test seed: 1 Arun (instructor, has a login), 2 Suresh (instructor,
// no login), 3 Priya (office staff, has a login), 4 Ravi (driver, the login of `vehicle.a@test`).

describe('Vehicle In-charge users (T-ROLE-20)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('seeds vehicle.a@test linked to Ravi, a staff row that is not an instructor', async () => {
    const user = await env.DB_CENTRAL.prepare(
      "SELECT role, branch_id, staff_id, active FROM users WHERE email = 'vehicle.a@test'",
    ).first<{ role: string; branch_id: number; staff_id: number; active: number }>();
    expect(user).toEqual({ role: 'vehicle_incharge', branch_id: 1, staff_id: 4, active: 1 });

    const ravi = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT name, is_instructor, monthly_salary_paise, user_id FROM staff WHERE id = 4',
    ).first<{ name: string; is_instructor: number; monthly_salary_paise: number; user_id: number }>();
    expect(ravi).toEqual({ name: 'Ravi', is_instructor: 0, monthly_salary_paise: 1500000, user_id: 7 });

    // branch2 has no Vehicle In-charge and no Ravi.
    const other = await env.DB_BRANCH_BRANCH2.prepare('SELECT COUNT(*) AS c FROM staff WHERE id = 4').first<{ c: number }>();
    expect(other?.c).toBe(0);
  });

  it('T-ROLE-20 applies the staff_id rules of the role on EP-ADM-05 and EP-ADM-06, and the two CHECKs name it', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');
    const post = (body: Record<string, unknown>) =>
      SELF.fetch('http://example.com/api/admin/users', {
        method: 'POST',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name: 'Second Driver', role: 'vehicle_incharge', branch_id: 1, ...body }),
      });
    const errorOf = async (res: Response) =>
      ((await res.json()) as { error: { code: string; fields?: Record<string, string> } }).error;

    // No staff_id.
    const noStaff = await post({ email: 'vi1@test' });
    expect(noStaff.status).toBe(400);
    expect((await errorOf(noStaff)).code).toBe('VALIDATION');

    // Arun's staff row has a login: VALIDATION for this role, not EXISTS.
    const hasLogin = await post({ email: 'vi2@test', staff_id: 1 });
    expect(hasLogin.status).toBe(400);
    const hasLoginError = await errorOf(hasLogin);
    expect(hasLoginError.code).toBe('VALIDATION');
    expect(hasLoginError.fields).toHaveProperty('staff_id');

    // No staff row of pulikkal.
    const unknown = await post({ email: 'vi3@test', staff_id: 999 });
    expect(unknown.status).toBe(400);
    expect((await errorOf(unknown)).code).toBe('VALIDATION');

    const usersLeft = await env.DB_CENTRAL.prepare(
      "SELECT COUNT(*) AS c FROM users WHERE email IN ('vi1@test', 'vi2@test', 'vi3@test')",
    ).first<{ c: number }>();
    expect(usersLeft?.c).toBe(0);

    // Suresh's staff row: active, no login. It need not be an instructor, and may be one.
    const ok = await post({ email: 'vi4@test', staff_id: 2 });
    expect(ok.status).toBe(200);
    const created = (await ok.json()) as { id: number; role: string; branch_slug: string; staff_id: number };
    expect(created).toMatchObject({ role: 'vehicle_incharge', branch_slug: 'pulikkal', staff_id: 2 });
    const suresh = await env.DB_BRANCH_PULIKKAL.prepare('SELECT user_id FROM staff WHERE id = 2').first<{
      user_id: number | null;
    }>();
    expect(suresh?.user_id).toBe(created.id);

    // The new user signs in and is a Vehicle In-charge with no instructor switches.
    const session = await signInAs('vi4@test', 'web');
    const me = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(session) });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({
      user: { role: 'vehicle_incharge', staff_id: 2 },
      instructor: null,
    });

    // staff.a@test changed to the role with no staff_id: the link of the old role is not carried over.
    const change = await SELF.fetch('http://example.com/api/admin/users/2', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'vehicle_incharge' }),
    });
    expect(change.status).toBe(400);
    expect((await errorOf(change)).code).toBe('VALIDATION');
    const priya = await env.DB_CENTRAL.prepare('SELECT role FROM users WHERE id = 2').first<{ role: string }>();
    expect(priya?.role).toBe('staff');

    // A change of name keeps the link of a Vehicle In-charge.
    const rename = await SELF.fetch(`http://example.com/api/admin/users/${created.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Suresh' }),
    });
    expect(rename.status).toBe(200);
    expect(await rename.json()).toMatchObject({ name: 'Suresh', role: 'vehicle_incharge', staff_id: 2 });

    // Changed to Branch Staff in the same branch: the login keeps its staff record (D-149).
    const demote = await SELF.fetch(`http://example.com/api/admin/users/${created.id}`, {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role: 'staff' }),
    });
    expect(demote.status).toBe(200);
    expect(await demote.json()).toMatchObject({ role: 'staff', staff_id: 2 });
    const kept = await env.DB_BRANCH_PULIKKAL.prepare('SELECT user_id FROM staff WHERE id = 2').first<{
      user_id: number | null;
    }>();
    expect(kept?.user_id).toBe(created.id);

    // Direct SQL: users.role names the role and needs its staff link; audit_log.actor_role names it.
    await expect(
      env.DB_CENTRAL.prepare(
        `INSERT INTO users (email, name, role, branch_id, staff_id, active, created_at)
         VALUES ('vi-sql@test', 'No Link', 'vehicle_incharge', 1, NULL, 1, '2026-12-20T04:30:00Z')`,
      ).run(),
    ).rejects.toThrow();
    await expect(
      env.DB_CENTRAL.prepare(
        `INSERT INTO users (email, name, role, branch_id, staff_id, active, created_at)
         VALUES ('vi-sql2@test', 'Bad Role', 'driver', 1, 2, 1, '2026-12-20T04:30:00Z')`,
      ).run(),
    ).rejects.toThrow();
    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, summary)
       VALUES ('2026-12-20T04:30:00Z', 7, 'Ravi', 'vehicle_incharge', 'vehicle_log.create', 'vehicle_logs', 'Vehicle log entry')`,
    ).run();
    expect(audit.success).toBe(true);
  });

  it('EP-ADM-06 checks the staff link only when it changes: a login is never stuck behind an inactive staff record', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');
    const patch = (id: number, body: Record<string, unknown>) =>
      SELF.fetch(`http://example.com/api/admin/users/${id}`, {
        method: 'PATCH',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });

    // Moved to the other branch with no staff_id: the old id belongs to another branch, so it is not carried over.
    const moved = await patch(7, { branch_id: 2 });
    expect(moved.status).toBe(400);
    const stillThere = await env.DB_CENTRAL.prepare('SELECT branch_id, staff_id FROM users WHERE id = 7').first();
    expect(stillThere).toEqual({ branch_id: 1, staff_id: 4 });

    // Ravi leaves: his staff record is made inactive. His login can still be renamed and switched off.
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE staff SET active = 0 WHERE id = 4').run();
    const rename = await patch(7, { name: 'Ravi K' });
    expect(rename.status).toBe(200);
    const off = await patch(7, { active: false });
    expect(off.status).toBe(200);
    expect(await off.json()).toMatchObject({ active: false, role: 'vehicle_incharge', staff_id: 4 });
  });

  it('T-ROLE-22 never carries any staff_id across a branch move without a new branch staff_id, while keeping it on same-branch edits', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');
    const patch = (id: number, body: Record<string, unknown>) =>
      SELF.fetch(`http://example.com/api/admin/users/${id}`, {
        method: 'PATCH',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });

    const instRow = await env.DB_CENTRAL.prepare(
      "SELECT id, branch_id, staff_id FROM users WHERE email = 'instructor.a@test'",
    ).first<{ id: number; branch_id: number; staff_id: number }>();
    expect(instRow).toBeTruthy();

    // Same-branch rename keeps existing staff_id.
    const sameBranchRename = await patch(instRow!.id, { name: 'Arun Updated' });
    expect(sameBranchRename.status).toBe(200);
    expect(await sameBranchRename.json()).toMatchObject({
      name: 'Arun Updated',
      role: 'instructor',
      branch_slug: 'pulikkal',
      staff_id: instRow!.staff_id,
    });

    // Moving instructor to branch2 without staff_id is refused with 400 VALIDATION on fields.staff_id.
    const movedInstNoStaff = await patch(instRow!.id, { branch_id: 2 });
    expect(movedInstNoStaff.status).toBe(400);
    expect(await movedInstNoStaff.json()).toMatchObject({
      error: {
        code: 'VALIDATION',
        fields: { staff_id: expect.any(String) },
      },
    });

    // Moving vehicle_incharge to branch2 without staff_id is also refused on fields.staff_id.
    const viRow = await env.DB_CENTRAL.prepare(
      "SELECT id FROM users WHERE email = 'vehicle.a@test'",
    ).first<{ id: number }>();
    const movedViNoStaff = await patch(viRow!.id, { branch_id: 2 });
    expect(movedViNoStaff.status).toBe(400);
    expect(await movedViNoStaff.json()).toMatchObject({
      error: {
        code: 'VALIDATION',
        fields: { staff_id: expect.any(String) },
      },
    });

    // Moving instructor to branch2 with a staff_id of branch2 succeeds and rebinds staff.user_id cleanly.
    const movedInstOk = await patch(instRow!.id, { branch_id: 2, staff_id: 2 });
    expect(movedInstOk.status).toBe(200);
    expect(await movedInstOk.json()).toMatchObject({
      role: 'instructor',
      branch_slug: 'branch2',
      staff_id: 2,
    });
    const oldStaff = await env.DB_BRANCH_PULIKKAL.prepare('SELECT user_id FROM staff WHERE id = ?1')
      .bind(instRow!.staff_id)
      .first<{ user_id: number | null }>();
    expect(oldStaff?.user_id).toBeNull();
    const newStaff = await env.DB_BRANCH_BRANCH2.prepare('SELECT user_id FROM staff WHERE id = 2')
      .first<{ user_id: number | null }>();
    expect(newStaff?.user_id).toBe(instRow!.id);
  });
});
