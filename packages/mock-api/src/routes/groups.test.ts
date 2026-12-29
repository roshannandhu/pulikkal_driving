import type {
  EpGrp02Response,
  EpGrp03Response,
  EpGrp10Response,
  EpGrp11Response,
  InstructorStageResponse,
  LearnersPassedResponse,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const OWNER_HEADERS = { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'pulikkal' };
const INSTRUCTOR_HEADERS = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };
const BRANCH2_HEADERS = { Authorization: 'Bearer mock.staff.b@test', 'X-Branch': 'branch2' };

function call(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options: { body?: unknown; headers?: Record<string, string> } = {},
) {
  return handle({
    method,
    path,
    query: {},
    headers: options.headers ?? STAFF_HEADERS,
    body: options.body,
  });
}

/** The owner sets "Direct adds a day" of the branch's number (BR-WA-30, EP-ADM-13). */
async function setAddsPerDay(value: number) {
  const res = await call('PATCH', '/api/admin/wa/senders/1', {
    headers: OWNER_HEADERS,
    body: { adds_per_day: value },
  });
  expect(res.status).toBe(200);
}

/**
 * docs/13 section 5.4: the cases that prove the link path of D-100 run with direct adding switched
 * off (`adds_per_day` = 0, BR-GRP-04 step 3).
 */
const directAddsOff = () => setAddsPerDay(0);

// Current students in no group at the seed (BR-GRP-03, D-113): the number is checked against the seed below.
const UNPLACED_AT_SEED = 8;
const UNPLACED_AT_SEED_BRANCH2 = 12;

const LINKS = {
  male_invite_link: 'https://chat.whatsapp.com/jan-boys',
  female_invite_link: 'https://chat.whatsapp.com/jan-girls',
};

type Placed = {
  student: { id: number };
  placement: { group: { id: number; name: string }; step: string } | null;
  unplaced: 'no_group' | 'no_gender' | null;
};

let nextPhone = 9847099000;

/** EP-STU-02 as staff: a new student enrolled on a date (BR-GRP-03 places them, D-113). */
async function enrol(over: Record<string, unknown> = {}, headers = STAFF_HEADERS): Promise<Placed> {
  nextPhone += 1;
  const res = await call('POST', '/api/students', {
    headers,
    body: {
      category: 'learning_licence',
      name: `New Student ${nextPhone}`,
      whatsapp: String(nextPhone),
      gender: 'male',
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: '2026-12-14',
      ...over,
    },
  });
  expect(res.status).toBe(200);
  return res.body as Placed;
}

const members = async (groupId: number, headers = STAFF_HEADERS) =>
  ((await call('GET', `/api/groups/${groupId}`, { headers })).body as EpGrp03Response).members;
const memberOf = async (groupId: number, studentId: number) =>
  (await members(groupId)).find((m) => m.student.id === studentId);
const outboxInvites = async () =>
  (
    (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; target: string; body: string }>;
    }
  ).items.filter((i) => i.template_kind === 'group_invite');
const alertOf = async (code: string) =>
  ((await call('GET', '/api/alerts')).body as { items: Array<{ code: string; count: number | null; link: string | null }> }).items.find(
    (a) => a.code === code,
  );
