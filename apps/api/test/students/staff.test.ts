import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 2 Staff (EP-STF-01..04 · T-SAL-08, T-ROLE-03, T-ROLE-11)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-SAL-08 & T-ROLE-11 handle staff creation, phone cleaning, assignment counts, login info, and permission roles', async () => {
    const staff = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');
    const instructor = await signInAs('instructor.a@test');

    // T-ROLE-03: instructor cannot list staff
    const instList = await SELF.fetch('http://example.com/api/staff', {
      headers: authHeaders(instructor),
    });
    expect(instList.status).toBe(403);

    // Add staff with 0-prefixed phone -> stored cleanly
    const createRes = await SELF.fetch('http://example.com/api/staff', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name: 'Kiran Staff',
        phone: '09847011299',
        designation: 'Instructor',
        is_instructor: true,
        monthly_salary_paise: 1700000,
      }),
    });
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as {
      id: number;
      phone: string;
      permissions: { collect_fees: boolean; add_extra_classes: boolean; add_students: string[] };
    };
    expect(created.phone).toBe('9847011299');
    // T-ROLE-26 (D-136): a new instructor may take fees and add the three types; extra classes stay off.
    expect(created.permissions).toEqual({
      collect_fees: true,
      add_extra_classes: false,
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });

    // T-SAL-08 (D-136): the list items carry no "students assigned".
    const listRes = await SELF.fetch('http://example.com/api/staff?active=1&instructors=1', {
      headers: authHeaders(staff),
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { items: Record<string, unknown>[] };
    const arun = listBody.items.find((x) => x.id === 1);
    expect(arun).toBeDefined();
    expect(arun).not.toHaveProperty('students_assigned');

    // Staff detail shows login email for Arun and null for Suresh
    const arunDetailRes = await SELF.fetch('http://example.com/api/staff/1', {
      headers: authHeaders(staff),
    });
    expect(arunDetailRes.status).toBe(200);
    const arunDetail = (await arunDetailRes.json()) as {
      staff: { id: number };
      login: { email: string; role: string; active: boolean } | null;
    };
    expect(arunDetail.login).toEqual({
      email: 'instructor.a@test',
      role: 'instructor',
      active: true,
    });

    const sureshDetailRes = await SELF.fetch('http://example.com/api/staff/2', {
      headers: authHeaders(staff),
    });
    const sureshDetail = (await sureshDetailRes.json()) as { login: unknown };
    expect(sureshDetail.login).toBeNull();

    // T-ROLE-11: Branch staff cannot update permissions; only Super Admin can
    const staffPermRes = await SELF.fetch('http://example.com/api/staff/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        permissions: { collect_fees: true },
      }),
    });
    expect(staffPermRes.status).toBe(403);

    const ownerPermRes = await SELF.fetch('http://example.com/api/staff/2', {
      method: 'PATCH',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        permissions: { collect_fees: true, add_students: ['learning_licence'] },
      }),
    });
    expect(ownerPermRes.status).toBe(200);
    const permUpdated = (await ownerPermRes.json()) as {
      permissions: { collect_fees: boolean; add_students: string[] };
    };
    expect(permUpdated.permissions.collect_fees).toBe(true);
    expect(permUpdated.permissions.add_students).toEqual(['learning_licence']);

    const permAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action FROM audit_log WHERE action = 'staff.permissions' AND entity_id = 2 ORDER BY id DESC LIMIT 1",
    ).first<{ action: string }>();
    expect(permAudit?.action).toBe('staff.permissions');

    // Revert Suresh permissions back so seed state stays consistent
    await SELF.fetch('http://example.com/api/staff/2', {
      method: 'PATCH',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        permissions: { collect_fees: false, add_students: [] },
      }),
    });
  });
});
