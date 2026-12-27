import { describe, expect, it } from 'vitest';
import {
  LICENCE_BAR,
  STAGE_LABELS,
  licenceBarIndex,
  nextLicenceSteps,
  previousStage,
} from './licence-steps';
import type { StudentStage } from './types';

// D-116: the next licence step, for staff and for an instructor.
const student = (stage: StudentStage, licence_app_no: string | null = 'KL10/123') => ({
  category: 'learning_licence' as const,
  stage,
  licence_app_no,
});
const labels = (stage: StudentStage, role: 'staff' | 'instructor' = 'staff') =>
  nextLicenceSteps(student(stage), role).map((s) => s.label);

describe('licence steps (D-116)', () => {
  it('offers one next step per stage, and two after a scheduled test', () => {
    expect(labels('enrolled')).toEqual(["Learner's test applied"]);
    expect(labels('learners_applied')).toEqual(["Learner's test passed"]);
    expect(labels('learners_passed')).toEqual(['Set driving test date']);
    expect(labels('test_scheduled')).toEqual(['Test passed', 'Test failed']);
    expect(labels('test_failed')).toEqual(['Set new test date']);
    expect(labels('test_passed')).toEqual(['Licence issued']);
    expect(labels('licence_issued')).toEqual([]);
  });

  it('asks staff for the learner\'s test date and an instructor for nothing at the first step', () => {
    expect(nextLicenceSteps(student('enrolled'), 'staff')[0]?.asks).toBe('learners_test_date');
    expect(nextLicenceSteps(student('enrolled'), 'instructor')[0]?.asks).toBe('none');
    expect(nextLicenceSteps(student('learners_applied'), 'instructor')[0]?.asks).toBe('passed_on');
    expect(nextLicenceSteps(student('test_passed'), 'staff')[0]?.asks).toBe('licence');
  });

  it('blocks a step that needs the application number (BR-STU-20)', () => {
    // Staff set a learner's test date, which needs the number; an instructor only moves the stage.
    expect(nextLicenceSteps(student('enrolled', null), 'staff')[0]?.blocked).toBe(true);
    expect(nextLicenceSteps(student('enrolled', null), 'instructor')[0]?.blocked).toBe(false);
    expect(nextLicenceSteps(student('learners_applied', '  '), 'instructor')[0]?.blocked).toBe(true);
    expect(nextLicenceSteps(student('learners_applied'), 'instructor')[0]?.blocked).toBe(false);
  });

  it('has no step for a Learning-only student', () => {
    expect(
      nextLicenceSteps({ category: 'learning', stage: 'enrolled', licence_app_no: null }, 'staff'),
    ).toEqual([]);
  });

  it('puts the three test stages on one step of the bar', () => {
    expect(LICENCE_BAR).toHaveLength(5);
    expect(licenceBarIndex('enrolled')).toBe(0);
    expect(['test_scheduled', 'test_failed', 'test_passed'].map((s) => licenceBarIndex(s as StudentStage))).toEqual([3, 3, 3]);
    expect(licenceBarIndex('licence_issued')).toBe(4);
  });

  it('goes back one step', () => {
    expect(previousStage('enrolled')).toBeNull();
    expect(previousStage('test_failed')).toBe('test_scheduled');
    expect(previousStage('test_scheduled')).toBe('learners_passed');
    expect(previousStage('licence_issued')).toBe('test_passed');
    expect(Object.keys(STAGE_LABELS)).toHaveLength(7);
  });
});
