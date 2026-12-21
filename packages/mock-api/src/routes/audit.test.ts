import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const OWNER_HEADERS = { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'pulikkal' };
const OWNER_CENTRAL = { Authorization: 'Bearer mock.owner@test' };

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock salary, alerts, overview and audit routes (F12-S04)', () => {
  it('answers T-MOCK-01 across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      controls.reset();

      const sal = await handle({
        method: 'GET',
        path: '/api/salary',
        query: { month: '2026-12' },
        headers: STAFF_HEADERS,
      });
      expect(sal.status).toBe(200);

      const alerts = await handle({
        method: 'GET',
        path: '/api/alerts',
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(alerts.status).toBe(200);

      const overview = await handle({
        method: 'GET',
        path: '/api/admin/overview',
        query: { month: '2026-12' },
        headers: OWNER_CENTRAL,
      });
      expect(overview.status).toBe(200);

      const audit = await handle({
        method: 'GET',
        path: '/api/audit',
        query: {},
        headers: OWNER_HEADERS,
      });
      expect(audit.status).toBe(200);
    }
  });

  it('computes Arun pending salary in demo and updates pending + dashboard expenses on advance', async () => {
    const salBefore = await handle({
      method: 'GET',
      path: '/api/salary',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    const arunBefore = (
      salBefore.body as { items: { staff: { id: number }; pending_paise: number; payable_paise: number; paid_paise: number }[] }
    ).items.find((i) => i.staff.id === 1)!;
    expect(arunBefore.payable_paise).toBe(1800000);
    expect(arunBefore.paid_paise).toBe(500000);
    expect(arunBefore.pending_paise).toBe(1300000);

    const dashBefore = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    const expBefore = (dashBefore.body as { month: { expenses_paise: number } }).month.expenses_paise;

    const pay = await handle({
      method: 'POST',
      path: '/api/staff/1/salary-payments',
      query: {},
      headers: STAFF_HEADERS,
      body: {
        salary_kind: 'advance',
        salary_month: '2026-12',
        amount_paise: 100000,
        method: 'cash',
        txn_date: '2026-12-20',
      },
    });
    expect(pay.status).toBe(200);
    expect((pay.body as { month: { pending_paise: number } }).month.pending_paise).toBe(1200000);

    const dashAfter = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: STAFF_HEADERS,
    });
    expect((dashAfter.body as { month: { expenses_paise: number } }).month.expenses_paise).toBe(
      expBefore + 100000,
    );

    const override = await handle({
      method: 'PUT',
      path: '/api/staff/1/salary/2026-12',
      query: {},
      headers: STAFF_HEADERS,
      body: { payable_paise: 2000000, note: 'Extra sessions' },
    });
    expect(override.status).toBe(200);
    expect((override.body as { pending_paise: number }).pending_paise).toBe(1400000);
  });

  it('sums both branches in EP-ADM-07 and refuses staff on EP-AUD-01', async () => {
    const overview = await handle({
      method: 'GET',
      path: '/api/admin/overview',
      query: { month: '2026-12' },
      headers: OWNER_CENTRAL,
    });
    expect(overview.status).toBe(200);
    const body = overview.body as {
      branches: { month: { fee_income_paise: number } }[];
      combined: { month: { fee_income_paise: number } };
    };
    const sum = body.branches.reduce((s, b) => s + b.month.fee_income_paise, 0);
    expect(body.combined.month.fee_income_paise).toBe(sum);

    const staffAudit = await handle({
      method: 'GET',
      path: '/api/audit',
      query: {},
      headers: STAFF_HEADERS,
    });
    expect(staffAudit.status).toBe(403);
    expect((staffAudit.body as { error: { code: string } }).error.code).toBe('FORBIDDEN');
  });
});
