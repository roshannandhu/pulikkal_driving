/**
 * What a group's members show in the apps, written once (BR-GRP-04, D-100). Web and Android both
 * call these functions; neither re-writes the words.
 */

import type { Group, GroupMember } from './types';

type WaStatus = Group['wa_status'];

/** A group has an invite link that can be sent: created by the software, or pasted (BR-GRP-06). */
export function isGroupUsable(status: WaStatus): boolean {
  return status === 'ready' || status === 'manual';
}

export type GroupMemberState = 'in_group' | 'link_sent' | 'waiting_for_group' | 'to_add';

/**
 * In the group: marked added. Link sent: the link was queued and the student has not been marked
 * added. Waiting: the group has no link yet, so nothing could be sent. To add: the group has a
 * link and nothing was sent (a student who is archived, not on WhatsApp or marked Do not message).
 */
export function groupMemberState(
  member: Pick<GroupMember, 'wa_added_at' | 'invite_sent_at'>,
  group: Pick<Group, 'wa_status'>,
): GroupMemberState {
  if (member.wa_added_at !== null) return 'in_group';
  if (member.invite_sent_at !== null) return 'link_sent';
  return isGroupUsable(group.wa_status) ? 'to_add' : 'waiting_for_group';
}

export const GROUP_MEMBER_STATE_LABELS: Record<GroupMemberState, string> = {
  in_group: 'In the group',
  link_sent: 'Link sent',
  waiting_for_group: 'Waiting for the group',
  to_add: 'To add',
};

/** "12 members · 10 invited", with " · 2 waiting" added when members need a person. */
export function groupCountsLine(
  group: Pick<Group, 'member_count' | 'invited_count' | 'waiting_count'>,
): string {
  const members = `${group.member_count} ${group.member_count === 1 ? 'member' : 'members'}`;
  const base = `${members} · ${group.invited_count} invited`;
  return group.waiting_count > 0 ? `${base} · ${group.waiting_count} waiting` : base;
}

/** The line under the header of a group (docs/09 SCR-GROUP-DETAIL); null when nobody waits. */
export function groupWaitingNotice(group: Pick<Group, 'wa_status' | 'waiting_count'>): string | null {
  const n = group.waiting_count;
  if (n <= 0) return null;
  const who = `${n} ${n === 1 ? 'student' : 'students'}`;
  if (isGroupUsable(group.wa_status)) {
    return `${who} could not be sent the link (not on WhatsApp, or marked Do not message). Add them in WhatsApp by hand, then press Mark as added.`;
  }
  return `${who} ${n === 1 ? 'is' : 'are'} waiting for this group. They are sent the link as soon as it is ready.`;
}
