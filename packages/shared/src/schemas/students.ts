import { z } from 'zod';
import {
  auditEntrySchema,
  confirmItemSchema,
  createListResponseSchema,
  estimateSchema,
  isoDateSchema,
  methodSchema,
  paymentSchema,
  positiveIntIdSchema,
  queuedSchema,
  refSchema,
  skipReasonSchema,
  studentRefSchema,
} from './common';
import { outboxItemSchema } from './wa';

export const studentCategorySchema = z.enum(['licence_only', 'learning']);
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
export const documentKindSchema = z.enum([
  'photo',
  'id_proof',
  'address_proof',
  'learners_licence',
  'medical',
  'other',
]);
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
    learners_passed_on: isoDateSchema.nullable(),
    test_date: isoDateSchema.nullable(),
    instructor: refSchema.nullable(),
    money: studentMoneySchema,
    classes: classProgressSchema.nullable(),
    wa_blocked: z.boolean(),
    wa_invalid: z.boolean(),
    notes: z.string().nullable(),
    status: studentStatusSchema,
    archived_at: z.string().nullable(),
    archived_reason: z.string().nullable(),
    group: refSchema.nullable(),
    safety: studentSafetySchema,
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
  })
  .strict();

// Instructor shape (BR-STU-13): no notes, group or safety. Money only as the balance and the fee of
// one extra class of the student's licence class (D-073).
export const studentLiteSchema = z
  .object({
    id: positiveIntIdSchema,
    code: z.string().min(1),
    name: z.string().min(1),
    whatsapp: z.string().min(1),
    alt_phone: z.string().nullable(),
    gender: studentGenderSchema.nullable(),
    licence_class: z.string().min(1),
    stage: studentStageSchema,
    test_date: isoDateSchema.nullable(),
    classes: classProgressSchema,
    balance_paise: z.number().int().min(0),
    extra_class_fee_paise: z.number().int().min(0).max(100_000_000),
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
    instructor: refSchema.nullable(),
    money: studentMoneySchema,
    classes: classProgressSchema.nullable(),
    wa_invalid: z.boolean(),
    wa_blocked: z.boolean(),
    status: studentStatusSchema,
    enrol_date: isoDateSchema,
  })
  .strict();

export const studentsQuerySchema = z
  .object({
    category: studentCategorySchema.optional(),
    status: z.enum(['active', 'archived', 'all']).optional(),
    q: z.string().max(120).optional(),
    stage: studentStageSchema.optional(),
    instructor_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    payment: z.enum(['due', 'paid', 'pending', 'partial']).optional(),
    group_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    learners: z.enum(['passed', 'pending']).optional(),
    safety: z.enum(['attended', 'pending']).optional(),
    test_from: isoDateSchema.optional(),
    test_to: isoDateSchema.optional(),
    wa: z.enum(['invalid', 'blocked']).optional(),
    sort: z.enum(['recent', 'name', 'test_date', 'balance']).optional(),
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
  createListResponseSchema(studentRowSchema),
  createListResponseSchema(studentLiteSchema),
]);

export const initialPaymentRequestSchema = z
  .object({
    amount_paise: z.number().int().positive(),
    method: methodSchema,
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

export const createStudentRequestSchema = z
  .object({
    category: studentCategorySchema,
    name: z.string().trim().min(2).max(80),
    whatsapp: z.string().trim().min(10).max(20),
    gender: studentGenderSchema,
    licence_class: z.string().trim().min(2).max(12),
    enrol_date: isoDateSchema,
    total_fee_paise: z.number().int().min(0).max(100_000_000),
    alt_phone: z.string().trim().max(20).optional(),
    dob: isoDateSchema.optional(),
    address: z.string().trim().max(300).optional(),
    licence_app_no: z.string().trim().max(60).optional(),
    instructor_staff_id: positiveIntIdSchema.nullable().optional(),
    notes: z.string().trim().max(1000).optional(),
    initial_payment: initialPaymentRequestSchema.optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const createStudentResponseSchema = z
  .object({
    student: studentSchema,
    payment: paymentSchema.nullable(),
    message: messageResultSchema,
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
    dob: isoDateSchema.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    licence_class: z.string().trim().min(2).max(12).optional(),
    licence_app_no: z.string().trim().max(60).nullable().optional(),
    stage: studentStageSchema.optional(),
    instructor_staff_id: positiveIntIdSchema.nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    wa_blocked: z.boolean().optional(),
    category: studentCategorySchema.optional(),
    learners_passed_on: isoDateSchema.nullable().optional(),
    total_fee_paise: z.number().int().min(0).max(100_000_000).optional(),
    fee_change_reason: z.string().trim().min(5).max(200).optional(),
    total_classes: z.number().int().min(1).max(100).optional(),
    classes_change_reason: z.string().trim().min(5).max(200).optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const studentStaffResponseSchema = z
  .object({
    student: studentSchema,
  })
  .strict();

export const archiveStudentRequestSchema = z
  .object({
    reason: z.string().trim().min(5).max(200),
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
  })
  .strict();

export const searchResponseSchema = z
  .object({
    items: z.array(searchResultItemSchema).max(8),
  })
  .strict();

export { estimateSchema, queuedSchema, skipReasonSchema };

// EP-STU-07: Learner's test passed
export const learnersPassedRequestSchema = z
  .object({
    student_ids: z.array(positiveIntIdSchema).min(1).max(200),
    passed_on: isoDateSchema,
  })
  .strict();

export const learnersPassedResponseSchema = z
  .object({
    updated: z.number().int().min(0),
    placed: z.array(
      z
        .object({
          student: studentRefSchema,
          group: refSchema,
        })
        .strict(),
    ),
    unplaced: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: z.enum(['no_group', 'no_gender']),
        })
        .strict(),
    ),
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: z.enum(['already_passed', 'archived']),
        })
        .strict(),
    ),
    invites: queuedSchema,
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

export const testDateResponseSchema = z
  .object({
    updated: z.number().int().min(0),
    skipped: z.array(
      z
        .object({
          student: studentRefSchema,
          reason: z.string().min(1),
        })
        .strict(),
    ),
  })
  .strict();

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

// EP-STU-11..13: Documents
export const studentDocumentSchema = z
  .object({
    id: positiveIntIdSchema,
    kind: documentKindSchema,
    file_name: z.string().min(1),
    mime: z.string().min(1),
    size_bytes: z.number().int().min(0),
    key: z.string().min(1),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
  })
  .strict();

export const studentDocumentsListResponseSchema = z
  .object({
    items: z.array(studentDocumentSchema),
  })
  .strict();

export const createStudentDocumentRequestSchema = z
  .object({
    kind: documentKindSchema,
    key: z.string().min(1).max(300),
    file_name: z.string().trim().min(1).max(200),
  })
  .strict();

// EP-STU-14: History
export const studentHistoryListResponseSchema = createListResponseSchema(auditEntrySchema);

// EP-STU-15: Messages
export const studentMessagesListResponseSchema = createListResponseSchema(outboxItemSchema);
