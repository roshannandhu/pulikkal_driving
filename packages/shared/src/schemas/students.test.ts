import { describe, expect, it } from 'vitest';
import { apiErrorBodySchema } from './common';
import {
  bulkCommitRequestSchema,
  bulkValidateRequestSchema,
  createStudentRequestSchema,
  discountRequestSchema,
  duplicatePhoneConfirmItemSchema,
  enrolRequestSchema,
  enrolResponseSchema,
  instructorStageRequestSchema,
  instructorStageResponseSchema,
  learnersPassedRequestSchema,
  learnersPassedResponseSchema,
  passedGroupsQuerySchema,
  passedGroupsResponseSchema,
  pastFoldersResponseSchema,
  searchQuerySchema,
  studentCategorySchema,
  studentLiteSchema,
  studentRowSchema,
  studentSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  updateStudentRequestSchema,
} from './students';

const sampleStudent = {
  id: 2,
  code: 'PLK-00002',
  category: 'learning_licence' as const,
  name: 'Ameer Khan',
  whatsapp: '9847011002',
  alt_phone: null,
  gender: 'male' as const,
  dob: null,
  address: null,
  licence_class: 'LMV',
  licence_app_no: null,
  stage: 'learners_passed' as const,
  enrol_date: '2026-12-01',
  learners_passed_on: '2026-12-05',
  test_date: null,
  instructor: { id: 1, name: 'Arun' },
  licence_no: null,
  licence_issued_on: null,
  money: {
    total_fee_paise: 1000000,
    paid_paise: 500000,
    balance_paise: 500000,
    payment_status: 'partial' as const,
  },
  discount_paise: 0,
  discount_reason: null,
  classes: {
    total_classes: 25,
    hours_per_class: 4,
    completed_classes: 12,
    class_status: 'in_progress' as const,
  },
  past: false,
  wa_blocked: false,
  wa_invalid: false,
  notes: null,
  status: 'active' as const,
  archived_at: null,
  archived_reason: null,
  group: { id: 1, name: 'Pulikkal Boys Dec 2026' },
  safety: { state: 'none' as const, date: null },
  created_at: '2026-12-01T04:30:00Z',
  created_by_name: 'Priya',
};

const sampleStudentLite = {
  id: 2,
  code: 'PLK-00002',
  category: 'learning_licence' as const,
  name: 'Ameer Khan',
  whatsapp: '9847011002',
  alt_phone: null,
  gender: 'male' as const,
  licence_class: 'LMV',
  stage: 'learners_passed' as const,
  learners_passed_on: null,
  test_date: null,
  classes: {
    total_classes: 25,
    hours_per_class: 4,
    completed_classes: 12,
    class_status: 'in_progress' as const,
  },
  balance_paise: 500000,
  extra_class_fee_paise: 50000,
};

