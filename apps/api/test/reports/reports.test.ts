import { REPORT_KINDS } from '@pulikkal/shared/schemas/reports';
import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Reports (EP-REP-01 · T-DSH-09, T-REP-01..07)', () => {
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

  it('T-DSH-09 & T-REP-01..07: generates all 15 report kinds, matches seed figures, enforces role and branch isolation', async () => {
    const staffA = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');
    const instructor = await signInAs('instructor.a@test');
    const incharge = await signInAs('vehicle.a@test');

    // T-DSH-09 & T-REP-06: All 15 kinds over a whole year work without pagination or range cap
    for (const kind of REPORT_KINDS) {
      const qs = kind === 'dues' ? '' : '?from=2026-01-01&to=2026-12-31';
      const r = await SELF.fetch(`http://example.com/api/reports/${kind}${qs}`, {
        headers: authHeaders(staffA),
      });
      expect(r.status, `report ${kind}`).toBe(200);
      const body = (await r.json()) as {
        columns: unknown[];
        rows: unknown[];
        totals: Record<string, unknown> | null;
      };
      expect(body.columns.length).toBeGreaterThan(0);
      expect(Array.isArray(body.rows)).toBe(true);
    }

    // Roles: instructor & vehicle_incharge get 403 on all 4 new kinds; owner gets 200
    for (const kind of ['other-income', 'vehicle-log', 'driver-expense', 'paperwork'] as const) {
      for (const s of [instructor, incharge]) {
        const res = await SELF.fetch(
          `http://example.com/api/reports/${kind}?from=2026-12-01&to=2026-12-31`,
          { headers: authHeaders(s) },
        );
        expect(res.status).toBe(403);
      }
      const ownerRes = await SELF.fetch(
        `http://example.com/api/reports/${kind}?from=2026-12-01&to=2026-12-31`,
        { headers: authHeaders(owner, { 'X-Branch': 'pulikkal' }) },
      );
      expect(ownerRes.status).toBe(200);

      // T-REP-07: staff.a with X-Branch: branch2 gets 403 BRANCH_FORBIDDEN; owner with branch2 gets empty branch2 rows
      const staffCross = await SELF.fetch(
        `http://example.com/api/reports/${kind}?from=2026-12-01&to=2026-12-31`,
        { headers: authHeaders(staffA, { 'X-Branch': 'branch2' }) },
      );
      expect(staffCross.status).toBe(403);

      const ownerB2 = (await (
        await SELF.fetch(
          `http://example.com/api/reports/${kind}?from=2026-12-01&to=2026-12-31`,
          { headers: authHeaders(owner, { 'X-Branch': 'branch2' }) },
        )
      ).json()) as { rows: unknown[] };
      expect(ownerB2.rows).toEqual([]);
    }

    // T-REP-01: other-income seed check (5 rows, 280000, J02..J06 customers)
    const oi = (await (
      await SELF.fetch(
        'http://example.com/api/reports/other-income?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as {
      rows: { job: string | null; amount_paise: number }[];
      totals: { amount_paise: number };
    };
    expect(oi.rows).toHaveLength(5);
    expect(oi.totals.amount_paise).toBe(280000);
    expect(oi.rows.every((r) => typeof r.job === 'string' && r.job.length > 0)).toBe(true);

    // T-REP-02: vehicle-log report (7 rows, totals match EP-VEH-02, filters 1 and 6 rows)
    const vl = (await (
      await SELF.fetch(
        'http://example.com/api/reports/vehicle-log?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as {
      rows: unknown[];
      totals: {
        km: number;
        fuel_paise: number;
        litres: number;
        other_paise: number;
        total_paise: number;
        cost_per_km_paise: number;
        start_km: null;
        end_km: null;
      };
    };
    expect(vl.rows).toHaveLength(7);
    expect(vl.totals).toMatchObject({
      start_km: null,
      end_km: null,
      km: 300,
      fuel_paise: 385000,
      litres: 40.5,
      other_paise: 35000,
      total_paise: 420000,
      cost_per_km_paise: 1400,
    });

    const vlBolero = (await (
      await SELF.fetch(
        'http://example.com/api/reports/vehicle-log?from=2026-12-01&to=2026-12-31&vehicle_no=KL10CD5678',
        { headers: authHeaders(staffA) },
      )
    ).json()) as { rows: unknown[] };
    expect(vlBolero.rows).toHaveLength(1);

    const vlRavi = (await (
      await SELF.fetch(
        'http://example.com/api/reports/vehicle-log?from=2026-12-01&to=2026-12-31&staff_id=4',
        { headers: authHeaders(staffA) },
      )
    ).json()) as { rows: unknown[] };
    expect(vlRavi.rows).toHaveLength(6);

    // T-REP-03: driver-expense report (Ravi KL10AB1234, Suresh KL10CD5678)
    const de = (await (
      await SELF.fetch(
        'http://example.com/api/reports/driver-expense?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as {
      rows: { driver: string; vehicle: string; entries: number; total_paise: number }[];
      totals: { entries: number; km: number; total_paise: number; cost_per_km_paise: number };
    };
    expect(de.rows).toHaveLength(2);
    expect(de.rows[0]).toMatchObject({
      driver: 'Ravi',
      vehicle: 'KL10AB1234',
      entries: 6,
      total_paise: 240000,
    });
    expect(de.rows[1]).toMatchObject({
      driver: 'Suresh',
      vehicle: 'KL10CD5678',
      entries: 1,
      total_paise: 180000,
    });
    expect(de.totals).toMatchObject({
      entries: 7,
      km: 300,
      total_paise: 420000,
      cost_per_km_paise: 1400,
    });

    // T-REP-04: paperwork report (6 rows, J05 agreed=0 & balance=0, totals 4800/2800/2200)
    const pw = (await (
      await SELF.fetch(
        'http://example.com/api/reports/paperwork?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as {
      rows: { customer: string; status: string; agreed_paise: number; balance_paise: number }[];
      totals: { agreed_paise: number; paid_paise: number; balance_paise: number };
    };
    expect(pw.rows).toHaveLength(6);
    const j05 = pw.rows.find((r) => r.customer === 'Hari Das')!;
    expect(j05.status).toBe('Cancelled');
    expect(j05.agreed_paise).toBe(0);
    expect(j05.balance_paise).toBe(0);
    expect(pw.totals).toMatchObject({
      agreed_paise: 480000,
      paid_paise: 280000,
      balance_paise: 220000,
    });

    const pwEmpty = (await (
      await SELF.fetch(
        'http://example.com/api/reports/paperwork?from=2026-01-01&to=2026-01-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as {
      rows: unknown[];
      totals: { agreed_paise: number; paid_paise: number; balance_paise: number };
    };
    expect(pwEmpty.rows).toEqual([]);
    expect(pwEmpty.totals).toMatchObject({
      agreed_paise: 0,
      paid_paise: 0,
      balance_paise: 0,
    });

    // T-REP-05: expenses & petrol match dashboard
    const expRep = (await (
      await SELF.fetch(
        'http://example.com/api/reports/expenses?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staffA) },
      )
    ).json()) as { totals: { amount_paise: number } };
    expect(expRep.totals.amount_paise).toBe(420000);
  });
});
