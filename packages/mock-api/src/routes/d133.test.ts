import type {
  Alert,
  EpPay09Response,
  EpPay13Response,
  EpPay14Response,
  EpPay15Response,
  StudentLite,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// T-MOCK-11 (D-133; docs/17 §2.3 rule 16): a collection by an instructor is a request that waits for approval.
const CLOCK = '2026-12-20T04:30:00Z';
const as = (who: string, branch = 'pulikkal') => ({ Authorization: `Bearer mock.${who}@test`, 'X-Branch': branch });
const STAFF = as('staff.a');
const ARUN = as('instructor.a');
const branch = (slug = 'pulikkal') => getStore().branches.get(slug)!;

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = STAFF) {
  const res = await handle({ method, path, query: {}, headers, body });
  return res as { status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const errorCode = (res: { body: any }) => res.body?.error?.code as string | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
const collect = (studentId: number, amount_paise: number, method: 'cash' | 'upi' = 'cash') =>
  call('POST', `/api/students/${studentId}/collect`, { amount_paise, method }, ARUN);
const waiting = async (headers = STAFF) =>
  (await call('GET', '/api/pending-collections', undefined, headers)).body as EpPay13Response;
const lite = async (id: number) =>
  ((await call('GET', `/api/students/${id}`, undefined, ARUN)).body as { student: StudentLite }).student;
const actions = () => branch().activity.map((a) => a.action);

function load(data: 'seed' | 'demo') {
  setStoreClock(() => new Date(CLOCK));
  setRememberedUserEmail(null);
  controls.set({ data, speed: 'instant', offline: false, failNext: null });
  controls.reset();
}

beforeEach(() => load('seed'));

describe('collections that wait for approval in the mock (T-MOCK-11, D-133)', () => {
  it('a request stores no payment, no receipt number and no message; under ₹1 is refused as on the server', async () => {
    const before = { payments: branch().payments.length, receipt: branch().counters.receipt, outbox: branch().outbox.length };

    const res = await collect(2, 200000);
    expect(res.status).toBe(200);
    const body = res.body as EpPay09Response;
    expect(body.request).toMatchObject({ amount_paise: 200000, method: 'cash' });
    expect(body.pending_collection_paise).toBe(200000);
    // A02 owes 5,000 and still does.
    expect(body.balance_paise).toBe(500000);
    expect(Object.keys(body).sort()).toEqual(['balance_paise', 'pending_collection_paise', 'request']);

    expect(branch().payments).toHaveLength(before.payments);
    expect(branch().counters.receipt).toBe(before.receipt);
    expect(branch().outbox).toHaveLength(before.outbox);
    expect(actions().filter((a) => a === 'payment.collect_request')).toHaveLength(1);
    expect(actions()).not.toContain('payment.collect');

    // The instructor's own student shows what waits, and nothing else about the request.
    const a02 = await lite(2);
    expect(a02.pending_collection_paise).toBe(200000);
    expect(a02.balance_paise).toBe(500000);
    expect(JSON.stringify(a02)).not.toContain('reject');

    // Under ₹1 answers VALIDATION as the server does; the cap appears only through "fail next" (mock rules 1
    // and 16, D-139).
    const tiny = await collect(2, 50);
    expect(tiny.status).toBe(400);
    expect(errorCode(tiny)).toBe('VALIDATION');
    controls.set({ failNext: { on: 'save', code: 'AMOUNT_EXCEEDS_BALANCE' } });
    expect(errorCode(await collect(2, 300100))).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect((await collect(2, 300000)).status).toBe(200);
    expect((await lite(2)).pending_collection_paise).toBe(500000);
  });

  it('an approval makes one payment, one hand-over for cash and the message; a second decision is refused', async () => {
    await collect(2, 200000);
    await collect(4, 50000, 'upi');
    const list = await waiting();
    expect(list.totals).toEqual({ count: 2, amount_paise: 250000 });
    expect(list.items.map((c) => c.status)).toEqual(['pending', 'pending']);
    expect(list.items[0]).toMatchObject({ instructor: { name: 'Arun' }, balance_paise: 500000, payment: null });

    const alert = ((await call('GET', '/api/alerts')).body as { items: Alert[] }).items.find(
      (a) => a.code === 'COLLECTIONS_TO_APPROVE',
    );
    expect(alert).toMatchObject({
      level: 'warning',
      count: 2,
      message: '2 collections are waiting for your approval.',
      link: '/b/pulikkal/payments',
    });

    const receiptBefore = branch().counters.receipt;
    const res = await call('POST', `/api/pending-collections/${list.items[0].id}/approve`);
    expect(res.status).toBe(200);
    const approved = res.body as EpPay14Response;
    expect(approved.collection).toMatchObject({ status: 'approved', decided_by_name: 'Priya' });
    expect(approved.collection.payment?.receipt_no).toBe(approved.payment.receipt_no);
    expect(approved.payment).toMatchObject({
      amount_paise: 200000,
      method: 'cash',
      paid_on: '2026-12-20',
      created_by_name: 'Priya',
      collected_by: { name: 'Arun' },
      handed_over_on: '2026-12-20',
    });
    expect(approved.money.balance_paise).toBe(300000);
    expect(approved.handover).toMatchObject({ amount_paise: 200000, count: 1, received_on: '2026-12-20' });
    expect(approved.message).toBe('queued');
    expect(branch().counters.receipt).toBe(receiptBefore + 1);
    expect(branch().outbox.filter((o) => o.template_kind === 'payment_received' && o.student?.id === 2)).toHaveLength(1);
    expect(actions().filter((a) => a === 'payment.collect')).toHaveLength(1);
    expect((await lite(2)).pending_collection_paise).toBe(0);

    // Decided once: a second approval and a rejection answer WRONG_STATUS and store nothing.
    const again = await call('POST', `/api/pending-collections/${list.items[0].id}/approve`);
    expect(again.status).toBe(409);
    expect(errorCode(again)).toBe('WRONG_STATUS');
    expect(errorCode(await call('POST', `/api/pending-collections/${list.items[0].id}/reject`, { reason: 'Too late' }))).toBe(
      'WRONG_STATUS',
    );
    expect(branch().counters.receipt).toBe(receiptBefore + 1);

    // UPI: a payment and no hand-over.
    const upi = (await call('POST', `/api/pending-collections/${list.items[1].id}/approve`)).body as EpPay14Response;
    expect(upi.handover).toBeNull();
    expect(upi.payment.handed_over_on).toBeNull();
    expect((await waiting()).totals.count).toBe(0);
    expect(((await call('GET', '/api/alerts')).body as { items: Alert[] }).items.map((a) => a.code)).not.toContain(
      'COLLECTIONS_TO_APPROVE',
    );
  });

  it('a rejection stores the reason and nothing else, and the balance is checked again at approval', async () => {
    await collect(2, 400000);
    const [request] = (await waiting()).items;
    const before = { payments: branch().payments.length, receipt: branch().counters.receipt, outbox: branch().outbox.length };

    // Staff record 3,000 themselves: they are not limited by the request, which is now above the balance.
    expect((await call('POST', '/api/students/2/payments', { amount_paise: 300000, method: 'cash' })).status).toBe(200);
    const stale = await call('POST', `/api/pending-collections/${request.id}/approve`);
    expect(stale.status).toBe(422);
    expect(errorCode(stale)).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect((await waiting()).items[0]).toMatchObject({ status: 'pending', balance_paise: 200000 });

    expect((await call('POST', `/api/pending-collections/${request.id}/reject`, { reason: 'abcd' })).status).toBe(400);
    const res = await call('POST', `/api/pending-collections/${request.id}/reject`, { reason: ' Wrong amount ' });
    expect(res.status).toBe(200);
    expect((res.body as EpPay15Response).collection).toMatchObject({
      status: 'rejected',
      reject_reason: 'Wrong amount',
      decided_by_name: 'Priya',
      payment: null,
    });
    // Only the office's own payment was made, with its own message.
    expect(branch().payments).toHaveLength(before.payments + 1);
    expect(branch().counters.receipt).toBe(before.receipt + 1);
    expect(branch().outbox).toHaveLength(before.outbox + 1);
    expect(actions()).toContain('payment.collect_reject');
    expect(errorCode(await call('POST', `/api/pending-collections/${request.id}/approve`))).toBe('WRONG_STATUS');

    const all = (await handle({ method: 'GET', path: '/api/pending-collections', query: { status: 'all' }, headers: STAFF }))
      .body as EpPay13Response;
    expect(all.items.map((c) => c.status)).toEqual(['rejected']);
  });

  it('only staff and the Super Admin list or decide, and only in their own branch', async () => {
    await collect(2, 100000);
    const [request] = (await waiting()).items;
    for (const who of [ARUN, as('vehicle.a')]) {
      expect((await call('GET', '/api/pending-collections', undefined, who)).status).toBe(403);
      expect((await call('POST', `/api/pending-collections/${request.id}/approve`, undefined, who)).status).toBe(403);
      expect((await call('POST', `/api/pending-collections/${request.id}/reject`, { reason: 'Not mine' }, who)).status).toBe(403);
    }
    // The other branch's staff see their own (empty) list and cannot reach this request.
    expect((await waiting(as('staff.b', 'branch2'))).items).toHaveLength(0);
    expect((await call('POST', `/api/pending-collections/${request.id}/approve`, undefined, as('staff.b', 'branch2'))).status).toBe(404);
    expect((await call('GET', '/api/pending-collections', undefined, as('owner'))).status).toBe(200);
    expect((await waiting()).items[0].status).toBe('pending');
  });

  it('EP-STU-22 answers COLLECTION_PENDING while a request waits, and takes the decided ones with the student', async () => {
    await collect(2, 100000);
    await collect(4, 50000, 'upi');
    const [forA02, forA04] = (await waiting()).items;
    const del = () => call('DELETE', '/api/students/2', { reason: 'Entered twice', code: 'PLK-00002' });

    const refused = await del();
    expect(refused.status).toBe(409);
    expect(errorCode(refused)).toBe('COLLECTION_PENDING');
    expect(refused.body.error.message).toBe('A collection for this student is waiting for approval. Approve or reject it first.');
    expect(branch().students.some((s) => s.id === 2)).toBe(true);

    await call('POST', `/api/pending-collections/${forA02.id}/reject`, { reason: 'Entered twice' });
    expect((await del()).status).toBe(204);
    expect(branch().pendingCollections.map((c) => c.id)).toEqual([forA04.id]);
  });

  it('the demo data shows two requests waiting in pulikkal, each within its student balance, and none in branch2', async () => {
    load('demo');
    const list = await waiting();
    expect(list.items.map((c) => [c.amount_paise, c.method, c.instructor.name])).toEqual([
      [100000, 'cash', 'Arun'],
      [50000, 'upi', 'Arun'],
    ]);
    expect(new Set(list.items.map((c) => c.student.id)).size).toBe(2);
    for (const c of list.items) expect(c.balance_paise).toBeGreaterThanOrEqual(c.amount_paise);
    expect(list.totals).toEqual({ count: 2, amount_paise: 150000 });
    expect((await waiting(as('staff.b', 'branch2'))).items).toHaveLength(0);
  });
});
