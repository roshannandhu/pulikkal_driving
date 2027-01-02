import { z } from 'zod';
import {
  auditEntrySchema,
  confirmItemSchema,
  createListResponseSchema,
  estimateSchema,
  groupMismatchSchema,
  groupPlacementSchema,
  groupUnplacedReasonSchema,
  isoDateSchema,
  methodSchema,
  paymentSchema,
  positiveIntIdSchema,
  queuedSchema,
  refSchema,
  skipReasonSchema,
  studentGroupSchema,
  studentRefSchema,
} from './common';
import { outboxItemSchema } from './wa';

// The student's type (D-090), always listed in this order: Learning + Licence first.
export const studentCategorySchema = z.enum(['learning_licence', 'learning', 'licence_only']);
export const studentGenderSchema = z.enum(['male', 'female']);
export const studentStageSchema = z.enum([
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
]);
export const studentStatusSchema = z.enum(['active', 'archived']);
export const paymentStatusSchema = z.enum(['no_fee', 'paid', 'partial', 'pending']);
export const classStatusSchema = z.enum(['not_started', 'in_progress', 'almost', 'completed']);
export const messageResultSchema = z.enum([
  'queued',
  'off',
  'no_sender',
  'blocked',
  'invalid_number',
]);
// Driving licence number (D-091): free text, up to 30 characters.
export const licenceNoSchema = z.string().trim().min(1).max(30);
export const studentMoneySchema = z
  .object({
    total_fee_paise: z.number().int().min(0),
    paid_paise: z.number().int().min(0),
    balance_paise: z.number().int().min(0),
    payment_status: paymentStatusSchema,
  })
  .strict();

export const classProgressSchema = z
  .object({
    total_classes: z.number().int().min(0),
    hours_per_class: z.number().int().min(0),
    completed_classes: z.number().int().min(0),
    // D-147: the ground part (H and 8 tracks) of the two counts above; road = total − ground.
    ground_total: z.number().int().min(0),
    ground_completed: z.number().int().min(0),
    class_status: classStatusSchema,
  })
  .strict();

export const studentSafetySchema = z
  .object({
    state: z.enum(['attended', 'invited', 'none']),
    date: isoDateSchema.nullable(),
  })
  .strict();

export const studentSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string().min(1),
    category: studentCategorySchema,
    name: z.string().min(1),
    whatsapp: z.string().min(1),
    alt_phone: z.string().nullable(),
    gender: studentGenderSchema.nullable(),
    dob: isoDateSchema.nullable(),
    address: z.string().nullable(),
    licence_class: z.string().min(1),
    licence_app_no: z.string().nullable(),
    stage: studentStageSchema,
    enrol_date: isoDateSchema,
    // The learner's test date (BR-STU-21, D-106); kept after the pass.
    learners_test_date: isoDateSchema.nullable(),
    learners_passed_on: isoDateSchema.nullable(),
    test_date: isoDateSchema.nullable(),
    instructor: refSchema.nullable(),
    licence_no: z.string().nullable(),
    licence_issued_on: isoDateSchema.nullable(),
    money: studentMoneySchema,
    // BR-FEE-18, D-095: `money.total_fee_paise` is the fee to pay, after this discount.
    discount_paise: z.number().int().min(0),
    discount_reason: z.string().nullable(),
    classes: classProgressSchema.nullable(),
    past: z.boolean(),
    wa_blocked: z.boolean(),
    wa_invalid: z.boolean(),
    notes: z.string().nullable(),
    status: studentStatusSchema,
    archived_at: z.string().nullable(),
    archived_reason: z.string().nullable(),
    // BR-GRP-17, D-129: the group with its chip and the "Wrong group" mark; null = no group.
    group: studentGroupSchema.nullable(),
    safety: studentSafetySchema,
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
  })
  .strict();

// Instructor shape (BR-STU-13): every current student of the branch, of every type (D-136). No notes,
// group or safety. Money only as the balance and the fee of one extra class of the student's licence
// class (D-073).
export const studentLiteSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string().min(1),
    category: studentCategorySchema,
    name: z.string().min(1),
    whatsapp: z.string().min(1),
    alt_phone: z.string().nullable(),
    gender: studentGenderSchema.nullable(),
    licence_class: z.string().min(1),
    stage: studentStageSchema,
    // With test_date, for the instructor's two test lists (BR-DSH-08, D-107).
    learners_test_date: isoDateSchema.nullable(),
    // Whether setting "Learner's passed" records a pass now, and so places the student (BR-GRP-12, D-103).
    learners_passed_on: isoDateSchema.nullable(),
    test_date: isoDateSchema.nullable(),
    // Null for a Licence Only student (D-136: instructors see those students too).
    classes: classProgressSchema.nullable(),
    balance_paise: z.number().int().min(0),
    extra_class_fee_paise: z.number().int().min(0).max(100_000_000),
    // D-133: the total of this student's collection requests that wait for approval, whoever sent them
    // (D-136), 0 when none. The balance does not yet include them.
    pending_collection_paise: z.number().int().min(0),
  })
  .strict();

