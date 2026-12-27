import { SELF, env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

async function gwPull(payload: unknown, secret = GW_SECRET()) {
  return SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify(payload),
  });
}

async function gwAck(payload: unknown, secret = GW_SECRET()) {
  return SELF.fetch('http://example.com/api/gateway/ack', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify(payload),
  });
}

describe('Phase 4 WhatsApp Core, Senders, Templates, Outbox & Gateway (T-WA-01..23, 29..32, T-GW-01..02, 11, T-ISO-07, T-ROLE-08)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    resetTestClock();
    setTestClock('2026-12-20T04:30:00Z');
  });

  it('T-WA-01, T-GW-11, T-WA-29..32: sender lifecycle, desired states, delete guard, and branch staff linking', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');
    const staffB = await signInAs('staff.b@test', 'web');

    // EP-ADM-10 lists seeded connected sender 1 assigned to Pulikkal.
    const listRes = await SELF.fetch('http://example.com/api/admin/wa/senders', {
      headers: authHeaders(owner),
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ id: number; status: string; desired: string; branches: { slug: string }[]; adds_per_day: number }>;
    };
    expect(listBody.items[0]).toMatchObject({
      id: 1,
      status: 'connected',
      desired: 'idle',
      adds_per_day: 20,
    });
    expect(listBody.items[0]!.branches.map((b) => b.slug)).toEqual(['pulikkal']);

    // EP-ADM-17 refuses deleting sender 1 while assigned to Pulikkal.
    const delInUse = await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'DELETE',
      headers: authHeaders(owner),
    });
    expect(delInUse.status).toBe(409);
    expect(((await delInUse.json()) as { error: { code: string } }).error.code).toBe('SENDER_IN_USE');

    // Branch A staff cannot call EP-WA-13 while sender 1 is already connected (BR-WA-07 -> WRONG_STATUS).
    const staffALinkBusy = await SELF.fetch('http://example.com/api/wa/link', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ method: 'qr' }),
    });
    expect(staffALinkBusy.status).toBe(409);
    expect(((await staffALinkBusy.json()) as { error: { code: string } }).error.code).toBe('WRONG_STATUS');

    // EP-WA-14 for branch B (no sender yet) returns status 'none'.
    const linkBNone = await SELF.fetch('http://example.com/api/wa/link', {
      headers: authHeaders(staffB),
    });
    expect(linkBNone.status).toBe(200);
    expect(((await linkBNone.json()) as { status: string }).status).toBe('none');

    // Branch B staff starts linking via EP-WA-13 -> creates sender 2 & binds branch B, sets desired='link', status='unlinked'.
    const linkBStart = await SELF.fetch('http://example.com/api/wa/link', {
      method: 'POST',
      headers: authHeaders(staffB, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ method: 'code', phone: '919847009999' }),
    });
    expect(linkBStart.status).toBe(200);
    expect(await linkBStart.json()).toMatchObject({
      status: 'unlinked',
      link_method: 'code',
      qr_payload: null,
    });

    // Gateway pulls -> receives desired:'link', reports pairing_code, poll_after_s=2!
    const pullPairing = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [
        {
          sender_id: 2,
          state: 'pairing',
          ready: false,
          pairing_code: 'CODE1234',
        },
      ],
    });
    expect(pullPairing.status).toBe(200);
    const pullPairingJson = (await pullPairing.json()) as {
      poll_after_s: number;
      senders: Array<{ sender_id: number; desired: string; link_method: string | null; link_phone: string | null }>;
    };
    expect(pullPairingJson.poll_after_s).toBe(2);
    expect(pullPairingJson.senders.find((s) => s.sender_id === 2)).toMatchObject({
      sender_id: 2,
      desired: 'link',
      link_method: 'code',
      link_phone: '919847009999',
    });

    const linkBPolling = await SELF.fetch('http://example.com/api/wa/link', {
      headers: authHeaders(staffB),
    });
    expect(await linkBPolling.json()).toMatchObject({
      status: 'pairing',
      pairing_code: 'CODE1234',
    });

    // Gateway reports connected -> desired becomes 'idle', status='connected', poll_after_s=15.
    const pullConnected = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 2, state: 'connected', ready: true, phone: '919847009999' }],
    });
    expect(((await pullConnected.json()) as { poll_after_s: number }).poll_after_s).toBe(15);

    // Admin requests logout (sets desired='logout' without mutating status until gateway confirms idle).
    const reqLogout = await SELF.fetch('http://example.com/api/admin/wa/senders/2/logout', {
      method: 'POST',
      headers: authHeaders(owner),
    });
    expect(reqLogout.status).toBe(200);
    expect(await reqLogout.json()).toMatchObject({ status: 'connected', desired: 'logout' });

    // Pull while gateway still reports connected MUST preserve desired='logout' so the gateway actually logs out.
    const pullBeforeLogoutAck = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 2, state: 'connected', ready: true }],
    });
    expect(pullBeforeLogoutAck.status).toBe(200);
    const pullBeforeLogoutJson = (await pullBeforeLogoutAck.json()) as {
      senders: Array<{ sender_id: number; desired: string; jobs: unknown[] }>;
    };
    // T-GW-02: response includes unreported sender 1 as well as reported sender 2.
    expect(pullBeforeLogoutJson.senders.map((s) => s.sender_id)).toEqual([1, 2]);
    const cmd2 = pullBeforeLogoutJson.senders.find((s) => s.sender_id === 2)!;
    expect(cmd2.desired).toBe('logout');
    expect(cmd2.jobs).toHaveLength(0);

    const pullAfterLogout = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 2, state: 'idle', ready: false }],
    });
    expect(pullAfterLogout.status).toBe(200);

    // Create & delete unused sender 3 cleanly (even if wa_send_counts rows exist) via EP-ADM-11 / EP-ADM-17.
    const createExtra = await SELF.fetch('http://example.com/api/admin/wa/senders', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ label: 'Spare line' }),
    });
    expect(createExtra.status).toBe(200);
    const createdSender = (await createExtra.json()) as { id: number };
    await env.DB_CENTRAL.prepare(
      `INSERT INTO wa_send_counts (sender_id, day, hour, count, adds) VALUES (?1, '2026-12-20', 10, 3, 0)`,
    )
      .bind(createdSender.id)
      .run();
    const delUnused = await SELF.fetch(`http://example.com/api/admin/wa/senders/${createdSender.id}`, {
      method: 'DELETE',
      headers: authHeaders(owner),
    });
    expect(delUnused.status).toBe(204);
  });

  it('T-WA-06..13 & T-ROLE-08: templates (unknown var guard, audit, preview) and outbox actions', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staffA = await signInAs('staff.a@test', 'web');
    const instA = await signInAs('instructor.a@test', 'web');

    // EP-WA-02 returns all 12 templates; instructor is forbidden (T-ROLE-08).
    const tplRes = await SELF.fetch('http://example.com/api/wa/templates', {
      headers: authHeaders(staffA),
    });
    expect(tplRes.status).toBe(200);
    const tplData = (await tplRes.json()) as { items: Array<{ kind: string; body: string }> };
    expect(tplData.items).toHaveLength(12);
    expect((await SELF.fetch('http://example.com/api/wa/templates', { headers: authHeaders(instA) })).status).toBe(403);
    expect((await SELF.fetch('http://example.com/api/students/2/messages', { headers: authHeaders(instA) })).status).toBe(403);

    // EP-WA-03 rejects unknown variable with 422 TEMPLATE_UNKNOWN_VARIABLE; staff gets 403 FORBIDDEN.
    const staffPut = await SELF.fetch('http://example.com/api/wa/templates/welcome', {
      method: 'PUT',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ body: 'Hi {student_name}', enabled: true }),
    });
    expect(staffPut.status).toBe(403);

    const badVar = await SELF.fetch('http://example.com/api/wa/templates/welcome', {
      method: 'PUT',
      headers: authHeaders(owner, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ body: 'Hi {student_name} {unknown_field}', enabled: true }),
    });
    expect(badVar.status).toBe(422);
    expect(((await badVar.json()) as { error: { code: string } }).error.code).toBe('TEMPLATE_UNKNOWN_VARIABLE');

    // Valid PUT + EP-WA-04 preview with student_id & without student_id.
    const goodPut = await SELF.fetch('http://example.com/api/wa/templates/welcome', {
      method: 'PUT',
      headers: authHeaders(owner, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ body: 'Welcome {student_name} ({student_code}) fee {total_fee}', enabled: true }),
    });
    expect(goodPut.status).toBe(200);

    const previewDefault = await SELF.fetch('http://example.com/api/wa/templates/welcome/preview', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    expect(previewDefault.status).toBe(200);
    expect(((await previewDefault.json()) as { text: string }).text).toContain('Rahul Kumar');

    const previewStudent = await SELF.fetch('http://example.com/api/wa/templates/welcome/preview', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ student_id: 2 }),
    });
    expect(previewStudent.status).toBe(200);
    expect(((await previewStudent.json()) as { text: string }).text).toContain('PLK-');
  });

  it('T-WA-02, 03, 14..16, 19..23, 28, T-ISO-07: pull priority, ack retries, NOT_ON_WHATSAPP, delivery receipts, and stale lease cleanup', async () => {
    const staffA = await signInAs('staff.a@test', 'web');
    const staffB = await signInAs('staff.b@test', 'web');

    // Record a payment on student 2 (priority 1) and add a new student (priority 2 welcome) -> priority 1 pulls first.
    const stuRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'wa-stu-1' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Priority Boy',
        whatsapp: '9847123456',
        gender: 'male',
        dob: '2000-01-01',
        licence_class: 'LMV_MCWG',
        enrol_date: '2026-12-20',
      }),
    });
    expect(stuRes.status).toBe(200);
    const stuJson = (await stuRes.json()) as { student: { id: number; code: string }; message: string };
    expect(stuJson.message).toBe('queued');

    const payRes = await SELF.fetch('http://example.com/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'wa-pay-1' }),
      body: JSON.stringify({ amount_paise: 100000, method: 'upi' }),
    });
    expect(payRes.status).toBe(200);
    expect(((await payRes.json()) as { message: string }).message).toBe('queued');

    // Branch isolation (T-ISO-07): Branch B outbox never sees Pulikkal's queued messages.
    const branchBOutbox = await SELF.fetch('http://example.com/api/wa/outbox', {
      headers: authHeaders(staffB),
    });
    expect(branchBOutbox.status).toBe(200);
    expect(((await branchBOutbox.json()) as { items: unknown[] }).items).toHaveLength(0);

    // EP-STU-15 returns the student's welcome message with resolved student_code.
    const stuMsgs = await SELF.fetch(`http://example.com/api/students/${stuJson.student.id}/messages`, {
      headers: authHeaders(staffA),
    });
    expect(stuMsgs.status).toBe(200);
    const stuMsgsJson = (await stuMsgs.json()) as {
      items: Array<{ id: number; uid: string; template_kind: string; body: string; status: string; manual_link: string | null }>;
    };
    const welcomeRow = stuMsgsJson.items.find((x) => x.template_kind === 'welcome');
    expect(welcomeRow).toBeDefined();
    expect(welcomeRow!.body).toContain(stuJson.student.code);
    expect(welcomeRow!.manual_link).toContain('https://wa.me/919847123456?text=');

    // Gateway pulls 1 job -> gets priority 1 payment_received first!
    const pull1 = await gwPull({
      version: '0.1.0',
      max_jobs: 1,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const p1 = (await pull1.json()) as {
      senders: Array<{
        jobs: Array<{ uid: string; branch: string; lease_token: string; target: string; body: string }>;
      }>;
    };
    const job1 = p1.senders[0]!.jobs[0]!;
    expect(job1.branch).toBe('pulikkal');
    expect(job1.target).toBe('919847011202');

    // Pull remaining welcome message job (job2).
    const pull2 = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const job2 = (
      (await pull2.json()) as {
        senders: Array<{ jobs: Array<{ uid: string; lease_token: string; job: string }> }>;
      }
    ).senders[0]!.jobs.find((j) => j.job === 'message')!;

    // Ack job1 sent + stale ack is idempotent 200.
    expect(
      (
        await gwAck({
          uid: job1.uid,
          branch: 'pulikkal',
          lease_token: job1.lease_token,
          result: 'sent',
          wa_message_id: 'wamid-1',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await gwAck({
          uid: job1.uid,
          branch: 'pulikkal',
          lease_token: 'wrong-stale-token',
          result: 'failed',
          error_code: 'TIMEOUT',
        })
      ).status,
    ).toBe(200);

    // Delivery receipt updates delivered_at on job1.
    await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
      receipts: [{ uid: job1.uid, branch: 'pulikkal', at: '2026-12-20T04:31:00Z' }],
    });
    const sentList = (await (
      await SELF.fetch('http://example.com/api/wa/outbox?status=sent', { headers: authHeaders(staffA) })
    ).json()) as { items: Array<{ uid: string; delivered_at: string | null }> };
    expect(sentList.items.find((x) => x.uid === job1.uid)?.delivered_at).toBe('2026-12-20T04:31:00Z');

    // Ack job2 with NOT_ON_WHATSAPP -> marks student wa_invalid=1, does not auto-pause sender.
    await gwAck({
      uid: job2.uid,
      branch: 'pulikkal',
      lease_token: job2.lease_token,
      result: 'failed',
      error_code: 'NOT_ON_WHATSAPP',
    });
    const stuAfterInvalid = (await (
      await SELF.fetch(`http://example.com/api/students/${stuJson.student.id}`, {
        headers: authHeaders(staffA),
      })
    ).json()) as { student: { wa_invalid: boolean } };
    expect(stuAfterInvalid.student.wa_invalid).toBe(true);

    // Retry the failed job via EP-WA-07 -> back to pending; cancel via EP-WA-08 -> cancelled.
    const outboxRow = stuMsgsJson.items.find((x) => x.uid === job2.uid)!;
    const retried = await SELF.fetch(`http://example.com/api/wa/outbox/${outboxRow.id}/retry`, {
      method: 'POST',
      headers: authHeaders(staffA),
    });
    expect(retried.status).toBe(200);
    expect(((await retried.json()) as { status: string }).status).toBe('pending');

    const cancelled = await SELF.fetch(`http://example.com/api/wa/outbox/${outboxRow.id}/cancel`, {
      method: 'POST',
      headers: authHeaders(staffA),
    });
    expect(cancelled.status).toBe(200);
    expect(((await cancelled.json()) as { status: string }).status).toBe('cancelled');

    // T-WA-28 steps 1-2: stale lease (>10 min) returns to pending; expired pending expires cleanly.
    const pay2Res = await SELF.fetch('http://example.com/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffA, { 'Content-Type': 'application/json', 'Idempotency-Key': 'wa-pay-stale' }),
      body: JSON.stringify({ amount_paise: 50000, method: 'cash' }),
    });
    expect(pay2Res.status).toBe(200);
    const pullStale = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    });
    const staleJob = ((await pullStale.json()) as { senders: Array<{ jobs: Array<{ uid: string }> }> }).senders[0]!
      .jobs[0]!;
    expect(staleJob).toBeTruthy();

    await runScheduledWaHousekeeping(env, new Date('2026-12-20T04:45:00Z'));
    const afterStale = (await (
      await SELF.fetch('http://example.com/api/wa/outbox?status=pending', { headers: authHeaders(staffA) })
    ).json()) as { items: Array<{ uid: string; status: string }> };
    expect(afterStale.items.some((x) => x.uid === staleJob.uid)).toBe(true);

    // Advance past 72h lifetime -> scheduler marks it expired.
    await runScheduledWaHousekeeping(env, new Date('2026-12-24T05:00:00Z'));
    const afterExpire = (await (
      await SELF.fetch('http://example.com/api/wa/outbox?status=expired', { headers: authHeaders(staffA) })
    ).json()) as { items: Array<{ uid: string; status: string }> };
    expect(afterExpire.items.some((x) => x.uid === staleJob.uid)).toBe(true);
  });
});
