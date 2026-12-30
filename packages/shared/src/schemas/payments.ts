import { z } from 'zod';
import {
  createListResponseSchema,
  groupPlacementSchema,
  groupUnplacedReasonSchema,
  isoDateSchema,
  methodSchema,
  paymentKindSchema,
  paymentSchema,
  positiveIntIdSchema,
  queuedSchema,
  refSchema,
  studentRefSchema,
} from './common';
import {
  messageResultSchema,
  studentCategorySchema,
  studentMoneySchema,
  studentRowSchema,
  studentSchema,
} from './students';

export { paymentKindSchema, paymentSchema };

export const paymentTotalsSchema = z
  .object({
    received_paise: z.number().int().min(0),
    refunded_paise: z.number().int().min(0),
    voided_paise: z.number().int().min(0),
    count: z.number().int().min(0),
  })
  .strict();

export const paymentsQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    method: methodSchema.optional(),
    kind: paymentKindSchema.optional(),
    voided: z.enum(['yes', 'no', 'all']).optional(),
    opening: z.enum(['yes', 'no']).optional(),
    q: z.string().max(120).optional(),
    student_id: z.string().regex(/^[1-9]\d*$/).optional(),
    collected_by_staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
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

export const paymentsListResponseSchema = z
  .object({
    items: z.array(paymentSchema),
    next_cursor: z.string().nullable(),
    totals: paymentTotalsSchema,
  })
  .strict();

export const recordPaymentRequestSchema = z
  .object({
    amount_paise: z.number().int().positive().max(100_000_000),
    method: methodSchema,
    reference: z.string().max(60).optional(),
    note: z.string().max(500).optional(),
    paid_on: isoDateSchema.optional(),
  })
  .strict();

export const recordPaymentResponseSchema = z
  .object({
    payment: paymentSchema,
    money: studentMoneySchema,
    message: messageResultSchema,
  })
  .strict();

export const recordRefundRequestSchema = z
  .object({
    amount_paise: z.number().int().positive().max(100_000_000),
    method: methodSchema,
    reason: z.string().trim().min(5, 'Enter a reason (at least 5 characters).').max(500),
    reference: z.string().max(60).optional(),
    paid_on: isoDateSchema.optional(),
  })
  .strict();

export const receiptBranchSchema = z
  .object({
    name: z.string().min(1),
    address: z.string(),
    phone: z.string(),
  })
  .strict();

export const receiptStudentSchema = z
  .object({
    code: z.string().min(1),
    name: z.string().min(1),
    category: studentCategorySchema,
    licence_class: z.string().min(1),
    whatsapp: z.string().min(1),
  })
  .strict();

export const receiptResponseSchema = z
  .object({
    payment: paymentSchema,
    money: studentMoneySchema,
    branch: receiptBranchSchema,
    student: receiptStudentSchema,
  })
  .strict();

export const voidPaymentRequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Enter a reason (at least 5 characters).').max(500),
  })
  .strict();

export const voidPaymentMessageSchema = z.union([
  messageResultSchema,
  z.enum(['original_cancelled', 'none']),
]);

export const voidPaymentResponseSchema = z
  .object({
    payment: paymentSchema,
    money: studentMoneySchema,
    message: voidPaymentMessageSchema,
  })
  .strict();

export const duesItemSchema = studentRowSchema
  .extend({
    test_soon: z.boolean(),
    overdue: z.boolean(),
    last_reminded_on: isoDateSchema.nullable(),
  })
  .strict();

export const duesTotalsSchema = z
  .object({
    students: z.number().int().min(0),
    outstanding_paise: z.number().int().min(0),
  })
  .strict();