export const studentRowSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string().min(1),
    category: studentCategorySchema,
    name: z.string().min(1),
    whatsapp: z.string().min(1),
    gender: studentGenderSchema.nullable(),
    licence_class: z.string().min(1),
    stage: studentStageSchema,
    test_date: isoDateSchema.nullable(),
    // D-106: the learner's test date and the pass date, for the two test lists (BR-DSH-08).
    learners_test_date: isoDateSchema.nullable(),
    learners_passed_on: isoDateSchema.nullable(),
    instructor: refSchema.nullable(),
    licence_no: z.string().nullable(),
    licence_issued_on: isoDateSchema.nullable(),
    money: studentMoneySchema,
    classes: classProgressSchema.nullable(),
    past: z.boolean(),
    wa_invalid: z.boolean(),
    wa_blocked: z.boolean(),
    status: studentStatusSchema,
    enrol_date: isoDateSchema,
  })
  .strict();

// The rows of EP-STU-01 for staff and the Super Admin (D-129): a `StudentRow` with the student's group.
// The dues list (EP-PAY-06) and the dashboard test lists (EP-DASH-01) stay `StudentRow`, with no group.
export const studentListRowSchema = studentRowSchema
  .extend({
    group: studentGroupSchema.nullable(),
  })
  .strict();

export const studentsQuerySchema = z
  .object({
    category: studentCategorySchema.optional(),
    status: z.enum(['active', 'archived', 'all']).optional(),
    // BR-STU-15: `no` (default) current students, `yes` past students, `all` both.
    past: z.enum(['no', 'yes', 'all']).optional(),
    q: z.string().max(120).optional(),
    licence_class: z.string().min(2).max(12).optional(),
    gender: studentGenderSchema.optional(),
    enrol_from: isoDateSchema.optional(),
    enrol_to: isoDateSchema.optional(),
    licence_from: isoDateSchema.optional(),
    licence_to: isoDateSchema.optional(),
    stage: studentStageSchema.optional(),
    instructor_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    payment: z.enum(['due', 'paid', 'pending', 'partial']).optional(),
    group_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    learners: z.enum(['passed', 'pending']).optional(),
    safety: z.enum(['attended', 'pending']).optional(),
    test_from: isoDateSchema.optional(),
    test_to: isoDateSchema.optional(),
    wa: z.enum(['invalid', 'blocked']).optional(),
    sort: z.enum(['recent', 'name', 'test_date', 'balance', 'licence_date']).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => {
        const n = Number(v);
        return n >= 1 && n <= 200;
      }, 'Limit must be between 1 and 200')
      .optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

export const studentsListResponseSchema = z.union([
  createListResponseSchema(studentListRowSchema),
  createListResponseSchema(studentLiteSchema),
]);

export const initialPaymentRequestSchema = z
  .object({
    amount_paise: z.number().int().positive(),
    method: methodSchema,
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

// A discount above 0 needs its reason (BR-FEE-18). Shared by the create form and EP-STU-17.
const discountReasonSchema = z.string().trim().min(5).max(200);

function requireReasonWithDiscount(
  data: { discount_paise?: number; discount_reason?: string; reason?: string },
  ctx: z.RefinementCtx,
  field: 'discount_reason' | 'reason',
): void {
  const reason = field === 'reason' ? data.reason : data.discount_reason;
  if ((data.discount_paise ?? 0) > 0 && !reason) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [field],
      message: 'Give a reason of at least 5 characters.',
    });
  }
}

// D-095: the fee is not sent. The server takes the standard fee of the licence class and type and
// subtracts the discount. D-105: the date of birth is required; the application number is not.
// D-136: no instructor is given to a student, so the form has no `instructor_staff_id`.
const studentFormFields = {
  category: studentCategorySchema,
  name: z.string().trim().min(2).max(80),
  whatsapp: z.string().trim().min(10).max(20),
  gender: studentGenderSchema,
  dob: isoDateSchema,
  licence_class: z.string().trim().min(2).max(12),
  enrol_date: isoDateSchema,
  discount_paise: z.number().int().min(0).max(100_000_000).optional(),
  discount_reason: discountReasonSchema.optional(),
  alt_phone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
  licence_app_no: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(1000).optional(),
  confirm: z.array(z.string().min(1)).optional(),
};

