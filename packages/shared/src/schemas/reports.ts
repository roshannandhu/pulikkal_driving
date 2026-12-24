import { z } from 'zod';
import { isoDateSchema, methodSchema } from './common';
import { studentCategorySchema } from './students';

export const REPORT_KINDS = [
  'collections',
  'dues',
  'income-statement',
  'expenses',
  'salary',
  'petrol',
  'students',
  'classes',
  'voids',
  'messages',
  'safety-attendance',
  'other-income',
  'vehicle-log',
  'driver-expense',
  'paperwork',
] as const;

export const reportKindSchema = z.enum(REPORT_KINDS);

export const reportColumnTypeSchema = z.enum(['text', 'money', 'number', 'date']);

export const reportColumnSchema = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
    type: reportColumnTypeSchema,
  })
  .strict();

export const reportCellValueSchema = z.union([z.string(), z.number(), z.null()]);

export const reportRowSchema = z.record(z.string(), reportCellValueSchema);

export const epRep01QuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    method: methodSchema.optional(),
    group_id: z.string().regex(/^(none|[1-9]\d*)$/).optional(),
    category: studentCategorySchema.optional(),
    category_id: z.string().regex(/^[1-9]\d*$/).optional(),
    staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
    vehicle_no: z.string().max(20).optional(),
    instructor_id: z.string().regex(/^[1-9]\d*$/).optional(),
  })
  .strict();

export const epRep01ResponseSchema = z
  .object({
    kind: reportKindSchema,
    from: isoDateSchema.nullable(),
    to: isoDateSchema.nullable(),
    columns: z.array(reportColumnSchema),
    rows: z.array(reportRowSchema),
    totals: reportRowSchema.nullable(),
  })
  .strict();
