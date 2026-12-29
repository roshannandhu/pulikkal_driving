import { describe, expect, it } from 'vitest';
import {
  GROUP_ADD_ERROR_TEXT,
  GROUP_ADD_SKIP_TEXT,
  GROUP_STATE_LABELS,
  GROUP_STEP_LABELS,
  WRONG_GROUP_LABEL,
  deriveGroupState,
  directAddsLine,
  genderRequiredMessage,
  groupCountsLine,
  groupStateLabel,
  groupStepLine,
  groupWaitingNotice,
  isGroupUsable,
  enrolGroupOutcome,
  GROUP_SETUP_STEPS,
  stepNeedsStaff,
} from './group-rules';
import { errorMessage } from './errors';
import { epGrp02RequestSchema, epGrp04RequestSchema } from './schemas/groups';

describe('group rules (BR-GRP-04, BR-GRP-14, D-100, D-103, D-113)', () => {
  it('a group is usable when it is ready or has a pasted link', () => {
    expect(isGroupUsable('ready')).toBe(true);
    expect(isGroupUsable('manual')).toBe(true);
    for (const status of ['pending', 'creating', 'failed'] as const) {
      expect(isGroupUsable(status)).toBe(false);
    }
  });

  it('T-GRP-54 gives each student one chip, in this order: in group, adding, link sent, to add; and the mark (BR-GRP-17, D-129)', () => {
    const none = { wa_added_at: null, invite_sent_at: null, add_queued_at: null };
    expect(deriveGroupState(null, 'male', null)).toEqual({ state: 'no_group', wrong_gender: false });
    expect(deriveGroupState(null, null, null)).toEqual({ state: 'no_group', wrong_gender: false });
    expect(
      deriveGroupState(
        { wa_added_at: '2026-12-01', invite_sent_at: '2026-11-30', add_queued_at: '2026-11-30' },
        'male',
        'male',
      ).state,
    ).toBe('in_group');
    expect(deriveGroupState({ ...none, wa_added_at: '2026-12-01' }, 'male', 'male').state).toBe('in_group');
    expect(
      deriveGroupState({ ...none, add_queued_at: '2026-12-01', invite_sent_at: '2026-11-30' }, 'male', 'male').state,
    ).toBe('adding');
    expect(deriveGroupState({ ...none, invite_sent_at: '2026-12-01' }, 'male', 'male').state).toBe('link_sent');
    // A member of a group made before D-113 (`creating`) is To add too: the group's status is not an input.
    expect(deriveGroupState(none, 'male', 'male').state).toBe('to_add');
    // The mark: both genders set and different.
    expect(deriveGroupState(none, 'male', 'male').wrong_gender).toBe(false);
    expect(deriveGroupState(none, 'male', 'female').wrong_gender).toBe(true);
    expect(deriveGroupState(none, 'female', 'male').wrong_gender).toBe(true);
    expect(deriveGroupState(none, 'female', 'female').wrong_gender).toBe(false);
    expect(deriveGroupState(none, null, 'female').wrong_gender).toBe(false);

    expect(GROUP_STATE_LABELS).toEqual({
      no_group: 'No group',
      in_group: 'In group',
      adding: 'Adding',
      link_sent: 'Link sent',
      to_add: 'To add',
    });
    expect(WRONG_GROUP_LABEL).toBe('Wrong group');
    expect(groupStateLabel('no_group', 'male')).toBe('No group');
    expect(groupStateLabel('no_group', null)).toBe('Set gender');
    // A member with no gender cannot be in a group (BR-GRP-05), but a chip is never "Set gender" for one.
    expect(groupStateLabel('to_add', null)).toBe('To add');
    // No label of a chip says "Waiting for the group" (it stays only as the step of BR-GRP-04).
    expect(Object.values(GROUP_STATE_LABELS)).not.toContain('Waiting for the group');
    expect(GROUP_ADD_ERROR_TEXT.refused).toBe('WhatsApp did not allow adding.');
    expect(GROUP_ADD_ERROR_TEXT.not_admin).toBe("The school's number is not an admin of this group.");
  });

  it('names the students of GENDER_REQUIRED: up to 5 names, then "and {k} more" (BR-GRP-05, D-129)', () => {
    expect(genderRequiredMessage(['Anu'])).toBe('Set the gender of Anu before adding them to a group.');
    expect(genderRequiredMessage(['Anu', 'Binu'])).toBe('Set the gender of Anu and Binu before adding them to a group.');
    expect(genderRequiredMessage(['Anu', 'Binu', 'Cinu'])).toBe(
      'Set the gender of Anu, Binu and Cinu before adding them to a group.',
    );
    expect(genderRequiredMessage(['A', 'B', 'C', 'D', 'E'])).toBe(
      'Set the gender of A, B, C, D and E before adding them to a group.',
    );
    expect(genderRequiredMessage(['A', 'B', 'C', 'D', 'E', 'F'])).toBe(
      'Set the gender of A, B, C, D, E and 1 more before adding them to a group.',
    );
    expect(genderRequiredMessage(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])).toBe(
      'Set the gender of A, B, C, D, E and 3 more before adding them to a group.',
    );
    expect(genderRequiredMessage([])).toBe(errorMessage('GENDER_REQUIRED'));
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

  it('says what became of a new student, for staff and for the instructor (BR-GRP-03, D-113)', () => {
    const group = { id: 1, name: 'Pulikkal Boys Dec 2026' };
    expect(enrolGroupOutcome({ placement: { group, step: 'adding' }, unplaced: null }, 'Rahul', 'staff', '2026-12-14')).toEqual({
      text: 'Rahul is being added to Pulikkal Boys Dec 2026.',
      warn: false,
    });
    expect(
      enrolGroupOutcome({ placement: { group, step: 'limit_reached' }, unplaced: null }, 'Rahul', 'instructor', '2026-12-14')?.warn,
    ).toBe(true);
    expect(enrolGroupOutcome({ placement: null, unplaced: 'no_group' }, 'Rahul', 'staff', '2026-12-14')).toEqual({
      text: 'Rahul is in no group: no batch period covers 2026-12-14. Create one in Groups.',
      warn: true,
    });
    expect(enrolGroupOutcome({ placement: null, unplaced: 'no_group' }, 'Rahul', 'instructor', '2026-12-14')?.text).toBe(
      'No WhatsApp group covers today. The office will place Rahul in a group.',
    );
    // D-129: a student with no gender cannot be put in a group, so staff are told to set it first.
    expect(enrolGroupOutcome({ placement: null, unplaced: 'no_gender' }, 'Rahul', 'staff', '2026-12-14')?.text).toBe(
      "Rahul's gender is not recorded. Set it on the profile first, then choose a group.",
    );
    expect(enrolGroupOutcome({ placement: null, unplaced: null }, 'Rahul', 'staff', '2026-12-14')).toBeNull();
    expect(GROUP_SETUP_STEPS).toHaveLength(5);
  });

  it('writes the direct adds of a number, and the off line at 0', () => {
    expect(directAddsLine({ adds_per_day: 20, added_today: 3 })).toBe('Added to groups today 3 of 20');
    expect(directAddsLine({ adds_per_day: 0, added_today: 0 })).toBe('Direct adding to groups is off');
  });

  it('needs both invite links in EP-GRP-02 and checks the link of EP-GRP-04 (D-113)', () => {
    const dates = { start_date: '2027-01-01', end_date: '2027-01-31' };
    const links = {
      male_invite_link: 'https://chat.whatsapp.com/abc123',
      female_invite_link: 'https://chat.whatsapp.com/def456',
    };
    expect(epGrp02RequestSchema.safeParse({ ...dates, ...links }).success).toBe(true);
    expect(epGrp02RequestSchema.safeParse(dates).success).toBe(false);
    expect(epGrp02RequestSchema.safeParse({ ...dates, male_invite_link: links.male_invite_link }).success).toBe(false);
    expect(epGrp02RequestSchema.safeParse({ ...dates, ...links, female_invite_link: 'https://example.com/x' }).success).toBe(false);
    // D-102: a period has no longest length.
    expect(epGrp02RequestSchema.safeParse({ start_date: '2028-01-01', end_date: '2029-02-03', ...links }).success).toBe(true);
    expect(epGrp04RequestSchema.safeParse({ invite_link: 'https://example.com/x' }).success).toBe(false);
    expect(epGrp04RequestSchema.safeParse({ invite_link: null }).success).toBe(true);
  });
});
