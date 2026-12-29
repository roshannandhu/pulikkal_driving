/**
 * Shared value-to-tone and label maps from docs/07 §8.
 * Every screen imports these instead of picking badge tones inline.
 */
import {
  GROUP_STATE_LABELS,
  GROUP_STEP_LABELS,
  groupStateLabel,
  jobStatusLabel,
  STAGE_LABELS,
  WRONG_GROUP_LABEL,
  type GroupState,
  type GroupStep,
  type JobStatus,
  type StudentStage,
} from '@pulikkal/shared';

export type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'info'
  | 'danger'
  | 'dark'
  | 'whatsapp';

export interface BadgeDescriptor {
  label: string;
  tone: BadgeTone;
}

export const PAYMENT_STATUS_BADGE: Record<
  'no_fee' | 'paid' | 'partial' | 'pending',
  BadgeDescriptor
> = {
  no_fee: { label: 'No fee', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partially paid', tone: 'warning' },
  pending: { label: 'Pending', tone: 'danger' },
};

export const CLASS_STATUS_BADGE: Record<
  'not_started' | 'in_progress' | 'almost' | 'completed',
  BadgeDescriptor
> = {
  not_started: { label: 'Not started', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'info' },
  almost: { label: 'Almost completed', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
};

export const CATEGORY_BADGE: Record<'learning_licence' | 'learning' | 'licence_only', BadgeDescriptor> = {
  learning_licence: { label: 'Learning + Licence', tone: 'neutral' },
  learning: { label: 'Learning', tone: 'neutral' },
  licence_only: { label: 'Licence Only', tone: 'dark' },
};

export type { StudentStage };

export const STAGE_BADGE: Record<StudentStage, BadgeDescriptor> = {
  enrolled: { label: STAGE_LABELS.enrolled, tone: 'neutral' },
  learners_applied: { label: STAGE_LABELS.learners_applied, tone: 'info' },
  learners_passed: { label: STAGE_LABELS.learners_passed, tone: 'info' },
  test_scheduled: { label: STAGE_LABELS.test_scheduled, tone: 'dark' },
  test_failed: { label: STAGE_LABELS.test_failed, tone: 'danger' },
  test_passed: { label: STAGE_LABELS.test_passed, tone: 'success' },
  licence_issued: { label: STAGE_LABELS.licence_issued, tone: 'success' },
};

export function formatStageBadge(stage: StudentStage, testDateLabel?: string): BadgeDescriptor {
  if (stage === 'test_scheduled' && testDateLabel) {
    return { label: `Test on ${testDateLabel}`, tone: 'dark' };
  }
  return STAGE_BADGE[stage];
}

export const DUES_FLAG_BADGE: Record<'test_soon' | 'overdue', BadgeDescriptor> = {
  test_soon: { label: 'Test soon', tone: 'warning' },
  overdue: { label: 'Test date passed', tone: 'danger' },
};

export function formatDuesFlagBadge(
  flag: 'test_soon' | 'overdue',
  daysUntilTest?: number,
): BadgeDescriptor {
  if (flag === 'test_soon' && daysUntilTest !== undefined) {
    if (daysUntilTest === 0) return { label: 'Test today', tone: 'warning' };
    if (daysUntilTest === 1) return { label: 'Test tomorrow', tone: 'warning' };
    return { label: `Test in ${daysUntilTest} days`, tone: 'warning' };
  }
  return DUES_FLAG_BADGE[flag];
}

export const STUDENT_FLAG_BADGE: Record<
  'wa_invalid' | 'wa_blocked' | 'archived' | 'past',
  BadgeDescriptor
> = {
  wa_invalid: { label: 'Not on WhatsApp', tone: 'warning' },
  wa_blocked: { label: 'Do not message', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'neutral' },
  past: { label: 'Past', tone: 'neutral' },
};

// The group chip of a student or a member (docs/07 section 8, BR-GRP-17, D-129); the words come from
// `packages/shared`. No chip says "Waiting for the group" any more.
export const GROUP_STATE_BADGE: Record<GroupState, BadgeDescriptor> = {
  no_group: { label: GROUP_STATE_LABELS.no_group, tone: 'neutral' },
  to_add: { label: GROUP_STATE_LABELS.to_add, tone: 'warning' },
  adding: { label: GROUP_STATE_LABELS.adding, tone: 'info' },
  link_sent: { label: GROUP_STATE_LABELS.link_sent, tone: 'info' },
  in_group: { label: GROUP_STATE_LABELS.in_group, tone: 'whatsapp' },
};

/** A student with no group and no gender reads "Set gender", in the warning tone (BR-GRP-17). */
export function groupStateBadge(
  state: GroupState,
  studentGender: 'male' | 'female' | null,
): BadgeDescriptor {
  const label = groupStateLabel(state, studentGender);
  return state === 'no_group' && studentGender === null
    ? { label, tone: 'warning' }
    : { label, tone: GROUP_STATE_BADGE[state].tone };
}

/** The red mark beside the chip, for `wrong_gender` (docs/07 section 8, BR-GRP-17). */
export const WRONG_GROUP_BADGE: BadgeDescriptor = { label: WRONG_GROUP_LABEL, tone: 'danger' };

// The step taken for a student who was marked as passed (docs/07 section 8, BR-GRP-04, D-103).
export const GROUP_STEP_BADGE: Record<GroupStep, BadgeDescriptor> = {
  adding: { label: GROUP_STEP_LABELS.adding, tone: 'info' },
  link_sent: { label: GROUP_STEP_LABELS.link_sent, tone: 'info' },
  waiting_for_group: { label: GROUP_STEP_LABELS.waiting_for_group, tone: 'neutral' },
  limit_reached: { label: GROUP_STEP_LABELS.limit_reached, tone: 'warning' },
  needs_staff: { label: GROUP_STEP_LABELS.needs_staff, tone: 'warning' },
  in_group: { label: GROUP_STEP_LABELS.in_group, tone: 'whatsapp' },
};

export const OUTBOX_STATUS_BADGE: Record<
  'pending' | 'leased' | 'sent' | 'sent_manual' | 'failed' | 'expired' | 'cancelled' | 'skipped',
  BadgeDescriptor
> = {
  pending: { label: 'Waiting', tone: 'neutral' },
  leased: { label: 'Sending', tone: 'info' },
  sent: { label: 'Sent', tone: 'whatsapp' },
  sent_manual: { label: 'Sent by hand', tone: 'whatsapp' },
  failed: { label: 'Failed', tone: 'danger' },
  expired: { label: 'Expired', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  skipped: { label: 'Skipped', tone: 'neutral' },
};

export const SENDER_STATUS_BADGE: Record<
  'unlinked' | 'pairing' | 'connected' | 'disconnected' | 'logged_out' | 'paused',
  BadgeDescriptor
> = {
  unlinked: { label: 'Not linked', tone: 'neutral' },
  pairing: { label: 'Linking', tone: 'info' },
  connected: { label: 'Connected', tone: 'whatsapp' },
  disconnected: { label: 'Disconnected', tone: 'warning' },
  logged_out: { label: 'Logged out', tone: 'danger' },
  paused: { label: 'Paused', tone: 'warning' },
};

export const GROUP_STATUS_BADGE: Record<
  'pending' | 'creating' | 'ready' | 'failed' | 'manual',
  BadgeDescriptor
> = {
  pending: { label: 'Not created', tone: 'neutral' },
  creating: { label: 'Creating', tone: 'info' },
  ready: { label: 'Ready', tone: 'whatsapp' },
  failed: { label: 'Failed', tone: 'danger' },
  manual: { label: 'Link pasted', tone: 'neutral' },
};

export const ATTENDANCE_STATUS_BADGE: Record<'invited' | 'present' | 'absent', BadgeDescriptor> = {
  invited: { label: 'Invited', tone: 'neutral' },
  present: { label: 'Present', tone: 'success' },
  absent: { label: 'Absent', tone: 'danger' },
};

export const SAFETY_STATUS_BADGE: Record<'scheduled' | 'done' | 'cancelled', BadgeDescriptor> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

// Paperwork job status (docs/07 section 8, D-108); the words come from `packages/shared`.
export const JOB_STATUS_BADGE: Record<JobStatus, BadgeDescriptor> = {
  received: { label: jobStatusLabel('received'), tone: 'neutral' },
  submitted: { label: jobStatusLabel('submitted'), tone: 'info' },
  finished: { label: jobStatusLabel('finished'), tone: 'warning' },
  delivered: { label: jobStatusLabel('delivered'), tone: 'success' },
  cancelled: { label: jobStatusLabel('cancelled'), tone: 'neutral' },
};

export const PAYMENT_KIND_BADGE: Record<'refund' | 'cancelled', BadgeDescriptor> = {
  refund: { label: 'Refund', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const OTHER_LABEL_BADGE: Record<
  'opening' | 'salary' | 'instructor' | 'inactive' | 'boys' | 'girls' | 'no_test_date',
  BadgeDescriptor
> = {
  opening: { label: 'Opening', tone: 'neutral' },
  salary: { label: 'Salary', tone: 'neutral' },
  instructor: { label: 'Instructor', tone: 'neutral' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  boys: { label: 'Boys', tone: 'neutral' },
  girls: { label: 'Girls', tone: 'neutral' },
  no_test_date: { label: 'No test date', tone: 'neutral' },
};
