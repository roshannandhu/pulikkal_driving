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
  epStu23QuerySchema,
  epStu23ResponseSchema,
  epStu24RequestSchema,
  epStu25RequestSchema,
  epStu25ResponseSchema,
  instructorStageRequestSchema,
  instructorStageResponseSchema,
  learnersTestDateRequestSchema,
  learnersTestDateResponseSchema,
  learnersPassedRequestSchema,
  learnersPassedResponseSchema,
  pastFoldersResponseSchema,
  searchQuerySchema,
  studentCategorySchema,
  studentListRowSchema,
  studentLiteSchema,
  studentRowSchema,
  studentSchema,
  studentsListResponseSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  testDateResponseSchema,
  updateStudentRequestSchema,
  updateStudentResponseSchema,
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
  learners_test_date: '2026-12-04',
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
    ground_total: 0,
    ground_completed: 0,
    class_status: 'in_progress' as const,
  },
  past: false,
  wa_blocked: false,
  wa_invalid: false,
  notes: null,
  status: 'active' as const,
  archived_at: null,
  archived_reason: null,
  group: { id: 1, name: 'Pulikkal Boys Dec 2026', state: 'in_group' as const, wrong_gender: false },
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
  learners_test_date: null,
  learners_passed_on: null,
  test_date: null,
  classes: {
    total_classes: 25,
    hours_per_class: 4,
    completed_classes: 12,
    ground_total: 0,
    ground_completed: 0,
    class_status: 'in_progress' as const,
  },
  balance_paise: 500000,
  extra_class_fee_paise: 50000,
  pending_collection_paise: 0,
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
      dob: '2004-05-14',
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

