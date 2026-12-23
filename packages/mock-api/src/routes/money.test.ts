import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock money routes (EP-TXN-01 to EP-TXN-08)', () => {
  it('answers T-MOCK-01 for money endpoints across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      controls.reset();

      const cats = await handle({
        method: 'GET',
        path: '/api/expense-categories',
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(cats.status).toBe(200);
      // Twelve since D-108 added Paperwork (docs/03 section 4).
      expect((cats.body as { items: unknown[] }).items).toHaveLength(12);

      const list = await handle({
        method: 'GET',
        path: '/api/transactions',
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(list.status).toBe(200);

      const vehicles = await handle({
        method: 'GET',
        path: '/api/vehicles',
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(vehicles.status).toBe(200);

      const created = await handle({
        method: 'POST',
        path: '/api/transactions',
        query: {},
        headers: STAFF_HEADERS,
        body: {
          type: 'expense',
          category_id: 6,
          amount_paise: 50000,
          txn_date: '2026-12-20',
          method: 'cash',
          note: 'Pens',
        },
      });
      expect(created.status).toBe(200);
      const txId = (created.body as { transaction: { id: number } }).transaction.id;

      const updated = await handle({
        method: 'PATCH',
        path: `/api/transactions/${txId}`,
        query: {},
        headers: STAFF_HEADERS,
        body: { note: 'Updated pens' },
      });
      expect(updated.status).toBe(200);

      const voided = await handle({
        method: 'POST',
        path: `/api/transactions/${txId}/void`,
        query: {},
        headers: STAFF_HEADERS,
        body: { reason: 'Entered twice' },
      });
      expect(voided.status).toBe(200);
    }
  });

  it('returns KL10AB1234 with highest odometer reading in demo and updates dashboard expenses on add/cancel', async () => {
    const vehicles = await handle({
      method: 'GET',
      path: '/api/vehicles',
      query: {},
      headers: STAFF_HEADERS,
    });
    expect(vehicles.status).toBe(200);
    const items = (vehicles.body as { items: { vehicle_no: string; last_odometer_km: number }[] }).items;
    // The fuel rows of the vehicle log are petrol rows with a reading (D-110): the latest is L04's,
    // 45,160 km on today - 4, above the two demo bills (12,450 km on 12 Dec).
    expect(items).toContainEqual({
      vehicle_no: 'KL10AB1234',
      last_odometer_km: 45160,
      last_date: '2026-12-16',
    });

    const dashBefore = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    const expBefore = (dashBefore.body as { month: { expenses_paise: number } }).month.expenses_paise;

    const add = await handle({
      method: 'POST',
      path: '/api/transactions',
      query: {},
      headers: STAFF_HEADERS,
      body: {
        type: 'expense',
        category_id: 6,
        amount_paise: 50000,
        txn_date: '2026-12-20',
        method: 'cash',
      },
    });
    const txId = (add.body as { transaction: { id: number } }).transaction.id;

    const dashAfter = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    expect((dashAfter.body as { month: { expenses_paise: number } }).month.expenses_paise).toBe(
      expBefore + 50000,
    );

    await handle({
      method: 'POST',
      path: `/api/transactions/${txId}/void`,
      query: {},
      headers: STAFF_HEADERS,
      body: { reason: 'Wrong amount' },
    });

    const dashRestored = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    expect((dashRestored.body as { month: { expenses_paise: number } }).month.expenses_paise).toBe(
      expBefore,
    );
  });

  it('refuses editing system categories and duplicate category names', async () => {
    const sysEdit = await handle({
      method: 'PATCH',
      path: '/api/expense-categories/1',
      query: {},
      headers: STAFF_HEADERS,
      body: { name: 'Pay' },
    });
    expect(sysEdit.status).toBe(403);

    const dup = await handle({
      method: 'POST',
      path: '/api/expense-categories',
      query: {},
      headers: STAFF_HEADERS,
      body: { name: 'rent', type: 'expense' },
    });
    expect(dup.status).toBe(409);
  });
});
