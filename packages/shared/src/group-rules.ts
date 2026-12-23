/**
 * What a group's members show in the apps, written once (BR-GRP-04, BR-GRP-12, D-100, D-103). Web and
 * Android both call these functions; neither re-writes the words.
 */

import type {
  Group,
  GroupAddError,
  GroupAddSkipReason,
  GroupMember,
  GroupStep,
  InstructorStageResponse,
  LearnersPassedResponse,
  PassedGroupChoice,
  PassedGroupOption,
} from './types';

type WaStatus = Group['wa_status'];

/** A group has an invite link that can be sent: created by the software, or pasted (BR-GRP-06). */
export function isGroupUsable(status: WaStatus): boolean {
  return status === 'ready' || status === 'manual';
}

export type GroupMemberState = 'in_group' | 'adding' | 'link_sent' | 'waiting_for_group' | 'to_add';

/**
 * In the group: added by the software or marked added. Adding: a direct add is queued. Link sent: the
 * link was queued and the student is not in the group yet. Waiting: the group has no link yet, so
 * nothing could be done. To add: the group has a link and nothing is queued, so a person must act.
 */
export function groupMemberState(
  member: Pick<GroupMember, 'wa_added_at' | 'invite_sent_at' | 'add_queued_at'>,
  group: Pick<Group, 'wa_status'>,
): GroupMemberState {
  if (member.wa_added_at !== null) return 'in_group';
  if (member.add_queued_at !== null) return 'adding';
  if (member.invite_sent_at !== null) return 'link_sent';
  return isGroupUsable(group.wa_status) ? 'to_add' : 'waiting_for_group';
}

export const GROUP_MEMBER_STATE_LABELS: Record<GroupMemberState, string> = {
  in_group: 'In the group',
  adding: 'Adding',
  link_sent: 'Link sent',
  waiting_for_group: 'Waiting for the group',
  to_add: 'To add',
};

/** Under a member's state: why the last direct add did not add them (docs/09 SCR-GROUP-DETAIL). */
export const GROUP_ADD_ERROR_TEXT: Record<GroupAddError, string> = {
  refused: 'WhatsApp did not allow adding.',
  not_admin: "The school's number is not an admin of this group.",
  failed: 'Could not be added.',
};

/** "12 members · 10 in the group", with " · 2 waiting" added when members need a person. */
export function groupCountsLine(
  group: Pick<Group, 'member_count' | 'added_count' | 'waiting_count'>,
): string {
  const members = `${group.member_count} ${group.member_count === 1 ? 'member' : 'members'}`;
  const base = `${members} · ${group.added_count} in the group`;
  return group.waiting_count > 0 ? `${base} · ${group.waiting_count} waiting` : base;
}

/** The line under the header of a group (docs/09 SCR-GROUP-DETAIL); null when nobody waits. */
export function groupWaitingNotice(
  group: Pick<Group, 'wa_status' | 'waiting_count' | 'direct_add'>,
): string | null {
  const n = group.waiting_count;
  if (n <= 0) return null;
  const who = `${n} ${n === 1 ? 'student' : 'students'}`;
  if (!isGroupUsable(group.wa_status)) {
    return `${who} ${n === 1 ? 'is' : 'are'} waiting for this group. They are brought in as soon as it is ready.`;
  }
  if (group.direct_add) {
    return `${who} ${n === 1 ? 'needs' : 'need'} adding. Press Add on WhatsApp, or add them in WhatsApp by hand and press Mark as added.`;
  }
  return `${who} could not be sent the link (not on WhatsApp, or marked Do not message). Add them in WhatsApp by hand, then press Mark as added.`;
}

/** What will happen to a student placed in a group (BR-GRP-12): shown before the pass is saved. */
export type GroupJoinKind = 'add' | 'link' | 'wait';

export function groupJoinKind(group: Pick<PassedGroupOption, 'wa_status' | 'direct_add'>): GroupJoinKind {
  if (!isGroupUsable(group.wa_status)) return 'wait';
  return group.direct_add ? 'add' : 'link';
}

export const GROUP_JOIN_LINES: Record<GroupJoinKind, string> = {
  add: 'Added to this group on WhatsApp.',
  link: 'Sent the link of this group on WhatsApp.',
  wait: 'This group is not ready yet. Added when it is.',
};

export const NO_GROUP_FOR_DATE_LINE = 'No batch period covers this date. Not placed in a group.';
export const NO_GENDER_LINE = 'Gender is missing, so no group is chosen.';

