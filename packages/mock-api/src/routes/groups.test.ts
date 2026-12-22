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
    expect(body.items[1].member_count).toBe(2);
    expect(body.items[1].invited_count).toBe(1);
    // docs/13 §2: A03 is in the group; A04 is still To add, with a link sent.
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
    ]);
    expect(girls.members.map((m) => ({ id: m.student.id, added: m.wa_added_at !== null, link: m.invite_sent_at !== null }))).toEqual([
      { id: 3, added: true, link: false },
      { id: 4, added: false, link: true },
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

  it('EP-STU-07 places A01 in Boys as To add, answers no_gender for A08, queues nothing, and skips passed, archived or Learning-only students (D-096)', async () => {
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
    expect(boys.group.invited_count).toBe(1);
    expect(boys.group.waiting_count).toBe(1);

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{
        template_kind: string;
        status: string;
        target: string;
        student: { id: number } | null;
      }>;
    };
    // D-096: placing a student queues nothing.
    expect(outbox.items.filter((i) => i.template_kind === 'group_invite')).toHaveLength(0);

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
    const outbox = (await call('GET', '/api/wa/outbox')).body as { items: unknown[] };
    expect(outbox.items).toHaveLength(0);
  });

  it('EP-GRP-08 sends the link only to the chosen members: a dry run reports flags, a student sent a link today is skipped, the real run queues one', async () => {
    const add = await call('POST', '/api/groups/2/members', {
      body: { student_ids: [10, 11, 9] },
    });
    expect(add.status).toBe(200);
    expect(add.body).toEqual({ added: 3, moved: 0 });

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
    expect(before.group.waiting_count).toBe(1);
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
    expect(unmarkedBody.group.waiting_count).toBe(1);
    expect(unmarkedBody.members.find((m) => m.student.id === 1)?.wa_added_at).toBeNull();

    const stranger = await call('POST', '/api/groups/1/members/mark-added', {
      body: { student_ids: [7], added: true },
    });
    expect(stranger.status).toBe(400);

    const activity = (await call('GET', '/api/students/1/history')).body as unknown;
    expect(activity).toBeDefined();
  });

  it('shows the alert GROUP_TO_ADD for members still To add, and drops it when all are marked (BR-DSH-07)', async () => {
    const alerts = (await call('GET', '/api/alerts')).body as {
      items: Array<{ code: string; count: number | null; link: string | null }>;
    };
    const toAdd = alerts.items.find((a) => a.code === 'GROUP_TO_ADD');
    expect(toAdd?.count).toBe(1);
    expect(toAdd?.link).toBe('/b/pulikkal/groups');

    await call('POST', '/api/groups/2/members/mark-added', { body: { student_ids: [4], added: true } });
    const after = (await call('GET', '/api/alerts')).body as { items: Array<{ code: string }> };
    expect(after.items.some((a) => a.code === 'GROUP_TO_ADD')).toBe(false);
  });

  it('EP-GRP-04 pasted link switches to manual and queues nothing; EP-GRP-05 adds and moves members as To add and EP-GRP-06 removes', async () => {
    const patched = await call('PATCH', '/api/groups/2', {
      body: { invite_link: 'https://chat.whatsapp.com/pasted-girls' },
    });
    expect(patched.status).toBe(200);
    const patchedBody = patched.body as {
      group: { wa_status: string; invite_link: string; invited_count: number };
    };
    expect(patchedBody.group.wa_status).toBe('manual');
    expect(patchedBody.group.invite_link).toBe('https://chat.whatsapp.com/pasted-girls');
    expect(patchedBody.group.invited_count).toBe(1);

    const outbox = (await call('GET', '/api/wa/outbox')).body as {
      items: Array<{ template_kind: string; status: string }>;
    };
    // D-096: pasting a link queues nothing; staff send it to the members they choose.
    expect(outbox.items.filter((i) => i.template_kind === 'group_invite')).toHaveLength(0);

    await call('POST', '/api/groups/batch', {
      body: { start_date: '2027-01-01', end_date: '2027-01-31' },
    });
    const moved = await call('POST', '/api/groups/3/members', {
      body: { student_ids: [2, 1] },
    });
    expect(moved.status).toBe(200);
    expect(moved.body).toEqual({ added: 1, moved: 1 });

    const oldBoys = (await call('GET', '/api/groups/1')).body as EpGrp03Response;
    expect(oldBoys.members).toEqual([]);
    const newBoys = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(newBoys.group.member_count).toBe(2);
    expect(newBoys.members.map((m) => ({ id: m.student.id, source: m.source }))).toEqual([
      { id: 2, source: 'manual' },
      { id: 1, source: 'manual' },
    ]);
    // A moved member is To add again in the new group, with no link sent (BR-GRP-05).
    expect(newBoys.members.every((m) => m.wa_added_at === null && m.invite_sent_at === null)).toBe(true);
    expect(newBoys.group.waiting_count).toBe(2);

    const removed = await call('DELETE', '/api/groups/3/members/2');
    expect(removed.status).toBe(204);
    const afterRemove = (await call('GET', '/api/groups/3')).body as EpGrp03Response;
    expect(afterRemove.members.map((m) => m.student.id)).toEqual([1]);
    expect((await call('DELETE', '/api/groups/3/members/2')).status).toBe(404);
  });
});