export const createStudentRequestSchema = z
  .object({ ...studentFormFields, initial_payment: initialPaymentRequestSchema.optional() })
  .strict()
  .superRefine((data, ctx) => requireReasonWithDiscount(data, ctx, 'discount_reason'));

// EP-STU-24 (D-136): the whole student form, filled from the instructor's form and corrected by staff:
// the body of EP-STU-02 without `initial_payment` (the money the instructor took becomes a collection).
export const epStu24RequestSchema = z
  .object(studentFormFields)
  .strict()
  .superRefine((data, ctx) => requireReasonWithDiscount(data, ctx, 'discount_reason'));

// `placement` and `unplaced`: the student is placed in a group in the same batch (BR-GRP-03, D-113).
export const createStudentResponseSchema = z
  .object({
    student: studentSchema,
    payment: paymentSchema.nullable(),
    message: messageResultSchema,
    placement: groupPlacementSchema.nullable(),
    unplaced: groupUnplacedReasonSchema.nullable(),
  })
  .strict();

// D-088, BR-STU-04: the CONFIRM_REQUIRED item DUPLICATE_PHONE on EP-STU-02 carries the active students
// who have the same number. The other confirm items keep the open confirmItemSchema.
export const duplicatePhoneConfirmItemSchema = confirmItemSchema.extend({
  code: z.literal('DUPLICATE_PHONE'),
  data: z
    .object({
      students: z.array(
        z
          .object({
            code: z.string(),
            name: z.string(),
            category: studentCategorySchema,
          })
          .strict(),
      ),
    })
    .strict(),
});

export const studentDetailResponseSchema = z.union([
  z.object({ student: studentSchema }).strict(),
  z.object({ student: studentLiteSchema }).strict(),
]);

export const updateStudentRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    whatsapp: z.string().trim().min(10).max(20).optional(),
    alt_phone: z.string().trim().max(20).nullable().optional(),
    gender: studentGenderSchema.nullable().optional(),
    // Never required here; `null` is refused by the server once a date of birth is set (D-105).
    dob: isoDateSchema.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    licence_class: z.string().trim().min(2).max(12).optional(),
    licence_app_no: z.string().trim().max(60).nullable().optional(),
    stage: studentStageSchema.optional(),
    licence_no: licenceNoSchema.nullable().optional(),
    licence_issued_on: isoDateSchema.nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    wa_blocked: z.boolean().optional(),
    category: studentCategorySchema.optional(),
    learners_passed_on: isoDateSchema.nullable().optional(),
    total_fee_paise: z.number().int().min(0).max(100_000_000).optional(),
    fee_change_reason: z.string().trim().min(5).max(200).optional(),
    total_classes: z.number().int().min(1).max(100).optional(),
    // D-147: the ground part of the classes; sent with or without total_classes, needs the reason.
    ground_total: z.number().int().min(0).max(100).optional(),
    classes_change_reason: z.string().trim().min(5).max(200).optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const studentStaffResponseSchema = z
  .object({
    student: studentSchema,
  })
  .strict();

// EP-STU-04 (D-129): `group_mismatch` is not null only when the request changes `gender` of a member of a
// group whose gender differs from the new one. The edit is saved either way and no group is changed by it.
export const updateStudentResponseSchema = z
  .object({
    student: studentSchema,
    group_mismatch: groupMismatchSchema.nullable(),
  })
  .strict();

export const archiveStudentRequestSchema = z
  .object({
    reason: z.string().trim().min(5).max(200),
  })
  .strict();

// EP-STU-22: DELETE /api/students/:id (D-120). `code` is the student's code, typed to confirm.
export const deleteStudentRequestSchema = z
  .object({
    reason: z.string().trim().min(5).max(200),
    code: z.string().trim().min(1).max(40),
  })
  .strict();

export const searchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(120),
  })
  .strict();

export const searchResultItemSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string().min(1),
    name: z.string().min(1),
    whatsapp: z.string().min(1),
    category: studentCategorySchema,
    status: studentStatusSchema,
    past: z.boolean(),
  })
  .strict();

export const searchResponseSchema = z
  .object({
    items: z.array(searchResultItemSchema).max(8),
  })
  .strict();

