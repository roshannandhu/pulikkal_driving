import {
  instructorStageRequestSchema,
  learnersTestDateRequestSchema,
  nextLicenceSteps,
  previousStage,
  testDateRequestSchema,
  updateStudentRequestSchema,
  type LicenceStep,
  type StudentStage,
} from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  NEEDS_APP_NO_TEXT,
  TEST_DATE_TEXT,
  backConfirmText,
  instructorBackBody,
  instructorStepBody,
  issuedConfirmText,
  licenceCard,
  staffBackCalls,
  staffTapBody,
  stepBarCaption,
  stepHasUndo,
  stepSavedText,
} from './licence-step';

const TODAY = '2026-12-28';
const STAGES: StudentStage[] = [
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
];
const at = (stage: StudentStage, licence_app_no: string | null = 'KL10/1') => ({
  category: 'learning_licence' as const,
  stage,
  licence_app_no,
});
const fields = { passedOn: TODAY, testDate: '', licenceNo: '', licenceIssuedOn: TODAY };
const stepsOf = (stage: StudentStage, role: 'staff' | 'instructor'): LicenceStep[] =>
  nextLicenceSteps(at(stage), role);

describe('texts (D-116)', () => {
  it('names the step and the student', () => {
    expect(stepSavedText("Learner's test passed", 'Rahul')).toBe("Learner's test passed saved for Rahul.");
    expect(backConfirmText('Rahul', 'learners_applied')).toBe("Move Rahul back to Learner's applied?");
    expect(issuedConfirmText('Rahul')).toBe(
      'Mark the licence as issued? Rahul will leave your list. This cannot be undone here.',
    );
    expect(NEEDS_APP_NO_TEXT).toBe('Needs the application number.');
  });

  it('gives the step bar a caption only at the three driving-test stages', () => {
    expect(stepBarCaption({ stage: 'test_scheduled', test_date: '2026-12-27' })).toBe('Test on 27 Dec');
    expect(stepBarCaption({ stage: 'test_scheduled', test_date: null })).toBe('Test on —');
    expect(stepBarCaption({ stage: 'test_failed', test_date: '2026-12-27' })).toBe('Test failed');
    expect(stepBarCaption({ stage: 'test_passed', test_date: '2026-12-27' })).toBe('Test passed');
    for (const stage of ['enrolled', 'learners_applied', 'learners_passed', 'licence_issued'] as const) {
      expect(stepBarCaption({ stage, test_date: null })).toBeNull();
    }
  });
});

describe('licenceCard (D-116, BR-STU-20)', () => {
  it('shows the next step buttons, the main one first', () => {
    expect(licenceCard(at('test_scheduled'), 'staff').steps.map((s) => s.label)).toEqual([
      'Test passed',
      'Test failed',
    ]);
    expect(licenceCard(at('licence_issued'), 'staff')).toEqual({ steps: [], blocked: false, blockedHelp: null });
    expect(licenceCard({ ...at('enrolled'), category: 'learning' }, 'staff').steps).toEqual([]);
  });

  it('shows no button while the application number is missing', () => {
    // Staff: every step from Enrolled on needs the number (the learner's test date needs it).
    for (const stage of ['enrolled', 'learners_applied', 'learners_passed', 'test_scheduled'] as const) {
      expect(licenceCard(at(stage, null), 'staff')).toEqual({ steps: [], blocked: true, blockedHelp: null });
    }
    // An instructor moves Enrolled to Learner's applied without it, and is sent to the office after that.
    expect(licenceCard(at('enrolled', null), 'instructor').blocked).toBe(false);
    expect(licenceCard(at('learners_applied', null), 'instructor')).toEqual({
      steps: [],
      blocked: true,
      blockedHelp: 'Ask the office to add the application number.',
    });
  });

  it('does not block an instructor before the API has said the number is missing', () => {
    const lite = { category: 'learning_licence' as const, stage: 'learners_applied' as const };
    expect(licenceCard(lite, 'instructor').blocked).toBe(false);
    expect(licenceCard(lite, 'instructor').steps).toHaveLength(1);
  });
});

