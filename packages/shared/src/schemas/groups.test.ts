import { describe, expect, it } from 'vitest';
import {
  epGrp01QuerySchema,
  epGrp01ResponseSchema,
  epGrp02RequestSchema,
  epGrp02ResponseSchema,
  epGrp03ResponseSchema,
  epGrp04RequestSchema,
  epGrp04ResponseSchema,
  epGrp05RequestSchema,
  epGrp05ResponseSchema,
  epGrp11ResponseSchema,
  epGrp08RequestSchema,
  epGrp08ResponseSchema,
  epGrp09RequestSchema,
  epGrp09ResponseSchema,
  epGrp10RequestSchema,
  epGrp10ResponseSchema,
  bringInSkipSchema,
  epGrp12DryRunResponseSchema,
  epGrp12RequestSchema,
  epGrp12ResponseSchema,
  epGrp12RunResponseSchema,
  epGrp13DryRunResponseSchema,
  epGrp13RequestSchema,
  epGrp13ResponseSchema,
  epGrp13RunResponseSchema,
  groupMemberSchema,
  groupSchema,
} from './groups';

const group = {
  id: 1,
  name: 'December 2026 · Male',
  gender: 'male',
  start_date: '2026-12-01',
  end_date: '2026-12-31',
  wa_status: 'ready',
  invite_link: 'https://chat.whatsapp.com/abc',
  wa_error: null,
  members_checked_at: null,
  archived: false,
  member_count: 3,
  invited_count: 1,
  added_count: 0,
  waiting_count: 2,
  direct_add: true,
};

const member = {
  student: { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '919876543210' },
  source: 'learners_passed',
  added_at: '2026-12-10T05:00:00Z',
  added_by_name: 'Priya',
  invite_sent_at: null,
  wa_added_at: null,
  add_queued_at: null,
  add_error: null,
  state: 'to_add',
  wrong_gender: false,
};

const estimate = {
  count: 1,
  minutes: 1,
  finishes_at: '2026-12-21T10:01:00.000Z',
  spills_to_next_day: false,
};

const queued = { queued: 1, skipped: [], estimate };