/** The same two cases as an instructor reads them: the office decides (docs/09 SCR-MY-STUDENTS). */
export function officeWillPlaceLine(name: string): string {
  return `No WhatsApp group covers this date. The office will place ${name} in a group.`;
}

export function officeWillChooseLine(name: string): string {
  return `${name}'s gender is not recorded. The office will choose the group.`;
}

/** The step taken for a student who was marked as passed: the label in the result list. */
export const GROUP_STEP_LABELS: Record<GroupStep, string> = {
  adding: 'Being added',
  link_sent: 'Link sent',
  waiting_for_group: 'Waiting for the group',
  limit_reached: 'Daily limit reached',
  needs_staff: 'Needs adding by staff',
  in_group: 'In the group',
};

/** A step that leaves the student to office staff: the result warns, and staff see the alert. */
export function stepNeedsStaff(step: GroupStep): boolean {
  return step === 'limit_reached' || step === 'needs_staff';
}

/** The step as one sentence about one student (the instructor's toast, the Android toast). */
export function groupStepLine(step: GroupStep, name: string, group: string): string {
  switch (step) {
    case 'adding':
      return `${name} is being added to ${group}.`;
    case 'link_sent':
      return `${name} was sent the link of ${group}.`;
    case 'waiting_for_group':
      return `${group} is not ready yet. ${name} is added when it is.`;
    case 'limit_reached':
      return `Today's limit for adding on WhatsApp is reached. Office staff will add ${name} to ${group}.`;
    case 'needs_staff':
      return `The software cannot add ${name}. Office staff will add ${name} to ${group}.`;
    case 'in_group':
      return `${name} is already in ${group}.`;
  }
}

/** The group of a field: the one chosen by hand, or else the suggested one (BR-GRP-12). */
export function chosenGroupId(
  choice: PassedGroupChoice | undefined,
  picked: number | null | undefined,
): number | null {
  return picked !== undefined ? picked : (choice?.suggested_id ?? null);
}

export const NOT_PLACED_NO_GROUP_LINE = 'No batch period covers this date. Create one under Groups.';
export const NOT_PLACED_NO_GENDER_LINE = 'Gender is missing, so no group was chosen.';

/** What a person reads after a pass is saved: one sentence, and whether office staff must act. */
export interface PassOutcome {
  text: string;
  warn: boolean;
}

/** After an instructor's stage change (EP-STU-18); null when the call recorded no pass. */
export function stageOutcome(
  res: Pick<InstructorStageResponse, 'placement' | 'unplaced'>,
  name: string,
): PassOutcome | null {
  if (res.placement) {
    return {
      text: groupStepLine(res.placement.step, name, res.placement.group.name),
      warn: stepNeedsStaff(res.placement.step),
    };
  }
  if (res.unplaced === 'no_group') return { text: officeWillPlaceLine(name), warn: true };
  if (res.unplaced === 'no_gender') return { text: officeWillChooseLine(name), warn: true };
  return null;
}

/** After office staff mark one student as passed (EP-STU-07); null when the student was skipped. */
export function passedOutcome(
  res: Pick<LearnersPassedResponse, 'placed' | 'unplaced'>,
  name: string,
): PassOutcome | null {
  const placed = res.placed[0];
  if (placed) {
    return { text: groupStepLine(placed.step, name, placed.group.name), warn: stepNeedsStaff(placed.step) };
  }
  const unplaced = res.unplaced[0];
  if (!unplaced) return null;
  return {
    text: unplaced.reason === 'no_group' ? NOT_PLACED_NO_GROUP_LINE : NOT_PLACED_NO_GENDER_LINE,
    warn: true,
  };
}

/** "Add on WhatsApp": why a chosen member was not queued (docs/09 SCR-GROUP-DETAIL). */
export const GROUP_ADD_SKIP_TEXT: Record<GroupAddSkipReason, string> = {
  limit_reached: "Today's limit for adding is reached. Send the link, add them by hand, or try tomorrow.",
  already_queued: 'already being added',
  in_group: 'already in the group',
  invalid_number: 'not on WhatsApp',
  blocked: 'marked Do not message',
  archived: 'archived',
};

/** The direct adds of a number today (docs/09 SCR-WA-LOG and SCR-ADMIN-WA, docs/10 MOB-WA-STATUS). */
export function directAddsLine(sender: { adds_per_day: number; added_today: number }): string {
  return sender.adds_per_day === 0
    ? 'Direct adding to groups is off'
    : `Added to groups today ${sender.added_today} of ${sender.adds_per_day}`;
}
