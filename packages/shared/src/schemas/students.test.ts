import { describe, expect, it } from 'vitest';
import { apiErrorBodySchema } from './common';
import {
  bulkCommitRequestSchema,
  bulkValidateRequestSchema,
  createStudentDocumentRequestSchema,
  createStudentRequestSchema,
  duplicatePhoneConfirmItemSchema,
  learnersPassedRequestSchema,
  searchQuerySchema,
  studentLiteSchema,
  studentSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  updateStudentRequestSchema,
} from './students';

const sampleStudent = {
  id: 2,
  code: 'PLK-00002',
  category: 'learning' as const,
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
  money: {
    total_fee_paise: 1000000,
    paid_paise: 500000,
    balance_paise: 500000,
    payment_status: 'partial' as const,
  },
  classes: {
    total_classes: 25,
    hours_per_class: 4,
    completed_classes: 12,
    class_status: 'in_progress' as const,
  },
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
  name: 'Ameer Khan',
  whatsapp: '9847011002',
  alt_phone: null,
  gender: 'male' as const,
  licence_class: 'LMV',
  stage: 'learners_passed' as const,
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
      category: 'learning',
      name: 'Rahul Kumar',
      whatsapp: '9847011223',
      gender: 'male',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
      total_fee_paise: 950000,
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
        total_fee_paise: -100,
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

  it('enforces row limits on EP-STU-07, EP-STU-08, EP-STU-09, EP-STU-10, and documents', () => {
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
        category: 'learning',
        opening: false,
        rows: Array.from({ length: 201 }, (_, i) => row(i + 1)),
      }).success,
    ).toBe(false);

    expect(
      bulkCommitRequestSchema.safeParse({
        import_uid: 'uid-1',
        file_name: 'students.csv',
        category: 'learning',
        opening: false,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 51,
        rows: Array.from({ length: 51 }, (_, i) => row(i + 1)),
      }).success,
    ).toBe(false);

    expect(
      createStudentDocumentRequestSchema.safeParse({
        kind: 'photo',
        key: 'document/2026/12/abc.jpg',
        file_name: 'photo.jpg',
      }).success,
    ).toBe(true);
    expect(
      createStudentDocumentRequestSchema.safeParse({
        kind: 'passport',
        key: 'document/2026/12/abc.jpg',
        file_name: 'photo.jpg',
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
    category: 'learning' as const,
    whatsapp: '9847011223',
    gender: 'male' as const,
    licence_class: 'LMV',
    enrol_date: '2026-12-20',
    total_fee_paise: 950000,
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
    data: { students: [{ code: 'PLK-00002', name: 'Ameer Khan', category: 'learning' }] },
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
