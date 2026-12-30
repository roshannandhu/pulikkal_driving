import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'dev-local-gateway-secret';

const DEC_LINKS = {
  male_invite_link: 'https://chat.whatsapp.com/MDEC26',
  female_invite_link: 'https://chat.whatsapp.com/FDEC26',
};

const NOV_LINKS = {
  male_invite_link: 'https://chat.whatsapp.com/MNOV26',
  female_invite_link: 'https://chat.whatsapp.com/FNOV26',
};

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

describe('Phase 5 Groups & Enrolment Placement (D-113 · T-GRP-01, 05, 09, 11, 14, 22, 24, 25, 28, 32..38, T-STU-11..12, T-DSH-12)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE students SET wa_invalid = 0 WHERE id != 11").run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE students SET learners_passed_on = NULL, stage = 'enrolled' WHERE id IN (1, 12)",
    ).run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM students WHERE id > 16').run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-GRP-01, 05, 09, 11, 14, 22, 32..35, 38 & T-STU-11..12 (adds_per_day = 0): manual link batches, enrolment placement, free rename, no pass placement, and alerts', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');
    const instructor = await signInAs('instructor.a@test', 'web');
    await connectSender1(0);

    // T-GRP-35: batch creation requires both invite links starting with https://chat.whatsapp.com/
    const missingLinks = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-bad-1',
      }),
      body: JSON.stringify({ start_date: '2026-12-01', end_date: '2026-12-31' }),
    });
    expect(missingLinks.status).toBe(400);

    const badLinkPrefix = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-bad-2',
      }),
      body: JSON.stringify({
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        male_invite_link: 'https://example.com/not-wa',
        female_invite_link: DEC_LINKS.female_invite_link,
      }),
    });
    expect(badLinkPrefix.status).toBe(400);

    // T-GRP-01, 35, 38 & D-102: >120 day batch allowed; creates two manual groups and places unplaced Dec-enrol current students.
    // Dec seed students (active, not past, male/female): Boys (#1, #7, #11 invalid, #12), Girls (#6, #13 learning).
    // Excluded: #8 (no gender), #9 (archived), #14/#15 (past).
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
        ...DEC_LINKS,
      }),
    });
    expect(batchRes.status).toBe(200);
    const batchJson = (await batchRes.json()) as {
      groups: Array<{
        id: number;
        name: string;
        gender: string;
        wa_status: string;
        invite_link: string | null;
        direct_add: boolean;
        waiting_count: number;
        invited_count: number;
      }>;
      placed: number;
    };
    expect(batchJson.groups).toHaveLength(2);
    expect(batchJson.groups[0]!.name).toBe('Pulikkal Boys Dec 2026');
    expect(batchJson.groups[1]!.name).toBe('Pulikkal Girls Dec 2026');
    expect(batchJson.groups.map((g) => g.wa_status)).toEqual(['manual', 'manual']);
    expect(batchJson.groups[0]!.invite_link).toBe(DEC_LINKS.male_invite_link);
    expect(batchJson.groups[0]!.direct_add).toBe(false);
    expect(batchJson.placed).toBe(6);

    const maleGroupId = batchJson.groups[0]!.id;
    const femaleGroupId = batchJson.groups[1]!.id;

    // Check `source = 'enrolment'` and BR-GRP-04 step 3 (invite links queued; #11 invalid stays waiting_count=1).
    const detailBoys = (await (
      await SELF.fetch(`http://example.com/api/groups/${maleGroupId}`, {
        headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
      })
    ).json()) as {
      group: { waiting_count: number; invited_count: number };
      members: Array<{ student: { id: number }; source: string; invite_sent_at: string | null }>;
    };
    expect(detailBoys.members.map((m) => m.student.id).sort((a, b) => a - b)).toEqual([1, 7, 11, 12]);
    expect(detailBoys.members.every((m) => m.source === 'enrolment')).toBe(true);
    expect(detailBoys.group.invited_count).toBe(3);
    expect(detailBoys.group.waiting_count).toBe(1);

    // Overlap rejection (BR-GRP-01).
    const overlapRes = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-overlap-1',
      }),
      body: JSON.stringify({ start_date: '2027-01-15', end_date: '2027-02-15', ...NOV_LINKS }),
    });
    expect(overlapRes.status).toBe(409);
    expect(((await overlapRes.json()) as { error: { code: string } }).error.code).toBe(
      'GROUP_PERIOD_OVERLAP',
    );

    // Old endpoints EP-GRP-07 and EP-STU-20 are removed (404).
    expect(
      (
        await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/wa-group`, {
          method: 'POST',
          headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await SELF.fetch('http://example.com/api/students/learners-passed/groups?passed_on=2026-12-15', {
          headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
        })
      ).status,
    ).toBe(404);

    // Rename on a `manual` group succeeds (BR-GRP-09: name is never locked under D-113).
    const renameRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Pulikkal Girls Dec Batch' }),
    });
    expect(renameRes.status).toBe(200);
    expect(((await renameRes.json()) as { group: { name: string } }).group.name).toBe(
      'Pulikkal Girls Dec Batch',
    );

    // Alerts: STUDENT_NO_GROUP counts current unplaced active students (#2, #3, #4, #5, #8, #10 = 6; #16 has completed 25/25 classes so is past); no GROUP_FAILED.
    const alertsRes = await SELF.fetch('http://example.com/api/alerts', {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(alertsRes.status).toBe(200);
    const alerts = ((await alertsRes.json()) as { items: Array<{ code: string; count: number | null; link: string | null }> }).items;
    expect(alerts.some((a) => a.code === 'GROUP_FAILED')).toBe(false);
    expect(alerts.find((a) => a.code === 'STUDENT_NO_GROUP')).toMatchObject({
      count: 6,
      link: '/b/pulikkal/students?group_id=none',
    });

    // EP-STU-01?group_id=none matches the exact 6 current unplaced students.
    const unplacedListRes = await SELF.fetch('http://example.com/api/students?group_id=none&limit=50', {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(unplacedListRes.status).toBe(200);
    const unplacedListJson = (await unplacedListRes.json()) as { items: Array<{ id: number }> };
    expect(unplacedListJson.items).toHaveLength(6);

    // T-GRP-32: EP-STU-02 places learning_licence & learning students across types at enrolment in one batch.
    const createBoyRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'enrol-boy-1',
      }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Kiran Enrol',
        whatsapp: '9847050101',
        gender: 'male',
        dob: '2003-04-10',
        licence_class: 'LMV',
        enrol_date: '2026-12-15',
      }),
    });
    expect(createBoyRes.status).toBe(200);
    const createBoyJson = (await createBoyRes.json()) as {
      student: { id: number; group: { id: number; name: string } | null };
      placement: { group: { id: number; name: string }; step: string } | null;
      unplaced: string | null;
    };
    expect(createBoyJson.placement).toEqual({
      group: { id: maleGroupId, name: 'Pulikkal Boys Dec 2026' },
      step: 'link_sent',
    });
    expect(createBoyJson.unplaced).toBeNull();
    // D-129: `StudentGroup` carries the chip and the "Wrong group" mark (BR-GRP-17); here the link was sent.
    expect(createBoyJson.student.group).toEqual({
      id: maleGroupId,
      name: 'Pulikkal Boys Dec 2026',
      state: 'link_sent',
      wrong_gender: false,
    });

    const createLearningGirl = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'enrol-learning-girl',
      }),
      body: JSON.stringify({
        category: 'learning',
        name: 'Neha Learning',
        whatsapp: '9847050102',
        gender: 'female',
        dob: '2003-04-10',
        licence_class: 'LMV',
        enrol_date: '2026-12-16',
      }),
    });
    expect(createLearningGirl.status).toBe(200);
    const createLearningJson = (await createLearningGirl.json()) as {
      placement: { group: { id: number }; step: string } | null;
    };
    expect(createLearningJson.placement).toMatchObject({ group: { id: femaleGroupId }, step: 'link_sent' });

    // Enrolment date outside any batch -> saved cleanly, placement=null, unplaced='no_group'.
    const createOutsideRes = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'enrol-outside-1',
      }),
      body: JSON.stringify({
        category: 'licence_only',
        name: 'November Unplaced',
        whatsapp: '9847050103',
        gender: 'male',
        dob: '2000-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-11-15',
      }),
    });
    expect(createOutsideRes.status).toBe(200);
    const outsideJson = (await createOutsideRes.json()) as {
      placement: unknown;
      unplaced: string | null;
    };
    expect(outsideJson.placement).toBeNull();
    expect(outsideJson.unplaced).toBe('no_group');

    // Changing category on PATCH /api/students/:id no longer removes group membership (D-113).
    const patchCatRes = await SELF.fetch(`http://example.com/api/students/${createBoyJson.student.id}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ category: 'learning' }),
    });
    expect(patchCatRes.status).toBe(200);
    const memberAfterCat = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT group_id FROM group_members WHERE student_id = ?1',
    )
      .bind(createBoyJson.student.id)
      .first<{ group_id: number }>();
    expect(memberAfterCat?.group_id).toBe(maleGroupId);

    // T-GRP-33 (D-136): EP-STU-19 places no one; the approval (EP-STU-24) places the boy in the Dec batch, and its
    // audit row names the instructor and the group.
    const approveForm = (name: string, whatsapp: string, enrol: string) => ({
      category: 'learning_licence',
      name,
      whatsapp,
      gender: 'male',
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: enrol,
    });
    const requestAndApprove = async (
      form: ReturnType<typeof approveForm>,
      key: string,
      who = instructor,
      approver = staff,
    ) => {
      const sent = await SELF.fetch('http://example.com/api/students/enrol', {
        method: 'POST',
        headers: authHeaders(who, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': key }),
        body: JSON.stringify(form),
      });
      expect(sent.status).toBe(200);
      const pendingId = ((await sent.json()) as { pending_student: { id: number } }).pending_student.id;
      const members = await env.DB_BRANCH_PULIKKAL.prepare(
        `SELECT COUNT(*) AS n FROM group_members gm INNER JOIN students s ON s.id = gm.student_id WHERE s.whatsapp = ?1`,
      )
        .bind(form.whatsapp)
        .first<{ n: number }>();
      expect(members?.n).toBe(0);
      const approved = await SELF.fetch(`http://example.com/api/pending-students/${pendingId}/approve`, {
        method: 'POST',
        headers: authHeaders(approver, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json', 'Idempotency-Key': `${key}-ok` }),
        body: JSON.stringify(form),
      });
      expect(approved.status).toBe(200);
      return (await approved.json()) as {
        placement: { group: { id: number; name: string }; step: string } | null;
        unplaced: string | null;
      };
    };
    const instrEnrolJson = await requestAndApprove(approveForm('Arun Student', '9847050201', '2026-12-20'), 'instr-enrol-1');
    expect(instrEnrolJson.placement).toEqual({
      group: { id: maleGroupId, name: 'Pulikkal Boys Dec 2026' },
      step: 'link_sent',
    });
    expect(instrEnrolJson.unplaced).toBeNull();

    // Outside batch on the enrolment date -> unplaced='no_group', summary names `(in no group)`.
    setTestClock('2027-06-01T04:30:00Z');
    const instructorLater = await signInAs('instructor.a@test', 'web');
    const staffLater = await signInAs('staff.a@test', 'web');
    const late = await requestAndApprove(
      approveForm('Late Enrollee', '9847050202', '2027-06-01'),
      'instr-enrol-late',
      instructorLater,
      staffLater,
    );
    expect(late.unplaced).toBe('no_group');

    setTestClock(DEFAULT_TEST_CLOCK);

    const dashJson = (await (
      await SELF.fetch('http://example.com/api/dashboard?month=2026-12', {
        headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
      })
    ).json()) as { activity: Array<{ action: string; summary: string }> };
    const createLogs = dashJson.activity.filter((a) => a.action === 'student.create').map((a) => a.summary);
    // docs/12 §6.4 (D-139): "Approved {name} ({code}), added by {instructor}", with the group.
    expect(
      createLogs.some(
        (s) => /^Approved Arun Student \([A-Z0-9]+-\d+\), added by Arun, in Pulikkal Boys Dec 2026/.test(s),
      ),
    ).toBe(true);
    expect(dashJson.activity.some((a) => a.action === 'student.request' && a.summary.includes('Arun Student'))).toBe(true);

    // T-GRP-34 & T-STU-11..12: EP-STU-07 and EP-STU-18 do NOT place or accept group IDs.
    const badPassRes = await SELF.fetch('http://example.com/api/students/learners-passed', {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ student_ids: [1], passed_on: '2026-12-15', male_group_id: maleGroupId }),
    });
    expect(badPassRes.status).toBe(400);

    const passRes = await SELF.fetch('http://example.com/api/students/learners-passed', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'pass-batch-d113',
      }),
      body: JSON.stringify({ student_ids: [1, 11, 13, 2], passed_on: '2026-12-15' }),
    });
    expect(passRes.status).toBe(200);
    const passJson = (await passRes.json()) as Record<string, unknown>;
    expect(passJson.updated).toBe(1);
    expect(passJson).not.toHaveProperty('placed');
    expect(passJson).not.toHaveProperty('unplaced');

    const instrPassRes = await SELF.fetch('http://example.com/api/students/12/stage', {
      method: 'POST',
      headers: authHeaders(instructor, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-16' }),
    });
    expect(instrPassRes.status).toBe(200);
    const instrPassJson = (await instrPassRes.json()) as Record<string, unknown>;
    expect(instrPassJson).not.toHaveProperty('placement');
    expect(instrPassJson).not.toHaveProperty('unplaced');

    // T-GRP-09, 11: Manual move (#4 female from unplaced -> male requires GENDER_MISMATCH confirm, then moves cleanly to female).
    const mismatchRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-mismatch',
      }),
      body: JSON.stringify({ student_ids: [4] }),
    });
    expect(mismatchRes.status).toBe(409);

    const confirmAddRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-confirm',
      }),
      body: JSON.stringify({ student_ids: [4], confirm: ['GENDER_MISMATCH'] }),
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
      body: JSON.stringify({ student_ids: [4] }),
    });
    expect(moveRes.status).toBe(200);
    expect(await moveRes.json()).toEqual({ added: 0, moved: 1 });

    // T-GRP-22 & EP-GRP-08/09: mark-added, send-invites already_today, and group-chat announcement on manual group.
    const markRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members/mark-added`, {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ student_ids: [1], added: true }),
    });
    expect(markRes.status).toBe(200);
    expect(((await markRes.json()) as { group: { added_count: number } }).group.added_count).toBe(1);

    const inviteDryRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/send-invites`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-invite-dry',
      }),
      body: JSON.stringify({ student_ids: [1, 7], dry_run: true }),
    });
    expect(inviteDryRes.status).toBe(200);
    expect(((await inviteDryRes.json()) as { skipped: Array<{ reason: string }> }).skipped.map((s) => s.reason)).toEqual([
      'already_today',
      'already_today',
    ]);

    const annGroupRes = await SELF.fetch('http://example.com/api/wa/announce', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'wa-ann-manual-grp',
      }),
      body: JSON.stringify({
        scope: 'group',
        group_id: maleGroupId,
        to_group_chat: true,
        body: 'Holiday tomorrow',
        dry_run: false,
      }),
    });
    expect(annGroupRes.status).toBe(200);
    expect(((await annGroupRes.json()) as { queued: number }).queued).toBe(1);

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

    const delRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/members/4`, {
      method: 'DELETE',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(delRes.status).toBe(204);
  });

  it('T-GRP-24, 25, 28, 36, 37 & T-WA-LIM-01 (adds_per_day > 0): direct adds at enrolment, check-members flow, NOT_GROUP_ADMIN, and skips', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender1(2); // daily limit = 2 direct adds

    // Nov batch places 5 current active Nov-enrol students (#2, #3, #4, #5, #10 blocked; #9 archived skipped).
    // With adds_per_day = 2: #2 and #3 queue `add_member` (adds = 2), #4 and #5 hit limit_reached, #10 needs_staff.
    const batchRes = await SELF.fetch('http://example.com/api/groups/batch', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'batch-nov-dir',
      }),
      body: JSON.stringify({
        start_date: '2026-11-01',
        end_date: '2026-11-30',
        ...NOV_LINKS,
      }),
    });
    const batchJson = (await batchRes.json()) as {
      groups: Array<{ id: number; wa_status: string; direct_add: boolean }>;
      placed: number;
    };
    expect(batchRes.status, JSON.stringify(batchJson)).toBe(200);
    expect(batchJson.placed).toBe(5);
    const maleGroupId = batchJson.groups[0]!.id;
    const femaleGroupId = batchJson.groups[1]!.id;
    expect(batchJson.groups[0]!.direct_add).toBe(true);

    const addsCount = await env.DB_CENTRAL.prepare(
      'SELECT COALESCE(SUM(adds), 0) AS total FROM wa_send_counts WHERE sender_id = 1',
    ).first<{ total: number }>();
    expect(addsCount?.total).toBe(2);

    // Enrolment when daily add limit is full -> saved and returns placement.step = 'limit_reached'.
    const fullAddEnrol = await SELF.fetch('http://example.com/api/students', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'enrol-nov-limit',
      }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Nov Limit Student',
        whatsapp: '9847050301',
        gender: 'male',
        dob: '2003-04-10',
        licence_class: 'LMV',
        enrol_date: '2026-11-12',
      }),
    });
    expect(fullAddEnrol.status).toBe(200);
    expect(((await fullAddEnrol.json()) as { placement: { step: string } | null }).placement?.step).toBe(
      'limit_reached',
    );

    // Pull & ack add_member jobs (#2 -> ADD_REFUSED, #3 -> added):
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
    const outboxMale2 = await env.DB_BRANCH_PULIKKAL.prepare('SELECT id FROM wa_outbox WHERE uid = ?1')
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
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE wa_outbox SET status = 'leased' WHERE id = ?1")
      .bind(outboxMale2!.id)
      .run();

    await gwAck({
      uid: jobMale2.uid,
      branch: jobMale2.branch,
      lease_token: jobMale2.lease_token,
      result: 'failed',
      error_code: 'ADD_REFUSED',
      error: 'My contacts privacy',
    });
    const male2Member = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_queued_at, add_error, invite_sent_at FROM group_members WHERE group_id = ?1 AND student_id = 2',
    )
      .bind(maleGroupId)
      .first<{ add_queued_at: string | null; add_error: string | null; invite_sent_at: string | null }>();
    expect(male2Member?.add_queued_at).toBeNull();
    expect(male2Member?.add_error).toBe('refused');
    expect(male2Member?.invite_sent_at).not.toBeNull();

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

    // T-GRP-36 & BR-GRP-14: Check who joined (`EP-GRP-11` -> `check_members` job + ack updating wa_added_at & clearing absent members).
    const countBeforeCheck = await env.DB_CENTRAL.prepare(
      'SELECT COALESCE(SUM(count), 0) AS total FROM wa_send_counts WHERE sender_id = 1',
    ).first<{ total: number }>();

    const checkRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/check-members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Idempotency-Key': 'grp-check-1',
      }),
    });
    expect(checkRes.status).toBe(200);
    const checkJson = (await checkRes.json()) as { queued: boolean; group: { members_checked_at: string | null } };
    expect(checkJson.queued).toBe(true);
    expect(checkJson.group.members_checked_at).toBeNull();

    // Second check in the same hour -> queued: false (dedupe `grpcheck:{id}:{YYYY-MM-DD-HH}`).
    const checkDupRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/check-members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Idempotency-Key': 'grp-check-2',
      }),
    });
    expect(checkDupRes.status).toBe(200);
    expect(((await checkDupRes.json()) as { queued: boolean }).queued).toBe(false);

    const pullCheck = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const checkJobs = ((await pullCheck.json()) as {
      senders: Array<{
        jobs: Array<{ uid: string; branch: string; lease_token: string; job: string; target_type: string; target: string; body: string }>;
      }>;
    }).senders[0]!.jobs.filter((j) => j.job === 'check_members');
    expect(checkJobs).toHaveLength(1);
    expect(checkJobs[0]!.target_type).toBe('group');
    expect(checkJobs[0]!.target).toBe('none');
    expect(checkJobs[0]!.body).toBe(NOV_LINKS.female_invite_link);

    // Ack #4 (9847011204) as joined + unknown non-member '9999999999', while #3 (9847011203) is absent ->
    // #4 gets wa_added_at set, #3 has wa_added_at cleared, non-member ignored, send count unchanged!
    await gwAck({
      uid: checkJobs[0]!.uid,
      branch: checkJobs[0]!.branch,
      lease_token: checkJobs[0]!.lease_token,
      result: 'sent',
      members: ['9847011204', '9999999999'],
    });

    const femaleDetailAfterCheck = (await (
      await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}`, {
        headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
      })
    ).json()) as {
      group: { members_checked_at: string | null; wa_error: string | null; added_count: number };
      members: Array<{ student: { id: number }; wa_added_at: string | null }>;
    };
    expect(femaleDetailAfterCheck.group.members_checked_at).not.toBeNull();
    expect(femaleDetailAfterCheck.group.wa_error).toBeNull();
    expect(femaleDetailAfterCheck.group.added_count).toBe(1);
    expect(femaleDetailAfterCheck.members.find((m) => m.student.id === 4)?.wa_added_at).not.toBeNull();
    expect(femaleDetailAfterCheck.members.find((m) => m.student.id === 3)?.wa_added_at).toBeNull();

    const countAfterCheck = await env.DB_CENTRAL.prepare(
      'SELECT COALESCE(SUM(count), 0) AS total FROM wa_send_counts WHERE sender_id = 1',
    ).first<{ total: number }>();
    expect(countAfterCheck?.total).toBe(countBeforeCheck?.total ?? 0);

    // Check who joined next hour ending NOT_GROUP_ADMIN -> sets wa_error without clearing members or raising failures.
    setTestClock('2026-12-20T05:30:00Z');
    const checkErrReq = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/check-members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Idempotency-Key': 'grp-check-3',
      }),
    });
    expect(checkErrReq.status).toBe(200);
    expect(((await checkErrReq.json()) as { queued: boolean }).queued).toBe(true);

    const pullCheckErr = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const checkErrJob = ((await pullCheckErr.json()) as {
      senders: Array<{ jobs: Array<{ uid: string; branch: string; lease_token: string; job: string }> }>;
    }).senders[0]!.jobs.find((j) => j.job === 'check_members')!;
    await gwAck({
      uid: checkErrJob.uid,
      branch: checkErrJob.branch,
      lease_token: checkErrJob.lease_token,
      result: 'failed',
      error_code: 'NOT_GROUP_ADMIN',
      error: 'Not admin',
    });

    const femaleAfterErr = (await (
      await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}`, {
        headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
      })
    ).json()) as { group: { wa_error: string | null; added_count: number } };
    expect(femaleAfterErr.group.wa_error).toBe(
      "The school's number cannot read this group. Check the link and that the number is an admin.",
    );
    expect(femaleAfterErr.group.added_count).toBe(1);

    // Clearing invite_link via PATCH returns 400 VALIDATION (BR-GRP-02: wa_status never reverts to pending);
    // legacy unlinked group -> GROUP_NOT_READY on EP-GRP-11.
    const clearLinkRes = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ invite_link: null }),
    });
    expect(clearLinkRes.status).toBe(400);
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE groups SET wa_status = 'pending', invite_link = NULL WHERE id = ?1",
    )
      .bind(femaleGroupId)
      .run();
    const batchAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action FROM audit_log WHERE action = 'group.batch_create' LIMIT 1",
    ).first<{ action: string }>();
    expect(batchAudit?.action).toBe('group.batch_create');
    const noLinkCheck = await SELF.fetch(`http://example.com/api/groups/${femaleGroupId}/check-members`, {
      method: 'POST',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Idempotency-Key': 'grp-check-nolink' }),
    });
    expect(noLinkCheck.status).toBe(422);
    expect(((await noLinkCheck.json()) as { error: { code: string } }).error.code).toBe('GROUP_NOT_READY');

    // Raise adds_per_day to 3 and test EP-GRP-10 skip reasons + queuing #5 + NOT_GROUP_ADMIN ack!
    await SELF.fetch('http://example.com/api/admin/wa/senders/1', {
      method: 'PATCH',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ adds_per_day: 3 }),
    });
    await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/members`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-add-11-dir',
      }),
      body: JSON.stringify({ student_ids: [11] }),
    });
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE group_members SET invite_sent_at = NULL WHERE group_id = ?1')
      .bind(maleGroupId)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT OR IGNORE INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name)
       VALUES (?1, 9, 'manual', '2026-12-20T04:00:00Z', 1, 'Owner')`,
    )
      .bind(maleGroupId)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE group_members SET wa_added_at = ?1 WHERE group_id = ?2 AND student_id = 2')
      .bind('2026-12-20T04:00:00Z', maleGroupId)
      .run();

    // Find student ID of Nov Limit Student to test limit_reached skip cleanly:
    const novLimitRow = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT id FROM students WHERE name = 'Nov Limit Student' LIMIT 1",
    ).first<{ id: number }>();

    const waAddRes = await SELF.fetch(`http://example.com/api/groups/${maleGroupId}/wa-add`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'grp-wa-add-d113',
      }),
      body: JSON.stringify({ student_ids: [2, 11, 9, 5, novLimitRow!.id] }),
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
      `${novLimitRow!.id}:limit_reached`,
    ]);

    const pull2 = await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const job5 = ((await pull2.json()) as {
      senders: Array<{ jobs: Array<{ uid: string; branch: string; lease_token: string; job: string; target: string }> }>;
    }).senders[0]!.jobs.find((j) => j.job === 'add_member' && j.target.endsWith('11205'))!;
    await gwAck({
      uid: job5.uid,
      branch: job5.branch,
      lease_token: job5.lease_token,
      result: 'failed',
      error_code: 'NOT_GROUP_ADMIN',
      error: 'Sender not admin',
    });
    const member5After = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_error, add_queued_at, invite_sent_at FROM group_members WHERE group_id = ?1 AND student_id = 5',
    )
      .bind(maleGroupId)
      .first<{ add_error: string | null; add_queued_at: string | null; invite_sent_at: string | null }>();
    expect(member5After?.add_error).toBe('not_admin');
    expect(member5After?.add_queued_at).toBeNull();
    expect(member5After?.invite_sent_at).not.toBeNull();

    // Expired pending add_member job clears add_queued_at and sets add_error='failed' on scheduler/pull expiry.
    await env.DB_BRANCH_PULIKKAL.prepare(
      `UPDATE group_members SET add_queued_at = '2026-12-19T00:00:00.000Z', add_error = NULL WHERE group_id = ?1 AND student_id = 5`,
    )
      .bind(maleGroupId)
      .run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO wa_outbox (
        uid, job, template_kind, target_type, target, student_id, body, priority,
        send_after, expires_at, status, attempts, dedupe_key, related_type, related_id,
        created_at, created_by, created_by_name
      ) VALUES (
        'expired-add-test', 'add_member', 'add_member', 'phone', '919847011205', 5,
        'https://chat.whatsapp.com/MDEC26', 2, '2026-12-19T00:00:00.000Z',
        '2026-12-20T00:00:00.000Z', 'pending', 0, 'grpadd:exp:5', 'group', ?1,
        '2026-12-19T00:00:00.000Z', 1, 'Owner'
      )`,
    )
      .bind(maleGroupId)
      .run();
    await gwPull({
      version: '0.1.0',
      max_jobs: 5,
      senders: [{ sender_id: 1, state: 'connected', ready: true, phone: '919847000000' }],
    });
    const member5Expired = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT add_queued_at, add_error FROM group_members WHERE group_id = ?1 AND student_id = 5',
    )
      .bind(maleGroupId)
      .first<{ add_queued_at: string | null; add_error: string | null }>();
    expect(member5Expired?.add_queued_at).toBeNull();
    expect(member5Expired?.add_error).toBe('failed');
  });
});