const unplacedCount = async () => ((await call('GET', '/api/groups')).body as { unplaced: number }).unplaced;

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock group routes (F11-S03, D-113)', () => {
  it('T-MOCK-01 answers EP-GRP-01..06, 08, 09, 11 to 13 and EP-STU-07 across seed, demo and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const batch = await call('POST', '/api/groups/batch', {
        body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS },
      });
      expect(batch.status).toBe(200);
      const batchBody = batch.body as EpGrp02Response;
      expect(batchBody.groups).toHaveLength(2);
      const groupId = batchBody.groups[0].id;

      let sid = 1;
      if (dataset === 'empty') {
        const created = await call('POST', '/api/students', {
          body: {
            category: 'learning_licence',
            name: 'Test Student',
            whatsapp: '9847099999',
            gender: 'male',
            dob: '2004-05-14',
            licence_app_no: 'KL10/101/2026',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
          },
        });
        expect(created.status).toBe(200);
        sid = (created.body as { student: { id: number } }).student.id;
      }

      expect((await call('GET', '/api/groups')).status).toBe(200);
      expect((await call('GET', `/api/groups/${groupId}`)).status).toBe(200);
      expect((await call('POST', `/api/groups/${groupId}/members`, { body: { student_ids: [sid] } })).status).toBe(200);
      for (const dry_run of [true, false]) {
        expect(
          (await call('POST', `/api/groups/${groupId}/send-invites`, { body: { student_ids: [sid], dry_run } })).status,
        ).toBe(200);
      }
      expect(
        (await call('POST', `/api/groups/${groupId}/members/mark-added`, { body: { student_ids: [sid], added: true } }))
          .status,
      ).toBe(200);
      expect((await call('PATCH', `/api/groups/${groupId}`, { body: { archived: false } })).status).toBe(200);
      // Check who joined needs a number linked to the branch (BR-GRP-14).
      const check = await call('POST', `/api/groups/${groupId}/check-members`);
      expect(check.status).toBe(dataset === 'empty' ? 422 : 200);
      // D-129: "Place waiting students" and "Bring in" answer in both modes (the answer is parsed by the entry's
      // response schema); "Bring in" needs a number linked to the branch too.
      for (const dry_run of [true, false]) {
        expect((await call('POST', `/api/groups/${groupId}/place-waiting`, { body: { dry_run } })).status).toBe(200);
        expect((await call('POST', `/api/groups/${groupId}/bring-in`, { body: { dry_run } })).status).toBe(
          dataset === 'empty' ? 422 : 200,
        );
      }
      expect((await call('DELETE', `/api/groups/${groupId}/members/${sid}`)).status).toBe(204);
      expect(
        (await call('POST', '/api/students/learners-passed', { body: { student_ids: [sid], passed_on: '2026-12-15' } }))
          .status,
      ).toBe(200);
    }
  });

  it('seeds the December period, derives A02 group from membership, and leaves branch2 without groups', async () => {
    const list = await call('GET', '/api/groups');
    expect(list.status).toBe(200);
    const body = list.body as {
      items: Array<{
        name: string;
        wa_status: string;
        invite_link: string | null;
        members_checked_at: string | null;
        member_count: number;
        invited_count: number;
        waiting_count: number;
      }>;
      unplaced: number;
    };
    expect(body.items.map((g) => g.name)).toEqual(['Pulikkal Boys Dec 2026', 'Pulikkal Girls Dec 2026']);
    // D-113: a group is registered by its pasted link.
    expect(body.items.every((g) => g.wa_status === 'manual' && g.invite_link !== null)).toBe(true);
    expect(body.items.every((g) => g.members_checked_at === null)).toBe(true);
    expect(body.items[0].member_count).toBe(1);
    expect(body.items[0].invited_count).toBe(1);
    expect(body.items[0].waiting_count).toBe(0);
    expect(body.items[1].member_count).toBe(3);
    expect(body.items[1].invited_count).toBe(1);
    // docs/13 §2: A03 is in the group; A04 has the link and has not joined; A10 is marked Do not
    // message, so no link was sent by itself and someone must look at them (BR-GRP-04, D-100).
    expect(body.items[1].waiting_count).toBe(1);
    // D-113: current students in no group; past and archived students need none.
    expect(body.unplaced).toBe(UNPLACED_AT_SEED);

    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([{ id: 2, source: 'learners_passed' }]);
    expect(boys.members[0].invite_sent_at).not.toBeNull();

    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    expect(girls.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 3, source: 'learners_passed' },
      { id: 4, source: 'manual' },
      { id: 10, source: 'manual' },
    ]);
    expect(girls.members.map((m) => ({ id: m.student.id, added: m.wa_added_at !== null, link: m.invite_sent_at !== null }))).toEqual([
      { id: 3, added: true, link: false },
      { id: 4, added: false, link: true },
      { id: 10, added: false, link: false },
    ]);

    // D-129: the group of a student carries the chip and the "Wrong group" mark (BR-GRP-17).
    const a02 = (await call('GET', '/api/students/2')).body as { student: { group: { id: number; name: string } | null } };
    expect(a02.student.group).toEqual({ id: 1, name: 'Pulikkal Boys Dec 2026', state: 'in_group', wrong_gender: false });
    expect(girls.members.map((m) => ({ id: m.student.id, state: m.state, wrong: m.wrong_gender }))).toEqual([
      { id: 3, state: 'in_group', wrong: false },
      { id: 4, state: 'link_sent', wrong: false },
      { id: 10, state: 'to_add', wrong: false },
    ]);
    const a05 = (await call('GET', '/api/students/5')).body as { student: { group: { id: number; name: string } | null } };
    expect(a05.student.group).toBeNull();

    const branch2 = await call('GET', '/api/groups', { headers: { Authorization: 'Bearer mock.staff.b@test' } });
    const branch2Body = branch2.body as { items: unknown[]; unplaced: number };
    expect(branch2Body.items).toEqual([]);
    expect(branch2Body.unplaced).toBe(UNPLACED_AT_SEED_BRANCH2);
  });

  it('T-GRP-32 an enrolment places the student in the group of their gender and date, whatever the type (BR-GRP-03, D-113)', async () => {
    const boy = await enrol();
    expect(boy.unplaced).toBeNull();
    expect(boy.placement).toEqual({ group: { id: 1, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' });
    const girl = await enrol({ gender: 'female' });
    expect(girl.placement).toEqual({ group: { id: 2, name: 'Pulikkal Girls Dec 2026' }, step: 'adding' });

    const added = await memberOf(1, boy.student.id);
    expect(added).toMatchObject({ source: 'enrolment', add_queued_at: '2026-12-20T04:30:00.000Z', wa_added_at: null, invite_sent_at: null });
    // Direct add: no link is queued (BR-GRP-04 step 5).
    expect(await outboxInvites()).toEqual([]);
    const a = (await call('GET', `/api/students/${boy.student.id}`)).body as { student: { group: unknown } };
    expect(a.student.group).toEqual({ id: 1, name: 'Pulikkal Boys Dec 2026', state: 'adding', wrong_gender: false });

    // A Learning-only student is placed too: D-113 reverses the group half of D-090.
    const learning = await enrol({ category: 'learning', licence_class: 'LMV' });
    expect(learning.placement?.group.id).toBe(1);

    // No batch period covers the date: the student is saved and the answer says why.
    const feb = await enrol({ enrol_date: '2027-02-02' });
    expect(feb.placement).toBeNull();
    expect(feb.unplaced).toBe('no_group');
    expect(await memberOf(1, feb.student.id)).toBeUndefined();
    expect(await memberOf(2, feb.student.id)).toBeUndefined();
  });

  it('T-GRP-33 an instructor enrolment places the student and names the instructor and the group for staff', async () => {
    const res = await call('POST', '/api/students/enrol', {
      headers: INSTRUCTOR_HEADERS,
      body: {
        category: 'learning_licence',
        name: 'Rahul Kumar',
        whatsapp: '9847055555',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
      },
    });
    expect(res.status).toBe(200);
    const body = res.body as Placed;
    // EP-STU-19 uses today (2026-12-20) as the enrolment date.
    expect(body.placement).toEqual({ group: { id: 1, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' });
    expect(body.unplaced).toBeNull();

    const dash = (await call('GET', '/api/dashboard')).body as { activity: Array<{ action: string; summary: string }> };
    const line = dash.activity.find((a) => a.action === 'student.create');
    expect(line?.summary).toContain('Arun added student Rahul Kumar');
    expect(line?.summary).toContain('Pulikkal Boys Dec 2026');

    // After the batch ends nothing covers today: the summary says so.
    setStoreClock(() => new Date('2027-03-01T04:30:00Z'));
    const late = await call('POST', '/api/students/enrol', {
      headers: INSTRUCTOR_HEADERS,
      body: {
        category: 'learning_licence',
        name: 'Late Joiner',
        whatsapp: '9847055556',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
      },
    });
    expect((late.body as Placed).placement).toBeNull();
    expect((late.body as Placed).unplaced).toBe('no_group');
    const dash2 = (await call('GET', '/api/dashboard')).body as { activity: Array<{ summary: string }> };
    expect(dash2.activity[0].summary).toContain('Arun added student Late Joiner');
    expect(dash2.activity[0].summary).toContain('in no group');

    // An instructor never reads groups.
    expect((await call('GET', '/api/groups', { headers: INSTRUCTOR_HEADERS })).status).toBe(403);
  });

  it('T-GRP-34 marking a pass does not touch groups, for staff or the instructor (BR-STU-11, BR-STU-17, D-113)', async () => {
    const res = await call('POST', '/api/students/learners-passed', { body: { student_ids: [1, 8], passed_on: '2026-12-15' } });
    expect(res.status).toBe(200);
    const body = res.body as LearnersPassedResponse;
    expect(body.updated).toBe(2);
    expect(body).not.toHaveProperty('placed');
    expect(body).not.toHaveProperty('unplaced');
    expect(await members(1)).toHaveLength(1);
    expect(await outboxInvites()).toEqual([]);

    // The old body fields are refused.
    const chosen = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [7], passed_on: '2026-12-15', male_group_id: 1 },
    });
    expect(chosen.status).toBe(400);

    // The instructor's stage change: no placement, no unplaced.
    const stage = await call('POST', '/api/students/12/stage', {
      headers: INSTRUCTOR_HEADERS,
      body: { stage: 'learners_passed', passed_on: '2026-12-14' },
    });
    expect(stage.status).toBe(200);
    const stageBody = stage.body as InstructorStageResponse;
    expect(stageBody.student.stage).toBe('learners_passed');
    expect(stageBody).not.toHaveProperty('placement');
    expect(stageBody).not.toHaveProperty('unplaced');
    expect(await memberOf(1, 12)).toBeUndefined();
    const withGroup = await call('POST', '/api/students/12/stage', {
      headers: INSTRUCTOR_HEADERS,
      body: { stage: 'learners_passed', passed_on: '2026-12-14', male_group_id: 2 },
    });
    expect(withGroup.status).toBe(400);

    // A student who is in a group already stays there, and nothing is queued for them.
    await call('PATCH', '/api/students/4', { body: { learners_passed_on: null } });
    const again = await call('POST', '/api/students/learners-passed', { body: { student_ids: [4], passed_on: '2026-12-14' } });
    expect((again.body as LearnersPassedResponse).updated).toBe(1);
    expect(await memberOf(2, 4)).toMatchObject({ invite_sent_at: expect.any(String), add_queued_at: null });
    expect(await outboxInvites()).toEqual([]);
  });

  it('T-GRP-35 a batch needs both invite links and makes two manual groups; a period has no longest length (BR-GRP-01, D-102, D-113)', async () => {
    const batch = await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS } });
    expect(batch.status).toBe(200);
    const [boys, girls] = (batch.body as EpGrp02Response).groups;
    expect(boys).toMatchObject({ name: 'Pulikkal Boys Jan 2027', wa_status: 'manual', invite_link: LINKS.male_invite_link });
    expect(girls).toMatchObject({ name: 'Pulikkal Girls Jan 2027', wa_status: 'manual', invite_link: LINKS.female_invite_link });

    const dates = { start_date: '2027-03-01', end_date: '2027-03-31' };
    expect((await call('POST', '/api/groups/batch', { body: dates })).status).toBe(400);
    expect(
      (await call('POST', '/api/groups/batch', { body: { ...dates, male_invite_link: LINKS.male_invite_link } })).status,
    ).toBe(400);
    expect(
      (await call('POST', '/api/groups/batch', { body: { ...dates, ...LINKS, female_invite_link: 'https://example.com/x' } })).status,
    ).toBe(400);

    const long = await call('POST', '/api/groups/batch', { body: { start_date: '2028-01-01', end_date: '2029-02-03', ...LINKS } });
    expect(long.status).toBe(200);

    // Without a number in the branch the groups are still `manual`, never `pending`.
    const branch2 = await call('POST', '/api/groups/batch', {
      headers: BRANCH2_HEADERS,
      body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS },
    });
    expect((branch2.body as EpGrp02Response).groups.map((g) => g.wa_status)).toEqual(['manual', 'manual']);
    // The old route is gone.
    expect((await call('POST', '/api/groups/1/wa-group')).status).toBe(404);
    expect(
      (await handle({ method: 'GET', path: '/api/students/learners-passed/groups', query: { passed_on: '2026-12-14' }, headers: STAFF_HEADERS })).status,
    ).toBe(404);
  });

  it('T-GRP-38 a new batch places the current students of its dates, and the alert STUDENT_NO_GROUP counts the rest (BR-GRP-08, D-113)', async () => {
    const alert = await alertOf('STUDENT_NO_GROUP');
    expect(alert?.count).toBe(UNPLACED_AT_SEED);
    expect(alert?.link).toBe('/b/pulikkal/students?group_id=none');

    // November: A06 (girl, 1 Nov), A07 (boy, 10 Nov) and A11 (boy, 25 Nov, not on WhatsApp). A08 has no
    // gender and A10 is in the Girls group already; A14 to A16 are past students.
    const batch = await call('POST', '/api/groups/batch', { body: { start_date: '2026-11-01', end_date: '2026-11-30', ...LINKS } });
    const body = batch.body as EpGrp02Response;
    expect(body.placed).toBe(3);
    const [novBoys, novGirls] = body.groups;
    expect((await members(novBoys.id)).map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 7, source: 'enrolment' },
      { id: 11, source: 'enrolment' },
    ]);
    expect((await members(novGirls.id)).map((m) => m.student.id)).toEqual([6]);
    expect(await unplacedCount()).toBe(UNPLACED_AT_SEED - 3);
    expect((await alertOf('STUDENT_NO_GROUP'))?.count).toBe(UNPLACED_AT_SEED - 3);
    // A07 and A06 are added directly; A11 is not on WhatsApp, so staff are told (BR-GRP-04 step 2).
    expect(await memberOf(novBoys.id, 7)).toMatchObject({ add_queued_at: expect.any(String) });
    expect(await memberOf(novBoys.id, 11)).toMatchObject({ add_queued_at: null, invite_sent_at: null });
  });

  it('EP-GRP-08 sends the link only to the chosen members: a dry run reports flags, a student sent a link today is skipped, the real run queues one', async () => {
    const add = await call('POST', '/api/groups/2/members', { body: { student_ids: [10, 11, 9] } });
    expect(add.status).toBe(200);
    // A10 is already a member of this group.
    expect(add.body).toEqual({ added: 2, moved: 0 });

    const dry = await call('POST', '/api/groups/2/send-invites', { body: { student_ids: [3, 4, 10, 11, 9], dry_run: true } });
    expect(dry.status).toBe(200);
    const dryBody = dry.body as {
      queued: number;
      skipped: Array<{ student: { id: number }; reason: string }>;
      estimate: { count: number; minutes: number; finishes_at: string; spills_to_next_day: boolean };
    };
    expect(dryBody.queued).toBe(0);
    // A04 was sent a link the day before the test clock's day (the seed, T-E2E-33), so it can go again today
    // (BR-GRP-06); the same-day skip is the `again` call below.
    expect(dryBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 10, reason: 'blocked' },
      { id: 11, reason: 'invalid_number' },
      { id: 9, reason: 'archived' },
    ]);
    expect(dryBody.estimate).toEqual({ count: 2, minutes: 1, finishes_at: '2026-12-20T04:31:00.000Z', spills_to_next_day: false });

    const beforeOutbox = (await call('GET', '/api/wa/outbox')).body as { items: unknown[] };
    expect(beforeOutbox.items).toHaveLength(0);

    const real = await call('POST', '/api/groups/2/send-invites', { body: { student_ids: [3, 4, 10, 11, 9], dry_run: false } });
    const realBody = real.body as typeof dryBody;
    expect(realBody.queued).toBe(2);
    expect(realBody.skipped.map((s) => s.student.id)).toEqual([10, 11, 9]);

    // Only A03 and A04 have a link sent; a member who was not named is not touched.
    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    expect(girls.group.invited_count).toBe(2);
    const sent = Object.fromEntries(girls.members.map((m) => [m.student.id, m.invite_sent_at]));
    expect(sent[3]).toBe('2026-12-20T04:30:00.000Z');
    expect(sent[4]).toBe('2026-12-20T04:30:00.000Z');
    expect(sent[10]).toBeNull();
    expect(sent[11]).toBeNull();
    expect(sent[9]).toBeNull();

    const invites = await outboxInvites();
    expect(invites).toHaveLength(2);
    expect(invites.map((i) => i.target).sort()).toEqual(['9847011203', '9847011204']);
    expect(invites[0].body).toContain('https://chat.whatsapp.com/pulikkal-girls-dec-2026');
    const pending = (await call('GET', '/api/wa/outbox')).body as { items: Array<{ template_kind: string; status: string }> };
    expect(pending.items.find((i) => i.template_kind === 'group_invite')?.status).toBe('pending');

    const again = await call('POST', '/api/groups/2/send-invites', { body: { student_ids: [3], dry_run: true } });
    const againBody = again.body as typeof dryBody;
    expect(againBody.estimate.count).toBe(0);
    expect(againBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([{ id: 3, reason: 'already_today' }]);

    // BR-GRP-06 and D-096: no member list is a send; the request must name students.
    const none = await call('POST', '/api/groups/2/send-invites', { body: { dry_run: true } });
    expect(none.status).toBe(400);
  });

  it('EP-GRP-09 marks members as added, and as not added, and refuses a student who is not a member (BR-GRP-11)', async () => {
    await directAddsOff();
    await call('POST', '/api/groups/1/members', { body: { student_ids: [1] } });
    const before = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    // A01 was sent the link at once (D-100); marking is about who has joined.
    expect(before.group.waiting_count).toBe(0);
    expect(before.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const marked = await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [1], added: true } });
    expect(marked.status).toBe(200);
    const markedBody = marked.body as EpGrp03Response;
    expect(markedBody.group.waiting_count).toBe(0);
    const firstTime = markedBody.members.find((m) => m.student.id === 1)?.wa_added_at;
    expect(firstTime).toBe('2026-12-20T04:30:00.000Z');

    // A repeat keeps the first time.
    setStoreClock(() => new Date('2026-12-21T04:30:00Z'));
    const repeat = await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [1], added: true } });
    expect((repeat.body as EpGrp03Response).members.find((m) => m.student.id === 1)?.wa_added_at).toBe(firstTime);

    const unmarked = await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [1], added: false } });
    const unmarkedBody = unmarked.body as EpGrp03Response;
    expect(unmarkedBody.group.waiting_count).toBe(0);
    expect(unmarkedBody.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const stranger = await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [7], added: true } });
    expect(stranger.status).toBe(400);
  });

  it('T-DSH-12 shows the alert GROUP_TO_ADD for members who have not joined, and drops it when they are marked (BR-DSH-07, D-129)', async () => {
    // A04 was sent the link and has not joined, and A10 is marked Do not message: both count (D-129; it was
    // 1 before, when a member who had the link was not counted). Both are in the Girls group.
    const toAdd = await alertOf('GROUP_TO_ADD');
    expect(toAdd?.count).toBe(2);
    expect(toAdd?.link).toBe('/b/pulikkal/groups/2');

    await call('POST', '/api/groups/2/members/mark-added', { body: { student_ids: [10], added: true } });
    expect((await alertOf('GROUP_TO_ADD'))?.count).toBe(1);
    await call('POST', '/api/groups/2/members/mark-added', { body: { student_ids: [4], added: true } });
    expect(await alertOf('GROUP_TO_ADD')).toBeUndefined();
    // The two alerts are different: STUDENT_NO_GROUP is about students in no group at all.
    expect(await alertOf('STUDENT_NO_GROUP')).toBeDefined();
  });

  it('EP-GRP-04 a pasted link replaces the link and brings in the members a person was needed for; EP-GRP-05 adds and moves; EP-GRP-06 removes', async () => {
    await directAddsOff();
    const batch = await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS } });
    const [janBoys] = (batch.body as EpGrp02Response).groups;
    expect(janBoys.id).toBe(3);

    // The January Boys group has its link, so a member is sent it at once (direct adding is off).
    const first = await call('POST', '/api/groups/3/members', { body: { student_ids: [1] } });
    expect(first.body).toEqual({ added: 1, moved: 0 });
    const before = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(before.group.invited_count).toBe(1);
    expect(before.group.waiting_count).toBe(0);

    // Replacing the link sends nothing new: the member already has a link (BR-GRP-04).
    const patched = await call('PATCH', '/api/groups/3', { body: { invite_link: 'https://chat.whatsapp.com/pasted-boys' } });
    expect(patched.status).toBe(200);
    const patchedBody = patched.body as { group: { wa_status: string; invite_link: string }; brought_in: number };
    expect(patchedBody.group).toMatchObject({ wa_status: 'manual', invite_link: 'https://chat.whatsapp.com/pasted-boys' });
    expect(patchedBody.brought_in).toBe(0);
    expect((await call('PATCH', '/api/groups/3', { body: { invite_link: 'https://example.com/x' } })).status).toBe(400);
    // The name is never locked (D-113).
    const renamed = await call('PATCH', '/api/groups/3', { body: { name: 'January boys' } });
    expect((renamed.body as { group: { name: string } }).group.name).toBe('January boys');

    // A02 is in the December Boys group, marked added; moving them gives To add again in the new
    // group, where the link of that group is sent by itself (BR-GRP-05, D-100).
    await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [2], added: true } });
    const moved = await call('POST', '/api/groups/3/members', { body: { student_ids: [2, 1] } });
    expect(moved.status).toBe(200);
    expect(moved.body).toEqual({ added: 0, moved: 1 });

    expect(await members(1)).toEqual([]);
    const newBoys = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(newBoys.group.member_count).toBe(2);
    expect(newBoys.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 1, source: 'manual' },
      { id: 2, source: 'manual' },
    ]);
    expect(newBoys.members.every((m) => m.wa_added_at === null && m.invite_sent_at !== null)).toBe(true);
    expect(newBoys.group.waiting_count).toBe(0);

    expect((await call('DELETE', '/api/groups/3/members/2')).status).toBe(204);
    expect((await members(3)).map((m) => m.student.id)).toEqual([1]);
    expect((await call('DELETE', '/api/groups/3/members/2')).status).toBe(404);
  });

  it('EP-GRP-04 a pasted link brings in the member the day-s limit had left to staff', async () => {
    await setAddsPerDay(1);
    const [a, b] = [await enrol(), await enrol()];
    expect(a.placement?.step).toBe('adding');
    expect(b.placement?.step).toBe('limit_reached');
    await setAddsPerDay(5);
    const patched = await call('PATCH', '/api/groups/1', { body: { invite_link: 'https://chat.whatsapp.com/pulikkal-boys-dec-2026-b' } });
    expect((patched.body as { brought_in: number }).brought_in).toBe(1);
    expect(await memberOf(1, b.student.id)).toMatchObject({ add_queued_at: expect.any(String) });
  });

  it('T-GRP-20 the link is not sent for a student who is archived, not on WhatsApp or marked Do not message', async () => {
    await directAddsOff();
    // Girls group: A09 is archived, A11 is not on WhatsApp, A10 is marked Do not message and is
    // already a member, A06 is a normal student.
    const added = await call('POST', '/api/groups/2/members', { body: { student_ids: [9, 11, 6] } });
    expect(added.body).toEqual({ added: 3, moved: 0 });
    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    const flags = Object.fromEntries(girls.members.map((m) => [m.student.id, m.invite_sent_at !== null]));
    expect(flags[6]).toBe(true);
    expect(flags[9]).toBe(false);
    expect(flags[10]).toBe(false);
    expect(flags[11]).toBe(false);
    expect(girls.group.waiting_count).toBe(3);

    expect((await outboxInvites()).map((i) => i.target)).toEqual(['9847011206']);
    // A09, A10 and A11 need a person; A04 and A06 were sent the link and have not joined (D-129).
    expect((await alertOf('GROUP_TO_ADD'))?.count).toBe(5);
  });

  it('T-GRP-22 a boy and a girl go to their own group and each is sent the link of that group (adding off)', async () => {
    await directAddsOff();
    const batch = await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS } });
    const [boys, girls] = (batch.body as EpGrp02Response).groups;

    const boy = await enrol({ enrol_date: '2026-12-15' });
    const girl = await enrol({ enrol_date: '2026-12-15', gender: 'female' });
    expect([boy.placement?.group.id, girl.placement?.group.id]).toEqual([1, 2]);
    expect([boy.placement?.step, girl.placement?.step]).toEqual(['link_sent', 'link_sent']);
    const dec = Object.fromEntries((await outboxInvites()).map((i) => [i.target, i.body]));
    expect(dec[`${nextPhone - 1}`]).toContain('pulikkal-boys-dec-2026');
    expect(dec[`${nextPhone}`]).toContain('pulikkal-girls-dec-2026');

    const jan1 = await enrol({ enrol_date: '2027-01-10' });
    const jan2 = await enrol({ enrol_date: '2027-01-12' });
    expect([jan1.placement?.group.id, jan2.placement?.group.id]).toEqual([boys.id, boys.id]);
    expect((await members(boys.id)).every((m) => m.invite_sent_at !== null && m.source === 'enrolment')).toBe(true);
    expect(await members(girls.id)).toEqual([]);
    const jan = (await outboxInvites()).filter((i) => i.body.includes('jan-boys'));
    expect(jan.map((i) => i.target).sort()).toEqual([`${nextPhone - 1}`, `${nextPhone}`]);
  });
});