export { estimateSchema, queuedSchema, skipReasonSchema };

// EP-STU-07: Learner's test passed. The pass does not touch groups (D-113).
export const learnersPassedRequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    passed_on: isoDateSchema,
  })
  .strict();

export const learnersPassedResponseSchema = z
  .object({
    updated: z.number().int().min(0),
    // `no_licence`: a Learning student has no licence stages (D-090). `no_app_no`: BR-STU-20 (D-105).
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: z.enum(['already_passed', 'archived', 'no_licence', 'no_app_no']),
        })
        .strict(),
    ),
  })
  .strict();

// Why a student is left out when a test date is set for many (EP-STU-08, EP-STU-21).
export const testDateSkipReasonSchema = z.enum(['archived', 'no_licence', 'no_app_no']);

const testDateResultSchema = z
  .object({
    updated: z.number().int().min(0),
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: testDateSkipReasonSchema,
        })
        .strict(),
    ),
  })
  .strict();

// EP-STU-08: Set/clear test date
export const testDateRequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    test_date: isoDateSchema.nullable(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const testDateResponseSchema = testDateResultSchema;

// EP-STU-21: Set/clear the learner's test date (BR-STU-21, D-106). No soft rule, so no `confirm`.
export const learnersTestDateRequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    learners_test_date: isoDateSchema.nullable(),
  })
  .strict();

export const learnersTestDateResponseSchema = testDateResultSchema;

// EP-STU-09 & EP-STU-10: Bulk import
export const importRowSchema = z
  .object({
    row_no: z.number().int().positive(),
    name: z.string(),
    whatsapp: z.string(),
    gender: z.string().optional(),
    alt_phone: z.string().optional(),
    licence_class: z.string().optional(),
    enrol_date: z.string().optional(),
    instructor: z.string().optional(),
    total_fee: z.string().optional(),
    licence_app_no: z.string().optional(),
    address: z.string().optional(),
    dob: z.string().optional(),
    notes: z.string().optional(),
    amount_paid: z.string().optional(),
    classes_done: z.string().optional(),
    learners_passed_on: z.string().optional(),
    test_date: z.string().optional(),
  })
  .strict();

export const bulkValidateRequestSchema = z
  .object({
    category: studentCategorySchema,
    opening: z.boolean(),
    rows: z.array(importRowSchema).min(1).max(200),
  })
  .strict();

export const importRowStatusSchema = z.enum(['valid', 'warning', 'duplicate', 'invalid']);

