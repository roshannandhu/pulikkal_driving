import { beforeEach, describe, expect, it } from 'vitest';
import type { EpRep01Response } from '@pulikkal/shared';
import { controls } from '../controls';
import { handle } from '../handle';
import { setStoreClock } from '../store';

// Stage F24-S02 (D-111): the four report kinds added to EP-REP-01. T-REP-01 to T-REP-07 as far as the
// mock can prove them (docs/13).

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' };
const YEAR = { from: '2026-01-01', to: '2026-12-31' };
const KINDS = ['other-income', 'vehicle-log', 'driver-expense', 'paperwork'];

const as = (email: string, branch = 'pulikkal') => ({ Authorization: `Bearer mock.${email}`, 'X-Branch': branch });
const STAFF = as('staff.a@test');

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

async function report(kind: string, query: Record<string, string> = DECEMBER, headers = STAFF) {
  return handle({ method: 'GET', path: `/api/reports/${kind}`, query, headers });
}
const body = (res: { body?: unknown }) => res.body as EpRep01Response;
const sumOf = (r: EpRep01Response, key: string) => r.rows.reduce((s, row) => s + Number(row[key] ?? 0), 0);

describe('report kinds of D-111 (F24-S02)', () => {
  it('T-REP-01 other-income: 5 rows, 2,800, paperwork payments included, filter by category', async () => {
    const r = body(await report('other-income'));
    expect(r.columns.map((c) => c.label)).toEqual([
      'Date', 'Category', 'Note', 'Method', 'Amount', 'Entered by', 'Job',
    ]);
    expect(r.rows).toHaveLength(5);
    expect(r.totals).toMatchObject({ category: 'Total', amount_paise: 280000 });
    expect(sumOf(r, 'amount_paise')).toBe(280000);
    expect(r.rows.some((row) => row.job !== null)).toBe(true);
    const byCat = body(await report('other-income', { ...DECEMBER, category_id: '9999' }));
    expect(byCat.rows).toHaveLength(0);
    expect(byCat.totals).toMatchObject({ amount_paise: 0 });
  });

  it('T-REP-02 vehicle-log: 7 rows, 300 km, 4,200, total row equals EP-VEH-02 totals', async () => {
    const r = body(await report('vehicle-log'));
    expect(r.columns.map((c) => c.label)).toEqual([
      'Date', 'Vehicle', 'Driver', 'Start km', 'End km', 'Km', 'Fuel', 'Other expenses', 'Total',
      'Cost per km', 'Litres', 'Note',
    ]);
    expect(r.rows).toHaveLength(7);
    expect(r.totals).toMatchObject({ vehicle: 'Total', start_km: null, end_km: null, km: 300, total_paise: 420000 });
    const veh = await handle({ method: 'GET', path: '/api/vehicle-log', query: DECEMBER, headers: STAFF });
    const t = (veh.body as { totals: Record<string, number | null> }).totals;
    expect(r.totals).toMatchObject({
      km: t.km,
      fuel_paise: t.fuel_paise,
      other_paise: t.other_paise,
      total_paise: t.total_paise,
      cost_per_km_paise: t.cost_per_km_paise,
      litres: Number(t.litres_milli) / 1000,
    });
    const one = body(await report('vehicle-log', { ...DECEMBER, vehicle_no: 'KL10AB1234' }));
    expect(one.rows.length).toBeGreaterThan(0);
    expect(one.rows.every((row) => row.vehicle === 'KL10AB1234')).toBe(true);
  });

  it('T-REP-03 driver-expense: Ravi 2,400 and Suresh 1,800, one row for each driver and vehicle', async () => {
    const r = body(await report('driver-expense'));
    expect(r.rows.map((row) => [row.driver, row.vehicle, row.total_paise])).toEqual([
      ['Ravi', 'KL10AB1234', 240000],
      ['Suresh', 'KL10CD5678', 180000],
    ]);
    expect(r.totals).toMatchObject({ driver: 'Total', entries: 7, total_paise: 420000, km: 300 });
    expect(sumOf(r, 'entries')).toBe(7);
  });

  it('T-REP-04 paperwork: every status, cancelled shows 0, totals equal EP-JOB-01 totals', async () => {
    const r = body(await report('paperwork'));
    expect(r.rows).toHaveLength(6);
    expect(r.totals).toMatchObject({
      customer: 'Total',
      agreed_paise: 480000,
      paid_paise: 280000,
      balance_paise: 220000,
    });
    for (const key of ['agreed_paise', 'paid_paise', 'balance_paise']) {
      expect(sumOf(r, key), key).toBe(Number(r.totals?.[key]));
    }
    for (const row of r.rows.filter((x) => x.status === 'Cancelled')) {
      expect([row.agreed_paise, row.balance_paise]).toEqual([0, 0]);
    }
    const jobs = await handle({ method: 'GET', path: '/api/jobs', query: {}, headers: STAFF });
    const jt = (jobs.body as { totals: Record<string, number> }).totals;
    expect(r.totals).toMatchObject({
      agreed_paise: jt.agreed_paise,
      paid_paise: jt.paid_paise,
      balance_paise: jt.balance_paise,
    });
  });

  it('T-REP-05 expenses total 4,200 and petrol 3,850', async () => {
    expect(body(await report('expenses')).totals).toMatchObject({ amount_paise: 420000 });
    expect(body(await report('petrol')).totals).toMatchObject({ amount_paise: 385000 });
  });

  it('T-REP-06 a whole year is one call, and the empty data set answers empty rows', async () => {
    for (const kind of KINDS) {
      const res = await report(kind, YEAR);
      expect(res.status, kind).toBe(200);
      expect(body(res).rows.length, kind).toBeGreaterThan(0);
    }
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    controls.reset();
    for (const kind of KINDS) {
      const r = body(await report(kind, YEAR));
      expect(r.rows, kind).toEqual([]);
      expect(r.columns.length, kind).toBeGreaterThan(0);
    }
  });

  it('T-REP-07 refuses the instructor and the vehicle in-charge; the other branch has its own rows', async () => {
    for (const email of ['instructor.a@test', 'vehicle.a@test']) {
      for (const kind of KINDS) {
        expect((await report(kind, DECEMBER, as(email))).status, `${email}:${kind}`).toBe(403);
      }
    }
    expect((await report('paperwork', DECEMBER, as('owner@test'))).status).toBe(200);
    const b = await report('vehicle-log', DECEMBER, as('staff.b@test', 'branch2'));
    expect(b.status).toBe(200);
    expect(body(b).rows.every((row) => row.vehicle !== 'KL10AB1234')).toBe(true);
  });
});