describe('student schemas (P2-T01)', () => {
  it('parses valid Student and StudentLite and rejects unknown keys or money on StudentLite', () => {
    expect(studentSchema.parse(sampleStudent).code).toBe('PLK-00002');
    expect(studentLiteSchema.parse(sampleStudentLite).code).toBe('PLK-00002');

    expect(studentSchema.safeParse({ ...sampleStudent, extra: true }).success).toBe(false);
    expect(
      studentLiteSchema.safeParse({ ...sampleStudentLite, total_fee_paise: 100000 }).success,
    ).toBe(false);
  });

  it('validates create, update, query, and search schemas strictly', () => {
    const createOk = createStudentRequestSchema.safeParse({
      category: 'learning_licence',
      name: 'Rahul Kumar',
      whatsapp: '9847011223',
      gender: 'male',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
      initial_payment: { amount_paise: 200000, method: 'upi' },
    });
    expect(createOk.success).toBe(true);

    expect(
      createStudentRequestSchema.safeParse({
        category: 'learning',
        name: 'Rahul',
        whatsapp: '9847011223',
        gender: 'male',
        licence_class: 'LMV',
        enrol_date: '2026-13-40',
        discount_paise: -100,
      }).success,
    ).toBe(false);

    expect(
      updateStudentRequestSchema.safeParse({ total_fee_paise: 900000, fee_change_reason: 'Discount applied' })
        .success,
    ).toBe(true);
    expect(updateStudentRequestSchema.safeParse({ unknown: 1 }).success).toBe(false);

    expect(studentsQuerySchema.safeParse({ category: 'learning', limit: '50' }).success).toBe(true);
    expect(studentsQuerySchema.safeParse({ limit: '201' }).success).toBe(false);

    expect(searchQuerySchema.safeParse({ q: 'a' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ab' }).success).toBe(true);
  });

  it('enforces row limits on EP-STU-07, EP-STU-08, EP-STU-09, and EP-STU-10', () => {
    expect(
      learnersPassedRequestSchema.safeParse({ student_ids: [], passed_on: '2026-12-20' }).success,
    ).toBe(false);
    expect(
      learnersPassedRequestSchema.safeParse({ student_ids: [1, 2], passed_on: '2026-12-20' }).success,
    ).toBe(true);

    expect(
      testDateRequestSchema.safeParse({ student_ids: [1], test_date: null }).success,
    ).toBe(true);

    const row = (n: number) => ({ row_no: n, name: 'Test', whatsapp: '9847011000' });
    expect(
      bulkValidateRequestSchema.safeParse({
        category: 'learning_licence',
        opening: false,
        rows: Array.from({ length: 201 }, (_, i) => row(i + 1)),
      }).success,
    ).toBe(false);

    expect(
      bulkCommitRequestSchema.safeParse({
        import_uid: 'uid-1',
        file_name: 'students.csv',
        category: 'learning_licence',
        opening: false,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 51,
        rows: Array.from({ length: 51 }, (_, i) => row(i + 1)),
      }).success,
    ).toBe(false);

  });
});

describe('instructor shape money (BR-STU-13, D-073)', () => {
  it('a StudentLite carries its balance and its extra class fee, which are never negative or above the limit', () => {
    expect(studentLiteSchema.safeParse(sampleStudentLite).success).toBe(true);
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, balance_paise: -1 }).success).toBe(false);
    expect(
      studentLiteSchema.safeParse({ ...sampleStudentLite, extra_class_fee_paise: 100_000_001 }).success,
    ).toBe(false);
    expect(
      studentLiteSchema.safeParse({ ...sampleStudentLite, balance_paise: undefined }).success,
    ).toBe(false);
  });
});

describe('student name length (BR-STU-02, MOB-STUDENT-FORM)', () => {
  const createBase = {
    category: 'learning_licence' as const,
    whatsapp: '9847011223',
    gender: 'male' as const,
    licence_class: 'LMV',
    enrol_date: '2026-12-20',
  };

  it('takes a name of 2 to 80 characters on create and on update', () => {
    for (const name of ['Al', 'A'.repeat(80)]) {
      expect(createStudentRequestSchema.safeParse({ ...createBase, name }).success).toBe(true);
      expect(updateStudentRequestSchema.safeParse({ name }).success).toBe(true);
    }
  });

  it('refuses a name of 1 character or 81 characters on create and on update', () => {
    for (const name of ['A', 'A'.repeat(81)]) {
      expect(createStudentRequestSchema.safeParse({ ...createBase, name }).success).toBe(false);
      expect(updateStudentRequestSchema.safeParse({ name }).success).toBe(false);
    }
  });
});

describe('DUPLICATE_PHONE confirm item (BR-STU-04, D-088)', () => {
  const item = {
    code: 'DUPLICATE_PHONE',
    message: 'Please confirm DUPLICATE_PHONE before continuing.',
    data: { students: [{ code: 'PLK-00002', name: 'Ameer Khan', category: 'learning_licence' }] },
  };

  it('lists the active students with the same number, each with code, name and category', () => {
    expect(duplicatePhoneConfirmItemSchema.safeParse(item).success).toBe(true);
    expect(duplicatePhoneConfirmItemSchema.safeParse({ ...item, data: { students: [] } }).success).toBe(true);
    expect(duplicatePhoneConfirmItemSchema.safeParse({ ...item, data: {} }).success).toBe(false);
    expect(
      duplicatePhoneConfirmItemSchema.safeParse({
        ...item,
        data: { students: [{ code: 'PLK-00002', name: 'Ameer Khan' }] },
      }).success,
    ).toBe(false);
    expect(
      duplicatePhoneConfirmItemSchema.safeParse({
        ...item,
        data: { students: [{ code: 'PLK-00002', name: 'Ameer Khan', category: 'staff' }] },
      }).success,
    ).toBe(false);
  });

  it('still fits the API error body, whose confirm items stay open', () => {
    expect(
      apiErrorBodySchema.safeParse({
        error: { code: 'CONFIRM_REQUIRED', message: 'Confirm to continue', confirm: [item] },
      }).success,
    ).toBe(true);
  });
});