export const bulkValidateResponseSchema = z
  .object({
    rows: z.array(
      z
        .object({
          row_no: z.number().int().positive(),
          status: importRowStatusSchema,
          messages: z.array(z.string()),
          normalised: importRowSchema,
        })
        .strict(),
    ),
    summary: z
      .object({
        valid: z.number().int().min(0),
        warning: z.number().int().min(0),
        duplicate: z.number().int().min(0),
        invalid: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();

export const bulkCommitRequestSchema = z
  .object({
    import_uid: z.string().min(1).max(100),
    file_name: z.string().min(1).max(200),
    category: studentCategorySchema,
    opening: z.boolean(),
    send_welcome: z.boolean(),
    include_duplicates: z.boolean(),
    total_rows: z.number().int().min(1).max(2000),
    rows: z.array(importRowSchema).min(1).max(50),
  })
  .strict();

export const bulkCommitResponseSchema = z
  .object({
    imported: z.number().int().min(0),
    skipped: z.array(
      z
        .object({
          row_no: z.number().int().positive(),
          reason: z.string().min(1),
        })
        .strict(),
    ),
    queued: z.number().int().min(0),
  })
  .strict();

// EP-STU-14: History
export const studentHistoryListResponseSchema = createListResponseSchema(auditEntrySchema);

// EP-STU-15: Messages
export const studentMessagesListResponseSchema = createListResponseSchema(outboxItemSchema);

// EP-STU-16: Past students, counted by instructor (BR-STU-16, D-091). `instructor: null` is the folder
// of past students without an instructor.
export const pastFoldersResponseSchema = z
  .object({
    items: z.array(
      z
        .object({
          instructor: refSchema.nullable(),
          count: z.number().int().min(1),
        })
        .strict(),
    ),
    total: z.number().int().min(0),
  })
  .strict();

// EP-STU-17: Discount (BR-FEE-18, D-095). The whole discount of the student; 0 removes it.
export const discountRequestSchema = z
  .object({
    discount_paise: z.number().int().min(0).max(100_000_000),
    reason: discountReasonSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => requireReasonWithDiscount(data, ctx, 'reason'));

// EP-STU-18: An instructor sets the stage of a current student of the branch (BR-STU-17, D-092, D-136).
export const instructorStageRequestSchema = z
  .object({
    stage: studentStageSchema,
    passed_on: isoDateSchema.optional(),
    test_date: isoDateSchema.optional(),
    licence_no: licenceNoSchema.optional(),
    licence_issued_on: isoDateSchema.optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

// The pass does not touch groups (D-113).
export const instructorStageResponseSchema = z
  .object({
    student: studentLiteSchema,
    past: z.boolean(),
  })
  .strict();

// EP-STU-19: An instructor adds a student (BR-STU-19, D-094, D-136). `InstructorEnrolForm`: the staff form
// without the discount, an instructor or `confirm`; the money taken now is cash or UPI. The student waits
// for approval: the body is stored as sent in pending_students.form_json (docs/03 §3.3).
export const enrolPaymentMethodSchema = z.enum(['cash', 'upi']);

export const enrolRequestSchema = z
  .object({
    category: studentCategorySchema,
    name: z.string().trim().min(2).max(80),
    whatsapp: z.string().trim().min(10).max(20),
    gender: studentGenderSchema,
    dob: isoDateSchema,
    licence_class: z.string().trim().min(2).max(12),
    enrol_date: isoDateSchema,
    alt_phone: z.string().trim().max(20).optional(),
    address: z.string().trim().max(300).optional(),
    licence_app_no: z.string().trim().max(60).optional(),
    notes: z.string().trim().max(1000).optional(),
    payment: z
      .object({
        amount_paise: z.number().int().positive(),
        method: enrolPaymentMethodSchema,
        reference: z.string().trim().max(60).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

// What an instructor sees of a student they added that waits (EP-STU-19, EP-DASH-02): never the phones,
// address, date of birth, application number or notes of the form, and never another instructor's.
export const pendingStudentLiteSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string().min(1),
    category: studentCategorySchema,
    licence_class: z.string().min(1),
    requested_at: z.string().min(1),
    // The money they took, waiting.
    payment: z
      .object({ amount_paise: z.number().int().positive(), method: enrolPaymentMethodSchema })
      .strict()
      .nullable(),
  })
  .strict();

export const enrolResponseSchema = z
  .object({
    pending_student: pendingStudentLiteSchema,
  })
  .strict();

// A student added by an instructor (D-136, BR-STU-23). Staff and the Super Admin only: an instructor
// never receives this type.
export const pendingStudentStatusSchema = z.enum(['pending', 'approved', 'rejected']);

export const pendingStudentSchema = z
  .object({
    id: positiveIntIdSchema,
    uid: z.string().min(1),
    instructor: refSchema,
    requested_at: z.string().min(1),
    // The instructor's form as sent; staff fill the approval form from it.
    form: enrolRequestSchema,
    status: pendingStudentStatusSchema,
    decided_at: z.string().nullable(),
    decided_by_name: z.string().nullable(),
    reject_reason: z.string().nullable(),
    // Set when approved.
    student: z.object({ id: positiveIntIdSchema, code: z.string().min(1) }).strict().nullable(),
  })
  .strict();

// EP-STU-23: GET /api/pending-students, a list (docs/05 §1).
export const epStu23QuerySchema = z
  .object({
    status: z.enum(['pending', 'approved', 'rejected', 'all']).optional(),
    instructor_staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => {
        const n = Number(v);
        return n >= 1 && n <= 200;
      }, 'Limit must be between 1 and 200')
      .optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

// D-139: `totals.count` is the number of waiting students that the filter keeps ("To approve" counts it).
export const epStu23ResponseSchema = z
  .object({
    items: z.array(pendingStudentSchema),
    next_cursor: z.string().nullable(),
    totals: z.object({ count: z.number().int().min(0) }).strict(),
  })
  .strict();

// EP-STU-25: POST /api/pending-students/:id/reject (Idem)
export const epStu25RequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(200),
  })
  .strict();

export const epStu25ResponseSchema = z.object({ pending_student: pendingStudentSchema }).strict();

// What an instructor who may add students sees in the settings (BR-STU-19): one row for each active
// licence class and each type they may add.
export const enrolOptionSchema = z
  .object({
    licence_class: z.string().min(1),
    label: z.string().min(1),
    category: studentCategorySchema,
    standard_fee_paise: z.number().int().min(0).max(100_000_000),
  })
  .strict();
