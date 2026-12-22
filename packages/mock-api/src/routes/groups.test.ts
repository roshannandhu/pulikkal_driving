import type { EpGrp02Response, EpGrp03Response, LearnersPassedResponse } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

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
      links_queued: number;
    };
    expect(patchedBody.group.wa_status).toBe('manual');
    expect(patchedBody.group.invite_link).toBe('https://chat.whatsapp.com/pasted-boys');
    expect(patchedBody.links_queued).toBe(1);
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
    expect((again.body as { links_queued: number }).links_queued).toBe(0);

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