describe('adding students to the group on WhatsApp (D-103, D-113)', () => {
  it('T-GRP-24 an enrolment queues a direct add and no link; the add is settled 5 seconds later', async () => {
    const boy = await enrol();
    expect(boy.placement).toEqual({ group: { id: 1, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' });

    const queued = await memberOf(1, boy.student.id);
    expect(queued?.add_queued_at).toBe('2026-12-20T04:30:00.000Z');
    expect(queued?.wa_added_at).toBeNull();
    expect(queued?.invite_sent_at).toBeNull();
    expect(await outboxInvites()).toEqual([]);
    const during = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    // Being added is not "needs a person".
    expect(during.group.waiting_count).toBe(0);
    expect(during.group.direct_add).toBe(true);

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const settled = await memberOf(1, boy.student.id);
    expect(settled?.add_queued_at).toBeNull();
    expect(settled?.wa_added_at).toBe('2026-12-20T04:30:06.000Z');
    expect(settled?.add_error).toBeNull();
    expect(await outboxInvites()).toEqual([]);
  });

  it('T-GRP-25 at the day-s limit nothing is queued: the student stays To add and the alert tells staff', async () => {
    await setAddsPerDay(1);
    const steps = [await enrol(), await enrol(), await enrol()].map((p) => p.placement?.step);
    expect(steps).toEqual(['adding', 'limit_reached', 'limit_reached']);
    // Not even the link is sent at the limit: staff decide.
    expect(await outboxInvites()).toEqual([]);
    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.group.waiting_count).toBe(2);
    expect(boys.members.filter((m) => m.source === 'enrolment' && m.add_queued_at === null)).toHaveLength(2);

    // The two boys, A10 of the seed who is marked Do not message, and A04, who was sent the link and has
    // not joined (D-129).
    expect((await alertOf('GROUP_TO_ADD'))?.count).toBe(4);

    const status = (await call('GET', '/api/wa/status')).body as { sender: { adds_per_day: number; added_today: number } };
    expect(status.sender).toMatchObject({ adds_per_day: 1, added_today: 1 });
  });

  it('T-GRP-26 a student whom WhatsApp does not let be added ends refused, and the link is sent by itself', async () => {
    // A12 (PLK-00012) is the sample student of docs/17 section 2.3.
    const res = await call('POST', '/api/groups/1/members', { body: { student_ids: [12] } });
    expect(res.status).toBe(200);
    expect(await outboxInvites()).toEqual([]);

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const member = await memberOf(1, 12);
    expect(member?.add_error).toBe('refused');
    expect(member?.add_queued_at).toBeNull();
    expect(member?.wa_added_at).toBeNull();
    expect(member?.invite_sent_at).toBe('2026-12-20T04:30:06.000Z');
    expect((await outboxInvites()).map((i) => i.target)).toEqual(['9847011212']);
    // The student has the link now, so staff are not asked to act.
    expect(((await call('GET', '/api/groups/1')).body as EpGrp03Response).group.waiting_count).toBe(0);
  });

  it('T-GRP-28 the first step that applies: leave it to staff, or send the link when adding is off', async () => {
    // A11 is not on WhatsApp: the software neither adds nor sends, and the member is left to staff.
    expect((await call('POST', '/api/groups/2/members', { body: { student_ids: [11] } })).status).toBe(200);
    expect(await memberOf(2, 11)).toMatchObject({ add_queued_at: null, invite_sent_at: null, wa_added_at: null });

    // A branch with no number: the student is placed and left to staff.
    const b2Batch = await call('POST', '/api/groups/batch', {
      headers: BRANCH2_HEADERS,
      body: { start_date: '2026-12-01', end_date: '2026-12-31', male_invite_link: 'https://chat.whatsapp.com/b2-boys', female_invite_link: 'https://chat.whatsapp.com/b2-girls' },
    });
    expect(b2Batch.status).toBe(200);
    const b2Groups = (b2Batch.body as EpGrp02Response).groups;
    expect(b2Groups.every((g) => g.wa_status === 'manual' && g.direct_add === false)).toBe(true);
    const b2 = await enrol({}, BRANCH2_HEADERS);
    expect(b2.placement).toEqual({ group: { id: b2Groups[0].id, name: b2Groups[0].name }, step: 'needs_staff' });

    // Adding switched off: the link is the path, as under D-100.
    await setAddsPerDay(0);
    const off = await enrol();
    expect(off.placement?.step).toBe('link_sent');
    expect((await outboxInvites()).map((i) => i.target)).toEqual([`${nextPhone}`]);
    expect(((await call('GET', '/api/groups/1')).body as EpGrp03Response).group.direct_add).toBe(false);
  });

  it('T-GRP-29 EP-GRP-10 queues the add for chosen To-add members and says why the others were skipped', async () => {
    // A04 has the link and has not joined; A03 is in the group; A10 is marked Do not message.
    const res = await call('POST', '/api/groups/2/wa-add', { body: { student_ids: [3, 4, 10] } });
    expect(res.status).toBe(200);
    const body = res.body as EpGrp10Response;
    expect(body.queued).toBe(1);
    expect(body.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 3, reason: 'in_group' },
      { id: 10, reason: 'blocked' },
    ]);
    expect(body.members.find((m) => m.student.id === 4)?.add_queued_at).toBe('2026-12-20T04:30:00.000Z');

    const again = (await call('POST', '/api/groups/2/wa-add', { body: { student_ids: [4] } })).body as EpGrp10Response;
    expect(again.queued).toBe(0);
    expect(again.skipped.map((s) => s.reason)).toEqual(['already_queued']);

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    expect((await memberOf(2, 4))?.wa_added_at).toBe('2026-12-20T04:30:06.000Z');

    // A student who is not a member, an instructor, a group with no link, and adding switched off.
    expect((await call('POST', '/api/groups/2/wa-add', { body: { student_ids: [1] } })).status).toBe(400);
    expect((await call('POST', '/api/groups/2/wa-add', { headers: INSTRUCTOR_HEADERS, body: { student_ids: [4] } })).status).toBe(403);
    await call('PATCH', '/api/groups/1', { body: { invite_link: null } });
    const notReady = await call('POST', '/api/groups/1/wa-add', { body: { student_ids: [2] } });
    expect((notReady.body as { error: { code: string } }).error.code).toBe('GROUP_NOT_READY');
    await setAddsPerDay(0);
    const off = await call('POST', '/api/groups/2/wa-add', { body: { student_ids: [10] } });
    expect((off.body as { error: { code: string } }).error.code).toBe('WRONG_STATUS');
  });

  it('T-GRP-29 EP-GRP-10 stops at the day-s limit', async () => {
    await setAddsPerDay(1);
    await call('POST', '/api/groups/2/members', { body: { student_ids: [6] } });
    // Adding A06 used the one add of the day, so A04 is left with the reason.
    const res = (await call('POST', '/api/groups/2/wa-add', { body: { student_ids: [4] } })).body as EpGrp10Response;
    expect(res.queued).toBe(0);
    expect(res.skipped).toEqual([{ student: expect.objectContaining({ id: 4 }), reason: 'limit_reached' }]);
  });

  it('T-GRP-30 marking as added ends a queued add; moving a member queues the add for the new group', async () => {
    await call('POST', '/api/groups/1/members', { body: { student_ids: [1, 7] } });
    const marked = (await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [1], added: true } })).body as EpGrp03Response;
    expect(marked.members.find((m) => m.student.id === 1)).toMatchObject({ add_queued_at: null, wa_added_at: '2026-12-20T04:30:00.000Z' });

    await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS },
    });
    const moved = await call('POST', '/api/groups/3/members', { body: { student_ids: [7] } });
    expect(moved.body).toEqual({ added: 0, moved: 1 });
    expect(await memberOf(1, 7)).toBeUndefined();
    // To add again in the new group, and brought into it at once: a pasted-link group adds directly too.
    expect(await memberOf(3, 7)).toMatchObject({ add_queued_at: '2026-12-20T04:30:00.000Z', wa_added_at: null });
  });
});