describe('date of birth, application number and learner\'s test date (D-105, D-106)', () => {
  const create = {
    category: 'learning_licence' as const,
    name: 'Rahul Kumar',
    whatsapp: '9847011223',
    gender: 'male' as const,
    dob: '2004-05-14',
    licence_class: 'LMV',
    enrol_date: '2026-12-20',
  };
  const enrol = {
    category: 'learning_licence' as const,
    name: 'Rahul Kumar',
    whatsapp: '9847011223',
    gender: 'male' as const,
    dob: '2004-05-14',
    licence_class: 'LMV',
    enrol_date: '2026-12-20',
  };

  it('requires dob when a student is added by hand, and never the application number (T-STU-31)', () => {
    expect(createStudentRequestSchema.safeParse(create).success).toBe(true);
    expect(enrolRequestSchema.safeParse(enrol).success).toBe(true);
    for (const [schema, body] of [
      [createStudentRequestSchema, create],
      [enrolRequestSchema, enrol],
    ] as const) {
      const { dob: _dob, ...withoutDob } = body;
      const parsed = schema.safeParse(withoutDob);
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['dob']);
      expect(schema.safeParse({ ...body, dob: null }).success).toBe(false);
      expect(schema.safeParse({ ...body, dob: '14-05-2004' }).success).toBe(false);
    }
    // D-136: the instructor sends the staff form, so the application number may come with it (optional).
    expect(enrolRequestSchema.safeParse({ ...enrol, licence_app_no: 'KL10/1/2026' }).success).toBe(true);
  });

  it('does not ask for dob on an edit or in an import row (T-STU-32)', () => {
    expect(updateStudentRequestSchema.safeParse({ name: 'Rahul K' }).success).toBe(true);
    expect(updateStudentRequestSchema.safeParse({ dob: '2005-01-02' }).success).toBe(true);
    // `dob: null` is a valid body: the server refuses it only for a student who has a date of birth.
    expect(updateStudentRequestSchema.safeParse({ dob: null }).success).toBe(true);
    // The two test dates are not set by an edit: EP-STU-21 and EP-STU-08.
    expect(updateStudentRequestSchema.safeParse({ learners_test_date: '2026-12-27' }).success).toBe(false);
    expect(updateStudentRequestSchema.safeParse({ test_date: '2026-12-27' }).success).toBe(false);
    expect(
      bulkValidateRequestSchema.safeParse({
        category: 'learning_licence',
        opening: false,
        rows: [{ row_no: 1, name: 'Test', whatsapp: '9847011000' }],
      }).success,
    ).toBe(true);
  });

  it('validates EP-STU-21: a date or null for 1 to 200 students, and no confirm', () => {
    expect(learnersTestDateRequestSchema.safeParse({ student_ids: [1, 2], learners_test_date: '2026-12-27' }).success).toBe(true);
    expect(learnersTestDateRequestSchema.safeParse({ student_ids: [1], learners_test_date: null }).success).toBe(true);
    expect(learnersTestDateRequestSchema.safeParse({ student_ids: [], learners_test_date: null }).success).toBe(false);
    expect(learnersTestDateRequestSchema.safeParse({ student_ids: [1] }).success).toBe(false);
    expect(
      learnersTestDateRequestSchema.safeParse({
        student_ids: Array.from({ length: 201 }, (_, i) => i + 1),
        learners_test_date: null,
      }).success,
    ).toBe(false);
    expect(
      learnersTestDateRequestSchema.safeParse({ student_ids: [1], learners_test_date: '2026-12-27', confirm: ['X'] }).success,
    ).toBe(false);
  });

  it('lists the skip reasons of EP-STU-07, EP-STU-08 and EP-STU-21 as docs/05 does', () => {
    const student = { id: 11, code: 'PLK-00011', name: 'Vishnu', whatsapp: '9847011011' };
    const answer = (reason: string) => ({ updated: 0, skipped: [{ student, reason }] });
    for (const schema of [testDateResponseSchema, learnersTestDateResponseSchema]) {
      for (const reason of ['archived', 'no_licence', 'no_app_no']) {
        expect(schema.safeParse(answer(reason)).success).toBe(true);
      }
      expect(schema.safeParse(answer('already_passed')).success).toBe(false);
      expect(schema.safeParse(answer('no_gender')).success).toBe(false);
    }
    const passed = (reason: string) => answer(reason);
    for (const reason of ['already_passed', 'archived', 'no_licence', 'no_app_no']) {
      expect(learnersPassedResponseSchema.safeParse(passed(reason)).success).toBe(true);
    }
    expect(learnersPassedResponseSchema.safeParse(passed('no_dob')).success).toBe(false);
  });

  it('carries learners_test_date on Student and StudentLite', () => {
    expect(studentSchema.parse(sampleStudent).learners_test_date).toBe('2026-12-04');
    expect(studentSchema.safeParse({ ...sampleStudent, learners_test_date: undefined }).success).toBe(false);
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, learners_test_date: '2026-12-21' }).success).toBe(true);
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, learners_test_date: undefined }).success).toBe(false);
    // BR-STU-13: an instructor never receives the date of birth or the application number.
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, dob: '2004-05-14' }).success).toBe(false);
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, licence_app_no: 'KL10' }).success).toBe(false);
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
    dob: '2004-05-14',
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
      dob: '2004-05-14',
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
      dob: '2004-05-14',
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
      learners_test_date: '2026-07-20', learners_passed_on: '2026-08-02',
      instructor: { id: 1, name: 'Arun' }, licence_no: 'KL1020260001234', licence_issued_on: '2026-10-05',
      money: sampleStudent.money, classes: sampleStudent.classes, past: true, wa_invalid: false, wa_blocked: false,
      status: 'active' as const, enrol_date: '2026-12-01',
    };
    expect(studentRowSchema.safeParse(row).success).toBe(true);
    expect(studentRowSchema.safeParse({ ...row, licence_no: undefined }).success).toBe(false);
    // D-106: the row carries the learner's test date and the pass date, for the two test lists.
    expect(studentRowSchema.safeParse({ ...row, learners_test_date: undefined }).success).toBe(false);
    expect(studentRowSchema.safeParse({ ...row, learners_passed_on: undefined }).success).toBe(false);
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
      skipped: [{ student: { id: 13, code: 'PLK-00013', name: 'Meera', whatsapp: '9847011013' }, reason: 'no_licence' }],
    };
    expect(learnersPassedResponseSchema.safeParse(ok).success).toBe(true);
    expect(learnersPassedResponseSchema.safeParse({ ...ok, invites: { queued: 0 } }).success).toBe(false);
  });

  it('has no group in EP-STU-07: the pass does not touch groups (D-113)', () => {
    const body = { student_ids: [1, 2], passed_on: '2026-12-14' };
    expect(learnersPassedRequestSchema.safeParse(body).success).toBe(true);
    expect(learnersPassedRequestSchema.safeParse({ ...body, male_group_id: 3 }).success).toBe(false);
    expect(learnersPassedRequestSchema.safeParse({ ...body, group_id: 3 }).success).toBe(false);
    expect(learnersPassedResponseSchema.safeParse({ updated: 1, skipped: [] }).success).toBe(true);
    expect(learnersPassedResponseSchema.safeParse({ updated: 1, placed: [], unplaced: [], skipped: [] }).success).toBe(false);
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

  it('answers EP-STU-18 with no placement: the pass does not touch groups (D-113)', () => {
    const lite = studentLiteSchema.parse({
      id: 2, code: 'PLK-00002', category: 'learning_licence', name: 'Ameer Khan', whatsapp: '9847011002',
      alt_phone: null, gender: 'male', licence_class: 'LMV', stage: 'learners_passed',
      learners_test_date: null, learners_passed_on: '2026-12-14', test_date: null,
      classes: { total_classes: 25, hours_per_class: 4, completed_classes: 3, ground_total: 0, ground_completed: 0, class_status: 'in_progress' },
      balance_paise: 500000, extra_class_fee_paise: 50000, pending_collection_paise: 0,
    });
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false }).success).toBe(true);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: true }).success).toBe(true);
    expect(instructorStageResponseSchema.safeParse({ student: lite, past: false, placement: null, unplaced: null }).success).toBe(false);
  });

  it('validates the instructor enrolment (EP-STU-19, T-STU-54): the staff form without discount, instructor or confirm', () => {
    const base = {
      category: 'learning_licence' as const, name: 'Rahul Kumar', whatsapp: '9847011223', gender: 'male' as const,
      dob: '2004-05-14', licence_class: 'LMV', enrol_date: '2026-12-20',
    };
    const full = {
      ...base, alt_phone: '9847011224', address: 'Manjeri', licence_app_no: 'KL/2026/1', notes: 'Pays the rest on Monday',
      payment: { amount_paise: 150000, method: 'upi' as const, reference: 'UPI-77' },
    };
    expect(enrolRequestSchema.safeParse(full).success).toBe(true);
    expect(enrolRequestSchema.safeParse(base).success).toBe(true);
    expect(enrolRequestSchema.safeParse({ ...base, discount_paise: 100 }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, instructor_staff_id: 1 }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, confirm: ['DUPLICATE_PHONE'] }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, payment: { amount_paise: 200000, method: 'bank' } }).success).toBe(false);
    expect(enrolRequestSchema.safeParse({ ...base, total_fee_paise: 100 }).success).toBe(false);
    const { enrol_date: _date, ...noDate } = base;
    expect(enrolRequestSchema.safeParse(noDate).success).toBe(false);

    const waiting = {
      id: 4, name: 'Rahul Kumar', category: 'learning_licence', licence_class: 'LMV',
      requested_at: '2026-12-20T04:30:00Z', payment: { amount_paise: 150000, method: 'upi' },
    };
    expect(enrolResponseSchema.safeParse({ pending_student: waiting }).success).toBe(true);
    expect(enrolResponseSchema.safeParse({ pending_student: { ...waiting, payment: null } }).success).toBe(true);
    // The waiting entry never carries the form's phones, notes, code or a fee.
    expect(enrolResponseSchema.safeParse({ pending_student: { ...waiting, whatsapp: '9847011223' } }).success).toBe(false);
    expect(enrolResponseSchema.safeParse({ pending_student: { ...waiting, code: 'PLK-00031' } }).success).toBe(false);
  });

  it('parses the three approval endpoints (EP-STU-23 to 25, T-STU-54) and refuses an instructor on EP-STU-02', () => {
    const form = {
      category: 'learning_licence' as const, name: 'Rahul Kumar', whatsapp: '9847011223', gender: 'male' as const,
      dob: '2004-05-14', licence_class: 'LMV', enrol_date: '2026-12-20',
    };
    const pending = {
      id: 4, uid: 'ps-4', instructor: { id: 1, name: 'Arun' }, requested_at: '2026-12-20T04:30:00Z', form,
      status: 'pending', decided_at: null, decided_by_name: null, reject_reason: null, student: null,
    };
    expect(epStu23ResponseSchema.safeParse({ items: [pending], next_cursor: null, totals: { count: 1 } }).success).toBe(true);
    // D-139: the total is part of the answer.
    expect(epStu23ResponseSchema.safeParse({ items: [pending], next_cursor: null }).success).toBe(false);
    expect(
      epStu23ResponseSchema.safeParse({
        items: [{ ...pending, status: 'approved', decided_at: 'x', decided_by_name: 'Priya', student: { id: 31, code: 'PLK-00031' } }],
        next_cursor: null,
        totals: { count: 0 },
      }).success,
    ).toBe(true);
    expect(epStu23QuerySchema.safeParse({ status: 'all', instructor_staff_id: '1' }).success).toBe(true);
    expect(epStu23QuerySchema.safeParse({ status: 'waiting' }).success).toBe(false);

    expect(epStu24RequestSchema.safeParse({ ...form, discount_paise: 50000, discount_reason: 'Family discount' }).success).toBe(true);
    expect(epStu24RequestSchema.safeParse({ ...form, discount_paise: 50000 }).success).toBe(false);
    expect(
      epStu24RequestSchema.safeParse({ ...form, initial_payment: { amount_paise: 100000, method: 'cash' } }).success,
    ).toBe(false);
    expect(epStu24RequestSchema.safeParse({ ...form, confirm: ['DUPLICATE_PHONE'] }).success).toBe(true);

    expect(epStu25RequestSchema.safeParse({ reason: 'Dupl' }).success).toBe(false);
    expect(epStu25RequestSchema.safeParse({ reason: 'x'.repeat(201) }).success).toBe(false);
    expect(epStu25RequestSchema.safeParse({ reason: 'Duplicate entry' }).success).toBe(true);
    expect(
      epStu25ResponseSchema.safeParse({
        pending_student: { ...pending, status: 'rejected', decided_at: 'x', decided_by_name: 'Priya', reject_reason: 'Duplicate entry' },
      }).success,
    ).toBe(true);

    expect(createStudentRequestSchema.safeParse({ ...form, instructor_staff_id: 1 }).success).toBe(false);
    expect(updateStudentRequestSchema.safeParse({ instructor_staff_id: 1 }).success).toBe(false);
  });

  it('gives a Licence Only student to an instructor with no classes (StudentLite, D-136)', () => {
    const lite = {
      id: 5, code: 'PLK-00005', category: 'licence_only', name: 'Jaya', whatsapp: '9847011005',
      alt_phone: null, gender: 'female', licence_class: 'LMV', stage: 'enrolled',
      learners_test_date: null, learners_passed_on: null, test_date: null,
      classes: null, balance_paise: 350000, extra_class_fee_paise: 0, pending_collection_paise: 0,
    };
    expect(studentLiteSchema.safeParse(lite).success).toBe(true);
  });
});

