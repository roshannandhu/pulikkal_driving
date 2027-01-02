import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

type Session = Awaited<ReturnType<typeof signInAs>>;

function send(session: Session, method: 'POST' | 'PATCH', path: string, body: unknown) {
  return SELF.fetch(`http://example.com${path}`, {
    method,
    headers: authHeaders(session, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
}

async function staffRow(db: D1Database, id: number) {
  return db
    .prepare(
      `SELECT name, designation, is_instructor, monthly_salary_paise, join_date, user_id, active,
              can_collect_fees, can_add_extra_classes, can_add_learning_licence, can_add_learning, can_add_licence_only
         FROM staff WHERE id = ?1`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
}

const count = async (db: D1Database, table: string) =>
  (await db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).first<{ c: number }>())?.c ?? 0;

describe('A login for a branch puts the person on Staff and salary (D-149: T-ROLE-27, T-ROLE-28)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });
  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
  });
  afterAll(() => {
    resetTestClock();
  });

  it('T-ROLE-27 EP-ADM-05 makes a staff record for each branch role, or links a picked one', async () => {
    const owner = await signInAs('owner@test');
    const plk = env.DB_BRANCH_PULIKKAL;

    const cases = [
      {
        email: 'anjali@test',
        name: 'Anjali',
        role: 'staff',
        salary: 1500000,
        designation: 'Office staff',
        instructor: 0,
      },
      {
        email: 'biju@test',
        name: 'Biju',
        role: 'instructor',
        salary: undefined,
        designation: 'Instructor',
        instructor: 1,
      },
      {
        email: 'chandran@test',
        name: 'Chandran',
        role: 'vehicle_incharge',
        salary: undefined,
        designation: 'Vehicle in-charge',
        instructor: 0,
      },
    ] as const;
    for (const c of cases) {
      const res = await send(owner, 'POST', '/api/admin/users', {
        email: c.email,
        name: c.name,
        role: c.role,
        branch_id: 1,
        phone: '98470 55501',
        ...(c.salary !== undefined ? { monthly_salary_paise: c.salary } : {}),
      });
      expect(res.status).toBe(200);
      const user = (await res.json()) as { id: number; staff_id: number };
      expect(await staffRow(plk, user.staff_id)).toEqual({
        name: c.name,
        designation: c.designation,
        is_instructor: c.instructor,
        monthly_salary_paise: c.salary ?? 0,
        join_date: '2026-12-20',
        user_id: user.id,
        active: 1,
        can_collect_fees: 1,
        can_add_extra_classes: 0,
        can_add_learning_licence: 1,
        can_add_learning: 1,
        can_add_licence_only: 1,
      });
      const audit = await plk
        .prepare(
          "SELECT actor_name FROM audit_log WHERE action = 'staff.create' AND entity_id = ?1",
        )
        .bind(user.staff_id)
        .first<{ actor_name: string }>();
      expect(audit?.actor_name).toBe('Owner');
    }

    // A picked record with no login (Suresh) is linked, for office staff too.
    const picked = await send(owner, 'POST', '/api/admin/users', {
      email: 'suresh@test',
      name: 'Suresh',
      role: 'staff',
      branch_id: 1,
      staff_id: 2,
    });
    expect(picked.status).toBe(200);
    const pickedUser = (await picked.json()) as { id: number; staff_id: number };
    expect(pickedUser.staff_id).toBe(2);
    expect((await staffRow(plk, 2))?.user_id).toBe(pickedUser.id);

    const staffBefore = await count(plk, 'staff');
    const usersBefore = await count(env.DB_CENTRAL, 'users');
    for (const [body, field] of [
      [{}, 'staff_id'],
      [{ staff_id: 1, phone: '9847055502' }, 'staff_id'],
      [{ phone: '12345' + '67890' + '1' }, 'phone'],
    ] as const) {
      const res = await send(owner, 'POST', '/api/admin/users', {
        email: 'refused@test',
        name: 'Refused',
        role: 'staff',
        branch_id: 1,
        ...body,
      });
      expect(res.status).toBe(400);
      const err = (await res.json()) as {
        error: { code: string; fields?: Record<string, string> };
      };
      expect(err.error.code).toBe('VALIDATION');
      expect(err.error.fields).toHaveProperty(field);
    }
    expect(await count(plk, 'staff')).toBe(staffBefore);
    expect(await count(env.DB_CENTRAL, 'users')).toBe(usersBefore);
  });

  it('T-ROLE-28 EP-ADM-06 keeps, links, makes and frees staff records', async () => {
    const owner = await signInAs('owner@test');
    const plk = env.DB_BRANCH_PULIKKAL;
    const b2 = env.DB_BRANCH_BRANCH2;

    // An office-staff login from before D-149 (no record) is renamed without one, then linked to Suresh.
    const renamed = await send(owner, 'PATCH', '/api/admin/users/6', { name: 'Inactive Renamed' });
    expect(renamed.status).toBe(200);
    expect(((await renamed.json()) as { staff_id: number | null }).staff_id).toBeNull();
    const linked = await send(owner, 'PATCH', '/api/admin/users/6', { staff_id: 2 });
    expect(linked.status).toBe(200);
    expect(((await linked.json()) as { staff_id: number }).staff_id).toBe(2);
    expect((await staffRow(plk, 2))?.user_id).toBe(6);

    // staff.a@test (linked to Priya's row 3) moves to branch2 with a new record there.
    const moved = await send(owner, 'PATCH', '/api/admin/users/2', {
      branch_id: 2,
      phone: '9847055503',
    });
    expect(moved.status).toBe(200);
    const movedUser = (await moved.json()) as { staff_id: number };
    expect(await staffRow(b2, movedUser.staff_id)).toMatchObject({
      name: 'Priya',
      designation: 'Office staff',
      user_id: 2,
    });
    expect((await staffRow(plk, 3))?.user_id).toBeNull();

    // An instructor made office staff keeps the record (same branch).
    const demoted = await send(owner, 'PATCH', '/api/admin/users/3', { role: 'staff' });
    expect(demoted.status).toBe(200);
    expect(((await demoted.json()) as { staff_id: number }).staff_id).toBe(1);
    expect((await staffRow(plk, 1))?.user_id).toBe(3);
  });
});
