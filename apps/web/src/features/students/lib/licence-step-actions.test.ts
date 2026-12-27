import { describe, expect, it } from 'vitest';
import {
  canUndoStep,
  instructorRestoreBody,
  licenceCaption,
  oneStepBack,
  staffRestoreCalls,
  stepSavedMessage,
  type LicenceSnapshot,
} from './licence-step-actions';

const base: LicenceSnapshot = {
  stage: 'enrolled',
  learners_test_date: null,
  learners_passed_on: null,
  test_date: null,
  licence_no: null,
  licence_issued_on: null,
};

describe('licence step undo and go back (D-116)', () => {
  it('goes back one step and clears the date the present stage set', () => {
    expect(oneStepBack(base)).toBeNull();
    expect(
      oneStepBack({ ...base, stage: 'learners_applied', learners_test_date: '2026-12-20' }),
    ).toEqual(base);
    expect(
      oneStepBack({ ...base, stage: 'learners_passed', learners_passed_on: '2026-12-21' }),
    ).toMatchObject({ stage: 'learners_applied', learners_passed_on: null });
    expect(
      oneStepBack({ ...base, stage: 'test_scheduled', test_date: '2027-02-01' }),
    ).toMatchObject({ stage: 'learners_passed', test_date: null });
    // The test date stays when a result is taken back.
    expect(oneStepBack({ ...base, stage: 'test_failed', test_date: '2027-02-01' })).toMatchObject({
      stage: 'test_scheduled',
      test_date: '2027-02-01',
    });
    expect(oneStepBack({ ...base, stage: 'test_passed' })?.stage).toBe('test_scheduled');
    expect(
      oneStepBack({
        ...base,
        stage: 'licence_issued',
        licence_no: 'KL10',
        licence_issued_on: '2027-03-01',
      }),
    ).toMatchObject({ stage: 'test_passed', licence_no: null, licence_issued_on: null });
  });

  it('staff: clearing the learner’s test date alone puts Enrolled back (EP-STU-21)', () => {
    expect(staffRestoreCalls(7, 'learners_applied', base)).toEqual([
      { call: 'learners_test_date', body: { student_ids: [7], learners_test_date: null } },
    ]);
  });

  it('staff: Learner’s passed goes back through EP-STU-04 with the pass date cleared', () => {
    const before = { ...base, stage: 'learners_applied' as const };
    expect(staffRestoreCalls(7, 'learners_passed', before)).toEqual([
      { call: 'update', body: { stage: 'learners_applied', learners_passed_on: null } },
    ]);
  });

  it('staff: a first test date is cleared with EP-STU-08, which puts Learner’s passed back', () => {
    const before = {
      ...base,
      stage: 'learners_passed' as const,
      learners_passed_on: '2026-12-21',
    };
    expect(staffRestoreCalls(7, 'test_scheduled', before)).toEqual([
      { call: 'test_date', body: { student_ids: [7], test_date: null } },
    ]);
    // With no pass date the server would fall to Enrolled, so the stage is sent too.
    expect(
      staffRestoreCalls(7, 'test_scheduled', { ...before, learners_passed_on: null }),
    ).toEqual([
      { call: 'test_date', body: { student_ids: [7], test_date: null } },
      { call: 'update', body: { stage: 'learners_passed' } },
    ]);
  });

  it('staff: undoing "Set new test date" puts the old date and Test failed back', () => {
    const before = { ...base, stage: 'test_failed' as const, test_date: '2027-01-10' };
    expect(staffRestoreCalls(7, 'test_scheduled', before)).toEqual([
      {
        call: 'test_date',
        body: { student_ids: [7], test_date: '2027-01-10', confirm: ['TEST_BEFORE_30_DAYS'] },
      },
      { call: 'update', body: { stage: 'test_failed' } },
    ]);
  });

  it('staff: a test result and the licence go back through EP-STU-04', () => {
    const scheduled = { ...base, stage: 'test_scheduled' as const, test_date: '2027-01-10' };
    expect(staffRestoreCalls(7, 'test_passed', scheduled)).toEqual([
      { call: 'update', body: { stage: 'test_scheduled' } },
    ]);
    expect(staffRestoreCalls(7, 'licence_issued', { ...base, stage: 'test_passed' })).toEqual([
      {
        call: 'update',
        body: { stage: 'test_passed', licence_no: null, licence_issued_on: null },
      },
    ]);
  });

  it('instructor: only the earlier stage is sent, and Licence issued has no Undo', () => {
    expect(instructorRestoreBody({ ...base, stage: 'test_scheduled' })).toEqual({
      stage: 'test_scheduled',
    });
    expect(canUndoStep('instructor', 'licence_issued')).toBe(false);
    expect(canUndoStep('instructor', 'test_passed')).toBe(true);
    expect(canUndoStep('staff', 'licence_issued')).toBe(true);
  });

  it('words the toast and the line under the bar', () => {
    expect(stepSavedMessage("Learner's test passed", 'Rahul')).toBe(
      "Learner's test passed saved for Rahul.",
    );
    expect(licenceCaption({ stage: 'enrolled', test_date: null })).toBeNull();
    expect(licenceCaption({ stage: 'test_scheduled', test_date: '2027-01-10' })).toBe(
      'Test on 10 Jan 2027',
    );
    expect(licenceCaption({ stage: 'test_failed', test_date: '2027-01-10' })).toBe('Test failed');
    expect(licenceCaption({ stage: 'test_passed', test_date: null })).toBe('Test passed');
    expect(
      licenceCaption({ stage: 'licence_issued', test_date: null, licence_issued_on: '2027-03-01' }),
    ).toBe('Licence issued on 01 Mar 2027.');
  });
});
