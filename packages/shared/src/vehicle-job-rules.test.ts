import { describe, expect, it } from 'vitest';
import { jobStatusSchema } from './schemas/jobs';
import type { JobStatus } from './types';
import {
  JOB_STATUS_ORDER,
  START_KM_MISMATCH,
  allowedLogDates,
  canMoveJobStatus,
  isAllowedLogDate,
  jobStatusLabel,
  nextJobStatuses,
} from './vehicle-job-rules';

describe('the dates of a vehicle log entry (BR-VEH-02)', () => {
  it('allows today and yesterday, today first', () => {
    expect(allowedLogDates('2026-12-20')).toEqual(['2026-12-20', '2026-12-19']);
    expect(isAllowedLogDate('2026-12-20', '2026-12-20')).toBe(true);
    expect(isAllowedLogDate('2026-12-19', '2026-12-20')).toBe(true);
  });

  it('refuses the day before yesterday and tomorrow', () => {
    expect(isAllowedLogDate('2026-12-18', '2026-12-20')).toBe(false);
    expect(isAllowedLogDate('2026-12-21', '2026-12-20')).toBe(false);
  });

  it('crosses a month end and a year end', () => {
    expect(allowedLogDates('2027-01-01')).toEqual(['2027-01-01', '2026-12-31']);
    expect(allowedLogDates('2028-03-01')).toEqual(['2028-03-01', '2028-02-29']);
  });

  it('names the soft rule of BR-VEH-05', () => {
    expect(START_KM_MISMATCH).toBe('START_KM_MISMATCH');
  });
});

describe('the status of a paperwork job (BR-JOB-05)', () => {
  const ALL = jobStatusSchema.options;

  it('moves forward by one step or more', () => {
    expect(canMoveJobStatus('received', 'submitted')).toBe(true);
    expect(canMoveJobStatus('received', 'finished')).toBe(true);
    expect(canMoveJobStatus('received', 'delivered')).toBe(true);
    expect(canMoveJobStatus('submitted', 'delivered')).toBe(true);
    expect(canMoveJobStatus('finished', 'delivered')).toBe(true);
  });

  it('never moves back and never stays', () => {
    expect(canMoveJobStatus('submitted', 'received')).toBe(false);
    expect(canMoveJobStatus('finished', 'submitted')).toBe(false);
    expect(canMoveJobStatus('delivered', 'finished')).toBe(false);
    for (const status of ALL) expect(canMoveJobStatus(status, status)).toBe(false);
  });

  it('is cancelled from received, submitted or finished, and not once delivered', () => {
    expect(canMoveJobStatus('received', 'cancelled')).toBe(true);
    expect(canMoveJobStatus('submitted', 'cancelled')).toBe(true);
    expect(canMoveJobStatus('finished', 'cancelled')).toBe(true);
    expect(canMoveJobStatus('delivered', 'cancelled')).toBe(false);
  });

  it('is never opened again once cancelled', () => {
    for (const status of ALL) expect(canMoveJobStatus('cancelled', status)).toBe(false);
  });

  it('lists the moves a screen may offer', () => {
    const expected: Record<JobStatus, JobStatus[]> = {
      received: ['submitted', 'finished', 'delivered', 'cancelled'],
      submitted: ['finished', 'delivered', 'cancelled'],
      finished: ['delivered', 'cancelled'],
      delivered: [],
      cancelled: [],
    };
    for (const status of ALL) expect(nextJobStatuses(status)).toEqual(expected[status]);
  });

  it('labels every status with the words of docs/07 section 8', () => {
    expect(JOB_STATUS_ORDER).toEqual(['received', 'submitted', 'finished', 'delivered']);
    expect(ALL.map(jobStatusLabel)).toEqual([
      'Received',
      'Submitted at RTO',
      'Finished',
      'Delivered',
      'Cancelled',
    ]);
  });
});
