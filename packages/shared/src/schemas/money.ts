import { z } from 'zod';
import {
  isoDateSchema,
  methodSchema,
  monthSchema,
  positiveIntIdSchema,
  refSchema,
} from './common';

export const txnTypeSchema = z.enum(['expense', 'income']);
export const categorySystemKeySchema = z.enum(['salary', 'petrol', 'vehicle', 'paperwork']); // vehicle, paperwork: D-110, D-108
export const salaryKindSchema = z.enum(['salary', 'advance', 'bonus']);

export const categorySchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string().min(1).max(60),
    type: txnTypeSchema,
    system_key: categorySystemKeySchema.nullable(),
    active: z.boolean(),
    sort_order: z.number().int().min(0),
  })
  .strict();

// A linked row belongs to a vehicle log entry or a paperwork job: no Edit, no Cancel (BR-VEH-07, BR-JOB-06).
export const transactionLinkSchema = z
  .object({
    kind: z.enum(['vehicle_log', 'job']),
    id: positiveIntIdSchema,
  })
  .strict();

export const transactionSchema = z
  .object({
    id: positiveIntIdSchema,
    type: txnTypeSchema,
    category: categorySchema,
    amount_paise: z.number().int().positive(),
    txn_date: isoDateSchema,
    method: methodSchema,
    note: z.string().nullable(),
    bill_key: z.string().nullable(),
    staff: refSchema.nullable(),
    salary_kind: salaryKindSchema.nullable(),
    salary_month: monthSchema.nullable(),
    vehicle_no: z.string().nullable(),
    litres_milli: z.number().int().positive().nullable(),
    odometer_km: z.number().int().nonnegative().nullable(),
    station: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    updated_at: z.string().nullable(),
    voided_at: z.string().nullable(),
    voided_by_name: z.string().nullable(),
    void_reason: z.string().nullable(),
    link: transactionLinkSchema.nullable(),
  })
  .strict();

export const transactionTotalsSchema = z
  .object({
    expense_paise: z.number().int().min(0),
    income_paise: z.number().int().min(0),
    count: z.number().int().min(0),
  })
  .strict();

// EP-TXN-01: GET /api/transactions
export const epTxn01QuerySchema = z
  .object({
    type: txnTypeSchema.optional(),
    category_id: z.string().regex(/^[1-9]\d*$/).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
    vehicle_no: z.string().max(20).optional(),
    voided: z.enum(['yes', 'no', 'all']).optional(),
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

export const epTxn01ResponseSchema = z
  .object({
    items: z.array(transactionSchema),
    next_cursor: z.string().nullable(),
    totals: transactionTotalsSchema,
  })
  .strict();

// EP-TXN-02: POST /api/transactions
export const epTxn02RequestSchema = z
  .object({
    type: txnTypeSchema,
    category_id: positiveIntIdSchema,
    amount_paise: z.number().int().positive().max(100_000_000),
    txn_date: isoDateSchema,
    method: methodSchema,
    note: z.string().max(500).optional(),
    bill_key: z.string().max(300).optional(),
    vehicle_no: z.string().max(20).optional(),
    litres_milli: z.number().int().positive().optional(),
    odometer_km: z.number().int().nonnegative().optional(),
    station: z.string().max(100).optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epTxn02ResponseSchema = z
  .object({
    transaction: transactionSchema,
  })
  .strict();

// EP-TXN-03: PATCH /api/transactions/:id (refuses `type`)
export const epTxn03RequestSchema = z
  .object({
    category_id: positiveIntIdSchema.optional(),
    amount_paise: z.number().int().positive().max(100_000_000).optional(),
    txn_date: isoDateSchema.optional(),
    method: methodSchema.optional(),
    note: z.string().max(500).nullable().optional(),
    bill_key: z.string().max(300).nullable().optional(),
    vehicle_no: z.string().max(20).nullable().optional(),
    litres_milli: z.number().int().positive().nullable().optional(),
    odometer_km: z.number().int().nonnegative().nullable().optional(),
    station: z.string().max(100).nullable().optional(),
    salary_month: monthSchema.optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epTxn03ResponseSchema = z
  .object({
    transaction: transactionSchema,
  })
  .strict();

// EP-TXN-04: POST /api/transactions/:id/void
export const epTxn04RequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Enter a reason (at least 5 characters).').max(500),
  })
  .strict();

export const epTxn04ResponseSchema = z
  .object({
    transaction: transactionSchema,
  })
  .strict();

// EP-TXN-05: GET /api/expense-categories
export const epTxn05QuerySchema = z
  .object({
    active: z.enum(['yes', 'no', '1', '0', 'true', 'false']).optional(),
  })
  .strict();

export const epTxn05ResponseSchema = z
  .object({
    items: z.array(categorySchema),
  })
  .strict();

// EP-TXN-06: POST /api/expense-categories
export const epTxn06RequestSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    type: txnTypeSchema,
  })
  .strict();

// EP-TXN-07: PATCH /api/expense-categories/:id
export const epTxn07RequestSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    active: z.boolean().optional(),
    sort_order: z.number().int().min(0).optional(),
  })
  .strict();

// EP-TXN-08: GET /api/vehicles
export const vehicleItemSchema = z
  .object({
    vehicle_no: z.string().min(1),
    last_odometer_km: z.number().int().nonnegative().nullable(),
    last_date: isoDateSchema,
  })
  .strict();

export const epTxn08ResponseSchema = z
  .object({
    items: z.array(vehicleItemSchema),
  })
  .strict();
