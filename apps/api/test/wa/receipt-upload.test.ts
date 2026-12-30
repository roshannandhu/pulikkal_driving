import { env, SELF } from 'cloudflare:test';
import type { User } from '@pulikkal/shared/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { deleteBranchStudent } from '../../src/modules/students/delete.service';
import { receiptFileKey, receiptUploadWait } from '../../src/wa/receipt-file';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-138: the browser's receipt PDF for the payment's WhatsApp (EP-PAY-16, EP-GW-05, delete with the student).
// T-PDF-05, T-PDF-06, T-PDF-07.
type Session = Awaited<ReturnType<typeof signInAs>>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'local-dev-secret';
const pulikkal = () => env.DB_BRANCH_PULIKKAL;
const bucket = () => env.FILES_PULIKKAL;
const pdf = (tag: string) => new TextEncoder().encode(`%PDF-1.4\n% ${tag}\n%%EOF\n`);
const DEFAULT_WAIT = { ...receiptUploadWait };

let keySeq = 0;
async function post(session: Session, path: string, body?: unknown) {
  const res = await SELF.fetch(`http://example.com${path}`, {
    method: 'POST',
    headers: authHeaders(session, {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      'Idempotency-Key': `d138-${(keySeq += 1)}`,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as Json };
}

async function upload(session: Session, paymentId: number, bytes: Uint8Array, name = 'Receipt.pdf') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), name);
  const res = await SELF.fetch(`http://example.com/api/payments/${paymentId}/receipt-pdf`, {
    method: 'POST',
    headers: authHeaders(session),
    body: form,
  });
  const text = await res.text();
  return { status: res.status, code: text ? (JSON.parse(text) as Json).error?.code : undefined };
}

async function pay(session: Session, studentId: number, amount = 10000) {
  const res = await post(session, `/api/students/${studentId}/payments`, { amount_paise: amount, method: 'cash' });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const id = res.body.payment.id as number;
  const row = await pulikkal().prepare('SELECT uid FROM payments WHERE id = ?1').bind(id).first<{ uid: string }>();
  return { id, uid: row!.uid, receiptNo: res.body.payment.receipt_no as string };
}

async function stored(uid: string) {
  const obj = await bucket().get(receiptFileKey(uid));
  return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
}

/** Leases the payment's pending payment_received row and returns its EP-GW-05 address. */
async function leaseReceiptRow(paymentUid: string) {
  await pulikkal()
    .prepare(
      "UPDATE wa_outbox SET status = 'cancelled' WHERE status = 'pending' AND (payment_uid IS NULL OR payment_uid != ?1)",
    )
    .bind(paymentUid)
    .run();
  const res = await SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify({ version: 'test', max_jobs: 10, senders: [{ sender_id: 1, state: 'connected', ready: true }] }),
  });
  expect(res.status).toBe(200);
  const jobs = ((await res.json()) as { senders: Array<{ sender_id: number; jobs: Json[] }> }).senders.find(
    (s) => s.sender_id === 1,
  )!.jobs;
  const job = jobs.find((j) => j.attachment);
  expect(job, JSON.stringify(jobs)).toBeTruthy();
  const url = new URL(job!.attachment.url);
  return url.pathname + url.search;
}

const media = (path: string) =>
  SELF.fetch(`http://example.com${path}`, { headers: { Authorization: `Bearer ${GW_SECRET()}` } });