describe('check who joined (EP-GRP-11, BR-GRP-14, BR-WA-55, D-113)', () => {
  it('T-GRP-36 reads the group: members who took the link are In the group, the others stay To add', async () => {
    const before = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    expect(before.group.members_checked_at).toBeNull();
    expect(before.group.waiting_count).toBe(1);

    const res = await call('POST', '/api/groups/2/check-members');
    expect(res.status).toBe(200);
    const body = res.body as EpGrp11Response;
    expect(body.queued).toBe(true);
    expect(body.group.members_checked_at).toBe('2026-12-20T04:30:00.000Z');
    // A04 had the link and joined by it; A03 was in already; A10 (Do not message) is still To add.
    expect(await memberOf(2, 4)).toMatchObject({ wa_added_at: '2026-12-20T04:30:00.000Z', add_error: null });
    expect(await memberOf(2, 3)).toMatchObject({ wa_added_at: expect.any(String) });
    expect(await memberOf(2, 10)).toMatchObject({ wa_added_at: null });
    expect(body.group.added_count).toBe(2);
    expect(body.group.waiting_count).toBe(1);
    expect((await alertOf('GROUP_TO_ADD'))?.count).toBe(1);

    const dash = (await call('GET', '/api/dashboard')).body as { activity: Array<{ action: string; summary: string }> };
    expect(dash.activity.some((a) => a.action === 'group.members_checked')).toBe(true);

    // A later check moves the time on.
    setStoreClock(() => new Date('2026-12-20T05:30:00Z'));
    const again = (await call('POST', '/api/groups/2/check-members')).body as EpGrp11Response;
    expect(again.group.members_checked_at).toBe('2026-12-20T05:30:00.000Z');
  });

  it('T-GRP-36 is for staff and the Super Admin only, needs a link and a number', async () => {
    expect((await call('POST', '/api/groups/2/check-members', { headers: INSTRUCTOR_HEADERS })).status).toBe(403);
    expect((await call('POST', '/api/groups/2/check-members', { headers: OWNER_HEADERS })).status).toBe(200);
    expect((await call('POST', '/api/groups/99/check-members')).status).toBe(404);

    await call('PATCH', '/api/groups/1', { body: { invite_link: null } });
    const noLink = await call('POST', '/api/groups/1/check-members');
    expect(noLink.status).toBe(422);
    expect((noLink.body as { error: { code: string } }).error.code).toBe('GROUP_NOT_READY');

    // A branch with no number linked.
    const b2 = await call('POST', '/api/groups/batch', {
      headers: BRANCH2_HEADERS,
      body: { start_date: '2027-01-01', end_date: '2027-01-31', ...LINKS },
    });
    const id = (b2.body as EpGrp02Response).groups[0].id;
    const noSender = await call('POST', `/api/groups/${id}/check-members`, { headers: BRANCH2_HEADERS });
    expect(noSender.status).toBe(422);
    expect((noSender.body as { error: { code: string } }).error.code).toBe('WA_NO_SENDER');
  });
});
