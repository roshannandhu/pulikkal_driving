import { z } from 'zod';
import { isoDateSchema, methodSchema, monthSchema } from './common';
import { salaryKindSchema, transactionSchema } from './money';
import { staffSchema } from './staff';

export const salaryMonthSchema = z
  .object({
    month: monthSchema,
    payable_paise: z.number().int().min(0),
    paid_paise: z.number().int().min(0),
    pending_paise: z.number().int(),
    bonus_paise: z.number().int().min(0),
    note: z.string().nullable(),
    payments: z.array(transactionSchema),
  })
  .strict();

// EP-STF-05: GET /api/staff/:id/salary?year=YYYY
export const epStf05QuerySchema = z
  .object({
    year: z
      .string()
      .regex(/^\d{4}$/, 'Expected year in YYYY format')
      .optional(),
  })
  .strict();

export const epStf05ResponseSchema = z
  .object({
    staff: staffSchema,
    months: z.array(salaryMonthSchema),
  })
  .strict();

// EP-STF-06: PUT /api/staff/:id/salary/:month
export const epStf06RequestSchema = z
  .object({
    payable_paise: z.number().int().min(0).max(100_000_000),
    note: z.string().max(500).nullable().optional(),
  })
  .strict();

// EP-STF-07: POST /api/staff/:id/salary-payments
export const epStf07RequestSchema = z
  .object({
    salary_kind: salaryKindSchema,
    salary_month: monthSchema,
    amount_paise: z.number().int().positive().max(100_000_000),
    method: methodSchema,
    txn_date: isoDateSchema,
    note: z.string().max(500).optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epStf07ResponseSchema = z
  .object({
    transaction: transactionSchema,
    month: salaryMonthSchema,
  })
  .strict();

// EP-STF-08: GET /api/salary?month=YYYY-MM
export const epStf08QuerySchema = z
  .object({
    month: monthSchema.optional(),
  })
  .strict();

export const salaryOverviewItemSchema = z
  .object({
    staff: staffSchema,
    payable_paise: z.number().int().min(0),
    paid_paise: z.number().int().min(0),
    pending_paise: z.number().int(),
    bonus_paise: z.number().int().min(0),
  })
  .strict();

export const salaryTotalsSchema = z
  .object({
    payable_paise: z.number().int().min(0),
    paid_paise: z.number().int().min(0),
    pending_paise: z.number().int(),
    bonus_paise: z.number().int().min(0),
  })
  .strict();

export const epStf08ResponseSchema = z
  .object({
    month: monthSchema,
    items: z.array(salaryOverviewItemSchema),
    totals: salaryTotalsSchema,
  })
  .strict();
