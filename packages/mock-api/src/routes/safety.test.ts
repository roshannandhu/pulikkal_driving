import type {
  EpPay07Response,
  EpPay08Response,
  EpSaf02Response,
  EpSaf03Response,
  EpSaf08Response,
  EpSaf09Response,
  EpWa10Response,
  EpWa11Response,
  Student,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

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
});
