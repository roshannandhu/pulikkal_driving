import { z } from 'zod';
import { isoDateSchema, methodSchema, positiveIntIdSchema, studentRefSchema } from './common';

export const paymentKindSchema = z.enum(['payment', 'refund']);

export const paymentSchema = z
  .object({
    id: positiveIntIdSchema,
    kind: paymentKindSchema,
    receipt_no: z.string().min(1),
    student: studentRefSchema,
    amount_paise: z.number().int().positive(),
    method: methodSchema,
    reference: z.string().nullable(),
    note: z.string().nullable(),
    paid_on: isoDateSchema,
    opening: z.boolean(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    voided_at: z.string().nullable(),
    voided_by_name: z.string().nullable(),
    void_reason: z.string().nullable(),
  })
  .strict();
