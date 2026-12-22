import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock dashboard routes (F09-S05)', () => {
  it('computes EP-DASH-01 fee income live and lists A04, A05, A10 (not A03) in tests_soon', async () => {
    const first = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(first.status).toBe(200);
    const body1 = first.body as {
      month: { fee_income_paise: number };
      tests_soon: { id: number }[];
      trend: unknown[];
    };
    const soonIds = body1.tests_soon.map((s) => s.id);
    expect(soonIds).toContain(4);
    expect(soonIds).toContain(5);
    expect(soonIds).toContain(10);
    expect(soonIds).not.toContain(3); // fully paid
    expect(body1.trend).toHaveLength(1); // seed has current month only

    // Add a ₹1,000 payment today -> fee_income_paise rises by 100000
    await handle({
      method: 'POST',
      path: '/api/students/2/payments',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { amount_paise: 100000, method: 'cash', paid_on: '2026-12-20' },
    });

    const second = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    const body2 = second.body as { month: { fee_income_paise: number } };
    expect(body2.month.fee_income_paise).toBe(body1.month.fee_income_paise + 100000);
  });

  it('returns 6-month trend in demo, and EP-DASH-02 for an instructor carries no money but balance_paise and extra_class_fee_paise (D-073)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    const dash = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect((dash.body as { trend: unknown[] }).trend).toHaveLength(6);

    const inst = await handle({
      method: 'GET',
      path: '/api/dashboard/instructor',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(inst.status).toBe(200);
    // D-073: the only money fields an instructor's student carries are these two.
    const withoutAllowed = JSON.stringify(inst.body)
      .replaceAll('balance_paise', '')
      .replaceAll('extra_class_fee_paise', '');
    expect(withoutAllowed).not.toContain('_paise');
    // A01, A02, A03, A04, A10, A12 and A13; A14 and A16 are past students and left out (BR-STU-13).
    expect((inst.body as { students: number }).students).toBe(7);
  });
});
