import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

async function gwPull(payload: unknown) {
  return SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify(payload),
  });
}

async function gwAck(payload: unknown) {
  return SELF.fetch('http://example.com/api/gateway/ack', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GW_SECRET()}` },
    body: JSON.stringify(payload),
  });
}

async function connectSender1(addsPerDay: number) {
  await env.DB_CENTRAL.prepare(
    `UPDATE wa_senders
        SET status = 'connected', desired = 'idle', paused = 0, paused_reason = NULL,
            consecutive_failures = 0, autopause_failures = 5, adds_per_day = ?1
      WHERE id = 1`,
  )
    .bind(addsPerDay)
    .run();
  await env.DB_CENTRAL.prepare('DELETE FROM wa_send_counts WHERE sender_id = 1').run();
  await gwPull({
    version: '0.1.0',
    max_jobs: 5,
    senders: [{ sender_id: 1, state: 'connected', ready: false, phone: '919847000000' }],
  });
}

describe('Phase 5 Groups & Learner Placement (T-GRP-01..31, T-STU-11..12, T-DSH-12, T-WA-24..26, T-WA-LIM-01)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET wa_invalid = 0 WHERE id != 11").run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-GRP-01..22, T-STU-11..12, T-WA-26, T-DSH-12 (adds_per_day = 0): batch periods, group creation job, placement steps, manual move/remove, vCard alerts, and send-link', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');
    const instructor = await signInAs('instructor.a@test', 'web');
    await connectSender1(0);

    // Save first_member_phone in groups setting (SA only per T-ROLE-11).
    const setRes = await SELF.fetch('http://example.com/api/settings/groups', {
      method: 'PUT',
      headers: authHeaders(owner, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name_pattern: '{branch} {gender} {month} {year}',
        first_member_phone: '9847099999',
      }),
    });
    expect(setRes.status).toBe(200);

    // T-GRP-01 & D-102: >120 day batch allowed; queues create_group jobs for male & female and places unplaced passed students.
    // Seed student #2 (male, passed 2026-12-05), #3 (female, passed 2026-12-03), #14/#15 are licence_issued past students (excluded by BR-GRP-08).
    const batchRes = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-dec-apr',
      }),
      body: JSON.stringify({
        start_date: '2026-12-01',
        end_date: '2027-04-30',
      }),
    });
    expect(batchRes.status).toBe(200);
    const batchJson = (await batchRes.json()) as {
      groups: Array<{ id: number; name: string; gender: string; wa_status: string; direct_add: boolean }>;
      placed: number;
    };
    expect(batchJson.groups).toHaveLength(2);
    expect(batchJson.groups[0]!.name).toBe('Pulikkal Boys Dec 2026');
    expect(batchJson.groups[1]!.name).toBe('Pulikkal Girls Dec 2026');
    expect(batchJson.groups[0]!.wa_status).toBe('creating');
    expect(batchJson.groups[0]!.direct_add).toBe(false);
    // Students #2, #3, and #10 all have learners_passed_on in [2026-12-01, 2027-04-30] and are not past.
    expect(batchJson.placed).toBe(3);

    const maleGroupId = batchJson.groups[0]!.id;
    const femaleGroupId = batchJson.groups[1]!.id;

    // Overlap rejection (BR-GRP-01).
    const overlapRes = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-overlap-1',
      }),
      body: JSON.stringify({ start_date: '2027-01-15', end_date: '2027-02-15' }),
    });
    expect(overlapRes.status).toBe(409);
    expect(((await overlapRes.json()) as { error: { code: string } }).error.code).toBe(
      'GROUP_PERIOD_OVERLAP',
    );

    // T-GRP-03: Gateway pulls create_group jobs and acks male as ready, female as failed.
    const pullRes = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    expect(pullRes.status).toBe(200);
    const pullJson = (await pullRes.json()) as {
      senders: Array<{
        sender_id: number;
        jobs: Array<{ uid: string; branch: string; lease_token: string; job: string; target: string; body: string }>;
      }>;
    };
    const createJobs = pullJson.senders[0]!.jobs.filter((j) => j.job === 'create_group');
    expect(createJobs).toHaveLength(2);
    expect(createJobs[0]!.target).toBe('919847099999');

    // Ack male success -> ready + BR-GRP-04 sends invite link (adds_per_day = 0).
    const maleJob = createJobs.find((j) => j.body === 'Pulikkal Boys Dec 2026')!;
    const femaleJob = createJobs.find((j) => j.body === 'Pulikkal Girls Dec 2026')!;
    await gwAck({
      uid: maleJob.uid,
      branch: maleJob.branch,
      lease_token: maleJob.lease_token,
      result: 'sent',
      group: { jid: '1203630001@g.us', invite_link: 'https://chat.whatsapp.com/BOYSDEC26' },
    });

    // Reject female -> failed (`T-GRP-13`) and verify alert GROUP_FAILED shows + name unlock allows rename while failed.
    await gwAck({
      uid: femaleJob.uid,
      branch: femaleJob.branch,
      lease_token: femaleJob.lease_token,
      result: 'failed',
      error_code: 'REJECTED',
      error: 'WhatsApp rejected group create',
    });

    const alertsRes = await SELF.fetch('http://example.com/api/alerts', {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(alertsRes.status).toBe(200);
    const alerts = ((await alertsRes.json()) as { items: Array<{ code: string; count: number | null }> }).items;
    expect(alerts.some((a) => a.code === 'GROUP_FAILED' && a.count === 1)).toBe(true);
    // GROUP_TO_ADD counts females waiting in failed group (#3, #10).
    expect(alerts.some((a) => a.code === 'GROUP_TO_ADD' && a.count === 2)).toBe(true);

    // T-GRP-02: Male group is `ready`, so renaming is refused (`GROUP_NAME_LOCKED`); failed female allows rename + paste link -> `manual` brings in waiting members!
    const lockedRename = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Renamed Boys' }),
    });
    expect(lockedRename.status).toBe(422);
    expect(((await lockedRename.json()) as { error: { code: string } }).error.code).toBe(
      'GROUP_NAME_LOCKED',
    );

    const pasteLinkRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name: 'Pulikkal Girls Manual',
        invite_link: 'https://chat.whatsapp.com/GIRLSDEC26',
      }),
    });
    expect(pasteLinkRes.status).toBe(200);
    const pasteJson = (await pasteLinkRes.json()) as {
      group: { wa_status: string; waiting_count: number; invited_count: number };
      brought_in: number;
    };
    expect(pasteJson.group.wa_status).toBe('manual');
    // Student #3 (not blocked) received invite link (brought_in=1); student #10 (wa_blocked=1) stayed waiting_count=1!
    expect(pasteJson.brought_in).toBe(1);
    expect(pasteJson.group.waiting_count).toBe(1);
    expect(pasteJson.group.invited_count).toBe(1);

    // EP-STU-20 (`T-GRP-12`): staff sees options, instructor sees only suggested_id!
    const stGroupsStaff = await SELF.fetch(
      'http://example.com/api/students/learners-passed/groups?passed_on=2026-12-15',
      { headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }) },
    );
    expect(stGroupsStaff.status).toBe(200);
    const staffChoices = (await stGroupsStaff.json()) as {
      male: { suggested_id: number | null; options: Array<{ id: number; direct_add: boolean }> };
    };
    expect(staffChoices.male.suggested_id).toBe(maleGroupId);
    expect(staffChoices.male.options).toHaveLength(1);
    expect(staffChoices.male.options[0]!.direct_add).toBe(false);

    const stGroupsInstr = await SELF.fetch(
      'http://example.com/api/students/learners-passed/groups?passed_on=2026-12-15',
      { headers: authHeaders(instructor, { 'X-Branch': 'pulikkal' }) },
    );
    expect(stGroupsInstr.status).toBe(200);

    // T-STU-11, T-GRP-04..06: EP-STU-07 places student #1 (male) -> link_sent, #8 (no_gender) -> unplaced, #11 (no_app_no) -> skipped, #13 (no_licence) -> skipped, #2 (already_passed) -> skipped!
    // Wrong gender group choice is VALIDATION:
    const badChoiceRes = await SELF.fetch('http://example.com/api/students/learners-passed', {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        student_ids: [1],
        passed_on: '2026-12-15',
        male_group_id: femaleGroupId,
      }),
    });
    expect(badChoiceRes.status).toBe(400);

    const passRes = await SELF.fetch('http://example.com/api/students/learners-passed', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'pass-batch-1',
      }),
      body: JSON.stringify({
        student_ids: [1, 8, 11, 13, 2],
        passed_on: '2026-12-15',
      }),
    });
    expect(passRes.status).toBe(200);
    const passJson = (await passRes.json()) as {
      updated: number;
      placed: Array<{ student: { id: number }; group: { id: number }; step: string }>;
      unplaced: Array<{ student: { id: number }; reason: string }>;
      skipped: Array<{ student: { id: number }; reason: string }>;
    };
    expect(passJson.updated).toBe(2);
    expect(passJson.placed).toMatchObject([{ student: { id: 1 }, group: { id: maleGroupId }, step: 'link_sent' }]);
    expect(passJson.unplaced).toMatchObject([{ student: { id: 8 }, reason: 'no_gender' }]);
    expect(passJson.skipped.map((s) => `${s.student.id}:${s.reason}`).sort()).toEqual([
      '11:no_app_no',
      '13:no_licence',
      '2:already_passed',
    ]);

    // Instructor marks #12 (own student with app no) as learners_passed -> EP-STU-18 returns placement!
    const instrPassRes = await SELF.fetch('http://example.com/api/students/12/stage', {
      method: 'POST',
      headers: authHeaders(instructor, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-16' }),
    });
    expect(instrPassRes.status).toBe(200);
    const instrPassJson = (await instrPassRes.json()) as {
      placement: { group: { id: number }; step: string } | null;
      unplaced: string | null;
    };
    expect(instrPassJson.placement).toMatchObject({
      group: { id: maleGroupId },
      step: 'link_sent',
    });
    expect(instrPassJson.unplaced).toBeNull();

    // T-GRP-09, 11: Manual add of female (#6) to male group triggers GENDER_MISMATCH unless confirmed; moving #6 later to femaleGroup removes from maleGroup.
    const mismatchRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-mismatch',
      }),
      body: JSON.stringify({ student_ids: [6] }),
    });
    expect(mismatchRes.status).toBe(409);
    const confirmAddRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-confirm',
      }),
      body: JSON.stringify({ student_ids: [6], confirm: ['GENDER_MISMATCH'] }),
    });
    expect(confirmAddRes.status).toBe(200);
    expect(await confirmAddRes.json()).toEqual({ added: 1, moved: 0 });

    const moveRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-move-female',
      }),
      body: JSON.stringify({ student_ids: [6] }),
    });
    expect(moveRes.status).toBe(200);
    expect(await moveRes.json()).toEqual({ added: 0, moved: 1 });

    // T-GRP-18..22: mark-added toggles wa_added_at & counts, send-invites enforces already_today, and remove deletes membership.
    const markRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members/mark-added`, {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ student_ids: [1], added: true }),
    });
    expect(markRes.status).toBe(200);
    const markJson = (await markRes.json()) as { group: { added_count: number } };
    expect(markJson.group.added_count).toBe(1);

    const inviteDryRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/send-invites`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-invite-dry',
      }),
      body: JSON.stringify({ student_ids: [1, 2], dry_run: true }),
    });
    expect(inviteDryRes.status).toBe(200);
    const inviteDryJson = (await inviteDryRes.json()) as {
      queued: number;
      skipped: Array<{ reason: string }>;
    };
    expect(inviteDryJson.queued).toBe(0);
    // Both already received group_invite today!
    expect(inviteDryJson.skipped.map((s) => s.reason)).toEqual(['already_today', 'already_today']);

    // EP-WA-11 send-template welcome once/day dedupe check
    const sendTplRes = await SELF.fetch('http://example.com/api/wa/send-template', {
      method: 'POST',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'wa-send-tpl-1',
      }),
      body: JSON.stringify({ kind: 'welcome', student_ids: [1, 10], dry_run: false }),
    });
    expect(sendTplRes.status).toBe(200);
    const sendTplJson = (await sendTplRes.json()) as { queued: number; skipped: Array<{ reason: string }> };
    expect(sendTplJson.queued).toBe(1);
    expect(sendTplJson.skipped).toMatchObject([{ reason: 'blocked' }]);

    const delRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/members/6`, {
      method: 'DELETE',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(delRes.status).toBe(204);
  });

  it('T-GRP-23..31 & T-WA-LIM-01 (adds_per_day > 0): direct add_member queue, acks (added, ADD_REFUSED, NOT_GROUP_ADMIN, NOT_ON_WHATSAPP), daily limit, and EP-GRP-10 skips', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender1(2); // daily limit = 2 direct adds

    // Create batch with pasted links so both groups are immediately usable (`manual`).
    const batchRes = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-dir-1',
      }),
      body: JSON.stringify({
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        male_invite_link: 'https://chat.whatsapp.com/MDEC26',
        female_invite_link: 'https://chat.whatsapp.com/FDEC26',
      }),
    });
    const batchJson = (await batchRes.json()) as {
      groups: Array<{ id: number; wa_status: string; direct_add: boolean }>;
      placed: number;
    };
    expect(batchRes.status, JSON.stringify(batchJson)).toBe(200);
    const maleGroupId = batchJson.groups[0]!.id;
    const femaleGroupId = batchJson.groups[1]!.id;
    expect(batchJson.groups[0]!.direct_add).toBe(true);

    // Seed placed #2 (male, already passed) + #3 (female, passed) + #10 (female, blocked) = 3 students;
    // with adds_per_day = 2, #2 and #3 queue `add_member` and `adds` count reaches 2!
    const addsCount = await env.DB_CENTRAL.prepare(
      'SELECT COALESCE(SUM(adds), 0) AS total FROM wa_send_counts WHERE sender_id = 1',
    ).first<{ total: number }>();
    expect(addsCount?.total).toBe(2);

    // EP-STU-07 for #1 and #7 (two active males): limit_reached because adds_per_day (2) is full!
    const limitPassRes = await SELF.fetch('http://example.com/api/students/learners-passed', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'pass-dir-limit',
      }),
      body: JSON.stringify({ student_ids: [1, 7], passed_on: '2026-12-18' }),
    });
    const limitPassJson = (await limitPassRes.json()) as {
      placed: Array<{ student: { id: number }; step: string }>;
    };
    expect(limitPassRes.status, JSON.stringify(limitPassJson)).toBe(200);
    expect(limitPassJson.placed.every((p) => p.step === 'limit_reached')).toBe(true);

    // Pull & ack the 2 queued add_member jobs (#2 -> ADD_REFUSED, #3 -> added):
    const pull1 = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const jobs1 = ((await pull1.json()) as {
      senders: Array<{ jobs: Array<{ uid: string; branch: string; lease_token: string; job: string; target: string }> }>;
    }).senders[0]!.jobs;
    const addJobs1 = jobs1.filter((j) => j.job === 'add_member');
    expect(addJobs1).toHaveLength(2);

    const jobMale2 = addJobs1.find((j) => j.target.endsWith('11202'))!;
    const jobFemale3 = addJobs1.find((j) => j.target.endsWith('11203'))!;

    // Verify BR-WA-54: EP-WA-07..09 refuse add_member rows with WRONG_STATUS!
    const outboxMale2 = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT id FROM wa_outbox WHERE uid = ?1',
    )
      .bind(jobMale2.uid)
      .first<{ id: number }>();
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE wa_outbox SET status = 'failed' WHERE id = ?1")
      .bind(outboxMale2!.id)
      .run();
    const retryAddRes = await SELF.fetch(`http://example.com/api/wa/outbox/${outboxMale2!.id}/retry`, {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(retryAddRes.status).toBe(409);
    expect(((await retryAddRes.json()) as { error: { code: string } }).error.code).toBe(
      'WRONG_STATUS',
    );
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE wa_outbox SET status = 'leased' WHERE id = ?1")
      .bind(outboxMale2!.id)
      .run();

    // Ack #2 -> ADD_REFUSED: sets add_error='refused', clears add_queued_at, queues group_invite, does NOT raise consecutive_failures!
    await gwAck({
      uid: jobMale2.uid,
      branch: jobMale2.branch,
      lease_token: jobMale2.lease_token,
      result: 'failed',
      error_code: 'ADD_REFUSED',
      error: 'My contacts privacy',
    });
    const senderAfterRefusal = await env.DB_CENTRAL.prepare(
      'SELECT consecutive_failures FROM wa_senders WHERE id = 1',
    ).first<{ consecutive_failures: number }>();
    expect(senderAfterRefusal?.consecutive_failures).toBe(0);

    const male2Member = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_queued_at, add_error, invite_sent_at FROM group_members WHERE group_id = ?1 AND student_id = 2',
    )
      .bind(maleGroupId)
      .first<{ add_queued_at: string | null; add_error: string | null; invite_sent_at: string | null }>();
    expect(male2Member?.add_queued_at).toBeNull();
    expect(male2Member?.add_error).toBe('refused');
    expect(male2Member?.invite_sent_at).not.toBeNull();

    // Ack #3 -> sent (added): sets wa_added_at!
    await gwAck({
      uid: jobFemale3.uid,
      branch: jobFemale3.branch,
      lease_token: jobFemale3.lease_token,
      result: 'sent',
      add: 'added',
    });
    const female3Member = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT wa_added_at, add_queued_at FROM group_members WHERE group_id = ?1 AND student_id = 3',
    )
      .bind(femaleGroupId)
      .first<{ wa_added_at: string | null; add_queued_at: string | null }>();
    expect(female3Member?.wa_added_at).not.toBeNull();
    expect(female3Member?.add_queued_at).toBeNull();

    // Raise adds_per_day to 5 and test EP-GRP-10 skip reasons + queuing #1 + NOT_GROUP_ADMIN ack!
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ adds_per_day: 3 }), // remaining today = 1 (#1 queues, #9 limit_reached)
    });

    // Add #11 (invalid_number) and #12 (not added) into male group first, mark #2 in_group=false.
    await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-11',
      }),
      body: JSON.stringify({ student_ids: [11] }),
    });
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE group_members SET invite_sent_at = NULL WHERE group_id = ?1')
      .bind(maleGroupId)
      .run();

    // Note: #9 (archived) is placed directly via SQL to test 'archived' skip alongside invalid, in_group, queued, and limit_reached.
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT OR IGNORE INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name)
       VALUES (?1, 9, 'manual', '2026-12-20T04:00:00Z', 1, 'Owner')`,
    )
      .bind(maleGroupId)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE group_members SET wa_added_at = ?1 WHERE group_id = ?2 AND student_id = 2')
      .bind('2026-12-20T04:00:00Z', maleGroupId)
      .run();

    // Clock stays inside IST 08:00-21:00; test EP-GRP-10 with [2 (in_group), 11 (invalid_number), 9 (archived), 1 (queues -> uses 3rd add), 7 (limit_reached)].
    const waAddRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/wa-add`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-wa-add-1',
      }),
      body: JSON.stringify({ student_ids: [2, 11, 9, 1, 7] }),
    });
    const waAddJson = (await waAddRes.json()) as {
      queued: number;
      skipped: Array<{ student: { id: number }; reason: string }>;
    };
    expect(waAddRes.status, JSON.stringify(waAddJson)).toBe(200);
    expect(waAddJson.queued).toBe(1);
    expect(waAddJson.skipped.map((s) => `${s.student.id}:${s.reason}`)).toEqual([
      '2:in_group',
      '11:invalid_number',
      '9:archived',
      '7:limit_reached',
    ]);

    // Pull #1's add_member job and ack with NOT_GROUP_ADMIN -> sets add_error='not_admin' and queues group_invite!
    setTestClock('2026-12-20T05:00:00Z');
    const pull2 = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const jobs2 = ((await pull2.json()) as {
      senders: Array<{ jobs: Array<{ uid: string; branch: string; lease_token: string; job: string; target: string }> }>;
    }).senders[0]!.jobs;
    const job1 = jobs2.find((j) => j.job === 'add_member' && j.target.endsWith('11201'))!;
    await gwAck({
      uid: job1.uid,
      branch: job1.branch,
      lease_token: job1.lease_token,
      result: 'failed',
      error_code: 'NOT_GROUP_ADMIN',
      error: 'Sender not admin',
    });

    const member1After = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_error, add_queued_at, invite_sent_at FROM group_members WHERE group_id = ?1 AND student_id = 1',
    )
      .bind(maleGroupId)
      .first<{ add_error: string | null; add_queued_at: string | null; invite_sent_at: string | null }>();
    expect(member1After?.add_error).toBe('not_admin');
    expect(member1After?.add_queued_at).toBeNull();
    expect(member1After?.invite_sent_at).not.toBeNull();
  });
});