describe('student types, discount and past students (D-090, D-091, D-095)', () => {
  it('lists the three types with Learning + Licence first', () => {
    expect(studentCategorySchema.options).toEqual(['learning_licence', 'learning', 'licence_only']);
    expect(studentCategorySchema.safeParse('licence').success).toBe(false);
  });

  it('refuses a fee in the create request, because the server takes the standard fee', () => {
    const base = {
      category: 'learning' as const,
      name: 'Rahul Kumar',
      whatsapp: '9847011223',
      gender: 'male' as const,
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    expect(createStudentRequestSchema.safeParse(base).success).toBe(true);
    expect(createStudentRequestSchema.safeParse({ ...base, total_fee_paise: 950000 }).success).toBe(false);
  });

  it('needs a reason of 5 or more characters with a discount above 0, on create and on EP-STU-17', () => {
    const base = {
      category: 'learning' as const,
      name: 'Rahul Kumar',
      whatsapp: '9847011223',
      gender: 'male' as const,
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    expect(createStudentRequestSchema.safeParse({ ...base, discount_paise: 50000 }).success).toBe(false);
    expect(
      createStudentRequestSchema.safeParse({ ...base, discount_paise: 50000, discount_reason: 'Fam' }).success,
    ).toBe(false);
    expect(
      createStudentRequestSchema.safeParse({ ...base, discount_paise: 50000, discount_reason: 'Family' }).success,
    ).toBe(true);
    expect(createStudentRequestSchema.safeParse({ ...base, discount_paise: 0 }).success).toBe(true);

    expect(discountRequestSchema.safeParse({ discount_paise: 0 }).success).toBe(true);
    expect(discountRequestSchema.safeParse({ discount_paise: 100 }).success).toBe(false);
    expect(discountRequestSchema.safeParse({ discount_paise: 100, reason: 'Family' }).success).toBe(true);
    expect(discountRequestSchema.safeParse({ discount_paise: -1 }).success).toBe(false);
  });

  it('has the licence number and date on the student and the row, and the past flag', () => {
    const issued = { ...sampleStudent, stage: 'licence_issued' as const, licence_no: 'KL1020260001234', licence_issued_on: '2026-10-05', past: true };
    expect(studentSchema.safeParse(issued).success).toBe(true);
    expect(studentSchema.safeParse({ ...sampleStudent, past: undefined }).success).toBe(false);
    const row = {
      id: 2, code: 'PLK-00002', category: 'learning_licence' as const, name: 'Ameer Khan', whatsapp: '9847011002',
      gender: 'male' as const, licence_class: 'LMV', stage: 'licence_issued' as const, test_date: null,
      instructor: { id: 1, name: 'Arun' }, licence_no: 'KL1020260001234', licence_issued_on: '2026-10-05',
      money: sampleStudent.money, classes: sampleStudent.classes, past: true, wa_invalid: false, wa_blocked: false,
      status: 'active' as const, enrol_date: '2026-12-01',
    };
    expect(studentRowSchema.safeParse(row).success).toBe(true);
    expect(studentRowSchema.safeParse({ ...row, licence_no: undefined }).success).toBe(false);
  });

  it('accepts licence numbers of up to 30 characters and the new query filters', () => {
    expect(updateStudentRequestSchema.safeParse({ licence_no: 'K'.repeat(30), licence_issued_on: '2026-10-05' }).success).toBe(true);
    expect(updateStudentRequestSchema.safeParse({ licence_no: 'K'.repeat(31) }).success).toBe(false);
    expect(updateStudentRequestSchema.safeParse({ licence_no: null, licence_issued_on: null }).success).toBe(true);
    expect(
      studentsQuerySchema.safeParse({
        past: 'yes', licence_class: 'LMV', gender: 'female', enrol_from: '2026-01-01', enrol_to: '2026-12-31',
        licence_from: '2026-09-01', licence_to: '2026-12-31', instructor_id: 'none', q: 'KL10',
      }).success,
    ).toBe(true);
    expect(studentsQuerySchema.safeParse({ past: 'maybe' }).success).toBe(false);
  });

  it('describes the past-student folders of EP-STU-16', () => {
    expect(
      pastFoldersResponseSchema.safeParse({
        items: [{ instructor: { id: 1, name: 'Arun' }, count: 2 }, { instructor: null, count: 1 }],
        total: 3,
      }).success,
    ).toBe(true);
    expect(pastFoldersResponseSchema.safeParse({ items: [{ instructor: null, count: 0 }], total: 0 }).success).toBe(false);
  });

  it('has no invites on EP-STU-07 and a no_licence skip reason', () => {
    const ok = {
      updated: 1,
      placed: [],
      unplaced: [],
      skipped: [{ student: { id: 13, code: 'PLK-00013', name: 'Meera', whatsapp: '9847011013' }, reason: 'no_licence' }],
    };
    expect(learnersPassedResponseSchema.safeParse(ok).success).toBe(true);
    expect(learnersPassedResponseSchema.safeParse({ ...ok, invites: { queued: 0 } }).success).toBe(false);
  });

  it('carries the chosen group and the step of each placed student on EP-STU-07 (BR-GRP-12, D-103)', () => {
    const body = { student_ids: [1, 2], passed_on: '2026-12-14' };
    expect(learnersPassedRequestSchema.safeParse({ ...body, male_group_id: 3 }).success).toBe(true);
    expect(learnersPassedRequestSchema.safeParse({ ...body, male_group_id: 3, female_group_id: 4 }).success).toBe(true);
    expect(learnersPassedRequestSchema.safeParse({ ...body, male_group_id: 0 }).success).toBe(false);
    expect(learnersPassedRequestSchema.safeParse({ ...body, group_id: 3 }).success).toBe(false);

    const student = { id: 1, code: 'PLK-00001', name: 'Rahul', whatsapp: '9847011001' };
    const group = { id: 3, name: 'Pulikkal Boys Dec 2026' };
    const answer = (step: string) => ({ updated: 1, placed: [{ student, group, step }], unplaced: [], skipped: [] });
    for (const step of ['adding', 'link_sent', 'waiting_for_group', 'limit_reached', 'needs_staff', 'in_group']) {
      expect(learnersPassedResponseSchema.safeParse(answer(step)).success).toBe(true);
    }
    expect(learnersPassedResponseSchema.safeParse(answer('added')).success).toBe(false);
    // A placed student without its step is refused, so the screens can always say what happened.
    expect(
      learnersPassedResponseSchema.safeParse({ updated: 1, placed: [{ student, group }], unplaced: [], skipped: [] }).success,
    ).toBe(false);
  });

  it('validates the instructor stage update (EP-STU-18)', () => {
    expect(instructorStageRequestSchema.safeParse({ stage: 'learners_passed', passed_on: '2026-12-05' }).success).toBe(true);
    expect(instructorStageRequestSchema.safeParse({ stage: 'licence_issued', licence_no: 'KL1', licence_issued_on: '2026-12-05' }).success).toBe(true);
    expect(instructorStageRequestSchema.safeParse({ stage: 'done' }).success).toBe(false);
    expect(instructorStageRequestSchema.safeParse({ stage: 'enrolled', fee: 1 }).success).toBe(false);
    // BR-GRP-12: an instructor cannot choose the group, so the body has no field for it.
    expect(
      instructorStageRequestSchema.safeParse({ stage: 'learners_passed', passed_on: '2026-12-05', group_id: 3 }).success,
    ).toBe(false);
    expect(
      instructorStageRequestSchema.safeParse({ stage: 'learners_passed', passed_on: '2026-12-05', male_group_id: 3 }).success,
    ).toBe(false);
  });

  it('answers the placement on EP-STU-18, or null when the call recorded no pass (D-103)', () => {
    const lite = studentLiteSchema.parse({
      id: 2, code: 'PLK-00002', category: 'learning_licence', name: 'Ameer Khan', whatsapp: '9847011002',
      alt_phone: null, gender: 'male', licence_class: 'LMV', stage: 'learners_passed',
      learners_passed_on: '2026-12-14', test_date: null,
      classes: { total_classes: 25, hours_per_class: 4, completed_classes: 3, class_status: 'in_progress' },
      balance_paise: 500000, extra_class_fee_paise: 50000,
    });
    const placement = { group: { id: 3, name: 'Pulikkal Boys Dec 2026' }, step: 'adding' };
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false, placement, unplaced: null }).success).toBe(true);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false, placement: null, unplaced: 'no_group' }).success).toBe(true);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: true, placement: null, unplaced: null }).success).toBe(true);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false }).success).toBe(false);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false, placement: null, unplaced: 'archived' }).success).toBe(false);
  });

  it('validates the groups shown before a pass is saved (EP-STU-20, BR-GRP-12)', () => {
    expect(passedGroupsQuerySchema.safeParse({ passed_on: '2026-12-14' }).success).toBe(true);
    expect(passedGroupsQuerySchema.safeParse({}).success).toBe(false);
    expect(passedGroupsQuerySchema.safeParse({ passed_on: '14-12-2026' }).success).toBe(false);
    expect(passedGroupsQuerySchema.safeParse({ passed_on: '2026-12-14', student_id: 2 }).success).toBe(false);

    const option = { id: 3, name: 'Pulikkal Boys Dec 2026', start_date: '2026-12-01', end_date: '2026-12-31', wa_status: 'ready', direct_add: true };
    const none = { suggested_id: null, options: [] };
    expect(passedGroupsResponseSchema.safeParse({ male: { suggested_id: 3, options: [option] }, female: none }).success).toBe(true);
    expect(passedGroupsResponseSchema.safeParse({ male: none }).success).toBe(false);
    expect(
      passedGroupsResponseSchema.safeParse({ male: { suggested_id: 3, options: [{ ...option, wa_status: 'linked' }] }, female: none }).success,
    ).toBe(false);
    // The invite link is not part of the answer: an instructor reads this endpoint too.
    expect(
      passedGroupsResponseSchema.safeParse({
        male: { suggested_id: 3, options: [{ ...option, invite_link: 'https://chat.whatsapp.com/abc' }] },
        female: none,
      }).success,
    ).toBe(false);
  });

  it('validates the instructor enrolment (EP-STU-19): cash or UPI only, no fee, no discount', () => {
    const base = { category: 'learning_licence' as const, name: 'Rahul Kumar', whatsapp: '9847011223', gender: 'male' as const, licence_class: 'LMV' };
    expect(enrolRequestSchema.safeParse(base).success).toBe(true);
    expect(enrolRequestSchema.safeParse({ ...base, payment: { amount_paise: 200000, method: 'cash' } }).success).toBe(true);
    expect(enrolRequestSchema.safeParse({ ...base, payment: { amount_paise: 200000, method: 'bank' } }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, discount_paise: 100 }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, total_fee_paise: 100 }).success).toBe(false);
    expect(
      enrolResponseSchema.safeParse({
        student: { id: 31, code: 'PLK-00031', name: 'Rahul Kumar', category: 'learning_licence' },
        balance_paise: 750000,
        receipt: { receipt_no: 'PLK-R-000040', amount_paise: 200000, method: 'cash' },
        message: 'queued',
      }).success,
    ).toBe(true);
    expect(
      enrolResponseSchema.safeParse({
        student: { id: 31, code: 'PLK-00031', name: 'Rahul Kumar', category: 'licence_only' },
        balance_paise: 350000,
        receipt: null,
        message: 'off',
      }).success,
    ).toBe(true);
    expect(
      enrolResponseSchema.safeParse({
        student: { id: 31, code: 'PLK-00031', name: 'Rahul Kumar', category: 'licence_only', total_fee_paise: 1 },
        balance_paise: 350000, receipt: null, message: 'off',
      }).success,
    ).toBe(false);
  });
});
