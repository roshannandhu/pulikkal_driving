import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Vehicle Log (EP-VEH-01..04 · T-VEH-02..08, T-ROLE-19, T-ROLE-21, T-ISO-11)', () => {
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

  it('T-VEH-07, T-VEH-08, T-ROLE-19, T-ROLE-21, T-ISO-11: lists entries, own-only scope, vehicle picker and role/branch guards', async () => {
    const ravi = await signInAs('vehicle.a@test');
    const staffA = await signInAs('staff.a@test');
    const staffB = await signInAs('staff.b@test');
    const instA = await signInAs('instructor.a@test');

    // T-VEH-07: Staff EP-VEH-02 for December
    const staffListRes = await SELF.fetch(
      'http://example.com/api/vehicle-log?from=2026-12-01&to=2026-12-31',
      { headers: authHeaders(staffA) },
    );
    expect(staffListRes.status).toBe(200);
    const staffList = (await staffListRes.json()) as {
      items: { id: number; voided_at: string | null }[];
      totals: {
        entries: number;
        km: number;
        fuel_paise: number;
        litres_milli: number;
        other_paise: number;
        total_paise: number;
        cost_per_km_paise: number | null;
      };
      by_vehicle: { vehicle: { vehicle_no: string }; total_paise: number }[] | null;
      by_driver: { driver: { name: string }; total_paise: number }[] | null;
    };
    expect(staffList.items).toHaveLength(7); // excludes voided L03
    expect(staffList.totals).toEqual({
      entries: 7,
      km: 300,
      fuel_paise: 385000,
      litres_milli: 40500,
      other_paise: 35000,
      total_paise: 420000,
      cost_per_km_paise: 1400,
    });
    expect(staffList.by_vehicle).toHaveLength(2);
    expect(staffList.by_driver).toHaveLength(2);

    // voided=all includes L03 with same totals
    const allRes = await SELF.fetch(
      'http://example.com/api/vehicle-log?from=2026-12-01&to=2026-12-31&voided=all',
      { headers: authHeaders(staffA) },
    );
    const allBody = (await allRes.json()) as typeof staffList;
    expect(allBody.items).toHaveLength(8);
    expect(allBody.totals).toEqual(staffList.totals);

    // filter by KL10CD5678 -> L08 only
    const boleroRes = await SELF.fetch(
      'http://example.com/api/vehicle-log?from=2026-12-01&to=2026-12-31&vehicle_no=KL10CD5678',
      { headers: authHeaders(staffA) },
    );
    const boleroBody = (await boleroRes.json()) as typeof staffList;
    expect(boleroBody.items).toHaveLength(1);
    expect(boleroBody.totals.km).toBe(60);
    expect(boleroBody.totals.cost_per_km_paise).toBe(3000);

    // EP-VEH-01 lists active vehicles with last_end_km
    const pickerRes = await SELF.fetch('http://example.com/api/vehicle-log/vehicles', {
      headers: authHeaders(staffA),
    });
    expect(pickerRes.status).toBe(200);
    const picker = (await pickerRes.json()) as {
      items: { vehicle_no: string; last_end_km: number | null; last_date: string | null }[];
    };
    expect(picker.items.map((v) => v.vehicle_no)).toEqual(['KL10AB1234', 'KL10CD5678']);
    expect(picker.items[0].last_end_km).toBe(45280);
    expect(picker.items[1].last_end_km).toBe(82060);

    // T-ROLE-19: Ravi sees only his own entries even with driver_staff_id=2, breakdowns are null
    const raviRes = await SELF.fetch(
      'http://example.com/api/vehicle-log?from=2026-12-01&to=2026-12-31&driver_staff_id=2',
      { headers: authHeaders(ravi) },
    );
    expect(raviRes.status).toBe(200);
    const raviBody = (await raviRes.json()) as typeof staffList;
    expect(raviBody.items.map((l) => l.id)).toEqual([7, 6, 5, 4, 2, 1]);
    expect(raviBody.totals.km).toBe(240);
    expect(raviBody.totals.total_paise).toBe(240000);
    expect(raviBody.by_vehicle).toBeNull();
    expect(raviBody.by_driver).toBeNull();

    // T-ROLE-21: Role boundaries
    for (const [sess, method, path] of [
      [instA, 'GET', '/api/vehicle-log/vehicles'],
      [instA, 'GET', '/api/vehicle-log'],
      [instA, 'POST', '/api/vehicle-log'],
      [instA, 'POST', '/api/vehicle-log/7/void'],
      [instA, 'GET', '/api/jobs'],
      [staffA, 'POST', '/api/vehicle-log'],
      [ravi, 'POST', '/api/vehicle-log/7/void'],
      [ravi, 'GET', '/api/jobs'],
    ] as const) {
      const r = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: authHeaders(sess, {
          ...(method !== 'GET' ? { 'Content-Type': 'application/json', 'Idempotency-Key': `r21-${method}-${path}` } : {}),
        }),
        body: method === 'GET' ? undefined : JSON.stringify({}),
      });
      expect(r.status, `${method} ${path}`).toBe(403);
    }

    // T-ISO-11: vehicle.a@test with X-Branch: branch2 gets 403 BRANCH_FORBIDDEN; staff.b gets empty lists
    for (const [method, path] of [
      ['GET', '/api/vehicle-log/vehicles'],
      ['GET', '/api/vehicle-log'],
      ['POST', '/api/vehicle-log'],
    ] as const) {
      const res = await SELF.fetch(`http://example.com${path}`, {
        method,
        headers: authHeaders(ravi, {
          'X-Branch': 'branch2',
          ...(method !== 'GET' ? { 'Content-Type': 'application/json', 'Idempotency-Key': `iso11-${path}` } : {}),
        }),
        body: method === 'GET' ? undefined : JSON.stringify({}),
      });
      expect(res.status).toBe(403);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
        'BRANCH_FORBIDDEN',
      );
    }

    const staffBLogs = (await (
      await SELF.fetch('http://example.com/api/vehicle-log', { headers: authHeaders(staffB) })
    ).json()) as { items: unknown[]; totals: { total_paise: number } };
    expect(staffBLogs.items).toEqual([]);
    expect(staffBLogs.totals.total_paise).toBe(0);

    const staffBJobs = (await (
      await SELF.fetch('http://example.com/api/jobs', { headers: authHeaders(staffB) })
    ).json()) as { items: unknown[]; totals: { agreed_paise: number; paid_paise: number } };
    expect(staffBJobs.items).toEqual([]);
    expect(staffBJobs.totals.agreed_paise).toBe(0);
    expect(staffBJobs.totals.paid_paise).toBe(0);

    // T-VEH-08: dashboard expense breakdown & petrol report consistency on seed
    const dash = (await (
      await SELF.fetch('http://example.com/api/dashboard?month=2026-12', {
        headers: authHeaders(staffA),
      })
    ).json()) as {
      month: { expenses_paise: number };
      expense_breakdown: { category: string; amount_paise: number }[];
    };
    expect(dash.month.expenses_paise).toBe(420000);
    expect(dash.expense_breakdown).toEqual([
      { category: 'Petrol', amount_paise: 385000 },
      { category: 'Vehicle maintenance', amount_paise: 35000 },
    ]);

    const petrolRep = (await (
      await SELF.fetch('http://example.com/api/reports/petrol?from=2026-12-01&to=2026-12-31', {
        headers: authHeaders(staffA),
      })
    ).json()) as {
      rows: { vehicle_no: string; entries: number; litres: number; amount_paise: number; distance_km: number | null }[];
    };
    expect(petrolRep.rows).toEqual([
      {
        vehicle_no: 'KL10AB1234',
        entries: 2,
        litres: 20.5,
        amount_paise: 205000,
        distance_km: 120,
        cost_per_km_paise: 1708,
      },
      {
        vehicle_no: 'KL10CD5678',
        entries: 1,
        litres: 20,
        amount_paise: 180000,
        distance_km: null,
        cost_per_km_paise: null,
      },
    ]);
  });

  it('T-VEH-02..06: logs entry + linked rows in one batch, idempotency, uniqueness, start_km mismatch and void', async () => {
    const ravi = await signInAs('vehicle.a@test');
    const staffA = await signInAs('staff.a@test');

    const outboxBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM wa_outbox',
    ).first<{ c: number }>();

    // T-VEH-03: Validation failures
    const invalidPayloads = [
      { log_date: '2026-12-18', vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45300 },
      { log_date: '2026-12-21', vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45300 },
      { log_date: '2026-12-20', vehicle_no: 'KL10EF9012', start_km: 100, end_km: 120 },
      { log_date: '2026-12-20', vehicle_no: 'KL10ZZ9999', start_km: 100, end_km: 120 },
      { log_date: '2026-12-20', vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45200 },
      {
        log_date: '2026-12-20',
        vehicle_no: 'KL10AB1234',
        start_km: 45280,
        end_km: 45300,
        fuel: { amount_paise: 100000, method: 'cash' },
      },
      {
        log_date: '2026-12-20',
        vehicle_no: 'KL10AB1234',
        start_km: 45280,
        end_km: 45300,
        other_expenses: [{ amount_paise: 15000, note: '', method: 'cash' }],
      },
      {
        log_date: '2026-12-20',
        vehicle_no: 'KL10AB1234',
        start_km: 45280,
        end_km: 45300,
        other_expenses: Array.from({ length: 11 }, (_, i) => ({
          amount_paise: 1000,
          note: `Exp ${i}`,
          method: 'cash',
        })),
      },
    ];
    for (let i = 0; i < invalidPayloads.length; i += 1) {
      const r = await SELF.fetch('http://example.com/api/vehicle-log', {
        method: 'POST',
        headers: authHeaders(ravi, {
          'Content-Type': 'application/json',
          'Idempotency-Key': `veh-03-${i}`,
        }),
        body: JSON.stringify(invalidPayloads[i]),
      });
      expect(r.status, `invalid payload #${i}`).toBe(400);
    }

    // T-VEH-05: START_KM_MISMATCH
    const mismatchRes = await SELF.fetch('http://example.com/api/vehicle-log', {
      method: 'POST',
      headers: authHeaders(ravi, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'veh-05-mismatch',
      }),
      body: JSON.stringify({
        log_date: '2026-12-20',
        vehicle_no: 'KL10AB1234',
        start_km: 45300,
        end_km: 45330,
      }),
    });
    expect(mismatchRes.status).toBe(409);
    const mismatchBody = (await mismatchRes.json()) as {
      error: { confirm: { code: string; data: { last_end_km: number; last_date: string } }[] };
    };
    expect(mismatchBody.error.confirm[0].code).toBe('START_KM_MISMATCH');
    expect(mismatchBody.error.confirm[0].data).toEqual({
      last_end_km: 45280,
      last_date: '2026-12-19',
    });

    // T-VEH-02: Create entry with matching start_km + fuel + expense, test idempotent replay
    const payload = {
      log_date: '2026-12-20',
      vehicle_no: 'KL10AB1234',
      start_km: 45280,
      end_km: 45330,
      fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' },
      other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
    };
    const createRes = await SELF.fetch('http://example.com/api/vehicle-log', {
      method: 'POST',
      headers: authHeaders(ravi, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'veh-02-create',
      }),
      body: JSON.stringify(payload),
    });
    expect(createRes.status).toBe(200);
    const created = ((await createRes.json()) as { log: { id: number; total_paise: number; km: number } }).log;
    expect(created.km).toBe(50);
    expect(created.total_paise).toBe(115000);

    const replayRes = await SELF.fetch('http://example.com/api/vehicle-log', {
      method: 'POST',
      headers: authHeaders(ravi, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'veh-02-create',
      }),
      body: JSON.stringify(payload),
    });
    expect(replayRes.status).toBe(200);
    expect(replayRes.headers.get('Idempotent-Replay')).toBe('true');

    // Dashboard expenses jumped 4200 -> 5350 at once, no wa_outbox row
    const dashAfter = (await (
      await SELF.fetch('http://example.com/api/dashboard?month=2026-12', {
        headers: authHeaders(staffA),
      })
    ).json()) as { month: { expenses_paise: number } };
    expect(dashAfter.month.expenses_paise).toBe(535000);

    const outboxAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM wa_outbox',
    ).first<{ c: number }>();
    expect(outboxAfter?.c).toBe(outboxBefore?.c);

    // T-VEH-04: Duplicate entry for yesterday's L07 and L08 -> VEHICLE_LOG_EXISTS
    for (const vNo of ['KL10AB1234', 'KL10CD5678']) {
      const dup = await SELF.fetch('http://example.com/api/vehicle-log', {
        method: 'POST',
        headers: authHeaders(ravi, {
          'Content-Type': 'application/json',
          'Idempotency-Key': `veh-04-${vNo}`,
        }),
        body: JSON.stringify({
          log_date: '2026-12-19',
          vehicle_no: vNo,
          start_km: 100,
          end_km: 110,
        }),
      });
      expect(dup.status).toBe(409);
      expect(((await dup.json()) as { error: { code: string } }).error.code).toBe(
        'VEHICLE_LOG_EXISTS',
      );
    }

    // T-VEH-06: Void short reason -> 400; good reason -> cancels entry & linked txns, expenses drop back to 4200
    expect(
      (
        await SELF.fetch(`http://example.com/api/vehicle-log/${created.id}/void`, {
          method: 'POST',
          headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'abc' }),
        })
      ).status,
    ).toBe(400);

    const voidOk = await SELF.fetch(`http://example.com/api/vehicle-log/${created.id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Wrong entry date' }),
    });
    expect(voidOk.status).toBe(200);

    const voidAgain = await SELF.fetch(`http://example.com/api/vehicle-log/${created.id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Wrong entry date' }),
    });
    expect(voidAgain.status).toBe(409);
    expect(((await voidAgain.json()) as { error: { code: string } }).error.code).toBe(
      'ALREADY_VOIDED',
    );

    const dashRestored = (await (
      await SELF.fetch('http://example.com/api/dashboard?month=2026-12', {
        headers: authHeaders(staffA),
      })
    ).json()) as { month: { expenses_paise: number } };
    expect(dashRestored.month.expenses_paise).toBe(420000);
  });
});