describe('The browser receipt PDF for WhatsApp (D-138)', () => {
  let staff: Session;
  let arun: Session;
  let ravi: Session;

  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
    staff = await signInAs('staff.a@test');
    arun = await signInAs('instructor.a@test');
    ravi = await signInAs('vehicle.a@test');
  });
  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
    Object.assign(receiptUploadWait, DEFAULT_WAIT, { maxWaitMs: 0 });
  });
  afterAll(() => {
    Object.assign(receiptUploadWait, DEFAULT_WAIT);
    resetTestClock();
  });

  it('T-PDF-05: EP-PAY-16 keeps the first PDF of a payment of the branch, for staff only, and writes nothing in D1', async () => {
    const payment = await pay(staff, 2);
    const audits = async () =>
      (await pulikkal().prepare('SELECT COUNT(*) AS n FROM audit_log').first<{ n: number }>())!.n;
    const auditsBefore = await audits();

    expect(await upload(staff, payment.id, pdf('first'))).toEqual({ status: 204, code: undefined });
    expect(await stored(payment.uid)).toEqual(pdf('first'));
    // The first upload wins.
    expect((await upload(staff, payment.id, pdf('second'))).status).toBe(204);
    expect(await stored(payment.uid)).toEqual(pdf('first'));
    expect(await audits()).toBe(auditsBefore);

    // Roles.
    expect((await upload(arun, payment.id, pdf('x'))).status).toBe(403);
    expect((await upload(ravi, payment.id, pdf('x'))).status).toBe(403);

    // Kind, cancelled, unknown id.
    const refund = await post(staff, '/api/students/2/refunds', { amount_paise: 5000, method: 'cash', reason: 'Part refund' });
    expect(refund.status).toBe(200);
    expect(await upload(staff, refund.body.refund?.id ?? refund.body.payment.id, pdf('r'))).toEqual({
      status: 409,
      code: 'WRONG_STATUS',
    });
    const voided = await pay(staff, 2);
    expect((await post(staff, `/api/payments/${voided.id}/void`, { reason: 'Typed twice by mistake' })).status).toBe(200);
    expect(await upload(staff, voided.id, pdf('v'))).toEqual({ status: 409, code: 'WRONG_STATUS' });
    expect(await upload(staff, 999_999, pdf('n'))).toEqual({ status: 404, code: 'NOT_FOUND' });

    // Type and size.
    const fresh = await pay(staff, 2);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    expect(await upload(staff, fresh.id, png)).toEqual({ status: 422, code: 'FILE_TYPE' });
    expect(await upload(staff, fresh.id, new TextEncoder().encode('hello'))).toEqual({ status: 422, code: 'FILE_TYPE' });
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(pdf('big'));
    expect(await upload(staff, fresh.id, big)).toEqual({ status: 422, code: 'FILE_TOO_LARGE' });
    expect(await stored(fresh.uid)).toBeNull();
    expect((await env.FILES_BRANCH2.list({ prefix: 'receipts/' })).objects).toEqual([]);
  });

  it('T-PDF-06: EP-GW-05 serves the uploaded PDF, waits for a late one, and draws the D-134 PDF when none comes', async () => {
    // Uploaded before the gateway asks.
    const a = await pay(staff, 2);
    const pathA = await leaseReceiptRow(a.uid);
    expect((await upload(staff, a.id, pdf('uploaded'))).status).toBe(204);
    const resA = await media(pathA);
    expect(resA.status).toBe(200);
    expect(resA.headers.get('Content-Disposition')).toBe(`attachment; filename="Receipt-${a.receiptNo}.pdf"`);
    expect(new Uint8Array(await resA.arrayBuffer())).toEqual(pdf('uploaded'));

    // The upload arrives while EP-GW-05 waits (the payment is young: the test clock has not moved).
    Object.assign(receiptUploadWait, { maxWaitMs: 5_000, stepMs: 50 });
    const b = await pay(staff, 2);
    const pathB = await leaseReceiptRow(b.uid);
    const pending = media(pathB);
    await new Promise((r) => setTimeout(r, 300));
    expect((await upload(staff, b.id, pdf('late'))).status).toBe(204);
    const resB = await pending;
    expect(new Uint8Array(await resB.arrayBuffer())).toEqual(pdf('late'));

    // No upload comes: after the wait, the D-134 PDF drawn by the server.
    Object.assign(receiptUploadWait, { maxWaitMs: 300, stepMs: 50 });
    const c = await pay(staff, 2);
    const pathC = await leaseReceiptRow(c.uid);
    const startC = Date.now();
    const resC = await media(pathC);
    const bytesC = new Uint8Array(await resC.arrayBuffer());
    expect(resC.status).toBe(200);
    expect(Date.now() - startC).toBeGreaterThanOrEqual(250);
    expect(new TextDecoder().decode(bytesC.slice(0, 5))).toBe('%PDF-');
    expect(bytesC.byteLength).toBeGreaterThan(500); // a drawn page, not one of the tiny test uploads

    // An old payment is not waited for.
    Object.assign(receiptUploadWait, { maxWaitMs: 5_000, stepMs: 50 });
    const d = await pay(staff, 2);
    const pathD = await leaseReceiptRow(d.uid);
    setTestClock(new Date(new Date(DEFAULT_TEST_CLOCK).getTime() + 60_000).toISOString());
    const startD = Date.now();
    const resD = await media(pathD);
    expect(resD.status).toBe(200);
    expect(Date.now() - startD).toBeLessThan(2_000);
  });

  it('T-PDF-07: deleting a student removes their receipt files after the batch; a failing removal is logged and the delete stands', async () => {
    const mkStudent = async (name: string, whatsapp: string) => {
      const res = await post(staff, '/api/students', {
        category: 'learning_licence',
        name,
        whatsapp,
        gender: 'male',
        dob: '1999-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        confirm: ['DUPLICATE_PHONE'],
      });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.student as { id: number; code: string };
    };
    const s1 = await mkStudent('D138 Delete One', '9847138001');
    const p1 = await pay(staff, s1.id);
    const p2 = await pay(staff, s1.id);
    const other = await pay(staff, 2);
    for (const p of [p1, p2, other]) expect((await upload(staff, p.id, pdf(p.uid))).status).toBe(204);

    const del = await SELF.fetch(`http://example.com/api/students/${s1.id}`, {
      method: 'DELETE',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: s1.code, reason: 'Entered twice by mistake' }),
    });
    expect(del.status).toBe(204);
    expect(await stored(p1.uid)).toBeNull();
    expect(await stored(p2.uid)).toBeNull();
    expect(await stored(other.uid)).toEqual(pdf(other.uid));

    // The bucket refuses: the student is still deleted, and one line is logged.
    const s2 = await mkStudent('D138 Delete Two', '9847138002');
    await pay(staff, s2.id);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = { delete: async () => Promise.reject(new Error('R2 down')) } as unknown as R2Bucket;
    await expect(
      deleteBranchStudent(
        pulikkal(),
        { id: 2, name: 'Priya', role: 'staff' } as User,
        'web',
        s2.id,
        { code: s2.code, reason: 'Entered twice by mistake' },
        failing,
      ),
    ).resolves.toBeUndefined();
    expect(await pulikkal().prepare('SELECT id FROM students WHERE id = ?1').bind(s2.id).first()).toBeNull();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(`receipt files of student ${s2.id} not removed`));
    errorSpy.mockRestore();
  });
});
