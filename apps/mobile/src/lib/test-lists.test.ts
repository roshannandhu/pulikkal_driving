import { upcomingTests } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { reminderText } from './reminder';
import { groupByTestDay } from './test-lists';

const TODAY = '2026-12-20';

interface Row {
  name: string;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
}
const row = (name: string, dates: Partial<Row> = {}): Row => ({
  name,
  learners_test_date: null,
  learners_passed_on: null,
  test_date: null,
  ...dates,
});

describe('groupByTestDay (docs/10 MOB-HOME, BR-DSH-08, D-107)', () => {
  it('puts the students under Today, Tomorrow and Next 7 days, in the order they came', () => {
    const students = [
      row('Today', { test_date: '2026-12-20' }),
      row('Tomorrow', { test_date: '2026-12-21' }),
      row('Day 2', { test_date: '2026-12-22' }),
      row('Day 7', { test_date: '2026-12-27' }),
    ];
    const groups = groupByTestDay(students, (s) => s.test_date, TODAY);
    expect(groups.map((g) => [g.label, g.students.map((s) => s.name)])).toEqual([
      ['Today', ['Today']],
      ['Tomorrow', ['Tomorrow']],
      ['Next 7 days', ['Day 2', 'Day 7']],
    ]);
  });

  it('leaves out a heading with no student, and a date outside today to today + 7', () => {
    const students = [
      row('Yesterday', { test_date: '2026-12-19' }),
      row('Day 8', { test_date: '2026-12-28' }),
      row('No date'),
      row('Day 3', { test_date: '2026-12-23' }),
    ];
    const groups = groupByTestDay(students, (s) => s.test_date, TODAY);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ bucket: 'next_7_days', label: 'Next 7 days' });
    expect(groups[0]?.students.map((s) => s.name)).toEqual(['Day 3']);
    expect(groupByTestDay([], (s: Row) => s.test_date, TODAY)).toEqual([]);
  });

  it("builds the instructor's two lists from the EP-DASH-02 items (MOB-MY-STUDENTS)", () => {
    const items = [
      row('Passed', { learners_test_date: '2026-12-20', learners_passed_on: '2026-12-20' }),
      row('Learner', { learners_test_date: '2026-12-21' }),
      row('Zed', { test_date: '2026-12-23' }),
      row('Anu', { test_date: '2026-12-23' }),
      row('Early', { test_date: '2026-12-20' }),
    ];
    const { learners, driving } = upcomingTests(items, TODAY);
    // A student whose pass is recorded is no longer in the learner's list.
    expect(
      groupByTestDay(learners, (s) => s.learners_test_date, TODAY).map((g) => [g.label, g.students.map((s) => s.name)]),
    ).toEqual([['Tomorrow', ['Learner']]]);
    // By date, then by name.
    expect(
      groupByTestDay(driving, (s) => s.test_date, TODAY).map((g) => [g.label, g.students.map((s) => s.name)]),
    ).toEqual([
      ['Today', ['Early']],
      ['Next 7 days', ['Anu', 'Zed']],
    ]);
  });
});

describe('reminderText (docs/10 MOB-HOME "Remind", MOB-STUDENT-PROFILE)', () => {
  it('names the result of EP-PAY-07', () => {
    expect(reminderText('queued', 'Rahul')).toBe('Reminder queued for Rahul.');
    expect(reminderText('already_today', 'Rahul')).toBe('Rahul was already reminded today.');
    expect(reminderText('blocked', 'Rahul')).toBe('Rahul is marked Do not message.');
    expect(reminderText('invalid_number', 'Rahul')).toBe("Rahul's number is not on WhatsApp.");
    expect(reminderText('off', 'Rahul')).toBe('Balance reminders are switched off.');
    expect(reminderText('no_sender', 'Rahul')).toBe('No WhatsApp number is linked to this branch.');
  });
});