describe('group schemas', () => {
  it('parses a correct group and refuses an unknown wa_status', () => {
    expect(groupSchema.safeParse(group).success).toBe(true);
    expect(groupSchema.safeParse({ ...group, wa_status: 'linked' }).success).toBe(false);
    expect(groupSchema.safeParse({ ...group, extra: true }).success).toBe(false);
    expect(groupSchema.safeParse({ ...group, start_date: '2026-13-40' }).success).toBe(false);
    // D-103: both new fields are required, so an answer without them fails at once.
    const { direct_add: _d, ...noDirectAdd } = group;
    const { added_count: _a, ...noAddedCount } = group;
    expect(groupSchema.safeParse(noDirectAdd).success).toBe(false);
    expect(groupSchema.safeParse(noAddedCount).success).toBe(false);
  });

  it('parses a correct group member and refuses unknown fields', () => {
    expect(groupMemberSchema.safeParse(member).success).toBe(true);
    expect(groupMemberSchema.safeParse({ ...member, source: 'imported' }).success).toBe(false);
    expect(groupMemberSchema.safeParse({ ...member, extra: true }).success).toBe(false);
    // D-103: a queued add, and why the last one did not add the member.
    expect(
      groupMemberSchema.safeParse({ ...member, add_queued_at: '2026-12-10T05:00:05Z' }).success,
    ).toBe(true);
    for (const add_error of ['refused', 'not_admin', 'failed']) {
      expect(groupMemberSchema.safeParse({ ...member, add_error }).success).toBe(true);
    }
    expect(groupMemberSchema.safeParse({ ...member, add_error: 'limit' }).success).toBe(false);
  });

  it('validates EP-GRP-01 query and answer', () => {
    expect(epGrp01QuerySchema.safeParse({}).success).toBe(true);
    expect(epGrp01QuerySchema.safeParse({ archived: 'yes' }).success).toBe(true);
    expect(epGrp01QuerySchema.safeParse({ archived: 'all' }).success).toBe(false);
    expect(epGrp01QuerySchema.safeParse({ archived: 'no', extra: '1' }).success).toBe(false);
    expect(epGrp01ResponseSchema.safeParse({ items: [group], unplaced: 2 }).success).toBe(true);
    expect(epGrp01ResponseSchema.safeParse({ items: [group], unplaced: -1 }).success).toBe(false);
    expect(epGrp01ResponseSchema.safeParse({ items: [group], unplaced: 2, extra: 1 }).success).toBe(
      false,
    );
  });

  it('validates EP-GRP-02 request and answer', () => {
    expect(
      epGrp02RequestSchema.safeParse({ start_date: '2026-12-01', end_date: '2026-12-31', male_invite_link: 'https://chat.whatsapp.com/a', female_invite_link: 'https://chat.whatsapp.com/b' }).success,
    ).toBe(true);
    expect(
      epGrp02RequestSchema.safeParse({ start_date: '2026-13-40', end_date: '2026-12-31' }).success,
    ).toBe(false);
    expect(
      epGrp02RequestSchema.safeParse({
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      epGrp02ResponseSchema.safeParse({ groups: [group, { ...group, id: 2 }], placed: 5 }).success,
    ).toBe(true);
    expect(epGrp02ResponseSchema.safeParse({ groups: [group], placed: 5 }).success).toBe(false);
    expect(
      epGrp02ResponseSchema.safeParse({ groups: [group, group], placed: 5, extra: true }).success,
    ).toBe(false);
  });

  it('validates EP-GRP-03 and EP-GRP-11 answers', () => {
    expect(epGrp03ResponseSchema.safeParse({ group, members: [member] }).success).toBe(true);
    expect(epGrp03ResponseSchema.safeParse({ group, members: [member], extra: true }).success).toBe(
      false,
    );
    expect(epGrp03ResponseSchema.safeParse({ group, members: [{ ...member, extra: true }] }).success).toBe(
      false,
    );
    expect(epGrp11ResponseSchema.safeParse({ group, queued: true }).success).toBe(true);
    expect(epGrp11ResponseSchema.safeParse({ group }).success).toBe(false);
    expect(epGrp11ResponseSchema.safeParse({ group, queued: false, extra: true }).success).toBe(false);
  });

  it('validates EP-GRP-04 request and answer', () => {
    expect(
      epGrp04RequestSchema.safeParse({
        name: 'December · Male',
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        invite_link: null,
        archived: false,
      }).success,
    ).toBe(true);
    expect(epGrp04RequestSchema.safeParse({}).success).toBe(true);
    expect(epGrp04RequestSchema.safeParse({ start_date: '2026-13-40' }).success).toBe(false);
    expect(epGrp04RequestSchema.safeParse({ extra: true }).success).toBe(false);
    expect(epGrp04ResponseSchema.safeParse({ group, brought_in: 2 }).success).toBe(true);
    expect(epGrp04ResponseSchema.safeParse({ group }).success).toBe(false);
    expect(epGrp04ResponseSchema.safeParse({ group, brought_in: 0, extra: true }).success).toBe(false);
    // The name before D-103 is refused.
    expect(epGrp04ResponseSchema.safeParse({ group, links_queued: 2 }).success).toBe(false);
  });

  it('validates EP-GRP-05 and refuses 201 student IDs', () => {
    const ids = Array.from({ length: 200 }, (_, i) => i + 1);
    expect(epGrp05RequestSchema.safeParse({ student_ids: ids }).success).toBe(true);
    expect(
      epGrp05RequestSchema.safeParse({ student_ids: ids, confirm: ['GENDER_MISMATCH'] }).success,
    ).toBe(true);
    expect(epGrp05RequestSchema.safeParse({ student_ids: [...ids, 201] }).success).toBe(false);
    expect(epGrp05RequestSchema.safeParse({ student_ids: [] }).success).toBe(false);
    expect(epGrp05RequestSchema.safeParse({ student_ids: [1], send_invites: true }).success).toBe(
      false,
    );
    expect(epGrp05RequestSchema.safeParse({ student_ids: [1], extra: true }).success).toBe(false);
    expect(epGrp05ResponseSchema.safeParse({ added: 1, moved: 0 }).success).toBe(true);
    expect(epGrp05ResponseSchema.safeParse({ added: 1, moved: 0, invites: queued }).success).toBe(
      false,
    );
  });

  it('validates EP-GRP-08 ("Send link") request and answer', () => {
    expect(epGrp08RequestSchema.safeParse({ student_ids: [1], dry_run: true }).success).toBe(true);
    expect(epGrp08RequestSchema.safeParse({ student_ids: [1, 2], dry_run: false }).success).toBe(true);
    expect(epGrp08RequestSchema.safeParse({ student_ids: [], dry_run: true }).success).toBe(false);
    expect(epGrp08RequestSchema.safeParse({ dry_run: true }).success).toBe(false);
    expect(epGrp08RequestSchema.safeParse({ student_ids: [1] }).success).toBe(false);
    expect(epGrp08RequestSchema.safeParse({ student_ids: [1], resend: true, dry_run: true }).success).toBe(
      false,
    );
    expect(epGrp08ResponseSchema.safeParse(queued).success).toBe(true);
    expect(epGrp08ResponseSchema.safeParse({ ...queued, extra: true }).success).toBe(false);
    expect(epGrp08ResponseSchema.safeParse({ ...queued, queued: -1 }).success).toBe(false);
  });

  it('validates EP-GRP-09 (Mark as added) request and answer (BR-GRP-11)', () => {
    expect(epGrp09RequestSchema.safeParse({ student_ids: [1, 2], added: true }).success).toBe(true);
    expect(epGrp09RequestSchema.safeParse({ student_ids: [1], added: false }).success).toBe(true);
    expect(epGrp09RequestSchema.safeParse({ student_ids: [], added: true }).success).toBe(false);
    expect(epGrp09RequestSchema.safeParse({ student_ids: [1] }).success).toBe(false);
    expect(epGrp09RequestSchema.safeParse({ student_ids: [1], added: true, extra: 1 }).success).toBe(
      false,
    );
    expect(
      epGrp09ResponseSchema.safeParse({
        group,
        members: [{ ...member, wa_added_at: '2026-12-11T05:00:00Z' }],
      }).success,
    ).toBe(true);
    expect(epGrp09ResponseSchema.safeParse({ group }).success).toBe(false);
  });

  it('validates EP-GRP-10 ("Add on WhatsApp") request and answer (BR-GRP-13, D-103)', () => {
    expect(epGrp10RequestSchema.safeParse({ student_ids: [1, 2] }).success).toBe(true);
    expect(epGrp10RequestSchema.safeParse({ student_ids: [] }).success).toBe(false);
    expect(epGrp10RequestSchema.safeParse({}).success).toBe(false);
    expect(epGrp10RequestSchema.safeParse({ student_ids: [1], dry_run: true }).success).toBe(false);
    const answer = {
      group,
      members: [{ ...member, add_queued_at: '2026-12-10T05:00:05Z' }],
      queued: 1,
      skipped: [{ student: member.student, reason: 'limit_reached' }],
    };
    expect(epGrp10ResponseSchema.safeParse(answer).success).toBe(true);
    for (const reason of ['in_group', 'already_queued', 'archived', 'invalid_number', 'blocked']) {
      expect(
        epGrp10ResponseSchema.safeParse({ ...answer, skipped: [{ student: member.student, reason }] })
          .success,
      ).toBe(true);
    }
    expect(
      epGrp10ResponseSchema.safeParse({
        ...answer,
        skipped: [{ student: member.student, reason: 'already_today' }],
      }).success,
    ).toBe(false);
    expect(epGrp10ResponseSchema.safeParse({ ...answer, queued: -1 }).success).toBe(false);
    expect(epGrp10ResponseSchema.safeParse({ group, members: [], queued: 0 }).success).toBe(false);
  });
});

describe('state and wrong_gender of a member (BR-GRP-17, D-129)', () => {
  it('needs both fields, with one of the four states', () => {
    for (const state of ['in_group', 'adding', 'link_sent', 'to_add']) {
      expect(groupMemberSchema.safeParse({ ...member, state }).success).toBe(true);
    }
    expect(groupMemberSchema.safeParse({ ...member, wrong_gender: true }).success).toBe(true);
    for (const state of ['no_group', 'waiting_for_group', 'creating']) {
      expect(groupMemberSchema.safeParse({ ...member, state }).success).toBe(false);
    }
    const { state: _s, ...noState } = member;
    const { wrong_gender: _w, ...noMark } = member;
    expect(groupMemberSchema.safeParse(noState).success).toBe(false);
    expect(groupMemberSchema.safeParse(noMark).success).toBe(false);
    expect(groupMemberSchema.safeParse({ ...member, wrong_gender: 'yes' }).success).toBe(false);
  });
});

describe('EP-GRP-12 "Place waiting students" and EP-GRP-13 "Bring in" (BR-GRP-15, BR-GRP-16, D-129)', () => {
  const student = { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '919876543210' };
  const steps = { adding: 0, link_sent: 2, waiting_for_group: 0, limit_reached: 0, needs_staff: 0, in_group: 0 };

  it('T-GRP-55 takes dry_run in both requests and nothing else', () => {
    for (const schema of [epGrp12RequestSchema, epGrp13RequestSchema]) {
      expect(schema.safeParse({ dry_run: true }).success).toBe(true);
      expect(schema.safeParse({ dry_run: false }).success).toBe(true);
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ dry_run: 'yes' }).success).toBe(false);
      expect(schema.safeParse({ dry_run: true, student_ids: [1] }).success).toBe(false);
    }
  });

  it('answers EP-GRP-12 with the list in a dry run and the counts in a real call', () => {
    const dry = { count: 205, students: [student] };
    const real = { placed: 200, steps, remaining: 5 };
    expect(epGrp12DryRunResponseSchema.safeParse(dry).success).toBe(true);
    expect(epGrp12RunResponseSchema.safeParse(real).success).toBe(true);
    expect(epGrp12ResponseSchema.safeParse(dry).success).toBe(true);
    expect(epGrp12ResponseSchema.safeParse(real).success).toBe(true);
    expect(epGrp12DryRunResponseSchema.safeParse(real).success).toBe(false);
    expect(epGrp12RunResponseSchema.safeParse(dry).success).toBe(false);
    // All six keys of the steps, and no other.
    const { in_group: _i, ...fiveSteps } = steps;
    expect(epGrp12RunResponseSchema.safeParse({ ...real, steps: fiveSteps }).success).toBe(false);
    expect(epGrp12RunResponseSchema.safeParse({ ...real, steps: { ...steps, extra: 1 } }).success).toBe(false);
    expect(epGrp12RunResponseSchema.safeParse({ ...real, steps: { ...steps, adding: -1 } }).success).toBe(false);
    expect(epGrp12ResponseSchema.safeParse({ ...real, steps: fiveSteps }).success).toBe(false);
    expect(epGrp12DryRunResponseSchema.safeParse({ ...dry, extra: 1 }).success).toBe(false);
  });

  it('answers EP-GRP-13 with the names and the estimate in a dry run and the counts in a real call', () => {
    const skipped = [
      { student, reason: 'needs_staff' },
      { student: { ...student, id: 3 }, reason: 'already_today' },
    ];
    const dry = { adds: [], links: [student], skipped, remaining: 0, estimate };
    const real = { adds_queued: 0, links_queued: 2, skipped, remaining: 20 };
    expect(epGrp13DryRunResponseSchema.safeParse(dry).success).toBe(true);
    expect(epGrp13RunResponseSchema.safeParse(real).success).toBe(true);
    expect(epGrp13ResponseSchema.safeParse(dry).success).toBe(true);
    expect(epGrp13ResponseSchema.safeParse(real).success).toBe(true);
    expect(epGrp13DryRunResponseSchema.safeParse(real).success).toBe(false);
    expect(epGrp13RunResponseSchema.safeParse(dry).success).toBe(false);
    const { estimate: _e, ...noEstimate } = dry;
    expect(epGrp13DryRunResponseSchema.safeParse(noEstimate).success).toBe(false);
    expect(epGrp13RunResponseSchema.safeParse({ ...real, extra: 1 }).success).toBe(false);
  });

  it('gives a skipped member one of two reasons', () => {
    expect(bringInSkipSchema.safeParse({ student, reason: 'needs_staff' }).success).toBe(true);
    expect(bringInSkipSchema.safeParse({ student, reason: 'already_today' }).success).toBe(true);
    for (const reason of ['blocked', 'invalid_number', 'archived', 'in_group', 'limit_reached']) {
      expect(bringInSkipSchema.safeParse({ student, reason }).success).toBe(false);
    }
    expect(bringInSkipSchema.safeParse({ student, reason: 'needs_staff', extra: 1 }).success).toBe(false);
  });
});
