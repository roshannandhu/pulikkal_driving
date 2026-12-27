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
