import { describe, expect, it } from 'vitest';
import {
  attendanceSchema,
  epSaf01QuerySchema,
  epSaf01ResponseSchema,
  epSaf02RequestSchema,
  epSaf02ResponseSchema,
  epSaf03ResponseSchema,
  epSaf04RequestSchema,
  epSaf04ResponseSchema,
  epSaf05RequestSchema,
  epSaf05ResponseSchema,
  epSaf06RequestSchema,
  epSaf06ResponseSchema,
  epSaf08RequestSchema,
  epSaf08ResponseSchema,
  epSaf09RequestSchema,
  epSaf09ResponseSchema,
  epSaf10QuerySchema,
  epSaf10ResponseSchema,
  reminderSchema,
  safetyClassSchema,
} from './safety';

const reminder = { days_before: 1, time: '09:30' };

const safetyClass = {
  id: 1,
  name: 'Road Safety Class · December',
  class_date: '2026-12-15',
  start_time: '10:00',
  place: 'Pulikkal Hall',
  note: null,
  reminders: [reminder],
  status: 'scheduled',
  copied_from_id: null,
  counts: { invited: 5, present: 3, absent: 1 },
  groups: [{ id: 1, name: 'Pulikkal Boys Dec 2026' }],
};

const student = { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '919876543210' };

const attendance = {
  student,
  status: 'present',
  marked_at: '2026-12-15T05:00:00Z',
  marked_by_name: 'Priya',
};

const estimate = {
  count: 2,
  minutes: 1,
  finishes_at: '2026-12-21T10:02:00.000Z',
  spills_to_next_day: false,
};

const queued = { queued: 2, skipped: [], estimate };

