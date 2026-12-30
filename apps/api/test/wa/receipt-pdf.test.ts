import { env, SELF } from 'cloudflare:test';
import { gatewayJobSchema } from '@pulikkal/shared/schemas/gateway';
import { PDFDocument } from 'pdf-lib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { prepareEnqueue } from '../../src/wa/enqueue';
import { buildReceiptPdf } from '../../src/wa/receipt-pdf';
import { receiptUploadWait } from '../../src/wa/receipt-file';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-134: the receipt PDF of a payment_received message (BR-WA-65, docs/03 §3.9, docs/05 EP-GW-01 and
// EP-GW-05, docs/12 S32). T-PDF-01 to T-PDF-04, T-WA-37, T-WA-38, T-GW-19.
type Session = Awaited<ReturnType<typeof signInAs>>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'local-dev-secret';
const pulikkal = () => env.DB_BRANCH_PULIKKAL;
const one = <T = Json>(d1: D1Database, sqlText: string, ...binds: unknown[]) =>
  d1
    .prepare(sqlText)
    .bind(...binds)
    .first<T>();

let keySeq = 0;
async function post(session: Session, path: string, body?: unknown) {
  const res = await SELF.fetch(`http://example.com${path}`, {
    method: 'POST',
    headers: authHeaders(session, {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      'Idempotency-Key': `d134-${(keySeq += 1)}`,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Json };
}

async function pay(session: Session, studentId: number, body: Json) {
  const res = await post(session, `/api/students/${studentId}/payments`, body);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const row = await one<{ id: number; uid: string }>(
    pulikkal(),
    'SELECT id, uid FROM payments WHERE receipt_no = ?1',
    res.body.payment.receipt_no,
  );
  return { ...row!, receiptNo: res.body.payment.receipt_no as string };
}

async function pull() {
  const res = await SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify({
      version: 'test',
      max_jobs: 10,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { senders: Array<{ sender_id: number; jobs: Json[] }> };
  return body.senders.find((s) => s.sender_id === 1)!.jobs;
}

/** What a reader of the PDF sees: every string the page draws, one per line (content streams inflated). */
async function pdfText(pdf: Uint8Array): Promise<string> {
  const raw = Array.from(pdf, (b) => String.fromCharCode(b)).join('');
  const lines: string[] = [];
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const data = Uint8Array.from(m[1]!, (ch) => ch.charCodeAt(0));
    let content: string;
    try {
      const inflated = new Response(
        new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')),
      );
      content = new TextDecoder('latin1').decode(await inflated.arrayBuffer());
    } catch {
      continue;
    }
    for (const t of content.matchAll(/<([0-9A-Fa-f]*)>\s*Tj/g)) {
      const bytes = t[1]!.match(/../g) ?? [];
      lines.push(
        bytes
          .map((h) =>
            h.toUpperCase() === '85' ? '…' : String.fromCharCode(Number.parseInt(h, 16)),
          )
          .join(''),
      );
    }
  }
  return lines.join('\n');
}

const endsWithEof = (pdf: Uint8Array) =>
  new TextDecoder().decode(pdf.slice(-16)).trimEnd().endsWith('%%EOF');
const startsWithPdf = (pdf: Uint8Array) => new TextDecoder().decode(pdf.slice(0, 5)) === '%PDF-';

async function writeCounts() {
  const counts = await one(
    pulikkal(),
    `SELECT (SELECT COUNT(*) FROM wa_outbox) AS outbox, (SELECT COUNT(*) FROM audit_log) AS audits,
            (SELECT COUNT(*) FROM payments) AS payments,
            (SELECT group_concat(status) FROM (SELECT status FROM wa_outbox ORDER BY id)) AS statuses`,
  );
  const r2 =
    (await env.FILES_PULIKKAL.list()).objects.length +
    (await env.FILES_BRANCH2.list()).objects.length;
  return { ...counts, r2 };
}

describe('Receipt PDF on payment_received (D-134)', () => {
  let staff: Session;
  let arun: Session;
  let staffToken: Session;

  const defaultWait = receiptUploadWait.maxWaitMs;
  beforeAll(async () => {
    // D-138: these rows get no browser upload, so EP-GW-05 draws at once instead of waiting for one.
    receiptUploadWait.maxWaitMs = 0;
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
    staff = await signInAs('staff.a@test');
    staffToken = await signInAs('staff.a@test', 'android');
    arun = await signInAs('instructor.a@test');
    await pulikkal()
      .prepare("UPDATE settings SET value_json = ?1 WHERE key = 'profile'")
      .bind(
        JSON.stringify({
          name: 'Pulikkal Motor Driving School',
          short_name: 'Pulikkal',
          address: 'Main Road, Malappuram',
          phone: '9847012345',
        }),
      )
      .run();
  });
  beforeEach(() => setTestClock(DEFAULT_TEST_CLOCK));
  afterAll(() => {
    receiptUploadWait.maxWaitMs = defaultWait;
    resetTestClock();
  });

  it('T-PDF-01: the server draws a valid one-page A5 receipt with the figures of EP-PAY-04', async () => {
    const payment = await pay(staff, 2, {
      amount_paise: 200000,
      method: 'upi',
      reference: 'UPI-REF-77',
    });
    const pdf = await buildReceiptPdf(pulikkal(), payment.uid);
    expect(pdf).not.toBeNull();
    expect(pdf!.fileName).toBe(`Receipt-${payment.receiptNo}.pdf`);
    expect(startsWithPdf(pdf!.bytes)).toBe(true);
    expect(endsWithEof(pdf!.bytes)).toBe(true);

    const doc = await PDFDocument.load(pdf!.bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(420);
    expect(Math.round(height)).toBe(595);

    const receipt = (await (
      await SELF.fetch(`http://example.com/api/payments/${payment.id}`, {
        headers: authHeaders(staff),
      })
    ).json()) as Json;
    const student = await one(pulikkal(), 'SELECT name, code FROM students WHERE id = 2');
    const text = await pdfText(pdf!.bytes);
    const rs = (paise: number) => `Rs. ${new Intl.NumberFormat('en-IN').format(paise / 100)}`;
    for (const expected of [
      'RECEIPT',
      payment.receiptNo,
      '20 Dec 2026',
      student!.name,
      student!.code,
      'Rs. 2,000',
      'UPI · UPI-REF-77',
      'Fee payment',
      'Total fee',
      'Paid to date',
      'Balance',
      rs(receipt.money.total_fee_paise),
      rs(receipt.money.paid_paise),
      rs(receipt.money.balance_paise),
      'PULIKKAL MOTOR DRIVING SCHOOL',
      'Main Road, Malappuram · 9847012345',
      'Received by Priya',
      'This is a computer-generated receipt.',
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain('CANCELLED');
  });

  it('T-PDF-02: a character the Latin font cannot draw is "?", and the file is still valid', async () => {
    await pulikkal().prepare("UPDATE students SET name = 'അനു Anu Kumar' WHERE id = 2").run();
    const payment = await pay(staff, 2, {
      amount_paise: 50000,
      method: 'cash',
      note: 'Paid in cash 👍 thanks',
    });
    const pdf = await buildReceiptPdf(pulikkal(), payment.uid);
    expect(startsWithPdf(pdf!.bytes) && endsWithEof(pdf!.bytes)).toBe(true);
    expect((await PDFDocument.load(pdf!.bytes)).getPageCount()).toBe(1);
    const text = await pdfText(pdf!.bytes);
    expect(text).toContain('??? Anu Kumar');
    expect(text).toContain('Paid in cash ? thanks');
    expect(text).not.toMatch(/[ഀ-ൿ]/);
  });

  it('T-PDF-03: a refund reads REFUND RECEIPT with a minus amount; a cancelled payment carries CANCELLED and who and why', async () => {
    const refund = await post(staff, '/api/students/2/refunds', {
      amount_paise: 50000,
      method: 'cash',
      reason: 'Part of the fee given back',
    });
    expect(refund.status).toBe(200);
    const refundUid = (await one<{ uid: string }>(
      pulikkal(),
      'SELECT uid FROM payments WHERE receipt_no = ?1',
      refund.body.payment.receipt_no,
    ))!.uid;
    const refundText = await pdfText((await buildReceiptPdf(pulikkal(), refundUid))!.bytes);
    expect(refundText).toContain('REFUND RECEIPT');
    expect(refundText).toContain('-Rs. 500');
    expect(refundText).toContain('Refund');
    expect(refundText).not.toContain('CANCELLED');

    const voided = await post(staff, '/api/payments/2/void', {
      reason: 'Entered against the wrong student',
    });
    expect(voided.status).toBe(200);
    const cancelled = (await buildReceiptPdf(pulikkal(), 'PLK-pay-2'))!;
    const text = (await pdfText(cancelled.bytes)).replace(/\n/g, ' ');
    expect(text).toContain('CANCELLED');
    expect(text).toContain('Cancelled on 20 Dec 2026 by Priya: Entered against the wrong student');
    expect(text).toContain('RECEIPT');
    expect(text).toContain('Rs. 2,000');
  });

  it('T-PDF-04: renders in a row write nothing, and a branch database draws only its own payments', async () => {
    const before = await writeCounts();
    for (let i = 0; i < 20; i += 1) {
      const pdf = await buildReceiptPdf(pulikkal(), 'PLK-pay-1');
      expect(startsWithPdf(pdf!.bytes)).toBe(true);
    }
    // The other branch's payment is not in this branch's database: nothing is drawn for it.
    expect(
      await one(env.DB_BRANCH_BRANCH2, "SELECT uid FROM payments WHERE uid = 'PM2-pay-1'"),
    ).not.toBeNull();
    expect(await buildReceiptPdf(pulikkal(), 'PM2-pay-1')).toBeNull();
    expect(await writeCounts()).toEqual(before);
  });

  it('T-WA-37: only payment_received rows carry the receipt, and both columns go together', async () => {
    const attachments = () =>
      pulikkal()
        .prepare(
          'SELECT template_kind, attachment_kind, payment_uid, dedupe_key FROM wa_outbox ORDER BY id',
        )
        .all<Json>()
        .then((r) => r.results);

    const staffPayment = await pay(staff, 2, {
      amount_paise: 100000,
      method: 'upi',
      reference: 'UPI-37',
    });

    // An instructor's request and its rejection queue nothing; the approval queues payment_received.
    const outboxBefore = (await attachments()).length;
    expect(
      (await post(arun, '/api/students/2/collect', { amount_paise: 50000, method: 'cash' })).status,
    ).toBe(200);
    const [first] = (
      (await (
        await SELF.fetch('http://example.com/api/pending-collections', {
          headers: authHeaders(staff),
        })
      ).json()) as Json
    ).items;
    expect(
      (
        await post(staff, `/api/pending-collections/${first.id}/reject`, {
          reason: 'Not received yet',
        })
      ).status,
    ).toBe(200);
    expect((await attachments()).length).toBe(outboxBefore);
    expect(
      (await post(arun, '/api/students/2/collect', { amount_paise: 60000, method: 'cash' })).status,
    ).toBe(200);
    const [second] = (
      (await (
        await SELF.fetch('http://example.com/api/pending-collections', {
          headers: authHeaders(staff),
        })
      ).json()) as Json
    ).items;
    const approved = await post(staff, `/api/pending-collections/${second.id}/approve`);
    expect(approved.status).toBe(200);
    const approvedUid = (await one<{ uid: string }>(
      pulikkal(),
      'SELECT uid FROM payments WHERE id = ?1',
      approved.body.payment.id,
    ))!.uid;

    // A cancellation, a refund and a fee reminder stay text only.
    expect(
      (await post(staff, '/api/payments/1/void', { reason: 'Typed twice by mistake' })).status,
    ).toBe(200);
    expect(
      (
        await post(staff, '/api/students/2/refunds', {
          amount_paise: 20000,
          method: 'cash',
          reason: 'Part refund',
        })
      ).status,
    ).toBe(200);
    expect((await post(staff, '/api/students/4/remind')).status).toBe(200);

    const rows = await attachments();
    const byKind = (kind: string) => rows.filter((r) => r.template_kind === kind);
    expect(byKind('payment_received')).toEqual([
      {
        template_kind: 'payment_received',
        attachment_kind: 'receipt',
        payment_uid: staffPayment.uid,
        dedupe_key: `pay:${staffPayment.uid}`,
      },
      {
        template_kind: 'payment_received',
        attachment_kind: 'receipt',
        payment_uid: approvedUid,
        dedupe_key: `pay:${approvedUid}`,
      },
    ]);
    for (const kind of ['payment_cancelled', 'refund_issued', 'fee_reminder']) {
      expect(byKind(kind).length, kind).toBeGreaterThan(0);
      for (const row of byKind(kind))
        expect([row.attachment_kind, row.payment_uid]).toEqual([null, null]);
    }

    // prepareEnqueue refuses one column without the other.
    await expect(
      prepareEnqueue({
        d1: pulikkal(),
        waSenderId: 1,
        kind: 'payment_received',
        student: { id: 2, name: 'X', whatsapp: '9847000002', wa_blocked: 0, wa_invalid: 0 },
        values: {},
        dedupeKey: 'pay:none',
        actor: { id: 1, name: 'Owner' },
      }),
    ).rejects.toThrow(/paymentUid/);
  });

  it('T-WA-38: a pulled payment_received job carries the receipt address; a text job carries null', async () => {
    await pulikkal()
      .prepare("UPDATE wa_outbox SET status = 'cancelled' WHERE status = 'pending'")
      .run();
    const payment = await pay(staff, 2, { amount_paise: 100000, method: 'cash' });
    expect((await post(staff, '/api/students/4/remind')).status).toBe(200);
    const paymentRow = await one<{ uid: string }>(
      pulikkal(),
      'SELECT uid FROM wa_outbox WHERE dedupe_key = ?1',
      `pay:${payment.uid}`,
    );
    const textRow = await one<{ uid: string }>(
      pulikkal(),
      "SELECT uid FROM wa_outbox WHERE template_kind = 'fee_reminder' AND status = 'pending'",
    );

    const jobs = await pull();
    const withPdf = jobs.find((j) => j.uid === paymentRow!.uid)!;
    const text = jobs.find((j) => j.uid === textRow!.uid)!;
    expect(withPdf.attachment).toEqual({
      url: `http://example.com/api/gateway/media/${paymentRow!.uid}?branch=pulikkal&lease_token=${withPdf.lease_token}`,
      filename: `Receipt-${payment.receiptNo}.pdf`,
      mime: 'application/pdf',
    });
    expect(new URL(withPdf.attachment.url).pathname).toBe(`/api/gateway/media/${paymentRow!.uid}`);
    expect(text.attachment).toBeNull();
    expect(withPdf.body).toMatch(/[ഀ-ൿ]/);
    expect(text.body).toMatch(/[ഀ-ൿ]/);
    expect(gatewayJobSchema.safeParse(withPdf).success).toBe(true);
    expect(gatewayJobSchema.safeParse(text).success).toBe(true);
    expect(gatewayJobSchema.safeParse({ ...text, extra: 1 }).success).toBe(false);
  });

  it('T-GW-19: EP-GW-05 hands the PDF only for a leased row of that branch, with the secret, and writes nothing', async () => {
    await pulikkal()
      .prepare("UPDATE wa_outbox SET status = 'cancelled' WHERE status = 'pending'")
      .run();
    const payment = await pay(staff, 2, { amount_paise: 100000, method: 'cash' });
    expect((await post(staff, '/api/students/4/remind')).status).toBe(200);
    const jobs = await pull();
    const withPdf = jobs.find((j) => j.attachment)!;
    const text = jobs.find((j) => !j.attachment)!;
    // A leased row of branch2, and two leased rows whose payment is not there (the student was deleted, D-120).
    await env.DB_BRANCH_BRANCH2.prepare(
      `INSERT INTO wa_outbox (uid, template_kind, target_type, target, body, priority, send_after, status, lease_token,
                              dedupe_key, attachment_kind, payment_uid, created_at)
       VALUES ('gw19-b2', 'payment_received', 'phone', '919847000004', 'x', 1, '2026-12-20T00:00:00Z', 'leased', 'tok-b2',
               'gw19-b2', 'receipt', 'PM2-pay-1', '2026-12-20T00:00:00Z')`,
    ).run();
    await pulikkal()
      .prepare(
        `INSERT INTO wa_outbox (uid, template_kind, target_type, target, body, priority, send_after, status, lease_token,
                                dedupe_key, attachment_kind, payment_uid, created_at)
         VALUES ('gw19-gone', 'payment_received', 'phone', '919847000002', 'x', 1, '2026-12-20T00:00:00Z', 'leased', 'tok-gone',
                 'gw19-gone', 'receipt', 'payment-of-a-deleted-student', '2026-12-20T00:00:00Z')`,
      )
      .run();
    const before = await writeCounts();

    const media = (
      path: string,
      headers: Record<string, string> = { Authorization: `Bearer ${GW_SECRET()}` },
    ) => SELF.fetch(`http://example.com${path}`, { headers });
    const path = new URL(withPdf.attachment.url);
    const ok = await media(path.pathname + path.search);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Content-Type')).toBe('application/pdf');
    expect(ok.headers.get('Cache-Control')).toBe('no-store');
    expect(ok.headers.get('Content-Disposition')).toBe(
      `attachment; filename="Receipt-${payment.receiptNo}.pdf"`,
    );
    const bytes = new Uint8Array(await ok.arrayBuffer());
    expect(startsWithPdf(bytes) && endsWithEof(bytes)).toBe(true);
    expect(await pdfText(bytes)).toContain(payment.receiptNo);

    const statusOf = async (p: string, headers?: Record<string, string>) =>
      (await media(p, headers)).status;
    const good = path.pathname + path.search;
    expect(await statusOf(good, {})).toBe(401);
    expect(await statusOf(good, authHeaders(staff))).toBe(401);
    expect(await statusOf(good, authHeaders(staffToken))).toBe(401);
    expect(await statusOf(`${path.pathname}?branch=pulikkal&lease_token=wrong`)).toBe(404);
    expect(await statusOf(`${path.pathname}?branch=pulikkal`)).toBe(404);
    expect(
      await statusOf(
        `/api/gateway/media/${text.uid}?branch=pulikkal&lease_token=${text.lease_token}`,
      ),
    ).toBe(404);
    expect(await statusOf('/api/gateway/media/gw19-b2?branch=pulikkal&lease_token=tok-b2')).toBe(
      404,
    );
    expect(await statusOf('/api/gateway/media/gw19-b2?branch=branch2&lease_token=tok-b2')).toBe(
      200,
    );
    expect(
      await statusOf('/api/gateway/media/gw19-gone?branch=pulikkal&lease_token=tok-gone'),
    ).toBe(404);
    expect(await statusOf('/api/gateway/media/no-such-row?branch=pulikkal&lease_token=x')).toBe(
      404,
    );
    expect(
      await statusOf(`${path.pathname}?branch=nowhere&lease_token=${withPdf.lease_token}`),
    ).toBe(404);
    expect(await writeCounts()).toEqual(before);
  });
});
