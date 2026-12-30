import { env, SELF } from 'cloudflare:test';
import type { User } from '@pulikkal/shared/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBranchDb } from '../../src/db/client';
import type { BranchContext, IdempotencyContext } from '../../src/env';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { approvePendingCollection } from '../../src/modules/payments/collections.service';
import { deleteBranchStudent } from '../../src/modules/students/delete.service';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-133: a collection by an instructor is a request that waits for approval (BR-FEE-15, BR-FEE-19,
// docs/03 section 3.4). T-FEE-29 to T-FEE-38, T-ROLE-23, T-ISO-12, T-DSH-19.
type Session = Awaited<ReturnType<typeof signInAs>>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let keySeq = 0;
async function post(session: Session, path: string, body?: unknown, extra: Record<string, string> = {}, key?: string) {
  const res = await SELF.fetch(`http://localhost${path}`, {
    method: 'POST',
    headers: authHeaders(session, {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      'Idempotency-Key': key ?? `pc-key-${(keySeq += 1)}`,
      ...extra,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, replay: res.headers.get('Idempotent-Replay'), body: (await res.json()) as Json };
}
async function get(session: Session, path: string, extra: Record<string, string> = {}) {
  const res = await SELF.fetch(`http://localhost${path}`, { headers: authHeaders(session, extra) });
  return { status: res.status, body: (await res.json()) as Json };
}
const pulikkal = () => env.DB_BRANCH_PULIKKAL;
const one = <T>(d1: D1Database, sqlText: string) => d1.prepare(sqlText).first<T>();
/** The money facts a request or a decision may or may not move, in one read. */
const facts = (d1: D1Database = pulikkal(), studentId = 2) =>
  one<Record<string, number>>(
    d1,
    `SELECT
       (SELECT COUNT(*) FROM payments) AS payments,
       (SELECT COUNT(*) FROM wa_outbox) AS outbox,
       (SELECT COUNT(*) FROM cash_handovers) AS handovers,
       (SELECT COUNT(*) FROM cash_handover_items) AS handover_items,
       (SELECT COUNT(*) FROM pending_collections) AS requests,
       (SELECT COUNT(*) FROM audit_log) AS audits,
       (SELECT value FROM counters WHERE name = 'receipt') AS counter,
       (SELECT paid_paise FROM students WHERE id = ${studentId}) AS paid`,
  );
const collect = (session: Session, studentId: number, amount_paise: number, method: 'cash' | 'upi' = 'cash') =>
  post(session, `/api/students/${studentId}/collect`, { amount_paise, method });
/** A waiting row written directly, for a state the endpoint cannot reach (an archived student, another branch). */
async function insertRequest(d1: D1Database, uidValue: string, studentId: number, amount = 100000, method = 'cash') {
  await d1
    .prepare(
      `INSERT INTO pending_collections (uid, student_id, instructor_staff_id, amount_paise, method, requested_at)
       VALUES (?1, ?2, 1, ?3, ?4, '2026-12-20T04:00:00Z')`,
    )
    .bind(uidValue, studentId, amount, method)
    .run();
  return (await one<{ id: number }>(d1, `SELECT id FROM pending_collections WHERE uid = '${uidValue}'`))!.id;
}

describe('Collections that wait for approval (D-133)', () => {
  let staff: Session;
  let owner: Session;
  let arun: Session;

  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
    staff = await signInAs('staff.a@test');
    owner = await signInAs('owner@test');
    arun = await signInAs('instructor.a@test');
  });
  beforeEach(() => setTestClock(DEFAULT_TEST_CLOCK));
  afterAll(() => resetTestClock());

  it('T-FEE-29: a request writes only the request and its audit row, and a replay writes nothing', async () => {
    const before = await facts();
    const tooLong = await post(arun, '/api/students/2/collect', {
      amount_paise: 200000,
      method: 'cash',
      reference: 'r'.repeat(61),
    });
    expect(tooLong.status).toBe(400);

    const res = await post(arun, '/api/students/2/collect', { amount_paise: 200000, method: 'cash' }, {}, 'fee-29');
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['balance_paise', 'pending_collection_paise', 'request']);
    expect(res.body).toMatchObject({ pending_collection_paise: 200000, balance_paise: 500000 });
    expect(res.body.request).toMatchObject({ amount_paise: 200000, method: 'cash' });

    const row = await one<Json>(pulikkal(), 'SELECT * FROM pending_collections');
    expect(row).toMatchObject({
      student_id: 2,
      instructor_staff_id: 1,
      amount_paise: 200000,
      method: 'cash',
      status: 'pending',
      decided_at: null,
      payment_id: null,
    });
    const audit = await one<Json>(
      pulikkal(),
      "SELECT entity, entity_id, student_id, actor_name FROM audit_log WHERE action = 'payment.collect_request'",
    );
    expect(audit).toEqual({ entity: 'pending_collection', entity_id: row!.id, student_id: 2, actor_name: 'Arun' });
    // No payment, no counter, no message, no change of paid_paise.
    expect(await facts()).toEqual({ ...before, requests: 1, audits: before!.audits + 1 });

    const replay = await post(arun, '/api/students/2/collect', { amount_paise: 200000, method: 'cash' }, {}, 'fee-29');
    expect(replay.status).toBe(200);
    expect(replay.replay).toBe('true');
    expect(replay.body).toEqual(res.body);
    expect((await facts())!.requests).toBe(1);
  });

  it('T-FEE-30: waiting requests count against the cap; staff are not limited by them; the approval checks again', async () => {
    expect((await collect(arun, 2, 300000)).status).toBe(200);
    const over = await collect(arun, 2, 250000);
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    const second = await collect(arun, 2, 200000);
    expect(second.status).toBe(200);
    expect(second.body.pending_collection_paise).toBe(500000);

    // Arun's own list shows the total that waits, and nothing else about the requests (T-ROLE-04).
    const lite = (await get(arun, '/api/students')).body.items.find((s: Json) => s.id === 2);
    expect(lite).toMatchObject({ balance_paise: 500000, pending_collection_paise: 500000 });
    expect(Object.keys(lite).filter((k) => k.endsWith('_paise')).sort()).toEqual([
      'balance_paise',
      'extra_class_fee_paise',
      'pending_collection_paise',
    ]);

    expect((await post(staff, '/api/students/2/payments', { amount_paise: 400000, method: 'cash' })).status).toBe(200);
    const list = (await get(staff, '/api/pending-collections')).body;
    const twoThousand = list.items.find((c: Json) => c.amount_paise === 200000);
    expect(twoThousand.balance_paise).toBe(100000);
    const before = await facts();
    const refused = await post(staff, `/api/pending-collections/${twoThousand.id}/approve`);
    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect(await facts()).toEqual(before);
  });

  it('D-139: two requests sent at the same moment cannot together pass the balance, and a refused key can be used again', async () => {
    // A02 owes 5,000: two requests of 3,000 at once. The insert itself checks the cap.
    const [a, b] = await Promise.all([
      post(arun, '/api/students/2/collect', { amount_paise: 300000, method: 'cash' }, {}, 'race-a'),
      post(arun, '/api/students/2/collect', { amount_paise: 300000, method: 'cash' }, {}, 'race-b'),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 422]);
    const waiting = await one<{ n: number; total: number }>(
      pulikkal(),
      "SELECT COUNT(*) AS n, SUM(amount_paise) AS total FROM pending_collections WHERE student_id = 2 AND status = 'pending'",
    );
    expect(waiting).toEqual({ n: 1, total: 300000 });
    // The refused request left no key behind: the same key with an amount that fits is accepted.
    const refusedKey = a.status === 422 ? 'race-a' : 'race-b';
    const retry = await post(arun, '/api/students/2/collect', { amount_paise: 200000, method: 'cash' }, {}, refusedKey);
    expect(retry.status, JSON.stringify(retry.body)).toBe(200);
  });

  it('T-FEE-31: an approval of cash is one batch, a replay changes nothing, and a failing last statement writes nothing', async () => {
    await collect(arun, 2, 200000);
    const [request] = (await get(staff, '/api/pending-collections')).body.items;
    const before = await facts();

    const res = await post(staff, `/api/pending-collections/${request.id}/approve`, undefined, {}, 'fee-31');
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['collection', 'handover', 'message', 'money', 'payment']);
    expect(res.body.collection).toMatchObject({ status: 'approved', decided_by_name: 'Priya', reject_reason: null });
    expect(res.body.collection.payment).toEqual({ id: res.body.payment.id, receipt_no: res.body.payment.receipt_no });
    expect(res.body.payment).toMatchObject({
      receipt_no: `PLK-R-${String(before!.counter + 1).padStart(6, '0')}`,
      amount_paise: 200000,
      method: 'cash',
      paid_on: '2026-12-20',
      created_by_name: 'Priya',
      collected_by: { id: 1, name: 'Arun' },
      handed_over_on: '2026-12-20',
    });
    expect(res.body.money.balance_paise).toBe(300000);
    expect(res.body.handover).toMatchObject({
      instructor: { id: 1, name: 'Arun' },
      amount_paise: 200000,
      count: 1,
      received_on: '2026-12-20',
    });
    expect(res.body.message).toBe('queued');

    const after = await facts();
    expect(after).toEqual({
      ...before,
      payments: before!.payments + 1,
      outbox: before!.outbox + 1,
      handovers: before!.handovers + 1,
      handover_items: before!.handover_items + 1,
      audits: before!.audits + 1,
      counter: before!.counter + 1,
      paid: before!.paid + 200000,
    });
    const payment = await one<Json>(pulikkal(), `SELECT uid, collected_by_staff_id, created_by FROM payments WHERE id = ${res.body.payment.id}`);
    expect(payment).toMatchObject({ collected_by_staff_id: 1, created_by: 2 });
    // BR-WA-65 (D-134): the approval's message carries the receipt (T-FEE-31, attachment_kind).
    expect(
      await one<Json>(
        pulikkal(),
        `SELECT template_kind, attachment_kind, payment_uid FROM wa_outbox WHERE dedupe_key = 'pay:${payment!.uid}'`,
      ),
    ).toEqual({ template_kind: 'payment_received', attachment_kind: 'receipt', payment_uid: payment!.uid });
    expect(
      await one<Json>(pulikkal(), "SELECT actor_name, entity FROM audit_log WHERE action = 'payment.collect'"),
    ).toEqual({ actor_name: 'Priya', entity: 'payments' });
    // The cash is with the office: nothing is "with the instructor".
    expect((await get(staff, '/api/cash-with-instructors')).body.items).toEqual([]);

    const replay = await post(staff, `/api/pending-collections/${request.id}/approve`, undefined, {}, 'fee-31');
    expect(replay.status).toBe(200);
    expect(replay.replay).toBe('true');
    expect(await facts()).toEqual(after);

    // The failing case: the idempotency row is the last statement, and its key already exists.
    await collect(arun, 2, 100000);
    const [second] = (await get(staff, '/api/pending-collections')).body.items;
    const untouched = await facts();
    const idem = { key: 'fee-31', route: 'EP-PAY-14', bodyHash: 'x' } as IdempotencyContext;
    const branch: BranchContext = {
      id: 1,
      slug: 'pulikkal',
      name: 'Pulikkal',
      code_prefix: 'PLK',
      db_binding: 'DB_BRANCH_PULIKKAL',
      r2_binding: 'FILES_PULIKKAL',
      wa_sender_id: 1,
    };
    const priya = { id: 2, name: 'Priya', role: 'staff' } as User;
    await expect(
      approvePendingCollection(createBranchDb(pulikkal()), pulikkal(), branch, priya, 'web', idem, second.id),
    ).rejects.toThrow();
    expect(await facts()).toEqual(untouched);
    expect((await one<Json>(pulikkal(), `SELECT status FROM pending_collections WHERE id = ${second.id}`))!.status).toBe('pending');
  });

  it('T-FEE-32: a UPI approval by the Super Admin has no hand-over', async () => {
    await collect(arun, 2, 50000, 'upi');
    const ownerHeaders = { 'X-Branch': 'pulikkal' };
    const [request] = (await get(owner, '/api/pending-collections', ownerHeaders)).body.items;
    const before = await facts();
    const res = await post(owner, `/api/pending-collections/${request.id}/approve`, undefined, ownerHeaders);
    expect(res.status).toBe(200);
    expect(res.body.handover).toBeNull();
    expect(res.body.collection).toMatchObject({ status: 'approved', decided_by_name: 'Owner' });
    expect(res.body.payment).toMatchObject({ method: 'upi', handed_over_on: null, collected_by: { id: 1 } });
    expect(await facts()).toEqual({
      ...before,
      payments: before!.payments + 1,
      outbox: before!.outbox + 1,
      audits: before!.audits + 1,
      counter: before!.counter + 1,
      paid: before!.paid + 50000,
    });
    expect((await get(staff, '/api/cash-with-instructors')).body.items).toEqual([]);
  });

  it('T-FEE-33: a request is decided once, also when two decisions arrive together', async () => {
    await collect(arun, 2, 100000);
    const [first] = (await get(staff, '/api/pending-collections')).body.items;
    const before = await facts();
    expect((await post(staff, `/api/pending-collections/${first.id}/approve`)).status).toBe(200);
    const again = await post(staff, `/api/pending-collections/${first.id}/approve`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('WRONG_STATUS');
    expect((await facts())!.payments).toBe(before!.payments + 1);

    await collect(arun, 2, 100000);
    const [second] = (await get(staff, '/api/pending-collections')).body.items;
    const mid = await facts();
    const both = await Promise.all([
      post(staff, `/api/pending-collections/${second.id}/approve`),
      post(owner, `/api/pending-collections/${second.id}/reject`, { reason: 'Decided together' }, { 'X-Branch': 'pulikkal' }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)!.body.error.code).toBe('WRONG_STATUS');
    const end = await facts();
    const approved = both[0].status === 200;
    // One decision only: either one payment with one message, or none at all.
    expect(end!.payments).toBe(mid!.payments + (approved ? 1 : 0));
    expect(end!.outbox).toBe(mid!.outbox + (approved ? 1 : 0));
    expect(end!.counter).toBe(mid!.counter + (approved ? 1 : 0));
    expect(end!.audits).toBe(mid!.audits + 1);
  });

  it('T-FEE-34: the balance is checked again at approval, and an archived student is refused', async () => {
    await collect(arun, 2, 400000);
    expect((await post(staff, '/api/students/2/payments', { amount_paise: 300000, method: 'cash' })).status).toBe(200);
    const [request] = (await get(staff, '/api/pending-collections')).body.items;
    const before = await facts();
    const stale = await post(staff, `/api/pending-collections/${request.id}/approve`);
    expect(stale.status).toBe(422);
    expect(stale.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect(await facts()).toEqual(before);
    expect((await get(staff, '/api/pending-collections')).body.items[0].status).toBe('pending');

    // A09 is archived: a waiting row for it can only come from direct SQL.
    const archivedId = await insertRequest(pulikkal(), 'pc-archived', 9, 10000);
    const refused = await post(staff, `/api/pending-collections/${archivedId}/approve`);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('STUDENT_ARCHIVED');

    // Staff can then reject the stale one.
    expect((await post(staff, `/api/pending-collections/${request.id}/reject`, { reason: 'Paid at the office' })).status).toBe(200);
  });

  it('T-FEE-35: a rejection writes no money and is final', async () => {
    await collect(arun, 2, 100000);
    await collect(arun, 2, 50000, 'upi');
    const [first] = (await get(staff, '/api/pending-collections')).body.items;
    const before = await facts();

    const short = await post(staff, `/api/pending-collections/${first.id}/reject`, { reason: ' abcd ' });
    expect(short.status).toBe(400);
    expect(short.body.error.fields).toHaveProperty('reason');

    const res = await post(staff, `/api/pending-collections/${first.id}/reject`, { reason: 'Wrong' });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(['collection']);
    expect(res.body.collection).toMatchObject({
      status: 'rejected',
      reject_reason: 'Wrong',
      decided_by_name: 'Priya',
      payment: null,
      balance_paise: 500000,
    });
    expect(res.body.collection.decided_at).toBeTruthy();
    expect(
      await one<Json>(pulikkal(), "SELECT entity, entity_id, actor_name FROM audit_log WHERE action = 'payment.collect_reject'"),
    ).toEqual({ entity: 'pending_collection', entity_id: first.id, actor_name: 'Priya' });
    expect(await facts()).toEqual({ ...before, audits: before!.audits + 1 });

    for (const path of ['reject', 'approve']) {
      const late = await post(
        staff,
        `/api/pending-collections/${first.id}/${path}`,
        path === 'reject' ? { reason: 'Again please' } : undefined,
      );
      expect(late.status).toBe(409);
      expect(late.body.error.code).toBe('WRONG_STATUS');
    }

    // EP-PAY-13: the waiting ones by default, the others on request; `totals` always counts the waiting ones.
    const waiting = (await get(staff, '/api/pending-collections')).body;
    expect(waiting.items.map((c: Json) => c.status)).toEqual(['pending']);
    expect(waiting.totals).toEqual({ count: 1, amount_paise: 50000 });
    const rejected = (await get(staff, '/api/pending-collections?status=rejected')).body;
    expect(rejected.items.map((c: Json) => c.id)).toEqual([first.id]);
    expect(rejected.totals).toEqual({ count: 1, amount_paise: 50000 });
    expect((await get(staff, '/api/pending-collections?status=all&instructor_staff_id=2')).body.items).toEqual([]);
    expect((await get(staff, '/api/pending-collections?status=waiting')).status).toBe(400);
  });

  it('T-FEE-36, T-STU-30: a student added by an instructor waits; its approval makes the request, and EP-PAY-14 one payment_received (D-136)', async () => {
    const form = {
      category: 'learning_licence',
      name: 'Collected At Enrolment',
      whatsapp: '9847055222',
      gender: 'male',
      dob: '2003-04-01',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    const enrol = await post(arun, '/api/students/enrol', { ...form, payment: { amount_paise: 200000, method: 'cash' } });
    expect(enrol.status).toBe(200);
    // D-136: only the waiting entry; no student, no receipt, no fee.
    expect(Object.keys(enrol.body)).toEqual(['pending_student']);
    expect(enrol.body.pending_student.payment).toEqual({ amount_paise: 200000, method: 'cash' });
    expect(JSON.stringify(enrol.body)).not.toContain('total_fee_paise');
    expect(await one<{ n: number }>(pulikkal(), "SELECT COUNT(*) AS n FROM students WHERE whatsapp = '9847055222'")).toEqual({ n: 0 });

    const approval = await post(staff, `/api/pending-students/${enrol.body.pending_student.id}/approve`, form);
    expect(approval.status).toBe(200);
    const studentId = approval.body.student.id as number;
    expect(approval.body.collection).toMatchObject({ amount_paise: 200000, method: 'cash', status: 'pending' });

    const rows = () =>
      one<Json>(
        pulikkal(),
        `SELECT (SELECT COUNT(*) FROM payments WHERE student_id = ${studentId}) AS payments,
                (SELECT COUNT(*) FROM pending_collections WHERE student_id = ${studentId} AND status = 'pending') AS waiting,
                (SELECT COUNT(*) FROM wa_outbox WHERE student_id = ${studentId} AND template_kind = 'welcome') AS welcome,
                (SELECT COUNT(*) FROM wa_outbox WHERE student_id = ${studentId} AND template_kind = 'payment_received') AS received,
                (SELECT COUNT(*) FROM audit_log WHERE student_id = ${studentId} AND action = 'payment.collect_request') AS request_audits,
                (SELECT paid_paise FROM students WHERE id = ${studentId}) AS paid`,
      );
    // The approval's collection writes no `payment.collect_request` row of its own (docs/03 §3.3).
    expect(await rows()).toEqual({ payments: 0, waiting: 1, welcome: 1, received: 0, request_audits: 0, paid: 0 });
    // BR-WA-40: the welcome reports the whole fee as unpaid.
    const welcome = await one<{ body: string }>(
      pulikkal(),
      `SELECT body FROM wa_outbox WHERE student_id = ${studentId} AND template_kind = 'welcome'`,
    );
    expect(welcome!.body).toContain('9,500');
    expect(welcome!.body).not.toContain('7,500');

    const request = (await get(staff, '/api/pending-collections')).body.items.find((c: Json) => c.student.id === studentId);
    const approved = await post(staff, `/api/pending-collections/${request.id}/approve`);
    expect(approved.status).toBe(200);
    expect(approved.body.money.balance_paise).toBe(750000);
    expect(approved.body.payment.collected_by).toMatchObject({ id: 1 });
    expect(approved.body.handover).toMatchObject({ amount_paise: 200000 });
    expect(await rows()).toEqual({ payments: 1, waiting: 0, welcome: 1, received: 1, request_audits: 0, paid: 200000 });
  });

  it('T-FEE-37: a waiting request blocks the delete; decided ones go with the student, other students keep theirs', async () => {
    // A02: one approved UPI request (no cash to hand over) and one waiting. A10: one rejected. A04: one waiting.
    await collect(arun, 2, 50000, 'upi');
    const [toApprove] = (await get(staff, '/api/pending-collections')).body.items;
    expect((await post(staff, `/api/pending-collections/${toApprove.id}/approve`)).status).toBe(200);
    await collect(arun, 2, 100000);
    const a10Request = await insertRequest(pulikkal(), 'pc-a10', 10, 10000);
    expect((await post(staff, `/api/pending-collections/${a10Request}/reject`, { reason: 'Not taken' })).status).toBe(200);
    await collect(arun, 4, 10000);

    const del = async (id: number, code: string) => {
      const res = await SELF.fetch(`http://localhost/api/students/${id}`, {
        method: 'DELETE',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Entered twice', code }),
      });
      return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as Json) };
    };
    const codeOf = async (id: number) => (await one<{ code: string }>(pulikkal(), `SELECT code FROM students WHERE id = ${id}`))!.code;
    const audits = (await facts())!.audits;

    const refused = await del(2, await codeOf(2));
    expect(refused.status).toBe(409);
    expect(refused.body!.error).toMatchObject({
      code: 'COLLECTION_PENDING',
      message: 'A collection for this student is waiting for approval. Approve or reject it first.',
    });
    expect((await one<Json>(pulikkal(), 'SELECT COUNT(*) AS n FROM pending_collections WHERE student_id = 2'))!.n).toBe(2);

    const waiting = (await get(staff, '/api/pending-collections')).body.items.find((c: Json) => c.student.id === 2);
    expect((await post(staff, `/api/pending-collections/${waiting.id}/reject`, { reason: 'Student leaves' })).status).toBe(200);
    expect((await del(2, await codeOf(2))).status).toBe(204);
    expect((await del(10, await codeOf(10))).status).toBe(204);

    const left = await pulikkal().prepare('SELECT student_id, status FROM pending_collections').all<Json>();
    expect(left.results).toEqual([{ student_id: 4, status: 'pending' }]);
    // The audit rows stay: the reject and the two deletes were added, none was removed.
    expect((await facts(pulikkal(), 4))!.audits).toBe(audits + 3);

    // A request saved between the check and the batch (docs/03 section 3.3, note 2): `deleting` stays 0,
    // the trigger refuses the delete of the request, everything rolls back and the answer is the same code.
    let injected = false;
    const racing = {
      prepare: (sqlText: string) => pulikkal().prepare(sqlText),
      batch: async (stmts: D1PreparedStatement[]) => {
        if (!injected) {
          injected = true;
          await insertRequest(pulikkal(), 'pc-race', 1, 10000);
        }
        return pulikkal().batch(stmts);
      },
    } as unknown as D1Database;
    await expect(
      deleteBranchStudent(racing, { id: 2, name: 'Priya', role: 'staff' } as User, 'web', 1, {
        code: await codeOf(1),
        reason: 'Deleted while a request arrives',
      }),
    ).rejects.toMatchObject({ code: 'COLLECTION_PENDING', status: 409 });
    expect(await one<Json>(pulikkal(), 'SELECT deleting FROM students WHERE id = 1')).toEqual({ deleting: 0 });
  });

  it('T-FEE-38: the guard triggers let a request change once, in its decision columns only, and never be deleted', async () => {
    const d1 = pulikkal();
    const pendingId = await insertRequest(d1, 'pc-guard-pending', 2);
    const toRejectId = await insertRequest(d1, 'pc-guard-reject', 2, 10000);
    const approvedId = await insertRequest(d1, 'pc-guard-approve', 2, 10000, 'upi');
    expect((await post(staff, `/api/pending-collections/${approvedId}/approve`)).status).toBe(200);

    const refuse = async (sqlText: string, pattern = /COLLECTION_IMMUTABLE|CHECK constraint failed/) =>
      expect(d1.prepare(sqlText).run(), sqlText).rejects.toThrow(pattern);
    await refuse(`UPDATE pending_collections SET amount_paise = 1000 WHERE id = ${pendingId}`);
    await refuse(`UPDATE pending_collections SET method = 'upi' WHERE id = ${pendingId}`);
    await refuse(`UPDATE pending_collections SET student_id = 4 WHERE id = ${pendingId}`);
    await refuse(`UPDATE pending_collections SET instructor_staff_id = 2 WHERE id = ${pendingId}`);
    await refuse(`UPDATE pending_collections SET reference = 'x' WHERE id = ${pendingId}`);
    await refuse(
      `UPDATE pending_collections SET status = 'approved', decided_at = 'x', decided_by_name = 'y' WHERE id = ${pendingId}`,
    );
    await refuse(
      `UPDATE pending_collections SET status = 'rejected', decided_at = 'x', decided_by_name = 'y' WHERE id = ${pendingId}`,
    );
    await refuse(`UPDATE pending_collections SET decided_by_name = 'z' WHERE id = ${approvedId}`);
    await refuse(
      `UPDATE pending_collections SET status = 'pending', decided_at = NULL, decided_by_name = NULL, payment_id = NULL WHERE id = ${approvedId}`,
    );
    for (const id of [pendingId, approvedId]) await refuse(`DELETE FROM pending_collections WHERE id = ${id}`);
    await refuse(`INSERT INTO pending_collections (uid, student_id, instructor_staff_id, amount_paise, method, requested_at)
                  VALUES ('pc-small', 2, 1, 99, 'cash', 'x')`);
    await refuse(`INSERT INTO pending_collections (uid, student_id, instructor_staff_id, amount_paise, method, requested_at)
                  VALUES ('pc-bank', 2, 1, 100, 'bank', 'x')`);

    // The one change that passes: pending -> rejected with its reason and decided_*.
    await d1
      .prepare(
        `UPDATE pending_collections SET status = 'rejected', decided_at = 'now', decided_by_name = 'Priya', reject_reason = 'No'
          WHERE id = ${toRejectId}`,
      )
      .run();
    await refuse(`DELETE FROM pending_collections WHERE id = ${toRejectId}`);
    await refuse(`UPDATE pending_collections SET reject_reason = 'Other' WHERE id = ${toRejectId}`);
  });

  it('T-ROLE-23, T-ROLE-13, T-ISO-12: only staff and the Super Admin of the branch list or decide', async () => {
    const staffB = await signInAs('staff.b@test');
    const vehicle = await signInAs('vehicle.a@test');
    await collect(arun, 2, 100000);
    const pulikkalId = (await get(staff, '/api/pending-collections')).body.items[0].id as number;
    // The same numeric id may exist in both branches (T-ISO-12): branch2 gets rows until its id passes ours.
    let branch2Id = 0;
    for (let i = 0; branch2Id <= pulikkalId; i += 1) {
      branch2Id = await insertRequest(env.DB_BRANCH_BRANCH2, `pc-b2-${i}`, 2, 30000, 'upi');
    }
    const before = await facts();
    const beforeB2 = await facts(env.DB_BRANCH_BRANCH2);

    for (const session of [arun, vehicle]) {
      expect((await get(session, '/api/pending-collections')).status).toBe(403);
      expect((await post(session, `/api/pending-collections/${pulikkalId}/approve`)).status).toBe(403);
      expect((await post(session, `/api/pending-collections/${pulikkalId}/reject`, { reason: 'Not mine' })).status).toBe(403);
    }
    expect(await facts()).toEqual(before);

    // Each list holds only its own branch's requests.
    const listA = (await get(staff, '/api/pending-collections')).body.items;
    const listB = (await get(staffB, '/api/pending-collections')).body.items;
    expect(listA.map((c: Json) => c.amount_paise)).toEqual([100000]);
    expect(listB.every((c: Json) => c.amount_paise === 30000)).toBe(true);
    expect((await get(owner, '/api/pending-collections', { 'X-Branch': 'pulikkal' })).status).toBe(200);

    // The other branch's id does not exist here; the other branch cannot be named.
    expect((await post(staff, `/api/pending-collections/${branch2Id}/approve`)).status).toBe(404);
    const foreign = await post(staff, `/api/pending-collections/${pulikkalId}/approve`, undefined, { 'X-Branch': 'branch2' });
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe('BRANCH_FORBIDDEN');
    expect(await facts()).toEqual(before);

    // The approval writes only in pulikkal.
    expect((await post(staff, `/api/pending-collections/${pulikkalId}/approve`)).status).toBe(200);
    expect(await facts(env.DB_BRANCH_BRANCH2)).toEqual(beforeB2);
    expect((await facts())!.payments).toBe(before!.payments + 1);
  });

  it('T-DSH-19: COLLECTIONS_TO_APPROVE counts the waiting requests for staff and the Super Admin', async () => {
    const alertOf = async (session: Session, extra: Record<string, string> = {}) =>
      (await get(session, '/api/alerts', extra)).body.items.find((a: Json) => a.code === 'COLLECTIONS_TO_APPROVE');
    expect(await alertOf(staff)).toBeUndefined();
    const dashboardBefore = (await get(staff, '/api/dashboard')).body;

    await collect(arun, 2, 100000);
    await collect(arun, 4, 10000, 'upi');
    for (const alert of [await alertOf(staff), await alertOf(owner, { 'X-Branch': 'pulikkal' })]) {
      expect(alert).toEqual({
        code: 'COLLECTIONS_TO_APPROVE',
        level: 'warning',
        count: 2,
        message: '2 collections are waiting for your approval.',
        link: '/b/pulikkal/payments',
      });
    }
    expect((await get(arun, '/api/alerts')).status).toBe(403);
    // A waiting request changes no figure of the dashboard.
    const dashboardWaiting = (await get(staff, '/api/dashboard')).body;
    expect(dashboardWaiting.month).toEqual(dashboardBefore.month);
    expect(dashboardWaiting.now).toEqual(dashboardBefore.now);

    const items = (await get(staff, '/api/pending-collections')).body.items;
    await post(staff, `/api/pending-collections/${items[0].id}/reject`, { reason: 'Not taken' });
    expect((await alertOf(staff)).message).toBe('1 collection is waiting for your approval.');
    await post(staff, `/api/pending-collections/${items[1].id}/approve`);
    expect(await alertOf(staff)).toBeUndefined();
  });
});
