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

describe('mock payment and dues routes (F09-S04)', () => {
  it('T-MOCK-01 derives seed balances accurately (A02 balance ₹5,000, A12 paid ₹6,000)', async () => {
    const a02 = await handle({
      method: 'GET',
      path: '/api/students/2',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect((a02.body as { student: { money: { balance_paise: number } } }).student.money.balance_paise).toBe(
      500000,
    );

    const a12 = await handle({
      method: 'GET',
      path: '/api/students/12',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect((a12.body as { student: { money: { paid_paise: number } } }).student.money.paid_paise).toBe(600000);
  });

  it('updates student balance on new payment and restores it when cancelled (EP-PAY-02, EP-PAY-05)', async () => {
    const created = await handle({
      method: 'POST',
      path: '/api/students/2/payments',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { amount_paise: 100000, method: 'upi' },
    });
    expect(created.status).toBe(200);
    const body = created.body as {
      payment: { id: number; receipt_no: string };
      money: { balance_paise: number };
      message: string;
    };
    expect(body.payment.receipt_no).toMatch(/^PLK-R-\d{6}$/);
    expect(body.money.balance_paise).toBe(400000);
    expect(body.message).toBe('queued');

    // Receipt endpoint EP-PAY-04
    const receipt = await handle({
      method: 'GET',
      path: `/api/payments/${body.payment.id}`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(receipt.status).toBe(200);
    expect((receipt.body as { student: { code: string } }).student.code).toBe('PLK-00002');

    // Cancel payment EP-PAY-05 -> balance returns to 500000
    const voided = await handle({
      method: 'POST',
      path: `/api/payments/${body.payment.id}/void`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { reason: 'Entered twice by mistake' },
    });
    expect(voided.status).toBe(200);
    expect((voided.body as { money: { balance_paise: number } }).money.balance_paise).toBe(500000);
  });

  it('orders dues nearest test first and excludes paid and archived students (EP-PAY-06)', async () => {
    const dues = await handle({
      method: 'GET',
      path: '/api/dues',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(dues.status).toBe(200);
    const items = (dues.body as { items: { id: number; test_soon: boolean }[] }).items;
    const ids = items.map((x) => x.id);
    expect(ids.indexOf(5)).toBeLessThan(ids.indexOf(4)); // A05 (today+1) before A04 (today+7)
    expect(ids).not.toContain(3); // fully paid
    expect(ids).not.toContain(6); // fully paid
    expect(ids).not.toContain(9); // archived
    expect(items.find((x) => x.id === 5)?.test_soon).toBe(true);
  });

  it('returns empty list and zero totals on empty data set', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    const pay = await handle({
      method: 'GET',
      path: '/api/payments',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(pay.status).toBe(200);
    expect((pay.body as { totals: { count: number } }).totals.count).toBe(0);
  });

  it('EP-PAY-09 to EP-PAY-15: a collection is a request, the approval hands the cash over, and isolation (D-073, D-133)', async () => {
    const instHeaders = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };
    const staffHeaders = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
    const post = (path: string, headers: Record<string, string>, body?: unknown) =>
      handle({ method: 'POST', path, query: {}, headers, body });
    const get = (path: string, headers: Record<string, string>, query: Record<string, string> = {}) =>
      handle({ method: 'GET', path, query, headers });

    // D-136: A14 is a past student, out of every instructor's reach -> 403 (A07, recorded under Suresh, is
    // reachable now: T-MOCK-12).
    expect((await post('/api/students/14/collect', instHeaders, { amount_paise: 50000, method: 'cash' })).status).toBe(403);

    // Arun sends ₹2,000 in cash from A02 for approval: the balance stays 5,000 (D-133).
    const cashCollect = await post('/api/students/2/collect', instHeaders, { amount_paise: 200000, method: 'cash' });
    expect(cashCollect.status).toBe(200);
    const ccBody = cashCollect.body as {
      request: { uid: string; amount_paise: number };
      pending_collection_paise: number;
      balance_paise: number;
    };
    expect(ccBody.request.amount_paise).toBe(200000);
    expect(ccBody.pending_collection_paise).toBe(200000);
    expect(ccBody.balance_paise).toBe(500000);
    expect(ccBody).not.toHaveProperty('receipt_no');

    const upiCollect = await post('/api/students/4/collect', instHeaders, {
      amount_paise: 50000,
      method: 'upi',
      reference: 'UPI-TEST-1',
    });
    expect(upiCollect.status).toBe(200);

    // A request is no payment, so nothing is "with the instructor" and no payment names Arun.
    expect(((await get('/api/cash-with-instructors', staffHeaders)).body as { items: unknown[] }).items).toHaveLength(0);
    expect(
      ((await get('/api/payments', staffHeaders, { collected_by_staff_id: '1' })).body as { items: unknown[] }).items,
    ).toHaveLength(0);

    const waiting = (await get('/api/pending-collections', staffHeaders)).body as {
      items: { id: number; method: string }[];
      totals: { count: number; amount_paise: number };
    };
    expect(waiting.totals).toEqual({ count: 2, amount_paise: 250000 });
    const cashId = waiting.items.find((c) => c.method === 'cash')!.id;
    const upiId = waiting.items.find((c) => c.method === 'upi')!.id;

    // The approval of cash makes the payment and its hand-over in one step; UPI has no hand-over.
    const approvedCash = await post(`/api/pending-collections/${cashId}/approve`, staffHeaders);
    expect(approvedCash.status).toBe(200);
    expect((approvedCash.body as { handover: { amount_paise: number } | null }).handover?.amount_paise).toBe(200000);
    const approvedUpi = await post(`/api/pending-collections/${upiId}/approve`, staffHeaders);
    expect((approvedUpi.body as { handover: unknown }).handover).toBeNull();

    expect(((await get('/api/cash-with-instructors', staffHeaders)).body as { items: unknown[] }).items).toHaveLength(0);
    const handovers = await get('/api/cash-handovers', staffHeaders, { instructor_staff_id: '1' });
    expect((handovers.body as { items: { amount_paise: number }[] }).items[0].amount_paise).toBe(200000);

    // An instructor reaches none of the office's lists or decisions.
    for (const req of [
      { method: 'GET', path: '/api/cash-with-instructors' },
      { method: 'POST', path: '/api/cash-handovers', body: { instructor_staff_id: 1, payment_ids: [1] } },
      { method: 'GET', path: '/api/cash-handovers' },
      { method: 'GET', path: '/api/pending-collections' },
      { method: 'POST', path: `/api/pending-collections/${cashId}/approve` },
      { method: 'POST', path: `/api/pending-collections/${cashId}/reject`, body: { reason: 'Not mine' } },
    ]) {
      const r = await handle({ ...req, query: {}, headers: instHeaders });
      expect(r.status).toBe(403);
    }

    // EP-PAY-01 collected_by_staff_id filter returns both approved collections
    const byCollector = await get('/api/payments', staffHeaders, { collected_by_staff_id: '1' });
    const rows = (byCollector.body as { items: { handed_over_on: string | null; method: string }[] }).items;
    expect(rows).toHaveLength(2);
    expect(rows.find((p) => p.method === 'cash')?.handed_over_on).toBe('2026-12-20');
    expect(rows.find((p) => p.method === 'upi')?.handed_over_on).toBeNull();
  });

  it('EP-PAY-10 and EP-PAY-11 still hand over the cash collected before D-133 (demo data)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    controls.reset();
    const staffHeaders = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
    const list = (await handle({ method: 'GET', path: '/api/cash-with-instructors', query: {}, headers: staffHeaders }))
      .body as { items: { instructor: { id: number }; payments: { id: number }[] }[]; total_paise: number };
    expect(list.total_paise).toBe(100000);
    const handover = await handle({
      method: 'POST',
      path: '/api/cash-handovers',
      query: {},
      headers: staffHeaders,
      body: {
        instructor_staff_id: list.items[0].instructor.id,
        payment_ids: [list.items[0].payments[0].id],
        note: 'Received evening',
      },
    });
    expect(handover.status).toBe(200);
    const after = (await handle({ method: 'GET', path: '/api/cash-with-instructors', query: {}, headers: staffHeaders }))
      .body as { items: unknown[] };
    expect(after.items).toHaveLength(0);
  });
});
