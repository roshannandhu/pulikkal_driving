import { learnersPassedRequestSchema } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { APP_NO_FIRST_TEXT, buildPassedBody, skippedForAppNo } from './passed';

describe("the body of 'Mark learner's test passed' (D-113)", () => {
  it('carries the student and the date, and no group', () => {
    const body = buildPassedBody(1, '2026-12-15');
    expect(body).toEqual({ student_ids: [1], passed_on: '2026-12-15' });
    expect(learnersPassedRequestSchema.safeParse(body).success).toBe(true);
  });
});

describe('skippedForAppNo (docs/10 MOB-STUDENT-PROFILE, BR-STU-20, D-105)', () => {
  it('says so when the one student was skipped for the application number', () => {
    expect(skippedForAppNo({ skipped: [{ reason: 'no_app_no' }] })).toBe(true);
    expect(APP_NO_FIRST_TEXT).toBe('Add the application number first. Use Edit details.');
  });

  it('is false for a saved student and for another skip reason', () => {
    expect(skippedForAppNo({ skipped: [] })).toBe(false);
    expect(skippedForAppNo({ skipped: [{ reason: 'archived' }] })).toBe(false);
    expect(skippedForAppNo({ skipped: [{ reason: 'no_licence' }] })).toBe(false);
    expect(skippedForAppNo({ skipped: [{ reason: 'already_passed' }] })).toBe(false);
  });
});
