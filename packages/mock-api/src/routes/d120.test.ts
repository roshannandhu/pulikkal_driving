import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// D-120: EP-STU-22 deletes a student with every row that belongs to them.
const as = (who: string, branch = 'pulikkal') => ({
  Authorization: `Bearer mock.${who}@test`,
  'X-Branch': branch,
});
const branch = () => getStore().branches.get('pulikkal')!;

async function del(id: number, body: unknown, headers = as('staff.a')) {
  const res = await handle({ method: 'DELETE', path: `/api/students/${id}`, query: {}, headers, body });
  return { status: res.status, code: (res.body as { error?: { code: string } } | null)?.error?.code };
}

/** A student with payments and no cash still with an instructor. */
function pickStudent() {
  const b = branch();
  const withCash = new Set(
    b.payments.filter((p) => p.collected_by !== null && p.handed_over_on === null).map((p) => p.student.id),
  );
  const student = b.students.find(
    (s) => !withCash.has(s.id) && b.payments.some((p) => p.student.id === s.id),
  );
  if (!student) throw new Error('The seed has no student with payments.');
  return student;
}

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('delete a student (D-120)', () => {
  it('removes the student and all their rows, keeps the rest and writes the audit row', async () => {
    const b = branch();
    const { id, code, name } = pickStudent();
    const others = {
      students: b.students.length - 1,
      payments: b.payments.filter((p) => p.student.id !== id).length,
      classLog: b.classLog.filter((e) => e.student_id !== id).length,
      branch2: getStore().branches.get('branch2')!.students.length,
    };

    expect(await del(id, { reason: 'Entered twice by mistake', code: ` ${code.toLowerCase()} ` })).toEqual({
      status: 204,
      code: undefined,
    });

    expect(b.students.some((s) => s.id === id)).toBe(false);
    expect(b.payments.some((p) => p.student.id === id)).toBe(false);
    expect(b.classLog.some((e) => e.student_id === id)).toBe(false);
    expect(b.groupMembers.some((m) => m.student_id === id)).toBe(false);
    expect(b.attendance.some((a) => a.student_id === id)).toBe(false);
    expect(b.outbox.some((o) => o.student?.id === id)).toBe(false);
    expect(b.students).toHaveLength(others.students);
    expect(b.payments).toHaveLength(others.payments);
    expect(b.classLog).toHaveLength(others.classLog);
    expect(getStore().branches.get('branch2')!.students).toHaveLength(others.branch2);

    const audit = b.activity.find((a) => a.action === 'student.delete');
    expect(audit?.summary).toBe(`Deleted ${name} (${code}): Entered twice by mistake`);
    expect(audit?.student).toBeNull();
    expect(audit?.before).toMatchObject({ code, name });
    expect(b.activity.some((a) => a.student?.id === id)).toBe(false);

    // Gone means gone: a second call finds nothing.
    expect((await del(id, { reason: 'Entered twice by mistake', code })).status).toBe(404);
  });

  it('refuses a wrong code, a short reason, and every role but staff and Super Admin', async () => {
    const { id, code } = pickStudent();
    expect(await del(id, { reason: 'Entered twice by mistake', code: `${code}9` })).toEqual({
      status: 400,
      code: 'VALIDATION',
    });
    expect((await del(id, { reason: 'abc', code })).code).toBe('VALIDATION');
    expect((await del(id, { reason: 'Entered twice by mistake', code }, as('instructor.a'))).status).toBe(403);
    expect((await del(id, { reason: 'Entered twice by mistake', code }, as('vehicle.a'))).status).toBe(403);
    // Staff of the other branch cannot reach this branch at all.
    expect((await del(id, { reason: 'Entered twice by mistake', code }, as('staff.b'))).status).toBe(403);
    expect(branch().students.some((s) => s.id === id)).toBe(true);

    expect((await del(id, { reason: 'Entered twice by mistake', code }, as('owner'))).status).toBe(204);
  });

  it('refuses while an instructor still holds cash from the student', async () => {
    const b = branch();
    const { id, code } = pickStudent();
    const payment = b.payments.find((p) => p.student.id === id && p.voided_at === null && p.kind === 'payment')!;
    payment.method = 'cash';
    payment.collected_by = { id: b.staff[0]!.id, name: b.staff[0]!.name };
    payment.handed_over_on = null;

    expect(await del(id, { reason: 'Left the school', code })).toEqual({
      status: 409,
      code: 'CASH_NOT_HANDED_OVER',
    });
    expect(b.students.some((s) => s.id === id)).toBe(true);

    // Handed over: the delete goes through, and the hand-over keeps its amount.
    payment.handed_over_on = '2026-12-19';
    b.cashHandovers.unshift({
      id: b.nextHandoverId++,
      instructor: { ...payment.collected_by },
      amount_paise: payment.amount_paise,
      count: 1,
      received_on: '2026-12-19',
      note: null,
      created_at: '2026-12-19T05:00:00Z',
      created_by_name: 'Priya',
      deleted_paise: 0,
    });
    expect((await del(id, { reason: 'Left the school', code })).status).toBe(204);
    expect(b.cashHandovers[0]).toMatchObject({
      amount_paise: payment.amount_paise,
      count: 0,
      deleted_paise: payment.amount_paise,
    });
  });
});
