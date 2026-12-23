import type {
  EpGrp02Response,
  EpGrp03Response,
  EpGrp10Response,
  InstructorStageResponse,
  LearnersPassedResponse,
  PassedGroupsResponse,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const OWNER_HEADERS = { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'pulikkal' };
const INSTRUCTOR_HEADERS = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };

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
 * docs/13 section 5.4: the cases T-GRP-01 to 22 prove the link path of D-100, so they run with direct
 * adding switched off (`adds_per_day` = 0, BR-GRP-04 step 3).
 */
const directAddsOff = () => setAddsPerDay(0);

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock group routes and learner-s test passed (F11-S03)', () => {
  it('T-MOCK-01 answers EP-GRP-01..09 and EP-STU-07 across seed, demo and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const batch = await call('POST', '/api/groups/batch', {
        body: { start_date: '2027-01-01', end_date: '2027-01-31' },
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
      expect(
        (
          await call('POST', `/api/groups/${groupId}/members`, {
            body: { student_ids: [sid] },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', `/api/groups/${groupId}/send-invites`, {
            body: { student_ids: [sid], dry_run: true },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', `/api/groups/${groupId}/send-invites`, {
            body: { student_ids: [sid], dry_run: false },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', `/api/groups/${groupId}/members/mark-added`, {
            body: { student_ids: [sid], added: true },
          })
        ).status,
      ).toBe(200);
      expect((await call('PATCH', `/api/groups/${groupId}`, { body: { archived: false } })).status).toBe(
        200,
      );
      expect((await call('DELETE', `/api/groups/${groupId}/members/${sid}`)).status).toBe(204);
      expect((await call('POST', `/api/groups/${groupId}/wa-group`)).status).toBe(200);
      expect(
        (
          await call('POST', '/api/students/learners-passed', {
            body: { student_ids: [sid], passed_on: '2026-12-15' },
          })
        ).status,
      ).toBe(200);
    }
  });

  it('seeds the December period, derives A02 group from membership, and leaves branch2 without groups', async () => {
    const list = await call('GET', '/api/groups');
    expect(list.status).toBe(200);
    const body = list.body as {
      items: Array<{
        id: number;
        name: string;
        wa_status: string;
        invite_link: string | null;
        member_count: number;
        invited_count: number;
        waiting_count: number;
      }>;
      unplaced: number;
    };
    expect(body.items.map((g) => g.name)).toEqual([
      'Pulikkal Boys Dec 2026',
      'Pulikkal Girls Dec 2026',
    ]);
    expect(body.items.every((g) => g.wa_status === 'ready' && g.invite_link !== null)).toBe(true);
    expect(body.items[0].member_count).toBe(1);
    expect(body.items[0].invited_count).toBe(1);
    expect(body.items[0].waiting_count).toBe(0);
    expect(body.items[1].member_count).toBe(3);
    expect(body.items[1].invited_count).toBe(1);
    // docs/13 §2: A03 is in the group; A04 has the link and has not joined; A10 is marked Do not
    // message, so no link was sent by itself and someone must look at them (BR-GRP-04, D-100).
    expect(body.items[1].waiting_count).toBe(1);
    // A05 only: A14 and A15 passed long ago but are past students, who need no group (BR-GRP-03).
    expect(body.unplaced).toBe(1);

    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 2, source: 'learners_passed' },
    ]);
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

    const a02 = (await call('GET', '/api/students/2')).body as {
      student: { group: { id: number; name: string } | null };
    };
    expect(a02.student.group).toEqual({ id: 1, name: 'Pulikkal Boys Dec 2026' });

    const a05 = (await call('GET', '/api/students/5')).body as {
      student: { group: { id: number; name: string } | null };
    };
    expect(a05.student.group).toBeNull();

    const branch2 = await call('GET', '/api/groups', {
      headers: { Authorization: 'Bearer mock.staff.b@test' },
    });
    const branch2Body = branch2.body as { items: unknown[]; unplaced: number };
    expect(branch2Body.items).toEqual([]);
    expect(branch2Body.unplaced).toBe(4);
  });

  it('EP-STU-07 places A01 in Boys and queues the link by itself, answers no_gender for A08, and skips passed, archived or Learning-only students (D-100)', async () => {
    await directAddsOff();
    const res = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1, 8], passed_on: '2026-12-15' },
    });
    expect(res.status).toBe(200);
    const body = res.body as LearnersPassedResponse;
    expect(body.updated).toBe(2);
    expect(body.placed).toEqual([
      {
        student: expect.objectContaining({ id: 1, code: 'PLK-00001' }),
        group: { id: 1, name: 'Pulikkal Boys Dec 2026' },
        step: 'link_sent',
      },
    ]);
    expect(body.unplaced).toEqual([
      { student: expect.objectContaining({ id: 8, code: 'PLK-00008' }), reason: 'no_gender' },
    ]);
    expect(body.skipped).toEqual([]);
    expect(body).not.toHaveProperty('invites');

    const a01 = (await call('GET', '/api/students/1')).body as {
      student: {
        group: { id: number; name: string } | null;
        stage: string;
        learners_passed_on: string | null;
      };
    };
    expect(a01.student.group).toEqual({ id: 1, name: 'Pulikkal Boys Dec 2026' });
    expect(a01.student.stage).toBe('learners_passed');
    expect(a01.student.learners_passed_on).toBe('2026-12-15');

    const a08 = (await call('GET', '/api/students/8')).body as {
      student: { group: unknown; stage: string };
    };
    expect(a08.student.group).toBeNull();
    expect(a08.student.stage).toBe('learners_passed');

    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.group.member_count).toBe(2);
    expect(boys.group.invited_count).toBe(2);
    // A01 was sent the link at once, so nobody needs a person (BR-GRP-04).
    expect(boys.group.waiting_count).toBe(0);
    expect(boys.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{
        template_kind: string;
        status: string;
        target: string;
        student: { id: number } | null;
      }>;
    };
    // D-100: the Boys group is ready, so placing A01 queued the link of that group, once.
    const invites = outbox.items.filter((i) => i.template_kind === 'group_invite');
    expect(invites).toHaveLength(1);
    expect(invites[0].target).toBe('9847011201');

    const repeat = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [2, 1, 9], passed_on: '2026-12-16' },
    });
    const repeatBody = repeat.body as LearnersPassedResponse;
    expect(repeatBody.updated).toBe(0);
    expect(repeatBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 2, reason: 'already_passed' },
      { id: 1, reason: 'already_passed' },
      { id: 9, reason: 'archived' },
    ]);

    const learningOnly = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [13], passed_on: '2026-12-16' },
    });
    const learningOnlyBody = learningOnly.body as LearnersPassedResponse;
    expect(learningOnlyBody.updated).toBe(0);
    expect(learningOnlyBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 13, reason: 'no_licence' },
    ]);

    const noGroup = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [6], passed_on: '2027-02-02' },
    });
    const noGroupBody = noGroup.body as LearnersPassedResponse;
    expect(noGroupBody.unplaced).toEqual([
      { student: expect.objectContaining({ id: 6, code: 'PLK-00006' }), reason: 'no_group' },
    ]);
  });

  it('creates a batch period as creating, turns it ready after 5 seconds on the clock, and places A05 in a November period', async () => {
    await directAddsOff();
    const batch = await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31' },
    });
    const batchBody = batch.body as EpGrp02Response;
    expect(batchBody.placed).toBe(0);
    expect(batchBody.groups.map((g) => g.name)).toEqual([
      'Pulikkal Boys Jan 2027',
      'Pulikkal Girls Jan 2027',
    ]);
    expect(batchBody.groups.every((g) => g.wa_status === 'creating' && g.invite_link === null)).toBe(
      true,
    );

    const before = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(before.group.wa_status).toBe('creating');
    expect(before.group.invite_link).toBeNull();

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const after = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(after.group.wa_status).toBe('ready');
    expect(after.group.invite_link).toBeTruthy();

    const november = await call('POST', '/api/groups/batch', {
      body: { start_date: '2026-11-01', end_date: '2026-11-30' },
    });
    const novemberBody = november.body as EpGrp02Response;
    expect(novemberBody.placed).toBe(1);
    const novemberBoys = (await call('GET', `/api/groups/${novemberBody.groups[0].id}`)).body as EpGrp03Response;
    expect(novemberBoys.members.map((m) => m.student.id)).toEqual([5]);
    expect(novemberBoys.members[0].source).toBe('learners_passed');

    const list = (await call('GET', '/api/groups')).body as { items: unknown[]; unplaced: number };
    expect(list.unplaced).toBe(0);
    // The November groups are still being created, so A05 waits and nothing is queued yet.
    const outbox = (await call('GET', '/api/wa/outbox')).body as { items: unknown[] };
    expect(outbox.items).toHaveLength(0);
    expect(novemberBoys.group.waiting_count).toBe(1);

    // The group becomes ready 5 seconds later and the member waiting for it is sent its link (BR-WA-50).
    setStoreClock(() => new Date('2026-12-20T04:30:12Z'));
    const ready = (await call('GET', `/api/groups/${novemberBody.groups[0].id}`)).body as EpGrp03Response;
    expect(ready.group.wa_status).toBe('ready');
    expect(ready.group.waiting_count).toBe(0);
    expect(ready.group.invited_count).toBe(1);
    const afterOutbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; body: string; target: string }>;
    };
    const links = afterOutbox.items.filter((i) => i.template_kind === 'group_invite');
    expect(links).toHaveLength(1);
    expect(links[0].target).toBe('9847011205');
    expect(links[0].body).toContain(ready.group.invite_link);
  });

  it('EP-GRP-08 sends the link only to the chosen members: a dry run reports flags, a student sent a link today is skipped, the real run queues one', async () => {
    const add = await call('POST', '/api/groups/2/members', {
      body: { student_ids: [10, 11, 9] },
    });
    expect(add.status).toBe(200);
    // A10 is already a member of this group.
    expect(add.body).toEqual({ added: 2, moved: 0 });

    const dry = await call('POST', '/api/groups/2/send-invites', {
      body: { student_ids: [3, 4, 10, 11, 9], dry_run: true },
    });
    expect(dry.status).toBe(200);
    const dryBody = dry.body as {
      queued: number;
      skipped: Array<{ student: { id: number }; reason: string }>;
      estimate: { count: number; minutes: number; finishes_at: string; spills_to_next_day: boolean };
    };
    expect(dryBody.queued).toBe(0);
    // A04 was sent a link on the seed day, which is the test clock's day (BR-GRP-06).
    expect(dryBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 4, reason: 'already_today' },
      { id: 10, reason: 'blocked' },
      { id: 11, reason: 'invalid_number' },
      { id: 9, reason: 'archived' },
    ]);
    expect(dryBody.estimate).toEqual({
      count: 1,
      minutes: 1,
      finishes_at: '2026-12-20T04:31:00.000Z',
      spills_to_next_day: false,
    });

    const beforeOutbox = (await call('GET', '/api/wa/outbox')).body as { items: unknown[] };
    expect(beforeOutbox.items).toHaveLength(0);

    const real = await call('POST', '/api/groups/2/send-invites', {
      body: { student_ids: [3, 4, 10, 11, 9], dry_run: false },
    });
    const realBody = real.body as typeof dryBody;
    expect(realBody.queued).toBe(1);
    expect(realBody.skipped.map((s) => s.student.id)).toEqual([4, 10, 11, 9]);

    // Only A03 and A04 have a link sent; a member who was not named is not touched.
    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    expect(girls.group.invited_count).toBe(2);
    const sent = Object.fromEntries(girls.members.map((m) => [m.student.id, m.invite_sent_at]));
    expect(sent[3]).toBe('2026-12-20T04:30:00.000Z');
    expect(sent[10]).toBeNull();
    expect(sent[11]).toBeNull();
    expect(sent[9]).toBeNull();

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; status: string; target: string; body: string }>;
    };
    const invites = outbox.items.filter((i) => i.template_kind === 'group_invite');
    expect(invites).toHaveLength(1);
    expect(invites[0].status).toBe('pending');
    expect(invites[0].target).toBe('9847011203');
    expect(invites[0].body).toContain('https://chat.whatsapp.com/pulikkal-girls-dec-2026');

    const again = await call('POST', '/api/groups/2/send-invites', {
      body: { student_ids: [3], dry_run: true },
    });
    const againBody = again.body as typeof dryBody;
    expect(againBody.estimate.count).toBe(0);
    expect(againBody.skipped.map((s) => ({ id: s.student.id, reason: s.reason }))).toEqual([
      { id: 3, reason: 'already_today' },
    ]);

    // BR-GRP-06 and D-096: no member list is a send; the request must name students.
    const none = await call('POST', '/api/groups/2/send-invites', { body: { dry_run: true } });
    expect(none.status).toBe(400);
  });

  it('EP-GRP-09 marks members as added, and as not added, and refuses a student who is not a member (BR-GRP-11)', async () => {
    await directAddsOff();
    await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1], passed_on: '2026-12-15' },
    });
    const before = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    // A01 was sent the link at once (D-100); marking is about who has joined.
    expect(before.group.waiting_count).toBe(0);
    expect(before.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const marked = await call('POST', '/api/groups/1/members/mark-added', {
      body: { student_ids: [1], added: true },
    });
    expect(marked.status).toBe(200);
    const markedBody = marked.body as EpGrp03Response;
    expect(markedBody.group.waiting_count).toBe(0);
    const firstTime = markedBody.members.find((m) => m.student.id === 1)?.wa_added_at;
    expect(firstTime).toBe('2026-12-20T04:30:00.000Z');

    // A repeat keeps the first time.
    setStoreClock(() => new Date('2026-12-21T04:30:00Z'));
    const repeat = await call('POST', '/api/groups/1/members/mark-added', {
      body: { student_ids: [1], added: true },
    });
    expect((repeat.body as EpGrp03Response).members.find((m) => m.student.id === 1)?.wa_added_at).toBe(firstTime);

    const unmarked = await call('POST', '/api/groups/1/members/mark-added', {
      body: { student_ids: [1], added: false },
    });
    const unmarkedBody = unmarked.body as EpGrp03Response;
    expect(unmarkedBody.group.waiting_count).toBe(0);
    expect(unmarkedBody.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const stranger = await call('POST', '/api/groups/1/members/mark-added', {
      body: { student_ids: [7], added: true },
    });
    expect(stranger.status).toBe(400);

    const activity = (await call('GET', '/api/students/1/history')).body as unknown;
    expect(activity).toBeDefined();
  });

  it('shows the alert GROUP_TO_ADD for members who need a person, and drops it when they are marked (BR-DSH-07)', async () => {
    const alerts = (await call('GET', '/api/alerts')).body as {
      items: Array<{ code: string; count: number | null; link: string | null }>;
    };
    const toAdd = alerts.items.find((a) => a.code === 'GROUP_TO_ADD');
    expect(toAdd?.count).toBe(1);
    expect(toAdd?.link).toBe('/b/pulikkal/groups');

    // A04 has the link; the member who needs a person is A10, who is marked Do not message.
    await call('POST', '/api/groups/2/members/mark-added', { body: { student_ids: [10], added: true } });
    const after = (await call('GET', '/api/alerts')).body as { items: Array<{ code: string }> };
    expect(after.items.some((a) => a.code === 'GROUP_TO_ADD')).toBe(false);
  });

  it('EP-GRP-04 pasted link switches to manual and sends the link to the members who have none; EP-GRP-05 adds and moves members; EP-GRP-06 removes', async () => {
    await directAddsOff();
    // A02 and A01 are placed in the January groups, which are still being created: they wait.
    await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31' },
    });
    const first = await call('POST', '/api/groups/3/members', { body: { student_ids: [1] } });
    expect(first.body).toEqual({ added: 1, moved: 0 });
    const waitingBefore = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(waitingBefore.group.wa_status).toBe('creating');
    expect(waitingBefore.group.waiting_count).toBe(1);
    expect(waitingBefore.group.invited_count).toBe(0);

    // BR-GRP-04, D-100: a pasted link makes the group manual and the waiting member is sent it now.
    const patched = await call('PATCH', '/api/groups/3', {
      body: { invite_link: 'https://chat.whatsapp.com/pasted-boys' },
    });
    expect(patched.status).toBe(200);
    const patchedBody = patched.body as {
      group: { wa_status: string; invite_link: string; invited_count: number; waiting_count: number };
      brought_in: number;
    };
    expect(patchedBody.group.wa_status).toBe('manual');
    expect(patchedBody.group.invite_link).toBe('https://chat.whatsapp.com/pasted-boys');
    expect(patchedBody.brought_in).toBe(1);
    expect(patchedBody.group.invited_count).toBe(1);
    expect(patchedBody.group.waiting_count).toBe(0);

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; body: string }>;
    };
    const links = outbox.items.filter((i) => i.template_kind === 'group_invite');
    expect(links).toHaveLength(1);
    expect(links[0].body).toContain('https://chat.whatsapp.com/pasted-boys');

    // A link pasted again sends nothing new: the member already has a link (BR-GRP-04).
    const again = await call('PATCH', '/api/groups/3', {
      body: { invite_link: 'https://chat.whatsapp.com/pasted-boys-2' },
    });
    expect((again.body as { brought_in: number }).brought_in).toBe(0);

    // A02 is in the December Boys group, marked added; moving them gives To add again in the new
    // group, where the link of that group is sent by itself (BR-GRP-05, D-100).
    await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [2], added: true } });
    const moved = await call('POST', '/api/groups/3/members', { body: { student_ids: [2, 1] } });
    expect(moved.status).toBe(200);
    expect(moved.body).toEqual({ added: 0, moved: 1 });

    const oldBoys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(oldBoys.members).toEqual([]);
    const newBoys = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(newBoys.group.member_count).toBe(2);
    expect(newBoys.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 1, source: 'manual' },
      { id: 2, source: 'manual' },
    ]);
    expect(newBoys.members.every((m) => m.wa_added_at === null && m.invite_sent_at !== null)).toBe(true);
    expect(newBoys.group.waiting_count).toBe(0);

    const removed = await call('DELETE', '/api/groups/3/members/2');
    expect(removed.status).toBe(204);
    const afterRemove = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(afterRemove.members.map((m) => m.student.id)).toEqual([1]);
    expect((await call('DELETE', '/api/groups/3/members/2')).status).toBe(404);
  });

  it('T-GRP-19 a link given for one group at creation makes that group manual; the other is created', async () => {
    const batch = await call('POST', '/api/groups/batch', {
      body: {
        start_date: '2027-01-01',
        end_date: '2027-01-31',
        male_invite_link: 'https://chat.whatsapp.com/boys-existing',
      },
    });
    expect(batch.status).toBe(200);
    const [boys, girls] = (batch.body as EpGrp02Response).groups;
    expect(boys.wa_status).toBe('manual');
    expect(boys.invite_link).toBe('https://chat.whatsapp.com/boys-existing');
    expect(girls.wa_status).toBe('creating');
    expect(girls.invite_link).toBeNull();

    const bad = await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-03-01', end_date: '2027-03-31', female_invite_link: 'https://example.com/x' },
    });
    expect(bad.status).toBe(400);
  });

  it('T-GRP-01 a group to be created is creating with a connected sender and pending without one (BR-GRP-01)', async () => {
    const withSender = await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31' },
    });
    expect((withSender.body as EpGrp02Response).groups.map((g) => g.wa_status)).toEqual(['creating', 'creating']);

    const branch2 = await call('POST', '/api/groups/batch', {
      headers: { Authorization: 'Bearer mock.staff.b@test', 'X-Branch': 'branch2' },
      body: { start_date: '2027-01-01', end_date: '2027-01-31' },
    });
    expect(branch2.status).toBe(200);
    expect((branch2.body as EpGrp02Response).groups.map((g) => g.wa_status)).toEqual(['pending', 'pending']);
  });

  it('T-GRP-20 the link is not sent for a student who is archived, not on WhatsApp or marked Do not message', async () => {
    await directAddsOff();
    // Girls group, ready: A09 is archived, A11 is not on WhatsApp, A10 is marked Do not message and is
    // already a member, A06 is a normal student.
    const added = await call('POST', '/api/groups/2/members', {
      body: { student_ids: [9, 11, 6] },
    });
    expect(added.body).toEqual({ added: 3, moved: 0 });
    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    const flags = Object.fromEntries(girls.members.map((m) => [m.student.id, m.invite_sent_at !== null]));
    expect(flags[6]).toBe(true);
    expect(flags[9]).toBe(false);
    expect(flags[10]).toBe(false);
    expect(flags[11]).toBe(false);
    expect(girls.group.waiting_count).toBe(3);

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; target: string }>;
    };
    const links = outbox.items.filter((i) => i.template_kind === 'group_invite');
    expect(links.map((i) => i.target)).toEqual(['9847011206']);

    const alerts = (await call('GET', '/api/alerts')).body as {
      items: Array<{ code: string; count: number | null }>;
    };
    expect(alerts.items.find((a) => a.code === 'GROUP_TO_ADD')?.count).toBe(3);
  });

  it('T-GRP-22 a boy and a girl go to their own group and each is sent the link of that group', async () => {
    await directAddsOff();
    const batch = await call('POST', '/api/groups/batch', {
      body: {
        start_date: '2027-01-01',
        end_date: '2027-01-31',
        male_invite_link: 'https://chat.whatsapp.com/boys-existing',
      },
    });
    const [boys, girls] = (batch.body as EpGrp02Response).groups;

    // December: A01 is a boy and A06 a girl; each goes to their own group and is sent that group's link.
    const passed = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1, 6], passed_on: '2026-12-15' },
    });
    expect((passed.body as LearnersPassedResponse).placed.map((p) => p.group.id)).toEqual([1, 2]);
    const decOutbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; body: string; target: string }>;
    };
    const decLinks = Object.fromEntries(
      decOutbox.items.filter((i) => i.template_kind === 'group_invite').map((i) => [i.target, i.body]),
    );
    expect(decLinks['9847011201']).toContain('pulikkal-boys-dec-2026');
    expect(decLinks['9847011206']).toContain('pulikkal-girls-dec-2026');

    const january = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [7, 12], passed_on: '2027-01-10' },
    });
    expect(january.status).toBe(200);
    // A07 and A12 are boys: both go to the January Boys group, which has a link, and are sent it at once.
    const boysAfter = (await call('GET', `/api/groups/${boys.id}`)).body as EpGrp03Response;
    expect(boysAfter.members.map((m) => m.student.id).sort()).toEqual([12, 7]);
    expect(boysAfter.members.every((m) => m.invite_sent_at !== null)).toBe(true);
    const girlsAfter = (await call('GET', `/api/groups/${girls.id}`)).body as EpGrp03Response;
    expect(girlsAfter.members).toEqual([]);
    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; body: string; target: string }>;
    };
    const jan = outbox.items.filter(
      (i) => i.template_kind === 'group_invite' && i.body.includes('boys-existing'),
    );
    expect(jan.map((i) => i.target).sort()).toEqual(['9847011207', '9847011212']);
  });
});

