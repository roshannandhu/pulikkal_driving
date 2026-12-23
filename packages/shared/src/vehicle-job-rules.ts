/**
 * The rules of the vehicle log and of paperwork jobs that the forms check themselves, written once
 * (docs/04 BR-VEH-02, BR-VEH-05, BR-JOB-05). Web and Android call these; the API checks them again.
 */

import { addDays } from './dates';
import type { JobStatus } from './types';

/** The soft rule of BR-VEH-05, sent back in `confirm` to save anyway. */
export const START_KM_MISMATCH = 'START_KM_MISMATCH';

/** The dates a vehicle log entry may carry (BR-VEH-02): today, then yesterday. `today` is the IST business date. */
export function allowedLogDates(today: string): [string, string] {
  return [today, addDays(today, -1)];
}

export function isAllowedLogDate(date: string, today: string): boolean {
  return allowedLogDates(today).includes(date);
}

/** The order a job moves in (BR-JOB-05). `cancelled` stands outside it. */
export const JOB_STATUS_ORDER = ['received', 'submitted', 'finished', 'delivered'] as const;

const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  received: 'Received',
  submitted: 'Submitted at RTO',
  finished: 'Finished',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** The words shown for a status (docs/07 section 8). */
export function jobStatusLabel(status: JobStatus): string {
  return JOB_STATUS_LABELS[status];
}

/**
 * Whether a job may go from one status to another (BR-JOB-05): forward by one step or more; cancelled
 * from received, submitted or finished; never back, never out of delivered into cancelled, and never
 * out of cancelled. Staying on the same status is not a move.
 */
export function canMoveJobStatus(from: JobStatus, to: JobStatus): boolean {
  if (from === 'cancelled' || from === to) return false;
  if (to === 'cancelled') return from !== 'delivered';
  const order: readonly JobStatus[] = JOB_STATUS_ORDER;
  return order.indexOf(to) > order.indexOf(from);
}

/** Every status a job may be moved to from `from`, forward steps first and `cancelled` last. */
export function nextJobStatuses(from: JobStatus): JobStatus[] {
  const all: readonly JobStatus[] = [...JOB_STATUS_ORDER, 'cancelled'];
  return all.filter((to) => canMoveJobStatus(from, to));
}
