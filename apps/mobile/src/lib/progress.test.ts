import { describe, expect, it } from 'vitest';
import {
  ASK_OFFICE_APP_NO_TEXT,
  DATE_AFTER_TODAY_TEXT,
  LICENCE_NO_LENGTH_TEXT,
  buildProgressBody,
  progressBlockText,
  type ProgressInput,
} from './progress';

const TODAY = '2026-12-21';
const input = (overrides: Partial<ProgressInput> = {}): ProgressInput => ({
  stage: 'enrolled',
  passedOn: TODAY,
  testDate: '',
  licenceNo: '',
  licenceIssuedOn: TODAY,
  ...overrides,
});

describe('buildProgressBody (docs/10 MOB-CLASS-TAP, D-092)', () => {
  it('sends the stage alone for a stage with no extra field', () => {
    expect(buildProgressBody(input({ stage: 'learners_applied' }), TODAY)).toEqual({
      body: { stage: 'learners_applied' },
    });
    // Fields of another stage are not sent.
    expect(buildProgressBody(input({ stage: 'test_failed', licenceNo: 'KL10' }), TODAY)).toEqual({
      body: { stage: 'test_failed' },
    });
  });

  it("asks the date for Learner's passed, not after today", () => {
    expect(buildProgressBody(input({ stage: 'learners_passed', passedOn: '2026-12-15' }), TODAY)).toEqual({
      body: { stage: 'learners_passed', passed_on: '2026-12-15' },
    });
    expect(buildProgressBody(input({ stage: 'learners_passed', passedOn: '2026-12-22' }), TODAY)).toEqual({
      errors: { passedOn: DATE_AFTER_TODAY_TEXT },
    });
    expect(buildProgressBody(input({ stage: 'learners_passed', passedOn: '' }), TODAY)).toEqual({
      errors: { passedOn: DATE_AFTER_TODAY_TEXT },
    });
  });

  it('takes an optional test date with the test stage', () => {
    expect(buildProgressBody(input({ stage: 'test_scheduled', testDate: '2027-01-05' }), TODAY)).toEqual({
      body: { stage: 'test_scheduled', test_date: '2027-01-05' },
    });
    expect(buildProgressBody(input({ stage: 'test_scheduled' }), TODAY)).toEqual({
      body: { stage: 'test_scheduled' },
    });
  });

  it('takes the licence number (optional, up to 30) and the date with Licence issued', () => {
    expect(
      buildProgressBody(input({ stage: 'licence_issued', licenceNo: ' KL10 2026 77 ' }), TODAY),
    ).toEqual({
      body: { stage: 'licence_issued', licence_no: 'KL10 2026 77', licence_issued_on: TODAY },
    });
    expect(buildProgressBody(input({ stage: 'licence_issued' }), TODAY)).toEqual({
      body: { stage: 'licence_issued', licence_issued_on: TODAY },
    });
    expect(buildProgressBody(input({ stage: 'licence_issued', licenceNo: 'K'.repeat(31) }), TODAY)).toEqual({
      errors: { licenceNo: LICENCE_NO_LENGTH_TEXT },
    });
    expect(buildProgressBody(input({ stage: 'licence_issued', licenceIssuedOn: '2026-12-22' }), TODAY)).toEqual({
      errors: { licenceIssuedOn: DATE_AFTER_TODAY_TEXT },
    });
  });

  it('carries the accepted soft rule', () => {
    expect(
      buildProgressBody(input({ stage: 'test_scheduled', testDate: '2026-12-30' }), TODAY, ['TEST_BEFORE_30_DAYS']),
    ).toEqual({
      body: { stage: 'test_scheduled', test_date: '2026-12-30', confirm: ['TEST_BEFORE_30_DAYS'] },
    });
  });
});

describe('progressBlockText (docs/10 MOB-CLASS-TAP, BR-STU-17, D-105)', () => {
  it('keeps the sheet open with the office line when the application number is missing', () => {
    expect(progressBlockText('APP_NO_REQUIRED')).toBe('Ask the office to add the application number.');
    expect(progressBlockText('APP_NO_REQUIRED')).toBe(ASK_OFFICE_APP_NO_TEXT);
    expect(progressBlockText('STUDENT_ARCHIVED')).toBeNull();
    expect(progressBlockText('FORBIDDEN')).toBeNull();
  });
});
