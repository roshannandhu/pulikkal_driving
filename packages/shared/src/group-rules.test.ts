import { describe, expect, it } from 'vitest';
import {
  GROUP_MEMBER_STATE_LABELS,
  groupCountsLine,
  groupMemberState,
  groupWaitingNotice,
  isGroupUsable,
} from './group-rules';
import { epGrp02RequestSchema, epGrp04RequestSchema } from './schemas/groups';

describe('group rules (BR-GRP-04, D-100)', () => {
  it('a group is usable when it is ready or has a pasted link', () => {
    expect(isGroupUsable('ready')).toBe(true);
    expect(isGroupUsable('manual')).toBe(true);
    for (const status of ['pending', 'creating', 'failed'] as const) {
      expect(isGroupUsable(status)).toBe(false);
    }
  });

  it('gives each member one state', () => {
    const none = { wa_added_at: null, invite_sent_at: null };
    expect(groupMemberState({ wa_added_at: '2026-12-01', invite_sent_at: '2026-11-30' }, { wa_status: 'ready' })).toBe(
      'in_group',
    );
    expect(groupMemberState({ wa_added_at: null, invite_sent_at: '2026-12-01' }, { wa_status: 'manual' })).toBe(
      'link_sent',
    );
    expect(groupMemberState(none, { wa_status: 'creating' })).toBe('waiting_for_group');
    expect(groupMemberState(none, { wa_status: 'pending' })).toBe('waiting_for_group');
    expect(groupMemberState(none, { wa_status: 'ready' })).toBe('to_add');
    expect(GROUP_MEMBER_STATE_LABELS.waiting_for_group).toBe('Waiting for the group');
  });

  it('writes the counts line and the waiting notice', () => {
    expect(groupCountsLine({ member_count: 1, invited_count: 1, waiting_count: 0 })).toBe('1 member · 1 invited');
    expect(groupCountsLine({ member_count: 12, invited_count: 10, waiting_count: 2 })).toBe(
      '12 members · 10 invited · 2 waiting',
    );
    expect(groupWaitingNotice({ wa_status: 'ready', waiting_count: 0 })).toBeNull();
    expect(groupWaitingNotice({ wa_status: 'ready', waiting_count: 1 })).toBe(
      '1 student could not be sent the link (not on WhatsApp, or marked Do not message). Add them in WhatsApp by hand, then press Mark as added.',
    );
    expect(groupWaitingNotice({ wa_status: 'creating', waiting_count: 3 })).toBe(
      '3 students are waiting for this group. They are sent the link as soon as it is ready.',
    );
    expect(groupWaitingNotice({ wa_status: 'pending', waiting_count: 1 })).toBe(
      '1 student is waiting for this group. They are sent the link as soon as it is ready.',
    );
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
    expect(epGrp04RequestSchema.safeParse({ invite_link: 'https://example.com/x' }).success).toBe(false);
    expect(epGrp04RequestSchema.safeParse({ invite_link: null }).success).toBe(true);
  });
});