describe('Road Safety Class schemas (P5-T01)', () => {
  it('validates a reminder and refuses 25:00 or unknown fields', () => {
    expect(reminderSchema.safeParse(reminder).success).toBe(true);
    expect(reminderSchema.safeParse({ ...reminder, time: '25:00' }).success).toBe(false);
    expect(reminderSchema.safeParse({ ...reminder, time: '9:00' }).success).toBe(false);
    expect(reminderSchema.safeParse({ ...reminder, days_before: 8 }).success).toBe(false);
    expect(reminderSchema.safeParse({ ...reminder, extra: true }).success).toBe(false);
  });

  it('validates a safety class and refuses unknown status, bad date or bad time', () => {
    expect(safetyClassSchema.safeParse(safetyClass).success).toBe(true);
    expect(safetyClassSchema.safeParse({ ...safetyClass, status: 'open' }).success).toBe(false);
    expect(safetyClassSchema.safeParse({ ...safetyClass, class_date: '2026-13-40' }).success).toBe(
      false,
    );
    expect(safetyClassSchema.safeParse({ ...safetyClass, start_time: '25:00' }).success).toBe(false);
    expect(safetyClassSchema.safeParse({ ...safetyClass, extra: true }).success).toBe(false);
  });

  it('validates attendance and refuses an unknown status or extra fields', () => {
    expect(attendanceSchema.safeParse(attendance).success).toBe(true);
    expect(attendanceSchema.safeParse({ ...attendance, status: 'late' }).success).toBe(false);
    expect(attendanceSchema.safeParse({ ...attendance, extra: true }).success).toBe(false);
  });

  it('validates EP-SAF-01 query and answer', () => {
    expect(epSaf01QuerySchema.safeParse({}).success).toBe(true);
    expect(
      epSaf01QuerySchema.safeParse({ status: 'done', from: '2026-12-01', to: '2026-12-31' }).success,
    ).toBe(true);
    expect(epSaf01QuerySchema.safeParse({ status: 'open' }).success).toBe(false);
    expect(epSaf01QuerySchema.safeParse({ from: '2026-13-40' }).success).toBe(false);
    expect(epSaf01QuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(epSaf01QuerySchema.safeParse({ extra: '1' }).success).toBe(false);
    expect(epSaf01ResponseSchema.safeParse({ items: [safetyClass], next_cursor: null }).success).toBe(
      true,
    );
    expect(epSaf01ResponseSchema.safeParse({ items: [safetyClass] }).success).toBe(false);
    expect(
      epSaf01ResponseSchema.safeParse({
        items: [{ ...safetyClass, extra: true }],
        next_cursor: null,
      }).success,
    ).toBe(false);
  });

  it('validates EP-SAF-02 request and answer', () => {
    expect(
      epSaf02RequestSchema.safeParse({ class_date: '2026-12-15', start_time: '10:00' }).success,
    ).toBe(true);
    expect(
      epSaf02RequestSchema.safeParse({
        name: 'Road Safety Class',
        class_date: '2026-12-15',
        start_time: '10:00',
        place: 'Hall',
        note: 'Bring the book',
        reminders: [reminder],
        group_ids: [1],
        student_ids: [2, 3],
        include_attended: false,
      }).success,
    ).toBe(true);
    expect(
      epSaf02RequestSchema.safeParse({ class_date: '2026-13-40', start_time: '10:00' }).success,
    ).toBe(false);
    expect(epSaf02RequestSchema.safeParse({ class_date: '2026-12-15' }).success).toBe(false);
    expect(
      epSaf02RequestSchema.safeParse({
        class_date: '2026-12-15',
        start_time: '10:00',
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      epSaf02ResponseSchema.safeParse({
        safety_class: safetyClass,
        invited: 2,
        left_out: [{ student, reason: 'attended' }],
        estimate,
      }).success,
    ).toBe(true);
    expect(
      epSaf02ResponseSchema.safeParse({
        safety_class: safetyClass,
        invited: 2,
        left_out: [{ student, reason: 'archived' }],
        estimate,
      }).success,
    ).toBe(true);
    expect(
      epSaf02ResponseSchema.safeParse({
        safety_class: safetyClass,
        invited: 2,
        left_out: [{ student, reason: 'busy' }],
        estimate,
      }).success,
    ).toBe(false);
    expect(
      epSaf02ResponseSchema.safeParse({
        safety_class: safetyClass,
        invited: -1,
        left_out: [],
        estimate,
      }).success,
    ).toBe(false);
  });

  it('validates EP-SAF-03 answer with reminders_sent', () => {
    expect(
      epSaf03ResponseSchema.safeParse({
        safety_class: safetyClass,
        attendance: [attendance],
        reminders_sent: [{ index: 0, queued: 2, sent: 1, failed: 0, expired: 0 }],
      }).success,
    ).toBe(true);
    expect(
      epSaf03ResponseSchema.safeParse({
        safety_class: safetyClass,
        attendance: [attendance],
        reminders_sent: [{ index: 0, queued: 2 }],
      }).success,
    ).toBe(false);
    expect(
      epSaf03ResponseSchema.safeParse({
        safety_class: safetyClass,
        attendance: [],
        reminders_sent: [],
        extra: true,
      }).success,
    ).toBe(false);
  });

  it('validates EP-SAF-04 and EP-SAF-05 requests and answers', () => {
    expect(epSaf04RequestSchema.safeParse({}).success).toBe(true);
    expect(epSaf04RequestSchema.safeParse({ reminders: [reminder], notify: true }).success).toBe(
      true,
    );
    expect(epSaf04RequestSchema.safeParse({ start_time: '25:00' }).success).toBe(false);
    expect(epSaf04RequestSchema.safeParse({ extra: true }).success).toBe(false);
    expect(
      epSaf04ResponseSchema.safeParse({ safety_class: safetyClass, notified: queued }).success,
    ).toBe(true);
    expect(
      epSaf04ResponseSchema.safeParse({ safety_class: safetyClass, notified: null }).success,
    ).toBe(true);
    expect(
      epSaf04ResponseSchema.safeParse({ safety_class: safetyClass, notified: queued, extra: true })
        .success,
    ).toBe(false);
    expect(epSaf05RequestSchema.safeParse({ notify: false }).success).toBe(true);
    expect(epSaf05RequestSchema.safeParse({}).success).toBe(false);
    expect(
      epSaf05ResponseSchema.safeParse({ safety_class: safetyClass, notified: null }).success,
    ).toBe(true);
  });

  it('validates EP-SAF-06 request and answer', () => {
    expect(epSaf06RequestSchema.safeParse({}).success).toBe(true);
    expect(epSaf06RequestSchema.safeParse({ group_ids: [1, 2], include_attended: true }).success).toBe(
      true,
    );
    expect(epSaf06RequestSchema.safeParse({ student_ids: [0] }).success).toBe(false);
    expect(epSaf06RequestSchema.safeParse({ extra: true }).success).toBe(false);
    expect(
      epSaf06ResponseSchema.safeParse({
        invited: 2,
        left_out: [{ student, reason: 'archived' }],
      }).success,
    ).toBe(true);
    expect(epSaf06ResponseSchema.safeParse({ invited: -1, left_out: [] }).success).toBe(false);
    expect(
      epSaf06ResponseSchema.safeParse({ invited: 2, left_out: [], extra: true }).success,
    ).toBe(false);
  });

  it('validates EP-SAF-08 marks and answer', () => {
    expect(
      epSaf08RequestSchema.safeParse({
        marks: [
          { student_id: 2, status: 'present' },
          { student_id: 3, status: 'invited' },
        ],
      }).success,
    ).toBe(true);
    expect(epSaf08RequestSchema.safeParse({ marks: [] }).success).toBe(false);
    expect(
      epSaf08RequestSchema.safeParse({ marks: [{ student_id: 2, status: 'late' }] }).success,
    ).toBe(false);
    expect(
      epSaf08RequestSchema.safeParse({ marks: [{ student_id: 2, status: 'absent', extra: true }] })
        .success,
    ).toBe(false);
    expect(
      epSaf08ResponseSchema.safeParse({ safety_class: safetyClass, attendance: [attendance] })
        .success,
    ).toBe(true);
    expect(
      epSaf08ResponseSchema.safeParse({
        safety_class: safetyClass,
        attendance: [],
        extra: true,
      }).success,
    ).toBe(false);
  });

  it('validates EP-SAF-09 request and answer', () => {
    expect(
      epSaf09RequestSchema.safeParse({ class_date: '2027-01-10', start_time: '11:00' }).success,
    ).toBe(true);
    expect(epSaf09RequestSchema.safeParse({ class_date: '2027-01-10' }).success).toBe(false);
    expect(
      epSaf09RequestSchema.safeParse({
        class_date: '2027-01-10',
        start_time: '11:00',
        extra: true,
      }).success,
    ).toBe(false);
    expect(epSaf09ResponseSchema.safeParse({ safety_class: safetyClass, invited: 3 }).success).toBe(
      true,
    );
    expect(
      epSaf09ResponseSchema.safeParse({ safety_class: safetyClass, invited: 3, extra: true })
        .success,
    ).toBe(false);
  });

  it('validates EP-SAF-10 query and candidates', () => {
    expect(epSaf10QuerySchema.safeParse({}).success).toBe(true);
    expect(epSaf10QuerySchema.safeParse({ group_ids: '1,2', q: 'Rahul' }).success).toBe(true);
    expect(epSaf10QuerySchema.safeParse({ group_ids: '1,,2' }).success).toBe(false);
    expect(epSaf10QuerySchema.safeParse({ group_ids: '0' }).success).toBe(false);
    expect(epSaf10QuerySchema.safeParse({ extra: '1' }).success).toBe(false);
    expect(
      epSaf10ResponseSchema.safeParse({
        items: [{ ...student, group: { id: 1, name: 'December · Male' }, attended_on: null }],
      }).success,
    ).toBe(true);
    expect(
      epSaf10ResponseSchema.safeParse({
        items: [{ ...student, group: null, attended_on: '2026-11-10' }],
      }).success,
    ).toBe(true);
    expect(
      epSaf10ResponseSchema.safeParse({
        items: [{ ...student, group: null, attended_on: null }],
        extra: true,
      }).success,
    ).toBe(false);
  });
});
