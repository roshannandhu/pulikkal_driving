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
  it('computes EP-DASH-01 fee income live and lists the tests of the next 7 days (T-DSH-02, D-107)', async () => {
    const first = await handle({
      method: 'GET',
      path: '/api/dashboard',
      query: { month: '2026-12' },
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(first.status).toBe(200);
    const body1 = first.body as {
      month: { fee_income_paise: number };
      tests: { learners: { id: number }[]; driving: { id: number }[] };
      trend: unknown[];
    };
    // A05 (today + 1), then A03 and A10 (today + 3) in name order, then A04 (today + 7). A03 is fully
    // paid and is listed all the same. A12 (today + 1), then A07 (today + 5).
    expect(body1.tests.driving.map((s) => s.id)).toEqual([5, 3, 10, 4]);
    expect(body1.tests.learners.map((s) => s.id)).toEqual([12, 7]);
    expect(first.body).not.toHaveProperty('tests_soon');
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
      .replaceAll('extra_class_fee_paise', '')
        .replaceAll('pending_collection_paise', '');
    expect(withoutAllowed).not.toContain('_paise');
    // A01, A02, A03, A04, A10, A12 and A13; A14 and A16 are past students and left out (BR-STU-13).
    expect((inst.body as { students: number }).students).toBe(7);
  });
});
