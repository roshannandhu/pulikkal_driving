// D-116 against the mock API with the seed (docs/17 §2): a student is walked through every licence
// step, and after each step the way back (`staffBackCalls`, `instructorBackBody`) puts the student
// back as they were.
import { controls, installMockApi } from '@pulikkal/mock-api';
import {
  ApiError,
  createApiClient,
  nextLicenceSteps,
  todayIST,
  type LicenceStep,
  type Student,
  type StudentLite,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { instructorBackBody, instructorStepBody, staffBackCalls, staffTapBody, type StaffCall } from './licence-step';
import { buildPassedBody } from './passed';

const TODAY = todayIST();
const TEST_DAY = '2099-01-05';
let key = 0;
const idem = () => ({ idempotencyKey: `d116-flow-${(key += 1)}` });

function clientOf(email: string) {
  return createApiClient({
    client: 'android',
    baseUrl: 'http://mock.test',
    getToken: () => `mock.${email}`,
    getBranch: () => 'pulikkal',
    validateResponses: true,
  });
}

beforeEach(() => {
  installMockApi();
  controls.reset();
  controls.set({ data: 'seed', speed: 'instant' });
});

const licenceSide = (s: Student) => ({
  stage: s.stage,
  learners_test_date: s.learners_test_date,
  learners_passed_on: s.learners_passed_on,
  test_date: s.test_date,
  licence_no: s.licence_no,
  licence_issued_on: s.licence_issued_on,
});

describe('staff: every step and its Undo (D-116)', () => {
  const staff = clientOf('staff.a@test');

  async function read(id: number): Promise<Student> {
    const { student } = await staff.epStu03(id);
    if (!('money' in student)) throw new Error('Staff read the full student.');
    return student;
  }

  // What the profile sends for a step: the tap, or the sheet that exists for it.
  async function sendStep(id: number, step: LicenceStep) {
    const ids = [id];
    const confirm = ['TEST_BEFORE_30_DAYS'];
    if (step.asks === 'learners_test_date') {
      await staff.epStu21({ student_ids: ids, learners_test_date: TEST_DAY }, idem());
    } else if (step.asks === 'passed_on') await staff.epStu07(buildPassedBody(id, TODAY), idem());
    else if (step.asks === 'test_date') await staff.epStu08({ student_ids: ids, test_date: TEST_DAY, confirm }, idem());
    else if (step.asks === 'licence') {
      await staff.epStu04(id, { stage: step.stage, licence_no: 'KL10 2026 77', licence_issued_on: TODAY });
    } else await staff.epStu04(id, staffTapBody(step)!);
  }

  async function sendBack(id: number, call: StaffCall) {
    if (call.ep === 'stu04') await staff.epStu04(id, call.body);
    else if (call.ep === 'stu08') expect((await staff.epStu08(call.body, idem())).updated).toBe(1);
    else expect((await staff.epStu21(call.body, idem())).updated).toBe(1);
  }

  it('puts the student back as they were after each step, from Enrolled to Licence issued', async () => {
    const list = await staff.epStu01({ stage: 'enrolled', category: 'learning_licence', past: 'no' });
    const id = list.items[0]!.id;
    await staff.epStu04(id, { licence_app_no: 'KL10/2026/1' });

    // Enrolled > Learner's applied > Learner's passed > Test scheduled > Test failed > Test scheduled
    // > Test passed > Licence issued. `pick` is the button pressed where there are two.
    const picks = [0, 0, 0, 1, 0, 0, 0];
    const seen: string[] = [];
    for (const pick of picks) {
      const before = await read(id);
      const step = nextLicenceSteps(before, 'staff')[pick]!;
      expect(step.blocked).toBe(false);

      await sendStep(id, step);
      expect((await read(id)).stage).toBe(step.stage);

      for (const call of staffBackCalls(id, step.stage, before.stage)) await sendBack(id, call);
      const undone = licenceSide(await read(id));
      // Undo of "Set new test date" clears the date the step set; the old date is not brought back.
      expect(undone).toEqual(
        before.stage === 'test_failed' ? { ...licenceSide(before), test_date: null } : licenceSide(before),
      );

      await sendStep(id, step);
      seen.push(step.stage);
    }
    expect(seen).toEqual([
      'learners_applied',
      'learners_passed',
      'test_scheduled',
      'test_failed',
      'test_scheduled',
      'test_passed',
      'licence_issued',
    ]);
    expect(nextLicenceSteps(await read(id), 'staff')).toEqual([]);
  });
});

describe('instructor: a step, its Undo, and Licence issued (EP-STU-18, D-116)', () => {
  const instructor = clientOf('instructor.a@test');
  const staff = clientOf('staff.a@test');
  const fields = { passedOn: TODAY, testDate: TEST_DAY, licenceNo: '', licenceIssuedOn: TODAY };

  it('moves an own student on and back, and cannot come back from Licence issued', async () => {
    const own = (await instructor.epDash02()).items.find(
      (s: StudentLite) => s.category === 'learning_licence' && s.stage !== 'licence_issued',
    )!;
    await staff.epStu04(own.id, { licence_app_no: 'KL10/2026/2' });

    let stage = own.stage;
    for (let guard = 0; guard < 8 && stage !== 'licence_issued'; guard += 1) {
      const step = nextLicenceSteps({ ...own, stage, licence_app_no: 'sent to staff only' }, 'instructor')[0]!;
      const built = instructorStepBody(step, fields, TODAY, ['TEST_BEFORE_30_DAYS']);
      if (!('body' in built)) throw new Error('The step should build a body.');

      if (step.stage !== 'licence_issued') {
        expect((await instructor.epStu18(own.id, built.body, idem())).student.stage).toBe(step.stage);
        const back = await instructor.epStu18(own.id, instructorBackBody(stage), idem());
        expect(back.student.stage).toBe(stage);
      }
      const saved = await instructor.epStu18(own.id, built.body, idem());
      expect(saved.past).toBe(step.stage === 'licence_issued');
      stage = step.stage;
    }
    expect(stage).toBe('licence_issued');

    // The student has left the instructor's list: the way back is refused, so no Undo is offered.
    const refused = await instructor.epStu18(own.id, instructorBackBody('test_passed'), idem()).catch((e) => e);
    expect(refused).toBeInstanceOf(ApiError);
    expect((refused as ApiError).code).toBe('FORBIDDEN');
  });
});