describe('staff: the step and the way back (D-116)', () => {
  it('saves on the tap only the two steps that ask nothing', () => {
    const tapped = STAGES.flatMap((stage) =>
      stepsOf(stage, 'staff').map((step) => [stage, step.asks, staffTapBody(step)]),
    );
    expect(tapped).toEqual([
      ['enrolled', 'learners_test_date', null],
      ['learners_applied', 'passed_on', null],
      ['learners_passed', 'test_date', null],
      ['test_scheduled', 'none', { stage: 'test_passed' }],
      ['test_scheduled', 'none', { stage: 'test_failed' }],
      ['test_failed', 'test_date', null],
      ['test_passed', 'licence', null],
    ]);
  });

  it('goes back from every stage and clears what the step had set', () => {
    expect(staffBackCalls(7, 'enrolled', 'enrolled')).toEqual([]);
    expect(staffBackCalls(7, 'learners_applied', 'enrolled')).toEqual([
      { ep: 'stu21', body: { student_ids: [7], learners_test_date: null } },
    ]);
    expect(staffBackCalls(7, 'learners_passed', 'learners_applied')).toEqual([
      { ep: 'stu04', body: { stage: 'learners_applied', learners_passed_on: null } },
    ]);
    expect(staffBackCalls(7, 'test_scheduled', 'learners_passed')).toEqual([
      { ep: 'stu04', body: { stage: 'learners_passed' } },
      { ep: 'stu08', body: { student_ids: [7], test_date: null } },
    ]);
    // Undo of "Set new test date": back to Test failed, not to Learner's passed.
    expect(staffBackCalls(7, 'test_scheduled', 'test_failed')[0]).toEqual({
      ep: 'stu04',
      body: { stage: 'test_failed' },
    });
    expect(staffBackCalls(7, 'test_failed', 'test_scheduled')).toEqual([
      { ep: 'stu04', body: { stage: 'test_scheduled' } },
    ]);
    expect(staffBackCalls(7, 'test_passed', 'test_scheduled')).toEqual([
      { ep: 'stu04', body: { stage: 'test_scheduled' } },
    ]);
    expect(staffBackCalls(7, 'licence_issued', 'test_passed')).toEqual([
      { ep: 'stu04', body: { stage: 'test_passed', licence_no: null, licence_issued_on: null } },
    ]);
  });

  it('sends bodies the endpoints accept, for every stage', () => {
    const schema = {
      stu04: updateStudentRequestSchema,
      stu08: testDateRequestSchema,
      stu21: learnersTestDateRequestSchema,
    };
    for (const stage of STAGES) {
      const back = previousStage(stage);
      if (back === null) continue;
      const calls = staffBackCalls(7, stage, back);
      expect(calls.length).toBeGreaterThan(0);
      for (const call of calls) expect(schema[call.ep].safeParse(call.body).success).toBe(true);
    }
  });

  it('has Undo after every step, Licence issued too', () => {
    for (const stage of STAGES) {
      for (const step of stepsOf(stage, 'staff')) expect(stepHasUndo(step, 'staff')).toBe(true);
    }
  });
});

describe('instructor: the step and the way back (EP-STU-18, D-116)', () => {
  const body = (stage: StudentStage, index = 0, input = fields) =>
    instructorStepBody(stepsOf(stage, 'instructor')[index]!, input, TODAY);

  it('sends the step of every stage', () => {
    expect(body('enrolled')).toEqual({ body: { stage: 'learners_applied' } });
    expect(body('learners_applied')).toEqual({ body: { stage: 'learners_passed', passed_on: TODAY } });
    expect(body('learners_passed', 0, { ...fields, testDate: '2027-02-01' })).toEqual({
      body: { stage: 'test_scheduled', test_date: '2027-02-01' },
    });
    expect(body('test_scheduled', 0)).toEqual({ body: { stage: 'test_passed' } });
    expect(body('test_scheduled', 1)).toEqual({ body: { stage: 'test_failed' } });
    expect(body('test_failed', 0, { ...fields, testDate: '2027-02-01' })).toEqual({
      body: { stage: 'test_scheduled', test_date: '2027-02-01' },
    });
    expect(body('test_passed', 0, { ...fields, licenceNo: ' KL10 2026 77 ' })).toEqual({
      body: { stage: 'licence_issued', licence_no: 'KL10 2026 77', licence_issued_on: TODAY },
    });
    expect(stepsOf('licence_issued', 'instructor')).toEqual([]);
  });

  it('needs the test date for a step that asks for it, and checks the other fields', () => {
    expect(body('learners_passed')).toEqual({ errors: { testDate: TEST_DATE_TEXT } });
    expect(body('test_failed')).toEqual({ errors: { testDate: TEST_DATE_TEXT } });
    expect(body('learners_applied', 0, { ...fields, passedOn: '2026-12-29' })).toHaveProperty('errors.passedOn');
    expect(body('test_passed', 0, { ...fields, licenceIssuedOn: '' })).toHaveProperty('errors.licenceIssuedOn');
  });

  it('carries the accepted soft rule', () => {
    const step = stepsOf('learners_passed', 'instructor')[0]!;
    expect(
      instructorStepBody(step, { ...fields, testDate: '2026-12-30' }, TODAY, ['TEST_BEFORE_30_DAYS']),
    ).toEqual({ body: { stage: 'test_scheduled', test_date: '2026-12-30', confirm: ['TEST_BEFORE_30_DAYS'] } });
  });

  it('goes back with the previous stage alone', () => {
    for (const stage of STAGES) {
      const back = previousStage(stage);
      if (back === null) continue;
      expect(instructorBackBody(back)).toEqual({ stage: back });
      expect(instructorStageRequestSchema.safeParse(instructorBackBody(back)).success).toBe(true);
    }
  });

  it('has Undo after every step except Licence issued', () => {
    const undo = STAGES.flatMap((stage) =>
      stepsOf(stage, 'instructor').map((step) => [step.stage, stepHasUndo(step, 'instructor')]),
    );
    expect(undo).toEqual([
      ['learners_applied', true],
      ['learners_passed', true],
      ['test_scheduled', true],
      ['test_passed', true],
      ['test_failed', true],
      ['test_scheduled', true],
      ['licence_issued', false],
    ]);
  });
});
