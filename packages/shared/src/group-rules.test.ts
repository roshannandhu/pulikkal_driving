import { describe, expect, it } from 'vitest';
import {
  GROUP_ADD_ERROR_TEXT,
  GROUP_ADD_SKIP_TEXT,
  GROUP_JOIN_LINES,
  GROUP_MEMBER_STATE_LABELS,
  GROUP_STEP_LABELS,
  chosenGroupId,
  directAddsLine,
  groupCountsLine,
  groupJoinKind,
  groupMemberState,
  groupStepLine,
  groupWaitingNotice,
  isGroupUsable,
  officeWillChooseLine,
  officeWillPlaceLine,
  passedOutcome,
  stageOutcome,
  stepNeedsStaff,
} from './group-rules';
import { epGrp02RequestSchema, epGrp04RequestSchema } from './schemas/groups';

describe('group rules (BR-GRP-04, BR-GRP-12, D-100, D-103)', () => {
  it('a group is usable when it is ready or has a pasted link', () => {
    expect(isGroupUsable('ready')).toBe(true);
    expect(isGroupUsable('manual')).toBe(true);
    for (const status of ['pending', 'creating', 'failed'] as const) {
      expect(isGroupUsable(status)).toBe(false);
    }
  });

  it('gives each member one state, in this order: in the group, adding, link sent', () => {
    const none = { wa_added_at: null, invite_sent_at: null, add_queued_at: null };
    expect(
      groupMemberState(
        { wa_added_at: '2026-12-01', invite_sent_at: '2026-11-30', add_queued_at: '2026-11-30' },
        { wa_status: 'ready' },
      ),
    ).toBe('in_group');
    expect(
      groupMemberState({ ...none, add_queued_at: '2026-12-01', invite_sent_at: '2026-11-30' }, { wa_status: 'ready' }),
    ).toBe('adding');
    expect(groupMemberState({ ...none, invite_sent_at: '2026-12-01' }, { wa_status: 'manual' })).toBe('link_sent');
    expect(groupMemberState(none, { wa_status: 'creating' })).toBe('waiting_for_group');
    expect(groupMemberState(none, { wa_status: 'pending' })).toBe('waiting_for_group');
    expect(groupMemberState(none, { wa_status: 'ready' })).toBe('to_add');
    expect(GROUP_MEMBER_STATE_LABELS.adding).toBe('Adding');
    expect(GROUP_MEMBER_STATE_LABELS.waiting_for_group).toBe('Waiting for the group');
    expect(GROUP_ADD_ERROR_TEXT.refused).toBe('WhatsApp did not allow adding.');
    expect(GROUP_ADD_ERROR_TEXT.not_admin).toBe("The school's number is not an admin of this group.");
  });

  it('writes the counts line and the waiting notice', () => {
    expect(groupCountsLine({ member_count: 1, added_count: 1, waiting_count: 0 })).toBe('1 member · 1 in the group');
    expect(groupCountsLine({ member_count: 12, added_count: 10, waiting_count: 2 })).toBe(
      '12 members · 10 in the group · 2 waiting',
    );
    expect(groupWaitingNotice({ wa_status: 'ready', waiting_count: 0, direct_add: true })).toBeNull();
    expect(groupWaitingNotice({ wa_status: 'ready', waiting_count: 1, direct_add: true })).toBe(
      '1 student needs adding. Press Add on WhatsApp, or add them in WhatsApp by hand and press Mark as added.',
    );
    expect(groupWaitingNotice({ wa_status: 'manual', waiting_count: 2, direct_add: true })).toBe(
      '2 students need adding. Press Add on WhatsApp, or add them in WhatsApp by hand and press Mark as added.',
    );
    expect(groupWaitingNotice({ wa_status: 'ready', waiting_count: 1, direct_add: false })).toBe(
      '1 student could not be sent the link (not on WhatsApp, or marked Do not message). Add them in WhatsApp by hand, then press Mark as added.',
    );
    expect(groupWaitingNotice({ wa_status: 'creating', waiting_count: 3, direct_add: false })).toBe(
      '3 students are waiting for this group. They are brought in as soon as it is ready.',
    );
    expect(groupWaitingNotice({ wa_status: 'pending', waiting_count: 1, direct_add: false })).toBe(
      '1 student is waiting for this group. They are brought in as soon as it is ready.',
    );
  });

  it('says what will happen in a group before the pass is saved (BR-GRP-12)', () => {
    expect(groupJoinKind({ wa_status: 'ready', direct_add: true })).toBe('add');
    expect(groupJoinKind({ wa_status: 'manual', direct_add: true })).toBe('add');
    expect(groupJoinKind({ wa_status: 'ready', direct_add: false })).toBe('link');
    // A group with no link waits, whatever the switch says.
    expect(groupJoinKind({ wa_status: 'creating', direct_add: true })).toBe('wait');
    expect(groupJoinKind({ wa_status: 'failed', direct_add: false })).toBe('wait');
    expect(GROUP_JOIN_LINES.add).toBe('Added to this group on WhatsApp.');
    expect(GROUP_JOIN_LINES.link).toBe('Sent the link of this group on WhatsApp.');
    expect(officeWillPlaceLine('Rahul')).toBe(
      'No WhatsApp group covers this date. The office will place Rahul in a group.',
    );
    expect(officeWillChooseLine('Rahul')).toBe("Rahul's gender is not recorded. The office will choose the group.");
  });

  it('names each step, and marks the two that leave the student to office staff', () => {
    const g = 'Pulikkal Boys Dec 2026';
    expect(groupStepLine('adding', 'Rahul', g)).toBe(`Rahul is being added to ${g}.`);
    expect(groupStepLine('link_sent', 'Rahul', g)).toBe(`Rahul was sent the link of ${g}.`);
    expect(groupStepLine('waiting_for_group', 'Rahul', g)).toBe(`${g} is not ready yet. Rahul is added when it is.`);
    expect(groupStepLine('limit_reached', 'Rahul', g)).toBe(
      `Today's limit for adding on WhatsApp is reached. Office staff will add Rahul to ${g}.`,
    );
    expect(groupStepLine('needs_staff', 'Rahul', g)).toBe(
      `The software cannot add Rahul. Office staff will add Rahul to ${g}.`,
    );
    expect(groupStepLine('in_group', 'Rahul', g)).toBe(`Rahul is already in ${g}.`);
    expect(GROUP_STEP_LABELS.in_group).toBe('In the group');
    expect(GROUP_STEP_LABELS.adding).toBe('Being added');
    expect(GROUP_STEP_LABELS.limit_reached).toBe('Daily limit reached');
    expect((['adding', 'link_sent', 'waiting_for_group', 'in_group'] as const).some(stepNeedsStaff)).toBe(false);
    expect((['limit_reached', 'needs_staff'] as const).every(stepNeedsStaff)).toBe(true);
    expect(GROUP_ADD_SKIP_TEXT.limit_reached).toContain("Today's limit for adding is reached.");
  });

  it('takes the group chosen by hand, or else the suggested one', () => {
    const choice = { suggested_id: 1, options: [] };
    expect(chosenGroupId(choice, undefined)).toBe(1);
    expect(chosenGroupId(choice, 3)).toBe(3);
    // "No group" chosen by hand is kept; it is not the same as "not chosen".
    expect(chosenGroupId(choice, null)).toBeNull();
    expect(chosenGroupId(undefined, undefined)).toBeNull();
    expect(chosenGroupId({ suggested_id: null, options: [] }, undefined)).toBeNull();
  });

  it('says what became of a pass, for the instructor and for office staff', () => {
    const group = { id: 1, name: 'Pulikkal Boys Dec 2026' };
    const student = { id: 1, code: 'PLK-00001', name: 'Rahul', whatsapp: '9847011001' };

    expect(stageOutcome({ placement: { group, step: 'adding' }, unplaced: null }, 'Rahul')).toEqual({
      text: 'Rahul is being added to Pulikkal Boys Dec 2026.',
      warn: false,
    });
    expect(stageOutcome({ placement: { group, step: 'limit_reached' }, unplaced: null }, 'Rahul')?.warn).toBe(true);
    expect(stageOutcome({ placement: null, unplaced: 'no_group' }, 'Rahul')).toEqual({
      text: 'No WhatsApp group covers this date. The office will place Rahul in a group.',
      warn: true,
    });
    expect(stageOutcome({ placement: null, unplaced: 'no_gender' }, 'Rahul')?.text).toBe(
      "Rahul's gender is not recorded. The office will choose the group.",
    );
    // A stage change that recorded no pass has nothing to say.
    expect(stageOutcome({ placement: null, unplaced: null }, 'Rahul')).toBeNull();

    expect(passedOutcome({ placed: [{ student, group, step: 'link_sent' }], unplaced: [] }, 'Rahul')).toEqual({
      text: 'Rahul was sent the link of Pulikkal Boys Dec 2026.',
      warn: false,
    });
    expect(passedOutcome({ placed: [{ student, group, step: 'needs_staff' }], unplaced: [] }, 'Rahul')?.warn).toBe(true);
    expect(passedOutcome({ placed: [], unplaced: [{ student, reason: 'no_group' }] }, 'Rahul')).toEqual({
      text: 'No batch period covers this date. Create one under Groups.',
      warn: true,
    });
    expect(passedOutcome({ placed: [], unplaced: [{ student, reason: 'no_gender' }] }, 'Rahul')?.text).toBe(
      'Gender is missing, so no group was chosen.',
    );
    expect(passedOutcome({ placed: [], unplaced: [] }, 'Rahul')).toBeNull();
  });

  it('writes the direct adds of a number, and the off line at 0', () => {
    expect(directAddsLine({ adds_per_day: 20, added_today: 3 })).toBe('Added to groups today 3 of 20');
    expect(directAddsLine({ adds_per_day: 0, added_today: 0 })).toBe('Direct adding to groups is off');
  });

  it('checks the invite links of EP-GRP-02 and EP-GRP-04', () => {
    const dates = { start_date: '2027-01-01', end_date: '2027-01-31' };
    expect(
      epGrp02RequestSchema.safeParse({
        ...dates,
        male_invite_link: 'https://chat.whatsapp.com/abc123',
      }).success,
    ).toBe(true);
    expect(epGrp02RequestSchema.safeParse(dates).success).toBe(true);
    expect(
      epGrp02RequestSchema.safeParse({ ...dates, female_invite_link: 'https://example.com/x' }).success,
    ).toBe(false);
    // D-102: a period has no longest length.
    expect(epGrp02RequestSchema.safeParse({ start_date: '2028-01-01', end_date: '2029-02-03' }).success).toBe(true);
    expect(epGrp04RequestSchema.safeParse({ invite_link: 'https://example.com/x' }).success).toBe(false);
    expect(epGrp04RequestSchema.safeParse({ invite_link: null }).success).toBe(true);
  });
});
