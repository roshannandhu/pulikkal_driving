/**
 * What a group's members show in the apps, written once (BR-GRP-04, BR-GRP-14, BR-GRP-17, D-100, D-103, D-113, D-129). Web and
 * Android both call these functions; neither re-writes the words.
 */

import { ERRORS } from './errors';
import type {
  Group,
  GroupAddError,
  GroupAddSkipReason,
  GroupGender,
  GroupMember,
  GroupStep,
  GroupPlacement,
  MemberState,
} from './types';

type WaStatus = Group['wa_status'];

/** A group has an invite link that can be sent: created by the software, or pasted (BR-GRP-06). */
export function isGroupUsable(status: WaStatus): boolean {
  return status === 'ready' || status === 'manual';
}

/** A student's group chip (BR-GRP-17, D-129): the four states of a member, or no group at all. */
export type GroupState = MemberState | 'no_group';

type MemberTimes = Pick<GroupMember, 'wa_added_at' | 'invite_sent_at' | 'add_queued_at'>;
type Gender = GroupGender | null;

/**
 * The one place that gives the chip and the "Wrong group" mark (BR-GRP-17, D-129). Both are derived when
 * read and stored nowhere. The state comes from the three timestamps of the `group_members` row, in this
 * order: in the group (`wa_added_at`), adding (`add_queued_at`), link sent (`invite_sent_at`), else to add.
 * It does not look at the group's `wa_status`: a member of a group made before D-113 that is `pending`,
 * `creating` or `failed` is To add too, and no chip says "Waiting for the group". A student with no row
 * is `no_group`. `wrong_gender` is true only when both genders are set and differ.
 */
export function deriveGroupState(
  member: MemberTimes,
  studentGender: Gender,
  groupGender: Gender,
): { state: MemberState; wrong_gender: boolean };
export function deriveGroupState(
  member: null,
  studentGender: Gender,
  groupGender: Gender,
): { state: 'no_group'; wrong_gender: false };
export function deriveGroupState(
  member: MemberTimes | null,
  studentGender: Gender,
  groupGender: Gender,
): { state: GroupState; wrong_gender: boolean } {
  if (member === null) return { state: 'no_group', wrong_gender: false };
  const state: MemberState =
    member.wa_added_at !== null
      ? 'in_group'
      : member.add_queued_at !== null
        ? 'adding'
        : member.invite_sent_at !== null
          ? 'link_sent'
          : 'to_add';
  return {
    state,
    wrong_gender: studentGender !== null && groupGender !== null && studentGender !== groupGender,
  };
}

export const GROUP_STATE_LABELS: Record<GroupState, string> = {
  no_group: 'No group',
  in_group: 'In group',
  adding: 'Adding',
  link_sent: 'Link sent',
  to_add: 'To add',
};

/** The red mark beside the chip (BR-GRP-17). */
export const WRONG_GROUP_LABEL = 'Wrong group';

/** A student with no group and no gender reads "Set gender", not "No group" (BR-GRP-17, D-129). */
export const SET_GENDER_LABEL = 'Set gender';

export function groupStateLabel(state: GroupState, studentGender: Gender): string {
  return state === 'no_group' && studentGender === null ? SET_GENDER_LABEL : GROUP_STATE_LABELS[state];
}

/**
 * The message of `GENDER_REQUIRED` (BR-GRP-05, D-129): up to 5 names, then "and {k} more".
 * "Set the gender of Anu, Binu and Cinu before adding them to a group."
 */
export function genderRequiredMessage(names: readonly string[]): string {
  if (names.length === 0) return ERRORS.GENDER_REQUIRED.message;
  const shown = names.slice(0, 5);
  const more = names.length - shown.length;
  let who: string;
  if (more > 0) who = `${shown.join(', ')} and ${more} more`;
  else if (shown.length > 1) who = `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
  else who = shown[0];
  return `Set the gender of ${who} before adding them to a group.`;
}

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

/** The step taken to bring a student into the group: the label in the result list. */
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

/** What a person reads after a student is enrolled: one sentence, and whether office staff must act. */
export interface EnrolOutcome {
  text: string;
  warn: boolean;
}

/**
 * After EP-STU-02 (staff) or EP-STU-19 (instructor) the student is placed in a group of their gender
 * whose period holds the enrolment date (BR-GRP-03, D-113). The texts are those of docs/09 SCR-STUDENTS,
 * "The group at enrolment". Null when the answer carries neither a placement nor a reason.
 */
export function enrolGroupOutcome(
  res: { placement: GroupPlacement | null; unplaced: 'no_group' | 'no_gender' | null },
  name: string,
  audience: 'staff' | 'instructor',
  enrolDate: string,
): EnrolOutcome | null {
  if (res.placement) {
    return {
      text: groupStepLine(res.placement.step, name, res.placement.group.name),
      warn: stepNeedsStaff(res.placement.step),
    };
  }
  if (res.unplaced === 'no_group') {
    return {
      text:
        audience === 'staff'
          ? `${name} is in no group: no batch period covers ${enrolDate}. Create one in Groups.`
          : `No WhatsApp group covers today. The office will place ${name} in a group.`,
      warn: true,
    };
  }
  if (res.unplaced === 'no_gender') {
    return {
      text:
        audience === 'staff'
          ? `${name}'s gender is not recorded. Set it on the profile first, then choose a group.`
          : `${name}'s gender is not recorded. The office will choose the group.`,
      warn: true,
    };
  }
  return null;
}

/** The five lines "How to set up the groups" (docs/09 SCR-GROUPS, D-113): web and Android show the same. */
export const GROUP_SETUP_STEPS: readonly string[] = [
  "On the school's WhatsApp phone, make a Boys group and a Girls group.",
  "Make the school's number an admin of each: open the group, Group settings, Edit group admins.",
  'In each group open Group info, Invite via link, Copy link.',
  'Paste the two links here with the dates of the batch.',
  'From then on every new student is added to the group of their gender by themselves. A student WhatsApp does not let us add gets the link instead.',
];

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