export const duesQuerySchema = z
  .object({
    category: studentCategorySchema.optional(),
    group_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    test_within_days: z.string().regex(/^\d+$/).optional(),
    q: z.string().max(120).optional(),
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

export const duesListResponseSchema = z
  .object({
    items: z.array(duesItemSchema),
    next_cursor: z.string().nullable(),
    totals: duesTotalsSchema,
  })
  .strict();

// EP-PAY-07: POST /api/students/:id/remind
export const epPay07ResponseSchema = z
  .object({
    message: z.union([messageResultSchema, z.literal('already_today')]),
  })
  .strict();

// EP-PAY-08: POST /api/dues/remind
export const duesRemindScopeSchema = z.enum(['all', 'group', 'students']);

export const epPay08RequestSchema = z
  .object({
    scope: duesRemindScopeSchema,
    group_id: positiveIntIdSchema.optional(),
    student_ids: z.array(positiveIntIdSchema).min(1).max(200).optional(),
    dry_run: z.boolean(),
  })
  .strict();

export const epPay08ResponseSchema = queuedSchema;

// Fees taken by instructors and cash hand-overs (BR-FEE-15, BR-FEE-17, D-073).
export const collectFeeMethodSchema = z.enum(['cash', 'upi']);

// EP-PAY-09: POST /api/students/:id/collect (Idem; instructors, any current student of the branch). No paid_on and no
// note. Since D-133 it sends a request that waits for approval and makes no payment (BR-FEE-15).
export const epPay09RequestSchema = z
  .object({
    amount_paise: z.number().int().positive().max(100_000_000),
    method: collectFeeMethodSchema,
    reference: z.string().max(60).optional(),
  })
  .strict();

export const epPay09ResponseSchema = z
  .object({
    request: z
      .object({
        uid: z.string().min(1),
        amount_paise: z.number().int().positive(),
        method: collectFeeMethodSchema,
        requested_at: z.string().min(1),
      })
      .strict(),
    // The total waiting for this student, this request included; the balance does not yet include it.
    pending_collection_paise: z.number().int().min(0),
    balance_paise: z.number().int().min(0),
  })
  .strict();

// A collection that waits for approval (BR-FEE-19, D-133). Staff and the Super Admin only: an
// instructor never receives this type.
export const pendingCollectionStatusSchema = z.enum(['pending', 'approved', 'rejected']);

export const pendingCollectionSchema = z
  .object({
    id: positiveIntIdSchema,
    uid: z.string().min(1),
    student: studentRefSchema,
    instructor: refSchema,
    amount_paise: z.number().int().positive(),
    method: collectFeeMethodSchema,
    reference: z.string().nullable(),
    requested_at: z.string().min(1),
    status: pendingCollectionStatusSchema,
    decided_at: z.string().nullable(),
    decided_by_name: z.string().nullable(),
    reject_reason: z.string().nullable(),
    // Set when approved.
    payment: z.object({ id: positiveIntIdSchema, receipt_no: z.string().min(1) }).strict().nullable(),
    // The student's balance now, so a request that has gone stale is visible.
    balance_paise: z.number().int().min(0),
  })
  .strict();

// EP-PAY-13: GET /api/pending-collections, a list (docs/05 §1). `totals` counts the waiting ones,
// whatever the filter.
export const epPay13QuerySchema = z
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

export const epPay13ResponseSchema = z
  .object({
    items: z.array(pendingCollectionSchema),
    next_cursor: z.string().nullable(),
    totals: z
      .object({ count: z.number().int().min(0), amount_paise: z.number().int().min(0) })
      .strict(),
  })
  .strict();

// EP-PAY-15: POST /api/pending-collections/:id/reject (Idem)
export const epPay15RequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(200),
  })
  .strict();

export const epPay15ResponseSchema = z.object({ collection: pendingCollectionSchema }).strict();

export const cashHandoverSchema = z
  .object({
    id: positiveIntIdSchema,
    instructor: refSchema,
    amount_paise: z.number().int().positive(),
    // D-120: the payments still in it. 0 when every student of the hand-over was deleted.
    count: z.number().int().nonnegative(),
    received_on: isoDateSchema,
    note: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    // D-120: `amount_paise` minus the payments still in it; 0 unless a student of it was deleted.
    // Optional so that an API from before stage B15, which does not send it, still passes.
    deleted_paise: z.number().int().nonnegative().optional(),
  })
  .strict();

export const cashWithInstructorSchema = z
  .object({
    instructor: refSchema,
    amount_paise: z.number().int().positive(),
    count: z.number().int().positive(),
    payments: z.array(paymentSchema),
  })
  .strict();

// EP-PAY-10: GET /api/cash-with-instructors (BR-FEE-17)
export const epPay10ResponseSchema = z
  .object({
    items: z.array(cashWithInstructorSchema),
    total_paise: z.number().int().min(0),
  })
  .strict();

// EP-PAY-11: POST /api/cash-handovers (Idem; BR-FEE-17)
export const epPay11RequestSchema = z
  .object({
    instructor_staff_id: positiveIntIdSchema,
    payment_ids: z.array(positiveIntIdSchema).min(1).max(200),
    received_on: isoDateSchema.optional(),
    note: z.string().max(500).optional(),
  })
  .strict();

export const epPay11ResponseSchema = z.object({ handover: cashHandoverSchema }).strict();

// EP-PAY-12: GET /api/cash-handovers (BR-FEE-17)
export const epPay12QuerySchema = z
  .object({
    instructor_staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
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

export const epPay12ResponseSchema = createListResponseSchema(cashHandoverSchema);

// EP-PAY-14: POST /api/pending-collections/:id/approve (Idem; no body). One batch makes the payment,
// its message and, for cash, the hand-over (BR-FEE-19).
export const epPay14ResponseSchema = z
  .object({
    collection: pendingCollectionSchema,
    payment: paymentSchema,
    money: studentMoneySchema,
    handover: cashHandoverSchema.nullable(),
    message: messageResultSchema,
  })
  .strict();

// EP-STU-24: POST /api/pending-students/:id/approve (Idem, D-136). It lives here because it carries a
// PendingCollection (students.ts cannot import this file). `collection` is the request made for the money
// the instructor took, null when none; it waits for EP-PAY-14.
export const epStu24ResponseSchema = z
  .object({
    student: studentSchema,
    message: messageResultSchema,
    placement: groupPlacementSchema.nullable(),
    unplaced: groupUnplacedReasonSchema.nullable(),
    collection: pendingCollectionSchema.nullable(),
  })
  .strict();
