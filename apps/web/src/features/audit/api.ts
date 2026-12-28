import type { EpAud01Query } from '@pulikkal/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

export function useBranchAudit(
  slug: string,
  filters: Omit<EpAud01Query, 'cursor'>,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.branch(slug).audit(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      api.epAud01({
        ...filters,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(slug) && enabled,
  });
}

// Branch audit actions (docs/12 §6.1)
const BRANCH_ACTIONS = [
  'student.create',
  'student.update',
  'student.fee_change',
  'student.classes_total_change',
  'student.extra_classes',
  'student.category_change',
  'student.stage',
  'student.discount',
  'student.archive',
  'student.restore',
  'student.delete',
  'student.learners_passed',
  'student.learners_test_date',
  'student.test_date',
  'student.wa_blocked',
  'class.complete',
  'class.reduce',
  'class.correct',
  'class.course_completed',
  'payment.create',
  'payment.collect',
  'payment.void',
  'refund.create',
  'cash.handover',
  'group.batch_create',
  'group.update',
  'group.member_add',
  'group.member_move',
  'group.member_remove',
  'group.wa_ready',
  'group.wa_failed',
  'group.invites_sent',
  'group.members_marked',
  'group.members_add_queued',
  'group.members_checked',
  'safety.create',
  'safety.update',
  'safety.cancel',
  'safety.copy',
  'safety.invitees_add',
  'safety.invitee_remove',
  'safety.attendance',
  'transaction.create',
  'transaction.update',
  'transaction.void',
  'category.create',
  'category.update',
  'vehicle_log.create',
  'vehicle_log.void',
  'job.create',
  'job.update',
  'job.status',
  'job.payment',
  'job.payment_void',
  'staff.create',
  'staff.update',
  'staff.permissions',
  'salary.payable_set',
  'salary.payment',
  'settings.update',
  'template.update',
  'wa.remind',
  'wa.remind_bulk',
  'wa.announce',
  'wa.send_template',
  'wa.retry',
  'wa.cancel',
  'wa.mark_sent',
  'wa.number_invalid',
  'import.commit',
  'reconcile.mismatch',
] as const;

// Central admin audit actions (docs/12 §6.2)
const ADMIN_ACTIONS = [
  'auth.login',
  'auth.login_refused',
  'auth.password_login',
  'auth.password_set',
  'auth.password_reset_requested',
  'auth.username_set',
  'branch.forbidden_attempt',
  'user.create',
  'user.update',
  'user.deactivate',
  'user.password_set',
  'branch.create',
  'branch.update',
  'sender.create',
  'sender.update',
  'sender.link',
  'sender.logout',
  'sender.pause',
  'sender.pause_all',
  'sender.delete',
] as const;

export const BRANCH_AUDIT_ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  ...BRANCH_ACTIONS.map((a) => ({ value: a, label: a })),
];

export const ADMIN_AUDIT_ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  ...ADMIN_ACTIONS.map((a) => ({ value: a, label: a })),
];
