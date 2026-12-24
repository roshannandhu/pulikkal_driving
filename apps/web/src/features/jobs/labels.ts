import { formatINR, type JobStatus, type PaperworkKind } from '@pulikkal/shared';
import { METHOD_LABELS } from '../money/labels';

// Texts of docs/09 SCR-JOBS and SCR-JOB-FORM.

export const METHOD_OPTIONS = Object.entries(METHOD_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const MARK_AS_LABEL: Record<Exclude<JobStatus, 'received' | 'cancelled'>, string> = {
  submitted: 'Mark as submitted at RTO',
  finished: 'Mark as finished',
  delivered: 'Mark as delivered',
};

export const NOT_FOUND_TEXT = 'This record no longer exists.';
export const REASON_TEXT = 'Give a reason of at least 5 characters.';
export const DATE_AFTER_TODAY_TEXT = 'The date cannot be after today.';
export const AMOUNT_TEXT = 'Enter an amount above ₹0.';

export const amountExceedsBalanceText = (balancePaise: number) =>
  `The amount is more than the balance of ${formatINR(balancePaise)}.`;

export const feeBelowPaidText = (paidPaise: number) =>
  `The agreed fee cannot be less than the ${formatINR(paidPaise)} already paid.`;

/** The label of a kind; a code that is no longer in the list is shown as it is. */
export function kindLabel(kinds: PaperworkKind[], code: string): string {
  return kinds.find((k) => k.code === code)?.label ?? code;
}
