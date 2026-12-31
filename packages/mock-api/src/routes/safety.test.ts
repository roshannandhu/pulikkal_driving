import type {
  EpPay07Response,
  EpPay08Response,
  EpSaf02Response,
  EpSaf03Response,
  EpSaf04Response,
  EpSaf05Response,
  EpSaf08Response,
  EpSaf09Response,
  EpWa06Response,
  EpWa10Response,
  EpWa11Response,
  Student,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// 2026-12-20 10:00 IST.
const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
// The two groups of the seed (docs/13 section 2).
const BOYS = { id: 1, name: 'Pulikkal Boys Dec 2026' };
const GIRLS = { id: 2, name: 'Pulikkal Girls Dec 2026' };

function call(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  options: { query?: Record<string, string>; body?: unknown; headers?: Record<string, string> } = {},
) {
  return handle({
    method,
    path,
    query: options.query ?? {},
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

describe('mock Road Safety Class, reminders, announcements, resending (F11-S04)', () => {
  it('T-MOCK-01 answers all 14 F11 endpoints across seed, demo and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      let sid = 1;
      if (dataset === 'empty') {
        const created = await call('POST', '/api/students', {
          body: {
            category: 'learning_licence',
            name: 'Safety Student',
            whatsapp: '9847088888',
            gender: 'male',
            dob: '2004-05-14',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
          },
        });
        expect(created.status).toBe(200);
        sid = (created.body as { student: { id: number } }).student.id;
      }

      expect((await call('GET', '/api/safety-classes')).status).toBe(200);
      expect((await call('GET', '/api/safety-classes/candidates')).status).toBe(200);

      const createdCls = await call('POST', '/api/safety-classes', {
        body: {
          class_date: '2026-12-25',
          start_time: '09:30',
          place: 'Hall A',
          student_ids: [sid],
        },
      });
      expect(createdCls.status).toBe(200);
      const classId = (createdCls.body as EpSaf02Response).safety_class.id;

      expect((await call('GET', `/api/safety-classes/${classId}`)).status).toBe(200);
      expect(
        (
          await call('PATCH', `/api/safety-classes/${classId}`, {
            body: { place: 'Hall B', notify: true },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('PUT', `/api/safety-classes/${classId}/attendance`, {
            body: { marks: [{ student_id: sid, status: 'absent' }] },
          })
        ).status,
      ).toBe(200);
      expect((await call('DELETE', `/api/safety-classes/${classId}/invitees/${sid}`)).status).toBe(
        204,
      );
      expect(
        (
          await call('POST', `/api/safety-classes/${classId}/invitees`, {
            body: { student_ids: [sid], include_attended: true },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', `/api/safety-classes/${classId}/copy`, {
            body: { class_date: '2026-12-28', start_time: '10:00' },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', `/api/safety-classes/${classId}/cancel`, {
            body: { notify: false },
          })
        ).status,
      ).toBe(200);

      expect((await call('POST', `/api/students/${sid}/remind`)).status).toBe(200);
      expect(
        (await call('POST', '/api/dues/remind', { body: { scope: 'all', dry_run: true } })).status,
      ).toBe(200);
      expect(
        (
          await call('POST', '/api/wa/announce', {
            body: {
              body: 'Hello {student_name}',
              scope: 'students',
              student_ids: [sid],
              dry_run: true,
            },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await call('POST', '/api/wa/send-template', {
            body: { kind: 'welcome', student_ids: [sid], dry_run: true },
          })
        ).status,
      ).toBe(200);
    }
  });

  it('derives student safety from attendance rows and handles EP-PAY-07/08 rules', async () => {
    const a04 = await call('GET', '/api/students/4');
    expect((a04.body as { student: Student }).student.safety).toEqual({
      state: 'attended',
      date: '2026-12-13',
    });
    const a02 = await call('GET', '/api/students/2');
    expect((a02.body as { student: Student }).student.safety).toEqual({
      state: 'invited',
      date: '2026-12-21',
    });

    // Remind A02 twice -> queued, then already_today
    const first = await call('POST', '/api/students/2/remind');
    expect((first.body as EpPay07Response).message).toBe('queued');
    const second = await call('POST', '/api/students/2/remind');
    expect((second.body as EpPay07Response).message).toBe('already_today');

    // A10 wa_blocked, A11 wa_invalid
    expect(((await call('POST', '/api/students/10/remind')).body as EpPay07Response).message).toBe(
      'blocked',
    );
    expect(((await call('POST', '/api/students/11/remind')).body as EpPay07Response).message).toBe(
      'invalid_number',
    );

    // Dry run scope all queues nothing and skips A10 and A11 (and A02 already_today)
    const dryRun = await call('POST', '/api/dues/remind', {
      body: { scope: 'all', dry_run: true },
    });
    const dryBody = dryRun.body as EpPay08Response;
    expect(dryBody.queued).toBe(0);
    expect(dryBody.skipped.some((s) => s.student.id === 10 && s.reason === 'blocked')).toBe(true);
    expect(dryBody.skipped.some((s) => s.student.id === 11 && s.reason === 'invalid_number')).toBe(
      true,
    );
    expect(dryBody.skipped.some((s) => s.student.id === 2 && s.reason === 'already_today')).toBe(
      true,
    );
  });

  it('copies only absent/unmarked invitees on EP-SAF-09 and marks class done when all marked', async () => {
    const copied = await call('POST', '/api/safety-classes/1/copy', {
      body: { class_date: '2026-12-27', start_time: '09:00' },
    });
    const copiedBody = copied.body as EpSaf09Response;
    expect(copiedBody.invited).toBe(1);
    const detail = await call('GET', `/api/safety-classes/${copiedBody.safety_class.id}`);
    const ids = (detail.body as EpSaf03Response).attendance.map((a) => a.student.id);
    expect(ids).toEqual([3]);

    // Marking remaining invitees on class 2 switches status to done
    const marked = await call('PUT', '/api/safety-classes/2/attendance', {
      body: {
        marks: [
          { student_id: 2, status: 'present' },
          { student_id: 3, status: 'present' },
        ],
      },
    });
    expect((marked.body as EpSaf08Response).safety_class.status).toBe('done');
  });

  it('supports EP-WA-10 announcements and EP-WA-11 once-per-day resend', async () => {
    const annDry = await call('POST', '/api/wa/announce', {
      body: {
        body: 'Class tomorrow {student_name}',
        scope: 'group',
        group_id: 1,
        to_group_chat: true,
        dry_run: true,
      },
    });
    expect((annDry.body as EpWa10Response).queued).toBe(0);
    expect((annDry.body as EpWa10Response).estimate.count).toBe(1);

    const annReal = await call('POST', '/api/wa/announce', {
      body: {
        body: 'Class tomorrow {student_name}',
        scope: 'group',
        group_id: 1,
        to_group_chat: true,
        dry_run: false,
      },
    });
    expect((annReal.body as EpWa10Response).queued).toBe(1);
    // D-143: a message in a group chat is listed with the name of its group.
    const log = await call('GET', '/api/wa/outbox', { query: { template_kind: 'announcement' } });
    expect((log.body as EpWa06Response).items[0]).toMatchObject({
      target_type: 'group',
      group_name: BOYS.name,
    });

    const w1 = await call('POST', '/api/wa/send-template', {
      body: { kind: 'welcome', student_ids: [1], dry_run: false },
    });
    expect((w1.body as EpWa11Response).queued).toBe(1);
    const w2 = await call('POST', '/api/wa/send-template', {
      body: { kind: 'welcome', student_ids: [1], dry_run: false },
    });
    expect((w2.body as EpWa11Response).queued).toBe(0);
    expect((w2.body as EpWa11Response).skipped[0]?.reason).toBe('already_today');
  });

  it('T-MOCK-14 Road Safety messages go to the groups of the class, never to a phone (D-143)', async () => {
    const created = await call('POST', '/api/safety-classes', {
      body: { class_date: '2026-12-25', start_time: '09:30', group_ids: [BOYS.id] },
    });
    expect(created.status).toBe(200);
    const cls = (created.body as EpSaf02Response).safety_class;
    expect(cls.groups).toEqual([BOYS]);

    const outbox = async (query: Record<string, string> = {}) =>
      ((await call('GET', '/api/wa/outbox', { query })).body as EpWa06Response).items;
    const ofClass = { related_type: 'safety_class', related_id: String(cls.id) };

    const first = await outbox(ofClass);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({
      template_kind: 'safety_class_reminder',
      target_type: 'group',
      group_name: BOYS.name,
      student: null,
      status: 'pending',
    });
    // None to a phone: the seed holds no other message, and the Boys group has an invited member.
    expect((created.body as EpSaf02Response).invited).toBe(1);
    expect(await outbox()).toHaveLength(1);

    const cancelled = await call('POST', `/api/safety-classes/${cls.id}/cancel`, {
      body: { notify: true },
    });
    expect(cancelled.status).toBe(200);
    expect((cancelled.body as EpSaf05Response).notified).toMatchObject({ queued: 1, skipped: [] });

    const after = await outbox(ofClass);
    expect(after).toHaveLength(2);
    expect(after.find((m) => m.template_kind === 'safety_class_cancelled')).toMatchObject({
      target_type: 'group',
      group_name: BOYS.name,
      student: null,
      status: 'pending',
    });
    const firstMessage = after.find((m) => m.template_kind === 'safety_class_reminder');
    expect(firstMessage?.status).toBe('cancelled');
    const all = await outbox();
    expect(all.every((m) => m.target_type === 'group' && m.student === null)).toBe(true);
  });

  it('keeps the groups of a class and tells each once on create, change, add and copy (docs/17 rule 19)', async () => {
    const branch = () => getStore().branches.get('pulikkal')!;
    const firstMessages = (classId: number) =>
      branch().outbox.filter(
        (m) => m.related_id === classId && m.template_kind === 'safety_class_reminder',
      );
    const detail = async (classId: number) =>
      (await call('GET', `/api/safety-classes/${classId}`)).body as EpSaf03Response;

    // An id of no group is ignored, and the groups are answered by name.
    const created = (
      await call('POST', '/api/safety-classes', {
        body: { class_date: '2026-12-25', start_time: '09:30', group_ids: [GIRLS.id, 99, BOYS.id] },
      })
    ).body as EpSaf02Response;
    const id = created.safety_class.id;
    expect(created.safety_class.groups).toEqual([BOYS, GIRLS]);
    expect(created.estimate.count).toBe(2);
    expect(firstMessages(id)).toHaveLength(2);
    // The one default reminder (D-143); the first message is not counted as a reminder.
    expect((await detail(id)).reminders_sent).toEqual([
      { index: 0, queued: 0, sent: 0, failed: 0, expired: 0 },
    ]);

    // A change rewrites the first messages still waiting and, with notify, tells each group.
    const changed = (
      await call('PATCH', `/api/safety-classes/${id}`, {
        body: { start_time: '11:00', notify: true },
      })
    ).body as EpSaf04Response;
    expect(changed.notified).toMatchObject({ queued: 2, skipped: [] });
    expect(firstMessages(id).map((m) => m.status)).toEqual(['pending', 'pending']);
    for (const m of firstMessages(id)) {
      expect(m.body).toContain('11:00 AM');
      expect(m.body).not.toContain('9:30 AM');
    }
    const notices = branch().outbox.filter((m) => m.template_kind === 'safety_class_changed');
    expect(notices).toHaveLength(2);

    // "Add students" links a ticked group and tells it once, however often it is ticked.
    const plain = (
      await call('POST', '/api/safety-classes', {
        body: { class_date: '2026-12-26', start_time: '09:00' },
      })
    ).body as EpSaf02Response;
    expect(plain.safety_class.groups).toEqual([]);
    expect(plain.estimate.count).toBe(0);
    for (let i = 0; i < 2; i += 1) {
      const added = await call('POST', `/api/safety-classes/${plain.safety_class.id}/invitees`, {
        body: { group_ids: [BOYS.id] },
      });
      expect(added.status).toBe(200);
    }
    expect((await detail(plain.safety_class.id)).safety_class.groups).toEqual([BOYS]);
    expect(firstMessages(plain.safety_class.id)).toHaveLength(1);

    // "Create next class" takes the reminders and the groups of the source (the seed class of tomorrow,
    // which tells the two seed groups), and each group is told.
    const copied = (
      await call('POST', '/api/safety-classes/2/copy', {
        body: { class_date: '2026-12-28', start_time: '10:00' },
      })
    ).body as EpSaf09Response;
    expect(copied.safety_class.groups).toEqual([BOYS, GIRLS]);
    expect(copied.safety_class.reminders).toEqual([
      { days_before: 1, time: '18:00' },
      { days_before: 0, time: '07:00' },
    ]);
    expect(firstMessages(copied.safety_class.id)).toHaveLength(2);

    // A group archived after it was linked stays on the class and gets no more messages.
    branch().groups.find((g) => g.id === GIRLS.id)!.archived = true;
    const again = (
      await call('PATCH', `/api/safety-classes/${id}`, { body: { place: 'Hall B', notify: true } })
    ).body as EpSaf04Response;
    expect(again.safety_class.groups).toEqual([BOYS, GIRLS]);
    expect(again.notified?.queued).toBe(1);

    // An archived group is ignored when ticked. A class that has started keeps its group and tells
    // nobody.
    const started = (
      await call('POST', '/api/safety-classes', {
        body: { class_date: '2026-12-20', start_time: '09:00', group_ids: [BOYS.id, GIRLS.id] },
      })
    ).body as EpSaf02Response;
    expect(started.safety_class.groups).toEqual([BOYS]);
    expect(started.estimate.count).toBe(0);
    expect(firstMessages(started.safety_class.id)).toHaveLength(0);

    // No Road Safety message is personal.
    const personal = branch().outbox.filter((m) => m.target_type === 'phone' || m.student !== null);
    expect(personal).toEqual([]);
  });
});
