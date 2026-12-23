import { z } from 'zod';
import { isValidIndianPhone } from '../phone';
import { isoDateSchema, methodSchema, positiveIntIdSchema } from './common';
import { transactionSchema } from './money';
import { vehicleNoInputSchema } from './vehicle-log';

// Paperwork jobs (D-108; docs/05 section 3 and 13.2, docs/04 section 12).

const kindCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9_]{2,12}$/, 'Use 2 to 12 capital letters, digits or underscores.');

// An item of settings.paperwork_kinds (BR-JOB-01).
export const paperworkKindSchema = z
  .object({
    code: kindCodeSchema,
    label: z.string().trim().min(2).max(40),
    fee_paise: z.number().int().min(0).max(100_000_000),
    active: z.boolean(),
  })
  .strict();

export const paperworkKindsSettingSchema = z.array(paperworkKindSchema).superRefine((items, ctx) => {
  const seen = new Set<string>();
  items.forEach((item, idx) => {
    if (seen.has(item.code)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [idx, 'code'],
        message: 'Each code can be used only once.',
      });
    }
    seen.add(item.code);
  });
});

export const jobStatusSchema = z.enum(['received', 'submitted', 'finished', 'delivered', 'cancelled']);

export const jobSchema = z
  .object({
    id: positiveIntIdSchema,
    customer_name: z.string().min(1),
    phone: z.string().min(1),
    vehicle_no: z.string().nullable(),
    // A code of settings.paperwork_kinds.
    kind: z.string().min(1),
    agreed_fee_paise: z.number().int().nonnegative(),
    // Added up when read (BR-JOB-03); the balance of a cancelled job is 0.
    paid_paise: z.number().int().nonnegative(),
    balance_paise: z.number().int().nonnegative(),
    status: jobStatusSchema,
    cancel_reason: z.string().nullable(),
    received_on: isoDateSchema,
    note: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    updated_at: z.string().nullable(),
  })
  .strict();

const customerNameSchema = z.string().trim().min(2).max(80);
const phoneInputSchema = z
  .string()
  .trim()
  .max(20)
  .refine((v) => isValidIndianPhone(v), 'Enter a valid 10-digit mobile number.');
const agreedFeeSchema = z.number().int().min(0).max(100_000_000);
const amountPaiseSchema = z.number().int().positive().max(100_000_000);
const reasonSchema = z.string().trim().min(5, 'Enter a reason (at least 5 characters).').max(200);

// EP-JOB-01: GET /api/jobs
export const epJob01QuerySchema = z
  .object({
    status: jobStatusSchema.optional(),
    kind: z.string().max(12).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    q: z.string().max(120).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 200, 'Limit must be between 1 and 200')
      .optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

// BR-JOB-08: agreed and balance leave out cancelled jobs; paid counts every job of the filter.
export const jobTotalsSchema = z
  .object({
    count: z.number().int().nonnegative(),
    agreed_paise: z.number().int().nonnegative(),
    paid_paise: z.number().int().nonnegative(),
    balance_paise: z.number().int().nonnegative(),
  })
  .strict();

export const epJob01ResponseSchema = z
  .object({
    items: z.array(jobSchema),
    next_cursor: z.string().nullable(),
    totals: jobTotalsSchema,
  })
  .strict();

// EP-JOB-02: POST /api/jobs. `payment` is the optional first payment, dated `received_on`.
export const epJob02RequestSchema = z
  .object({
    customer_name: customerNameSchema,
    phone: phoneInputSchema,
    kind: kindCodeSchema,
    vehicle_no: vehicleNoInputSchema.optional(),
    agreed_fee_paise: agreedFeeSchema.optional(),
    received_on: isoDateSchema.optional(),
    note: z.string().trim().max(500).optional(),
    payment: z.object({ amount_paise: amountPaiseSchema, method: methodSchema }).strict().optional(),
  })
  .strict();

// EP-JOB-02 and EP-JOB-03: the job with every payment, cancelled ones included, newest first.
export const jobDetailResponseSchema = z
  .object({
    job: jobSchema,
    payments: z.array(transactionSchema),
  })
  .strict();

// EP-JOB-04: PATCH /api/jobs/:id (BR-JOB-04, BR-JOB-05). `cancelled` needs a reason.
export const epJob04RequestSchema = z
  .object({
    customer_name: customerNameSchema.optional(),
    phone: phoneInputSchema.optional(),
    vehicle_no: vehicleNoInputSchema.nullable().optional(),
    kind: kindCodeSchema.optional(),
    agreed_fee_paise: agreedFeeSchema.optional(),
    received_on: isoDateSchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    status: jobStatusSchema.optional(),
    cancel_reason: reasonSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === 'cancelled' && !data.cancel_reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancel_reason'],
        message: 'Enter a reason (at least 5 characters).',
      });
    }
  });

export const epJob04ResponseSchema = z.object({ job: jobSchema }).strict();

// EP-JOB-05: POST /api/jobs/:id/payments
export const epJob05RequestSchema = z
  .object({
    amount_paise: amountPaiseSchema,
    method: methodSchema,
    txn_date: isoDateSchema.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

// EP-JOB-05 and EP-JOB-06
export const jobPaymentResponseSchema = z
  .object({
    job: jobSchema,
    payment: transactionSchema,
  })
  .strict();

// EP-JOB-06: POST /api/jobs/:id/payments/:txnId/void
export const epJob06RequestSchema = z.object({ reason: reasonSchema }).strict();