describe('the group at the learner-s test: added on WhatsApp (stage F21, D-102, D-103)', () => {
  const outboxInvites = async () =>
    ((await call('GET', '/api/wa/outbox')).body as { items: Array<{ template_kind: string; target: string }> }).items.filter(
      (i) => i.template_kind === 'group_invite',
    );
  const memberOf = async (groupId: number, studentId: number) =>
    ((await call('GET', `/api/groups/${groupId}`)).body as EpGrp03Response).members.find(
      (m) => m.student.id === studentId,
    );

  it('D-102 a batch period has no longest length', async () => {
    const long = await call('POST', '/api/groups/batch', {
      body: { start_date: '2028-01-01', end_date: '2029-02-03' },
    });
    expect(long.status).toBe(200);
    expect((long.body as EpGrp02Response).groups).toHaveLength(2);
  });

  it('T-GRP-23 EP-STU-20 gives the group of the pass date for each gender; an instructor gets that group only', async () => {
    await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31' } });
    const path = '/api/students/learners-passed/groups';
    const ask = (passedOn: string, headers = STAFF_HEADERS) =>
      handle({ method: 'GET', path, query: { passed_on: passedOn }, headers, body: undefined });

    const staff = (await ask('2026-12-14')).body as PassedGroupsResponse;
    expect(staff.male.suggested_id).toBe(1);
    expect(staff.female.suggested_id).toBe(2);
    // Staff may choose among every group of that gender that is not archived, newest period first.
    expect(staff.male.options.map((o) => o.name)).toEqual(['Pulikkal Boys Jan 2027', 'Pulikkal Boys Dec 2026']);
    expect(staff.male.options.find((o) => o.id === 1)).toMatchObject({ wa_status: 'ready', direct_add: true });
    // The January group has no link yet, so nobody is added there directly.
    expect(staff.male.options.find((o) => o.id === 3)).toMatchObject({ wa_status: 'creating', direct_add: false });
    expect(JSON.stringify(staff)).not.toContain('chat.whatsapp.com');

    const instructor = (await ask('2026-12-14', INSTRUCTOR_HEADERS)).body as PassedGroupsResponse;
    expect(instructor.male.suggested_id).toBe(1);
    expect(instructor.male.options.map((o) => o.id)).toEqual([1]);
    expect(instructor.female.options.map((o) => o.id)).toEqual([2]);

    const march = (await ask('2027-03-01')).body as PassedGroupsResponse;
    expect(march.male.suggested_id).toBeNull();
    expect(march.female.suggested_id).toBeNull();
    const marchForInstructor = (await ask('2027-03-01', INSTRUCTOR_HEADERS)).body as PassedGroupsResponse;
    expect(marchForInstructor.male.options).toEqual([]);

    expect((await handle({ method: 'GET', path, query: {}, headers: STAFF_HEADERS, body: undefined })).status).toBe(400);
  });

  it('T-GRP-24 marking a pass queues a direct add and no link; the add is settled 5 seconds later', async () => {
    const res = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1], passed_on: '2026-12-14' },
    });
    const body = res.body as LearnersPassedResponse;
    expect(body.placed).toEqual([
      { student: expect.objectContaining({ id: 1 }), group: { id: 1, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' },
    ]);

    const queued = await memberOf(1, 1);
    expect(queued?.add_queued_at).toBe('2026-12-20T04:30:00.000Z');
    expect(queued?.wa_added_at).toBeNull();
    expect(queued?.invite_sent_at).toBeNull();
    expect(await outboxInvites()).toEqual([]);
    const during = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    // Being added is not "needs a person".
    expect(during.group.waiting_count).toBe(0);
    expect(during.group.added_count).toBe(1);
    expect(during.group.direct_add).toBe(true);

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const settled = await memberOf(1, 1);
    expect(settled?.add_queued_at).toBeNull();
    expect(settled?.wa_added_at).toBe('2026-12-20T04:30:06.000Z');
    expect(settled?.add_error).toBeNull();
    const after = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(after.group.added_count).toBe(2);
    expect(await outboxInvites()).toEqual([]);
  });

  it('T-GRP-24 staff may choose another group of the same gender; the other gender and an archived group are refused', async () => {
    await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31' } });
    const chosen = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1, 6], passed_on: '2026-12-14', male_group_id: 3 },
    });
    const placed = (chosen.body as LearnersPassedResponse).placed;
    // The boy goes to the chosen January group, which has no link yet; the girl to the group of the date.
    expect(placed.map((p) => ({ id: p.student.id, group: p.group.id, step: p.step }))).toEqual([
      { id: 1, group: 3, step: 'waiting_for_group' },
      { id: 6, group: 2, step: 'adding' },
    ]);

    const wrongGender = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [7], passed_on: '2026-12-14', male_group_id: 2 },
    });
    expect(wrongGender.status).toBe(400);
    expect((wrongGender.body as { error: { fields: Record<string, string> } }).error.fields).toHaveProperty('male_group_id');

    await call('PATCH', '/api/groups/4', { body: { archived: true } });
    const archived = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [7], passed_on: '2026-12-14', female_group_id: 4 },
    });
    expect(archived.status).toBe(400);
    // Nothing was saved by the two refused calls.
    const a07 = (await call('GET', '/api/students/7')).body as { student: { learners_passed_on: string | null } };
    expect(a07.student.learners_passed_on).toBeNull();
  });

  it('T-GRP-25 at the day-s limit nothing is queued: the student stays To add and the alert tells staff', async () => {
    await setAddsPerDay(1);
    const res = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1, 7, 12], passed_on: '2026-12-14' },
    });
    expect((res.body as LearnersPassedResponse).placed.map((p) => ({ id: p.student.id, step: p.step }))).toEqual([
      { id: 1, step: 'adding' },
      { id: 7, step: 'limit_reached' },
      { id: 12, step: 'limit_reached' },
    ]);
    // Not even the link is sent at the limit: staff decide.
    expect(await outboxInvites()).toEqual([]);
    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.group.waiting_count).toBe(2);
    const left = boys.members.filter((m) => m.student.id === 7 || m.student.id === 12);
    expect(left.every((m) => m.add_queued_at === null && m.invite_sent_at === null && m.wa_added_at === null)).toBe(true);

    const alerts = (await call('GET', '/api/alerts')).body as { items: Array<{ code: string; count: number | null }> };
    // The two boys, and A10 of the seed who is marked Do not message.
    expect(alerts.items.find((a) => a.code === 'GROUP_TO_ADD')?.count).toBe(3);

    const status = (await call('GET', '/api/wa/status')).body as {
      sender: { adds_per_day: number; added_today: number };
    };
    expect(status.sender).toMatchObject({ adds_per_day: 1, added_today: 1 });
  });

  it('T-GRP-26 a student whom WhatsApp does not let be added ends refused, and the link is sent by itself', async () => {
    // A12 (PLK-00012) is the sample student of docs/17 section 2.3.
    const res = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [12], passed_on: '2026-12-14' },
    });
    expect((res.body as LearnersPassedResponse).placed[0].step).toBe('adding');
    expect(await outboxInvites()).toEqual([]);

    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const member = await memberOf(1, 12);
    expect(member?.add_error).toBe('refused');
    expect(member?.add_queued_at).toBeNull();
    expect(member?.wa_added_at).toBeNull();
    expect(member?.invite_sent_at).toBe('2026-12-20T04:30:06.000Z');
    expect((await outboxInvites()).map((i) => i.target)).toEqual(['9847011212']);
    // The student has the link now, so staff are not asked to act.
    const boys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(boys.group.waiting_count).toBe(0);
  });

  it('T-GRP-28 the first step that applies: wait for the group, leave it to staff, or send the link when adding is off', async () => {
    const batch = await call('POST', '/api/groups/batch', { body: { start_date: '2027-01-01', end_date: '2027-01-31' } });
    const [janBoys] = (batch.body as EpGrp02Response).groups;

    const waiting = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1], passed_on: '2027-01-05' },
    });
    expect((waiting.body as LearnersPassedResponse).placed[0].step).toBe('waiting_for_group');
    expect((await memberOf(janBoys.id, 1))?.add_queued_at).toBeNull();

    // The group becomes ready 5 seconds later and the member waiting for it is brought in: an add is queued.
    setStoreClock(() => new Date('2026-12-20T04:30:06Z'));
    const ready = (await call('GET', `/api/groups/${janBoys.id}`)).body as EpGrp03Response;
    expect(ready.group.wa_status).toBe('ready');
    expect(ready.members[0].add_queued_at).toBe('2026-12-20T04:30:06.000Z');
    expect(await outboxInvites()).toEqual([]);

    // A11 is not on WhatsApp: the software neither adds nor sends, and the member is left to staff.
    const notOnWhatsApp = await call('POST', '/api/groups/2/members', { body: { student_ids: [11] } });
    expect(notOnWhatsApp.status).toBe(200);
    const girls = (await call('GET', '/api/groups/2')).body as EpGrp03Response;
    const a11 = girls.members.find((m) => m.student.id === 11);
    expect(a11).toMatchObject({ add_queued_at: null, invite_sent_at: null, wa_added_at: null });

    // A branch with no number: the student is placed and left to staff.
    const b2Headers = { Authorization: 'Bearer mock.staff.b@test', 'X-Branch': 'branch2' };
    const b2Batch = await call('POST', '/api/groups/batch', {
      headers: b2Headers,
      body: {
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        male_invite_link: 'https://chat.whatsapp.com/b2-boys',
        female_invite_link: 'https://chat.whatsapp.com/b2-girls',
      },
    });
    expect(b2Batch.status).toBe(200);
    const b2Groups = (b2Batch.body as EpGrp02Response).groups;
    expect(b2Groups.every((g) => g.wa_status === 'manual' && g.direct_add === false)).toBe(true);

    // Adding switched off: the link is the path, as under D-100.
    await setAddsPerDay(0);
    const off = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [7], passed_on: '2026-12-14' },
    });
    expect((off.body as LearnersPassedResponse).placed[0].step).toBe('link_sent');
    expect((await outboxInvites()).map((i) => i.target)).toEqual(['9847011207']);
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
    expect(
      (await call('POST', '/api/groups/2/wa-add', { headers: INSTRUCTOR_HEADERS, body: { student_ids: [4] } })).status,
    ).toBe(403);
    await call('POST', '/api/groups/batch', { body: { start_date: '2027-02-01', end_date: '2027-02-28' } });
    const notReady = await call('POST', '/api/groups/3/wa-add', { body: { student_ids: [1] } });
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
    await call('POST', '/api/students/learners-passed', { body: { student_ids: [1, 7], passed_on: '2026-12-14' } });
    const marked = (await call('POST', '/api/groups/1/members/mark-added', { body: { student_ids: [1], added: true } }))
      .body as EpGrp03Response;
    expect(marked.members.find((m) => m.student.id === 1)).toMatchObject({
      add_queued_at: null,
      wa_added_at: '2026-12-20T04:30:00.000Z',
    });

    await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31', male_invite_link: 'https://chat.whatsapp.com/jan-boys' },
    });
    const moved = await call('POST', '/api/groups/3/members', { body: { student_ids: [7] } });
    expect(moved.body).toEqual({ added: 0, moved: 1 });
    expect(await memberOf(1, 7)).toBeUndefined();
    // To add again in the new group, and brought into it at once: a pasted-link group adds directly too.
    expect(await memberOf(3, 7)).toMatchObject({ add_queued_at: '2026-12-20T04:30:00.000Z', wa_added_at: null });
  });

  it('T-GRP-31 an instructor marks a pass: the group is the one of the pass date and the answer names the step', async () => {
    const res = await call('POST', '/api/students/1/stage', {
      headers: INSTRUCTOR_HEADERS,
      body: { stage: 'learners_passed', passed_on: '2026-12-14' },
    });
    expect(res.status).toBe(200);
    const body = res.body as InstructorStageResponse;
    expect(body.placement).toEqual({ group: { id: 1, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' });
    expect(body.unplaced).toBeNull();

    // A stage change that records no pass has no placement.
    const later = (
      await call('POST', '/api/students/1/stage', { headers: INSTRUCTOR_HEADERS, body: { stage: 'test_scheduled' } })
    ).body as InstructorStageResponse;
    expect(later.placement).toBeNull();
    expect(later.unplaced).toBeNull();

    // An instructor cannot choose the group: the body has no field for it.
    const chosen = await call('POST', '/api/students/12/stage', {
      headers: INSTRUCTOR_HEADERS,
      body: { stage: 'learners_passed', passed_on: '2026-12-14', male_group_id: 2 },
    });
    expect(chosen.status).toBe(400);

    // No batch period covers the date: the pass is saved and the office is left to place the student.
    const none = (
      await call('POST', '/api/students/12/stage', {
        headers: INSTRUCTOR_HEADERS,
        body: { stage: 'learners_passed', passed_on: '2026-11-20' },
      })
    ).body as InstructorStageResponse;
    expect(none.placement).toBeNull();
    expect(none.unplaced).toBe('no_group');
    expect(none.student.stage).toBe('learners_passed');
  });

  it('a student who is in a group already stays there, and the step says what state they are in', async () => {
    // A03 passed and is in the Girls group already; A04 has the link.
    await call('PATCH', '/api/students/4', { body: { learners_passed_on: null } });
    const res = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [4], passed_on: '2026-12-14' },
    });
    expect((res.body as LearnersPassedResponse).placed).toEqual([
      { student: expect.objectContaining({ id: 4 }), group: { id: 2, name: 'Pulikkal Girls Dec 2026' }, step: 'link_sent' },
    ]);
  });
});