describe('the group of a student: chip and "Wrong group" mark (BR-GRP-17, D-129)', () => {
  const row = {
    id: 2, code: 'PLK-00002', category: 'learning_licence' as const, name: 'Ameer Khan', whatsapp: '9847011002',
    gender: 'male' as const, licence_class: 'LMV', stage: 'enrolled' as const, test_date: null,
    learners_test_date: null, learners_passed_on: null,
    instructor: { id: 1, name: 'Arun' }, licence_no: null, licence_issued_on: null,
    money: sampleStudent.money, classes: sampleStudent.classes, past: false, wa_invalid: false, wa_blocked: false,
    status: 'active' as const, enrol_date: '2026-12-01',
  };
  const group = { id: 1, name: 'Pulikkal Boys Dec 2026', state: 'to_add' as const, wrong_gender: true };

  it('gives Student.group a state and the mark, or null; and refuses a plain reference', () => {
    expect(studentSchema.safeParse({ ...sampleStudent, group }).success).toBe(true);
    expect(studentSchema.safeParse({ ...sampleStudent, group: null }).success).toBe(true);
    expect(studentSchema.safeParse({ ...sampleStudent, group: { id: 1, name: 'Boys' } }).success).toBe(false);
    for (const state of ['in_group', 'adding', 'link_sent', 'to_add']) {
      expect(studentSchema.safeParse({ ...sampleStudent, group: { ...group, state } }).success).toBe(true);
    }
    // "No group" is null, "Waiting for the group" is not a chip (BR-GRP-17).
    for (const state of ['no_group', 'waiting_for_group', 'pending']) {
      expect(studentSchema.safeParse({ ...sampleStudent, group: { ...group, state } }).success).toBe(false);
    }
    expect(studentSchema.safeParse({ ...sampleStudent, group: { ...group, wrong_gender: 'yes' } }).success).toBe(false);
    expect(studentSchema.safeParse({ ...sampleStudent, group: { ...group, extra: 1 } }).success).toBe(false);
  });

  it('puts the group on the staff rows of EP-STU-01 and on no other row (StudentListRow)', () => {
    expect(studentListRowSchema.safeParse({ ...row, group }).success).toBe(true);
    expect(studentListRowSchema.safeParse({ ...row, group: null }).success).toBe(true);
    expect(studentListRowSchema.safeParse(row).success).toBe(false);
    expect(studentRowSchema.safeParse({ ...row, group }).success).toBe(false);
    expect(studentRowSchema.safeParse(row).success).toBe(true);
    expect(studentsListResponseSchema.safeParse({ items: [{ ...row, group }], next_cursor: null }).success).toBe(true);
    // An instructor's list is StudentLite: no group (rule 3 of AGENTS.md).
    expect(studentsListResponseSchema.safeParse({ items: [sampleStudentLite], next_cursor: null }).success).toBe(true);
    expect(studentLiteSchema.safeParse({ ...sampleStudentLite, group }).success).toBe(false);
  });

  it('answers EP-STU-04 with group_mismatch: null, or the current group and the suggested one', () => {
    const current = { id: 1, name: 'Pulikkal Boys Dec 2026' };
    const suggested = { id: 2, name: 'Pulikkal Girls Dec 2026' };
    expect(updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: null }).success).toBe(true);
    expect(
      updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: { current, suggested } }).success,
    ).toBe(true);
    expect(
      updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: { current, suggested: null } })
        .success,
    ).toBe(true);
    expect(updateStudentResponseSchema.safeParse({ student: sampleStudent }).success).toBe(false);
    expect(
      updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: { current } }).success,
    ).toBe(false);
    expect(
      updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: { suggested, current: null } })
        .success,
    ).toBe(false);
    expect(
      updateStudentResponseSchema.safeParse({ student: sampleStudent, group_mismatch: null, extra: 1 }).success,
    ).toBe(false);
  });
});
