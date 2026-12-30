import type {
  Alert,
  EnrolResponse,
  EpDash02Response,
  EpPay13Response,
  EpStu23Response,
  EpStu24Response,
  Staff,
  StudentLite,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// T-MOCK-12 (D-136; docs/17 §2.3 rule 17): no assigned instructor, and a student an instructor adds waits.
const CLOCK = '2026-12-20T04:30:00Z';
const as = (who: string, branch = 'pulikkal') => ({ Authorization: `Bearer mock.${who}@test`, 'X-Branch': branch });
const STAFF = as('staff.a');
const OWNER = as('owner');
const ARUN = as('instructor.a');
const branch = (slug = 'pulikkal') => getStore().branches.get(slug)!;

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = STAFF) {
  const res = await handle({ method, path, query: {}, headers, body });
  return res as { status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const errorCode = (res: { body: any }) => res.body?.error?.code as string | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any

const FORM = {
  category: 'learning_licence' as const,
  name: 'Rahul Kumar',
  whatsapp: '9847055555',
  gender: 'male' as const,
  dob: '2004-05-14',
  licence_class: 'LMV',
  enrol_date: '2026-12-20',
};

function load(data: 'seed' | 'demo') {
  setStoreClock(() => new Date(CLOCK));
  setRememberedUserEmail(null);
  controls.set({ data, speed: 'instant', offline: false, failNext: null });
  controls.reset();
}

beforeEach(() => load('seed'));

describe('every current student for every instructor (T-MOCK-12, D-136)', () => {
  it('lists A01 to A08 and A10 to A13 for Arun, reads A07 and A05, refuses A14, and marks a class for A07', async () => {
    const list = (await call('GET', '/api/students', undefined, ARUN)).body as { items: StudentLite[] };
    expect(list.items.map((s) => s.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]);

    const a07 = await call('GET', '/api/students/7', undefined, ARUN);
    expect(a07.status).toBe(200);
    const a05 = (await call('GET', '/api/students/5', undefined, ARUN)).body as { student: StudentLite };
    expect(a05.student.classes).toBeNull();
    expect(a05.student.extra_class_fee_paise).toBe(0);
    expect((await call('GET', '/api/students/14', undefined, ARUN)).status).toBe(403);

    const cls = await call('POST', '/api/students/7/classes', { action: 'complete' }, ARUN);
    expect(cls.status).toBe(200);
    expect(cls.body.entry.instructor).toMatchObject({ name: 'Arun' });
  });
});

describe('a student added by an instructor waits (T-MOCK-12, D-136)', () => {
  it('stores one waiting record and changes nothing else', async () => {
    const before = {
      students: branch().students.length,
      code: branch().counters.student,
      outbox: branch().outbox.length,
      collections: branch().pendingCollections.length,
      members: branch().groupMembers.length,
    };
    const res = await call('POST', '/api/students/enrol', { ...FORM, payment: { amount_paise: 100000, method: 'cash' } }, ARUN);
    expect(res.status).toBe(200);
    expect((res.body as EnrolResponse).pending_student).toMatchObject({ name: 'Rahul Kumar', payment: { amount_paise: 100000 } });
    expect(branch().students).toHaveLength(before.students);
    expect(branch().counters.student).toBe(before.code);
    expect(branch().outbox).toHaveLength(before.outbox);
    expect(branch().pendingCollections).toHaveLength(before.collections);
    expect(branch().groupMembers).toHaveLength(before.members);

    const home = (await call('GET', '/api/dashboard/instructor', undefined, ARUN)).body as EpDash02Response;
    expect(home.pending.map((p) => p.name)).toEqual(['Rahul Kumar']);
  });

  it('approves with a discount: the next code, the welcome, one waiting collection; a second decision is WRONG_STATUS', async () => {
    await call('POST', '/api/students/enrol', { ...FORM, payment: { amount_paise: 100000, method: 'cash' } }, ARUN);
    await call('POST', '/api/students/enrol', { ...FORM, name: 'Second One', whatsapp: '9847055556' }, ARUN);
    expect((await call('GET', '/api/pending-students', undefined, ARUN)).status).toBe(403);

    const list = (await call('GET', '/api/pending-students')).body as EpStu23Response;
    expect(list.items.map((p) => p.form.name)).toEqual(['Rahul Kumar', 'Second One']);
    const alerts = (await call('GET', '/api/alerts')).body as { items: Alert[] };
    expect(alerts.items.find((a) => a.code === 'STUDENTS_TO_APPROVE')).toMatchObject({
      count: 2,
      message: '2 students added by instructors are waiting for your approval.',
      link: '/b/pulikkal',
    });
    expect(alerts.items.some((a) => a.code === 'NO_INSTRUCTOR')).toBe(false);

    const nextCode = `PLK-${String(branch().counters.student + 1).padStart(5, '0')}`;
    const approved = await call('POST', `/api/pending-students/${list.items[0]!.id}/approve`, {
      ...FORM,
      discount_paise: 50000,
      discount_reason: 'Family discount',
    });
    expect(approved.status).toBe(200);
    const body = approved.body as EpStu24Response;
    expect(body.student.code).toBe(nextCode);
    expect(body.student.discount_paise).toBe(50000);
    expect(body.student.instructor).toBeNull();
    expect(body.message).toBe('queued');
    expect(branch().outbox.filter((o) => o.template_kind === 'welcome' && o.student?.id === body.student.id)).toHaveLength(1);
    expect(body.collection).toMatchObject({ amount_paise: 100000, instructor: { name: 'Arun' }, status: 'pending' });
    const money = (await call('GET', '/api/pending-collections')).body as EpPay13Response;
    expect(money.items.map((c) => c.student.id)).toContain(body.student.id);

    expect(errorCode(await call('POST', `/api/pending-students/${list.items[0]!.id}/approve`, FORM))).toBe('WRONG_STATUS');

    const rejected = await call('POST', `/api/pending-students/${list.items[1]!.id}/reject`, { reason: 'Duplicate entry' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.pending_student).toMatchObject({ status: 'rejected', reject_reason: 'Duplicate entry' });
    expect(errorCode(await call('POST', `/api/pending-students/${list.items[1]!.id}/reject`, { reason: 'Again now' }))).toBe('WRONG_STATUS');

    const after = (await call('GET', '/api/alerts')).body as { items: Alert[] };
    expect(after.items.some((a) => a.code === 'STUDENTS_TO_APPROVE')).toBe(false);
  });

  it('gives a new instructor the default switches, and the demo shows one waiting student', async () => {
    const created = await call(
      'POST',
      '/api/staff',
      { name: 'Vinod', phone: '9847000555', designation: 'Instructor', is_instructor: true, monthly_salary_paise: 1500000 },
      OWNER,
    );
    expect(created.status).toBe(200);
    expect((created.body as Staff).permissions).toEqual({
      collect_fees: true,
      add_extra_classes: false,
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });

    load('demo');
    const demo = (await call('GET', '/api/pending-students')).body as EpStu23Response;
    expect(demo.items).toHaveLength(1);
    expect(demo.items[0]).toMatchObject({ instructor: { name: 'Arun' }, form: { category: 'learning_licence', licence_class: 'LMV' } });
    expect(((await call('GET', '/api/pending-students', undefined, as('staff.b', 'branch2'))).body as EpStu23Response).items).toEqual([]);
  });
});
