import { SELF, env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetTestClock, setTestClock } from '../../src/lib/time';
import { prepareEnqueue } from '../../src/wa/enqueue';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

async function gwPull(payload: unknown) {
  return SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GW_SECRET()}`,
    },
    body: JSON.stringify(payload),
  });
}

async function gwAck(payload: unknown) {
  return SELF.fetch('http://example.com/api/gateway/ack', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GW_SECRET()}`,
    },
    body: JSON.stringify(payload),
  });
}

describe('Phase 4 WA Limits, Estimate, Automations & Concurrent Pulls (T-WA-04, 05, T-WA-LIM-01..11, T-FEE-09, T-STU-16, 19, T-IMP-07)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    resetTestClock();
    setTestClock('2026-12-20T04:30:00Z'); // 10:00 IST (within 08:00-21:00 IST window)
  });

  it('T-FEE-09, T-STU-16, T-STU-19, T-IMP-07 & BR-WA-40/62: automations across create, payment, void, refund, collect, extra_classes, and import', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');
    const staffB = await signInAs('staff.b@test', 'web');
    const instA = await signInAs('instructor.a@test', 'web');

    // Branch B has no sender -> enqueue returns 'no_sender'.
    const stuB = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staffB, { 'Content-Type': 'application/json', 'Idempotency-Key': 'b-nosender-1' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Branch B Student',
        whatsapp: '9847222201',
        gender: 'female',
        dob: '2001-02-02',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(stuB.status).toBe(200);
    expect(((await stuB.json()) as { message: string }).message).toBe('no_sender');

    // Branch A student create with initial_payment -> queues welcome reporting payment (no separate payment_received).
    const stuARes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'wa-enrol-init' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Welcome With Pay',
        whatsapp: '9847222202',
        gender: 'male',
        dob: '2000-03-03',
        licence_class: 'LMV_MCWG',
        enrol_date: '2026-12-20',
        initial_payment: { amount_paise: 300000, method: 'cash' },
      }),
    });
    expect(stuARes.status).toBe(200);
    const stuAJson = (await stuARes.json()) as { student: { id: number }; message: string };
    expect(stuAJson.message).toBe('queued');
    const msgsA = (await (
      await SELF.fetch(`http://example.com/api/students/${stuAJson.student.id}/messages`, {
        headers: authHeaders(staffA),
      })
    ).json()) as { items: Array<{ template_kind: string; body: string }> };
    const nonGroupMsgsA = msgsA.items.filter(
      (m) => m.template_kind !== 'add_member' && m.template_kind !== 'group_invite',
    );
    expect(nonGroupMsgsA.map((m) => m.template_kind)).toEqual(['welcome']);
    expect(nonGroupMsgsA[0]!.body).toContain('₹3,000');

    // When welcome template is turned OFF, initial_payment falls back to queueing payment_received (BR-WA-40)!
    await SELF.fetch('http://example.com/api/wa/templates/welcome', {
      method: 'PUT',
      headers: authHeaders(owner, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({
        body: 'Welcome {student_name}',
        enabled: false,
      }),
    });
    const stuFallbackRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'wa-enrol-fb' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Welcome OffFallback',
        whatsapp: '9847222203',
        gender: 'male',
        dob: '2000-04-04',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        initial_payment: { amount_paise: 150000, method: 'upi' },
      }),
    });
    expect(stuFallbackRes.status).toBe(200);
    const stuFbJson = (await stuFallbackRes.json()) as { student: { id: number }; message: string };
    expect(stuFbJson.message).toBe('queued');
    const fbMsgs = (await (
      await SELF.fetch(`http://example.com/api/students/${stuFbJson.student.id}/messages`, {
        headers: authHeaders(staffA),
      })
    ).json()) as { items: Array<{ template_kind: string }> };
    expect(
      fbMsgs.items
        .filter((m) => m.template_kind !== 'add_member' && m.template_kind !== 'group_invite')
        .map((m) => m.template_kind),
    ).toEqual(['payment_received']);

    // Re-enable welcome template for import tests.
    await SELF.fetch('http://example.com/api/wa/templates/welcome', {
      method: 'PUT',
      headers: authHeaders(owner, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({
        body: 'Welcome {student_name} {student_code}',
        enabled: true,
      }),
    });

    // Normal import with send_welcome=true queues welcome messages (T-IMP-07); opening=true queues 0.
    const commitRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-wa-1',
        file_name: 'wa.csv',
        category: 'learning_licence',
        opening: false,
        send_welcome: true,
        include_duplicates: false,
        total_rows: 1,
        rows: [
          {
            row_no: 2,
            name: 'Imported One',
            whatsapp: '9847222204',
            gender: 'male',
            dob: '2001-01-01',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
          },
        ],
      }),
    });
    expect(commitRes.status).toBe(200);
    expect(await commitRes.json()).toMatchObject({ imported: 1, queued: 1 });

    // T-FEE-09: Void while payment_received is pending -> cancels it ('original_cancelled'); void after sent -> queues payment_cancelled.
    const payPendingRes = await SELF.fetch('http://example.com/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee09-1' }),
      body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
    });
    const payPending = (await payPendingRes.json()) as { payment: { id: number }; message: string };
    expect(payPendingRes.status, `payPendingRes: ${JSON.stringify(payPending)}`).toBe(200);
    expect(payPending.message).toBe('queued');

    const voidPendingRes = await SELF.fetch(`http://example.com/api/payments/${payPending.payment.id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Wrong amount entered' }),
    });
    const voidPending = (await voidPendingRes.json()) as { message: string };
    expect(voidPendingRes.status, `voidPendingRes: ${JSON.stringify(voidPending)}`).toBe(200);
    expect(voidPending.message).toBe('original_cancelled');

    // T-STU-16: wa_blocked student gets message='blocked' across collect / extra_classes / payments.
    await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ wa_blocked: true }),
    });
    const collectBlockedRes = await SELF.fetch('http://example.com/api/students/2/collect', {
      method: 'POST',
      headers: authHeaders(instA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-blk' }),
      body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
    });
    const collectBlocked = (await collectBlockedRes.json()) as { message?: string; request: { uid: string } };
    expect(collectBlockedRes.status, `collectBlockedRes: ${JSON.stringify(collectBlocked)}`).toBe(200);
    // D-133, BR-WA-41: a request queues nothing and answers no `message`; the approval answers the refusal
    // and is never stopped by it.
    expect(collectBlocked.message).toBeUndefined();
    const blockedRequest = await env.DB_BRANCH_PULIKKAL.prepare('SELECT id FROM pending_collections WHERE uid = ?1')
      .bind(collectBlocked.request.uid)
      .first<{ id: number }>();
    const approveBlockedRes = await SELF.fetch(
      `http://example.com/api/pending-collections/${blockedRequest!.id}/approve`,
      { method: 'POST', headers: authHeaders(staffA, { 'Idempotency-Key': 'col-blk-approve' }) },
    );
    const approveBlocked = (await approveBlockedRes.json()) as { message: string; payment: { id: number } };
    expect(approveBlockedRes.status, `approveBlockedRes: ${JSON.stringify(approveBlocked)}`).toBe(200);
    expect(approveBlocked.message).toBe('blocked');
    expect(
      await env.DB_BRANCH_PULIKKAL.prepare(
        "SELECT COUNT(*) AS n FROM wa_outbox WHERE related_type = 'payment' AND related_id = ?1",
      )
        .bind(approveBlocked.payment.id)
        .first<{ n: number }>(),
    ).toEqual({ n: 0 });

    // Re-allow WhatsApp on student 2 and add extra classes -> queues extra_classes!
    await SELF.fetch('http://example.com/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ wa_blocked: false }),
    });
    const extraHttpRes = await SELF.fetch('http://example.com/api/students/2/extra-classes', {
      method: 'POST',
      headers: authHeaders(instA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'ext-wa-1' }),
      body: JSON.stringify({ count: 2 }),
    });
    const extraRes = (await extraHttpRes.json()) as { message: string };
    expect(extraHttpRes.status, `extraHttpRes: ${JSON.stringify(extraRes)}`).toBe(200);
    expect(extraRes.message).toBe('queued');

    // Refund queues refund_issued with resolved receipt_no. D-136: an instructor's student (EP-STU-19) waits and
    // queues nothing; the welcome is queued when staff approve it (EP-STU-24).
    const refundRes = await SELF.fetch('http://example.com/api/students/2/refunds', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'ref-wa-1' }),
      body: JSON.stringify({ amount_paise: 10000, method: 'cash', reason: 'Schedule adjustment refund' }),
    });
    expect(refundRes.status).toBe(200);
    expect(((await refundRes.json()) as { message: string }).message).toBe('queued');

    const enrolForm = {
      category: 'learning_licence',
      name: 'Enrolled By Arun',
      whatsapp: '9847222205',
      gender: 'male',
      dob: '2002-02-02',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    const enrolRes = await SELF.fetch('http://example.com/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(instA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'enrol-wa-1' }),
      body: JSON.stringify(enrolForm),
    });
    expect(enrolRes.status).toBe(200);
    const enrolJson = (await enrolRes.json()) as { message?: string; pending_student: { id: number } };
    expect(enrolJson.message).toBeUndefined();
    const approveRes = await SELF.fetch(`http://example.com/api/pending-students/${enrolJson.pending_student.id}/approve`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'enrol-wa-1-ok' }),
      body: JSON.stringify(enrolForm),
    });
    expect(approveRes.status).toBe(200);
    expect(((await approveRes.json()) as { message: string }).message).toBe('queued');

    // Opening mode import queues 0 welcomes even if send_welcome=true is attempted.
    const openImpRes = await SELF.fetch('http://example.com/api/students/bulk/commit', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        import_uid: 'imp-wa-open',
        file_name: 'open.csv',
        category: 'learning',
        opening: true,
        send_welcome: true,
        include_duplicates: false,
        total_rows: 1,
        rows: [
          {
            row_no: 2,
            name: 'Opening One',
            whatsapp: '9847222206',
            gender: 'male',
            dob: '2001-01-01',
            enrol_date: '2026-11-20',
            amount_paid: '1000',
            classes_done: '2',
          },
        ],
      }),
    });
    expect(openImpRes.status).toBe(200);
    expect(await openImpRes.json()).toMatchObject({ imported: 1, queued: 0 });
  });

  it('T-WA-LIM-01..09, 11: quiet hours, hourly/daily caps, pause-all, autopause, estimate(), and concurrent pulls', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');

    // Drain any pending messages from prior test cleanly or set clock to 22:00 IST (outside 08:00-21:00).
    setTestClock('2026-12-20T16:30:00Z'); // 22:00 IST
    const pullQuiet = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    const quietJson = (await pullQuiet.json()) as { senders: Array<{ jobs: unknown[] }> };
    expect(quietJson.senders[0]!.jobs).toHaveLength(0);

    // Estimate at 22:00 IST -> spills_to_next_day = true (T-WA-LIM-08).
    const estQuiet = (await (
      await SELF.fetch('http://example.com/api/wa/estimate?count=1', { headers: authHeaders(staffA) })
    ).json()) as { spills_to_next_day: boolean; minutes: number };
    expect(estQuiet.spills_to_next_day).toBe(true);
    expect(estQuiet.minutes).toBeGreaterThan(0);

    // Reset clock to 10:00 IST and test EP-ADM-16 pause-all (T-WA-LIM-05).
    setTestClock('2026-12-20T04:30:00Z');
    await SELF.fetch('http://example.com/api/admin/wa/pause-all', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ paused: true }),
    });
    const estPaused = (await (
      await SELF.fetch('http://example.com/api/wa/estimate?count=2', { headers: authHeaders(staffA) })
    ).json()) as { minutes: number };
    expect(estPaused.minutes).toBe(-1);

    const pullPaused = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    expect(((await pullPaused.json()) as { senders: Array<{ jobs: unknown[] }> }).senders[0]!.jobs).toHaveLength(0);

    // Resume manually paused senders -> unpauses sender 1.
    await SELF.fetch('http://example.com/api/admin/wa/pause-all', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ paused: false }),
    });

    // T-WA-LIM-06: autopause after N consecutive failures. Set autopause_failures = 2, trigger 2 TIMEOUT acks.
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ autopause_failures: 2 }),
    });

    // Queue fresh payment messages to pull & fail twice.
    for (const k of ['ap-1', 'ap-2']) {
      await SELF.fetch('http://example.com/api/students/2/payments', {
        method: 'POST',
        headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': k }),
        body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
      });
    }

    const pFail1 = await gwPull({
      version: '0.1.0',
      max_jobs: 1,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    const jFail1 = ((await pFail1.json()) as { senders: Array<{ jobs: Array<{ uid: string; lease_token: string }> }> })
      .senders[0]!.jobs[0]!;
    await gwAck({
      uid: jFail1.uid,
      branch: 'pulikkal',
      lease_token: jFail1.lease_token,
      result: 'failed',
      error_code: 'TIMEOUT',
    });

    const pFail2 = await gwPull({
      version: '0.1.0',
      max_jobs: 1,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    const jFail2 = ((await pFail2.json()) as { senders: Array<{ jobs: Array<{ uid: string; lease_token: string }> }> })
      .senders[0]!.jobs[0]!;
    await gwAck({
      uid: jFail2.uid,
      branch: 'pulikkal',
      lease_token: jFail2.lease_token,
      result: 'failed',
      error_code: 'TIMEOUT',
    });

    const senderAfterAutoPause = (await (
      await SELF.fetch('http://example.com/api/admin/wa/senders/1', { headers: authHeaders(owner) })
    ).json()) as { paused: boolean; paused_reason: string | null; consecutive_failures: number };
    expect(senderAfterAutoPause).toMatchObject({
      paused: true,
      paused_reason: 'failures',
      consecutive_failures: 2,
    });

    // Unpausing restores consecutive_failures to 0.
    const unpaused = (await (
      await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
        method: 'PATCH',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ paused: false }),
      })
    ).json()) as { paused: boolean; consecutive_failures: number };
    expect(unpaused).toMatchObject({ paused: false, consecutive_failures: 0 });

    // T-WA-LIM-11: concurrent pulls do not double-lease the same rows or exceed max_jobs/per_hour.
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ per_hour: 5, per_day: 20 }),
    });
    const [conc1, conc2] = await Promise.all([
      gwPull({
        version: '0.1.0',
        max_jobs: 3,
        senders: [{ sender_id: 1, state: 'connected', ready: true }],
      }),
      gwPull({
        version: '0.1.0',
        max_jobs: 3,
        senders: [{ sender_id: 1, state: 'connected', ready: true }],
      }),
    ]);
    const c1Jobs = ((await conc1.json()) as { senders: Array<{ jobs: Array<{ uid: string }> }> }).senders[0]!.jobs;
    const c2Jobs = ((await conc2.json()) as { senders: Array<{ jobs: Array<{ uid: string }> }> }).senders[0]!.jobs;
    const allUids = [...c1Jobs.map((j) => j.uid), ...c2Jobs.map((j) => j.uid)];
    expect(new Set(allUids).size).toBe(allUids.length);
  });

  it('T-WA-04, T-WA-14, T-WA-LIM-03/04, EP-WA-09 & BR-WA-42 void-after-sent: dedupe, retries exhausted, caps, mark-sent', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');

    // T-WA-04: Duplicate dedupe_key inserts only 1 wa_outbox row.
    const dup1 = await prepareEnqueue({
      d1: env.DB_BRANCH_PULIKKAL,
      waSenderId: 1,
      kind: 'welcome',
      student: {
        id: 2,
        uid: 'PLK-stu-2',
        name: 'Vikram',
        code: 'PLK-00002',
        whatsapp: '9847011202',
        wa_blocked: 0,
        wa_invalid: 0,
      },
      values: { branch_name: 'Pulikkal', branch_phone: '9847000000' },
      dedupeKey: 'dedupe-test-key',
      actor: { id: 2, name: 'Priya' },
    });
    const dup2 = await prepareEnqueue({
      d1: env.DB_BRANCH_PULIKKAL,
      waSenderId: 1,
      kind: 'welcome',
      student: {
        id: 2,
        uid: 'PLK-stu-2',
        name: 'Vikram',
        code: 'PLK-00002',
        whatsapp: '9847011202',
        wa_blocked: 0,
        wa_invalid: 0,
      },
      values: { branch_name: 'Pulikkal', branch_phone: '9847000000' },
      dedupeKey: 'dedupe-test-key',
      actor: { id: 2, name: 'Priya' },
    });
    await env.DB_BRANCH_PULIKKAL.batch([dup1.statement!, dup2.statement!]);
    const dupCount = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM wa_outbox WHERE dedupe_key = 'dedupe-test-key'`,
    ).first<{ c: number }>();
    expect(dupCount?.c).toBe(1);

    // T-WA-14 & EP-WA-09: Exhaust 3 attempts with DISCONNECTED -> status 'failed', then mark-sent via EP-WA-09.
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ autopause_failures: 10, per_hour: 100, per_day: 500 }),
    });
    const paySentRes = await SELF.fetch('http://example.com/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'pay-sent-void' }),
      body: JSON.stringify({ amount_paise: 10000, method: 'upi' }),
    });
    const paySent = (await paySentRes.json()) as { payment: { id: number } };

    // Ack sent on first pulled job (or exhaust retries on payment message).
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      if (attempt > 1) {
        setTestClock(new Date(Date.parse('2026-12-20T04:30:00Z') + attempt * 15 * 60_000));
      }
      const p = await gwPull({
        version: '0.1.0',
        max_jobs: 1,
        senders: [{ sender_id: 1, state: 'connected', ready: true }],
      });
      const j = ((await p.json()) as { senders: Array<{ jobs: Array<{ uid: string; lease_token: string }> }> })
        .senders[0]!.jobs[0]!;
      await gwAck({
        uid: j.uid,
        branch: 'pulikkal',
        lease_token: j.lease_token,
        result: 'failed',
        error_code: 'DISCONNECTED',
      });
    }

    const failedList = (await (
      await SELF.fetch('http://example.com/api/wa/outbox?status=failed', { headers: authHeaders(staffA) })
    ).json()) as { items: Array<{ id: number; attempts: number }> };
    expect(failedList.items.some((r) => r.attempts === 3)).toBe(true);

    const marked = await SELF.fetch(`http://example.com/api/wa/outbox/${failedList.items[0]!.id}/mark-sent`, {
      method: 'POST',
      headers: authHeaders(staffA),
    });
    expect(marked.status).toBe(200);
    expect(((await marked.json()) as { status: string }).status).toBe('sent_manual');

    // BR-WA-42 void AFTER payment_received was already sent -> queues payment_cancelled.
    const payOutbox = (await (
      await SELF.fetch(
        `http://example.com/api/wa/outbox?related_type=payment&related_id=${paySent.payment.id}`,
        { headers: authHeaders(staffA) },
      )
    ).json()) as { items: Array<{ uid: string }> };
    if (payOutbox.items[0]) {
      await env.DB_BRANCH_PULIKKAL.prepare(
        `UPDATE wa_outbox SET status = 'sent', sent_at = '2026-12-20T04:31:00Z' WHERE uid = ?1`,
      )
        .bind(payOutbox.items[0].uid)
        .run();
    }
    const voidAfter = await SELF.fetch(`http://example.com/api/payments/${paySent.payment.id}/void`, {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Void after sent' }),
    });
    expect(await voidAfter.json()).toMatchObject({ message: 'queued' });

    // T-WA-LIM-03 & T-WA-LIM-04: hourly & daily caps block pulls when reached.
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ per_hour: 1, per_day: 20, paused: false }),
    });
    const capPull1 = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    const capJobs = ((await capPull1.json()) as { senders: Array<{ jobs: Array<{ uid: string; lease_token: string }> }> })
      .senders[0]!.jobs;
    expect(capJobs.length).toBeLessThanOrEqual(1);
    if (capJobs[0]) {
      await gwAck({
        uid: capJobs[0].uid,
        branch: 'pulikkal',
        lease_token: capJobs[0].lease_token,
        result: 'sent',
        wa_message_id: 'wamid-cap',
      });
    }
    const capPullBlocked = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    expect(((await capPullBlocked.json()) as { senders: Array<{ jobs: unknown[] }> }).senders[0]!.jobs).toHaveLength(0);

    // EP-WA-01 status endpoint returns queue counts and gateway_online boolean.
    const statusRes = await SELF.fetch('http://example.com/api/wa/status', {
      headers: authHeaders(staffA),
    });
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({
      gateway_online: true,
      sender: { status: 'connected' },
    });

    // T-WA-LIM-09 & docs/06 §7.1: 60 messages at 10:00 IST (~120m) and at 20:30 IST (15 tonight, ~09:30 tomorrow).
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ per_hour: 30, per_day: 150, gap_min_s: 10, gap_max_s: 30 }),
    });
    await env.DB_BRANCH_PULIKKAL.prepare(
      `UPDATE wa_outbox SET status = 'cancelled' WHERE status IN ('pending', 'leased')`,
    ).run();
    await env.DB_CENTRAL.prepare(`DELETE FROM wa_send_counts`).run();

    setTestClock('2026-12-20T04:30:00Z'); // 10:00 IST
    const est10am = (await (
      await SELF.fetch('http://example.com/api/wa/estimate?count=60', { headers: authHeaders(staffA) })
    ).json()) as { minutes: number; spills_to_next_day: boolean };
    expect(est10am.spills_to_next_day).toBe(false);
    expect(est10am.minutes).toBeGreaterThanOrEqual(110);
    expect(est10am.minutes).toBeLessThanOrEqual(130);

    setTestClock('2026-12-20T15:00:00Z'); // 20:30 IST -> 15 tonight (20:30..21:00) + 45 tomorrow (08:00..09:30)
    const est2030 = (await (
      await SELF.fetch('http://example.com/api/wa/estimate?count=60', { headers: authHeaders(staffA) })
    ).json()) as { minutes: number; finishes_at: string; spills_to_next_day: boolean };
    expect(est2030.spills_to_next_day).toBe(true);
    expect(est2030.finishes_at).toBe('2026-12-21T04:00:00.000Z'); // 09:30 IST

    // EP-WA-07 & EP-WA-09 refuse 'skipped' rows with 409 WRONG_STATUS (docs/06 §3.2).
    const skipPay = (await (
      await SELF.fetch('http://example.com/api/students/2/payments', {
        method: 'POST',
        headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'skip-guard-1' }),
        body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
      })
    ).json()) as { payment: { id: number } };
    const skippedIdRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT id FROM wa_outbox WHERE related_type = 'payment' AND related_id = ?1`,
    )
      .bind(skipPay.payment.id)
      .first<{ id: number }>();
    await env.DB_BRANCH_PULIKKAL.prepare(`UPDATE wa_outbox SET status = 'skipped' WHERE id = ?1`)
      .bind(skippedIdRow!.id)
      .run();
    expect(
      (
        await SELF.fetch(`http://example.com/api/wa/outbox/${skippedIdRow!.id}/retry`, {
          method: 'POST',
          headers: authHeaders(staffA),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await SELF.fetch(`http://example.com/api/wa/outbox/${skippedIdRow!.id}/mark-sent`, {
          method: 'POST',
          headers: authHeaders(staffA),
        })
      ).status,
    ).toBe(409);
  });
});
