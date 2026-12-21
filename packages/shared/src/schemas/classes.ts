import { z } from 'zod';
import {
  isoDateSchema,
  positiveIntIdSchema,
  refSchema,
} from './common';
import { classProgressSchema } from './students';

export const classEntryKindSchema = z.enum(['class', 'reduce', 'correction', 'opening']);
export const classActionSchema = z.enum(['complete', 'reduce', 'correct']);

export const classEntrySchema = z
  .object({
    id: positiveIntIdSchema,
    kind: classEntryKindSchema,
    delta: z.number().int(),
    class_date: isoDateSchema,
    instructor: refSchema.nullable(),
    note: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    count_after: z.number().int().min(0),
  })
  .strict();

export const epCls01ResponseSchema = z
  .object({
    progress: classProgressSchema,
    items: z.array(classEntrySchema),
  })
  .strict();

export const epCls02RequestSchema = z
  .object({
    action: classActionSchema,
    delta: z.number().int().refine((v) => v !== 0, 'Delta must be non-zero').optional(),
    note: z.string().max(500).optional(),
    class_date: isoDateSchema.optional(),
    instructor_staff_id: positiveIntIdSchema.optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const epCls02ResponseSchema = z
  .object({
    entry: classEntrySchema,
    progress: classProgressSchema,
    completed_course: z.boolean(),
  })
  .strict();
